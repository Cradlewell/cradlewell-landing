import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { babyStageFromText, isOptIn, isOptOut, parseWebhook, waKey, signatureValid, type InboundMessage } from "@/lib/whatsapp-core";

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
    media_id: m.mediaId,
    created_at: m.at,
  });
  // 23505 = already stored. Meta is retrying, often because a step below failed
  // last time, so run them again (each is safe to repeat).
  if (error && error.code !== "23505") throw new Error(`message insert: ${error.message}`);

  const out = isOptOut(m.text);
  if ((out || isOptIn(m.text)) && !(await newerOptKeyword(m))) await setOptOut(m.waPhone, out);
  await touchLead(m);
}

// A STOP/START that Meta re-sends or delivers late must not undo a newer one the
// customer already sent (each message is stored before this runs, so it's there).
async function newerOptKeyword(m: InboundMessage) {
  const { data, error } = await supabase
    .from("whatsapp_messages")
    .select("message")
    .eq("wa_phone", m.waPhone)
    .eq("direction", "inbound")
    .gt("created_at", m.at)
    .limit(200);
  if (error) throw new Error(`opt-out order check: ${error.message}`);
  return (data ?? []).some((r) => isOptOut(r.message) || isOptIn(r.message));
}

// Opt-outs live in whatsapp_sessions.step, as they did with the old bot, so
// existing opt-outs keep working. The CRM refuses to message an opted-out number.
async function setOptOut(waPhone: string, out: boolean) {
  // A failure throws, so Meta retries: a STOP that isn't recorded would let the team message them.
  const { data, error } = await supabase.from("whatsapp_sessions").select("id").eq("wa_phone", waPhone).limit(1);
  if (error) throw new Error(`opt-out lookup: ${error.message}`);
  const step = out ? "opted_out" : "resumed";
  const now = new Date().toISOString();
  const { error: saveErr } = data?.[0]
    ? await supabase.from("whatsapp_sessions").update({ step, updated_at: now }).eq("id", data[0].id)
    : await supabase.from("whatsapp_sessions").insert({ id: crypto.randomUUID(), wa_phone: waPhone, step, created_at: now, updated_at: now });
  if (saveErr) throw new Error(`opt-out save: ${saveErr.message}`);
}

// The message moves the lead's last interaction and asks the team for a reply.
// A new number becomes a new lead so nobody who writes in is lost.
async function touchLead(m: InboundMessage) {
  const phone = waKey(m.waPhone);
  if (!phone) return;
  const { data: matches, error } = await supabase
    .from("leads")
    .select("id, meta, name, baby_status")
    // A foreign lead saved before full numbers were kept has only the last 10 digits
    .in("phone", [phone, phone.slice(-10)])
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`lead lookup: ${error.message}`);
  const lead = matches?.[0] as { id: string; meta: Record<string, unknown> | null; name: string | null; baby_status: string | null } | undefined;
  // "My baby was born…" / "I'm 7 months pregnant…": the care stage the message states
  const said = babyStageFromText(m.text);
  if (lead) {
    const patch: Record<string, unknown> = { last_activity_at: m.at };
    // Only the meta keys to set; merged in the database so a CRM edit saved at the same moment isn't overwritten
    const metaSet: Record<string, unknown> = {};
    if (m.wantsReply) metaSet.needsReply = true;
    // The CRM keeps the care stage in meta.careKind, falling back to baby_status
    const bs = String(lead.baby_status ?? "").toLowerCase();
    const current = lead.meta?.careKind ?? (/born/.test(bs) ? "B" : /expect|due/.test(bs) ? "P" : null);
    // A birth moves an Expecting lead to Born; "expecting" only fills in an unknown
    // stage, so a born baby is never moved back to Expecting
    if ((said === "B" && current !== "B") || (said === "P" && current == null)) {
      Object.assign(metaSet, { careKind: said, careKindFrom: { source: "WhatsApp message", at: m.at } });
      patch.baby_status = said === "B" ? "Born" : "Expecting";
    }
    if (Object.keys(metaSet).length) {
      const { error: metaErr } = await supabase.rpc("merge_lead_meta", { p_id: lead.id, p_set: metaSet, p_unset: [] });
      if (metaErr) throw new Error(`lead meta: ${metaErr.message}`);
    }
    if ((!lead.name || lead.name === "WhatsApp User") && m.profileName) patch.name = m.profileName;
    const { error: upErr } = await supabase.from("leads").update(patch).eq("id", lead.id);
    if (upErr) throw new Error(`lead update: ${upErr.message}`);
    return;
  }
  // Created now, not at the message time: customer IDs are numbered in the order leads are
  // saved, so a message Meta delivers late must not date its lead before earlier IDs
  const created = new Date().toISOString();
  const { error: insErr } = await supabase.from("leads").insert({
    id: crypto.randomUUID(),
    name: m.profileName || "WhatsApp User",
    phone,
    whatsapp: phone,
    source: "WhatsApp",
    stage: "New",
    owner: "Unassigned",
    temperature: "Cold",
    baby_status: said === "B" ? "Born" : said === "P" ? "Expecting" : "",
    service_required: "",
    lead_date: created,
    last_activity_at: m.at,
    created_at: created,
    meta: { needsReply: m.wantsReply, ...(said ? { careKind: said, careKindFrom: { source: "WhatsApp message", at: m.at } } : {}) },
  });
  // Two messages from a new number at once: the other call created the lead
  if (insErr && insErr.code !== "23505") throw new Error(`lead insert: ${insErr.message}`);
}
