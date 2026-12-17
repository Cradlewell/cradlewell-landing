import { NO_NAME, stageWrite } from "./claude-tools.js";
import { waKey } from "./whatsapp-core.ts";
import { leadNumbers } from "../components/crm-v2/whatsapp-inbox.js";
import { STAGE_IDS } from "../components/crm-v2/data.js";
import { tomorrowAt } from "../components/crm-v2/myday.js";

/* What a Cal.com booking changes in the CRM. Nothing here touches the database, so it can be
   tested: the webhook route (src/app/api/cal) loads the CRM, asks here, and saves the answer. */

const KINDS = { BOOKING_CREATED: "created", BOOKING_RESCHEDULED: "moved", BOOKING_CANCELLED: "cancelled" };
const BOOKED = "Consult booked";
export const FROM_CRM = "cradlewell-crm"; // marks a booking made with the CRM's own button (src/app/api/crm/cal)
const IST = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const videoLink = (...urls) => urls.find((u) => /^https:\/\//i.test(u || "")) || null;
const value = (r) => (r && typeof r === "object" ? r.value : r); // answers come as { label, value }

// The booking in a Cal.com webhook, or null for an event the CRM doesn't follow (a test ping, a request)
export function readBooking(body) {
  const kind = KINDS[body?.triggerEvent];
  const p = body?.payload;
  const uid = str(p?.uid, 100);
  const start = new Date(p?.startTime);
  if (!kind || !uid || isNaN(start)) return null;
  const who = p.attendees?.[0] ?? {};
  // Someone who books with only a number gets the address <number>@sms.cal.com
  const phone = waKey(value(p.responses?.attendeePhoneNumber) || who.phoneNumber || /^\+?(\d+)@sms\.cal\.com$/i.exec(who.email || "")?.[1]);
  const meetUrl = videoLink(p.metadata?.videoCallUrl, p.videoCallData?.url, p.location);
  return {
    kind, uid, start, phone, meetUrl,
    fromCrm: kind === "created" && p.metadata?.from === FROM_CRM,
    oldUid: str(p.rescheduleUid, 100),
    name: str(who.name, 80),
    duration: Math.round((new Date(p.endTime) - start) / 60000) || 30,
    mode: meetUrl || /^integrations:/.test(p.location || "") ? "Video" : "Phone",
    note: [str(p.metadata?.service, 80), str(p.additionalNotes, 300)].filter(Boolean).join(" · "),
    reason: str(p.cancellationReason, 200),
  };
}

// Cal.com sends nothing when a booking is deleted there, so the CRM asks about each upcoming one.
// Not those booked in the last 2 minutes, which Cal.com may still be saving, or being changed from the CRM.
export const toCheck = (consults, now) => consults.filter((c) => c.calUid && c.status === "scheduled" && c.start > now && !(now - c.bookedAt < 120000) && !changingInCrm(c, now));

// Being moved or cancelled with the CRM's own buttons (src/app/api/crm/cal): that tab saves the result
export const changingInCrm = (c, now) => now - Date.parse(c.crmActionAt) < 60000;

// The cancellation to save from Cal.com's answer about a booking, or null while it stands.
// Only a clear "not found" counts: an error or a refused key changes nothing.
export function goneBooking(uid, { status, data }) {
  if (status === 404) return { kind: "cancelled", uid, reason: "Deleted in Cal.com" };
  // One that moved has its own webhook
  return data?.status === "cancelled" && !data.rescheduledToUid ? { kind: "cancelled", uid, reason: str(data.cancellationReason, 200) } : null;
}

// What became of a booking: the move or cancellation to save, or null while it stands (or Cal.com
// gave no clear answer). Moving one in Cal.com makes a new booking, so it follows those to the last.
export async function followBooking(uid, get) {
  let r = await get(uid);
  let moves = 0;
  while (r.data?.rescheduledToUid && moves < 20) {
    r = await get(r.data.rescheduledToUid);
    moves++;
  }
  const gone = goneBooking(uid, r);
  if (gone || !moves || r.data?.status !== "accepted") return gone;
  const d = r.data;
  return { kind: "moved", uid: d.uid, oldUid: uid, start: new Date(d.start), duration: d.duration || 30, meetUrl: videoLink(d.meetingUrl, d.location), mode: "Video", note: "", name: "", phone: "" };
}

// What to save (see crm-save.ts), or null when the CRM already has it.
// Claude's own bookings come here too, with by: "Claude" and the leadId it was asked about.
export function bookingWrite(crm, b, now) {
  const at = (uid) => uid && crm.consults.find((c) => c.calUid === uid);
  const live = (c) => (c?.status === "scheduled" ? c : null);
  const event = (e) => ({ id: `cal-${crypto.randomUUID()}`, by: b.by || "Cal.com", at: now, ...e });
  const isOpen = (l) => !["Won", "Lost", "Deferred"].includes(l.stage);

  if (b.kind === "cancelled") {
    const c = live(at(b.uid));
    const l = c && crm.leads.find((x) => x.id === c.leadId);
    if (!l) return null;
    const consult = { ...c, status: "cancelled", cancelReason: b.reason || "Cancelled in Cal.com", cancelledAt: now };
    const events = [event({ type: "edit", text: `Consult on ${IST.format(c.start)} cancelled in Cal.com${b.reason ? ` · ${b.reason}` : ""}` })];
    const write = { lead: { id: l.id }, consult, event: events };
    if (!isOpen(l)) return write;
    const other = crm.consults.filter((x) => x.id !== c.id && x.leadId === l.id && x.status === "scheduled" && x.start > now).sort((x, y) => x.start - y.start)[0];
    if (other) return { ...write, meta: { nextFollowUp: other.start } };
    // As when a consult is cancelled in the CRM: back to the stage before, with a follow-up to rebook
    if (l.stage === BOOKED) {
      const to = STAGE_IDS.includes("Qualified") ? "Qualified" : STAGE_IDS[Math.max(0, STAGE_IDS.indexOf(BOOKED) - 1)];
      Object.assign(write, stageWrite(crm, l, to, {}, now), { lead: { id: l.id } });
      events.unshift(event({ type: "stage", from: BOOKED, to, at: new Date(+now + 1) }));
    }
    const due = tomorrowAt(now);
    write.meta = { ...write.meta, nextFollowUp: due, nextAction: "Rebook consult" };
    write.followup = { id: `fu-cal-${b.uid}`, leadId: l.id, type: "WhatsApp", action: "Rebook consult", due, owner: l.owner || "You", status: "open", auto: "Consult cancelled", createdAt: now };
    return write;
  }

  const saved = at(b.uid); // delivered twice, or booked in the CRM: at most the video link is still missing
  if (saved) return b.meetUrl && !saved.meetUrl && live(saved) ? { lead: { id: saved.leadId }, consult: { ...saved, meetUrl: b.meetUrl } } : null;
  const old = b.kind === "moved" ? live(at(b.oldUid)) : null;
  const known = (old && crm.leads.find((x) => x.id === old.leadId)) || crm.leads.find((x) => (b.leadId ? x.id === b.leadId : waKey(x.phone) === b.phone)) || (b.phone && crm.leads.find((x) => leadNumbers(x).includes(b.phone)));
  if (!known && b.phone.length < 10) throw new Error(`booking ${b.uid} has no usable phone number`);

  const l = known || { id: crypto.randomUUID(), stage: "New" };
  const { mode, start, duration, meetUrl } = b;
  const consult = {
    ...(old || { id: `cal-${b.uid}`, leadId: l.id, status: "scheduled", bookedAt: now }),
    calUid: b.uid, start, duration, mode, meetUrl,
    note: b.note || old?.note || "",
    ...(old ? { rescheduledFrom: old.rescheduledFrom || old.start } : {}),
  };
  const line = `${old ? `Consult moved from ${IST.format(old.start)} to` : `${mode} consult booked for`} ${IST.format(start)} in Cal.com${b.name ? ` by ${b.name}` : ""}`;
  const write = { lead: { id: l.id }, consult, event: [event({ type: "edit", text: line })] };
  // A customer's booking never moves a later stage back, and a paying customer stays Won
  const early = STAGE_IDS.includes(BOOKED) && (["Lost", "Deferred"].includes(l.stage) || STAGE_IDS.indexOf(l.stage) < STAGE_IDS.indexOf(BOOKED));
  if (early) {
    Object.assign(write, stageWrite(crm, l, BOOKED, { consult }, now), { lead: { id: l.id } });
    write.event.push(event({ type: "stage", from: l.stage, to: BOOKED, when: start }));
  } else if (isOpen(l)) write.meta = { nextFollowUp: start, nextAction: "Consultation" };

  if (!known) {
    const iso = now.toISOString();
    write.create = { id: l.id, name: b.name || "Unnamed", phone: b.phone, whatsapp: b.phone, source: "Cal.com", stage: "New", owner: "Unassigned", lead_date: iso, created_at: iso, last_activity_at: iso, meta: {} };
  } else if (b.name && (!known.name || NO_NAME.includes(known.name))) write.row = { ...write.row, name: b.name };
  return write;
}
