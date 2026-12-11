// The Claude connector: what each tool returns or refuses, and who gets in.
// Run with: npm test. Fixtures only: nothing here calls the database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TOOLS, ToolError, toolNamed } from "../src/lib/claude-tools.js";
import { answer, keyMatches } from "../src/lib/mcp-core.ts";
import { summarizeTemplate } from "../src/lib/whatsapp-core.ts";
import { buildChats, draftFor, EMPTY_WA, mergeWa } from "../src/components/crm-v2/whatsapp-inbox.js";
import { pack, shapeCRM, uiFollowupToDb } from "../src/components/crm-v2/data.js";

const NOW = new Date("2026-12-11T10:00:00+05:30");
const ago = (h) => new Date(NOW.getTime() - h * 3600000).toISOString();
const lead = (n, over = {}) => ({ id: `L${n}`, customer_no: n, name: `Parent ${n}`, phone: `980000000${n}`, address: "12 Secret Street", stage: "New", source: "WhatsApp", owner: "Unassigned", created_at: ago(50 - n), lead_date: ago(50 - n), meta: {}, ...over });
const msg = (id, n, direction, h, message = "hello") => ({ id, wa_phone: `91980000000${n}`, direction, message, created_at: ago(h) });

function crm({ leads = [lead(1), lead(2), lead(3, { stage: "Lost" }), lead(4), lead(5)], followups = [], messages, optedOut = [], consults = [], times = [] } = {}) {
  const c = shapeCRM({ leads, followups, consults: consults.map((x) => ({ id: x.id, lead_id: x.leadId, data: pack(x) })) });
  const rows = messages ?? [msg("m1", 1, "inbound", 5), msg("m2", 1, "outbound", 4), msg("m3", 1, "inbound", 3, "Price?"), msg("m4", 2, "inbound", 30), msg("m5", 4, "inbound", 2), msg("m6", 5, "inbound", 3), msg("m7", 5, "outbound", 1)];
  return { ...c, times, chats: buildChats({ wa: mergeWa(EMPTY_WA, { messages: rows, optedOut }, NOW), leads: c.leads, now: NOW }) };
}
const run = (name, args = {}, c = crm()) => toolNamed(name).run(c, args, NOW);
const refuses = (name, args, pattern, c) => assert.throws(() => run(name, args, c), (e) => e instanceof ToolError && pattern.test(e.message));

test("Claude can only read, and do the changes listed here", () => {
  assert.deepEqual(TOOLS.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name), ["add_note", "add_follow_up", "reschedule_follow_up", "fill_lead_details", "correct_lead_details", "create_lead", "change_stage", "close_lead", "reopen_lead", "change_owner", "complete_follow_up", "mark_chat_resolved", "save_draft_reply", "send_reply", "send_template", "book_consultation", "reschedule_consultation", "cancel_consultation"]);
  // Marked destructive so Claude asks first; only a sent message and a consultation leave the CRM
  assert.deepEqual(TOOLS.filter((t) => t.annotations.destructiveHint).map((t) => t.name), ["correct_lead_details", "close_lead", "send_reply", "send_template", "book_consultation", "reschedule_consultation", "cancel_consultation"]);
  assert.deepEqual(TOOLS.filter((t) => t.annotations.openWorldHint).map((t) => t.name), ["send_reply", "send_template", "book_consultation", "reschedule_consultation", "cancel_consultation"]);
  for (const t of TOOLS.filter((x) => x.annotations.readOnlyHint)) assert.equal(run(t.name, { customer_id: "CW-C-0001", date: "2026-12-12", words: "hello" }).write, undefined);
});

test("leads are found by name, number or stage, without phone numbers or addresses", () => {
  assert.deepEqual(run("find_leads").leads.map((l) => l.customer_id), ["CW-C-0005", "CW-C-0004", "CW-C-0003", "CW-C-0002", "CW-C-0001"]);
  assert.equal(run("find_leads", { search: "+91 98000 00002" }).leads[0].customer_id, "CW-C-0002");
  assert.equal(run("find_leads", { stage: "lost" }).total, 1);
  refuses("find_leads", { stage: "Nope" }, /No such stage/);
  for (const t of ["find_leads", "get_lead", "read_chat"]) assert.doesNotMatch(JSON.stringify(run(t, { customer_id: "cw-c-0001" })), /9800000001|Secret/);
});

test("reading a chat shows 60 days of messages, newest up to the limit, with how many there are", () => {
  const old = [msg("o1", 1, "inbound", 24 * 50, "Asked in October"), msg("o2", 1, "outbound", 24 * 49)];
  const c = crm({ messages: [...old, msg("m3", 1, "inbound", 3, "Back again")] });
  const full = run("read_chat", { customer_id: "CW-C-0001" }, c);
  assert.equal(full.total_messages, 3);
  assert.equal(full.messages[0].text, "Asked in October");
  assert.deepEqual(run("read_chat", { customer_id: "CW-C-0001", limit: 1 }, c).messages.map((m) => m.text), ["Back again"]);
  assert.equal(toolNamed("read_chat").chats, 60);
  assert.equal(toolNamed("list_unanswered_chats").chats, true); // everything else stays at 30 days
});

test("chat search finds leads by words in their messages, newest first, without numbers or non-leads", () => {
  const c = crm({ messages: [
    msg("a1", 1, "inbound", 24 * 40, "Do you have NIGHT care?"), msg("a2", 1, "outbound", 24 * 39, "Yes, night care is 8pm-8am"),
    msg("b1", 2, "inbound", 5, "night shift care price?"), msg("c1", 4, "inbound", 24 * 61, "night care please"),
    { id: "x1", wa_phone: "919811111111", direction: "inbound", message: "night care", created_at: ago(2) },
  ] });
  const found = run("search_chats", { words: "care night" }, c);
  assert.deepEqual([found.total, found.chats_not_linked_to_a_lead, found.leads.map((l) => l.customer_id)], [1, 1, ["CW-C-0002"]]);
  assert.equal(found.leads[0].waiting_for_reply, true);
  // 40 days back needs within_days; Cradlewell's own replies only when asked; over 60 days never
  assert.deepEqual(run("search_chats", { words: "night care", within_days: 60 }, c).leads.map((l) => l.customer_id), ["CW-C-0002", "CW-C-0001"]);
  assert.equal(run("search_chats", { words: "8pm", within_days: 60 }, c).total, 0);
  assert.equal(run("search_chats", { words: "8pm", within_days: 60, from: "cradlewell" }, c).leads[0].newest_match.from, "Cradlewell");
  assert.doesNotMatch(JSON.stringify(run("search_chats", { words: "night", within_days: 60, from: "anyone" }, c)), /98000|98111/);
  refuses("search_chats", { words: " " }, /words is required/, c);
  refuses("search_chats", { words: "care", from: "nurse" }, /from must be/, c);
});

test("lead filters find who to contact first: open, no follow-up, quiet, care, area, service, due date, birth date", () => {
  const days = (d) => new Date(NOW.getTime() + d * 86400000);
  const c = crm({
    leads: [
      lead(1, { stage: "Qualified", zone: "Hebbal", last_activity_at: ago(24 * 20), meta: pack({ careKind: "P", dueDate: days(20), services: ["Night care"] }) }),
      lead(2, { stage: "Qualified", zone: "HSR Layout", last_activity_at: ago(24 * 3), meta: pack({ careKind: "P", dueDate: days(5) }) }),
      lead(3, { stage: "Lost", zone: "Hebbal" }),
      lead(4, { baby_status: "Born", meta: pack({ careKind: "B", babyDob: days(-10) }) }),
      lead(5, { meta: pack({ careKind: "P", dueDate: days(100) }) }),
    ],
    followups: [{ id: "f1", lead_id: "L2", type: "Call", due_at: days(1).toISOString(), note: "Call", completed: false, created_at: ago(1) }],
  });
  const ids = (a) => run("find_leads", a, c).leads.map((l) => l.customer_id);
  assert.deepEqual(ids({ open_only: true, no_follow_up: true }), ["CW-C-0005", "CW-C-0004", "CW-C-0001"]);
  assert.deepEqual(ids({ quiet_for_days: 14, open_only: true }), ["CW-C-0001"]);
  assert.deepEqual(ids({ area: "hebbal" }), ["CW-C-0003", "CW-C-0001"]);
  assert.deepEqual(ids({ service: "night care" }), ["CW-C-0001"]);
  assert.deepEqual(ids({ due_in_days: 30 }), ["CW-C-0002", "CW-C-0001"]); // soonest first
  assert.deepEqual(ids({ due_in_days: 30, no_follow_up: true }), ["CW-C-0001"]);
  assert.deepEqual(ids({ baby_born_within_days: 14 }), ["CW-C-0004"]);
  assert.deepEqual(ids({ care: "baby_born" }), ["CW-C-0004"]);
  const shown = run("find_leads", { due_in_days: 30 }, c).leads[1];
  assert.equal(shown.area, "Hebbal");
  assert.ok(shown.due_date && shown.last_activity);
  refuses("find_leads", { quiet_for_days: 0 }, /quiet_for_days must be/, c);
  refuses("find_leads", { service: "Gardening" }, /service must be/, c);
  refuses("find_leads", { care: "maybe" }, /care must be/, c);
});

test("unanswered chats leave out answered and opted-out ones; ones that can be answered come first", () => {
  const { chats } = run("list_unanswered_chats", {}, crm());
  assert.deepEqual(chats.map((c) => [c.customer_id, c.can_draft_reply]), [["CW-C-0001", true], ["CW-C-0004", true], ["CW-C-0002", false]]);
  assert.equal(run("list_unanswered_chats", {}, crm({ optedOut: ["9800000001"] })).total, 2);
});

test("a draft is saved for the newest message only, and goes away once anyone writes again", () => {
  const { write, sent } = run("save_draft_reply", { customer_id: "CW-C-0001", text: " Hi! ", last_message_id: "m3" });
  assert.equal(sent, false);
  assert.deepEqual(write.meta.aiDraft, { text: "Hi!", at: NOW, replyTo: "m3" });
  refuses("save_draft_reply", { customer_id: "CW-C-0001", text: "Hi", last_message_id: "m1" }, /newer message/);
  refuses("save_draft_reply", { customer_id: "CW-C-0002", text: "Hi", last_message_id: "m4" }, /24 hours/);
  refuses("save_draft_reply", { customer_id: "CW-C-0001", text: "Hi", last_message_id: "m3" }, /STOP/, crm({ optedOut: ["9800000001"] }));
  const chat = crm().chats.find((c) => c.leadId === "L1");
  assert.equal(draftFor(chat, write.meta), "Hi!");
  assert.equal(draftFor({ ...chat, messages: [...chat.messages, { id: "m9" }] }, write.meta), null);
  assert.equal(draftFor({ ...chat, windowOpen: false }, write.meta), null);
  assert.equal(draftFor(chat, null), null);
});

test("a reply is sent only to the named customer, for their newest message, when WhatsApp allows it", () => {
  const ok = { customer_name: "parent 1", customer_id: "CW-C-0001", text: " Hi! ", last_message_id: "m3" };
  const { write, ...shown } = run("send_reply", ok);
  assert.deepEqual(write.send, { phone: "9800000001", text: "Hi!", answers: "m3" });
  assert.equal(write.event.by, "Claude");
  assert.doesNotMatch(JSON.stringify(shown), /9800000001/);
  refuses("send_reply", { ...ok, customer_name: "Parent 2" }, /not Parent 2. Nothing was sent/);
  refuses("send_reply", { ...ok, last_message_id: "m1" }, /newer message/);
  refuses("send_reply", { ...ok, text: " " }, /text is required/);
  refuses("send_reply", { ...ok, customer_name: "Parent 2", customer_id: "CW-C-0002", last_message_id: "m4" }, /24 hours/);
  refuses("send_reply", ok, /STOP/, crm({ optedOut: ["9800000001"] }));
  // Once a reply has gone out, the same request is refused: its message is no longer the newest
  refuses("send_reply", ok, /newer message/, crm({ messages: [msg("m3", 1, "inbound", 3), msg("m8", 1, "outbound", 0)] }));
});

test("a saved photo is sent by name with the text as its caption", () => {
  const c = { ...crm(), settings: { quickReplies: [{ name: "Payment Request", text: "x", image: "data:image/png;base64,AAAA" }, { name: "Welcome", text: "y" }] } };
  const ok = { customer_name: "Parent 1", customer_id: "CW-C-0001", text: "Please scan", last_message_id: "m3", photo: "payment request" };
  assert.deepEqual(run("read_chat", { customer_id: "CW-C-0001" }, c).photos_you_can_send, ["Payment Request"]);
  const { write, ...shown } = run("send_reply", ok, c);
  assert.deepEqual(write.send, { phone: "9800000001", text: "Please scan", answers: "m3", image: "data:image/png;base64,AAAA" });
  assert.equal(write.event.messages[0].text, "📷 Photo\nPlease scan");
  assert.doesNotMatch(JSON.stringify(shown), /base64/);
  refuses("send_reply", { ...ok, photo: "Welcome" }, /saved ones are: Payment Request/, c);
  refuses("send_reply", { ...ok, text: "x".repeat(1025) }, /1024/, c);
});

test("a template goes only to the named customer, with exactly the text that was approved", () => {
  const templates = [
    { name: "check_in", language: "en", category: "MARKETING", components: [{ type: "BODY", text: "Hi {{1}},\n\nstill need {{2}}?" }, { type: "BUTTONS", buttons: [{ type: "URL", text: "Book", url: "https://cal.com/{{1}}" }] }] },
    { name: "video", language: "en", components: [{ type: "HEADER", format: "VIDEO" }, { type: "BODY", text: "Hi" }] },
  ].map(summarizeTemplate);
  const c = (over) => ({ ...crm(over), templates });
  const listed = run("list_templates", {}, c());
  assert.deepEqual([listed.templates.map((t) => t.template), listed.cannot_be_sent.map((t) => t.template)], [["check_in"], ["video"]]);

  // Parent 2 wrote 30 hours ago: a reply is refused, a template isn't
  const ok = { customer_name: "Parent 2", customer_id: "CW-C-0002", template: "check_in", language: "en", values: ["Asha", "night care"], links: ["https://cal.com/visit"], message: "Hi Asha, still need night care?" };
  const { write, ...shown } = run("send_template", ok, c());
  assert.deepEqual(write.send, { phone: "9800000002", template: { name: "check_in", language: "en", values: ok.values, links: ok.links } });
  const text = "Hi Asha,\n\nstill need night care?\n[Book] https://cal.com/visit";
  assert.equal(write.event.messages[0].text, text);
  assert.doesNotMatch(JSON.stringify(shown), /9800000002/);
  assert.equal(run("send_template", { ...ok, customer_name: "Parent 3", customer_id: "CW-C-0003" }, c()).write.send.phone, "9800000003"); // no chat yet

  refuses("send_template", { ...ok, customer_name: "Parent 1" }, /not Parent 1/, c());
  refuses("send_template", { ...ok, message: "Hi Asha, still need day care?" }, /doesn't match/, c());
  refuses("send_template", { ...ok, values: ["Asha"] }, /all 2 template values/, c());
  refuses("send_template", { ...ok, links: [] }, /Add the link/, c());
  refuses("send_template", { ...ok, template: "video", message: "Hi" }, /can't be sent/, c());
  refuses("send_template", { ...ok, template: "made_up" }, /isn't approved/, c());
  refuses("send_template", ok, /STOP/, c({ optedOut: ["9800000002"] }));
  refuses("send_template", ok, /already got this/, c({ messages: [msg("a", 2, "inbound", 30), msg("b", 2, "outbound", 1, text)] }));
  refuses("send_template", ok, /no valid WhatsApp number/, c({ leads: [lead(1), lead(2, { phone: "12345" })], messages: [] }));
});

test("the sales report counts leads and sales in India days, against the period before", () => {
  const at = (d) => new Date(`${d}+05:30`).toISOString();
  const row = (n, created, over) => lead(n, { created_at: at(created), lead_date: at(created), ...over });
  const c = crm({ messages: [], leads: [
    row(1, "2026-12-01T00:30:00"), // 30 Nov in UTC, December in India
    row(2, "2026-11-20T10:00:00", { stage: "Won", source: "Website", meta: pack({ stageSince: new Date(at("2026-12-05T10:00:00")), dealValue: 50000 }) }),
    row(3, "2026-12-02T10:00:00", { stage: "Lost", meta: pack({ stageSince: new Date(at("2026-12-03T10:00:00")), lostReason: "Price" }) }),
    row(4, "2026-11-10T10:00:00", { source: "Walk-in" }),
  ] });
  const r = run("sales_report", { from: "2026-12-01", to: "2026-12-11" }, c);
  assert.deepEqual([r.from, r.to, r.new_leads, r.won, r.conversion_percent, r.sales_value_inr], ["2026-12-01", "2026-12-11", 2, 1, 50, 50000]);
  assert.deepEqual([r.period_before.to, r.period_before.new_leads, r.period_before.won], ["2026-11-30", 0, 0]);
  assert.deepEqual(r.lost_reasons, { Price: 1 });
  assert.deepEqual(r.by_source.map((s) => [s.source, s.new_leads, s.won, s.conversion_percent]), [["WhatsApp", 2, 0, 0], ["Website", 0, 1, null]]);
  const month = run("sales_report", {}, c);
  assert.deepEqual([month.from, month.new_leads], ["2026-11-12", 3]);
  assert.deepEqual(month.by_month.map((m) => [m.from, m.to, m.new_leads, m.won]), [["2026-11-12", "2026-11-30", 1, 0], ["2026-12-01", "2026-12-11", 2, 1]]);
  refuses("sales_report", { from: "2026-12-05", to: "2026-12-01" }, /before/, c);
  refuses("sales_report", { from: "2026-12-05" }, /to is required/, c);
  refuses("sales_report", { period: "forever" }, /period must be/, c);
});

test("a follow-up is read as India time, and refused when wrong, past or a second one", () => {
  const add = (due, c, id = "CW-C-0001") => [{ customer_id: id, action: "Share packages", due }, c];
  const { write } = run("add_follow_up", ...add("2026-12-12T11:00"));
  assert.equal(write.followup.due.toISOString(), "2026-12-12T05:30:00.000Z");
  assert.equal(write.event.by, "Claude");
  for (const bad of ["2026-12-11T09:00", "2028-01-01T10:00"]) refuses("add_follow_up", add(bad)[0], /in the future/);
  for (const bad of ["2027-02-31T10:00", "tomorrow", "2026-12-12T25:00"]) refuses("add_follow_up", add(bad)[0], /real date/);
  refuses("add_follow_up", add("2026-12-12T11:00", null, "CW-C-0003")[0], /is Lost/);
  const busy = crm({ followups: [{ id: "f1", lead_id: "L1", type: "WhatsApp", due_at: ago(1), note: "Call back", completed: false, created_at: ago(9) }] });
  refuses("add_follow_up", add("2026-12-12T11:00")[0], /already has an open follow-up/, busy);
  assert.equal(run("list_follow_ups", {}, busy).follow_ups[0].action, "Call back");
});

test("the pipeline summary counts leads by stage, source and owner, for all or recent enquiries", () => {
  const c = crm({ leads: [lead(1), lead(2, { stage: "Won", owner: "Asha" }), lead(3, { source: "Website", lead_date: ago(24 * 20) })] });
  const all = run("pipeline_summary", {}, c);
  assert.equal(all.total, 3);
  assert.deepEqual([all.by_stage.New, all.by_stage.Won, all.by_stage.Lost], [2, 1, 0]);
  assert.deepEqual([all.by_source, all.by_owner], [{ WhatsApp: 2, Website: 1 }, { Unassigned: 2, Asha: 1 }]);
  assert.equal(run("pipeline_summary", { enquired_within_days: 7 }, c).total, 2);
});

test("only an open follow-up of that lead is moved, to a future time, and the old time is kept in history", () => {
  const fu = (id, lead_id, over = {}) => ({ id, lead_id, type: "WhatsApp", due_at: "2026-12-11T06:30:00Z", note: "Call back", completed: false, created_at: ago(9), ...over });
  const c = crm({ followups: [fu("f1", "L1"), fu("f2", "L2", { completed: true }), fu("f3", "L3")] });
  const move = (n, follow_up_id, due = "2026-12-14T11:00") => ({ customer_id: `CW-C-000${n}`, follow_up_id, due });
  assert.equal(run("get_lead", { customer_id: "CW-C-0001" }, c).open_follow_ups[0].follow_up_id, "f1");
  const { write } = run("reschedule_follow_up", move(1, "f1"), c);
  assert.deepEqual(write.move, { id: "f1", due: new Date("2026-12-14T05:30:00Z") });
  assert.match(write.event.action, /Call back · was 11 Dec 2026/);
  refuses("reschedule_follow_up", move(2, "f2"), /no open follow-up/, c); // already done
  refuses("reschedule_follow_up", move(2, "f1"), /no open follow-up/, c); // another lead's
  refuses("reschedule_follow_up", move(3, "f3"), /is Lost/, c);
  refuses("reschedule_follow_up", move(1, "f1", "2026-12-10T11:00"), /in the future/, c);
  refuses("reschedule_follow_up", move(1, "f1", "2026-12-11T12:00"), /already due/, c);
});

test("only missing details are filled in; what is already there is never replaced", () => {
  const fill = (args, over, n = 1) => ["fill_lead_details", { customer_id: "CW-C-0001", ...args }, crm({ leads: [lead(n, over)] })];
  const blank = { name: "WhatsApp User" };
  const { write, filled } = run(...fill({ name: "Asha", due_date: "2027-02-10", hospital: "rainbow", area: "BTM Layout", services: ["Night care"] }, blank));
  assert.deepEqual(write.row, { name: "Asha", baby_status: "Expecting", hospital_name: "Rainbow", zone: "BTM Layout", service_required: "Night care" });
  assert.deepEqual(write.meta, { dueDate: new Date("2027-02-10T00:00:00+05:30"), careKind: "P", services: ["Night care"] });
  assert.equal(filled.due_date, "2027-02-10");

  const part = run(...fill({ name: "Asha", hospital: "Manipal", area: "Hebbal" }, { hospital_name: "Cloudnine" }));
  assert.deepEqual([part.write.row, part.already_filled], [{ zone: "Hebbal" }, { name: "Parent 1", hospital: "Cloudnine" }]);

  const no = (args, over, pattern) => { const [name, a, c] = fill(args, over); refuses(name, a, pattern, c); };
  no({ name: "Asha" }, {}, /already has name/);
  no({ services: ["Massage"] }, { service_required: "Elder help" }, /already has services/);
  no({ due_date: "2027-02-10" }, { baby_status: "Expecting", meta: { dueDate: { $d: "2027-01-01T00:00:00Z" } } }, /already has due_date/);
  no({ due_date: "2027-02-10" }, { baby_status: "Born" }, /marked Baby born/);
  no({ baby_born_on: "2026-12-01" }, { baby_status: "Expecting" }, /marked Expecting/);
  no({ baby_born_on: "2026-12-20" }, {}, /in the future/);
  no({ due_date: "2028-02-10" }, {}, /42 weeks/);
  no({ due_date: "2027-02-30" }, {}, /real date/);
  no({ due_date: "2027-02-10", baby_born_on: "2026-12-01" }, {}, /not both/);
  no({ services: ["Cooking"] }, {}, /must be one or more/);
  no({}, {}, /at least one/);
});

test("a new lead needs a real, new number, and is saved like one added in the CRM", () => {
  const ok = { name: "Asha", phone: "+91 98450 12345", source: "Referral", due_date: "2027-02-10", area: "hebbal" };
  const { write, ...shown } = run("create_lead", ok);
  const { meta, ...row } = write.create;
  assert.deepEqual([row.name, row.phone, row.stage, row.source, row.owner, row.zone, row.baby_status], ["Asha", "9845012345", "New", "Referral", "Unassigned", "Hebbal", "Expecting"]);
  assert.doesNotMatch(JSON.stringify([shown, write.event]), /9845012345/);
  // What is saved loads back as a new lead nobody has contacted yet
  const [l] = shapeCRM({ leads: [{ ...row, customer_no: 9, meta: pack(meta) }] }).leads;
  assert.deepEqual([l.customerId, l.careKind, l.careUnknown, +l.dueDate, l.lastActivity.none], ["CW-C-0009", "P", false, Date.parse("2027-02-10T00:00:00+05:30"), true]);
  refuses("create_lead", { ...ok, phone: "098000 00001" }, /already a lead: Parent 1/);
  for (const phone of ["98450", "1234567890", "+971 50 123 4567", "+1 984 501 2345"]) refuses("create_lead", { ...ok, phone }, /10-digit Indian/);
  refuses("create_lead", { ...ok, source: "Friend" }, /source must be/);
  refuses("create_lead", { ...ok, name: " " }, /name is required/);
});

test("a stage changes only between open stages", () => {
  const { write, was } = run("change_stage", { customer_id: "CW-C-0001", stage: "qualified" });
  assert.equal(was, "New");
  assert.deepEqual([write.row, write.meta.nextAction, write.event.from, write.event.to], [{ stage: "Qualified" }, "Book a consult", "New", "Qualified"]);
  for (const stage of ["Won", "lost", "Deferred", "Consult booked", "Nope"]) refuses("change_stage", { customer_id: "CW-C-0001", stage }, /can't move a lead to/);
  refuses("change_stage", { customer_id: "CW-C-0003", stage: "Qualified" }, /is Lost. Use reopen_lead/);
  refuses("change_stage", { customer_id: "CW-C-0001", stage: "New" }, /already in New/);
});

const task = (id, lead_id, over = {}) => ({ id, lead_id, type: "WhatsApp", due_at: ago(1), note: "Call back", completed: false, created_at: ago(9), ...over });
// The lead as it loads back after a save
const saved = (n, { row, meta }) => lead(n, { ...row, meta: pack(meta) });

test("a lead is marked Lost with a reason from the team's list, and its follow-ups are cancelled", () => {
  const c = crm({ leads: [lead(1, { stage: "Qualified" }), lead(2), lead(3, { stage: "Lost" }), lead(4, { stage: "Won" })], followups: [task("f1", "L1"), task("f2", "L2"), task("f3", "L1", { meta: { type: "Payment" } })] });
  const lose = (n, over = {}) => ["close_lead", { customer_id: `CW-C-000${n}`, stage: "Lost", reason: "price", note: "Found it costly", ...over }, c];
  const { write, follow_ups_cancelled } = run(...lose(1));
  assert.deepEqual([write.row, write.meta.lostReason, write.meta.prevStage, write.meta.nextFollowUp], [{ stage: "Lost" }, "Price", "Qualified", null]);
  assert.deepEqual(write.tasks.map((f) => [f.id, f.status]), [["f1", "cancelled"]]); // not the payment one, or another lead's
  assert.deepEqual([follow_ups_cancelled, write.event.extra], [["Call back"], "Price · Found it costly · by Claude"]);
  const no = (n, over, pattern) => { const [name, args] = lose(n, over); refuses(name, args, pattern, c); };
  no(1, { reason: "Rude" }, /reason must be one of: Price/);
  no(1, { reason: undefined }, /reason is required/);
  no(1, { stage: "Won" }, /must be Lost or Deferred/);
  no(3, {}, /already Lost/);
  no(4, {}, /paid customer/);
  const own = { ...c, settings: { lostReasons: [{ name: "Moved city" }] } };
  assert.equal(run("close_lead", { ...lose(1)[1], reason: "moved city" }, own).reason, "Moved city");
  refuses(...lose(1).slice(0, 2), /one of: Moved city/, own);
});

test("a deferred lead gets one reconnect follow-up, its date can change, and reopening undoes it", () => {
  const defer = { customer_id: "CW-C-0001", stage: "Deferred", until: "2027-01-05", note: "In hometown" };
  const first = run("close_lead", defer, crm({ leads: [lead(1, { stage: "Qualified" })], followups: [task("f1", "L1")] })).write;
  const at = new Date("2027-01-05T10:00:00+05:30");
  assert.deepEqual([first.meta.deferredUntil, first.meta.nextFollowUp, first.meta.deferNote], [at, at, "In hometown"]);
  assert.deepEqual(first.tasks.map((f) => [f.status, f.action]).sort(), [["cancelled", "Call back"], ["open", "Reconnect after deferral · In hometown"]]);
  for (const until of ["2026-12-11", "2028-01-05"]) refuses("close_lead", { ...defer, until }, /after today/);
  refuses("close_lead", { ...defer, until: undefined }, /until is required/);

  const rows = first.tasks.filter((f) => f.status === "open").map((f) => ({ ...uiFollowupToDb(f) }));
  const c = crm({ leads: [saved(1, first)], followups: rows });
  refuses("close_lead", defer, /already deferred until/, c);
  const later = run("close_lead", { ...defer, until: "2027-02-01" }, c).write;
  assert.deepEqual([later.tasks.map((f) => f.status).sort(), later.meta.prevStage, later.event.type], [["cancelled", "open"], "Qualified", "edit"]);

  const { write, stage } = run("reopen_lead", { customer_id: "CW-C-0001" }, c);
  assert.equal(stage, "Qualified");
  assert.deepEqual(write.tasks.map((f) => f.status), ["cancelled"]);
  const [l] = crm({ leads: [saved(1, write)] }).leads;
  assert.deepEqual([l.stage, l.deferredUntil, l.deferNote, l.prevStage, l.nextFollowUp], ["Qualified", null, "", null, null]);
});

test("only a Lost or Deferred lead is reopened, into an open stage", () => {
  refuses("reopen_lead", { customer_id: "CW-C-0001" }, /nothing to reopen/);
  refuses("reopen_lead", { customer_id: "CW-C-0003" }, /Ask the person which to use: New/); // the old CRM kept no earlier stage
  refuses("reopen_lead", { customer_id: "CW-C-0003", stage: "Won" }, /can't reopen a lead in Won/);
  const { write } = run("reopen_lead", { customer_id: "CW-C-0003", stage: "new" });
  assert.deepEqual([write.row, write.meta.lostReason, write.event.from], [{ stage: "New" }, null, "Lost"]);
});

test("a wrong detail is replaced and the old one kept in history; a baby's birth can be added", () => {
  const c = crm({ leads: [lead(1, { hospital_name: "Cloudnine", zone: "Hebbal", baby_status: "Expecting" }), lead(2, { baby_status: "Born" })] });
  const fix = (args) => run("correct_lead_details", { customer_id: "CW-C-0001", ...args }, c).write;
  const w = fix({ hospital: "rainbow", area: "Hebbal" });
  assert.deepEqual([w.row, w.event.text], [{ hospital_name: "Rainbow" }, "Corrected by Claude · hospital: Rainbow (was Cloudnine)"]);
  const born = fix({ baby_born_on: "2026-12-10" });
  assert.deepEqual([born.row, born.meta.careKind], [{ baby_status: "Born" }, "B"]);
  refuses("correct_lead_details", { customer_id: "CW-C-0001", area: "hebbal" }, /Nothing was saved/, c);
  refuses("correct_lead_details", { customer_id: "CW-C-0002", due_date: "2027-02-10" }, /marked Baby born/, c);
});

test("follow-ups are listed further ahead and by owner", () => {
  const on = (d) => `2026-12-${d}T06:30:00Z`;
  const c = crm({ leads: [lead(1, { owner: "Jyoti" }), lead(2), lead(3, { owner: "jyoti" })], followups: [task("f1", "L1"), task("f2", "L2", { due_at: on(30) }), task("f3", "L3", { due_at: on(28) }), task("f4", "L1", { due_at: "2027-03-01T06:30:00Z" })] });
  const ids = (args) => run("list_follow_ups", args, c).follow_ups.map((f) => f.follow_up_id);
  assert.deepEqual(ids({ when: "next_30_days" }), ["f3", "f2"]);
  assert.deepEqual(ids({ when: "all", owner: "Jyoti" }), ["f1", "f3", "f4"]);
  assert.deepEqual(ids({ when: "all", owner: "unassigned" }), ["f2"]);
  refuses("list_follow_ups", { owner: "Nobody" }, /No lead has the owner/, c);
});

test("an owner is set, spelled as the CRM has it, or removed", () => {
  const c = crm({ leads: [lead(1), lead(2, { owner: "Jyoti" })] });
  const { write } = run("change_owner", { customer_id: "CW-C-0001", owner: "jyoti" }, c);
  assert.deepEqual([write.row, write.event.text], [{ owner: "Jyoti" }, "Owner changed by Claude · Unassigned to Jyoti"]);
  assert.deepEqual(run("change_owner", { customer_id: "CW-C-0002", owner: "unassigned" }, c).write.row, { owner: "Unassigned" });
  refuses("change_owner", { customer_id: "CW-C-0002", owner: "Jyoti" }, /already the owner/, c);
});

test("a follow-up is completed with what happened and the next step, as the CRM's own form does", () => {
  const fu = (id, lead_id, over = {}) => ({ id, lead_id, type: "WhatsApp", due_at: ago(1), note: "Call back", completed: false, created_at: ago(9), ...over });
  const c = crm({ leads: [lead(1), lead(2, { stage: "Won" }), lead(3, { stage: "Lost" })], followups: [fu("f1", "L1"), fu("f2", "L2"), fu("f3", "L3"), fu("f4", "L1", { completed: true })] });
  const ok = { customer_id: "CW-C-0001", follow_up_id: "f1", outcome: "Interested", what_happened: "Wants night care", next_due: "2026-12-14T11:00", channel: "Call" };
  const { write, stage } = run("complete_follow_up", ok, c);
  assert.equal(stage, "Qualified");
  assert.deepEqual([write.done.id, write.done.status, write.done.outcome, write.done.completedBy], ["f1", "done", "Interested", "Claude"]);
  assert.deepEqual([write.followup.status, write.followup.due], ["open", new Date("2026-12-14T05:30:00Z")]);
  assert.deepEqual([write.row, "stage" in write.meta, write.meta.lastContact.how], [{ stage: "Qualified" }, false, "Call"]);
  assert.deepEqual(write.event.map((e) => [e.type, e.by]), [["stage", "Claude"], ["followup", "Claude"], ["followup", "Claude"]]);

  const wait = run("complete_follow_up", { ...ok, outcome: "Not now", next_action: "Back from hometown" }, c).write;
  assert.deepEqual([wait.followup, wait.row, wait.meta.waiting.reason], [undefined, undefined, "Back from hometown"]);
  const happy = run("complete_follow_up", { customer_id: "CW-C-0002", follow_up_id: "f2", outcome: "Customer satisfied", what_happened: "All good" }, c).write;
  assert.equal(happy.followup, undefined);

  // A next step moves an open follow-up the lead already has instead of adding a twin
  const two = crm({ followups: [fu("f1", "L1"), fu("f5", "L1")] });
  assert.equal(run("complete_follow_up", ok, two).write.followup.id, "f5");

  const no = (over, pattern) => refuses("complete_follow_up", { ...ok, ...over }, pattern, c);
  no({ next_due: undefined }, /next_due is required/);
  no({ next_due: "2026-12-10T11:00" }, /next_due must be in the future/);
  no({ what_happened: "" }, /what_happened is required/);
  for (const outcome of ["Not interested", "Service purchased", "Payment received", "Consultation booked", "Nope"]) no({ outcome }, /outcome must be one of/);
  no({ follow_up_id: "f4" }, /no open follow-up/);
  no({ customer_id: "CW-C-0003", follow_up_id: "f3" }, /is Lost/);
});

test("a chat marked resolved leaves the unanswered list until the customer writes again", () => {
  const { write } = run("mark_chat_resolved", { customer_id: "CW-C-0001", last_message_id: "m3" });
  const after = (messages) => run("list_unanswered_chats", {}, crm({ leads: [lead(1, { meta: pack(write.meta) })], messages })).total;
  assert.equal(after([msg("m3", 1, "inbound", 3)]), 0);
  assert.equal(after([msg("m3", 1, "inbound", 3), msg("m9", 1, "inbound", 2.99)]), 1);
  refuses("mark_chat_resolved", { customer_id: "CW-C-0001", last_message_id: "m1" }, /newer message/);
  refuses("mark_chat_resolved", { customer_id: "CW-C-0005", last_message_id: "m7" }, /team wrote last/);
});

const consult = (over = {}) => ({ id: "cal-u1", leadId: "L1", calUid: "u1", status: "scheduled", start: new Date("2026-12-12T09:00:00+05:30"), duration: 30, mode: "Video", meetUrl: "https://meet.google.com/abc", bookedAt: new Date(ago(5)), ...over });
const TIMES = ["2026-12-14T09:00:00.000+05:30", "2026-12-14T11:30:00.000+05:30"];
const asked = { customer_name: "parent 1", customer_id: "CW-C-0001" };

test("free times are asked for one India day, from today, and shown in India time", () => {
  const { times } = toolNamed("list_free_times");
  assert.equal(times({ date: "2026-12-14" }, NOW), +new Date("2026-12-14T00:00:00+05:30"));
  assert.equal(times({ date: "2026-12-11" }, NOW), +new Date("2026-12-11T00:00:00+05:30"));
  assert.throws(() => times({ date: "2026-12-10" }, NOW), /from today/);
  assert.equal(toolNamed("book_consultation").times({ start: "2026-12-14T02:00" }, NOW), +new Date("2026-12-14T00:00:00+05:30"));
  assert.deepEqual(run("list_free_times", { date: "2026-12-14" }, crm({ times: TIMES })).free_times, ["2026-12-14T09:00", "2026-12-14T11:30"]);
});

test("a consultation is booked only for the named customer, at a free time, and never twice", () => {
  const ok = { ...asked, start: "2026-12-14T11:30" };
  const { cal, write, ...shown } = run("book_consultation", ok, crm({ times: TIMES }));
  assert.deepEqual([cal.kind, cal.lead.id, +cal.start, write], ["created", "L1", +new Date(TIMES[1]), undefined]);
  assert.doesNotMatch(JSON.stringify(shown), /9800000001/);
  refuses("book_consultation", { ...ok, customer_name: "Parent 2" }, /Nothing was booked/, crm({ times: TIMES }));
  refuses("book_consultation", { ...ok, start: "2026-12-14T12:00" }, /isn't free.*09:00, 11:30/, crm({ times: TIMES }));
  refuses("book_consultation", { ...ok, start: "2026-12-11T09:00" }, /in the future/, crm({ times: TIMES }));
  refuses("book_consultation", ok, /already has a consultation/, crm({ times: TIMES, consults: [consult()] }));
  refuses("book_consultation", { ...ok, customer_name: "Parent 3", customer_id: "CW-C-0003" }, /reopen_lead/, crm({ times: TIMES }));
  // A cancelled or past one doesn't stand in the way
  assert.ok(run("book_consultation", ok, crm({ times: TIMES, consults: [consult({ status: "cancelled" }), consult({ id: "b", start: new Date(ago(9)) })] })).booked);
});

test("consultations are listed by day and status, the next one first, without phone numbers", () => {
  const at = (t) => new Date(`${t}:00+05:30`);
  const c = crm({ consults: [
    consult({ id: "old", start: at("2026-12-05T11:00"), status: "noshow" }),
    consult({ id: "needs", leadId: "L2", start: at("2026-12-11T09:00") }),
    consult({ id: "live", leadId: "L4", start: at("2026-12-11T09:45") }),
    consult({ id: "late", leadId: "L5", start: at("2026-12-11T23:30") }),
    consult({ id: "gone", start: at("2026-12-12T00:00"), status: "cancelled", cancelReason: "Baby unwell" }),
    consult({ id: "done", start: at("2026-12-10T10:00"), status: "done", outcome: "Interested" }),
    consult({ id: "orphan", leadId: "nobody" }),
  ] });
  const list = (args) => run("list_consultations", args, c).consultations.map((x) => [x.start, x.status]);
  assert.deepEqual(list({}), [["2026-12-11T09:45", "in_progress"], ["2026-12-11T23:30", "upcoming"], ["2026-12-12T00:00", "cancelled"], ["2026-12-11T09:00", "outcome_needed"], ["2026-12-10T10:00", "done"], ["2026-12-05T11:00", "no_show"]]);
  // A day runs midnight to midnight in India
  assert.deepEqual(list({ from: "2026-12-11", to: "2026-12-11" }).map((x) => x[0].slice(11)), ["09:45", "23:30", "09:00"]);
  assert.deepEqual(list({ to: "2026-12-05" }), [["2026-12-05T11:00", "no_show"]]);
  const [gone] = run("list_consultations", { status: "cancelled" }, c).consultations;
  assert.deepEqual([gone.name, gone.cancel_reason], ["Parent 1", "Baby unwell"]);
  assert.equal(run("list_consultations", { status: "done" }, c).consultations[0].outcome, "Interested");
  assert.deepEqual([run("list_consultations", { limit: 1 }, c).total, run("list_consultations", { limit: 1 }, c).consultations.length], [6, 1]);
  assert.doesNotMatch(JSON.stringify(run("list_consultations", {}, c)), /980000000|Secret/);
  refuses("list_consultations", { from: "2026-12-12", to: "2026-12-11" }, /before to/, c);
  refuses("list_consultations", { from: "2026-02-31" }, /real date/, c);
  refuses("list_consultations", { status: "missed" }, /status must be/, c);
});

test("a consultation is moved or cancelled by its time, and only if it is in Cal.com", () => {
  const c = crm({ times: TIMES, consults: [consult()] });
  assert.deepEqual(run("get_lead", { customer_id: "CW-C-0001" }, c).upcoming_consultations, [{ start: "2026-12-12T09:00", minutes: 30, mode: "Video", video_link: "https://meet.google.com/abc", in_cal_com: true }]);
  const move = { ...asked, current_start: "2026-12-12T09:00", new_start: "2026-12-14T09:00" };
  const { cal } = run("reschedule_consultation", move, c);
  assert.deepEqual([cal.kind, cal.consult.id, +cal.start], ["moved", "cal-u1", +new Date(TIMES[0])]);
  refuses("reschedule_consultation", { ...move, new_start: "2026-12-14T10:00" }, /isn't free/, c);
  refuses("reschedule_consultation", { ...move, current_start: "2026-12-12T10:00" }, /no consultation at that time. Upcoming: 2026-12-12T09:00/, c);
  const cancel = { ...asked, start: "2026-12-12T09:00", reason: "Baby unwell" };
  assert.deepEqual([run("cancel_consultation", cancel, c).cal.kind, run("cancel_consultation", cancel, c).cal.reason], ["cancelled", "Baby unwell"]);
  refuses("cancel_consultation", { ...cancel, customer_name: "Parent 2" }, /Nothing was cancelled/, c);
  refuses("cancel_consultation", cancel, /no upcoming consultation/);
  refuses("cancel_consultation", cancel, /only in the CRM/, crm({ consults: [consult({ calUid: undefined })] }));
});

test("only the exact key gets in, and a missing or short key lets nobody in", () => {
  const key = "k".repeat(40);
  assert.equal(keyMatches(`Bearer ${key}`, key), true);
  for (const h of [null, "", "Bearer", "Bearer ", key, `Bearer ${key}x`, `Basic ${key}`]) assert.equal(keyMatches(h, key), false);
  assert.equal(keyMatches("Bearer ", ""), false);
  assert.equal(keyMatches("Bearer short", "short"), false);
});

const server = { tools: TOOLS, instructions: "hi", call: async (name) => ({ content: [{ type: "text", text: name }] }) };
const ask = (body, headers = {}) => answer({ jsonrpc: "2.0", id: 1, ...body }, (h) => headers[h] ?? null, server);

test("the earlier connection style works: initialize, then list and call tools", async () => {
  assert.equal((await ask({ method: "initialize", params: { protocolVersion: "2025-06-18" } })).body.result.protocolVersion, "2025-06-18");
  assert.equal((await answer({ jsonrpc: "2.0", method: "notifications/initialized" }, () => null, server)).status, 202);
  assert.equal((await ask({ method: "tools/list" })).body.result.tools.length, TOOLS.length);
  assert.equal((await ask({ method: "tools/call", params: { name: "find_leads" } })).body.result.content[0].text, "find_leads");
  assert.equal((await ask({ method: "tools/call", params: { name: "send_message" } })).body.error.code, -32602);
  assert.equal((await ask({ method: "resources/list" })).body.error.code, -32601);
  assert.equal((await answer([], () => null, server)).status, 400);
});

test("the July 2026 connection style works, and checks its version and headers", async () => {
  const v = "2026-07-28";
  const params = (version, extra) => ({ ...extra, _meta: { "io.modelcontextprotocol/protocolVersion": version } });
  const found = await ask({ method: "server/discover", params: params(v) }, { "mcp-protocol-version": v, "mcp-method": "server/discover" });
  assert.equal(found.body.result.resultType, "complete");
  assert.ok(found.body.result.supportedVersions.includes(v));
  const call = { method: "tools/call", params: params(v, { name: "find_leads" }) };
  assert.equal((await ask(call, { "mcp-protocol-version": v, "mcp-method": "tools/call", "mcp-name": "find_leads" })).status, 200);
  assert.equal((await ask(call, { "mcp-protocol-version": v, "mcp-method": "tools/call", "mcp-name": "add_note" })).body.error.code, -32020);
  assert.equal((await ask({ method: "tools/list", params: params("2099-01-01") })).body.error.code, -32022);
});
