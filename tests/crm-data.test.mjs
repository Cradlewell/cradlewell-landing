// CRM data-layer tests. Run with: npm test
// Uses Node's built-in runner, so there is nothing extra to install.
import { test } from "node:test";
import assert from "node:assert/strict";
import { settleTasks, stageKey, phoneDigits, uiLeadToDb, dbLeadToUi, dbFollowupToUi, STAGE_IDS, setStageNames, orderStages, newStageName, moveOutOfStage, normStage } from "../src/components/crm-v2/data.js";

const NOW = new Date("2026-11-16T10:00:00Z");
const task = (id, extra = {}) => ({ id, leadId: "L1", type: "Call", action: "Call", due: NOW, status: "open", ...extra });
const lead = (stage, extra = {}) => ({ id: "L1", stage, owner: "Asha", ...extra });
const before = (stage) => new Map([["L1", stage]]);

test("Lost cancels the lead's open tasks and leaves other leads alone", () => {
  const fs = [task("a"), task("b", { leadId: "L2" }), task("c", { status: "done" })];
  const out = settleTasks(fs, [lead("Lost")], before("Qualified"), NOW);
  assert.equal(out.find((f) => f.id === "a").status, "cancelled");
  assert.equal(out.find((f) => f.id === "b").status, "open");
  assert.equal(out.find((f) => f.id === "c").status, "done");
});

test("Won keeps payment tasks open", () => {
  const fs = [task("a"), task("p", { type: "Payment" })];
  const out = settleTasks(fs, [lead("Won")], before("Payment pending"), NOW);
  assert.equal(out.find((f) => f.id === "a").status, "cancelled");
  assert.equal(out.find((f) => f.id === "p").status, "open");
});

test("Deferred replaces open tasks with one reconnect call on the date", () => {
  const until = new Date("2026-12-01T10:00:00");
  const out = settleTasks([task("a")], [lead("Deferred", { deferredUntil: until, deferNote: "In-laws visiting" })], before("Qualified"), NOW);
  const open = out.filter((f) => f.status === "open");
  assert.equal(open.length, 1);
  assert.equal(open[0].auto, "Deferred");
  assert.equal(open[0].due.getTime(), until.getTime());
  assert.equal(open[0].owner, "Asha");
  assert.match(open[0].action, /In-laws visiting/);
});

test("Undoing a Lost soon after reopens the tasks it cancelled", () => {
  const lost = settleTasks([task("a")], [lead("Lost")], before("Qualified"), NOW);
  const back = settleTasks(lost, [lead("Qualified")], before("Lost"), new Date(NOW.getTime() + 60000));
  assert.equal(back.find((f) => f.id === "a").status, "open");
});

test("Reviving a long-lost lead does not bring back its old tasks", () => {
  const lost = settleTasks([task("a")], [lead("Lost")], before("Qualified"), NOW);
  const later = settleTasks(lost, [lead("Qualified")], before("Lost"), new Date(NOW.getTime() + 30 * 86400000));
  assert.equal(later.find((f) => f.id === "a").status, "cancelled");
});

test("Leaving Deferred drops the pending reconnect call", () => {
  const until = new Date("2026-12-01T10:00:00");
  const deferred = settleTasks([], [lead("Deferred", { deferredUntil: until })], before("Qualified"), NOW);
  const back = settleTasks(deferred, [lead("Qualified")], before("Deferred"), NOW);
  assert.equal(back.filter((f) => f.status === "open").length, 0);
});

test("stageKey changes when a deferred lead gets a new date", () => {
  const a = stageKey(lead("Deferred", { deferredUntil: new Date("2026-12-01") }));
  const b = stageKey(lead("Deferred", { deferredUntil: new Date("2026-12-05") }));
  assert.notEqual(a, b);
  assert.equal(stageKey(lead("Qualified", { deferredUntil: new Date("2026-12-01") })), stageKey(lead("Qualified")));
});

test("phones are stored as the bare 10-digit mobile", () => {
  for (const raw of ["+91 98450 12345", "919845012345", "09845012345", "98450-12345", "9845012345"]) assert.equal(phoneDigits(raw), "9845012345");
  assert.equal(phoneDigits("12345"), "12345");
  assert.equal(phoneDigits(""), "");
});

test("a lead saved from the CRM matches the website form's phone format", () => {
  const row = uiLeadToDb({ id: "L1", name: "Asha", phone: "+91 98450 12345", stage: "New", createdAt: NOW, lastActivity: { none: true } }, { packageValue: () => 0, serviceDays: () => 0 });
  assert.equal(row.phone, "9845012345");
  assert.equal(row.whatsapp, "9845012345");
});

/* ---------- Partial updates and refresh merging (H5) ---------- */
import { leadPatch, mergeOp, applyMetaPatch, mergeRemote, mergeRemoteMap, isRemote, diffById } from "../src/components/crm-v2/data.js";

test("a lead edit sends only the changed columns and meta keys", () => {
  const a = { id: "L1", name: "Asha", stage: "New", meta: { tag: "Hot", keyNotes: ["x"], careKind: "B" } };
  const b = { id: "L1", name: "Asha", stage: "Qualified", meta: { tag: "Hot", keyNotes: ["x", "y"] } };
  assert.deepEqual(leadPatch(a, b), { row: { stage: "Qualified" }, meta: { set: { keyNotes: ["x", "y"] }, unset: ["careKind"] } });
  assert.equal(leadPatch(a, { ...a, meta: { ...a.meta } }), null);
});

test("two queued patches for one lead keep both changes", () => {
  const p1 = { coll: "leads", op: "patch", id: "L1", row: { stage: "Qualified" }, meta: { set: { tag: "Hot" }, unset: ["a"] } };
  const p2 = { coll: "leads", op: "patch", id: "L1", row: { owner: "Ravi" }, meta: { set: { a: 1 }, unset: ["tag"] } };
  const m = mergeOp(p1, p2);
  assert.deepEqual(m.row, { stage: "Qualified", owner: "Ravi" });
  assert.deepEqual(m.meta, { set: { a: 1 }, unset: ["tag"] });
});

test("a patch on a new lead not yet sent is folded into its full row", () => {
  const up = { coll: "leads", op: "upsert", id: "L1", row: { name: "Asha", stage: "New", meta: { tag: "Hot" } } };
  const m = mergeOp(up, { coll: "leads", op: "patch", id: "L1", row: { stage: "Qualified" }, meta: { set: { x: 1 }, unset: ["tag"] } });
  assert.equal(m.op, "upsert");
  assert.deepEqual(m.row, { name: "Asha", stage: "Qualified", meta: { x: 1 } });
  assert.deepEqual(applyMetaPatch({ a: 1, b: 2 }, { set: { c: 3 }, unset: ["a"] }), { b: 2, c: 3 });
});

test("diffById emits patches for edits and full rows for new records", () => {
  const toRow = (l) => ({ id: l.id, name: l.name, meta: { note: l.note } });
  const a = { id: "1", name: "A", note: "x" };
  const ops = diffById([a], [{ ...a, note: "y" }, { id: "2", name: "B", note: "" }], "leads", toRow, { patch: leadPatch });
  assert.deepEqual(ops.map((o) => o.op), ["patch", "upsert"]);
  assert.deepEqual(ops[0].meta.set, { note: "y" });
});

test("a refresh takes the server's version except for records still being saved", () => {
  const local = [{ id: "1", v: "mine" }, { id: "2", v: "old" }, { id: "3", v: "new here" }, { id: "4", v: "gone" }];
  const remote = [{ id: "1", v: "theirs" }, { id: "2", v: "updated" }, { id: "5", v: "website lead" }];
  const busy = new Set(["1", "3"]);
  const gone = [];
  const out = mergeRemote(local, remote, (id) => !busy.has(id), (id) => gone.push(id));
  assert.deepEqual(out.map((x) => `${x.id}:${x.v}`).sort(), ["1:mine", "2:updated", "3:new here", "5:website lead"]);
  assert.deepEqual(gone, ["4"]);
  assert.ok(isRemote(out.find((x) => x.id === "2")));
  assert.ok(!isRemote(out.find((x) => x.id === "1")));
});

test("a refresh with nothing new returns the same array, and a pending delete stays deleted", () => {
  const local = [{ id: "1", v: 1 }];
  assert.equal(mergeRemote(local, [{ id: "1", v: 1 }], () => true), local);
  const afterDelete = mergeRemote([], [{ id: "9", v: 1 }], (id) => id !== "9");
  assert.deepEqual(afterDelete, []);
  const tl = { a: [{ id: "e1" }] };
  assert.equal(mergeRemoteMap(tl, { a: [{ id: "e1" }] }, () => true), tl);
});

test("A repeat website enquiry's date comes from lead_date, not the saved copy", () => {
  const ctx = { wonClosure: new Map(), lostClosure: new Map(), nextFollowUp: new Map(), stageSince: new Map(), customerNo: new Map() };
  const row = {
    id: "L9",
    name: "Asha",
    stage: "New",
    created_at: "2026-06-01T10:00:00Z",
    lead_date: "2026-11-16T09:00:00Z",
    // saved by the CRM earlier, before the person enquired again
    meta: { stageSince: "2026-07-01T10:00:00Z", enquiredAt: "2026-07-01T10:00:00Z" },
  };
  const ui = dbLeadToUi(row, ctx);
  assert.equal(new Date(ui.enquiredAt).toISOString(), "2026-11-16T09:00:00.000Z");
  // and it is never written back into the saved copy
  const db = uiLeadToDb(ui, { packageValue: () => 0, serviceDays: () => null });
  assert.equal(JSON.stringify(db.meta).includes("enquiredAt"), false);
});

test("a lead without a phone number keeps its WhatsApp user ID until a number is added", () => {
  const ctx = { customerNo: new Map(), wonClosure: new Map(), lostClosure: new Map(), nextFollowUp: new Map(), stageSince: new Map() };
  const fns = { packageValue: () => 0, serviceDays: () => null };
  const id = "IN.13491208655302741918";
  const l = dbLeadToUi({ id: "L1", phone: id, whatsapp: id, name: "Asha", stage: "New", created_at: "2026-12-10T00:00:00Z", meta: {} }, ctx);
  assert.deepEqual([l.phone, l.waUserId], ["", id]);
  assert.equal(uiLeadToDb(l, fns).phone, id); // saving another detail must not lose it
  assert.equal(uiLeadToDb({ ...l, phone: "9800000001" }, fns).phone, "9800000001");
});

test("an open call follow-up becomes a WhatsApp one; finished calls keep their history", () => {
  const row = { id: "f1", lead_id: "L1", type: "Call back", due_at: NOW.toISOString(), note: "Check in", completed: false, meta: {} };
  assert.equal(dbFollowupToUi(row).type, "WhatsApp");
  assert.equal(dbFollowupToUi({ ...row, meta: { type: "Call" } }).type, "WhatsApp");
  assert.equal(dbFollowupToUi({ ...row, completed: true }).type, "Call");
  assert.equal(dbFollowupToUi({ ...row, type: "Payment reminder" }).type, "Payment");
});

test("pipeline columns: own ones are added, ordered and removed; the fixed four always stay", (t) => {
  const usual = [...STAGE_IDS];
  t.after(() => setStageNames(usual));
  assert.deepEqual(orderStages(["Lost", "Trial", "Won", "Qualified", "New", "Deferred"].map((name) => ({ name }))).map((s) => s.name), ["New", "Trial", "Qualified", "Won", "Deferred", "Lost"]);

  setStageNames(["Trial", "Qualified", "Won"]);
  assert.deepEqual(STAGE_IDS, ["New", "Trial", "Qualified", "Won", "Deferred", "Lost"]);
  assert.equal(normStage("Trial"), "Trial");
  assert.equal(normStage("Payment pending"), "New"); // removed: still shown somewhere

  assert.deepEqual(newStageName("  Price   sent "), { name: "Price sent" });
  assert.deepEqual(newStageName("consult DONE"), { name: "Consult done" }); // its automatic step works again
  assert.ok(newStageName(" ").error && newStageName("trial").error && newStageName("won").error);
});

test("removing a column moves its leads, and lost leads that came from it", () => {
  const a = { id: "a", stage: "Trial" }, b = { id: "b", stage: "Lost", prevStage: "Trial" }, c = { id: "c", stage: "New" };
  const out = moveOutOfStage([a, b, c], "Trial", "Qualified");
  assert.deepEqual(out.map((l) => [l.stage, l.prevStage]), [["Qualified", undefined], ["Lost", "Qualified"], ["New", undefined]]);
  assert.equal(out[2], c); // untouched leads aren't saved again
});

import { babyAge, bornFromAge, bornOn } from "../src/components/crm-v2/data.js";
test("a baby's age is kept as an estimated birth date and keeps growing", () => {
  const now = new Date(2026, 11, 17, 15, 0);
  const later = (n) => new Date(2026, 11, 17 + n, 15, 0);
  const age = (n, unit, at = now) => babyAge(bornFromAge(n, unit, now), at);
  assert.deepEqual([age("12", "days"), age("3", "weeks"), age("2", "months"), age("1", "weeks"), age("0", "days")], ["12 days", "3 wks", "2 mo", "1 wk", "Today"]);
  assert.equal(age("0", "months", later(3)), "3 days");
  assert.deepEqual([age("3", "weeks", later(7)), age("2", "months", later(30))], ["4 wks", "3 mo"]);
  for (const [n, unit] of [["", "days"], ["-1", "days"], ["1.5", "weeks"], ["13", "months"], ["abc", "days"]]) assert.equal(bornFromAge(n, unit, now), null);
  // Saved and loaded again, it is still marked as an estimate; an exact date is not
  const back = dbLeadToUi(uiLeadToDb({ ...lead("New"), careKind: "B", zone: "Kengeri", ...bornFromAge("3", "weeks", now) }, { packageValue: () => 0, serviceDays: () => null }), { wonClosure: new Map(), lostClosure: new Map(), nextFollowUp: new Map(), stageSince: new Map(), customerNo: new Map() });
  assert.deepEqual([babyAge(back, now), bornOn(back, (d) => d.getDate()), back.zone], ["3 wks", "around 26", "Kengeri"]);
  assert.equal(bornOn({ babyDob: now }, (d) => d.getDate()), "17");
  assert.equal(babyAge({ babyDob: new Date(2026, 10, 26) }, now), "3 wks");
});
