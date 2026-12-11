import { NextRequest, NextResponse } from "next/server";
import { supabase, fetchAllPages } from "@/lib/supabase-server";
import { requireAuth } from "@/lib/auth-guard";
import { CLAUDE_SAVED } from "@/lib/crm-rows";
import { GRAPH, fillTemplate, isWaUser, linkValue, summarizeTemplate, templateComponents, toWaNumber, waKey, windowOpen, type TemplateInfo } from "@/lib/whatsapp-core";

/* ==========================================================================
   CRM WhatsApp inbox (signed-in team only).
   GET  ?since=ISO      → messages and delivery receipts after `since` (all on
                          first load), opted-out numbers, whether sending works, and
                          when Claude last saved something (the CRM reloads if that changed).
   GET  ?templates=1    → approved message templates from Meta.
   GET  ?media=ID       → a chat photo, video, voice note or document, fetched from Meta (it needs our token, so the browser can't).
   POST { action: "send", phone, text }                       → reply in the 24-hour window
   POST { action: "image", phone, image, text }               → a JPEG/PNG photo (data: URL) with an
        optional caption, in the 24-hour window (e.g. the payment QR code)
   POST { action: "template", phone, name, language, vars, links } → approved template (any time);
        links: one value per link button (a full link or just its end)
   phone is a number, or a WhatsApp user ID for someone who hides theirs.
   DELETE ?phone=10 digits → deletes that number's chat from the CRM (not from the customer's
        phone). The lead and any STOP opt-out stay.
   ========================================================================== */

const TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const WABA_ID = process.env.WHATSAPP_WABA_ID ?? process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;

// Stays under Vercel's 4.5 MB request limit once base64-encoded
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const configured = () => !!(TOKEN && PHONE_ID);
// Messages only go to customers from the live site. Local and preview copies
// refuse to send, so testing can never message a real customer by accident.
const sendingEnabled = () => configured() && (process.env.VERCEL_ENV === "production" || process.env.WHATSAPP_ALLOW_SEND === "1");
const sendBlockedReason = () =>
  !configured() ? "WhatsApp isn't set up on the server (access token or phone number id missing)." : "Sending is turned off on this copy of the CRM. It only works on the live site.";

// created_at: when the customer sent it (can be hours before it reaches us). received_at: when it was stored.
type MsgRow = { id: string; wa_phone: string; direction: string; message: string; created_at: string; received_at: string; wa_message_id: string | null; media_id: string | null };
// Only the receipt fields the inbox uses, read straight out of the stored payload
type EventRow = { wamid: string | null; status: string | null; err_title: string | null; err_message: string | null; created_at: string };

export async function GET(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  const p = req.nextUrl.searchParams;
  if (p.get("templates")) return listTemplates();
  if (p.has("media")) return mediaFile(p.get("media") ?? "", req.headers.get("range"));

  const since = p.get("since");
  const sinceIso = since && !Number.isNaN(Date.parse(since)) ? new Date(since).toISOString() : null;
  // Look back a minute past the cursor: a row stamped just before it can commit just after
  // the last poll read. The inbox keys rows by id, so repeats are dropped.
  const fromIso = sinceIso ? new Date(Date.parse(sinceIso) - 60_000).toISOString() : null;
  try {
    const [messages, events, optedOut, claude] = await Promise.all([
      fetchAllPages<MsgRow>((from, to) => {
        let q = supabase.from("whatsapp_messages").select("id, wa_phone, direction, message, created_at, received_at, wa_message_id, media_id");
        if (fromIso) q = q.gt("received_at", fromIso);
        return q.order("received_at", { ascending: true }).range(from, to);
      }),
      fetchAllPages<EventRow>((from, to) => {
        let q = supabase.from("whatsapp_events").select("wamid:payload->>wamid, status:payload->>status, err_title:payload->errors->0->>title, err_message:payload->errors->0->>message, created_at").eq("event_type", "message_status");
        if (fromIso) q = q.gt("created_at", fromIso);
        return q.order("created_at", { ascending: true }).range(from, to);
      }),
      supabase.from("whatsapp_sessions").select("wa_phone").eq("step", "opted_out"),
      supabase.from("crm_settings").select("updated_at").eq("id", CLAUDE_SAVED).maybeSingle(),
    ]);
    // Only the receipts for messages the team sent matter to the inbox
    const statuses = events
      .filter((e) => e.wamid && e.status)
      .map((e) => [e.wamid, e.status, e.created_at, e.err_title || e.err_message || null]);
    // Both are server times (event created_at is set when the webhook stores it)
    const cursor = [messages.at(-1)?.received_at, events.at(-1)?.created_at, sinceIso].filter(Boolean).sort().at(-1) ?? null;
    return NextResponse.json({
      messages,
      statuses,
      optedOut: (optedOut.data ?? []).map((r) => waKey(r.wa_phone)),
      cursor,
      claudeSavedAt: claude.data?.updated_at ?? null,
      canSend: sendingEnabled(),
      sendBlockedReason: sendingEnabled() ? null : sendBlockedReason(),
    });
  } catch (err) {
    console.error("[crm/whatsapp GET]", err);
    return NextResponse.json({ error: "Couldn't load WhatsApp messages" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const phone = waKey(body.phone);
  if (!isWaUser(phone) && (phone.length < 10 || phone.length > 15)) return NextResponse.json({ error: "That isn't a valid mobile number." }, { status: 400 });
  if (!sendingEnabled()) return NextResponse.json({ error: sendBlockedReason() }, { status: 503 });

  const to = toWaNumber(phone);
  const numbers = [to, phone];
  // Both number forms may have a row; any opt-out blocks, and a failed check blocks too
  const { data: sessions, error: optErr } = await supabase.from("whatsapp_sessions").select("step").in("wa_phone", numbers);
  if (optErr) return NextResponse.json({ error: "Couldn't check whether this customer opted out. Try again." }, { status: 503 });
  if (sessions?.some((s) => s.step === "opted_out")) return NextResponse.json({ error: "This customer replied STOP, so WhatsApp messages to them are blocked." }, { status: 403 });

  const windowClosed = async () => {
    const { data: lastIn } = await supabase
      .from("whatsapp_messages")
      .select("created_at")
      .in("wa_phone", numbers)
      .eq("direction", "inbound")
      .order("created_at", { ascending: false })
      .limit(1);
    return windowOpen(lastIn?.[0]?.created_at)
      ? null
      : NextResponse.json({ error: "More than 24 hours since the customer's last message. WhatsApp only allows an approved template now.", windowClosed: true }, { status: 409 });
  };

  if (body.action === "send") {
    const text = String(body.text ?? "").trim();
    if (!text) return NextResponse.json({ error: "Write a message first." }, { status: 400 });
    if (text.length > 4096) return NextResponse.json({ error: "WhatsApp messages can be at most 4096 characters." }, { status: 400 });
    const closed = await windowClosed();
    if (closed) return closed;
    return deliver(to, { type: "text", text: { body: text, preview_url: true } }, text);
  }

  if (body.action === "image") {
    const caption = String(body.text ?? "").trim();
    if (caption.length > 1024) return NextResponse.json({ error: "A photo's caption can be at most 1024 characters." }, { status: 400 });
    const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.image ?? ""));
    if (!m) return NextResponse.json({ error: "Attach a JPEG or PNG photo." }, { status: 400 });
    const bytes = Buffer.from(m[2], "base64");
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return NextResponse.json({ error: "The photo must be under 3 MB." }, { status: 400 });
    const closed = await windowClosed();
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
    return deliver(to, { type: "image", image: { id: upJson.id, ...(caption ? { caption } : {}) } }, caption ? `📷 Photo\n${caption}` : "📷 Photo", String(upJson.id));
  }

  if (body.action === "template") {
    const name = String(body.name ?? "");
    const language = String(body.language ?? "en");
    const vars = Array.isArray(body.vars) ? body.vars.map((v) => String(v ?? "").trim()) : [];
    const tpl = (await approvedTemplates()).find((t) => t.name === name && t.language === language);
    if (!tpl) return NextResponse.json({ error: "That template isn't approved in WhatsApp Manager." }, { status: 400 });
    if (!tpl.supported) return NextResponse.json({ error: `This template can't be sent from the CRM: ${tpl.reason}.` }, { status: 400 });
    if (vars.length !== tpl.params || vars.some((v) => !v)) return NextResponse.json({ error: `Fill in all ${tpl.params} template value${tpl.params === 1 ? "" : "s"}.` }, { status: 400 });
    // Link buttons (e.g. "Join Google Meet"): the end of each link, in button order
    const linkInputs = Array.isArray(body.links) ? body.links.map((v) => String(v ?? "")) : [];
    const links = tpl.links.map((l, i) => ({ index: l.index, text: l.text, value: linkValue(l, linkInputs[i] ?? "") }));
    const missing = links.find((l) => !l.value);
    if (missing) return NextResponse.json({ error: `Add the link for the "${missing.text}" button.` }, { status: 400 });
    const components = templateComponents(vars, links);
    const shown = (fillTemplate(tpl.body, vars) || `[Template] ${name}`) + links.map((l) => `\n[${l.text}] ${tpl.links.find((x) => x.index === l.index)?.prefix ?? ""}${l.value}`).join("");
    return deliver(to, { type: "template", template: { name, language: { code: language }, ...(components.length ? { components } : {}) } }, shown);
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  const phone = waKey(req.nextUrl.searchParams.get("phone"));
  if (!isWaUser(phone) && (phone.length < 10 || phone.length > 15)) return NextResponse.json({ error: "That isn't a valid mobile number." }, { status: 400 });
  const { error, count } = await supabase.from("whatsapp_messages").delete({ count: "exact" }).in("wa_phone", [toWaNumber(phone), phone]);
  if (error) {
    console.error("[crm/whatsapp DELETE]", error.message);
    return NextResponse.json({ error: "Couldn't delete the chat. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, deleted: count ?? 0 });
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

// Types that are safe to open on the CRM's own address. Anything else a customer sends
// (e.g. an HTML file) is only ever downloaded, so it can't run inside the CRM.
const INLINE = /^(image\/(jpeg|png|webp)|video\/(mp4|3gpp)|audio\/(aac|amr|mp4|mpeg|ogg|opus)|application\/pdf)$/;

// Meta keeps media for about 30 days; older files show as unavailable.
async function mediaFile(id: string, range: string | null) {
  if (!/^\d{1,30}$/.test(id) || !TOKEN) return NextResponse.json({ error: "File not found" }, { status: 404 });
  try {
    const meta = await fetch(`${GRAPH}/${id}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    const info = await meta.json().catch(() => ({}));
    if (!meta.ok || !info?.url) return NextResponse.json({ error: "This file is no longer available on WhatsApp" }, { status: 404 });
    // Players ask for parts of a video or voice note (iPhones refuse to play without this)
    const file = await fetch(info.url, { headers: { Authorization: `Bearer ${TOKEN}`, ...(range ? { Range: range } : {}) } });
    if (!file.ok) return NextResponse.json({ error: "This file is no longer available on WhatsApp" }, { status: 404 });
    const type = String(info.mime_type ?? "").split(";")[0].trim().toLowerCase();
    const inline = INLINE.test(type);
    const headers = new Headers({
      "Content-Type": inline ? type : "application/octet-stream",
      "Content-Disposition": inline ? "inline" : "attachment",
      "Cache-Control": "private, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    });
    if (file.status === 206) {
      for (const h of ["content-range", "accept-ranges", "content-length"]) if (file.headers.get(h)) headers.set(h, file.headers.get(h)!);
    }
    return new NextResponse(file.body, { status: file.status, headers });
  } catch (err) {
    console.error("[crm/whatsapp media GET]", err);
    return NextResponse.json({ error: "This file isn't available right now" }, { status: 502 });
  }
}

let templateCache: { at: number; list: TemplateInfo[] } | null = null;
async function approvedTemplates(): Promise<TemplateInfo[]> {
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

async function listTemplates() {
  if (!TOKEN || !WABA_ID) return NextResponse.json({ error: "WhatsApp templates aren't set up on the server (access token or business account id missing).", templates: [] }, { status: 503 });
  try {
    return NextResponse.json({ templates: await approvedTemplates() });
  } catch (err) {
    console.error("[crm/whatsapp templates]", err);
    return NextResponse.json({ error: "Couldn't load templates from WhatsApp.", templates: [] }, { status: 502 });
  }
}
