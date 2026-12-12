// WhatsApp Cloud API: the pure parts (no network, no database), shared by the
// webhook (/api/whatsapp) and the CRM inbox route (/api/crm/whatsapp), and
// covered by tests/whatsapp.test.mjs.
import { createHmac, timingSafeEqual } from "node:crypto";

export const GRAPH = "https://graph.facebook.com/v21.0";

// WhatsApp lets a business send free-form messages only within 24 hours of the
// customer's last message. Outside it, only an approved template may be sent.
export const WINDOW_MS = 24 * 60 * 60 * 1000;

// Someone who messages with a username and no phone number comes as a user ID
// (country code, a dot, up to 128 letters or digits). It must be kept exactly as sent.
export const isWaUser = (v: unknown): boolean => /^[A-Z]{2}\.[A-Za-z0-9.]{1,132}$/.test(String(v ?? ""));

// Leads store the last 10 digits; WhatsApp uses the full international number.
export const last10 = (phone: unknown): string => String(phone ?? "").replace(/\D/g, "").slice(-10);
// One key per WhatsApp contact: an Indian number is its last 10 digits (as leads
// store it), any other country keeps its full international number
export const waKey = (phone: unknown): string => {
  if (isWaUser(phone)) return String(phone);
  const d = String(phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return d.length <= 10 || (d.length === 12 && d.startsWith("91")) ? d.slice(-10) : d;
};
export const toWaNumber = (phone: unknown): string => {
  if (isWaUser(phone)) return String(phone);
  const d = String(phone ?? "").replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

export const windowOpen = (lastInboundAt: string | number | Date | null | undefined, now = Date.now()): boolean => {
  if (!lastInboundAt) return false;
  const t = new Date(lastInboundAt).getTime();
  return Number.isFinite(t) && now - t <= WINDOW_MS;
};

// Customers can stop and restart messages by replying with these words.
export const isOptOut = (text: string | null | undefined): boolean => /^\s*(stop|unsubscribe|opt[\s-]?out|stop all)\s*[.!]?\s*$/i.test(text ?? "");
export const isOptIn = (text: string | null | undefined): boolean => /^\s*(start|subscribe|opt[\s-]?in)\s*[.!]?\s*$/i.test(text ?? "");

// Meta signs every webhook call with the app secret (X-Hub-Signature-256).
export function signatureValid(rawBody: string, header: string | null | undefined, appSecret: string | undefined): boolean {
  if (!appSecret || !header) return false;
  const expected = "sha256=" + createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/* ---------- Incoming webhook payloads ---------- */

type Json = Record<string, any>;

export interface InboundMessage {
  waPhone: string; // the phone number, or the WhatsApp user ID when no number is shared
  waUserId: string | null;
  username: string | null;
  waMessageId: string;
  at: string; // ISO
  text: string; // what the inbox shows
  type: string;
  profileName: string | null;
  // Meta's id for a photo, video, voice note, document or sticker, so the inbox can load it
  mediaId: string | null;
  // A reaction or an unsupported/system message doesn't ask for a reply
  wantsReply: boolean;
}

export interface StatusUpdate {
  wamid: string | null;
  status: string | null;
  recipient_id: string | null;
  billable: boolean | null;
  category: string | null;
  pricing_model: string | null;
  errors: unknown;
}

const caption = (label: string, c?: string) => (c && c.trim() ? `${label} · ${c.trim()}` : label);

// Whether a customer's message says the baby is already born ("B") or they're
// still expecting ("P"); null when it doesn't say. Talk about a future birth
// ("will be born", "not born yet", "before the baby is born") counts as expecting.
const FUTURE_BIRTH = /\b(will be born|is not born|isn'?t born|not (yet )?born|yet to (be born|deliver)|(before|when|once|after) (the |my |our )?baby('?s)? (is |gets )?(born|arrives?|comes?)|due (date|on|in|next|this)|edd)\b/i;
const BORN = new RegExp(
  [
    String.raw`\b(baby|son|daughter|she|he|boy|girl|twins?) (is|was|were) (born|delivered)`,
    String.raw`\b(was|were|got) born\b`,
    String.raw`\bborn (on|last|yesterday|today|this|in the|at)\b`,
    String.raw`\b(i|we|wife|she) (have |has )?(delivered|gave birth)\b`,
    String.raw`\bgot delivered\b`,
    String.raw`\bbaby born\b`,
    String.raw`\bgave birth\b`,
    String.raw`\bjust had (a|my|our|the) (baby|boy|girl|son|daughter|twins)\b`,
    String.raw`\bbaby (is|came|has come|at) home\b`,
    String.raw`\b(new ?born|baby) (is|of) (\d+|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(days?|weeks?|months?)\b`,
    String.raw`\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[\s-]*(days?|weeks?|months?)[\s-]*old\b`,
    String.raw`\bbaby stage: (baby )?(at home|born)\b`,
  ].join("|"),
  "i"
);
const EXPECTING = /\b(pregnan\w*|expecting|trimester|weeks? pregnant|months? pregnant|still expecting|baby stage: expecting)\b/i;
export function babyStageFromText(text: string | null | undefined): "B" | "P" | null {
  const t = String(text ?? "");
  if (!t.trim()) return null;
  const born = BORN.test(t);
  if (FUTURE_BIRTH.test(t) && !/\b(was|were|got) born\b|\bgave birth\b|\bdelivered (on|last|yesterday|today)\b/i.test(t)) return "P";
  if (born) return "B";
  if (EXPECTING.test(t)) return "P";
  return null;
}

// A WhatsApp Flow form reply, as readable lines: "Submitted a form" then one
// "Field: answer" per line. Meta sends the answers as a JSON string keyed by the
// form's field names (e.g. "screen_0_Baby_stage_0") with option ids as values
// (e.g. "0_Baby_at_home"); both are tidied into plain words.
const tidyKey = (k: string) => {
  const words = k.replace(/^screen_\d+_/i, "").replace(/_\d+$/, "").replace(/[_-]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : k;
};
const tidyValue = (v: unknown): string => {
  if (Array.isArray(v)) return v.map(tidyValue).filter(Boolean).join(", ");
  if (v && typeof v === "object") return JSON.stringify(v);
  return String(v ?? "").replace(/^\d+_(?=\D)/, "").replace(/_/g, " ").trim();
};
export function formAnswers(responseJson: unknown): string {
  let data: Json = {};
  try {
    data = typeof responseJson === "string" ? JSON.parse(responseJson) : (responseJson as Json) ?? {};
  } catch {
    return "Submitted a form";
  }
  const lines = Object.entries(data ?? {})
    .filter(([k]) => k !== "flow_token")
    .map(([k, v]) => [tidyKey(k), tidyValue(v)])
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`);
  return ["Submitted a form", ...lines].join("\n");
}

const MEDIA_TYPES = ["image", "video", "audio", "document", "sticker"];

// Meta tells us only the kind of these messages, never what's in them
const UNSUPPORTED: Record<string, string> = {
  edit: "Edited an earlier message", pin: "Pinned a message", keep_in_chat: "Kept a message in the chat",
  poll_creation: "Sent a poll", poll_update: "Voted in a poll", gif: "Sent a GIF", image: "Sent a photo",
  media_placeholder: "Sent a photo or video", group_invite: "Sent a group invite", link_preview: "Sent a link",
  location: "Shared a live location", product: "Sent a product", order: "Sent an order", reaction: "Reacted to a message",
};

export function messageText(m: Json): { text: string; wantsReply: boolean } {
  switch (m?.type) {
    case "text":
      return { text: m.text?.body ?? "", wantsReply: true };
    case "button":
      return { text: m.button?.text ?? m.button?.payload ?? "Button reply", wantsReply: true };
    case "interactive": {
      const i = m.interactive ?? {};
      if (i.type === "button_reply") return { text: i.button_reply?.title ?? i.button_reply?.id ?? "Button reply", wantsReply: true };
      if (i.type === "list_reply") return { text: i.list_reply?.title ?? i.list_reply?.id ?? "List reply", wantsReply: true };
      if (i.type === "nfm_reply") return { text: formAnswers(i.nfm_reply?.response_json), wantsReply: true };
      return { text: "Interactive reply", wantsReply: true };
    }
    case "image":
      return { text: caption("📷 Photo", m.image?.caption), wantsReply: true };
    case "video":
      return { text: caption("🎥 Video", m.video?.caption), wantsReply: true };
    case "audio":
      return { text: m.audio?.voice ? "🎙️ Voice message" : "🎵 Audio", wantsReply: true };
    case "document":
      return { text: caption(`📄 ${m.document?.filename || "Document"}`, m.document?.caption), wantsReply: true };
    case "sticker":
      return { text: "Sticker", wantsReply: false };
    case "location": {
      const l = m.location ?? {};
      const where = [l.name, l.address].filter(Boolean).join(", ");
      const pin = l.latitude != null && l.longitude != null ? `${l.latitude},${l.longitude}` : "";
      return { text: `📍 Location${where ? `: ${where}` : ""}${pin ? ` (${pin})` : ""}`, wantsReply: true };
    }
    case "contacts":
      return {
        text: ["👤 Shared a contact", ...(m.contacts ?? []).map((c: Json) => [c.name?.formatted_name, ...(c.phones ?? []).map((p: Json) => p.phone ?? p.wa_id)].filter(Boolean).join(" · "))].filter(Boolean).join("\n"),
        wantsReply: true,
      };
    case "reaction":
      return { text: m.reaction?.emoji ? `Reacted ${m.reaction.emoji}` : "Removed a reaction", wantsReply: false };
    case "order": {
      const items = m.order?.product_items ?? [];
      const count = items.reduce((n: number, it: Json) => n + (Number(it.quantity) || 1), 0);
      return { text: `🛒 Placed an order${count ? ` (${count} item${count === 1 ? "" : "s"})` : ""}${m.order?.text ? ` · ${m.order.text}` : ""}`, wantsReply: true };
    }
    case "system":
      return { text: `ℹ️ ${m.system?.body || "WhatsApp system notice"}`, wantsReply: false };
    case "request_welcome":
      return { text: "Opened a chat with the business", wantsReply: true };
    case "unsupported": {
      const what = UNSUPPORTED[m.unsupported?.type] ?? "Sent a message";
      return { text: `${what}, but WhatsApp didn't share what it says. Ask them to send it again as text.`, wantsReply: true };
    }
    default:
      return { text: `Sent a message of type "${String(m?.type ?? "unknown")}" that the CRM can't show yet. Open WhatsApp on the business phone to see it.`, wantsReply: true };
  }
}

// One webhook call can carry several entries, changes, messages and statuses.
export function parseWebhook(body: Json): { messages: InboundMessage[]; statuses: StatusUpdate[]; accountUpdates: unknown[]; idChanges: { from: string; to: string }[] } {
  const messages: InboundMessage[] = [];
  const statuses: StatusUpdate[] = [];
  const accountUpdates: unknown[] = [];
  const idChanges: { from: string; to: string }[] = []; // a new number gives the customer a new user ID
  for (const entry of body?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value ?? {};
      if (change?.field === "account_update") {
        accountUpdates.push(value);
        continue;
      }
      const profiles = new Map<string, Json>();
      for (const c of value.contacts ?? []) for (const id of [c?.wa_id, c?.user_id]) if (id && c?.profile) profiles.set(String(id), c.profile);
      for (const m of value.messages ?? []) {
        const userId = m?.system?.user_id ?? m?.from_user_id ?? null;
        const sender = m?.from || userId;
        if (!sender || !m?.id) continue;
        if (m.system?.previous_user_id && userId) idChanges.push({ from: String(m.system.previous_user_id), to: String(userId) });
        const profile = profiles.get(String(sender)) ?? profiles.get(String(userId));
        const { text, wantsReply } = messageText(m);
        const ts = Number(m.timestamp);
        messages.push({
          waPhone: String(sender),
          waUserId: userId ? String(userId) : null,
          username: profile?.username ? String(profile.username) : null,
          waMessageId: String(m.id),
          at: Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000).toISOString() : new Date().toISOString(),
          text: text || "(empty message)",
          type: String(m.type ?? "unknown"),
          profileName: profile?.name ? String(profile.name) : null,
          mediaId: MEDIA_TYPES.includes(m.type) && m[m.type]?.id ? String(m[m.type].id) : null,
          wantsReply,
        });
      }
      for (const st of value.statuses ?? []) {
        statuses.push({
          wamid: st?.id ?? null,
          status: st?.status ?? null,
          recipient_id: st?.recipient_id ?? null,
          billable: st?.pricing?.billable ?? null,
          category: st?.pricing?.category ?? st?.conversation?.origin?.type ?? null,
          pricing_model: st?.pricing?.pricing_model ?? null,
          errors: st?.errors ?? null,
        });
      }
    }
  }
  return { messages, statuses, accountUpdates, idChanges };
}

/* ---------- Approved templates ---------- */

export interface TemplateInfo {
  name: string;
  language: string;
  category: string;
  body: string;
  params: number; // {{1}}..{{n}} in the body
  examples: string[]; // Meta's sample value for each {{n}}, to label the fields
  // URL buttons whose link ends in a value, e.g. "Join Google Meet" -> https://meet.google.com/{{1}}
  links: TemplateLink[];
  buttons: string[]; // every button's text, for the preview
  supported: boolean; // false when it needs a media header or a code the CRM can't fill
  reason: string | null;
  // A video, image or document header: sent with the template's own approved sample
  headerMedia: { type: "video" | "image" | "document"; link: string; id?: string } | null;
}

// WhatsApp's size limits for media it delivers, in bytes
const MEDIA_LIMIT: Record<string, number> = { video: 16e6, image: 5e6, document: 100e6 };

export interface TemplateLink {
  index: number; // the button's position, as Meta needs it when sending
  text: string; // the button's label
  prefix: string; // the fixed start of the link, e.g. https://meet.google.com/
  example: string; // a full sample link
}

const countParams = (text: string) => {
  const nums = Array.from(String(text || "").matchAll(/\{\{\s*(\d+)\s*\}\}/g), (x) => Number(x[1]));
  return nums.length ? Math.max(...nums) : 0;
};

export function summarizeTemplate(t: Json): TemplateInfo {
  const comps: Json[] = t?.components ?? [];
  const bodyComp = comps.find((c) => c.type === "BODY");
  const body = bodyComp?.text ?? "";
  const header = comps.find((c) => c.type === "HEADER");
  const buttons: Json[] = comps.find((c) => c.type === "BUTTONS")?.buttons ?? [];
  const links: TemplateLink[] = [];
  buttons.forEach((b, index) => {
    const url = String(b.url ?? "");
    if (b.type !== "URL" || !/\{\{\s*\d+\s*\}\}/.test(url)) return;
    links.push({ index, text: String(b.text ?? "Link"), prefix: url.replace(/\{\{\s*\d+\s*\}\}.*$/, ""), example: String(b.example?.[0] ?? "") });
  });
  let reason: string | null = null;
  let headerMedia: TemplateInfo["headerMedia"] = null;
  const kind = String(header?.format ?? "").toLowerCase();
  if (header && kind && kind !== "text") {
    // t.headerBytes: the sample's size, measured by whoever fetched the template list
    const link = String(header.example?.header_handle?.[0] ?? "");
    const bytes = Number(t?.headerBytes);
    if (!MEDIA_LIMIT[kind] || !/^https:\/\//.test(link)) reason = `Needs a ${kind} header`;
    else if (!(bytes > 0)) reason = `Couldn't check its sample ${kind}`;
    else if (bytes > MEDIA_LIMIT[kind]) reason = `Its sample ${kind} is ${Math.round(bytes / 1e6)} MB; WhatsApp sends up to ${MEDIA_LIMIT[kind] / 1e6} MB`;
    else headerMedia = { type: kind as "video" | "image" | "document", link };
  } else if (header && countParams(header.text) > 0) reason = "Needs a header value";
  else if (buttons.some((b) => b.type === "COPY_CODE" || b.type === "OTP")) reason = "Needs a code value";
  const params = countParams(body);
  const sample: unknown[] = bodyComp?.example?.body_text?.[0] ?? [];
  return {
    name: String(t?.name ?? ""),
    language: String(t?.language ?? "en"),
    category: String(t?.category ?? ""),
    body,
    params,
    examples: Array.from({ length: params }, (_, i) => String(sample[i] ?? "")),
    links,
    buttons: buttons.map((b) => String(b.text ?? "")).filter(Boolean),
    supported: !reason,
    reason,
    headerMedia,
  };
}

export const fillTemplate = (body: string, vars: string[]): string =>
  String(body || "").replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => (vars[Number(n) - 1] ?? "").trim() || `{{${n}}}`);

// What goes into a link button: the part after its fixed start. A pasted full link
// (https://meet.google.com/abc-defg-hij) and just the end (abc-defg-hij) both work.
export function linkValue(link: TemplateLink, input: string): string {
  const v = String(input ?? "").trim();
  const prefix = link.prefix.replace(/^https?:\/\//i, "").toLowerCase();
  const bare = v.replace(/^https?:\/\//i, "");
  return (prefix && bare.toLowerCase().startsWith(prefix) ? bare.slice(prefix.length) : v).replace(/^\/+/, "");
}

export const templateComponents = (vars: string[], links: { index: number; value: string }[] = [], headerMedia: TemplateInfo["headerMedia"] = null) => [
  ...(headerMedia ? [{ type: "header", parameters: [{ type: headerMedia.type, [headerMedia.type]: headerMedia.id ? { id: headerMedia.id } : { link: headerMedia.link } }] }] : []),
  ...(vars.length ? [{ type: "body", parameters: vars.map((text) => ({ type: "text", text: String(text) })) }] : []),
  ...links.map((l) => ({ type: "button", sub_type: "url", index: String(l.index), parameters: [{ type: "text", text: l.value }] })),
];

// A filled-in template: what goes to Meta and what the inbox shows, or why it can't be sent
export function templateMessage(tpl: TemplateInfo, rawVars: unknown[], rawLinks: unknown[]): { error: string } | { text: string; shown: string; payload: Record<string, unknown> } {
  if (!tpl.supported) return { error: `This template can't be sent from the CRM: ${tpl.reason}.` };
  const vars = rawVars.map((v) => String(v ?? "").trim());
  if (vars.length !== tpl.params || vars.some((v) => !v)) return { error: `Fill in all ${tpl.params} template value${tpl.params === 1 ? "" : "s"}.` };
  // Link buttons (e.g. "Join Google Meet"): the end of each link, in button order
  const links = tpl.links.map((l, i) => ({ index: l.index, text: l.text, prefix: l.prefix, value: linkValue(l, String(rawLinks[i] ?? "")) }));
  const missing = links.find((l) => !l.value);
  if (missing) return { error: `Add the link for the "${missing.text}" button.` };
  const components = templateComponents(vars, links, tpl.headerMedia);
  const text = fillTemplate(tpl.body, vars);
  return {
    text,
    shown: (tpl.headerMedia ? `[${tpl.headerMedia.type[0].toUpperCase()}${tpl.headerMedia.type.slice(1)}]\n` : "") + (text || `[Template] ${tpl.name}`) + links.map((l) => `\n[${l.text}] ${l.prefix}${l.value}`).join(""),
    payload: { type: "template", template: { name: tpl.name, language: { code: tpl.language }, ...(components.length ? { components } : {}) } },
  };
}
