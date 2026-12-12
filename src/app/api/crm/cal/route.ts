import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guard";
import { UNSURE, CalError, bookCal, bookingLink, cal, calConnected, changeCal, freeTimes, getBooking } from "@/lib/cal-api";
import { bookingWrite, followBooking, toCheck } from "@/lib/cal-bookings";
import { markChanged } from "@/lib/crm-changes";
import { loadCrmRows } from "@/lib/crm-rows";
import { save, type Write } from "@/lib/crm-save";
import { supabase } from "@/lib/supabase-server";
import { shapeCRM, unpack } from "@/components/crm-v2/data";

/* ==========================================================================
   Booking a consultation in Cal.com from the CRM (signed-in team only).
   GET  ?start=ISO  → Cal.com's free times in the 24 hours from `start`.
   GET  ?link=1     → the consultation's public booking page, to share on WhatsApp.
                      { connected: false } until CAL_API_KEY is set in Vercel.
   POST { name, phone, start } → books it and returns what the consultation stores.
   POST { action: "reschedule", id, start } → moves consultation `id`; returns the same.
   POST { action: "cancel", id } → cancels it.
   PUT  → cancels or moves here the upcoming consultations that were deleted, cancelled or moved in Cal.com.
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
  if (req.nextUrl.searchParams.get("link")) {
    try {
      return NextResponse.json({ connected: true, link: await bookingLink() });
    } catch (err) {
      return failed("link", err, "Couldn't reach Cal.com. Try again.");
    }
  }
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
  if (!calConnected()) return NextResponse.json({ changed: 0 });
  try {
    const rows = await supabase.from("crm_consults").select("data").eq("data->>status", "scheduled");
    if (rows.error) throw new Error(rows.error.message);
    const uids: string[] = toCheck(rows.data.map((r) => unpack(r.data)), new Date()).map((c: { calUid: string }) => c.calUid);
    if (!uids.length) return NextResponse.json({ changed: 0 });
    // One request for all of them, then one for each that's missing from it, to be sure
    const list = await cal("/bookings?status=upcoming&limit=100", "2026-05-01");
    if (!list.ok || !Array.isArray(list.data)) return fail("Couldn't check Cal.com.", 502);
    const there = new Set(list.data.map((b: { uid: string }) => b.uid));
    const news = (await Promise.all(uids.filter((uid) => !there.has(uid)).map((uid) => followBooking(uid, getBooking)))).filter((b) => b !== null);
    let changed = 0;
    // One at a time from fresh data: two can be for the same lead, or another tab may have just done it
    for (const b of news) {
      const crm = shapeCRM(await loadCrmRows());
      const was = "oldUid" in b ? b.oldUid : b.uid;
      if (!crm.consults.some((c: { calUid?: string; status?: string }) => c.calUid === was && c.status === "scheduled")) continue;
      const write = bookingWrite(crm, b, new Date()) as Write | null;
      if (!write) continue;
      await save(write);
      changed++;
      console.log(`[crm/cal] ${was} was ${b.kind} in Cal.com: saved on ${write.lead.id}`);
    }
    if (changed) await markChanged(supabase); // open CRM tabs load it within seconds
    return NextResponse.json({ changed });
  } catch (err) {
    console.error("[crm/cal PUT]", err);
    return fail("Couldn't check Cal.com.", 502);
  }
}
