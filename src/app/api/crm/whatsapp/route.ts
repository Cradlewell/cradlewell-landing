import { NextRequest, NextResponse } from "next/server";
import { supabase, fetchAllPages } from "@/lib/supabase-server";
import { requireAuth } from "@/lib/auth-guard";
import { lastChange } from "@/lib/crm-changes";
import { BLOCKED_STEPS, GRAPH, STOPPED_STEPS, isWaUser, toWaNumber, waKey } from "@/lib/whatsapp-core";
import { approvedTemplates, sendBlocked, sendBlockedReason, setBlocked, sendFile, sendImage, sendingEnabled, sendTemplate, sendText, TOKEN, WABA_ID } from "@/lib/whatsapp-send";

export const maxDuration = 60; // sending a video template uploads its sample first

/* ==========================================================================
   CRM WhatsApp inbox (signed-in team only).
   GET  ?since=ISO      → messages and delivery receipts after `since` (all on
                          first load), opted-out numbers, whether sending works, and
                          when anyone last saved something (the CRM reloads if that's new).
   GET  ?templates=1    → approved message templates from Meta.
   GET  ?media=ID       → a chat photo, video, voice note or document, fetched from Meta (it needs our token, so the browser can't).
   POST { action: "send", phone, text }                       → reply in the 24-hour window
   POST { action: "image", phone, image, text }               → a JPEG/PNG photo (data: URL) with an
        optional caption, in the 24-hour window (e.g. the payment QR code)
   POST { action: "file", phone, file, name, text }           → a document, video or voice note (data: URL,
        under 3 MB) with an optional caption, in the 24-hour window
   POST { action: "template", phone, name, language, vars, links } → approved template (any time);
        links: one value per link button (a full link or just its end)
   POST { action: "block" | "unblock", phone }                → blocks the number on WhatsApp (it can't
        message us) or lets it message again
   phone is a number, or a WhatsApp user ID for someone who hides theirs.
   DELETE ?phone=10 digits → deletes that number's chat from the CRM (not from the customer's
        phone). The lead and any STOP opt-out stay.
   ========================================================================== */

// created_at: when the customer sent it (can be hours before it reaches us). received_at: when it was stored.
type MsgRow = { id: string; wa_phone: string; direction: string; message: string; created_at: string; received_at: string; wa_message_id: string | null; media_id: string | null };
// Only the receipt fields the inbox uses, read straight out of the stored payload
type EventRow = { wamid: string | null; status: string | null; err_code: string | null; err_title: string | null; err_message: string | null; created_at: string };
// Meta's wording for its marketing-template limit, said plainly
const ECOSYSTEM_BLOCK = "WhatsApp blocked this marketing template for this number. Try a utility template, or wait a day before trying again.";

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
    const [messages, events, optedOut, changedAt] = await Promise.all([
      fetchAllPages<MsgRow>((from, to) => {
        // Hides the few saved before the webhook started dropping these
        let q = supabase.from("whatsapp_messages").select("id, wa_phone, direction, message, created_at, received_at, wa_message_id, media_id").not("message", "like", "Sent a message, but WhatsApp didn%");
        if (fromIso) q = q.gt("received_at", fromIso);
        return q.order("received_at", { ascending: true }).range(from, to);
      }),
      fetchAllPages<EventRow>((from, to) => {
        let q = supabase.from("whatsapp_events").select("wamid:payload->>wamid, status:payload->>status, err_code:payload->errors->0->>code, err_title:payload->errors->0->>title, err_message:payload->errors->0->>message, created_at").eq("event_type", "message_status");
        if (fromIso) q = q.gt("created_at", fromIso);
        return q.order("created_at", { ascending: true }).range(from, to);
      }),
      supabase.from("whatsapp_sessions").select("wa_phone, step").in("step", [...STOPPED_STEPS, ...BLOCKED_STEPS]),
      lastChange(supabase),
    ]);
    // Only the receipts for messages the team sent matter to the inbox
    const statuses = events
      .filter((e) => e.wamid && e.status)
      .map((e) => [e.wamid, e.status, e.created_at, e.err_code === "131049" ? ECOSYSTEM_BLOCK : e.err_title || e.err_message || null]);
    // Both are server times (event created_at is set when the webhook stores it)
    const cursor = [messages.at(-1)?.received_at, events.at(-1)?.created_at, sinceIso].filter(Boolean).sort().at(-1) ?? null;
    return NextResponse.json({
      messages,
      statuses,
      optedOut: (optedOut.data ?? []).filter((r) => STOPPED_STEPS.includes(r.step)).map((r) => waKey(r.wa_phone)),
      blocked: (optedOut.data ?? []).filter((r) => BLOCKED_STEPS.includes(r.step)).map((r) => waKey(r.wa_phone)),
      cursor,
      changedAt,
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
  if (body.action === "block" || body.action === "unblock") return setBlocked(phone, body.action === "block");
  const blocked = await sendBlocked(phone);
  if (blocked) return blocked;

  if (body.action === "send") return sendText(phone, String(body.text ?? ""));
  if (body.action === "image") return sendImage(phone, String(body.image ?? ""), String(body.text ?? ""));
  if (body.action === "file") return sendFile(phone, String(body.file ?? ""), String(body.name ?? ""), String(body.text ?? ""));
  if (body.action === "template") {
    return sendTemplate(phone, String(body.name ?? ""), String(body.language ?? "en"), Array.isArray(body.vars) ? body.vars : [], Array.isArray(body.links) ? body.links : []);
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

async function listTemplates() {
  if (!TOKEN || !WABA_ID) return NextResponse.json({ error: "WhatsApp templates aren't set up on the server (access token or business account id missing).", templates: [] }, { status: 503 });
  try {
    return NextResponse.json({ templates: await approvedTemplates() });
  } catch (err) {
    console.error("[crm/whatsapp templates]", err);
    return NextResponse.json({ error: "Couldn't load templates from WhatsApp.", templates: [] }, { status: 502 });
  }
}
