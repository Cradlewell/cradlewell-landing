// CRM inbox: turns stored WhatsApp messages and delivery receipts into one
// conversation per phone number, linked to its lead. Pure functions, covered by
// tests/whatsapp-inbox.test.mjs.

export const WINDOW_MS = 24 * 60 * 60 * 1000;
// Unread and Needs reply only look at the last 30 days
export const RECENT_MS = 30 * 24 * 60 * 60 * 1000;
const RANK = { sending: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
export const last10 = (p) => String(p ?? "").replace(/\D/g, "").slice(-10);

export const EMPTY_WA = { messages: new Map(), statuses: new Map(), optedOut: new Set(), cursor: null, loaded: false, error: null, canSend: false, sendBlockedReason: null, loadedAt: null };

// Adds a server response to what's already loaded. Messages are keyed by id, so
// overlapping polls never duplicate; a receipt only moves forward
// (sent → delivered → read), except "failed" which always wins.
export function mergeWa(state, payload, now = new Date()) {
  const messages = new Map(state.messages);
  for (const m of payload.messages || []) messages.set(m.id, m);
  const statuses = new Map(state.statuses);
  for (const [wamid, status, , error] of payload.statuses || []) {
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

const toDate = (v) => (v instanceof Date ? v : v ? new Date(v) : null);

// contactReads: { phone: ISO time } for numbers with no lead, where read can't be saved on a lead
export function buildChats({ wa, leads, now = new Date(), contactReads = {} }) {
  const leadByPhone = new Map();
  // The oldest lead for a number is the real one (the same rule the server uses)
  [...leads].sort((a, b) => (toDate(a.createdAt)?.getTime() || 0) - (toDate(b.createdAt)?.getTime() || 0)).forEach((l) => {
    const p = last10(l.phone);
    if (p && !leadByPhone.has(p)) leadByPhone.set(p, l);
  });
  const groups = new Map();
  for (const m of wa.messages.values()) {
    const p = last10(m.wa_phone);
    if (!p) continue;
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(m);
  }
  const chats = [];
  for (const [phone, rows] of groups) {
    rows.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    const lead = leadByPhone.get(phone) || null;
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
    chats.push({
      id: phone,
      phone,
      leadId: lead?.id || null,
      contact: lead ? null : { name: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`, phone },
      messages,
      lastInboundAt: lastIn,
      windowOpen: !!lastIn && now - lastIn <= WINDOW_MS,
      optedOut: wa.optedOut.has(phone),
      // Older chats are from before the inbox existed: nobody "missed" them
      unread: !!lastIn && now - lastIn <= RECENT_MS && (!readAt || lastIn > readAt),
      status: lastIn && resolvedAt && resolvedAt >= lastIn ? "resolved" : "open",
      waitingSince,
      missedCallAt: null,
      tags: [],
    });
  }
  return chats;
}

// How long the inbox has gone without any customer message. A long gap usually
// means Meta isn't reaching the webhook, so the inbox says so.
export function quietFor(wa, now = new Date()) {
  let latest = 0;
  for (const m of wa.messages.values()) if (m.direction === "inbound") latest = Math.max(latest, Date.parse(m.created_at) || 0);
  return latest ? now - latest : null;
}
