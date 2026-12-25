/* ==========================================================================
   My Day: who needs attention, why, what to do next and when.

   Pure functions over the CRM's live data (leads, follow-up tasks,
   consultations, timelines), so the counts and the rows always come from
   the same rules and can be tested without a browser.

   Times are stored as instants (UTC) and every "today" / "tomorrow" boundary
   here is the Asia/Kolkata calendar day, whatever the device's time zone.
   ========================================================================== */

import { FOLLOWUP_CUTOFF, hasStage } from "./data.js";

const DAY = 86400000;
const IST_MS = 330 * 60000; // Asia/Kolkata is UTC+5:30 all year (no daylight saving)
const TZ = "Asia/Kolkata";

const ms = (d) => (d instanceof Date ? d.getTime() : d == null || d === "" ? NaN : new Date(d).getTime());
const asDate = (d) => {
  const t = ms(d);
  return Number.isFinite(t) ? new Date(t) : null;
};

/* ---------- Asia/Kolkata calendar ---------- */

// Midnight (IST) of the day an instant falls on, as an instant
export const istDayStart = (d) => new Date(Math.floor((ms(d) + IST_MS) / DAY) * DAY - IST_MS);
// Whole IST calendar days from `now`'s day to `d`'s day (0 = same day, -1 = yesterday)
export const istDayDiff = (d, now) => Math.round((istDayStart(d) - istDayStart(now)) / DAY);
// Wall-clock parts in IST
export const istParts = (d) => {
  const x = new Date(ms(d) + IST_MS);
  return { y: x.getUTCFullYear(), mo: x.getUTCMonth(), d: x.getUTCDate(), h: x.getUTCHours(), mi: x.getUTCMinutes() };
};
// An IST wall-clock time as an instant
export const istAt = (y, mo, d, h = 0, mi = 0) => new Date(Date.UTC(y, mo, d, h, mi) - IST_MS);
// "2026-11-18T10:00" (a datetime-local value, read as IST) ↔ instant
export const fromIstInput = (v) => (v && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00+05:30`) : null);
export const toIstInput = (d) => new Date(ms(d) + IST_MS).toISOString().slice(0, 16);

const fmt = (opts) => new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...opts });
const TIME = fmt({ hour: "numeric", minute: "2-digit", hour12: true });
const SHORT_DAY = fmt({ weekday: "short", day: "numeric", month: "short" });
const LONG_DAY = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });

export const fmtIstTime = (d) => TIME.format(asDate(d)).replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toUpperCase()}`);
export const fmtIstDay = (d, now) => {
  const diff = istDayDiff(d, now);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return SHORT_DAY.format(asDate(d)).replace(",", "");
};
export const fmtIstWhen = (d, now) => `${fmtIstDay(d, now)}, ${fmtIstTime(d)}`;
export const fmtIstLongDate = (d) => LONG_DAY.format(asDate(d));
export const istGreeting = (now) => {
  const h = istParts(now).h;
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

// "3 hrs" / "2 days" / "25 min"
export const fmtSpan = (span) => {
  const mins = Math.max(1, Math.round(span / 60000));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? "s" : ""}`;
  const days = Math.round(hrs / 24);
  return `${days} day${days > 1 ? "s" : ""}`;
};

// Shortcuts for picking a due time, all in IST
export const laterToday = (now, hours = 3) => {
  const t = new Date(ms(now) + hours * 3600000);
  const p = istParts(t);
  const at = istAt(p.y, p.mo, p.d, p.h, Math.ceil(p.mi / 15) * 15);
  // Past 8 PM it's no longer "today" for a call: next morning instead
  return istParts(at).h >= 20 || istDayDiff(at, now) !== 0 ? tomorrowAt(now) : at;
};
export const tomorrowAt = (now, hour = 10) => {
  const p = istParts(now);
  return istAt(p.y, p.mo, p.d + 1, hour, 0);
};
export const inDaysAt = (now, days, hour = 10) => {
  const p = istParts(now);
  return istAt(p.y, p.mo, p.d + days, hour, 0);
};

/* ---------- Rules (explicit and configurable) ---------- */

// Every kind of work in the list: what it's called, and how urgent it is by default
// (1 comes first). Levels and the limits below are changed in Settings → My day.
export const TASK_KINDS = {
  urgent: { label: "Service concern", level: 1 },
  callback: { label: "Promised callback, once overdue", level: 1 },
  intentReply: { label: "Reply about price, booking or dates", level: 1 },
  reply: { label: "Other customer reply", level: 2 },
  newLead: { label: "New lead, first contact", level: 2 },
  payment: { label: "Payment due", level: 2 },
  extension: { label: "Nursing extension", level: 2 },
  sessions: { label: "Expert session renewal", level: 2 },
  delivery: { label: "Delivery close", level: 2 },
  consultOutcome: { label: "Consultation outcome missing", level: 2 },
  postConsult: { label: "Follow-up after a consultation", level: 2 },
  contact: { label: "Scheduled sales follow-up", level: 2 },
  booking: { label: "Book a consultation", level: 3 },
  notStarted: { label: "Purchased sessions not scheduled", level: 3 },
  feedback: { label: "Feedback after care", level: 3 },
  checkin: { label: "Customer check-in", level: 3 },
  review: { label: "Check back on a waiting lead", level: 3 },
  deferred: { label: "Reconnect with a deferred lead", level: 4 },
};

export const MYDAY_RULES = {
  // New leads that still need a first human contact are shown from this date
  // (the CRM's existing "fresh start" for follow-ups; older ones are unscheduled leads).
  newLeadsSince: FOLLOWUP_CUTOFF,
  // Consultations from earlier days that still have no outcome are shown for this long
  consultOutcomeLookbackDays: 14,
  // Unscheduled leads touched in this many days are counted apart from the older backlog
  schedulingRecentDays: 30,
  // A customer reply waiting longer than this is late
  replyLimitMins: 30,
  // Unanswered chats older than this are history, not work (the Inbox uses the same 30 days)
  replyMaxAgeDays: 30,
  // A consultation this close is highlighted as starting soon
  soonMins: 30,
  // A reply with one of these goes to the top
  intentWords: ["price", "cost", "charges", "how much", "rate", "fees", "package", "book", "booking", "consultation", "available", "pay", "payment", "start", "urgent", "emergency", "today", "tomorrow", "call me"],
  // Changes to the levels in TASK_KINDS
  levels: {},
};

export const FILTERS = [
  ["all", "All tasks"],
  ["newToday", "New leads today"], // its rows are `newToday`, not part of the queue
  ["newLeads", "Needs first contact"],
  ["replies", "Customer replies"],
  ["followups", "Follow-ups"],
  ["paid", "Paid customers"],
];
export const inFilter = (row, id) => id === "all" || row.groups.includes(id);

/* ---------- Lead facts ---------- */

// An open opportunity, which needs a next action: any pipeline column before Won
const isOpenStage = (stage) => !["Won", "Deferred", "Lost"].includes(stage);

// Nobody from the team has reached this lead yet. The customer's own form
// submission is a last interaction, but not contact from us.
export const neverContacted = (l) => !l?.lastActivity || !!l.lastActivity.none || !!l.lastActivity.uncontacted;

// Money still due on a lead or customer. `known` is false when no total was ever recorded:
// that amount is unknown, not zero.
export function balanceOf(l) {
  const total = l?.dealValue > 0 ? Number(l.dealValue) : l?.quoted > 0 ? Number(l.quoted) : 0;
  const paid = Number(l?.amountPaid || 0);
  if (!total) return { known: false, total: null, paid, due: null };
  return { known: true, total, paid, due: Math.max(0, total - paid) };
}
export const paidInFull = (l) => l?.paymentStatus === "Paid" || (balanceOf(l).known && balanceOf(l).due === 0 && balanceOf(l).paid > 0);

// The open task is shown wherever the lead is still being worked. Tasks of lost
// leads are not (Lost cancels them, older data may still have some).
export const taskVisible = (f, lead) => !!lead && f.status === "open" && lead.stage !== "Lost";

export const isBookingTask = (f) =>
  f.kind === "booking" ||
  f.auto === "Consult no-show" ||
  f.auto === "Consult cancelled" ||
  /\b(re)?book\b.*\bconsult|\bconsult\w*\b.*\b(re)?book/i.test(f.action || "");

const TRIGGER_KIND = { expiry: "extension", sessions: "sessions", notStarted: "notStarted", delivery: "delivery", feedback: "feedback", payment: "payment" };
export function taskKind(f, lead) {
  if (f.urgent) return "urgent";
  if (f.callback) return "callback";
  if (TRIGGER_KIND[f.trigger]) return TRIGGER_KIND[f.trigger];
  if (f.type === "Payment") return "payment";
  if (isBookingTask(f)) return "booking";
  if (f.auto === "Deferred") return "deferred";
  if (lead?.stage === "Won") return "checkin";
  if (lead?.stage === "New" && neverContacted(lead)) return "newLead";
  if (lead?.stage === "Consult done") return "postConsult";
  return "contact";
}

// Outcomes that mean the customer was actually reached (a record update or an
// unanswered attempt is not customer contact)
export const CONTACT_OUTCOMES = new Set([
  "Connected", "Follow-up requested", "Not interested", "Payment received", "Part payment received",
  "Promised to pay", "Payment problem", "Consultation booked", "Service purchased", "Not ready yet",
  // outcome tags used elsewhere in the CRM
  "Interested", "Price concern", "Converted",
  // recorded on My day
  "Requested callback", "Payment promised", "Not now", "Customer satisfied", "Renewal interested", "Service concern", "Not renewing",
]);
const NOT_REACHED = /no answer|not responding|busy|missed|unreachable|switched off/i;

// The latest real interaction with the customer, from the lead's history.
export function lastContactOf(lead, events = []) {
  let best = null;
  const take = (at, how) => {
    const t = asDate(at);
    if (t && (!best || t > best.at)) best = { at: t, how };
  };
  for (const e of events || []) {
    if (!e) continue;
    if (e.type === "call" && !NOT_REACHED.test(e.outcome || "")) take(e.at, e.label === "Consult" ? "Consultation" : "Call");
    else if (e.type === "whatsapp") (e.messages || []).filter((m) => m.from === "lead").forEach((m) => take(m.at || e.at, "WhatsApp"));
    else if (e.type === "followup" && e.done && CONTACT_OUTCOMES.has(e.outcome)) take(e.at, e.channel || "Follow-up");
  }
  if (lead?.lastContact?.at) take(lead.lastContact.at, lead.lastContact.how || "Contact");
  return best;
}

const waitingOf = (l) => {
  const reviewAt = asDate(l?.waiting?.reviewAt);
  return reviewAt ? { ...l.waiting, reviewAt } : null;
};

/* ---------- The day ---------- */

const consultEnd = (c) => new Date(ms(c.start) + (Number(c.duration) || 30) * 60000);
const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const inDays = (n) => (n <= 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`);

// "Ok", "Thanks", "👍": the conversation is finished, nobody is waiting
const ACK = /^(?:(?:ok(?:ay)?|k|thanks?|thank (?:you|u)|thankyou|ty|tq|noted|sure|fine|great|got it|no thanks|bye|good night|so much|mam|ma'am|maam|sir|dear|ji)(?: |$))+$/;
const isAck = (m) => {
  if (m.mediaId) return false;
  const said = String(m.text || "").toLowerCase();
  const words = said.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}‍️.!,\s]+/gu, " ").trim();
  return words ? ACK.test(words) : !!said.trim(); // only emoji
};
const hasWord = (text, words) => {
  const t = ` ${String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  return words.some((w) => w.trim() && t.includes(` ${w.toLowerCase().trim()} `));
};

/**
 * Is a person waiting for our answer? Returns { since, text, highIntent } or null.
 * needsReply comes from the WhatsApp webhook; the chat then says whether it was
 * already answered, marked done, or was only a "thank you".
 */
export function replyOf(lead, chat, now = new Date(), rules = MYDAY_RULES) {
  if (!lead?.needsReply || lead.stage === "Lost") return null;
  const msgs = chat?.messages || [];
  // The chat isn't in the inbox: go by when they last wrote to us
  if (!msgs.length) return { since: lead.lastActivity?.inbound ? asDate(lead.lastActivity.at) : null, text: null, highIntent: false };
  if (msgs[msgs.length - 1].from !== "lead" || chat.status === "resolved" || chat.optedOut || chat.blocked) return null;
  let i = msgs.length - 1;
  while (i > 0 && msgs[i - 1].from === "lead") i--;
  const said = msgs.slice(i).filter((m) => !isAck(m));
  const last = said[said.length - 1];
  if (!last || ms(now) - ms(last.at) > rules.replyMaxAgeDays * DAY) return null;
  return { since: asDate(said[0].at), text: String(last.text || "").trim() || "Sent a photo or file", highIntent: said.some((m) => hasWord(m.text, rules.intentWords)) };
}

function reasonFor(kind, f, customer, lead) {
  const service = customer?.services?.find((s) => s.id === f?.serviceId);
  switch (kind) {
    case "payment": {
      const due = customer ? customer.due : balanceOf(lead).due;
      return due > 0 ? `Payment due · ${rupees(due)}` : f?.action || "Payment follow-up";
    }
    // Worked out again each time: the number of days written on the task is from when it was made
    case "extension": return service?.daysLeft != null ? `${service.name} ${service.daysLeft < 0 ? "has ended" : `ends ${inDays(service.daysLeft)}`}` : f?.action;
    case "sessions": return service?.left != null ? `${service.name} · ${service.left} session${service.left === 1 ? "" : "s"} left` : f?.action;
    case "notStarted": return service ? `${service.name} · sessions not scheduled yet` : f?.action;
    case "delivery": return "Delivery is close · discuss postpartum support";
    case "feedback": return "Care completed · ask for feedback";
    case "callback": return "Asked for a callback";
    case "urgent": return `Service concern · ${f?.action || "check it's resolved"}`;
    case "newLead": return "New lead · needs first contact";
    case "booking": return f?.auto === "Consult no-show" ? "Missed consultation · rebook" : f?.auto === "Consult cancelled" ? "Cancelled consultation · rebook" : f?.action || "Book a consultation";
    default: return f?.action || "Follow-up";
  }
}

// Paid customers: which of the four boxes an open task belongs to (anything else is a check-in)
const PAID_CATEGORY = { extension: "nursing", sessions: "sessions", payment: "payments" };

const usablePhone = (l) => !!l.waUserId || String(l.phone || "").replace(/\D/g, "").length >= 10;

/**
 * Everything My Day shows, from one set of rules.
 *   queue: { today, overdue, completed }  rows; today and overdue never share one
 *   cards, metrics                        counts of those same rows
 *   consultations                         today's, in time order
 *   paid                                  open tasks of paid customers, in four boxes
 *   unscheduled                           open leads with nothing planned
 * chats: buildChats(...) of ./whatsapp-inbox.js; customers: buildCustomers(...) of
 * ./customers.js, or null until purchases have loaded.
 */
// Everything on My day's list that came up before today, for a one-off clear-out. Money owed
// and consultations stay: they're cleared by recording the payment or the outcome.
export function backlogOf(queue, now = new Date()) {
  const start = ms(istDayStart(now));
  const rows = [...queue.today, ...queue.overdue].filter((x) => x.kind !== "payment" && !x.consultId && ms(x.since || x.due) < start);
  const of = (test) => rows.filter(test).map((x) => x.leadId);
  return {
    rows,
    taskIds: rows.map((x) => x.taskId).filter(Boolean),
    replyLeadIds: of((x) => x.kind === "reply"),
    waitLeadIds: of((x) => x.kind === "review"),
    newLeadsSince: start, // new leads with no first contact before this stay off My day
  };
}

export function buildMyDay({ leads = [], followups = [], consults = [], timelines = {}, chats = [], customers = null, now = new Date(), rules = {} } = {}) {
  const r = { ...MYDAY_RULES, ...rules };
  const t = ms(now);
  const leadOf = new Map(leads.map((l) => [l.id, l]));
  const chatFor = new Map(chats.filter((c) => c.leadId).map((c) => [c.leadId, c]));
  const customerOf = new Map((customers || []).map((c) => [c.id, c]));
  const isToday = (d) => !!asDate(d) && istDayDiff(d, now) === 0;
  const levelOf = (kind, late) => {
    const n = Number(r.levels?.[kind]) || TASK_KINDS[kind].level;
    return kind === "callback" && !late ? Math.max(2, n) : n;
  };
  const row = (l, kind, x) => ({
    leadId: l.id,
    lead: l,
    customer: customerOf.get(l.id) || null,
    name: l.name,
    chat: l.phone || l.waUserId || "",
    kind,
    level: levelOf(x.highIntent ? "intentReply" : kind, x.overdueBy > 0),
    groups: [kind === "reply" ? "replies" : l.stage === "Won" ? "paid" : kind === "newLead" ? "newLeads" : "followups"],
    taskId: null,
    type: "WhatsApp",
    due: null,
    since: null,
    overdueBy: 0,
    ...x,
  });
  const today = [];
  const overdue = [];
  const hasAction = new Set(); // lead ids with something planned or on the list

  // 1. Customer replies waiting for a person
  const replies = new Map();
  for (const l of leads) {
    const w = replyOf(l, chatFor.get(l.id), now, r);
    if (!w) continue;
    hasAction.add(l.id);
    const x = row(l, "reply", { id: `reply:${l.id}`, reason: w.text || "Sent a message on WhatsApp", quote: !!w.text, since: w.since, createdAt: w.since, highIntent: w.highIntent, late: !!w.since && t - ms(w.since) > r.replyLimitMins * 60000 });
    if (l.stage === "New" && neverContacted(l)) x.groups.push("newLeads"); // answering it is the first contact
    replies.set(l.id, x);
    today.push(x);
  }

  // 2. Open tasks (the same records Follow-ups shows)
  const taskRow = (f) => {
    const l = leadOf.get(f.leadId);
    const kind = taskKind(f, l);
    const due = asDate(f.due);
    return row(l, kind, {
      id: `task:${f.id}`, taskId: f.id, type: f.type || "WhatsApp", reason: reasonFor(kind, f, customerOf.get(l.id), l), action: f.action || null,
      serviceId: f.serviceId || null, due, overdueBy: due && ms(due) < t ? t - ms(due) : 0, createdAt: asDate(f.createdAt),
    });
  };
  const openTasks = followups.filter((f) => taskVisible(f, leadOf.get(f.leadId)));
  for (const f of openTasks) {
    hasAction.add(f.leadId);
    const x = taskRow(f);
    const reply = replies.get(f.leadId);
    if (x.kind === "newLead" && reply) {
      reply.taskId ??= f.id; // same person, same reason: the reply row closes this task too
      continue;
    }
    if (!x.due || (!x.overdueBy && !isToday(x.due))) continue; // undated is never late; later days live in Follow-ups
    (x.overdueBy ? overdue : today).push(x);
  }

  // 3. New leads that need a first human contact (no task yet)
  for (const l of leads) {
    if (l.stage !== "New" || !neverContacted(l) || hasAction.has(l.id)) continue;
    const at = asDate(l.createdAt);
    if (!at || ms(at) < ms(r.newLeadsSince) || !usablePhone(l)) continue; // saved settings bring the date back as text
    hasAction.add(l.id);
    today.push(row(l, "newLead", { id: `new:${l.id}`, reason: "New lead · needs first contact", since: at, createdAt: at }));
  }

  // 4. Consultations from earlier days with no outcome recorded (today's are in their own section)
  const todayStart = ms(istDayStart(now));
  const lookback = todayStart - r.consultOutcomeLookbackDays * DAY;
  for (const c of consults) {
    const l = leadOf.get(c.leadId);
    if (!l || c.status !== "scheduled") continue;
    hasAction.add(c.leadId);
    const end = consultEnd(c);
    if (ms(c.start) >= todayStart || ms(end) >= t || ms(end) < lookback || l.stage === "Lost") continue;
    overdue.push(row(l, "consultOutcome", { id: `consult:${c.id}`, consultId: c.id, type: "Consult", reason: "Consultation outcome not recorded", due: end, overdueBy: t - ms(end), createdAt: asDate(c.bookedAt) }));
  }

  // 5. Waiting states: quiet until their review time
  for (const l of leads) {
    const w = hasAction.has(l.id) || !isOpenStage(l.stage) ? null : waitingOf(l);
    if (!w) continue;
    hasAction.add(l.id);
    const overdueBy = Math.max(0, t - ms(w.reviewAt));
    if (!overdueBy && !isToday(w.reviewAt)) continue; // a valid wait: nothing to do yet
    (overdueBy ? overdue : today).push(row(l, "review", { id: `review:${l.id}`, reason: `Check back · ${w.reason || "waiting on the customer"}`, due: w.reviewAt, overdueBy, createdAt: asDate(w.setAt) }));
  }

  // 6. Open leads with nothing planned. Left out: numbers that can't be messaged, people who
  // asked us to stop, and records already marked lost, invalid or duplicate.
  const unscheduled = [];
  for (const l of leads) {
    const deferEnded = l.stage === "Deferred" && asDate(l.deferredUntil) && ms(l.deferredUntil) <= t;
    if (hasAction.has(l.id) || (!isOpenStage(l.stage) && !deferEnded)) continue;
    if (!usablePhone(l) || chatFor.get(l.id)?.optedOut || chatFor.get(l.id)?.blocked || l.lostReason || /invalid|duplicate/i.test(l.legacy?.stage || "")) continue;
    // When anything last happened: it arrived, enquired, changed stage or was worked on
    const touched = Math.max(0, ...[l.createdAt, l.enquiredAt, l.stageSince, l.lastActivity?.at].map(ms).filter(Number.isFinite));
    unscheduled.push({ leadId: l.id, recent: t - touched <= r.schedulingRecentDays * DAY });
  }

  // 7. What was finished today
  const completed = [];
  const finish = (l, kind, x) => completed.push(row(l, kind, x));
  for (const f of followups) {
    const l = leadOf.get(f.leadId);
    if (!l || f.status !== "done" || !isToday(f.completedAt)) continue;
    const kind = taskKind(f, l);
    finish(l, kind, { id: `done:${f.id}`, reason: f.action || reasonFor(kind, f, customerOf.get(l.id), l), outcome: f.outcome || null, doneAt: asDate(f.completedAt) });
  }
  const answered = new Map(); // lead id → when we last replied today
  let calls = 0;
  for (const c of chats) {
    if (!leadOf.has(c.leadId)) continue;
    for (let i = c.messages.length - 1; i > 0 && ms(c.messages[i].at) >= todayStart; i--)
      if (c.messages[i].from !== "lead" && c.messages[i - 1].from === "lead") {
        answered.set(c.leadId, { at: c.messages[i].at });
        break;
      }
  }
  for (const [id, events] of Object.entries(timelines)) {
    const l = leadOf.get(id);
    if (!l) continue;
    for (const e of events || []) {
      if (!e || !isToday(e.at)) continue;
      if (e.type === "call" || (e.done && e.channel === "Call")) calls++;
      if (e.type !== "followup" || !e.done || !e.kind) continue;
      if (e.kind === "reply") answered.set(id, { at: e.at, outcome: e.outcome });
      else if (!e.taskId) finish(l, TASK_KINDS[e.kind] ? e.kind : "contact", { id: `done:${e.id}`, reason: e.action || "Follow-up", outcome: e.outcome, doneAt: asDate(e.at) });
    }
  }
  const tasksDone = completed.length;
  for (const [id, a] of answered) finish(leadOf.get(id), "reply", { id: `done-reply:${id}`, reason: "Replied on WhatsApp", outcome: a.outcome || null, doneAt: asDate(a.at) });
  completed.sort((a, b) => ms(b.doneAt) - ms(a.doneAt));

  // 8. Paid customers: the same open tasks, whatever day they're for, plus money owed with nothing planned
  const paid = { nursing: [], sessions: [], payments: [], checkins: [] };
  for (const f of openTasks) {
    if (leadOf.get(f.leadId).stage !== "Won") continue;
    const x = taskRow(f);
    paid[PAID_CATEGORY[x.kind] || "checkins"].push(x);
  }
  const chased = new Set(paid.payments.map((x) => x.leadId));
  for (const c of customers || []) if (c.due > 0 && !chased.has(c.id)) paid.payments.push(row(c.lead, "payment", { id: `due:${c.id}`, type: "Payment", reason: `Payment due · ${rupees(c.due)}` }));
  for (const k of Object.keys(paid)) paid[k] = sortRows(paid[k], "time");

  // 9. Everyone who arrived today, one row each: what's open for them, else their next step
  const newToday = leads.filter((l) => isToday(l.enquiredAt || l.createdAt)).map((l) => {
    const openRow = sortRows([...today, ...overdue].filter((x) => x.leadId === l.id))[0];
    const next = openRow ? null : openTasks.filter((f) => f.leadId === l.id && asDate(f.due)).sort((a, b) => ms(a.due) - ms(b.due))[0];
    const kind = l.stage === "New" && neverContacted(l) ? "newLead" : "contact";
    return openRow || (next && taskRow(next)) || row(l, kind, { id: `lead:${l.id}`, reason: kind === "newLead" ? "New lead · needs first contact" : "Already contacted", due: asDate(waitingOf(l)?.reviewAt), createdAt: asDate(l.createdAt) });
  });

  const consultations = todaysConsultations({ consults, leadOf, now, soonMins: r.soonMins });
  const held = consultations.filter((c) => c.status !== "cancelled");
  const of = (id, rows = [...today, ...overdue]) => rows.filter((x) => inFilter(x, id));
  const paidRows = of("paid");
  const renewals = paidRows.filter((x) => x.kind === "extension" || x.kind === "sessions").length;
  const todayYmd = new Date(t + IST_MS).toISOString().slice(0, 10);
  const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
  return {
    queue: { today, overdue, completed },
    consultations,
    newToday,
    paid,
    paidDue: sum(customers || [], (c) => Math.max(0, c.due)),
    unscheduled,
    cards: {
      newLeads: { received: newToday.length, needContact: of("newLeads").length },
      replies: { awaiting: replies.size, late: of("replies").filter((x) => x.late).length },
      consultations: { total: held.length, completed: held.filter((c) => c.status === "completed").length, toRecord: held.filter((c) => c.status === "needsOutcome").length, next: consultations.find((c) => c.next) || null },
      followups: { today: of("followups", today).length, overdue: of("followups", overdue).length },
      paid: { customers: new Set(paidRows.map((x) => x.leadId)).size, renewals, other: paidRows.length - renewals },
    },
    metrics: {
      calls,
      replies: answered.size,
      tasks: tasksDone,
      booked: consults.filter((c) => c.status !== "rescheduled-old" && leadOf.has(c.leadId) && isToday(c.bookedAt)).length,
      converted: leads.filter((l) => l.stage === "Won" && isToday(l.stageSince)).length,
      // Money dated today, less refunds. Unknown until purchases have loaded.
      revenue: customers && sum(customers, (c) => sum(c.payments.filter((p) => p.paid_at === todayYmd), (p) => Number(p.amount))),
    },
  };
}

// Rows without the value go last
const first = (a, b) => (Number.isFinite(a) ? (Number.isFinite(b) ? a - b : -1) : Number.isFinite(b) ? 1 : 0);
export const SORTS = {
  priority: ["Priority", (a, b) => a.level - b.level || first(ms(a.due || a.since), ms(b.due || b.since))],
  waiting: ["Longest waiting", (a, b) => first(ms(a.since || a.due), ms(b.since || b.due))],
  time: ["Scheduled time", (a, b) => first(ms(a.due), ms(b.due))],
  recent: ["Recently added", (a, b) => first(-ms(a.createdAt), -ms(b.createdAt))],
};
export const sortRows = (rows, by = "priority") => [...rows].sort((a, b) => SORTS[by][1](a, b) || String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id)));

const FINISHED = ["completed", "noshow", "cancelled"];
function todaysConsultations({ consults, leadOf, now, soonMins }) {
  const t = ms(now);
  const list = consults
    .filter((c) => c.status !== "rescheduled-old" && leadOf.has(c.leadId) && istDayDiff(c.start, now) === 0)
    .sort((a, b) => ms(a.start) - ms(b.start) || String(a.id).localeCompare(String(b.id)))
    .map((c) => {
      const l = leadOf.get(c.leadId);
      const status =
        c.status === "cancelled" ? "cancelled" : c.status === "done" ? "completed" : c.status === "noshow" ? "noshow"
          : ms(consultEnd(c)) < t ? "needsOutcome" : ms(c.start) <= t ? "live" : c.rescheduledFrom ? "rescheduled" : "upcoming";
      const finished = FINISHED.includes(status);
      return {
        id: c.id, leadId: l.id, lead: l, name: l.name, chat: l.phone || l.waUserId || "", start: asDate(c.start), duration: Number(c.duration) || 30, mode: c.mode || null,
        status, finished, outcome: c.outcome || null, next: false, soon: !finished && ms(c.start) > t && ms(c.start) - t <= soonMins * 60000,
      };
    });
  const next = list.find((c) => ["live", "upcoming", "rescheduled"].includes(c.status));
  if (next) next.next = true;
  return list;
}

/* ---------- Recording an outcome ---------- */

// What each outcome does. Nothing here records money: a purchase, a payment or a
// booking is only ever saved by its own form (handoff), never by the outcome alone.
//   next: the next step it needs ("task" or "wait") and how that's filled in
//   reason: asks why; note: needs a note; lost: closes the lead; move: from stage → to stage
export const OUTCOMES = {
  Interested: { next: "task", action: "Share details and follow up", when: "tomorrow", move: { New: "Qualified" } },
  "No answer": { next: "task", action: "Try again on WhatsApp", when: "later" },
  "Consultation booked": { handoff: "booking" },
  "Requested callback": { next: "task", action: "Contact them at the time they asked for", when: "later", flags: { callback: true } },
  "Payment promised": { next: "task", type: "Payment", action: "Check the promised payment", when: "tomorrow", move: { New: "Payment pending", Qualified: "Payment pending", "Consult done": "Payment pending" } },
  "Not interested": { reason: "lost", lost: true },
  "Not now": { next: "wait", when: "days3" },
  "Service purchased": { handoff: "purchase" },
  "Customer satisfied": {},
  "Renewal interested": { next: "task", action: "Follow up on the renewal", when: "tomorrow" },
  "Renewal confirmed": { handoff: "renewal" },
  "Payment received": { handoff: "payment" },
  "Service concern": { note: true, next: "task", action: "Check the concern is resolved", when: "later", flags: { urgent: true } },
  "Not renewing": { reason: "renewal" },
};
export const NOT_RENEWING_REASONS = ["Care is no longer needed", "Price", "Family will manage", "Unhappy with the service", "Chose another provider", "Other"];

const PROSPECT = ["Interested", "No answer", "Consultation booked", "Requested callback", "Payment promised", "Not interested", "Not now", "Service purchased"];
const CUSTOMER = ["Customer satisfied", "Renewal interested", "Renewal confirmed", "Payment received", "Requested callback", "Service concern", "Not renewing", "No answer"];
const OWES = ["Payment received", "Payment promised", "Requested callback", "Service concern", "No answer"];
export const outcomesFor = (row) => (row.lead.stage !== "Won" ? PROSPECT : row.kind === "payment" ? OWES : CUSTOMER);

/**
 * Applies a recorded outcome. Pure: returns the new task list, the lead
 * changes and the history events. Saving the same submission twice gives the
 * same result (the next task's id is chosen once by the caller).
 *
 *   next: { kind: "task", type, due, action } | { kind: "wait", reason, reviewAt } | null
 *   channel: how the customer was reached; reason: why they said no
 */
export function applyOutcome({ followups, lead, row, outcome, note = "", reason = null, channel = "WhatsApp", next = null, now = new Date(), by = "You", nextId, eventIds = {} }) {
  const at = new Date(ms(now));
  const reached = CONTACT_OUTCOMES.has(outcome);
  const rule = OUTCOMES[outcome] || {};
  let out = followups.map((f) => (row.taskId && f.id === row.taskId && f.status === "open" ? { ...f, status: "done", completedAt: at, completedBy: by, outcome, outcomeReason: reason, outcomeNote: note || null } : f));
  const leadPatch = { lastActivity: { type: channel, at, by, none: false }, needsReply: reached ? false : !!lead.needsReply };
  if (reached) leadPatch.lastContact = { at, how: channel };
  if (row.kind === "review") leadPatch.waiting = null;
  const events = [{
    id: eventIds.done || `ev-${row.id}-${at.getTime()}`, type: "followup", done: true, kind: row.kind, ...(row.taskId ? { taskId: row.taskId } : {}), by, at, outcome, channel,
    action: row.kind === "reply" ? "Customer reply" : row.action || row.reason || "", ...(reason || note ? { notes: [reason, note].filter(Boolean).join(" · ") } : {}),
  }];
  const to = rule.move?.[lead.stage];
  if (to && hasStage(to)) { // a removed column: the lead stays where it is
    leadPatch.stage = to;
    events.unshift({ id: eventIds.stage || `ev-stage-${lead.id}-${at.getTime()}`, type: "stage", from: lead.stage, to, by, at: new Date(at.getTime() + 2) });
  }
  let nextTaskId = null;
  if (next?.kind === "task") {
    const step = { type: next.type || "WhatsApp", action: next.action || "Follow-up", due: new Date(ms(next.due)), callback: false, urgent: false, ...rule.flags };
    // One open follow-up of each type per person: an existing one moves instead of getting a twin.
    // Suggested renewals, check-ins and bookings are their own reasons, so they're left alone.
    const same = out.find((f) => f.id === nextId) || out.find((f) => f.leadId === lead.id && f.status === "open" && f.type === step.type && !isBookingTask(f) && (step.type === "Payment" || !f.trigger));
    nextTaskId = same ? same.id : nextId;
    out = same
      ? out.map((f) => (f.id === same.id ? { ...f, ...step, ...(ms(f.due) !== ms(step.due) ? { snoozes: [...(f.snoozes || []), { from: asDate(f.due), to: step.due, at, by }] } : {}) } : f))
      : [...out, { id: nextId, leadId: lead.id, ...step, owner: lead.owner || by, status: "open", createdAt: at }];
    if (row.taskId) out = out.map((f) => (f.id === row.taskId ? { ...f, nextTaskId } : f));
    Object.assign(leadPatch, { nextFollowUp: step.due, nextAction: step.action, waiting: null });
    events.push({ id: eventIds.next || `ev-next-${nextId}`, type: "followup", by, at: new Date(at.getTime() + 1), when: step.due, action: step.action });
  } else if (next?.kind === "wait") {
    const reviewAt = new Date(ms(next.reviewAt));
    Object.assign(leadPatch, { waiting: { reason: next.reason, reviewAt, setAt: at, by }, nextFollowUp: null });
    events.push({ id: eventIds.next || `ev-wait-${lead.id}-${at.getTime()}`, type: "edit", by, at: new Date(at.getTime() + 1), text: `Waiting: ${next.reason} · review ${fmtIstWhen(reviewAt, at)}` });
  }
  return { followups: out, leadPatch, events, nextTaskId };
}

// Validation shared by the form and tests: an outcome that leaves something to do must come
// with a scheduled next action, or a wait with a review time, in the future.
export function outcomeProblem({ outcome, next, reason, note, now = new Date() }) {
  const rule = OUTCOMES[outcome];
  if (!rule) return "Choose what happened.";
  if (rule.handoff) return null;
  if (rule.reason && !String(reason || "").trim()) return "Choose a reason.";
  if (rule.note && !String(note || "").trim()) return "Say what the concern is.";
  if (!next) return rule.next ? "Choose the next step." : null;
  const when = next.kind === "task" ? next.due : next.reviewAt;
  if (!when || !Number.isFinite(ms(when))) return "Pick a date and time.";
  if (ms(when) <= ms(now)) return "Pick a time in the future.";
  if (next.kind === "task" && !String(next.action || "").trim()) return "Say what the next action is.";
  if (next.kind === "wait" && !String(next.reason || "").trim()) return "Say what you're waiting for.";
  return null;
}

/* ---------- Snooze ---------- */

// Moves an existing task (never creates a second one) and keeps the history.
export function snoozeTask(followups, taskId, until, now = new Date(), by = "You") {
  const to = new Date(ms(until));
  if (!Number.isFinite(to.getTime()) || to.getTime() <= ms(now)) throw new Error("Snooze needs a future time");
  return followups.map((f) =>
    f.id === taskId ? { ...f, due: to, snoozes: [...(f.snoozes || []), { from: asDate(f.due), to, at: new Date(ms(now)), by }] } : f,
  );
}

// When something is due, or how long the customer has been waiting
export function dueText(row, now) {
  if (!row.due) return row.since ? `Waiting ${fmtSpan(ms(now) - ms(row.since))}` : "Not scheduled";
  if (row.overdueBy > 0) return `Overdue by ${fmtSpan(row.overdueBy)} · was ${fmtIstWhen(row.due, now)}`;
  return fmtIstWhen(row.due, now);
}

export const lastContactText = (c, now) => (c ? `${fmtIstDay(c.at, now)}${istDayDiff(c.at, now) === 0 ? `, ${fmtIstTime(c.at)}` : ""} · ${c.how}` : "None recorded");

/* ---------- Keeping tasks true to what happened ---------- */

const nextWorkingMorning = (now) => tomorrowAt(now, 10);

/**
 * Closes tasks made obsolete by authoritative events and adds the one follow-up
 * a part payment still needs. Safe to run any number of times: it returns the
 * same array when nothing changes, and tasks it creates have fixed ids.
 *  - A booking task (book / rebook a consultation) closes when the lead has a
 *    scheduled consultation booked after the task was created.
 *  - A payment task closes only when the customer has paid in full.
 *  - A deal recorded in this session with money still due gets a "Collect
 *    balance" task, unless a payment task is already open.
 */
export function reconcileTasks(followups, leads, consults, now = new Date(), by = "System") {
  const leadOf = new Map(leads.map((l) => [l.id, l]));
  let changed = false;
  let out = followups.map((f) => {
    if (f.status !== "open") return f;
    const l = leadOf.get(f.leadId);
    if (!l) return f;
    if (isBookingTask(f)) {
      const created = ms(f.createdAt) || 0;
      const booked = consults.find(
        (c) => c.leadId === f.leadId && c.status === "scheduled" && (ms(c.bookedAt) || ms(c.start)) >= created && ms(c.start) >= created,
      );
      if (booked) {
        changed = true;
        return { ...f, status: "done", completedAt: new Date(ms(now)), completedBy: by, outcome: "Consultation booked", resolvedBy: `consult:${booked.id}` };
      }
    }
    if (f.type === "Payment" && paidInFull(l)) {
      changed = true;
      return { ...f, status: "done", completedAt: new Date(ms(now)), completedBy: by, outcome: "Paid in full", resolvedBy: "payment" };
    }
    return f;
  });
  for (const l of leads) {
    if (l.stage !== "Won" || !l.lastWin?.at) continue;
    const b = balanceOf(l);
    if (!b.known || b.due <= 0) continue;
    if (out.some((f) => f.leadId === l.id && f.status === "open" && f.type === "Payment")) continue;
    const id = `fu-bal-${l.id}-${ms(l.lastWin.at)}`;
    if (out.some((f) => f.id === id)) continue; // created before (maybe already done): never twice
    out = [...out, { id, leadId: l.id, type: "Payment", action: `Collect balance · ₹${Math.round(b.due).toLocaleString("en-IN")}`, due: nextWorkingMorning(now), owner: l.owner || "You", status: "open", auto: "Balance due", createdAt: new Date(ms(now)) }];
    changed = true;
  }
  return changed ? out : followups;
}

/**
 * Some screens set a follow-up date on the lead itself ("Snooze", "Set
 * follow-up" on Leads and the lead record). A date with no task never reached
 * Follow-ups or My Day. For each lead whose date was just changed here, this
 * moves the lead's next open task to that date, or creates one.
 */
export function followUpDatesToTasks(followups, changedLeads, consults, now = new Date()) {
  let out = followups;
  for (const l of changedLeads) {
    const when = asDate(l.nextFollowUp);
    if (!when || l.stage === "Lost" || l.stage === "Won") continue;
    const near = (d) => Math.abs(ms(d) - ms(when)) < 60000;
    const open = out.filter((f) => f.leadId === l.id && f.status === "open");
    if (open.some((f) => near(f.due))) continue;
    if (consults.some((c) => c.leadId === l.id && c.status === "scheduled" && near(c.start))) continue;
    const movable = open.filter((f) => f.type !== "Payment").sort((a, b) => ms(a.due) - ms(b.due))[0];
    if (movable) {
      out = out.map((f) => (f.id === movable.id ? { ...f, due: when, snoozes: [...(f.snoozes || []), { from: asDate(f.due), to: when, at: new Date(ms(now)), by: "You" }] } : f));
      continue;
    }
    const id = `fu-date-${l.id}-${ms(when)}`;
    if (out.some((f) => f.id === id)) continue;
    out = [...out, { id, leadId: l.id, type: "WhatsApp", action: l.nextAction || "Follow up on WhatsApp", due: when, owner: l.owner || "You", status: "open", auto: "Follow-up date", createdAt: new Date(ms(now)) }];
  }
  return out;
}
