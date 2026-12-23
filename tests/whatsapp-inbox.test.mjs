// CRM inbox: conversations built from stored WhatsApp messages. Run with: npm test
// Fixtures only: nothing here talks to the database or WhatsApp.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_WA, mergeWa, buildChats, quietFor, startChats, typedPhone, welcomeDraftPhones } from "../src/components/crm-v2/whatsapp-inbox.js";

const NOW = new Date("2026-11-26T12:00:00Z");
const ago = (h) => new Date(NOW - h * 3600000).toISOString();
const msg = (id, dir, h, text, extra = {}) => ({ id, wa_phone: "919800000001", direction: dir, message: text, created_at: ago(h), wa_message_id: `w${id}`, ...extra });
const lead = { id: "L1", phone: "9800000001", name: "Asha", createdAt: new Date("2026-10-01") };

test("messages for one number become one conversation linked to its lead", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 5, "Hi"), msg("2", "outbound", 4, "Hello Asha"), msg("3", "inbound", 2, "Price?")], statuses: [], optedOut: [] }, NOW);
  const [c] = buildChats({ wa, leads: [lead], now: NOW });
  assert.equal(c.leadId, "L1");
  assert.deepEqual(c.messages.map((m) => m.from), ["lead", "agent", "lead"]);
  assert.equal(c.windowOpen, true);
  assert.equal(c.waitingSince.toISOString(), ago(2));
  assert.equal(c.unread, true);
  assert.equal(c.status, "open");
});

test("polls that overlap never duplicate messages, and receipts only move forward", () => {
  let wa = mergeWa(EMPTY_WA, { messages: [msg("2", "outbound", 4, "Hello")], statuses: [["w2", "delivered", ago(4), null]] }, NOW);
  wa = mergeWa(wa, { messages: [msg("2", "outbound", 4, "Hello")], statuses: [["w2", "sent", ago(4), null], ["w2", "read", ago(3), null]] }, NOW);
  const [c] = buildChats({ wa, leads: [lead], now: NOW });
  assert.equal(c.messages.length, 1);
  assert.equal(c.messages[0].ticks, "read");
  wa = mergeWa(wa, { statuses: [["w2", "failed", ago(1), "Recipient blocked"]] }, NOW);
  assert.equal(buildChats({ wa, leads: [lead], now: NOW })[0].messages[0].error, "Recipient blocked");
});

test("a poll with nothing new keeps the same state, so the inbox isn't rebuilt", () => {
  const poll = { messages: [msg("1", "inbound", 1, "Hi")], statuses: [["w1", "read", ago(1), null]], optedOut: ["9800000009"], canSend: true };
  const wa = mergeWa(EMPTY_WA, poll, NOW);
  assert.equal(mergeWa(wa, poll, NOW), wa);
  assert.notEqual(mergeWa(wa, { ...poll, messages: [...poll.messages, msg("2", "inbound", 0, "Hello?")] }, NOW), wa);
  assert.notEqual(mergeWa(wa, { ...poll, optedOut: [] }, NOW), wa);
});

test("the 24-hour window closes a day after the customer's last message", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 25, "Hi"), msg("2", "outbound", 1, "Following up")] }, NOW);
  const [c] = buildChats({ wa, leads: [lead], now: NOW });
  assert.equal(c.windowOpen, false);
  assert.equal(c.waitingSince, null); // we spoke last
});

test("read and resolved are remembered on the lead until the customer writes again", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 3, "Hi")] }, NOW);
  const seen = { ...lead, inboxReadAt: new Date(ago(2)), inboxResolvedAt: new Date(ago(2)) };
  let [c] = buildChats({ wa, leads: [seen], now: NOW });
  assert.equal(c.unread, false);
  assert.equal(c.status, "resolved");
  const again = mergeWa(wa, { messages: [msg("4", "inbound", 1, "One more question")] }, NOW);
  [c] = buildChats({ wa: again, leads: [seen], now: NOW });
  assert.equal(c.unread, true);
  assert.equal(c.status, "open");
});

test("the unread count is the customer messages since the chat was last opened", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 6, "Hi"), msg("2", "outbound", 5, "Hello"), msg("3", "inbound", 3, "Price?"), msg("4", "inbound", 1, "For nights")] }, NOW);
  assert.equal(buildChats({ wa, leads: [lead], now: NOW })[0].unreadCount, 3);
  assert.equal(buildChats({ wa, leads: [{ ...lead, inboxReadAt: new Date(ago(2)) }], now: NOW })[0].unreadCount, 1);
  assert.equal(buildChats({ wa, leads: [{ ...lead, inboxReadAt: new Date(ago(0)) }], now: NOW })[0].unreadCount, 0);
});

test("chats older than 30 days are never counted as unread", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 24 * 40, "Hi from the bot days")] }, NOW);
  assert.equal(buildChats({ wa, leads: [lead], now: NOW })[0].unread, false);
});

test("a number with no lead still shows, and opted-out numbers are flagged", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 1, "STOP")], optedOut: ["9800000001"] }, NOW);
  const [c] = buildChats({ wa, leads: [], now: NOW });
  assert.equal(c.leadId, null);
  assert.equal(c.contact.phone, "9800000001");
  assert.equal(c.optedOut, true);
});

test("a foreign number is its own chat with its full number, and still finds its old lead", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [{ ...msg("1", "inbound", 1, "Hi"), wa_phone: "13475550123" }] }, NOW);
  let [c] = buildChats({ wa, leads: [], now: NOW });
  assert.equal(c.phone, "13475550123");
  assert.equal(c.contact.name, "+13475550123");
  [c] = buildChats({ wa, leads: [{ ...lead, phone: "3475550123" }], now: NOW });
  assert.equal(c.leadId, "L1");
});

test("a chat can be started with a number that has no messages yet", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 1, "Hi")], optedOut: ["9800000003"] }, NOW);
  const [known, stranger, stopped] = startChats({ wa, leads: [{ ...lead, id: "L2", phone: "9800000002" }], phones: ["9800000002", "13475550123", "9800000003"] });
  assert.equal(known.leadId, "L2");
  assert.deepEqual(known.messages, []);
  assert.equal(known.windowOpen, false); // only a template can go first
  assert.equal(known.unread, false);
  assert.equal(stranger.contact.name, "+13475550123");
  assert.equal(stopped.optedOut, true);
});

test("a typed number only counts once it's whole", () => {
  for (const t of ["9876543210", "98765 43210", "+91 98765-43210", "919876543210", "09876543210"]) assert.equal(typedPhone(t), "9876543210", t);
  assert.equal(typedPhone("+1 (347) 555-0123"), "13475550123");
  // Too short, a digit too many, not a mobile, a short foreign number, or not a number at all
  for (const t of ["", "98765", "98765432101", "+9198765432101", "+91 98765 4321", "1234567890", "+65 9123 4567", "CW-1042", "asha"]) assert.equal(typedPhone(t), null, t);
});

test("the oldest lead wins when a number has duplicates", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 1, "Hi")] }, NOW);
  const dup = { ...lead, id: "L2", createdAt: new Date("2026-11-20") };
  assert.equal(buildChats({ wa, leads: [dup, lead], now: NOW })[0].leadId, "L1");
});

test("the inbox can tell how long it's been since any customer message", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 30, "Hi"), msg("2", "outbound", 2, "Hello")] }, NOW);
  assert.equal(Math.round(quietFor(wa, NOW) / 3600000), 30);
  assert.equal(quietFor(EMPTY_WA, NOW), null);
});

test("a number with no lead stays read once opened (saved by phone)", () => {
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 3, "Hi")] }, NOW);
  assert.equal(buildChats({ wa, leads: [], now: NOW })[0].unread, true);
  const contactReads = { "9800000001": ago(2) };
  assert.equal(buildChats({ wa, leads: [], now: NOW, contactReads })[0].unread, false);
  // A newer message makes it unread again
  const again = mergeWa(wa, { messages: [msg("2", "inbound", 1, "Hello?")] }, NOW);
  assert.equal(buildChats({ wa: again, leads: [], now: NOW, contactReads })[0].unread, true);
  // Once the number has a lead, the lead's own read time is used
  assert.equal(buildChats({ wa, leads: [lead], now: NOW, contactReads })[0].unread, true);
});

test("a customer who hides their number has a chat linked to their lead", () => {
  const id = "IN.13491208655302741918";
  const wa = mergeWa(EMPTY_WA, { messages: [msg("1", "inbound", 1, "Hi", { wa_phone: id })] }, NOW);
  const [c] = buildChats({ wa, leads: [{ id: "L9", phone: "", waUserId: id, name: "Asha", createdAt: NOW }], now: NOW });
  assert.deepEqual([c.id, c.phone, c.leadId], [id, id, "L9"]);
  assert.equal(buildChats({ wa, leads: [], now: NOW })[0].contact.name, "WhatsApp user");
});

test("welcome drafts: recent website and Sakhii leads with no chat yet", () => {
  const now = Date.parse("2026-12-23T10:00:00Z");
  const day = 24 * 3600e3;
  const l = (id, phone, extra = {}) => ({ id, phone, name: "Asha Rao", source: "Website", createdAt: new Date(now - day), legacy: { babyStatus: "Expecting" }, ...extra });
  const leads = [
    l("A", "9800000001"),
    l("B", "9800000002", { source: "Sakhii Chat", legacy: { babyStatus: "Baby is Born" } }),
    l("C", "9800000003"), // already has a chat
    l("D", "9800000004", { createdAt: new Date(now - 8 * day) }), // too old
    l("E", "9800000005", { source: "WhatsApp" }), // wrote to us themselves
    l("F", "9800000006", { legacy: { babyStatus: "" } }), // care stage not said: still welcomed
  ];
  assert.deepEqual(welcomeDraftPhones(leads, new Set(["C"]), now), ["9800000001", "9800000002", "9800000006"]);
});
