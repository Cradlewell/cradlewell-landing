import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guard";
import { UNSURE, CalError, bookCal, cal, calConnected, changeCal, freeTimes } from "@/lib/cal-api";
import { bookingWrite, goneBooking, toCheck } from "@/lib/cal-bookings";
import { markChanged } from "@/lib/crm-changes";
import { loadCrmRows } from "@/lib/crm-rows";
import { save, type Write } from "@/lib/crm-save";
import { supabase } from "@/lib/supabase-server";
import { shapeCRM, unpack } from "@/components/crm-v2/data";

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

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const failed = (what: string, err: unknown, unclear: string) => {
  if (err instanceof CalError) return fail(err.message, err.status);
  console.error(`[crm/cal ${what}]`, err);
  return fail(unclear, 502);
};

export async function GET(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  if (!calConnected()) return NextResponse.json({ connected: false });
  const start = Date.parse(req.nextUrl.searchParams.get("start") ?? "");
  if (Number.isNaN(start)) return fail("Bad request", 400);
  try {
    return NextResponse.json({ connected: true, slots: await freeTimes(start) });
  } catch (err) {
    return failed("times", err, "Couldn't reach Cal.com. Try again.");
  }
}

export async function POST(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  const body = await req.json().catch(() => null);
  const start = Date.parse(String(body?.start ?? ""));
  try {
    if (body?.action === "cancel") {
      await changeCal(String(body.id ?? ""));
      return NextResponse.json({ ok: true });
    }
    if (Number.isNaN(start)) return fail("Bad request", 400);
    if (body.action === "reschedule") return NextResponse.json(await changeCal(String(body.id ?? ""), start));
    const name = String(body.name ?? "").trim().slice(0, 80);
    if (!name) return fail("Bad request", 400);
    return NextResponse.json(await bookCal(name, body.phone, start));
  } catch (err) {
    return failed(body?.action ?? "book", err, UNSURE);
  }
}

export async function PUT(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  if (!calConnected()) return NextResponse.json({ cancelled: 0 });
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
