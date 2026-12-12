import { NextRequest, NextResponse, after } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { markChanged } from "@/lib/crm-changes";
import { babyStageFromText, isOptIn, isOptOut, isWaUser, parseWebhook, toWaNumber, waKey, signatureValid, type InboundMessage } from "@/lib/whatsapp-core";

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
  const { messages, statuses, accountUpdates, idChanges } = parseWebhook(body as Record<string, unknown>);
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
    for (const c of idChanges) await changeUserId(c.from, c.to);
    for (const m of messages) await storeInbound(await identify(m));
  } catch (err) {
    console.error("[WA] webhook failed:", err);
    return NextResponse.json({ error: "Retry" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

const orThrow = <T>({ data, error }: { data: T; error: { message: string } | null }, what: string): T => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

// Keeps one person in one chat, whether WhatsApp sends their phone number, their user ID or both.
async function identify(m: InboundMessage): Promise<InboundMessage> {
  const id = m.waUserId;
  if (!id) return m;
  if (isWaUser(m.waPhone)) {
    // No number this time: someone whose number we already know stays under it
    const known = orThrow(await supabase.from("leads").select("phone").eq("meta->>waUserId", id).not("phone", "like", "%.%").order("created_at", { ascending: true }).limit(1), "user id lookup");
    return known?.[0] ? { ...m, waPhone: toWaNumber(known[0].phone) } : m;
  }
  // The number is known now: bring along what they sent before under their user ID
  const before = orThrow(await supabase.from("leads").select("id").eq("phone", id).limit(1), "user id lead lookup");
  if (before?.[0]) {
    const phone = waKey(m.waPhone);
    const owner = orThrow(await supabase.from("leads").select("id").in("phone", [phone, phone.slice(-10)]).limit(1), "number lookup");
    if (owner?.[0]) {
      // Already a lead under the number: the chat joins it, and the numberless lead stops asking for a reply
      orThrow(await supabase.rpc("wa_move_chat", { p_old: id, p_new: m.waPhone }), "move chat");
      orThrow(await supabase.rpc("merge_lead_meta", { p_id: before[0].id, p_set: { needsReply: false }, p_unset: [] }), "duplicate lead");
    } else orThrow(await supabase.from("leads").update({ phone, whatsapp: phone }).eq("id", before[0].id), "add number"); // a trigger moves the chat
  }
  return m;
}

async function changeUserId(from: string, to: string) {
  const { error } = await supabase.from("leads").update({ phone: to, whatsapp: to }).eq("phone", from); // a trigger moves the chat
  if (error?.code === "23505") orThrow(await supabase.rpc("wa_move_chat", { p_old: from, p_new: to }), "move chat");
  else if (error) throw new Error(`user id change: ${error.message}`);
  const linked = orThrow(await supabase.from("leads").select("id").eq("meta->>waUserId", from), "user id change lookup");
  for (const l of linked ?? []) orThrow(await supabase.rpc("merge_lead_meta", { p_id: l.id, p_set: { waUserId: to }, p_unset: [] }), "user id change save");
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
  // The owner answering an alert is not a lead, and would only set off another alert
  if (process.env.CRM_ALERT_PHONE && phone === waKey(process.env.CRM_ALERT_PHONE)) return;
  const { data: matches, error } = await supabase
    .from("leads")
    .select("id, phone, meta, name, baby_status")
    // A foreign lead saved before full numbers were kept has only the last 10 digits
    .in("phone", isWaUser(phone) ? [phone] : [phone, phone.slice(-10)])
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw new Error(`lead lookup: ${error.message}`);
  const lead = matches?.[0] as { id: string; phone: string; meta: Record<string, unknown> | null; name: string | null; baby_status: string | null } | undefined;
  // "My baby was born…" / "I'm 7 months pregnant…": the care stage the message states
  const said = babyStageFromText(m.text);
  if (lead) {
    const patch: Record<string, unknown> = { last_activity_at: m.at };
    // Only the meta keys to set; merged in the database so a CRM edit saved at the same moment isn't overwritten
    const metaSet: Record<string, unknown> = {};
    if (m.wantsReply) metaSet.needsReply = true;
    // Remembered now, so a later message without the number still finds this lead
    if (m.waUserId && lead.phone === phone && lead.meta?.waUserId !== m.waUserId) metaSet.waUserId = m.waUserId;
    if (m.username && lead.meta?.waUsername !== m.username) metaSet.waUsername = m.username;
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
    // Only for a new care stage, name or username: the message itself already shows in open tabs, so most need no reload
    if (patch.baby_status || patch.name || metaSet.waUsername) after(() => markChanged(supabase));
    return;
  }
  if (m.type === "system") return; // a notice about an account isn't an enquiry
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
    meta: { needsReply: m.wantsReply, ...(m.waUserId ? { waUserId: m.waUserId } : {}), ...(m.username ? { waUsername: m.username } : {}), ...(said ? { careKind: said, careKindFrom: { source: "WhatsApp message", at: m.at } } : {}) },
  });
  // Two messages from a new number at once: the other call created the lead
  if (insErr && insErr.code !== "23505") throw new Error(`lead insert: ${insErr.message}`);
  after(() => markChanged(supabase)); // open CRM tabs load the new lead within seconds
}
