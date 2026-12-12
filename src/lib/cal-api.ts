import { FROM_CRM, goneBooking, videoLink } from "@/lib/cal-bookings";
import { supabase } from "@/lib/supabase-server";
import { isWaUser, toWaNumber } from "@/lib/whatsapp-core";

/* Cal.com itself: free times, and booking, moving and cancelling a consultation there. For the
   CRM's own buttons (src/app/api/crm/cal) and the Claude connector (src/app/api/mcp), which save
   the result in the CRM. The key is CAL_API_KEY in Vercel. */

const EVENT_TYPE_ID = 7737839; // "Care Expert Consultation Call", 30 min on Google Meet
const key = () => process.env.CAL_API_KEY?.trim();
export const calConnected = () => !!key();

// Safe to show as it is. Anything else thrown here means it isn't clear what happened: say UNSURE.
export class CalError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
// No clear answer: it may have worked. The webhook brings it into the CRM if so.
export const UNSURE = "Cal.com didn't confirm this. Wait a minute and check Consultations before trying again.";
const BAD_KEY = "Cal.com didn't accept the API key. Check CAL_API_KEY in Vercel.";

export async function cal(path: string, version: string, init: RequestInit = {}) {
  if (!calConnected()) throw new CalError("Cal.com isn't connected.", 503);
  const res = await fetch(`https://api.cal.com/v2${path}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
    headers: { Authorization: `Bearer ${key()}`, "cal-api-version": version, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) console.error(`[cal-api] ${path.split("?")[0]} ${res.status}`, body?.error?.message);
  return { ok: res.ok, status: res.status, data: body?.data, message: String(body?.error?.message ?? "") };
}
export const getBooking = (uid: string) => cal(`/bookings/${encodeURIComponent(uid)}`, "2026-02-25");
type Reply = Awaited<ReturnType<typeof cal>>;
const refused = (status: number) => status === 401 || status === 403;

export type Booked = { uid: string; start: string; duration: number; meetUrl: string | null };
// The answer to a booking or a move
function booked(r: Reply): Booked {
  if (r.ok && r.data?.uid) {
    return { uid: r.data.uid, start: r.data.start, duration: r.data.duration || 30, meetUrl: videoLink(r.data.meetingUrl, r.data.location) };
  }
  if (refused(r.status)) throw new CalError(BAD_KEY, 502);
  if (/already|available|booked/i.test(r.message)) throw new CalError("That time was just taken. Pick another.", 409);
  if (r.status >= 400 && r.status < 500) throw new CalError(`Cal.com didn't accept this${r.message ? `: ${r.message.slice(0, 200)}` : "."}`, 400);
  throw new CalError(UNSURE, 502);
}

// The consultation's public booking page, to share with a customer. Cal.com gives it on the event
// type; older replies have no bookingUrl, so it is built from the owner's username and the slug.
export async function bookingLink(): Promise<string> {
  const r = await cal(`/event-types/${EVENT_TYPE_ID}`, "2024-06-14");
  if (!r.ok) throw new CalError(refused(r.status) ? BAD_KEY : "Couldn't get the booking link from Cal.com. Try again.", 502);
  const d = r.data ?? {};
  const user = d.users?.[0]?.username ?? d.ownerUsername;
  const url = typeof d.bookingUrl === "string" && /^https:\/\//.test(d.bookingUrl) ? d.bookingUrl : user && d.slug ? `https://cal.com/${user}/${d.slug}` : null;
  if (!url) throw new CalError("Cal.com didn't return a booking link for the consultation.", 502);
  return url;
}

// The free times in the 24 hours from `start`
export async function freeTimes(start: number): Promise<string[]> {
  const q = new URLSearchParams({ eventTypeId: String(EVENT_TYPE_ID), start: new Date(start).toISOString(), end: new Date(start + 86_400_000 - 1000).toISOString() });
  const r = await cal(`/slots?${q}`, "2024-09-04");
  if (!r.ok) throw new CalError(refused(r.status) ? BAD_KEY : "Couldn't load the free times from Cal.com. Try again.", 502);
  return (Object.values(r.data ?? {}) as { start: string }[][]).flat().map((s) => s.start);
}

export async function bookCal(name: string, phone: unknown, start: number) {
  const number = toWaNumber(phone);
  if (isWaUser(phone) || !/^\d{11,15}$/.test(number)) throw new CalError("Cal.com needs a full phone number. Add it to this lead first.", 400);
  return booked(await cal("/bookings", "2026-02-25", {
    method: "POST",
    body: JSON.stringify({
      eventTypeId: EVENT_TYPE_ID,
      start: new Date(start).toISOString(),
      attendee: { name, phoneNumber: `+${number}`, timeZone: "Asia/Kolkata" },
      metadata: { from: FROM_CRM },
    }),
  }));
}

// Moves consultation `id` to `start`, or cancels it when there is no `start` (null: cancelled)
export async function changeCal(id: string, start?: number): Promise<Booked | null> {
  const cancel = start === undefined;
  const { data: row, error } = await supabase.from("crm_consults").select("data").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  const uid = row?.data?.calUid;
  if (!uid) throw new CalError("This consultation is still being saved. Try again in a few seconds.", 409);
  // Tells the webhook that whoever asked is saving the result (see changingInCrm)
  const mark = await supabase.from("crm_consults").update({ data: { ...row.data, crmActionAt: new Date().toISOString() } }).eq("id", id);
  if (mark.error) throw new Error(mark.error.message);
  const path = `/bookings/${encodeURIComponent(uid)}`;
  const body = cancel ? { cancellationReason: "Cancelled by Cradlewell" } : { start: new Date(start).toISOString(), reschedulingReason: "Rescheduled by Cradlewell" };
  const r = await cal(`${path}/${cancel ? "cancel" : "reschedule"}`, "2026-02-25", { method: "POST", body: JSON.stringify(body) });
  if (r.ok) return cancel ? null : booked(r);
  if (refused(r.status)) throw new CalError(BAD_KEY, 502);
  // Already deleted or cancelled over there
  if (goneBooking(uid, await getBooking(uid))) {
    if (cancel) return null;
    throw new CalError("This booking is no longer in Cal.com. Cancel it here and book a new one.", 409);
  }
  return booked(r);
}
