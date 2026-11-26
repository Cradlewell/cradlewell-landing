import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { isOptIn, isOptOut, last10, parseWebhook, signatureValid, type InboundMessage } from "@/lib/whatsapp-core";

/* ==========================================================================
   WhatsApp Cloud API webhook (Meta calls this; set it as the callback URL).
   GET  → Meta's one-time verification handshake.
   POST → incoming messages and delivery receipts. Messages are stored for the
          CRM inbox and linked to a lead (created for a new number). Nothing is
          sent back automatically: the team replies from the CRM inbox.
   Every POST must carry Meta's signature (WHATSAPP_APP_SECRET).
   ========================================================================== */

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!process.env.WHATSAPP_APP_SECRET) {
    console.error("[WA] WHATSAPP_APP_SECRET is not set, so webhook calls can't be verified and are rejected");
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }
  if (!signatureValid(raw, req.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const { messages, statuses, accountUpdates } = parseWebhook(body as Record<string, unknown>);
  const now = new Date().toISOString();

  // A failure here returns 500 so Meta retries the delivery (stored messages are
  // de-duplicated by their WhatsApp id, so a retry never doubles them).
  try {
    for (const value of accountUpdates) {
      console.error("[WA] account_update from Meta:", JSON.stringify(value));
      await supabase.from("whatsapp_events").insert({ id: crypto.randomUUID(), event_type: "account_update", payload: value, created_at: now });
    }
    if (statuses.length) {
      const { error } = await supabase.from("whatsapp_events").insert(
        statuses.map((s) => ({ id: crypto.randomUUID(), event_type: "message_status", payload: s, created_at: now }))
      );
      if (error) throw new Error(`status insert: ${error.message}`);
    }
    for (const m of messages) await storeInbound(m);
  } catch (err) {
    console.error("[WA] webhook failed:", err);
    return NextResponse.json({ error: "Retry" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

async function storeInbound(m: InboundMessage) {
  const { error } = await supabase.from("whatsapp_messages").insert({
    id: crypto.randomUUID(),
    wa_phone: m.waPhone,
    direction: "inbound",
    message: m.text,
    wa_message_id: m.waMessageId,
    created_at: m.at,
  });
  if (error?.code === "23505") return; // already stored: Meta delivered it twice
  if (error) throw new Error(`message insert: ${error.message}`);

  if (isOptOut(m.text)) await setOptOut(m.waPhone, true);
  else if (isOptIn(m.text)) await setOptOut(m.waPhone, false);
  await touchLead(m);
}

// Opt-outs live in whatsapp_sessions.step, as they did with the old bot, so
// existing opt-outs keep working. The CRM refuses to message an opted-out number.
async function setOptOut(waPhone: string, out: boolean) {
  const { data } = await supabase.from("whatsapp_sessions").select("id").eq("wa_phone", waPhone).limit(1);
  const step = out ? "opted_out" : "resumed";
  if (data?.[0]) await supabase.from("whatsapp_sessions").update({ step, updated_at: new Date().toISOString() }).eq("id", data[0].id);
  else await supabase.from("whatsapp_sessions").insert({ id: crypto.randomUUID(), wa_phone: waPhone, step, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
}

// The message moves the lead's last interaction and asks the team for a reply.
// A new number becomes a new lead so nobody who writes in is lost.
async function touchLead(m: InboundMessage) {
  const phone = last10(m.waPhone);
  if (!phone) return;
  const { data: matches, error } = await supabase
    .from("leads")
    .select("id, meta, name")
    .eq("phone", phone)
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`lead lookup: ${error.message}`);
  const lead = matches?.[0] as { id: string; meta: Record<string, unknown> | null; name: string | null } | undefined;
  if (lead) {
    const patch: Record<string, unknown> = { last_activity_at: m.at };
    if (m.wantsReply) patch.meta = { ...(lead.meta ?? {}), needsReply: true };
    if ((!lead.name || lead.name === "WhatsApp User") && m.profileName) patch.name = m.profileName;
    const { error: upErr } = await supabase.from("leads").update(patch).eq("id", lead.id);
    if (upErr) throw new Error(`lead update: ${upErr.message}`);
    return;
  }
  const { error: insErr } = await supabase.from("leads").insert({
    id: crypto.randomUUID(),
    name: m.profileName || "WhatsApp User",
    phone,
    whatsapp: phone,
    source: "WhatsApp",
    stage: "New",
    owner: "Unassigned",
    temperature: "Cold",
    baby_status: "",
    service_required: "",
    lead_date: m.at,
    last_activity_at: m.at,
    created_at: m.at,
    meta: { needsReply: m.wantsReply },
  });
  // Two messages from a new number at once: the other call created the lead
  if (insErr && insErr.code !== "23505") throw new Error(`lead insert: ${insErr.message}`);
}
