// WhatsApp Cloud API: the pure parts (no network, no database), shared by the
// webhook (/api/whatsapp) and the CRM inbox route (/api/crm/whatsapp), and
// covered by tests/whatsapp.test.mjs.
import { createHmac, timingSafeEqual } from "node:crypto";

export const GRAPH = "https://graph.facebook.com/v21.0";

// WhatsApp lets a business send free-form messages only within 24 hours of the
// customer's last message. Outside it, only an approved template may be sent.
export const WINDOW_MS = 24 * 60 * 60 * 1000;

// Leads store the last 10 digits; WhatsApp uses the full international number.
export const last10 = (phone: unknown): string => String(phone ?? "").replace(/\D/g, "").slice(-10);
export const toWaNumber = (phone: unknown): string => {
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
  waPhone: string;
  waMessageId: string;
  at: string; // ISO
  text: string; // what the inbox shows
  type: string;
  profileName: string | null;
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
      return { text: "Shared a contact", wantsReply: true };
    case "reaction":
      return { text: m.reaction?.emoji ? `Reacted ${m.reaction.emoji}` : "Removed a reaction", wantsReply: false };
    default:
      return { text: "Message type not supported in the CRM, open WhatsApp to see it", wantsReply: true };
  }
}

// One webhook call can carry several entries, changes, messages and statuses.
export function parseWebhook(body: Json): { messages: InboundMessage[]; statuses: StatusUpdate[]; accountUpdates: unknown[] } {
  const messages: InboundMessage[] = [];
  const statuses: StatusUpdate[] = [];
  const accountUpdates: unknown[] = [];
  for (const entry of body?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value ?? {};
      if (change?.field === "account_update") {
        accountUpdates.push(value);
        continue;
      }
      const names = new Map<string, string>();
      for (const c of value.contacts ?? []) if (c?.wa_id && c?.profile?.name) names.set(String(c.wa_id), String(c.profile.name));
      for (const m of value.messages ?? []) {
        if (!m?.from || !m?.id) continue;
        const { text, wantsReply } = messageText(m);
        const ts = Number(m.timestamp);
        messages.push({
          waPhone: String(m.from),
          waMessageId: String(m.id),
          at: Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000).toISOString() : new Date().toISOString(),
          text: text || "(empty message)",
          type: String(m.type ?? "unknown"),
          profileName: names.get(String(m.from)) ?? null,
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
  return { messages, statuses, accountUpdates };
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
}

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
  if (header && header.format && header.format !== "TEXT") reason = `Needs a ${String(header.format).toLowerCase()} header`;
  else if (header && countParams(header.text) > 0) reason = "Needs a header value";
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

export const templateComponents = (vars: string[], links: { index: number; value: string }[] = []) => [
  ...(vars.length ? [{ type: "body", parameters: vars.map((text) => ({ type: "text", text: String(text) })) }] : []),
  ...links.map((l) => ({ type: "button", sub_type: "url", index: String(l.index), parameters: [{ type: "text", text: l.value }] })),
];
