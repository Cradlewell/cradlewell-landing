import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { GRAPH, isWaUser, summarizeTemplate, templateMessage, toWaNumber, windowOpen, type TemplateInfo } from "@/lib/whatsapp-core";

// Sending WhatsApp messages, for the CRM inbox and the Claude connector: one set of checks for both.

export const TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
export const WABA_ID = process.env.WHATSAPP_WABA_ID ?? process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;

// Stays under Vercel's 4.5 MB request limit once base64-encoded
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const configured = () => !!(TOKEN && PHONE_ID);
// Messages only go to customers from the live site. Local and preview copies
// refuse to send, so testing can never message a real customer by accident.
export const sendingEnabled = () => configured() && (process.env.VERCEL_ENV === "production" || process.env.WHATSAPP_ALLOW_SEND === "1");
export const sendBlockedReason = () =>
  !configured() ? "WhatsApp isn't set up on the server (access token or phone number id missing)." : "Sending is turned off on this copy of the CRM. It only works on the live site.";

// Why nothing may be sent to this customer, or null. phone is a waKey().
export async function sendBlocked(phone: string) {
  if (!sendingEnabled()) return NextResponse.json({ error: sendBlockedReason() }, { status: 503 });
  // Both number forms may have a row; any opt-out blocks, and a failed check blocks too
  const { data: sessions, error: optErr } = await supabase.from("whatsapp_sessions").select("step").in("wa_phone", [toWaNumber(phone), phone]);
  if (optErr) return NextResponse.json({ error: "Couldn't check whether this customer opted out. Try again." }, { status: 503 });
  if (sessions?.some((s) => s.step === "opted_out")) return NextResponse.json({ error: "This customer replied STOP, so WhatsApp messages to them are blocked." }, { status: 403 });
  return null;
}

async function windowClosed(phone: string) {
  const { data: lastIn } = await supabase
    .from("whatsapp_messages")
    .select("created_at")
    .in("wa_phone", [toWaNumber(phone), phone])
    .eq("direction", "inbound")
    .order("created_at", { ascending: false })
    .limit(1);
  return windowOpen(lastIn?.[0]?.created_at)
    ? null
    : NextResponse.json({ error: "More than 24 hours since the customer's last message. WhatsApp only allows an approved template now.", windowClosed: true }, { status: 409 });
}

// A reply in the 24-hour window
export async function sendText(phone: string, raw: string) {
  const text = raw.trim();
  if (!text) return NextResponse.json({ error: "Write a message first." }, { status: 400 });
  if (text.length > 4096) return NextResponse.json({ error: "WhatsApp messages can be at most 4096 characters." }, { status: 400 });
  const closed = await windowClosed(phone);
  if (closed) return closed;
  return deliver(toWaNumber(phone), { type: "text", text: { body: text, preview_url: true } }, text);
}

// A JPEG/PNG photo (data: URL) with an optional caption, in the 24-hour window
export async function sendImage(phone: string, image: string, rawCaption: string) {
  const caption = rawCaption.trim();
  if (caption.length > 1024) return NextResponse.json({ error: "A photo's caption can be at most 1024 characters." }, { status: 400 });
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!m) return NextResponse.json({ error: "Attach a JPEG or PNG photo." }, { status: 400 });
  const bytes = Buffer.from(m[2], "base64");
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return NextResponse.json({ error: "The photo must be under 3 MB." }, { status: 400 });
  const closed = await windowClosed(phone);
  if (closed) return closed;
  // WhatsApp needs the file uploaded first; the message then points at its media id
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", m[1]);
  form.append("file", new Blob([bytes], { type: m[1] }), m[1] === "image/png" ? "photo.png" : "photo.jpg");
  const up = await fetch(`${GRAPH}/${PHONE_ID}/media`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  const upJson = await up.json().catch(() => ({}));
  if (!up.ok || !upJson?.id) {
    console.error("[crm/whatsapp media] Meta error", up.status, JSON.stringify(upJson?.error ?? upJson));
    return NextResponse.json({ error: `WhatsApp didn't accept the photo${upJson?.error?.message ? `: ${upJson.error.message}` : "."}` }, { status: 502 });
  }
  return deliver(toWaNumber(phone), { type: "image", image: { id: upJson.id, ...(caption ? { caption } : {}) } }, caption ? `📷 Photo\n${caption}` : "📷 Photo", String(upJson.id));
}

// An approved template, at any time
export async function sendTemplate(phone: string, name: string, language: string, vars: unknown[], links: unknown[]) {
  const tpl = (await approvedTemplates()).find((t) => t.name === name && t.language === language);
  if (!tpl) return NextResponse.json({ error: "That template isn't approved in WhatsApp Manager." }, { status: 400 });
  const msg = templateMessage(tpl, vars, links);
  if ("error" in msg) return NextResponse.json({ error: msg.error }, { status: 400 });
  return deliver(toWaNumber(phone), msg.payload, msg.shown);
}

// An alert to the owner's own number (CRM_ALERT_PHONE), through the approved template
// "crm_alert" with one value. Not saved in the inbox: it isn't a customer chat.
export const ALERT_TEMPLATE = "crm_alert";
export async function sendAlert(phone: string, text: string) {
  if (!sendingEnabled()) return NextResponse.json({ error: sendBlockedReason() }, { status: 503 });
  const tpl = (await approvedTemplates()).find((t) => t.name === ALERT_TEMPLATE);
  if (!tpl) return NextResponse.json({ error: `Create the WhatsApp template "${ALERT_TEMPLATE}" and wait for Meta to approve it.` }, { status: 400 });
  const msg = templateMessage(tpl, [text], []);
  if ("error" in msg) return NextResponse.json({ error: msg.error }, { status: 400 });
  return deliver(toWaNumber(phone), msg.payload, msg.shown, null, false);
}

let templateCache: { at: number; list: TemplateInfo[] } | null = null;
export async function approvedTemplates(): Promise<TemplateInfo[]> {
  if (templateCache && Date.now() - templateCache.at < 5 * 60 * 1000) return templateCache.list;
  if (!TOKEN || !WABA_ID) return [];
  const res = await fetch(`${GRAPH}/${WABA_ID}/message_templates?fields=name,language,status,category,components&limit=200`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`);
  const list = ((json?.data ?? []) as Record<string, unknown>[]).filter((t) => t.status === "APPROVED").map(summarizeTemplate);
  templateCache = { at: Date.now(), list };
  return list;
}

// Sends through the Cloud API, then stores the message so it shows in the inbox.
async function deliver(to: string, payload: Record<string, unknown>, shown: string, mediaId: string | null = null, keep = true) {
  const res = await fetch(`${GRAPH}/${PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...(isWaUser(to) ? { recipient: to } : { to }), ...payload }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("[crm/whatsapp send] Meta error", res.status, JSON.stringify(json?.error ?? json));
    const detail = json?.error?.error_data?.details || json?.error?.message;
    return NextResponse.json({ error: `WhatsApp didn't accept the message${detail ? `: ${detail}` : "."}` }, { status: 502 });
  }
  if (!keep) return NextResponse.json({ ok: true });
  const row = {
    id: crypto.randomUUID(),
    wa_phone: to,
    direction: "outbound",
    message: shown,
    wa_message_id: json?.messages?.[0]?.id ?? null,
    media_id: mediaId,
    created_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("whatsapp_messages").insert(row);
  // The message did go out; only the inbox copy failed, so say exactly that
  if (error) {
    console.error("[crm/whatsapp send] stored copy failed", error.message);
    return NextResponse.json({ ok: true, message: row, warning: "Sent, but the CRM couldn't save its copy. It may not show after a refresh." });
  }
  return NextResponse.json({ ok: true, message: row });
}
