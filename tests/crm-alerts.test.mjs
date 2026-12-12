// WhatsApp alerts to the owner. Run with: npm test
// Fixtures only: nothing here talks to the database or WhatsApp.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMyDay } from "../src/components/crm-v2/myday.js";
import { alertItems, alertText, isQuiet, remember, unsent } from "../src/lib/crm-alerts.js";

const ist = (s) => new Date(`${s}+05:30`);
const NOW = ist("2026-12-12T14:00:00");
const lead = (id, extra = {}) => ({ id, name: `Lead ${id}`, phone: "9000000000", stage: "Qualified", careKind: "B", createdAt: ist("2026-12-10T10:00:00"), lastActivity: { type: "Call", at: ist("2026-12-10T11:00:00"), none: false }, ...extra });
const chat = (leadId, said) => ({ leadId, status: "open", optedOut: false, messages: said.map(([from, text, at]) => ({ from, text, at: ist(at) })) });
const rowsOf = (args) => {
  const d = buildMyDay({ now: NOW, ...args });
  return [...d.queue.today, ...d.queue.overdue];
};

test("a new lead is alerted after 15 minutes, not before", () => {
  const fresh = (id, at) => lead(id, { stage: "New", createdAt: ist(at), lastActivity: { none: true } });
  const items = alertItems(rowsOf({ leads: [fresh("a", "2026-12-12T13:50:00"), fresh("b", "2026-12-12T13:40:00")] }), NOW);
  assert.deepEqual(items.map((i) => i.key), ["new:b"]);
});

test("a reply is alerted once late, and again when its window is about to close", () => {
  const leads = [lead("late", { needsReply: true }), lead("ok", { needsReply: true }), lead("closing", { needsReply: true })];
  const chats = [
    chat("late", [["lead", "Price?", "2026-12-12T13:00:00"]]),
    chat("ok", [["lead", "Price?", "2026-12-12T13:50:00"]]),
    chat("closing", [["lead", "Is a night nurse free?", "2026-12-11T16:00:00"]]),
  ];
  const items = alertItems(rowsOf({ leads, chats }), NOW);
  assert.deepEqual(items.map((i) => i.group).sort(), ["closing", "reply"]);
  assert.match(alertText(items), /1 reply window closing: Lead closing \(2 hrs left\) · 1 customer waiting for a reply: Lead late \(1 hr\)/);
});

test("the window-closing reply goes to the top of My Day", () => {
  const leads = [lead("x", { needsReply: true })];
  const [row] = rowsOf({ leads, chats: [chat("x", [["lead", "ok", "2026-12-11T16:00:00"], ["lead", "when can she start", "2026-12-11T16:01:00"]])] });
  assert.equal(row.level, 1);
  assert.ok(row.closesAt);
});

test("nothing is alerted twice; a new message alerts again", () => {
  const leads = [lead("a", { needsReply: true })];
  const first = alertItems(rowsOf({ leads, chats: [chat("a", [["lead", "Hi", "2026-12-12T13:00:00"]])] }), NOW);
  const log = remember({}, first, NOW);
  assert.equal(unsent(first, log).length, 0);
  const again = alertItems(rowsOf({ leads, chats: [chat("a", [["lead", "Hi", "2026-12-12T13:00:00"], ["agent", "Hello!", "2026-12-12T13:05:00"], ["lead", "Price?", "2026-12-12T13:20:00"]])] }), NOW);
  assert.equal(unsent(again, log).length, 1);
  // Old entries are forgotten after a month
  assert.deepEqual(remember({ old: +ist("2026-11-01T10:00:00") }, [], NOW), {});
});

test("the text is one line, names are short, long lists say how many more", () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ group: "newLead", key: `new:${i}`, name: `Name\n${i} ${"x".repeat(40)}`, span: (i + 1) * 3600000 }));
  const text = alertText(items);
  assert.doesNotMatch(text, /[\n\t]| {4}/);
  assert.match(text, /^7 new leads not contacted: .* and 2 more$/);
});

test("quiet from 10 PM to 8 AM India time", () => {
  assert.equal(isQuiet(ist("2026-12-12T21:59:00")), false);
  assert.equal(isQuiet(ist("2026-12-12T22:00:00")), true);
  assert.equal(isQuiet(ist("2026-12-13T07:59:00")), true);
  assert.equal(isQuiet(ist("2026-12-13T08:00:00")), false);
});
