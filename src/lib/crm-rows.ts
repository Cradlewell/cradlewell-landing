import { supabase, fetchAllPages } from "@/lib/supabase-server";
import { waKey } from "@/lib/whatsapp-core";
import { shapeCRM } from "@/components/crm-v2/data";
import { buildChats, EMPTY_WA, mergeWa, RECENT_MS } from "@/components/crm-v2/whatsapp-inbox";

type Row = Record<string, unknown>;

async function all(table: string, order = "id") {
  return fetchAllPages<Row>((from, to) =>
    supabase.from(table).select("*").order(order, { ascending: true }).range(from, to)
  );
}

// Every collection the CRM needs, as raw rows (shapeCRM in crm-v2/data.js turns them into what it shows)
export async function loadCrmRows() {
  const [leads, followups, closures, activity, consults, timelines, settings] = await Promise.all([
    all("leads"),
    all("followups"),
    all("closures"),
    all("activity_logs"),
    all("crm_consults"),
    all("crm_timelines", "lead_id"),
    all("crm_settings"),
  ]);
  return { leads, followups, closures, activity, consults, timelines, settings };
}

// The CRM as its pages see it, plus WhatsApp chats when asked: true = the last 30 days, a number = that many days
// shortcut: reads every lead on each call, as the CRM does when it opens; query only what a
// tool needs once there are many thousands of leads.
export async function loadCrm(chats: unknown, now: Date) {
  const [rows, wa] = await Promise.all([loadCrmRows(), chats ? loadWa(now, typeof chats === "number" ? chats * 86_400_000 : RECENT_MS) : null]);
  const crm = shapeCRM(rows);
  return { ...crm, chats: wa ? buildChats({ wa: mergeWa(EMPTY_WA, wa, now), leads: crm.leads, now }) : [] };
}

// shortcut: loads every number's messages to read one chat; query that one number's
// messages once there are many more.
async function loadWa(now: Date, backMs: number) {
  const since = new Date(now.getTime() - backMs).toISOString();
  const [messages, optedOut] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase.from("whatsapp_messages").select("id, wa_phone, direction, message, created_at").gt("created_at", since).order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to)
    ),
    supabase.from("whatsapp_sessions").select("wa_phone").eq("step", "opted_out"),
  ]);
  if (optedOut.error) throw new Error(`opt-outs: ${optedOut.error.message}`);
  return { messages, optedOut: optedOut.data.map((r) => waKey(r.wa_phone)) };
}
