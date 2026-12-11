import { NextRequest, NextResponse, after } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { loadCrmRows } from "@/lib/crm-rows";
import { markChanged } from "@/lib/crm-changes";
import { save, type Write } from "@/lib/crm-save";
import { getBooking } from "@/lib/cal-api";
import { bookingWrite, changingInCrm, followBooking, readBooking } from "@/lib/cal-bookings";
import { signatureValid } from "@/lib/whatsapp-core";
import { shapeCRM } from "@/components/crm-v2/data";

/* ==========================================================================
   Cal.com webhook: https://www.cradlewell.com/api/cal
   Set in Cal.com under Settings → Developer → Webhooks, for Booking created,
   rescheduled and cancelled. Each booking lands on the lead with that phone
   number (a new lead if there is none). Nothing is sent to Cal.com or to the
   customer from here. The webhook's secret is CAL_WEBHOOK_SECRET in Vercel;
   without it every request is refused.
   ========================================================================== */

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!signatureValid(raw, `sha256=${req.headers.get("x-cal-signature-256")}`, process.env.CAL_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const booking = readBooking(body);
  if (!booking) return NextResponse.json({ ok: true, ignored: true });

  // Booked, moved or cancelled with the CRM's own buttons: that tab saves it. Look again once it has had time to,
  // so a booking isn't lost if the tab was closed.
  if (booking.fromCrm || (await changedInCrm(booking.oldUid || booking.uid))) {
    after(async () => {
      await new Promise((r) => setTimeout(r, 15_000));
      // Moved, cancelled or deleted since: that has been saved, and this older news would undo it
      if (booking.kind !== "cancelled" && (await followBooking(booking.uid, getBooking).catch(() => null))) return;
      if (await store(booking)) await markChanged(supabase);
    });
    return NextResponse.json({ ok: true });
  }
  const changed = await store(booking);
  if (changed === null) return NextResponse.json({ error: "Couldn't save the booking" }, { status: 500 });
  if (changed) after(() => markChanged(supabase)); // open CRM tabs load it within seconds
  return NextResponse.json({ ok: true });
}

async function changedInCrm(uid: string) {
  const { data } = await supabase.from("crm_consults").select("data").eq("data->>calUid", uid);
  return (data ?? []).some((r) => changingInCrm(r.data, new Date()));
}

// true: saved. false: the CRM already had it. null: it couldn't be saved.
async function store(booking: NonNullable<ReturnType<typeof readBooking>>) {
  // Twice, from fresh data: Cal.com may not send it again, and a lead with this number can appear in between
  for (let attempt = 1; ; attempt++) {
    try {
      const write = bookingWrite(shapeCRM(await loadCrmRows()), booking, new Date()) as Write | null;
      if (write) await save(write);
      console.log(`[cal] ${booking.kind} ${booking.uid}${write ? ` saved on ${write.lead.id}` : ": nothing to change"}`);
      return !!write;
    } catch (err) {
      console.error(`[cal] ${booking.kind} ${booking.uid}, attempt ${attempt}`, err);
      if (attempt === 2) return null;
    }
  }
}
