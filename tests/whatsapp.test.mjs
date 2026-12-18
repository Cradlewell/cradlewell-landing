// WhatsApp webhook parsing, signatures, the 24-hour window and templates.
// Run with: npm test. Fixtures only: nothing here calls Meta or the database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  parseWebhook, signatureValid, windowOpen, isOptOut, isOptIn, last10, toWaNumber, waKey,
  summarizeTemplate, templateMessage, fillTemplate, templateComponents, linkValue, welcomeTemplate, formAnswers, WINDOW_MS,
} from "../src/lib/whatsapp-core.ts";
import { babyStageFromText, chatBabyStatus } from "../src/lib/baby-stage.ts";
import { splitButtons } from "../src/components/crm-v2/whatsapp-inbox.js";

const hook = (value, field = "messages") => ({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field, value }] }] });

test("a text message is read with the sender, profile name and WhatsApp time", () => {
  const { messages, statuses } = parseWebhook(hook({
    contacts: [{ wa_id: "919800000001", profile: { name: "Test Parent" } }],
    messages: [{ from: "919800000001", id: "wamid.A", timestamp: "1795000000", type: "text", text: { body: "Hi, need a night nurse" } }],
  }));
  assert.equal(statuses.length, 0);
  assert.deepEqual(messages[0], {
    waPhone: "919800000001", waUserId: null, username: null, waMessageId: "wamid.A", at: new Date(1795000000 * 1000).toISOString(),
    text: "Hi, need a night nurse", type: "text", profileName: "Test Parent", mediaId: null, wantsReply: true,
  });
});

test("a photo keeps its media id so the inbox can show it", () => {
  const { messages } = parseWebhook(hook({ messages: [{ from: "919800000001", id: "wamid.P", timestamp: "1795000000", type: "image", image: { id: "123456", caption: "rash" } }] }));
  assert.equal(messages[0].mediaId, "123456");
  assert.equal(messages[0].text, "📷 Photo · rash");
});

test("every message and receipt in one call is kept, not just the first", () => {
  const body = {
    entry: [
      { changes: [{ field: "messages", value: { messages: [
        { from: "919800000001", id: "m1", timestamp: "1795000000", type: "text", text: { body: "one" } },
        { from: "919800000001", id: "m2", timestamp: "1795000001", type: "image", image: { caption: "rash" } },
      ] } }] },
      { changes: [{ field: "messages", value: { statuses: [
        { id: "wamid.out1", status: "read", recipient_id: "919800000001", pricing: { billable: false, category: "service", pricing_model: "PMP" } },
      ] } }] },
    ],
  };
  const { messages, statuses } = parseWebhook(body);
  assert.deepEqual(messages.map((m) => m.text), ["one", "📷 Photo · rash"]);
  assert.equal(statuses[0].wamid, "wamid.out1");
  assert.equal(statuses[0].status, "read");
  assert.equal(statuses[0].category, "service");
});

test("media, locations, buttons and reactions get readable text; reactions don't ask for a reply", () => {
  const read = (m) => parseWebhook(hook({ messages: [{ from: "91", id: "x", timestamp: "1", ...m }] })).messages[0];
  assert.equal(read({ type: "audio", audio: { voice: true } }).text, "🎙️ Voice message");
  assert.equal(read({ type: "document", document: { filename: "report.pdf" } }).text, "📄 report.pdf");
  assert.equal(read({ type: "location", location: { latitude: 12.9, longitude: 77.6, name: "Home" } }).text, "📍 Location: Home (12.9,77.6)");
  assert.equal(read({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: "b1", title: "Yes, call me" } } }).text, "Yes, call me");
  const reaction = read({ type: "reaction", reaction: { emoji: "👍" } });
  assert.equal(reaction.text, "Reacted 👍");
  assert.equal(reaction.wantsReply, false);
});

test("account alerts are separated from messages", () => {
  const { accountUpdates, messages } = parseWebhook(hook({ event: "ACCOUNT_RESTRICTION" }, "account_update"));
  assert.equal(accountUpdates.length, 1);
  assert.equal(messages.length, 0);
});

test("only calls signed with the app secret are accepted", () => {
  const raw = JSON.stringify(hook({ messages: [] }));
  const sig = "sha256=" + createHmac("sha256", "test-secret").update(raw).digest("hex");
  assert.equal(signatureValid(raw, sig, "test-secret"), true);
  assert.equal(signatureValid(raw, sig, "other-secret"), false);
  assert.equal(signatureValid(raw + " ", sig, "test-secret"), false);
  assert.equal(signatureValid(raw, null, "test-secret"), false);
  assert.equal(signatureValid(raw, sig, undefined), false);
});

test("the 24-hour reply window", () => {
  const now = Date.UTC(2026, 10, 26, 12);
  assert.equal(windowOpen(new Date(now - WINDOW_MS + 60000), now), true);
  assert.equal(windowOpen(new Date(now - WINDOW_MS - 60000), now), false);
  assert.equal(windowOpen(null, now), false);
});

test("STOP and START replies", () => {
  for (const t of ["STOP", "stop", " Unsubscribe ", "opt out", "Stop."]) assert.equal(isOptOut(t), true, t);
  for (const t of ["please stop calling at night", "stopped", "ok"]) assert.equal(isOptOut(t), false, t);
  assert.equal(isOptIn("START"), true);
});

test("phone numbers: leads keep 10 digits, WhatsApp uses +91", () => {
  assert.equal(last10("+91 98765-43210"), "9876543210");
  assert.equal(toWaNumber("9876543210"), "919876543210");
  assert.equal(toWaNumber("919876543210"), "919876543210");
});

test("a foreign number keeps its country code, so replies reach it", () => {
  assert.equal(waKey("+91 98765-43210"), "9876543210");
  assert.equal(waKey("09876543210"), "9876543210");
  assert.equal(waKey("13475550123"), "13475550123");
  assert.equal(toWaNumber(waKey("13475550123")), "13475550123");
});

test("templates: values are counted and filled; ones the CRM can't fill are marked", () => {
  const t = summarizeTemplate({ name: "follow_up", language: "en", category: "UTILITY", status: "APPROVED", components: [{ type: "BODY", text: "Hi {{1}}, your consult is on {{2}}." }] });
  assert.equal(t.params, 2);
  assert.equal(t.supported, true);
  assert.equal(fillTemplate(t.body, ["Asha", "Friday"]), "Hi Asha, your consult is on Friday.");
  assert.equal(fillTemplate(t.body, ["Asha"]), "Hi Asha, your consult is on {{2}}.");
  assert.deepEqual(templateComponents(["Asha"]), [{ type: "body", parameters: [{ type: "text", text: "Asha" }] }]);
  const img = summarizeTemplate({ name: "promo", components: [{ type: "HEADER", format: "IMAGE" }, { type: "BODY", text: "Hello" }] });
  assert.equal(img.supported, false);
  assert.match(img.reason, /image header/);
});

test("templates with a link button (Google Meet) can be sent: the link's end goes in the button", () => {
  const t = summarizeTemplate({
    name: "booking_confirmation_msg",
    language: "en",
    components: [
      { type: "BODY", text: "Hi {{1}}, see you {{2}}.", example: { body_text: [["Lokesh", "Friday, 6 November at 2:30 pm"]] } },
      { type: "BUTTONS", buttons: [{ type: "URL", text: "Join Google Meet", url: "https://meet.google.com/{{1}}", example: ["https://meet.google.com/aa-bb-cc"] }] },
    ],
  });
  assert.equal(t.supported, true);
  assert.deepEqual(t.examples, ["Lokesh", "Friday, 6 November at 2:30 pm"]);
  assert.deepEqual(t.buttons, ["Join Google Meet"]);
  const [link] = t.links;
  assert.deepEqual(link, { index: 0, text: "Join Google Meet", prefix: "https://meet.google.com/", example: "https://meet.google.com/aa-bb-cc" });
  // A pasted full link and just the code give the same value
  assert.equal(linkValue(link, "https://meet.google.com/abc-defg-hij"), "abc-defg-hij");
  assert.equal(linkValue(link, "meet.google.com/abc-defg-hij"), "abc-defg-hij");
  assert.equal(linkValue(link, " abc-defg-hij "), "abc-defg-hij");
  assert.deepEqual(templateComponents(["Asha", "Friday"], [{ index: 0, value: "abc-defg-hij" }]), [
    { type: "body", parameters: [{ type: "text", text: "Asha" }, { type: "text", text: "Friday" }] },
    { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "abc-defg-hij" }] },
  ]);
  // A fixed link (no value) needs nothing; a video header still can't be sent
  const nudge = summarizeTemplate({ name: "nudge", components: [{ type: "HEADER", format: "VIDEO" }, { type: "BODY", text: "Hi {{1}}" }, { type: "BUTTONS", buttons: [{ type: "URL", text: "Book", url: "https://cal.com/x/30min" }] }] });
  assert.deepEqual(nudge.links, []);
  assert.match(nudge.reason, /video header/);
});

test("a video template is sent with its approved sample, if WhatsApp can deliver that size", () => {
  const link = "https://scontent.whatsapp.net/v/sample.mp4?oe=1";
  const tpl = (bytes) => summarizeTemplate({ name: "day1_nudge", language: "en", headerBytes: bytes, components: [
    { type: "HEADER", format: "VIDEO", example: { header_handle: [link] } },
    { type: "BODY", text: "Hi {{1}}" },
    { type: "BUTTONS", buttons: [{ type: "URL", text: "Book", url: "https://cal.com/x/30min" }] },
  ] });
  const ok = tpl(14.5e6);
  assert.equal(ok.supported, true);
  assert.deepEqual(ok.headerMedia, { type: "video", link });
  const msg = templateMessage(ok, ["Asha"], []);
  assert.deepEqual(msg.payload.template.components, [
    { type: "header", parameters: [{ type: "video", video: { link } }] },
    { type: "body", parameters: [{ type: "text", text: "Asha" }] },
  ]);
  assert.equal(msg.shown, "[Video]\nHi Asha\n[Book]");
  // Once uploaded, the sample goes by its WhatsApp id (Meta won't fetch its own sample link)
  const byId = templateMessage({ ...ok, headerMedia: { ...ok.headerMedia, id: "123" } }, ["Asha"], []);
  assert.deepEqual(byId.payload.template.components[0], { type: "header", parameters: [{ type: "video", video: { id: "123" } }] });
  assert.match(tpl(38e6).reason, /38 MB; WhatsApp sends up to 16 MB/);
  assert.match(tpl(0).reason, /Couldn't check its sample video/);
});

test("every button of a sent template shows in the inbox, in order, and nothing else is read as one", () => {
  const t = summarizeTemplate({ name: "x", components: [{ type: "BODY", text: "Hi {{1}}" }, { type: "BUTTONS", buttons: [
    { type: "QUICK_REPLY", text: "Yes, call me" }, { type: "URL", text: "Join", url: "https://meet.google.com/{{1}}" }, { type: "PHONE_NUMBER", text: "Call us", phone_number: "+910000000000" },
  ] }] });
  const { text, shown } = templateMessage(t, ["Asha"], ["abc"]);
  assert.equal(text, "Hi Asha");
  assert.deepEqual(splitButtons(shown), { body: "Hi Asha", buttons: [{ text: "Yes, call me", url: null }, { text: "Join", url: "https://meet.google.com/abc" }, { text: "Call us", url: null }] });
  for (const plain of ["[Video]", "Rates [GST included]", "Hi\n[note] see you", ""]) assert.deepEqual(splitButtons(plain), { body: plain, buttons: [] });
});

test("a new website enquiry gets the welcome for its care stage, with only a plain first name", () => {
  assert.deepEqual(welcomeTemplate("Expecting", "Asha Rao"), { name: "pregnancy_enquiry_welcome", vars: ["Asha"] });
  assert.deepEqual(welcomeTemplate("Baby is Born", "K Lokesh"), { name: "postpartum_enquiry_welcome", vars: ["Lokesh"] });
  assert.equal(welcomeTemplate("", "Asha"), null);
  assert.deepEqual(welcomeTemplate("Expecting", "https://bad.example 98000").vars, ["there"]);
});

test("form replies keep their answers, in plain words", () => {
  const json = JSON.stringify({ flow_token: "abc", screen_0_Baby_stage_0: "0_Baby_at_home", screen_0_Baby_age_1: "3_Month_4", screen_1_Due_date_0: "2026-12-20", screen_1_Services_2: ["0_Night_care", "1_Lactation"] });
  assert.equal(formAnswers(json), "Submitted a form\nBaby stage: Baby at home\nBaby age: Month 4\nDue date: 2026-12-20\nServices: Night care, Lactation");
  const [m] = parseWebhook(hook({ messages: [{ from: "919800000001", id: "wamid.F", timestamp: "1764590000", type: "interactive", interactive: { type: "nfm_reply", nfm_reply: { name: "flow", body: "Sent", response_json: json } } }] })).messages;
  assert.match(m.text, /^Submitted a form\nBaby stage: Baby at home/);
  // Unreadable answers fall back to the old wording
  assert.equal(formAnswers("not json"), "Submitted a form");
  assert.equal(formAnswers(undefined), "Submitted a form");
});

test("every kind of file keeps its id, so the inbox can open it", () => {
  const id = (m) => parseWebhook(hook({ messages: [{ from: "919800000001", id: "wamid.M", timestamp: "1764590000", ...m }] })).messages[0].mediaId;
  for (const type of ["image", "video", "audio", "document", "sticker"]) assert.equal(id({ type, [type]: { id: "55" } }), "55", type);
  assert.equal(id({ type: "text", text: { body: "hi" } }), null);
});

test("messages the CRM can't fully show still say what they are", () => {
  const one = (m) => parseWebhook(hook({ messages: [{ from: "919800000001", id: "wamid.X" + m.type, timestamp: "1764590000", ...m }] })).messages[0].text;
  assert.equal(one({ type: "unsupported", errors: [{ code: 131051 }], unsupported: { type: "poll_creation" } }), "Sent a poll, but WhatsApp didn't share what it says. Ask them to send it again as text.");
  assert.equal(parseWebhook(hook({ messages: [{ from: "919800000001", id: "wamid.U", timestamp: "1764590000", type: "unsupported", errors: [{ code: 131060 }] }] })).messages.length, 0);
  assert.equal(one({ type: "contacts", contacts: [{ name: { formatted_name: "Dr Rao" }, phones: [{ phone: "+91 98000 00003" }] }] }), "👤 Shared a contact\nDr Rao · +91 98000 00003");
  assert.equal(one({ type: "order", order: { product_items: [{ quantity: "2" }, { quantity: 1 }] } }), "🛒 Placed an order (3 items)");
  assert.equal(one({ type: "system", system: { body: "User A changed from 91 98000 00001 to 91 98000 00002" } }), "ℹ️ User A changed from 91 98000 00001 to 91 98000 00002");
  assert.match(one({ type: "something_new" }), /type "something_new"/);
});

test("the Sakhii chat's answer picks the right welcome", () => {
  const picks = (...said) => welcomeTemplate(chatBabyStatus(said), "Asha")?.name ?? null;
  for (const t of ["Baby is home", "already home", "Yes, home", "She's home", "baby home", "delivered"]) assert.equal(picks("Hi", t, "Night care"), "postpartum_enquiry_welcome", t);
  for (const t of ["Still expecting", "I'm pregnant, need a nurse at home", "due in March"]) assert.equal(picks("Hi", t, "Day care", "8 AM–4 PM"), "pregnancy_enquiry_welcome", t);
  assert.equal(picks("Baby is home", "sorry, still expecting"), "pregnancy_enquiry_welcome");
  assert.equal(picks("I need a nurse at home"), null);
});

test("care stage from what the customer wrote: born, expecting, or not said", () => {
  const born = [
    "Hi, my baby was born on 20th Nov and we need a night nurse from next week. We live in Whitefield and my mother is also with us but she is old",
    "Hello, I delivered last week through c-section, looking for japa maid",
    "My daughter is 2 weeks old",
    "We just had our baby, need help with feeding",
    "baby is home now since yesterday",
    "Submitted a form\nBaby stage: Baby at home\nBaby age: Month 1",
    "She was born early, her due date was 20 Dec",
    "Baby at home",
    "👶 Baby is Born",
    "Baby at home 👶",
    "Baby born 10 days back, need japa care",
  ];
  for (const t of born) assert.equal(babyStageFromText(t), "B", t);
  const expecting = [
    "I'm 7 months pregnant and need a nanny after the baby is born",
    "Due date is 15 January, want to book care",
    "I am expecting twins, in my third trimester",
    "Pregnancy",
    "Need a nanny after baby born",
    "The baby is not born yet, planning ahead",
    "Looking for help after my delivery, it's in March",
  ];
  for (const t of expecting) assert.notEqual(babyStageFromText(t), "B", t);
  for (const t of expecting.slice(0, 4)) assert.equal(babyStageFromText(t), "P", t);
  // The WhatsApp flow's pregnancy buttons, old and new
  for (const t of ["Pregnant", "Pregnant 🤰", "I am pregnant", "Expecting a baby", "Still expecting"]) assert.equal(babyStageFromText(t), "P", t);
  for (const t of ["Hi", "What is the price?", "Please call me", "Month 4", ""]) assert.equal(babyStageFromText(t), null, t);
});

test("someone with a username and no phone number is kept under their WhatsApp user ID", () => {
  const id = "IN.13491208655302741918";
  const { messages: [m] } = parseWebhook(hook({
    contacts: [{ user_id: id, profile: { name: "Asha", username: "asha.k" } }],
    messages: [{ from_user_id: id, id: "wamid.U", timestamp: "1795000000", type: "text", text: { body: "Need a nurse" } }],
  }));
  assert.deepEqual([m.waPhone, m.waUserId, m.profileName, m.username], [id, id, "Asha", "asha.k"]);
  assert.deepEqual([waKey(id), toWaNumber(id)], [id, id]); // never turned into digits
  // Number shared: it stays the key, and the ID comes along
  const both = parseWebhook(hook({ contacts: [{ wa_id: "919800000001", user_id: id, profile: { name: "Asha" } }], messages: [{ from: "919800000001", from_user_id: id, id: "wamid.V", type: "text", text: { body: "hi" } }] })).messages[0];
  assert.deepEqual([both.waPhone, both.waUserId, both.profileName], ["919800000001", id, "Asha"]);
  // A new phone number gives them a new ID
  const changed = parseWebhook(hook({ messages: [{ id: "wamid.S", type: "system", system: { type: "user_changed_user_id", body: "User changed", user_id: "IN.2", previous_user_id: id } }] }));
  assert.deepEqual(changed.idChanges, [{ from: id, to: "IN.2" }]);
});
