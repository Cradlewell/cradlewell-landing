import { NextRequest, NextResponse, after } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { loadCrmRows } from "@/lib/crm-rows";
import { markChanged } from "@/lib/crm-changes";
import { save, type Write } from "@/lib/crm-save";
import { bookingWrite, readBooking } from "@/lib/cal-bookings";
import { signatureValid } from "@/lib/whatsapp-core";
import { shapeCRM } from "@/components/crm-v2/data";

/* ==========================================================================
   Cal.com webhook: https://www.cradlewell.com/api/cal
   Set in Cal.com under Settings → Developer → Webhooks, for Booking created,
   rescheduled and cancelled. Each booking lands on the lead with that phone
   number (a new lead if there is none). One way only: nothing is sent to Cal.com
   or to the customer. The webhook's secret is CAL_WEBHOOK_SECRET in Vercel;
   without it every request is refused.
   ========================================================================== */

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

  // Twice, from fresh data: Cal.com may not send it again, and a lead with this number can appear in between
  for (let attempt = 1; ; attempt++) {
    try {
      const write = bookingWrite(shapeCRM(await loadCrmRows()), booking, new Date()) as Write | null;
      if (write) {
        await save(write);
        after(() => markChanged(supabase)); // open CRM tabs load it within seconds
      }
      console.log(`[cal] ${booking.kind} ${booking.uid}${write ? ` saved on ${write.lead.id}` : ": nothing to change"}`);
      return NextResponse.json({ ok: true });
    } catch (err) {
      console.error(`[cal] ${booking.kind} ${booking.uid}, attempt ${attempt}`, err);
      if (attempt === 2) return NextResponse.json({ error: "Couldn't save the booking" }, { status: 500 });
    }
  }
}
