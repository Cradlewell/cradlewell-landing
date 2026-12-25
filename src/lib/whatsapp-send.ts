import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase-server";
import { BLOCKED_STEPS, GRAPH, STOPPED_STEPS, blockBody, blockStep, isWaUser, summarizeTemplate, templateMessage, toWaNumber, welcomeTemplate, windowOpen, type TemplateInfo } from "@/lib/whatsapp-core";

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
  if (sessions?.some((s) => BLOCKED_STEPS.includes(s.step))) return NextResponse.json({ error: "You blocked this number. Unblock it to message them." }, { status: 403 });
  if (sessions?.some((s) => STOPPED_STEPS.includes(s.step))) return NextResponse.json({ error: "This customer replied STOP, so WhatsApp messages to them are blocked." }, { status: 403 });
  return null;
}

// Blocks or unblocks a contact on WhatsApp itself (a blocked number can't message the business),
// then saves it so the inbox shows it. phone is a waKey().
export async function setBlocked(phone: string, block: boolean) {
  if (!sendingEnabled()) return NextResponse.json({ error: sendBlockedReason() }, { status: 503 });
  const { data: rows, error } = await supabase.from("whatsapp_sessions").select("id, step").in("wa_phone", [toWaNumber(phone), phone]);
  if (error) return NextResponse.json({ error: "Couldn't check this number. Try again." }, { status: 503 });
  try {
    const res = await fetch(`${GRAPH}/${PHONE_ID}/block_users`, {
      method: block ? "POST" : "DELETE",
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(blockBody(phone)),
    });
    const j = await res.json().catch(() => ({}));
    // A request can partly fail: the reason for this one number is in failed_users
    const failed = j?.block_users?.failed_users?.[0]?.errors?.[0];
    if (!res.ok || failed) {
      const code = Number(failed?.code ?? j?.error?.code);
      const why = block && code === 131047 ? "WhatsApp only lets you block someone who messaged you in the last 24 hours." : failed?.message || j?.error?.message || `WhatsApp refused (error ${res.status}).`;
      return NextResponse.json({ error: why }, { status: 400 });
    }
  } catch (err) {
    console.error("[whatsapp block]", err);
    return NextResponse.json({ error: "Couldn't reach WhatsApp. Try again." }, { status: 502 });
  }
  const step = blockStep(!!rows?.some((r) => STOPPED_STEPS.includes(r.step)), block);
  const now = new Date().toISOString();
  const { error: saveErr } = rows?.length
    ? await supabase.from("whatsapp_sessions").update({ step, updated_at: now }).in("id", rows.map((r) => r.id))
    : await supabase.from("whatsapp_sessions").insert({ id: crypto.randomUUID(), wa_phone: toWaNumber(phone), step, created_at: now, updated_at: now });
  if (saveErr) {
    console.error("[whatsapp block save]", saveErr.message);
    return NextResponse.json({ error: `${block ? "Blocked" : "Unblocked"} on WhatsApp, but the CRM couldn't save it. Try again.` }, { status: 500 });
  }
  return NextResponse.json({ ok: true, blocked: block });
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

// What WhatsApp takes, by file type: how it's sent and the label the inbox stores (the same labels
// incoming files get, so the inbox shows a player or a document card for them)
const FILE_KINDS: Record<string, "document" | "audio" | "video"> = {
  "application/pdf": "document",
  "application/msword": "document",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "document",
  "application/vnd.ms-excel": "document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "document",
  "application/vnd.ms-powerpoint": "document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "document",
  "text/plain": "document",
  "audio/ogg": "audio",
  "audio/mpeg": "audio",
  "audio/mp4": "audio",
  "audio/aac": "audio",
  "audio/amr": "audio",
  "video/mp4": "video",
  "video/3gpp": "video",
};

// A document, voice note or video (data: URL) in the 24-hour window. Photos go through sendImage.
export async function sendFile(phone: string, file: string, rawName: string, rawCaption: string) {
  const caption = rawCaption.trim();
  if (caption.length > 1024) return NextResponse.json({ error: "A file's caption can be at most 1024 characters." }, { status: 400 });
  const m = /^data:([\w.+-]+\/[\w.+-]+)(?:;[^,;]*)*;base64,([A-Za-z0-9+/=]+)$/.exec(file);
  const type = m?.[1].toLowerCase() ?? "";
  const kind = FILE_KINDS[type];
  if (!m || !kind) return NextResponse.json({ error: "WhatsApp takes PDF, Word, Excel, PowerPoint or text documents, MP4 videos and OGG, MP3, AAC or M4A audio." }, { status: 400 });
  const bytes = Buffer.from(m[2], "base64");
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return NextResponse.json({ error: "The file must be under 3 MB." }, { status: 400 });
  // Keep the name a plain file name: it is shown to the customer
  const name = rawName.replace(/[\\/:*?"<>|\r\n]+/g, " ").trim().slice(0, 120) || (kind === "audio" ? "voice-note.ogg" : kind === "video" ? "video.mp4" : "document");
  const closed = await windowClosed(phone);
  if (closed) return closed;
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", type);
  form.append("file", new Blob([bytes], { type }), name);
  const up = await fetch(`${GRAPH}/${PHONE_ID}/media`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  const upJson = await up.json().catch(() => ({}));
  if (!up.ok || !upJson?.id) {
    console.error("[crm/whatsapp media] Meta error", up.status, JSON.stringify(upJson?.error ?? upJson));
    return NextResponse.json({ error: `WhatsApp didn't accept the file${upJson?.error?.message ? `: ${upJson.error.message}` : "."}` }, { status: 502 });
  }
  const id = String(upJson.id);
  // Audio can't carry a caption on WhatsApp
  if (kind === "audio") return deliver(toWaNumber(phone), { type: "audio", audio: { id } }, "🎙 Voice note", id);
  if (kind === "video") return deliver(toWaNumber(phone), { type: "video", video: { id, ...(caption ? { caption } : {}) } }, caption ? `🎥 Video · ${caption}` : "🎥 Video", id);
  return deliver(toWaNumber(phone), { type: "document", document: { id, filename: name, ...(caption ? { caption } : {}) } }, caption ? `📄 ${name} · ${caption}` : `📄 ${name}`, id);
}

// An approved template, at any time
export async function sendTemplate(phone: string, name: string, language: string, vars: unknown[], links: unknown[]) {
  const tpl = (await approvedTemplates()).find((t) => t.name === name && t.language === language);
  if (!tpl) return NextResponse.json({ error: "That template isn't approved in WhatsApp Manager." }, { status: 400 });
  let withMedia = tpl;
  if (tpl.headerMedia) {
    try {
      withMedia = { ...tpl, headerMedia: { ...tpl.headerMedia, id: await sampleMediaId(tpl.headerMedia.link) } };
    } catch (err) {
      console.error("[crm/whatsapp template media]", err);
      return NextResponse.json({ error: `Couldn't attach the template's ${tpl.headerMedia.type}. Nothing was sent. Try again in a minute.` }, { status: 502 });
    }
  }
  const msg = templateMessage(withMedia, vars, links);
  if ("error" in msg) return NextResponse.json({ error: msg.error }, { status: 400 });
  return deliver(toWaNumber(phone), msg.payload, msg.shown);
}

// The automatic welcome to a new website enquiry. Returns why it wasn't sent, or null
// (also when there is nothing to send, or on a copy of the site that never sends).
export async function sendWelcome(phone: string, name: string): Promise<string | null> {
  const t = welcomeTemplate(name);
  if (!sendingEnabled()) return null;
  if (!/^[6-9]\d{9}$/.test(phone)) return "That isn't a valid Indian mobile number.";
  try {
    const res = (await sendBlocked(phone)) ?? (await sendTemplate(phone, t.name, "en", t.vars, []));
    return res.ok ? null : String((await res.json()).error);
  } catch (err) {
    console.error("[lead welcome]", err);
    return "Couldn't reach WhatsApp.";
  }
}

// WhatsApp can't fetch a template's sample from Meta's own link (403), so upload it once and send by id.
// Uploaded media lasts 30 days; reuse it for a day.
const sampleIds = new Map<string, { id: string; at: number }>();
async function sampleMediaId(link: string): Promise<string> {
  const key = link.split("?")[0];
  const hit = sampleIds.get(key);
  if (hit && Date.now() - hit.at < 24 * 3600e3) return hit.id;
  const res = await fetch(link);
  if (!res.ok) throw new Error(`sample download HTTP ${res.status}`);
  const type = (res.headers.get("content-type") || "video/mp4").split(";")[0];
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", type);
  form.append("file", new Blob([await res.arrayBuffer()], { type }), type.startsWith("video") ? "video.mp4" : "file");
  const up = await fetch(`${GRAPH}/${PHONE_ID}/media`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: form });
  const json = await up.json().catch(() => ({}));
  if (!up.ok || !json?.id) throw new Error(`media upload: ${JSON.stringify(json?.error ?? json)}`);
  sampleIds.set(key, { id: String(json.id), at: Date.now() });
  return String(json.id);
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
  const approved = ((json?.data ?? []) as Record<string, unknown>[]).filter((t) => t.status === "APPROVED");
  // Media headers are sent with the template's sample: measure it, since WhatsApp caps the size
  await Promise.all(approved.map(async (t) => {
    const header = (t.components as Record<string, any>[] | undefined)?.find((c) => c.type === "HEADER");
    const link = header?.example?.header_handle?.[0];
    if (!link || header?.format === "TEXT") return;
    const head = await fetch(link, { method: "HEAD" }).catch(() => null);
    t.headerBytes = Number(head?.ok ? head.headers.get("content-length") : 0) || 0;
  }));
  const list = approved.map((t) => summarizeTemplate(t));
  templateCache = { at: Date.now(), list };
  return list;
}

// Sends through the Cloud API, then stores the message so it shows in the inbox.
async function deliver(to: string, payload: Record<string, unknown>, shown: string, mediaId: string | null = null) {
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
