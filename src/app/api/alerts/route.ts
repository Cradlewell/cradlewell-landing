import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { loadCrm } from "@/lib/crm-rows";
import { rateLimit } from "@/lib/rate-limit";
import { sendAlert } from "@/lib/whatsapp-send";
import { alertsDue, alertText, isQuiet, remember } from "@/lib/crm-alerts";

/* ==========================================================================
   WhatsApp alerts to the owner: new leads nobody contacted, customers waiting
   for a reply and reply windows about to close, by the same rules as My Day.
   Called every 15 minutes by the database's scheduler (migrations/crm-alerts.sql),
   because a Vercel cron on this plan runs once a day. Needs CRM_ALERT_PHONE in Vercel
   and the approved WhatsApp template "crm_alert".
   No key: each alert goes once, only to that number, and the answer is counts only,
   so calling it from outside gains nothing.
   ========================================================================== */

export const maxDuration = 60;
const LOG = "alert-log"; // crm_settings row: which alerts went out, so none goes twice

export async function GET() {
  const phone = process.env.CRM_ALERT_PHONE?.trim();
  if (!phone) return NextResponse.json({ skipped: "CRM_ALERT_PHONE is not set" });
  const now = new Date();
  if (isQuiet(now)) return NextResponse.json({ skipped: "quiet hours" });
  // One check at a time, so two calls can't both send the same alert
  if (await rateLimit("crm-alerts", 1, 60_000)) return NextResponse.json({ skipped: "just checked" }, { status: 429 });

  const [crm, saved] = await Promise.all([loadCrm(true, now), supabase.from("crm_settings").select("data").eq("id", LOG).maybeSingle()]);
  if (saved.error) throw new Error(`alert log: ${saved.error.message}`); // without it every alert would go again
  const log: Record<string, number> = saved.data?.data ?? {};
  const fresh = alertsDue(crm, log, now);
  if (!fresh.length) return NextResponse.json({ sent: 0 });

  const res = await sendAlert(phone, alertText(fresh));
  if (!res.ok) {
    console.error("[alerts] not sent:", (await res.json()).error);
    return NextResponse.json({ sent: 0, error: "WhatsApp didn't take the alert" }, { status: 502 });
  }
  const { error } = await supabase.from("crm_settings").upsert({ id: LOG, data: remember(log, fresh, now), updated_at: now.toISOString() }, { onConflict: "id" });
  if (error) console.error("[alerts] sent, but the log wasn't saved, so it may repeat:", error.message);
  console.log(`[alerts] sent ${fresh.length}`);
  return NextResponse.json({ sent: fresh.length });
}
