// Cal.com bookings: what each webhook changes in the CRM.
// Run with: npm test. Fixtures only: nothing here calls the database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FROM_CRM, bookingWrite, changingInCrm, followBooking, goneBooking, readBooking, toCheck } from "../src/lib/cal-bookings.js";
import { pack, shapeCRM } from "../src/components/crm-v2/data.js";

const NOW = new Date("2026-12-11T10:00:00+05:30");
const START = "2026-12-12T10:30:00Z"; // 4 pm in India
const iso = NOW.toISOString();
const lead = (over = {}) => ({ id: "L1", customer_no: 1, name: "Parent 1", phone: "9800000001", stage: "Qualified", source: "WhatsApp", created_at: iso, lead_date: iso, meta: {}, ...over });
const crm = (leads = [lead()], consults = [], followups = []) => shapeCRM({ leads, followups, consults: consults.map((c) => ({ id: c.id, lead_id: c.leadId, data: pack(c) })) });
const hook = (triggerEvent, over = {}) => ({
  triggerEvent, createdAt: iso,
  payload: {
    uid: "u1", startTime: START, endTime: "2026-12-12T11:00:00Z", location: "integrations:google:meet", metadata: { videoCallUrl: "https://meet.google.com/abc" },
    attendees: [{ name: "Asha", email: "919800000001@sms.cal.com" }], responses: { attendeePhoneNumber: { label: "phone_number", value: "+919800000001" } }, ...over,
  },
});
const write = (event, over, c = crm()) => bookingWrite(c, readBooking(hook(event, over)), NOW);
const booked = (over = {}) => ({ id: "cal-u1", leadId: "L1", calUid: "u1", status: "scheduled", start: new Date(START), duration: 30, mode: "Video", meetUrl: "https://meet.google.com/abc", bookedAt: NOW, ...over });

test("a test ping, a request and a broken payload change nothing", () => {
  for (const b of [hook("PING"), hook("BOOKING_REQUESTED"), hook("BOOKING_CREATED", { startTime: "soon" }), hook("BOOKING_CREATED", { uid: "" }), {}, null]) assert.equal(readBooking(b), null);
});

test("the phone number is read from the answer, the attendee or the sms address", () => {
  assert.equal(readBooking(hook("BOOKING_CREATED")).phone, "9800000001");
  assert.equal(readBooking(hook("BOOKING_CREATED", { responses: {}, attendees: [{ phoneNumber: "+919800000002" }] })).phone, "9800000002");
  assert.equal(readBooking(hook("BOOKING_CREATED", { responses: {} })).phone, "9800000001");
  assert.equal(readBooking(hook("BOOKING_CREATED", { responses: { attendeePhoneNumber: { value: "+971501234567" } } })).phone, "971501234567"); // not someone else's last 10 digits
});

test("a booking lands on the lead with that number and moves it to Consult booked", () => {
  const w = write("BOOKING_CREATED");
  assert.equal(w.lead.id, "L1");
  assert.equal(w.create, undefined);
  assert.deepEqual(w.row, { stage: "Consult booked" });
  assert.equal(+w.meta.nextFollowUp, +new Date(START));
  assert.deepEqual({ ...w.consult, bookedAt: 0 }, { ...booked(), bookedAt: 0, meetUrl: "https://meet.google.com/abc", note: "" });
  assert.match(w.event[0].text, /Video consult booked for .*12 Dec.*4:00 pm in Cal\.com by Asha/);
});

test("the same booking delivered twice is saved once", () => {
  assert.equal(write("BOOKING_CREATED", {}, crm([lead()], [booked()])), null);
  assert.equal(write("BOOKING_CREATED", {}, crm([lead()], [booked({ status: "cancelled" })])), null);
});

test("a booking made in the CRM is marked, and only a missing video link is added to it", () => {
  const metadata = { from: FROM_CRM, videoCallUrl: "https://meet.google.com/abc" };
  assert.equal(readBooking(hook("BOOKING_CREATED", { metadata })).fromCrm, true);
  assert.equal(readBooking(hook("BOOKING_CANCELLED", { metadata })).fromCrm, false); // cancelled in Cal.com: the CRM has to follow at once
  assert.equal(readBooking(hook("BOOKING_CREATED")).fromCrm, false);
  const w = write("BOOKING_CREATED", { metadata }, crm([lead()], [booked({ meetUrl: null })]));
  assert.deepEqual(Object.keys(w), ["lead", "consult"]);
  assert.equal(w.consult.meetUrl, "https://meet.google.com/abc");
  assert.equal(write("BOOKING_CREATED", { metadata }, crm([lead()], [booked({ meetUrl: "https://meet.google.com/x" })])), null);
});

test("a booking deleted in Cal.com is cancelled; an error, a refused key or a moved one changes nothing", () => {
  const gone = goneBooking("u1", { status: 404 });
  const w = bookingWrite(crm([lead({ stage: "Consult booked" })], [booked()]), gone, NOW);
  assert.equal(w.consult.status, "cancelled");
  assert.equal(w.consult.cancelReason, "Deleted in Cal.com");
  assert.equal(w.row.stage, "Qualified");
  assert.equal(goneBooking("u1", { status: 200, data: { status: "cancelled", cancellationReason: "Busy" } }).reason, "Busy");
  for (const r of [{ status: 200, data: { status: "accepted" } }, { status: 401 }, { status: 429 }, { status: 500 }, { status: 200, data: { status: "cancelled", rescheduledToUid: "u2" } }]) assert.equal(goneBooking("u1", r), null);
});

test("only upcoming Cal.com bookings are checked, not one made or being changed in the CRM a moment ago", () => {
  const old = new Date(+NOW - 600000);
  const list = [booked({ bookedAt: old }), booked({ id: "b", bookedAt: NOW }), booked({ id: "c", bookedAt: old, calUid: undefined }), booked({ id: "d", bookedAt: old, status: "cancelled" }), booked({ id: "e", bookedAt: old, start: old }), booked({ id: "f", bookedAt: old, crmActionAt: new Date(+NOW - 5000).toISOString() })];
  assert.deepEqual(toCheck(list, NOW).map((c) => c.id), ["cal-u1"]);
});

test("the webhook adds nothing once the CRM has saved its own move or cancellation", () => {
  assert.equal(write("BOOKING_RESCHEDULED", { uid: "u2", rescheduleUid: "u1" }, crm([lead()], [booked({ calUid: "u2" })])), null);
  assert.equal(write("BOOKING_CANCELLED", {}, crm([lead()], [booked({ status: "cancelled" })])), null);
  assert.equal(changingInCrm({ crmActionAt: new Date(+NOW - 5000).toISOString() }, NOW), true);
  assert.equal(changingInCrm({ crmActionAt: new Date(+NOW - 90000).toISOString() }, NOW), false);
  assert.equal(changingInCrm({}, NOW), false);
});

test("later stages and paying customers aren't moved; a Lost or Deferred lead comes back", () => {
  for (const stage of ["Consult done", "Payment pending", "Won"]) assert.equal(write("BOOKING_CREATED", {}, crm([lead({ stage })])).row, undefined);
  for (const stage of ["New", "Lost", "Deferred"]) assert.equal(write("BOOKING_CREATED", {}, crm([lead({ stage })])).row.stage, "Consult booked");
});

test("an unknown number becomes a lead; a nameless lead gets the name; a real name is kept", () => {
  const w = write("BOOKING_CREATED", {}, crm([lead({ phone: "9800000009" })]));
  assert.equal(w.create.phone, "9800000001");
  assert.equal(w.create.name, "Asha");
  assert.equal(w.create.source, "Cal.com");
  assert.equal(w.lead.id, w.create.id);
  assert.equal(w.consult.leadId, w.create.id);
  assert.equal(w.row.stage, "Consult booked");
  assert.equal(write("BOOKING_CREATED", {}, crm([lead({ name: "WhatsApp User" })])).row.name, "Asha");
  assert.equal(write("BOOKING_CREATED").row.name, undefined);
  assert.throws(() => write("BOOKING_CREATED", { responses: {}, attendees: [{ name: "Asha", email: "a@b.com" }] }), /no usable phone/);
});

test("a reschedule moves the same consult; if the CRM never had it, it is added", () => {
  const over = { uid: "u2", rescheduleUid: "u1", startTime: "2026-12-13T05:00:00Z", endTime: "2026-12-13T05:30:00Z" };
  const had = crm([lead({ stage: "Consult booked" })], [booked()]);
  const w = write("BOOKING_RESCHEDULED", over, had);
  assert.equal(w.consult.id, "cal-u1");
  assert.equal(w.consult.calUid, "u2");
  assert.equal(+w.consult.rescheduledFrom, +new Date(START));
  assert.equal(+w.meta.nextFollowUp, +new Date("2026-12-13T05:00:00Z"));
  assert.equal(w.row, undefined);
  assert.equal(write("BOOKING_RESCHEDULED", over).consult.id, "cal-u2");
  // A consult already marked no-show keeps its record; the new time is a new consult
  assert.equal(write("BOOKING_RESCHEDULED", over, crm([lead()], [booked({ status: "noshow" })])).consult.id, "cal-u2");
});

test("a cancellation goes back to Qualified with a follow-up to rebook", () => {
  const c = crm([lead({ stage: "Consult booked" })], [booked()]);
  const w = write("BOOKING_CANCELLED", { cancellationReason: "Baby unwell" }, c);
  assert.equal(w.consult.status, "cancelled");
  assert.equal(w.consult.cancelReason, "Baby unwell");
  assert.equal(w.row.stage, "Qualified");
  assert.equal(w.followup.action, "Rebook consult");
  assert.equal(+w.followup.due, +new Date("2026-12-12T10:00:00+05:30"));
  assert.equal(+w.meta.nextFollowUp, +w.followup.due);
});

test("a cancellation leaves alone a lead with another consult, a Won lead and an unknown booking", () => {
  const other = { ...booked(), id: "x", calUid: "u9", start: new Date("2026-12-14T05:00:00Z") };
  const w = write("BOOKING_CANCELLED", {}, crm([lead({ stage: "Consult booked" })], [booked(), other]));
  assert.equal(w.row, undefined);
  assert.equal(w.followup, undefined);
  assert.equal(+w.meta.nextFollowUp, +other.start);
  const won = write("BOOKING_CANCELLED", {}, crm([lead({ stage: "Won" })], [booked()]));
  assert.equal(won.row ?? won.meta ?? won.followup, undefined);
  assert.equal(write("BOOKING_CANCELLED"), null);
  assert.equal(write("BOOKING_CANCELLED", {}, crm([lead()], [booked({ status: "done" })])), null);
});

test("what Claude does is saved on the lead it was asked about, and marked as Claude's", () => {
  // Two leads can share a number
  const two = [lead({ id: "L0", customer_no: 2 }), lead()];
  const b = { kind: "created", uid: "u1", start: new Date(START), duration: 30, mode: "Video", meetUrl: "https://meet.google.com/abc", note: "", name: "", phone: "9800000001", leadId: "L1", by: "Claude" };
  const w = bookingWrite(crm(two), b, NOW);
  assert.equal(w.lead.id, "L1");
  assert.equal(w.consult.leadId, "L1");
  assert.equal(w.row.stage, "Consult booked");
  assert.ok(w.event.every((e) => e.by === "Claude"));
  assert.match(w.event[0].text, /in Cal\.com$/);
  // The webhook for the same booking then adds nothing
  assert.equal(write("BOOKING_CREATED", {}, crm(two, [w.consult])), null);
  const moved = bookingWrite(crm(two, [w.consult]), { ...b, kind: "moved", uid: "u2", oldUid: "u1", start: new Date("2026-12-14T05:00:00Z") }, NOW);
  assert.deepEqual([moved.lead.id, moved.consult.id, moved.consult.calUid], ["L1", "cal-u1", "u2"]);
});

test("a booking is followed to where it was moved, so the CRM never keeps an old time", async () => {
  const at = (uid, over) => [uid, { status: 200, data: { uid, status: "accepted", start: "2026-12-12T04:00:00Z", duration: 30, location: "https://meet.google.com/abc", ...over } }];
  const follow = (...list) => { const all = new Map(list); return followBooking("u1", async (uid) => all.get(uid) ?? { status: 404 }); };
  const moved = (to) => ({ status: "cancelled", rescheduledToUid: to });
  assert.equal(await follow(at("u1")), null);
  // Moved twice: straight to the last time, on the same consult
  const b = await follow(at("u1", moved("u2")), at("u2", moved("u3")), at("u3"));
  const w = bookingWrite(crm([lead({ stage: "Consult booked" })], [booked()]), b, NOW);
  assert.deepEqual([w.consult.id, w.consult.calUid, +w.consult.start, w.consult.meetUrl], ["cal-u1", "u3", +new Date("2026-12-12T04:00:00Z"), "https://meet.google.com/abc"]);
  assert.equal(+w.meta.nextFollowUp, +w.consult.start);
  // Moved and then cancelled or deleted: cancelled here
  for (const end of [[at("u1", moved("u2")), at("u2", { status: "cancelled" })], [at("u1", moved("u2"))]]) assert.deepEqual([(await follow(...end)).kind, (await follow(...end)).uid], ["cancelled", "u1"]);
  // No clear answer changes nothing
  assert.equal(await follow(["u1", { status: 500 }]), null);
  assert.equal(await follow(at("u1", moved("u2")), ["u2", { status: 500 }]), null);
});
