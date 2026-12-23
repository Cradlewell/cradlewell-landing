// CRM inbox: turns stored WhatsApp messages and delivery receipts into one
// conversation per phone number, linked to its lead. Pure functions, covered by
// tests/whatsapp-inbox.test.mjs.

export const WINDOW_MS = 24 * 60 * 60 * 1000;
// Unread and Needs reply only look at the last 30 days
export const RECENT_MS = 30 * 24 * 60 * 60 * 1000;
const RANK = { sending: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
export const last10 = (p) => String(p ?? "").replace(/\D/g, "").slice(-10);
// Someone who hides their number is known by a WhatsApp user ID (same rule as src/lib/whatsapp-core.ts)
export const isWaUser = (v) => /^[A-Z]{2}\.[A-Za-z0-9.]{1,132}$/.test(String(v ?? ""));
// Same rule as waKey in src/lib/whatsapp-core.ts: India by its last 10 digits, other countries in full
export const waKey = (p) => {
  if (isWaUser(p)) return String(p);
  const d = String(p ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return d.length <= 10 || (d.length === 12 && d.startsWith("91")) ? d.slice(-10) : d;
};
// A chat can be started with an Indian mobile or another country's full number
export const canStartChat = (key) => /^([6-9]\d{9}|[1-9]\d{10,14})$/.test(key);
// The number typed in the inbox search, as a chat key, or null until it's a whole number.
// Another country needs its "+", so a mistyped Indian number never messages a stranger.
// shortcut: a full number of 10 digits or less (e.g. Singapore) is refused because waKey
// would read it as Indian; lift this when chat keys carry the country code.
// A sent template is stored with its buttons as last lines: "[Yes]", "[Join] https://…" (templateMessage in lib/whatsapp-core.ts)
export function splitButtons(text) {
  let body = String(text ?? "");
  const buttons = [];
  for (let m; (m = /\n\[([^\]\n]+)\](?: (https?:\/\/\S+))?$/.exec(body)); body = body.slice(0, m.index)) buttons.unshift({ text: m[1], url: m[2] || null });
  return { body, buttons };
}

export const typedPhone = (text) => {
  const t = String(text ?? "").trim();
  if (!/^[+\d][\d\s().-]*$/.test(t)) return null;
  const d = t.replace(/\D/g, "");
  const abroad = t.startsWith("+") && !d.startsWith("91");
  const key = waKey(d);
  return canStartChat(key) && (abroad ? key.length > 10 : key.length === 10) ? key : null;
};
// Every number a lead is known by: the main one first, then the others (a partner's, or one only used on the website)
export const leadNumbers = (l) => [...new Set([waKey(l.phone || l.waUserId), ...(l.altPhones || [])])].filter(Boolean);
export const showPhone = (p) => (isWaUser(p) ? "No phone number shared" : p.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : `+${p}`);

export const EMPTY_WA = { messages: new Map(), statuses: new Map(), optedOut: new Set(), cursor: null, loaded: false, error: null, canSend: false, sendBlockedReason: null, loadedAt: null };

// Adds a server response to what's already loaded. Messages are keyed by id, so
// overlapping polls never duplicate; a receipt only moves forward
// (sent → delivered → read), except "failed" which always wins.
// A poll that brings nothing new returns the same state object, so React skips
// rebuilding every chat (each poll re-sends the last minute of rows).
export function mergeWa(state, payload, now = new Date()) {
  const newMsgs = (payload.messages || []).filter((m) => {
    const cur = state.messages.get(m.id);
    return !cur || cur.pending || cur.message !== m.message || cur.received_at !== m.received_at || cur.media_id !== m.media_id || cur.wa_message_id !== m.wa_message_id;
  });
  const newSts = (payload.statuses || []).filter(([wamid, status, , error]) => {
    const cur = state.statuses.get(wamid);
    const rank = RANK[status] ?? 0, curRank = cur ? RANK[cur.status] ?? 0 : -1;
    return rank > curRank || (rank === curRank && (cur.status !== status || cur.error !== (error || null)));
  });
  const optedOut = payload.optedOut ? new Set(payload.optedOut) : state.optedOut;
  const sameOptOuts = optedOut.size === state.optedOut.size && [...optedOut].every((p) => state.optedOut.has(p));
  if (state.loaded && !state.error && !newMsgs.length && !newSts.length && sameOptOuts && state.canSend === !!payload.canSend && state.sendBlockedReason === (payload.sendBlockedReason || null))
    return state;
  const messages = new Map(state.messages);
  for (const m of newMsgs) messages.set(m.id, m);
  const statuses = new Map(state.statuses);
  for (const [wamid, status, , error] of newSts) {
    const cur = statuses.get(wamid);
    if (!cur || (RANK[status] ?? 0) >= (RANK[cur.status] ?? 0)) statuses.set(wamid, { status, error: error || null });
  }
  return {
    messages,
    statuses,
    optedOut: payload.optedOut ? new Set(payload.optedOut) : state.optedOut,
    cursor: payload.cursor || state.cursor,
    loaded: true,
    error: null,
    canSend: !!payload.canSend,
    sendBlockedReason: payload.sendBlockedReason || null,
    loadedAt: now,
  };
}

const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
const toDate = (v) => (v instanceof Date ? v : v ? new Date(v) : null);

// Empty chats for numbers with no messages yet, so the team can write first
export const startChats = ({ wa, leads, phones }) => buildChats({ wa: { ...wa, messages: new Map() }, leads, start: phones });

// contactReads: { phone: ISO time } for numbers with no lead, where read can't be saved on a lead
export function buildChats({ wa, leads, now = new Date(), contactReads = {}, start = [] }) {
  const leadByPhone = new Map();
  // The oldest lead for a number is the real one (the same rule the server uses)
  const oldest = [...leads].sort((a, b) => (toDate(a.createdAt)?.getTime() || 0) - (toDate(b.createdAt)?.getTime() || 0));
  const claim = (p, l) => p && !leadByPhone.has(p) && leadByPhone.set(p, l);
  oldest.forEach((l) => claim(waKey(l.phone || l.waUserId), l));
  // A main number always beats the same number noted as someone's second one
  oldest.forEach((l) => l.altPhones?.forEach((p) => claim(p, l)));
  // Foreign leads made before full numbers were kept were saved with only the last 10 digits
  const leadFor = (p) => leadByPhone.get(p) || (p.length > 10 && leadByPhone.get(p.slice(-10))) || null;
  // A family with two numbers has one chat, under their main number
  const chatKey = (p) => { const l = leadFor(p); return l?.altPhones?.length ? leadNumbers(l)[0] : p; };
  const groups = new Map(start.map((p) => [chatKey(p), []]));
  for (const m of wa.messages.values()) {
    const p = chatKey(waKey(m.wa_phone));
    if (!p) continue;
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(m);
  }
  const chats = [];
  for (const [id, rows] of groups) {
    // Plain string order (ISO times sort correctly); localeCompare was most of the cost on 10k rows
    rows.sort((a, b) => cmp(a.created_at, b.created_at) || cmp(a.id, b.id));
    const lead = leadFor(id);
    // Replies go to the number they last wrote from: WhatsApp's 24 hours count per number
    const from = rows.findLast((r) => r.direction === "inbound") || rows.at(-1);
    const phone = from ? waKey(from.wa_phone) : id;
    const messages = rows.map((r) => {
      const inbound = r.direction === "inbound";
      const st = !inbound && r.wa_message_id ? wa.statuses.get(r.wa_message_id) : null;
      return {
        id: r.id,
        from: inbound ? "lead" : "agent",
        text: r.message,
        mediaId: r.media_id || null,
        at: new Date(r.created_at),
        ticks: inbound ? null : r.pending ? "sending" : st?.status || "sent",
        error: st?.status === "failed" ? st.error || "Not delivered" : null,
      };
    });
    const lastIn = [...messages].reverse().find((m) => m.from === "lead")?.at || null;
    // Waiting since the first customer message after our last reply
    let waitingSince = null;
    for (let i = messages.length - 1; i >= 0 && messages[i].from === "lead"; i--) waitingSince = messages[i].at;
    const resolvedAt = toDate(lead?.inboxResolvedAt);
    const readAt = toDate(lead ? lead.inboxReadAt : contactReads[phone]);
    // Older chats are from before the inbox existed: nobody "missed" them
    const unread = !!lastIn && now - lastIn <= RECENT_MS && (!readAt || lastIn > readAt);
    chats.push({
      id,
      phone,
      numbers: lead?.altPhones?.length ? leadNumbers(lead) : [id],
      leadId: lead?.id || null,
      contact: lead ? null : { name: isWaUser(phone) ? "WhatsApp user" : showPhone(phone), phone: isWaUser(phone) ? showPhone(phone) : phone },
      messages,
      lastInboundAt: lastIn,
      windowOpen: !!lastIn && now - lastIn <= WINDOW_MS,
      optedOut: wa.optedOut.has(phone),
      unread,
      // How many customer messages came in since the chat was last opened
      unreadCount: unread ? messages.filter((m) => m.from === "lead" && now - m.at <= RECENT_MS && (!readAt || m.at > readAt)).length : 0,
      status: lastIn && resolvedAt && resolvedAt >= lastIn ? "resolved" : "open",
      waitingSince,
      missedCallAt: null,
      tags: [],
    });
  }
  return chats;
}

// A chat needs a reply when the customer spoke last. Only the last 30 days count:
// older unanswered chats are from the old bot era and stay under All.
export const needsHumanReply = (c, now = Date.now()) => {
  const last = c.messages.at(-1);
  return c.status !== "resolved" && last?.from === "lead" && now - last.at <= RECENT_MS;
};

// The welcome for every new website enquiry. The form is public,
// so only a plain first name goes into the message: no links or sentences.
export function welcomeTemplate(name) {
  const first = String(name || "").trim().split(/\s+/).find((w) => /^[\p{L}\p{M}]{3,20}$/u.test(w) && !/^mrs$/i.test(w));
  return { name: "website_form_submit_welcome_msg_v2", vars: [first ?? "there"] };
}

// Website and Sakhii leads from the last 7 days with no chat yet: their welcome waits in the inbox as a draft
// for the team to send, instead of going out on its own. `chatted` holds the lead ids and numbers that have a chat.
export const welcomeDraftPhones = (leads, chatted, now = Date.now()) =>
  leads
    .filter((l) => ["Website", "Sakhii Chat"].includes(l.source) && now - (toDate(l.createdAt)?.getTime() || 0) <= 7 * 24 * 3600e3)
    .filter((l) => !chatted.has(l.id) && !chatted.has(waKey(l.phone)) && canStartChat(waKey(l.phone)))
    .map((l) => waKey(l.phone));

// The reply Claude drafted for this chat, until anyone writes another message or the 24 hours end
export const draftFor = (c, lead) => (c.windowOpen && lead?.aiDraft?.text && lead.aiDraft.replyTo === c.messages.at(-1)?.id ? lead.aiDraft.text : null);

// How long the inbox has gone without any customer message. A long gap usually
// means Meta isn't reaching the webhook, so the inbox says so.
export function quietFor(wa, now = new Date()) {
  let latest = 0;
  for (const m of wa.messages.values()) if (m.direction === "inbound") latest = Math.max(latest, Date.parse(m.created_at) || 0);
  return latest ? now - latest : null;
}
