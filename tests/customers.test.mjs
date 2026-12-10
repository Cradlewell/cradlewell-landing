// Paid customers: use, balances, statuses, filters and suggested follow-ups. Run with: npm test
// The people and orders here are made up (the examples from the design brief), never real customers.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_RULES, EMPTY_FILTERS, buildCustomers, countServiceDays, customerStatus, customerTriggers, customersCsv, extendBy, groupServices, lastServiceDay,
  matchesFilters, matchesSearch, packageDays, serviceView, sortCustomers, syncCustomerTasks, CARDS,
} from "../src/components/crm-v2/customers.js";

const NOW = new Date("2026-12-10T06:30:00Z"); // noon in Bengaluru
const DAY = 86400000;
const ago = (d) => new Date(NOW - d * DAY);
const lead = (id, name, o = {}) => ({ id, name, phone: "98000000" + id.padStart(2, "0"), customerId: `CW-C-${id.padStart(4, "0")}`, stage: "Won", careKind: "B", services: [], createdAt: ago(60), ...o });
const order = (id, lead_id, amount, paid, o = {}) => ({ id, lead_id, order_no: Number(id.slice(1)), final_package: "Care", final_amount: amount, advance_received: paid, balance: amount - paid, refund_due: 0, discount: 0, closure_date: ago(20).toISOString(), notes: null, ...o });
const svc = (id, closure_id, lead_id, catalog_id, o = {}) => ({ id, closure_id, lead_id, catalog_id, name: catalog_id, kind: catalog_id === "nursing" ? "nursing" : "expert", quantity: 10, done_before: 0, missed: 0, price: 0, discount: 0, state: "open", created_at: ago(20).toISOString(), ...o });
const booking = (id, service_id, lead_id, status, at) => ({ id, service_id, lead_id, status, start_at: at.toISOString(), moved_from: [] });

const LEADS = [
  lead("1", "Priya Sharma", { babyDob: ago(25) }),
  lead("2", "Ananya Rao", { babyDob: ago(12), owner: "Meera" }),
  lead("3", "Kavya Reddy", { careKind: "P", dueDate: new Date(+NOW + 130 * DAY) }),
  lead("4", "Sneha Gupta", { babyDob: ago(62) }),
  lead("5", "Divya Patel", { careKind: "P", dueDate: new Date(+NOW + 70 * DAY) }),
  lead("6", "Not a customer", { stage: "Qualified" }),
];
const DATA = {
  closures: [order("c1", "1", 85000, 75000), order("c2", "2", 50000, 50000), order("c3", "3", 12000, 12000), order("c4", "4", 4500, 4500), order("c5", "5", 6000, 6000)],
  services: [
    svc("s1", "c1", "1", "nursing", { quantity: 30, start_date: "2026-11-18", end_date: "2026-12-17", shift: "Night" }),
    svc("s2", "c1", "1", "lactation", { quantity: 3, valid_until: "2027-01-15" }),
    svc("s3", "c1", "1", "wellness", { quantity: 2 }),
    svc("s4", "c2", "2", "nursing", { quantity: 30, start_date: "2026-11-29", end_date: "2026-12-28", shift: "Day" }),
    svc("s5", "c3", "3", "yoga", { quantity: 12, done_before: 8 }),
    svc("s6", "c3", "3", "wellness", { quantity: 4, done_before: 1 }),
    svc("s7", "c3", "3", "nutrition", { quantity: 2, done_before: 2 }),
    svc("s8", "c4", "4", "lactation", { quantity: 2 }),
    svc("s9", "c4", "4", "physio", { quantity: 2 }),
    svc("s10", "c5", "5", "yoga", { quantity: 6, done_before: 6 }),
  ],
  bookings: [booking("b1", "s2", "1", "completed", ago(3)), booking("b2", "s2", "1", "scheduled", ago(-2)), booking("b3", "s9", "4", "scheduled", ago(-1)), booking("b4", "s9", "4", "no_show", ago(1))],
  payments: [{ id: "p1", closure_id: "c1", lead_id: "1", amount: "75000", paid_at: "2026-11-20", created_at: ago(20).toISOString() }],
};
const build = (o = {}) => buildCustomers({ leads: LEADS, data: DATA, now: NOW, ...o });
const get = (id, o) => build(o).find((c) => c.id === id);

test("service days: counting, the last day, Sundays off, and making up missed days", () => {
  assert.equal(countServiceDays("2026-11-18", "2026-12-17"), 30);
  assert.equal(lastServiceDay("2026-11-18", 30), "2026-12-17");
  assert.equal(countServiceDays("2026-12-01", "2026-12-07", true), 6); // the 6th is a Sunday
  assert.equal(lastServiceDay("2026-12-01", 6, true), "2026-12-07");
  assert.equal(extendBy("2026-12-05", 1, true), "2026-12-07");
  assert.equal(countServiceDays("2026-12-07", "2026-12-01"), 0);
});

test("nursing is counted in days that are over, less missed days, and stops on hold", () => {
  const s = DATA.services[0];
  const at = (o) => serviceView({ ...s, ...o }, [], NOW);
  assert.deepEqual([at().done, at().left, at().pct, at().status, at().unit], [22, 8, 73, "Active", "day"]); // today isn't over
  assert.equal(at({ missed: 2, end_date: "2026-12-19" }).done, 20);
  const held = at({ state: "hold", hold_since: "2026-12-01" });
  assert.deepEqual([held.status, held.done], ["On hold", 13]);
  assert.equal(at({ start_date: "2026-12-11", end_date: "2027-01-09" }).status, "Upcoming");
  assert.equal(at({ start_date: "2026-10-01", end_date: "2026-10-30" }).status, "Completed");
});

test("a session is used only when completed: booked and no-show sessions aren't", () => {
  const c = get("1");
  const l = c.services.find((s) => s.id === "s2");
  assert.deepEqual([l.done, l.left, l.booked, l.toBook, l.pct], [1, 2, 1, 1, 33]);
  const p = get("4").services.find((s) => s.id === "s9");
  assert.deepEqual([p.done, p.booked, p.toBook, p.label], [0, 1, 1, "Not started"]);
  const late = serviceView({ ...DATA.services[1], valid_until: "2026-12-01" }, DATA.bookings, NOW);
  assert.equal(late.label, "Expired · 2 unused");
});

test("customer status, payment and renewal are independent", () => {
  const c = get("1");
  assert.deepEqual([c.status, c.paymentStatus, c.due], ["Active", "Partially paid", 10000]);
  assert.equal(c.nextExpiry, "2026-12-17");
  assert.equal(c.renewalDue, true); // lactation has 2 sessions left
  assert.equal(c.detail, "Baby: 25 days");
  assert.deepEqual([get("2").renewalDue], [false]);
  assert.deepEqual([get("4").status, get("5").status], ["Upcoming", "Completed"]);
  assert.match(get("3").detail, /^Month 5 · week 2\d$/);
  const st = (...xs) => customerStatus(xs.map((status) => ({ status })));
  assert.equal(st("Completed", "On hold"), "On hold");
  assert.equal(st("Completed", "Cancelled"), "Completed");
  assert.equal(st("Cancelled", "Cancelled"), "Cancelled");
  assert.equal(st("Upcoming", "On hold", "Active"), "Active");
});

test("overview counts are unique customers, and only Won leads are customers", () => {
  const more = { ...DATA, closures: [...DATA.closures, order("c9", "1", 1000, 0)] };
  const all = build({ data: more });
  const n = Object.fromEntries(Object.entries(CARDS).map(([k, fn]) => [k, all.filter(fn).length]));
  assert.deepEqual(n, { total: 5, pregnancy: 2, postpartum: 3, active: 3, renewal: 1, due: 1 });
  assert.equal(all.find((c) => c.id === "1").value, 86000);
});

test("an order from before services were tracked still shows, worked out from the sale", () => {
  assert.deepEqual(["3-Days Trial", "1 Month Night Shift service", "60", "60 days ", "Monthly Day shift package", "2 hours 1 day trial", "Yoga"].map(packageDays), [3, 30, 60, 60, 30, 1, null]);
  const data = { closures: [order("c7", "7", 63000, 63000, { final_package: "Extended 1 month service", notes: "Paid by UPI", closure_date: "2026-11-20T05:00:00Z" })], services: [], bookings: [], payments: [] };
  const c = buildCustomers({ leads: [lead("7", "Old", { shiftType: "Night", legacy: { service: "Nurse Care", babyAge: "6 days" } })], data, now: NOW })[0];
  assert.deepEqual([c.services[0].name, c.services[0].end_date, c.services[0].done, c.services[0].fromSale], ["Night Nursing Care", "2026-12-19", 20, true]);
  assert.deepEqual([c.payments[0].amount, c.payments[0].method, c.paymentStatus, c.detail], [63000, "UPI", "Fully paid", "6 days at enquiry"]);
  const blank = buildCustomers({ leads: [lead("8", "No amount")], data: { ...data, closures: [order("c8", "8", 0, 0, { final_amount: null, balance: null, final_package: null })] }, now: NOW })[0];
  assert.deepEqual([blank.paymentStatus, blank.services[0].label, blank.due], ["Not recorded", "Dates needed", 0]);
});

test("refunds: owed, paid in full, and partly", () => {
  const one = (o, pays = []) => buildCustomers({ leads: [lead("1", "R")], data: { closures: [order("c1", "1", 5000, 5000, o)], services: [], bookings: [], payments: pays }, now: NOW })[0].paymentStatus;
  const pay = (amount, i) => ({ id: `p${i}`, closure_id: "c1", lead_id: "1", amount, paid_at: "2026-12-01", created_at: "2026-12-01" });
  assert.equal(one({ refund_due: 2000 }), "Refund pending");
  assert.equal(one({ advance_received: 0, balance: 0 }, [pay(5000, 1), pay(-5000, 2)]), "Refunded");
  assert.equal(one({ advance_received: 3000, balance: 0 }, [pay(5000, 1), pay(-2000, 2)]), "Fully paid");
});

test("search, filters and sorting", () => {
  const all = build();
  const ids = (f) => all.filter((c) => matchesFilters(c, { ...EMPTY_FILTERS, ...f })).map((c) => c.id).join();
  assert.equal(ids({ service: ["yoga"] }), "3,5");
  assert.equal(ids({ payment: ["Partially paid"] }), "1");
  assert.equal(ids({ card: "due" }), "1");
  assert.equal(ids({ card: "active", service: ["yoga"] }), "3");
  const found = (q) => LEADS.filter((l) => matchesSearch(l, q)).map((l) => l.id).join();
  assert.deepEqual([found("priya"), found("+91 98000 00002"), found("cw-c-0003"), found("zz")], ["1", "2", "3", ""]);
  assert.deepEqual(sortCustomers(all, { key: "expiry", dir: "asc" }).map((c) => c.id).slice(0, 2), ["1", "2"]);
  assert.deepEqual(sortCustomers(all, { key: "expiry", dir: "desc" }).map((c) => c.id).slice(0, 2), ["2", "1"]); // no expiry stays last
});

test("a service bought again or extended is one entry with a count", () => {
  const s = (name, status = "Completed") => ({ name, status });
  const g = (...xs) => groupServices(xs).map((x) => `${x.name} ${x.items.length}`);
  assert.deepEqual(g(s("Night"), s("Yoga"), s("Night"), s("Night"), s("Diet", "Cancelled")), ["Night 3", "Yoga 1"]);
  assert.deepEqual(g(s("Diet", "Cancelled")), ["Diet 1"]);
});

test("each situation suggests its follow-up, once", () => {
  const kinds = (c) => customerTriggers(c, DEFAULT_RULES, NOW).map((t) => t.trigger).sort();
  assert.deepEqual(kinds(get("1")), ["notStarted", "payment", "sessions"]);
  assert.deepEqual(kinds(get("2")), []);
  assert.deepEqual(customerTriggers(get("1"), { ...DEFAULT_RULES, nursingDays: 7 }, NOW).filter((t) => t.trigger === "expiry").map((t) => t.action), ["Discuss nursing extension · ends in 7 days"]);
  const due = LEADS.map((l) => (l.id === "5" ? { ...l, dueDate: new Date(+NOW + 10 * DAY) } : l));
  assert.ok(kinds(get("5", { leads: due })).includes("delivery"));

  const first = syncCustomerTasks([], build(), DEFAULT_RULES, NOW);
  assert.ok(first.length >= 3 && first.every((f) => f.status === "open" && f.due > NOW));
  assert.equal(syncCustomerTasks(first, build({ followups: first }), DEFAULT_RULES, NOW), first); // nothing new: same list
  const done = first.map((f) => ({ ...f, status: "done" }));
  assert.equal(syncCustomerTasks(done, build(), DEFAULT_RULES, NOW), done); // a finished one isn't made again
  assert.equal(syncCustomerTasks([], build(), { ...DEFAULT_RULES, auto: false }, NOW).length, 0);
  // Someone already has a payment task for her: no second one
  const mine = [{ id: "x", leadId: "1", type: "Payment", status: "open", due: NOW }];
  assert.equal(syncCustomerTasks(mine, build(), DEFAULT_RULES, NOW).filter((f) => f.type === "Payment").length, 1);
});

test("a suggestion closes once it's been dealt with", () => {
  const tasks = syncCustomerTasks([], build(), DEFAULT_RULES, NOW);
  const data = {
    ...DATA,
    closures: [...DATA.closures, order("c10", "1", 5000, 5000)],
    services: [...DATA.services, svc("s11", "c10", "1", "lactation", { quantity: 4, created_at: NOW.toISOString() })],
    bookings: [...DATA.bookings, booking("b9", "s3", "1", "scheduled", ago(-3))],
  };
  const after = syncCustomerTasks(tasks, build({ data }), DEFAULT_RULES, NOW);
  const state = (id) => after.find((f) => f.id === id).status;
  assert.equal(state("fu-cx-low-s2"), "cancelled"); // bought more sessions
  assert.equal(state("fu-cx-ns-s3"), "cancelled"); // first session booked
  assert.equal(state("fu-cx-pay-c1"), "open");
});

test("the export can't run a formula from a customer's name", () => {
  const csv = customersCsv([get("1", { leads: [{ ...LEADS[0], name: '=HYPERLINK("x")' }] })]);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
});
