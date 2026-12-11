import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { GRAPH, isWaUser, toWaNumber, windowOpen } from "@/lib/whatsapp-core";

// Sending WhatsApp messages, for the CRM inbox and the Claude connector: one set of checks for both.

export const TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
export const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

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

export async function windowClosed(phone: string) {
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

// Sends through the Cloud API, then stores the message so it shows in the inbox.
export async function deliver(to: string, payload: Record<string, unknown>, shown: string, mediaId: string | null = null) {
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
