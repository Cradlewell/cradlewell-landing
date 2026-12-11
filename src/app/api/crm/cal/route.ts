import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guard";
import { FROM_CRM, bookingWrite, goneBooking, toCheck } from "@/lib/cal-bookings";
import { markChanged } from "@/lib/crm-changes";
import { loadCrmRows } from "@/lib/crm-rows";
import { save, type Write } from "@/lib/crm-save";
import { supabase } from "@/lib/supabase-server";
import { shapeCRM, unpack } from "@/components/crm-v2/data";
import { isWaUser, toWaNumber } from "@/lib/whatsapp-core";

/* ==========================================================================
   Booking a consultation in Cal.com from the CRM (signed-in team only).
   GET  ?start=ISO  → Cal.com's free times in the 24 hours from `start`.
                      { connected: false } until CAL_API_KEY is set in Vercel.
   POST { name, phone, start } → books it and returns what the consultation stores.
   POST { action: "reschedule", id, start } → moves consultation `id`; returns the same.
   POST { action: "cancel", id } → cancels it.
   PUT  → cancels here the upcoming consultations deleted or cancelled in Cal.com.
   The CRM tab saves the result; src/app/api/cal saves it if the tab didn't.
   ========================================================================== */

const EVENT_TYPE_ID = 7737839; // "Care Expert Consultation Call", 30 min on Google Meet
const key = () => process.env.CAL_API_KEY?.trim();
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

const cal = async (path: string, version: string, init: RequestInit = {}) => {
  const res = await fetch(`https://api.cal.com/v2${path}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
    headers: { Authorization: `Bearer ${key()}`, "cal-api-version": version, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) console.error(`[crm/cal] ${path.split("?")[0]} ${res.status}`, body?.error?.message);
  return { ok: res.ok, status: res.status, data: body?.data, message: String(body?.error?.message ?? "") };
};
const refused = (status: number) => status === 401 || status === 403;
const BAD_KEY = "Cal.com didn't accept the API key. Check CAL_API_KEY in Vercel.";
// No clear answer: it may have worked. The webhook brings it into the CRM if so.
const UNSURE = "Cal.com didn't confirm this. Wait a minute and check Consultations before trying again.";
type Reply = Awaited<ReturnType<typeof cal>>;

// The answer to a booking or a move
function booked(r: Reply) {
  if (r.ok && r.data?.uid) {
    const meetUrl = [r.data.meetingUrl, r.data.location].find((u) => /^https:\/\//i.test(u || "")) ?? null;
    return NextResponse.json({ uid: r.data.uid, start: r.data.start, duration: r.data.duration || 30, meetUrl });
  }
  if (refused(r.status)) return fail(BAD_KEY, 502);
  if (/already|available|booked/i.test(r.message)) return fail("That time was just taken. Pick another.", 409);
  if (r.status >= 400 && r.status < 500) return fail(`Cal.com didn't accept this${r.message ? `: ${r.message.slice(0, 200)}` : "."}`, 400);
  return fail(UNSURE, 502);
}

async function change(action: "reschedule" | "cancel", id: string, start: number) {
  const { data: row, error } = await supabase.from("crm_consults").select("data").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  const uid = row?.data?.calUid;
  if (!uid) return fail("This consultation is still being saved. Try again in a few seconds.", 409);
  // Tells the webhook this tab is saving the result (see changingInCrm)
  const mark = await supabase.from("crm_consults").update({ data: { ...row.data, crmActionAt: new Date().toISOString() } }).eq("id", id);
  if (mark.error) throw new Error(mark.error.message);
  const path = `/bookings/${encodeURIComponent(uid)}`;
  const body = action === "cancel" ? { cancellationReason: "Cancelled by Cradlewell" } : { start: new Date(start).toISOString(), reschedulingReason: "Rescheduled by Cradlewell" };
  const r = await cal(`${path}/${action}`, "2026-02-25", { method: "POST", body: JSON.stringify(body) });
  if (r.ok) return action === "cancel" ? NextResponse.json({ ok: true }) : booked(r);
  if (refused(r.status)) return fail(BAD_KEY, 502);
  // Already deleted or cancelled over there
  const gone = goneBooking(uid, await cal(path, "2026-02-25"));
  if (gone) return action === "cancel" ? NextResponse.json({ ok: true }) : fail("This booking is no longer in Cal.com. Cancel it here and book a new one.", 409);
  return booked(r);
}

export async function GET(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  if (!key()) return NextResponse.json({ connected: false });
  const start = Date.parse(req.nextUrl.searchParams.get("start") ?? "");
  if (Number.isNaN(start)) return fail("Bad request", 400);
  const q = new URLSearchParams({ eventTypeId: String(EVENT_TYPE_ID), start: new Date(start).toISOString(), end: new Date(start + 86_400_000 - 1000).toISOString() });
  try {
    const r = await cal(`/slots?${q}`, "2024-09-04");
    if (!r.ok) return fail(refused(r.status) ? BAD_KEY : "Couldn't load the free times from Cal.com. Try again.", 502);
    const slots = (Object.values(r.data ?? {}) as { start: string }[][]).flat().map((s) => s.start);
    return NextResponse.json({ connected: true, slots });
  } catch (err) {
    console.error("[crm/cal GET]", err);
    return fail("Couldn't reach Cal.com. Try again.", 502);
  }
}

export async function POST(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  if (!key()) return fail("Cal.com isn't connected.", 503);
  const body = await req.json().catch(() => null);
  const start = Date.parse(String(body?.start ?? ""));
  if (body?.action === "cancel" || (body?.action === "reschedule" && !Number.isNaN(start))) {
    return change(body.action, String(body.id ?? ""), start).catch((err) => {
      console.error(`[crm/cal ${body.action}]`, err);
      return fail(UNSURE, 502);
    });
  }
  const name = String(body?.name ?? "").trim().slice(0, 80);
  const number = toWaNumber(body?.phone);
  if (Number.isNaN(start) || !name) return fail("Bad request", 400);
  if (isWaUser(body?.phone) || !/^\d{11,15}$/.test(number)) return fail("Cal.com needs a full phone number. Add it to this lead first.", 400);
  try {
    return booked(await cal("/bookings", "2026-02-25", {
      method: "POST",
      body: JSON.stringify({
        eventTypeId: EVENT_TYPE_ID,
        start: new Date(start).toISOString(),
        attendee: { name, phoneNumber: `+${number}`, timeZone: "Asia/Kolkata" },
        metadata: { from: FROM_CRM },
      }),
    }));
  } catch (err) {
    console.error("[crm/cal POST]", err);
    return fail(UNSURE, 502);
  }
}

export async function PUT(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  if (!key()) return NextResponse.json({ cancelled: 0 });
  try {
    const rows = await supabase.from("crm_consults").select("data").eq("data->>status", "scheduled");
    if (rows.error) throw new Error(rows.error.message);
    const uids: string[] = toCheck(rows.data.map((r) => unpack(r.data)), new Date()).map((c: { calUid: string }) => c.calUid);
    if (!uids.length) return NextResponse.json({ cancelled: 0 });
    // One request for all of them, then one for each that's missing from it, to be sure
    const list = await cal("/bookings?status=upcoming&limit=100", "2026-05-01");
    if (!list.ok || !Array.isArray(list.data)) return fail("Couldn't check Cal.com.", 502);
    const there = new Set(list.data.map((b: { uid: string }) => b.uid));
    const gone = (await Promise.all(uids.filter((uid) => !there.has(uid)).map(async (uid: string) => goneBooking(uid, await cal(`/bookings/${encodeURIComponent(uid)}`, "2026-02-25"))))).filter((b) => b !== null);
    let cancelled = 0;
    // One at a time from fresh data: two can be for the same lead, or another tab may have just done it
    for (const b of gone) {
      const write = bookingWrite(shapeCRM(await loadCrmRows()), b, new Date()) as Write | null;
      if (!write) continue;
      await save(write);
      cancelled++;
      console.log(`[crm/cal] ${b.uid} is gone from Cal.com: cancelled on ${write.lead.id}`);
    }
    if (cancelled) await markChanged(supabase); // open CRM tabs load it within seconds
    return NextResponse.json({ cancelled });
  } catch (err) {
    console.error("[crm/cal PUT]", err);
    return fail("Couldn't check Cal.com.", 502);
  }
}
