import test from "node:test";
import assert from "node:assert/strict";
import { keepFirst, mergedLead, mergePatch } from "../src/components/crm-v2/merge-leads.js";
import { shapeCRM } from "../src/components/crm-v2/data.js";
import { buildChats, leadNumbers, EMPTY_WA } from "../src/components/crm-v2/whatsapp-inbox.js";

const row = (o) => ({ name: "Asha", whatsapp: o.phone, source: "Website", lead_date: o.created_at, service_required: "", baby_status: "", owner: "Unassigned", stage: "New", temperature: "Cold", last_activity_at: null, meta: {}, ...o });
const web = row({ id: "w", phone: "9000000001", created_at: "2026-12-01T05:00:00Z", hospital_name: "Rainbow", baby_status: "Born", customer_no: 1 });
const wa = row({ id: "a", phone: "9000000002", created_at: "2026-12-03T05:00:00Z", name: "WhatsApp User", source: "WhatsApp", stage: "Qualified", meta: { needsReply: true, waUserId: "IN.12" }, customer_no: 2 });
const load = (leads, closures = []) => Object.fromEntries(shapeCRM({ leads, closures }).leads.map((l) => [l.id, l]));
const CHATS = { keepChats: true, goneChats: false };

test("the paid customer is kept, then the one further along, then the older", () => {
  const l = load([web, wa]);
  assert.equal(keepFirst(l.w, l.a)[0].id, "a");
  assert.equal(keepFirst(l.a, l.w)[0].id, "a");
  const won = { ...l.w, stage: "Won" };
  assert.equal(keepFirst(l.a, won)[0].id, "w");
  assert.equal(keepFirst({ ...l.a, stage: "Lost" }, l.w)[0].id, "w");
  assert.equal(keepFirst({ ...l.a, stage: "New" }, l.w)[0].id, "w");
});

test("missing details are filled, the kept lead's own stay, and the first source is credited", () => {
  const l = load([web, { ...wa, hospital_name: null }]);
  const m = mergedLead(l.a, l.w, CHATS);
  assert.equal(m.name, "Asha");
  assert.equal(m.hospital, "Rainbow");
  assert.equal(m.careKind, "B");
  assert.equal(m.careUnknown, false);
  assert.equal(m.source, "Website");
  assert.equal(+m.createdAt, Date.parse(web.created_at));
  assert.equal(m.stage, "Qualified");
  assert.equal(m.phone, "9000000002");
  assert.deepEqual(m.altPhones, ["9000000001"]);
  const own = mergedLead({ ...l.a, hospital: "Motherhood" }, l.w, CHATS);
  assert.equal(own.hospital, "Motherhood");
});

test("the WhatsApp number becomes the main one, and the save carries it", () => {
  const l = load([{ ...web, stage: "Payment pending" }, wa]);
  const { row: cols, meta } = mergePatch(l.w, l.a, { keepChats: false, goneChats: true });
  assert.equal(cols.phone, "9000000002");
  assert.equal(cols.whatsapp, "9000000002");
  assert.deepEqual(meta.set.altPhones, ["9000000001"]);
  assert.equal(meta.set.waUserId, "IN.12");
  assert.equal(meta.set.needsReply, true);
  assert.equal(cols.created_at, undefined);
  assert.equal(cols.lead_date, "2026-12-03T05:00:00.000Z");
  assert.equal("stage" in cols, false);
});

test("a chat is only read as far as both were", () => {
  const l = load([web, wa]);
  const at = new Date("2026-12-05T00:00:00Z"), later = new Date("2026-12-06T00:00:00Z");
  const both = { keepChats: true, goneChats: true };
  assert.equal(+mergedLead({ ...l.a, inboxReadAt: later }, { ...l.w, inboxReadAt: at }, both).inboxReadAt, +at);
  assert.equal(mergedLead({ ...l.a, inboxReadAt: later }, l.w, both).inboxReadAt, null);
  assert.equal(+mergedLead({ ...l.a, inboxReadAt: later }, l.w, CHATS).inboxReadAt, +later);
});

test("two paid customers: the amounts are read from both orders again", () => {
  const closure = (id, lead_id, final_amount) => ({ id, lead_id, type: "Won", final_amount, advance_received: final_amount, closure_date: "2026-12-04T00:00:00Z" });
  const rows = [{ ...web, stage: "Won", meta: { amountPaid: 10000, dealValue: 10000, package: "Trial" } }, { ...wa, stage: "Won" }];
  const l = load(rows, [closure("1", "w", 10000), closure("2", "a", 63000)]);
  const { meta } = mergePatch(l.w, l.a, CHATS);
  const after = { ...rows[0], meta: { ...rows[0].meta, ...meta.set } };
  for (const k of meta.unset) delete after.meta[k];
  const merged = load([after], [closure("1", "w", 10000), closure("2", "w", 63000)]).w;
  assert.equal(merged.dealValue, 73000);
  assert.equal(merged.amountPaid, 73000);
  assert.equal(merged.deals, 2);
});

test("both numbers are one chat, and replies go to the one they last wrote from", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const msg = (id, wa_phone, direction, created_at) => [id, { id, wa_phone, direction, message: id, created_at }];
  const lead = { id: "a", phone: "9000000002", altPhones: ["9000000001"], createdAt: new Date("2026-12-01") };
  const other = { id: "b", phone: "9000000003", createdAt: new Date("2026-12-01") };
  const messages = new Map([
    msg("m1", "919000000002", "inbound", "2026-12-10T09:00:00Z"),
    msg("m2", "919000000001", "inbound", "2026-12-10T10:00:00Z"),
    msg("m3", "919000000002", "outbound", "2026-12-10T11:00:00Z"),
    msg("m4", "919000000003", "inbound", "2026-12-10T11:00:00Z"),
  ]);
  const chats = buildChats({ wa: { ...EMPTY_WA, messages }, leads: [lead, other], now });
  assert.equal(chats.length, 2);
  const c = chats.find((x) => x.leadId === "a");
  assert.equal(c.id, "9000000002");
  assert.deepEqual(c.messages.map((m) => m.id), ["m1", "m2", "m3"]);
  assert.equal(c.phone, "9000000001");
  assert.deepEqual(c.numbers, leadNumbers(lead));
  // A number that is another lead's main one stays with that lead
  const claimed = buildChats({ wa: { ...EMPTY_WA, messages }, leads: [{ ...lead, altPhones: ["9000000003"] }, other], now });
  assert.equal(claimed.find((x) => x.messages.some((m) => m.id === "m4")).leadId, "b");
});
