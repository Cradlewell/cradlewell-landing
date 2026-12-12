// WhatsApp alerts to the owner's own number: which My Day rows need one, and the alert text.
// Pure functions, covered by tests/crm-alerts.test.mjs. /api/alerts loads the data and sends.
import { buildMyDay, fmtSpan, istParts } from "../components/crm-v2/myday.js";

export const ALERT_RULES = {
  newLeadMins: 15, // a new lead nobody has contacted after this long
  // Replies: My Day's "late" (30 minutes) and "reply window closes in 4 hours" decide
  quietFrom: 22, // no alerts from 10 PM…
  quietUntil: 8, // …to 8 AM, India time: what came in overnight goes in the 8 AM alert
  keepDays: 31, // how long a sent alert is remembered (My Day shows replies for 30 days)
  namesShown: 5,
};

const ms = (d) => (d ? new Date(d).getTime() : NaN);

export const isQuiet = (now, r = ALERT_RULES) => {
  const { h } = istParts(now);
  return h >= r.quietFrom || h < r.quietUntil;
};

// What's waiting, each with a key that stays the same until something new happens
// rows: [...buildMyDay().queue.today, ...queue.overdue]
export function alertItems(rows, now, r = ALERT_RULES) {
  const t = ms(now);
  const items = [];
  for (const x of rows) {
    if (x.doneAt) continue;
    const since = ms(x.since || x.createdAt);
    if (x.kind === "reply" && x.closesAt) items.push({ group: "closing", key: `close:${x.leadId}@${ms(x.closesAt)}`, name: x.name, span: ms(x.closesAt) - t });
    else if (x.kind === "reply" && x.late) items.push({ group: "reply", key: `reply:${x.leadId}@${since}`, name: x.name, span: t - since });
    else if (x.kind === "newLead" && t - since >= r.newLeadMins * 60000) items.push({ group: "newLead", key: `new:${x.leadId}`, name: x.name, span: t - since });
  }
  return items;
}

// Only the items not alerted before; log is { key: sent at (ms) }
export const unsent = (items, log) => items.filter((i) => !log[i.key]);

// crm: what loadCrm() gives, with chats. The items still to alert, by My Day's own rules.
export function alertsDue(crm, log, now) {
  const day = buildMyDay({ ...crm, now, rules: crm.settings?.myday });
  return unsent(alertItems([...day.queue.today, ...day.queue.overdue], now), log);
}

export function remember(log, items, now, r = ALERT_RULES) {
  const t = ms(now);
  const kept = Object.fromEntries(Object.entries(log).filter(([, at]) => t - at < r.keepDays * 86400000));
  for (const i of items) kept[i.key] = t;
  return kept;
}

// One line: WhatsApp refuses template values with line breaks, tabs or long runs of spaces
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 30) || "Unnamed";
const GROUPS = [
  ["closing", (n) => `${n} reply window${n === 1 ? "" : "s"} closing`, (i) => `${clean(i.name)} (${fmtSpan(i.span)} left)`],
  ["newLead", (n) => `${n} new lead${n === 1 ? "" : "s"} not contacted`, (i) => `${clean(i.name)} (${fmtSpan(i.span)})`],
  ["reply", (n) => `${n} customer${n === 1 ? "" : "s"} waiting for a reply`, (i) => `${clean(i.name)} (${fmtSpan(i.span)})`],
];
export function alertText(items, r = ALERT_RULES) {
  return GROUPS.flatMap(([g, head, one]) => {
    const list = items.filter((i) => i.group === g).sort((a, b) => (g === "closing" ? a.span - b.span : b.span - a.span));
    if (!list.length) return [];
    const more = list.length - r.namesShown;
    return [`${head(list.length)}: ${list.slice(0, r.namesShown).map(one).join(", ")}${more > 0 ? ` and ${more} more` : ""}`];
  }).join(" · ");
}
