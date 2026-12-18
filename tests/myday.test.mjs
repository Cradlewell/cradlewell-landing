// My Day rules. Run with: npm test
// Fixtures only: nothing here talks to the database.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildMyDay, backlogOf, applyOutcome, outcomeProblem, outcomesFor, snoozeTask, reconcileTasks, followUpDatesToTasks, sortRows, inFilter, replyOf,
  istDayDiff, istDayStart, fromIstInput, laterToday, tomorrowAt, balanceOf, FILTERS, OUTCOMES, TASK_KINDS,
} from "../src/components/crm-v2/myday.js";
import { buildCustomers, careText, syncCustomerTasks, DEFAULT_RULES } from "../src/components/crm-v2/customers.js";

// 17 Nov 2026, 2:00 PM IST
const NOW = new Date("2026-11-17T08:30:00Z");
const ist = (s) => new Date(`${s}+05:30`);
const lead = (id, extra = {}) => ({
  id, name: `Lead ${id}`, phone: "9000000000", stage: "Qualified", careKind: "B",
  createdAt: ist("2026-11-16T10:00:00"), stageSince: ist("2026-11-16T10:00:00"),
  lastActivity: { type: "Call", at: ist("2026-11-16T11:00:00"), none: false }, ...extra,
});
const task = (id, leadId, due, extra = {}) => ({ id, leadId, type: "WhatsApp", action: "Follow up", due, status: "open", createdAt: ist("2026-11-16T09:00:00"), ...extra });
const ids = (rows) => rows.map((r) => r.id);
const day = (args) => buildMyDay({ now: NOW, ...args });
const open = (d) => [...d.queue.today, ...d.queue.overdue];
// said: ["lead" | "agent", text, time]
const chat = (leadId, said, extra = {}) => ({ leadId, status: "open", optedOut: false, messages: said.map(([from, text, at]) => ({ from, text, at: ist(at) })), ...extra });
const fresh = { stage: "New", createdAt: ist("2026-11-17T09:00:00"), lastActivity: { none: true } };

test("clearing the backlog leaves only what came up today", () => {
  const leads = [
    lead("old", { ...fresh, createdAt: ist("2026-11-16T09:00:00") }), lead("new", fresh),
    lead("late"), lead("soon"), lead("asked", { needsReply: true }), lead("owes"),
  ];
  const followups = [task("t1", "late", ist("2026-11-16T10:00:00")), task("t2", "soon", ist("2026-11-17T10:00:00")), task("t3", "owes", ist("2026-11-15T10:00:00"), { type: "Payment" })];
  const chats = [chat("asked", [["lead", "Is a nurse free?", "2026-11-16T18:00:00"]])];
  const b = backlogOf(day({ leads, followups, chats }).queue, NOW);
  assert.deepEqual(b.rows.map((x) => x.leadId).sort(), ["asked", "late", "old"]);
  const after = day({
    leads: leads.map((l) => (b.replyLeadIds.includes(l.id) ? { ...l, needsReply: false } : l)),
    followups: followups.map((f) => (b.taskIds.includes(f.id) ? { ...f, status: "cancelled" } : f)),
    chats, rules: { newLeadsSince: new Date(b.newLeadsSince).toISOString() },
  });
  assert.deepEqual(open(after).map((x) => x.leadId).sort(), ["new", "owes", "soon"]);
});

test("a task due later today is under Today, a past one under Overdue, never both", () => {
  const leads = [lead("a"), lead("b")];
  const d = day({ leads, followups: [task("t1", "a", ist("2026-11-17T17:00:00")), task("t2", "b", ist("2026-11-17T10:00:00"))] });
  assert.deepEqual(ids(d.queue.today), ["task:t1"]);
  assert.deepEqual(ids(d.queue.overdue), ["task:t2"]);
  assert.equal(d.unscheduled.length, 0);
});

test("Lost and Won leads are never unscheduled; Won keeps its tasks", () => {
  const leads = [lead("l", { stage: "Lost" }), lead("w", { stage: "Won" })];
  const d = day({ leads, followups: [task("p", "w", ist("2026-11-17T09:00:00"), { type: "Payment" }), task("x", "l", ist("2026-11-17T09:00:00"))] });
  assert.deepEqual(ids(d.queue.overdue), ["task:p"]);
  assert.equal(d.unscheduled.length, 0);
});

test("a waiting lead is quiet until its review time", () => {
  const waiting = { reason: "Discussing with family", reviewAt: ist("2026-11-19T10:00:00") };
  const before = day({ leads: [lead("a", { waiting })] });
  assert.equal(open(before).length + before.unscheduled.length, 0);
  assert.deepEqual(ids(buildMyDay({ leads: [lead("a", { waiting })], now: ist("2026-11-19T11:00:00") }).queue.overdue), ["review:a"]);
});

test("a deferred lead is quiet until its return time, then needs a step", () => {
  const deferred = lead("d", { stage: "Deferred", deferredUntil: ist("2026-11-20T10:00:00") });
  assert.equal(day({ leads: [deferred] }).unscheduled.length, 0);
  assert.equal(buildMyDay({ leads: [deferred], now: ist("2026-11-20T12:00:00") }).unscheduled[0].leadId, "d");
  const withTask = buildMyDay({ leads: [deferred], followups: [task("r", "d", ist("2026-11-20T10:00:00"), { auto: "Deferred" })], now: ist("2026-11-20T09:00:00") });
  assert.equal(withTask.queue.today[0].level, 4);
});

/* ---------- Replies ---------- */

test("a reply needs a person only while the customer spoke last and said something", () => {
  const l = lead("a", { needsReply: true });
  const at = "2026-11-17T13:00:00";
  const waiting = replyOf(l, chat("a", [["agent", "Hello", "2026-11-17T12:00:00"], ["lead", "Can you share the price?", at]]), NOW);
  assert.equal(waiting.since.getTime(), ist(at).getTime());
  assert.equal(waiting.highIntent, true);
  const no = (said, extra) => assert.equal(replyOf(l, chat("a", said, extra), NOW), null);
  no([["lead", "Price?", at], ["agent", "It is 30,000", "2026-11-17T13:05:00"]]); // answered
  no([["agent", "Booked for 5 PM", "2026-11-17T12:00:00"], ["lead", "Ok thank you", at], ["lead", "👍🏽", at]]); // only an acknowledgement
  no([["lead", "Price?", at]], { status: "resolved" });
  no([["lead", "STOP", at]], { optedOut: true });
  no([["lead", "Price?", "2026-09-01T13:00:00"]]); // history, not work
  assert.equal(replyOf(lead("a"), chat("a", [["lead", "Price?", at]]), NOW), null);
  // a thank-you after a real question doesn't hide the question
  assert.equal(replyOf(l, chat("a", [["lead", "Is a night nurse free?", at], ["lead", "Thanks", at]]), NOW).text, "Is a night nurse free?");
  // "ok" inside a sentence isn't an acknowledgement, and words only match whole
  assert.equal(replyOf(l, chat("a", [["lead", "ok when can she visit", at]]), NOW).highIntent, false);
  assert.equal(replyOf(l, chat("a", [["lead", "we are separated", at]]), NOW).highIntent, false);
});

test("a new lead who wrote in is one row, and that row closes the first-contact task", () => {
  const l = lead("n", { ...fresh, needsReply: true });
  const d = day({ leads: [l], followups: [task("f", "n", ist("2026-11-17T16:00:00"))], chats: [chat("n", [["lead", "Hi, I need a nurse", "2026-11-17T13:50:00"]])] });
  assert.deepEqual(ids(open(d)), ["reply:n"]);
  assert.equal(open(d)[0].taskId, "f");
  assert.equal(d.cards.newLeads.needContact, 1);
  assert.deepEqual(d.cards.replies, { awaiting: 1, late: 0 });
  assert.equal(day({ leads: [l], chats: [chat("n", [["lead", "Hi", "2026-11-17T13:00:00"]])] }).cards.replies.late, 1);
  assert.equal(day({ leads: [l], chats: [chat("n", [["lead", "Hi", "2026-11-17T13:00:00"]])], rules: { replyLimitMins: 90 } }).cards.replies.late, 0);
});

/* ---------- New leads, counts, order ---------- */

test("New leads today is one row for each lead that arrived today, contacted or not, and nobody older", () => {
  const today = { createdAt: ist("2026-11-17T09:00:00") };
  const d = day({
    leads: [lead("n", fresh), lead("old", { ...fresh, createdAt: ist("2026-11-16T09:00:00") }), lead("done", today), lead("two", today), lead("later", today)],
    followups: [task("1", "two", ist("2026-11-17T10:00:00")), task("2", "two", ist("2026-11-17T18:00:00")), task("3", "later", ist("2026-11-19T10:00:00"))],
  });
  assert.deepEqual(ids(d.newToday), ["new:n", "lead:done", "task:1", "task:3"]);
  assert.equal(d.cards.newLeads.received, d.newToday.length);
  assert.equal(d.cards.newLeads.needContact, 2); // the older one is still under "Needs first contact"
});

test("new leads needing first contact: once each, and an old one is backlog", () => {
  const d = day({ leads: [lead("n", fresh), lead("m", fresh), lead("o", { ...fresh, createdAt: ist("2026-09-01T09:00:00"), stageSince: ist("2026-09-01T09:00:00") })], followups: [task("f", "m", ist("2026-11-17T16:00:00"))] });
  assert.deepEqual(ids(d.queue.today).sort(), ["new:n", "task:f"]);
  assert.deepEqual(d.cards.newLeads, { received: 2, needContact: 2 });
  assert.deepEqual(d.unscheduled, [{ leadId: "o", recent: false }]);
});

test("every card is the count of the rows its filter shows", () => {
  const leads = [lead("a"), lead("b"), lead("c", { needsReply: true }), lead("n", fresh), lead("w", { stage: "Won" })];
  const d = day({
    leads, chats: [chat("c", [["lead", "Is anyone there?", "2026-11-17T13:00:00"]])],
    followups: [task("1", "a", ist("2026-11-17T18:00:00")), task("2", "b", ist("2026-11-16T10:00:00")), task("3", "w", ist("2026-11-17T18:00:00"), { trigger: "sessions" }), task("4", "w", ist("2026-11-17T18:00:00"))],
  });
  const shown = (f, rows = open(d)) => rows.filter((r) => inFilter(r, f)).length;
  assert.equal(d.cards.newLeads.needContact, shown("newLeads"));
  assert.equal(d.cards.replies.awaiting, shown("replies"));
  assert.deepEqual(d.cards.followups, { today: shown("followups", d.queue.today), overdue: shown("followups", d.queue.overdue) });
  assert.deepEqual(d.cards.paid, { customers: 1, renewals: 1, other: 1 });
  // no row is outside the filters, and no row is listed twice
  assert.ok(open(d).every((r) => FILTERS.slice(1).some(([id]) => inFilter(r, id))));
  assert.equal(new Set(ids(open(d))).size, open(d).length);
});

test("distinct tasks for one customer are separate rows", () => {
  const fus = [task("1", "a", ist("2026-11-17T18:00:00")), task("2", "a", ist("2026-11-17T19:00:00"), { type: "Payment" })];
  assert.equal(day({ leads: [lead("a")], followups: fus }).queue.today.length, 2);
});

test("priority order: level, then the oldest; levels can be changed", () => {
  const past = ist("2026-11-17T10:00:00");
  const leads = ["a", "b", "c"].map((id) => lead(id));
  const followups = [task("late", "a", ist("2026-11-15T10:00:00")), task("cb", "b", past, { callback: true }), task("book", "c", ist("2026-11-14T10:00:00"), { action: "Rebook consult" })];
  assert.deepEqual(ids(sortRows(day({ leads, followups }).queue.overdue)), ["task:cb", "task:late", "task:book"]);
  assert.deepEqual(ids(sortRows(day({ leads, followups, rules: { levels: { booking: 1, callback: 3 } } }).queue.overdue)), ["task:book", "task:late", "task:cb"]);
  // a callback that isn't late yet isn't at the top
  assert.equal(day({ leads, followups: [task("cb", "b", ist("2026-11-17T18:00:00"), { callback: true })] }).queue.today[0].level, 2);
});

test("midnight IST is the day boundary, whatever the device time zone", () => {
  const justBefore = ist("2026-11-17T23:59:00");
  assert.equal(istDayDiff(ist("2026-11-18T00:01:00"), justBefore), 1);
  assert.equal(istDayStart(justBefore).toISOString(), "2026-11-16T18:30:00.000Z");
  const late = buildMyDay({ leads: [lead("a")], followups: [task("t", "a", ist("2026-11-18T00:30:00"))], now: ist("2026-11-17T23:50:00") });
  assert.equal(open(late).length, 0);
  assert.equal(fromIstInput("2026-11-18T10:00").toISOString(), "2026-11-18T04:30:00.000Z");
  assert.equal(istDayDiff(tomorrowAt(NOW), NOW), 1);
  assert.ok(laterToday(NOW) > NOW);
});

/* ---------- Unscheduled ---------- */

test("unscheduled leaves out closed, invalid, duplicate, opted-out and planned leads", () => {
  const old = { createdAt: ist("2026-05-01T10:00:00"), stageSince: ist("2026-05-01T10:00:00"), lastActivity: { at: ist("2026-06-01T10:00:00"), none: false } };
  const leads = [
    lead("recent"), lead("old", old), lead("won", { stage: "Won" }), lead("lost", { stage: "Lost" }), lead("bad", { phone: "12345" }), lead("dup", { legacy: { stage: "Duplicate" } }),
    lead("closed", { lostReason: "Price" }), lead("stop"), lead("task"), lead("consult"), lead("user", { phone: "", waUserId: "wa-1" }),
  ];
  const d = day({
    leads, followups: [task("t", "task", ist("2026-12-01T10:00:00"))], consults: [{ id: "c", leadId: "consult", status: "scheduled", start: ist("2026-12-01T10:00:00") }],
    chats: [chat("stop", [["lead", "STOP", "2026-11-16T10:00:00"]], { optedOut: true })],
  });
  assert.deepEqual(d.unscheduled, [{ leadId: "recent", recent: true }, { leadId: "old", recent: false }, { leadId: "user", recent: true }]);
});

/* ---------- Outcomes ---------- */

const rowOf = (d, id) => open(d).find((r) => r.id === id);

test("recording an outcome closes the task, moves the stage and plans one next step", () => {
  const fus = [task("t", "a", ist("2026-11-17T10:00:00"))];
  const l = lead("a", { stage: "New" });
  const row = rowOf(day({ leads: [l], followups: fus }), "task:t");
  const next = { kind: "task", action: "Share the package", due: ist("2026-11-18T11:00:00") };
  const input = { lead: l, row, outcome: "Interested", next, now: NOW, nextId: "n1", eventIds: { done: "e1", stage: "e2", next: "e3" } };
  assert.equal(outcomeProblem({ outcome: "Interested", next, now: NOW }), null);
  const res = applyOutcome({ ...input, followups: fus });
  assert.equal(res.followups.find((f) => f.id === "t").status, "done");
  assert.equal(res.followups.find((f) => f.id === "t").nextTaskId, "n1");
  assert.equal(res.leadPatch.stage, "Qualified");
  assert.deepEqual(res.events.map((e) => e.type), ["stage", "followup", "followup"]);
  // submitting twice does not duplicate the next task
  assert.equal(applyOutcome({ ...input, followups: res.followups }).followups.length, 2);
  // it leaves the open lists and is under Completed, and the numbers follow
  const after = day({ leads: [{ ...l, ...res.leadPatch }], followups: res.followups, timelines: { a: res.events } });
  assert.equal(open(after).length + after.unscheduled.length, 0);
  assert.deepEqual(ids(after.queue.completed), ["done:t"]);
  assert.equal(after.metrics.tasks, 1);
});

test("an existing open follow-up of the same type moves instead of getting a twin", () => {
  const fus = [task("t", "a", ist("2026-11-17T10:00:00")), task("later", "a", ist("2026-11-25T10:00:00")), task("renew", "a", ist("2026-11-25T10:00:00"), { trigger: "expiry" })];
  const l = lead("a");
  const row = rowOf(day({ leads: [l], followups: fus }), "task:t");
  const due = ist("2026-11-18T11:00:00");
  const res = applyOutcome({ followups: fus, lead: l, row, outcome: "Requested callback", next: { kind: "task", action: "Call after 6", due }, now: NOW, nextId: "n1" });
  assert.equal(res.followups.length, 3);
  assert.equal(res.nextTaskId, "later");
  const moved = res.followups.find((f) => f.id === "later");
  assert.deepEqual([moved.due.getTime(), moved.callback, moved.snoozes.length], [due.getTime(), true, 1]);
});

test("no answer is an attempt, not contact; outcomes ask for what they need", () => {
  const l = lead("a", { needsReply: true });
  const problem = (x) => outcomeProblem({ now: NOW, ...x });
  const soon = { kind: "task", action: "Try again", due: ist("2026-11-18T09:00:00") };
  assert.equal(problem({ outcome: null }), "Choose what happened.");
  assert.equal(problem({ outcome: "No answer" }), "Choose the next step.");
  assert.equal(problem({ outcome: "No answer", next: { ...soon, due: ist("2026-11-17T09:00:00") } }), "Pick a time in the future.");
  assert.equal(problem({ outcome: "Not interested" }), "Choose a reason.");
  assert.equal(problem({ outcome: "Not renewing", reason: "Price" }), null);
  assert.equal(problem({ outcome: "Service concern", next: soon }), "Say what the concern is.");
  assert.equal(problem({ outcome: "Customer satisfied" }), null);
  const res = applyOutcome({ followups: [task("t", "a", NOW)], lead: l, row: { id: "task:t", taskId: "t", kind: "contact", lead: l }, outcome: "No answer", next: soon, now: NOW, nextId: "n" });
  assert.equal(res.leadPatch.lastContact, undefined);
  assert.equal(res.leadPatch.needsReply, true);
  const wait = applyOutcome({ followups: [], lead: l, row: { id: "reply:a", kind: "reply", lead: l }, outcome: "Not now", next: { kind: "wait", reason: "After delivery", reviewAt: ist("2026-11-25T10:00:00") }, now: NOW });
  assert.equal(wait.leadPatch.waiting.reason, "After delivery");
  assert.equal(wait.leadPatch.needsReply, false);
});

test("money, purchases and bookings are never recorded by the outcome alone", () => {
  const all = new Set([...outcomesFor({ lead: { stage: "New" } }), ...outcomesFor({ lead: { stage: "Won" } }), ...outcomesFor({ kind: "payment", lead: { stage: "Won" } })]);
  for (const o of ["Payment received", "Service purchased", "Renewal confirmed", "Consultation booked"]) assert.ok(OUTCOMES[o].handoff, o);
  for (const o of all) {
    assert.ok(OUTCOMES[o], o);
    const l = lead("a", { stage: "Qualified", amountPaid: 0 });
    const { leadPatch } = applyOutcome({ followups: [], lead: l, row: { id: "r", kind: "contact", lead: l }, outcome: o, now: NOW });
    for (const k of ["amountPaid", "paymentStatus", "dealValue"]) assert.equal(k in leadPatch, false, `${o} ${k}`);
    assert.notEqual(leadPatch.stage, "Won");
  }
});

test("rescheduling moves the same task, keeps history and updates the counts", () => {
  const fus = [task("t", "a", ist("2026-11-17T10:00:00"))];
  const until = ist("2026-11-18T10:00:00");
  const moved = snoozeTask(fus, "t", until, NOW);
  assert.equal(moved.length, 1);
  assert.equal(moved[0].due.getTime(), until.getTime());
  assert.equal(moved[0].snoozes.length, 1);
  assert.throws(() => snoozeTask(fus, "t", ist("2026-11-17T09:00:00"), NOW));
  assert.equal(day({ leads: [lead("a")], followups: moved }).cards.followups.overdue, 0);
});

/* ---------- Today's numbers ---------- */

test("performance counts recorded activity from today only, each thing once", () => {
  const yesterday = "2026-11-16T12:00:00";
  const leads = [lead("a"), lead("b"), lead("w", { stage: "Won", stageSince: ist("2026-11-17T09:00:00") })];
  const d = day({
    leads,
    followups: [task("d", "a", NOW, { status: "done", completedAt: ist("2026-11-17T11:00:00"), outcome: "Interested" }), task("y", "a", NOW, { status: "done", completedAt: ist(yesterday) }), task("x", "b", NOW, { status: "cancelled", completedAt: NOW })],
    chats: [chat("a", [["lead", "Price?", "2026-11-17T10:00:00"], ["agent", "30,000", "2026-11-17T10:05:00"], ["agent", "a day", "2026-11-17T10:06:00"]]), chat("b", [["lead", "Hi", yesterday], ["agent", "Hello", yesterday]])],
    timelines: {
      a: [{ id: "1", type: "call", label: "Consult", at: ist("2026-11-17T12:00:00") }, { id: "2", type: "followup", done: true, kind: "reply", outcome: "Interested", at: ist("2026-11-17T10:07:00") }, { id: "3", type: "followup", done: true, kind: "contact", taskId: "d", channel: "Call", at: ist("2026-11-17T11:00:00") }],
      b: [{ id: "4", type: "call", at: ist(yesterday) }],
    },
    consults: [{ id: "c", leadId: "b", status: "scheduled", start: ist("2026-11-19T10:00:00"), bookedAt: ist("2026-11-17T10:00:00") }],
  });
  assert.deepEqual(d.metrics, { calls: 2, replies: 1, tasks: 1, booked: 1, converted: 1, revenue: null });
  assert.deepEqual(ids(d.queue.completed), ["done:d", "done-reply:a"]);
});

test("consultations: time order, one next, past ones are never completed by themselves", () => {
  const leads = [lead("a"), lead("b")];
  assert.equal(day({ leads }).consultations.length, 0);
  const at = (id, time, extra) => ({ id, leadId: "a", status: "scheduled", start: ist(time), duration: 30, ...extra });
  const consults = [
    at("later", "2026-11-17T17:00:00", { rescheduledFrom: ist("2026-11-16T17:00:00") }), at("soon", "2026-11-17T14:20:00"), at("done", "2026-11-17T10:00:00", { status: "done", outcome: "Interested" }),
    at("missing", "2026-11-17T12:00:00"), at("off", "2026-11-17T16:00:00", { status: "cancelled" }), at("old", "2026-11-15T12:00:00", { leadId: "b" }),
  ];
  const d = day({ leads, consults });
  assert.deepEqual(d.consultations.map((c) => [c.id, c.status, c.next, c.soon]), [
    ["done", "completed", false, false], ["missing", "needsOutcome", false, false], ["soon", "upcoming", true, true], ["off", "cancelled", false, false], ["later", "rescheduled", false, false],
  ]);
  assert.deepEqual([d.cards.consultations.total, d.cards.consultations.completed, d.cards.consultations.toRecord], [4, 1, 1]);
  assert.deepEqual(ids(d.queue.overdue), ["consult:old"]);
});

/* ---------- Paid customers ---------- */

const closure = (id, leadId, extra = {}) => ({ id, lead_id: leadId, order_no: 1, final_package: "Care", final_amount: 50000, advance_received: 50000, balance: 0, closure_date: "2026-11-01T06:00:00Z", ...extra });
const nursing = (id, leadId, closureId, end) => ({ id, closure_id: closureId, lead_id: leadId, catalog_id: "nursing", name: "Night Nursing", kind: "nursing", quantity: 15, missed: 0, done_before: 0, price: 50000, discount: 0, start_date: "2026-11-05", end_date: end, state: "open", created_at: "2026-11-01T06:00:00Z" });
const sessions = (id, leadId, closureId, done) => ({ id, closure_id: closureId, lead_id: leadId, catalog_id: "yoga", name: "Prenatal Yoga", kind: "expert", quantity: 4, missed: 0, done_before: done, price: 8000, discount: 0, start_date: "2026-11-02", end_date: null, valid_until: null, state: "open", created_at: "2026-11-01T06:00:00Z" });

test("a customer with several purchases gets one row per reason, in the right box", () => {
  const leads = [
    lead("post", { stage: "Won", babyDob: ist("2026-11-05T10:00:00") }), // nursing ending and a part payment
    lead("preg", { stage: "Won", careKind: "P", dueDate: ist("2027-02-15T10:00:00") }), // two services, one session left
  ];
  const data = {
    closures: [closure("c1", "post", { advance_received: 20000, balance: 30000 }), closure("c2", "preg")],
    services: [nursing("s1", "post", "c1", "2026-11-19"), sessions("s2", "preg", "c2", 3), nursing("s3", "preg", "c2", "2026-12-30")],
    bookings: [],
    payments: [{ id: "p1", closure_id: "c1", lead_id: "post", amount: 5000, paid_at: "2026-11-17" }, { id: "p2", closure_id: "c1", lead_id: "post", amount: 15000, paid_at: "2026-11-02" }],
  };
  const build = (followups) => buildCustomers({ leads, data, followups, now: NOW });
  const followups = syncCustomerTasks([], build([]), DEFAULT_RULES, NOW);
  const d = day({ leads, followups, customers: build(followups) });
  assert.deepEqual(d.paid.nursing.map((r) => [r.leadId, r.reason]), [["post", "Night Nursing ends in 2 days"]]);
  assert.deepEqual(d.paid.sessions.map((r) => [r.leadId, r.reason]), [["preg", "Prenatal Yoga · 1 session left"]]);
  assert.deepEqual(d.paid.payments.map((r) => [r.leadId, r.reason]), [["post", "Payment due · ₹30,000"]]);
  assert.equal(d.paidDue, 30000);
  assert.deepEqual(d.cards.paid, { customers: 2, renewals: 2, other: 1 });
  // the boxes show the same tasks as the list, not copies
  assert.deepEqual(new Set(Object.values(d.paid).flat().map((r) => r.id)), new Set(ids(open(d))));
  assert.equal(d.metrics.revenue, 5000);
  // a second pass adds nothing; money owed with no task still shows
  assert.equal(syncCustomerTasks(followups, build(followups), DEFAULT_RULES, NOW), followups);
  assert.deepEqual(ids(day({ leads, followups: [], customers: build([]) }).paid.payments), ["due:post"]);
});

test("care stage leaves out what isn't known", () => {
  assert.equal(careText(lead("a", { babyDob: ist("2026-11-05T10:00:00") }), NOW), "Postpartum · Baby 12 days");
  assert.equal(careText(lead("a"), NOW), "Postpartum");
  assert.match(careText(lead("a", { careKind: "P", dueDate: ist("2027-02-15T10:00:00") }), NOW), /^Pregnancy · Month \d$/);
  assert.equal(careText(lead("a", { careKind: "P" }), NOW), "Pregnancy");
  assert.equal(careText(lead("a", { careUnknown: true }), NOW), "");
});

test("every kind of task has a name and a level", () => {
  for (const [k, v] of Object.entries(TASK_KINDS)) assert.ok(v.label && v.level >= 1 && v.level <= 4, k);
});

/* ---------- Keeping tasks true to what happened ---------- */

test("a booking resolves the obsolete booking task, once", () => {
  const l = lead("a", { stage: "Qualified" });
  const fus = [task("rb", "a", ist("2026-11-17T12:00:00"), { auto: "Consult no-show", action: "Call to rebook consult" })];
  const consults = [{ id: "c1", leadId: "a", status: "scheduled", start: ist("2026-11-19T11:00:00"), duration: 30, bookedAt: NOW }];
  const once = reconcileTasks(fus, [l], consults, NOW);
  assert.equal(once.find((f) => f.id === "rb").status, "done");
  assert.equal(reconcileTasks(once, [l], consults, NOW), once); // nothing more to do
  // a consultation booked before the task was created doesn't count
  const old = [{ ...consults[0], start: ist("2026-11-15T11:00:00"), bookedAt: ist("2026-11-14T10:00:00") }];
  assert.equal(reconcileTasks(fus, [l], old, NOW), fus);
});

test("a part payment keeps one payment follow-up for the balance; full payment closes it", () => {
  const won = lead("w", { stage: "Won", dealValue: 50000, amountPaid: 20000, lastWin: { at: NOW, paid: 20000 } });
  assert.deepEqual(balanceOf(won), { known: true, total: 50000, paid: 20000, due: 30000 });
  const once = reconcileTasks([], [won], [], NOW);
  assert.equal(once.length, 1);
  assert.equal(once[0].type, "Payment");
  assert.match(once[0].action, /30,000/);
  // running again (or a duplicate event) does not add a second task
  assert.equal(reconcileTasks(once, [won], [], NOW), once);
  const closed = once.map((f) => ({ ...f, status: "done" }));
  assert.equal(reconcileTasks(closed, [won], [], NOW), closed);
  // paying the rest closes the open payment task
  const paid = { ...won, amountPaid: 50000, paymentStatus: "Paid" };
  assert.equal(reconcileTasks(once, [paid], [], NOW)[0].status, "done");
});

test("a follow-up date set on the lead becomes a real task (moved or created, never doubled)", () => {
  const when = ist("2026-11-19T10:00:00");
  const l = lead("a", { nextFollowUp: when });
  const created = followUpDatesToTasks([], [l], [], NOW);
  assert.equal(created.length, 1);
  assert.equal(created[0].due.getTime(), when.getTime());
  assert.equal(followUpDatesToTasks(created, [l], [], NOW), created);
  const moved = followUpDatesToTasks([task("t", "a", ist("2026-11-17T10:00:00"))], [l], [], NOW);
  assert.equal(moved.length, 1);
  assert.equal(moved[0].due.getTime(), when.getTime());
  // a consultation booked at that time is the next action already
  const consult = [{ id: "c", leadId: "a", status: "scheduled", start: when }];
  assert.deepEqual(followUpDatesToTasks([], [l], consult, NOW), []);
});
