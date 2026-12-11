// Showing teammates' and Claude's saves in open tabs. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isQuiet, lastChange, markChanged } from "../src/lib/crm-changes.ts";

// One crm_settings row, with just the calls crm-changes makes. beforeWrite runs between a save's read and its write.
function fakeDb({ beforeWrite } = {}) {
  const db = { row: null };
  const write = (fn) => { const hook = beforeWrite; beforeWrite = null; hook?.(db); return fn(); };
  db.from = () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.row && { ...db.row }, error: null }) }) }),
    update: (patch) => ({ eq: () => ({ eq: (_col, was) => ({ select: async () => write(() => {
      if (db.row?.updated_at !== was) return { data: [], error: null };
      db.row = { ...patch };
      return { data: [{ id: "last-change" }], error: null };
    }) }) }) }),
    insert: async (row) => write(() => {
      if (db.row) return { error: { code: "23505" } };
      db.row = { updated_at: row.updated_at };
      return { error: null };
    }),
  });
  return db;
}
// Each tab has its own copy of the module's memory
let n = 0;
const openTab = () => import(`../src/components/crm-v2/data.js?tab=${++n}`);

test("a save shows as new in other tabs, not in the tab that made it", async () => {
  const db = fakeDb();
  const [mine, theirs] = [await openTab(), await openTab()];
  for (const t of [mine, theirs]) assert.equal(t.hasNewChange(await lastChange(db)), false); // just opened
  for (let i = 0; i < 2; i++) mine.ownChange(await markChanged(db));
  const at = await lastChange(db);
  assert.equal(mine.hasNewChange(at), false);
  assert.equal(theirs.hasNewChange(at), true);
  assert.equal(theirs.hasNewChange(at), true); // until it's loaded
  theirs.changeLoaded(at);
  assert.equal(theirs.hasNewChange(at), false);
});

test("a teammate's save just before mine is still loaded", async () => {
  const db = fakeDb();
  const mine = await openTab();
  mine.ownChange(await markChanged(db));
  mine.hasNewChange(await lastChange(db));
  await markChanged(db); // theirs
  mine.ownChange(await markChanged(db));
  assert.equal(mine.hasNewChange(await lastChange(db)), true);
});

test("two saves at the same moment: both are announced, one after the other", async () => {
  const late = new Date(Date.now() + 5000).toISOString(); // their server's clock runs ahead
  for (const start of [null, { updated_at: new Date(0).toISOString() }]) {
    const db = fakeDb({ beforeWrite: (d) => { d.row = { updated_at: late }; } });
    db.row = start;
    const c = await markChanged(db);
    assert.equal(c.prev, Date.parse(late));
    assert.ok(c.at > c.prev);
    assert.equal(await lastChange(db), c.at);
  }
});

test("a check answered before my save doesn't count as new", async () => {
  const db = fakeDb();
  const mine = await openTab();
  mine.hasNewChange(await lastChange(db));
  const old = await lastChange(db);
  mine.ownChange(await markChanged(db));
  assert.equal(mine.hasNewChange(old), false);
});

test("reading a chat or saving a Leads view doesn't reload everyone", () => {
  assert.ok(isQuiet({ coll: "leads", op: "patch", id: "L1", row: {}, meta: { set: { inboxReadAt: "x" }, unset: [] } }));
  assert.ok(isQuiet({ coll: "settings", op: "upsert", id: "inbox-reads" }));
  assert.ok(!isQuiet({ coll: "settings", op: "upsert", id: "settings" }));
  assert.ok(!isQuiet({ coll: "leads", op: "patch", id: "L1", row: { stage: "Won" }, meta: { set: { inboxReadAt: "x" }, unset: [] } }));
  assert.ok(!isQuiet({ coll: "leads", op: "delete", id: "L1" }));
});
