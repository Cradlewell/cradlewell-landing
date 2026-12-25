import { NextRequest, NextResponse } from "next/server";
import { supabase, fetchAllPages } from "@/lib/supabase-server";
import { loadCrmRows } from "@/lib/crm-rows";
import { markChanged } from "@/lib/crm-changes";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { answer, keyMatches, MIN_KEY_LENGTH } from "@/lib/mcp-core";
import { INSTRUCTIONS, TOOLS, ToolError, toolNamed } from "@/lib/claude-tools";
import { UNSURE, CalError, bookCal, changeCal, freeTimes } from "@/lib/cal-api";
import { bookingWrite } from "@/lib/cal-bookings";
import { save, type Row, type Write as SavedWrite } from "@/lib/crm-save";
import { shapeCRM } from "@/components/crm-v2/data";
import { buildChats, EMPTY_WA, mergeWa, RECENT_MS } from "@/components/crm-v2/whatsapp-inbox";
import { BLOCKED_STEPS, STOPPED_STEPS, isWaUser, waKey } from "@/lib/whatsapp-core";
import { approvedTemplates, sendBlocked, sendImage, sendTemplate, sendText } from "@/lib/whatsapp-send";

/* ==========================================================================
   The Claude connector: https://www.cradlewell.com/api/mcp
   Add it in claude.ai under Customize → Connectors, sign-in method "API key",
   sent as "Authorization: Bearer". The key is CRM_MCP_KEY in Vercel; without it
   the connector is off. Changing the key cuts off whoever has the old one.
   What Claude may do is the list in src/lib/claude-tools.js.
   ========================================================================== */

type Write = SavedWrite & { send?: Send };
type Send = { phone: string; text?: string; answers?: string; image?: string; template?: { name: string; language: string; values: unknown[]; links: unknown[] } };
type Lead = { id: string; name: string; phone: string };
type Cal = { kind: "created" | "moved" | "cancelled"; lead: Lead; consult?: { id: string; calUid: string; start: Date }; start?: Date; reason?: string };
type Result = Row & { write?: Write; cal?: Cal };

export const maxDuration = 60;

// Claude's servers send no Origin; only a browser page does
const ORIGINS = ["https://claude.ai", "https://claude.com"];

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && !ORIGINS.includes(origin)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limited = await rateLimit(`mcp:${clientIp(req)}`, 120, 60_000);
  if (limited) return limited;
  const key = process.env.CRM_MCP_KEY?.trim() ?? "";
  if (key.length < MIN_KEY_LENGTH) return NextResponse.json({ error: "The Claude connector is not set up" }, { status: 503 });
  if (!keyMatches(req.headers.get("authorization"), key)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let msg: unknown;
  try {
    msg = await req.json();
  } catch {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }
  const { status, body } = await answer(msg, (h) => req.headers.get(h), { tools: TOOLS, instructions: INSTRUCTIONS, call });
  return body ? NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } }) : new NextResponse(null, { status });
}

const say = (text: string, isError = false) => ({ content: [{ type: "text", text }], isError });

async function call(name: string, args: Row) {
  const tool = toolNamed(name)!;
  try {
    const now = new Date();
    const crm = { ...(await loadCrm(tool.chats, now)), templates: tool.templates ? await loadTemplates() : [], times: tool.times ? await freeTimes(tool.times(args, now)) : [] };
    let done = tool.run(crm, args, now) as Result;
    // Changing the lead itself: check against it as it is right now, so what a teammate just did is kept
    if (done.write?.row) {
      const { id } = done.write.lead;
      const fresh = await loadLead(id);
      done = tool.run({ ...crm, leads: crm.leads.flatMap((l: { id: string }) => (l.id === id ? fresh : [l])) }, args, now) as Result;
    }
    const { write, cal, ...result } = done;
    if (cal) Object.assign(result, await consultation(cal, now));
    if (write) {
      if (write.send) {
        const warning = await sendMessage(write.send);
        if (warning) result.note = `${warning} Do not send it again.`;
      }
      try {
        await save(write);
        if (write.create) result.customer_id = (await loadLead(write.lead.id))[0]?.customerId;
      } catch (err) {
        if (!write.send) throw err;
        // It did go out, so Claude must not hear "try again"
        console.error(`[mcp] ${name} sent, not logged`, err);
        result.note = "The message was sent. The CRM couldn't add it to the lead's history. Do not send it again.";
      } finally {
        await markChanged(supabase); // open CRM tabs load it; even after an error: part of it may be saved
      }
    }
    console.log(`[mcp] ${name}${write ? ` saved on ${write.lead.id}` : ""}`);
    return say(JSON.stringify(result));
  } catch (err) {
    if (err instanceof ToolError || err instanceof CalError) return say(err.message, true);
    console.error(`[mcp] ${name}`, err);
    return say("The CRM had a problem. If you were saving something, part of it may be saved: check the lead before trying again.", true);
  }
}

// shortcut: reads every lead on each call, as the CRM does when it opens; query only what a
// tool needs once there are many thousands of leads.
async function loadCrm(chats: unknown, now: Date) {
  const [rows, wa] = await Promise.all([loadCrmRows(), chats ? loadWa(now, typeof chats === "number" ? chats * 86_400_000 : RECENT_MS) : null]);
  const crm = shapeCRM(rows);
  return { ...crm, chats: wa ? buildChats({ wa: mergeWa(EMPTY_WA, wa, now), leads: crm.leads, now }) : [] };
}

// Cal.com first, then the CRM by the same rules as a booking that arrives from Cal.com
async function consultation({ kind, lead, consult, start, reason = "" }: Cal, now: Date) {
  // In case someone turns Claude's "ask first" off
  if (await rateLimit("mcp-consult", 20, 3_600_000)) throw new ToolError("Nothing was changed. Claude can change at most 20 consultations an hour.");
  if (kind === "created" && (await isAbroad(waKey(lead.phone)))) throw new ToolError("Nothing was booked. This customer's number is from another country: book it on the Cal.com page with their full number.");
  let b;
  try {
    b = kind === "created" ? await bookCal(lead.name, lead.phone, +start!) : await changeCal(consult!.id, kind === "moved" ? +start! : undefined);
  } catch (err) {
    if (err instanceof CalError && err.message !== UNSURE) throw err;
    console.error(`[mcp] consultation ${kind}`, err);
    throw new ToolError("It isn't clear whether Cal.com did this. Wait a minute, then look at the lead with get_lead before trying again.");
  }
  const booking = b
    ? { kind, uid: b.uid, oldUid: consult?.calUid, start: new Date(b.start), duration: b.duration, meetUrl: b.meetUrl, mode: "Video", note: "", name: "", phone: waKey(lead.phone) }
    : { kind, uid: consult!.calUid, reason };
  try {
    const write = bookingWrite(shapeCRM(await loadCrmRows()), { ...booking, leadId: lead.id, by: "Claude" }, now) as SavedWrite | null;
    if (write) await save(write);
  } catch (err) {
    // Done in Cal.com, so Claude must not hear "try again". Its webhook saves it here in a few seconds.
    console.error(`[mcp] consultation ${kind} in Cal.com, not saved`, err);
    return { video_link: b?.meetUrl ?? undefined, note: "This was done in Cal.com. The CRM should show it within a minute. Do not do it again." };
  } finally {
    await markChanged(supabase);
  }
  console.log(`[mcp] consultation ${kind} on ${lead.id}`);
  return b ? { video_link: b.meetUrl } : {};
}

async function loadLead(id: string) {
  const { data, error } = await supabase.from("leads").select("*").eq("id", id);
  if (error) throw new Error(`lead: ${error.message}`);
  return shapeCRM({ leads: data }).leads;
}

// shortcut: loads every number's messages to read one chat; query that one number's
// messages once there are many more.
async function loadWa(now: Date, backMs: number) {
  const since = new Date(now.getTime() - backMs).toISOString();
  const [messages, optedOut] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase.from("whatsapp_messages").select("id, wa_phone, direction, message, created_at").gt("created_at", since).order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to)
    ),
    // Blocked numbers can't be messaged either
    supabase.from("whatsapp_sessions").select("wa_phone").in("step", [...STOPPED_STEPS, ...BLOCKED_STEPS]),
  ]);
  if (optedOut.error) throw new Error(`opt-outs: ${optedOut.error.message}`);
  return { messages, optedOut: optedOut.data.map((r) => waKey(r.wa_phone)) };
}

async function loadTemplates() {
  try {
    return await approvedTemplates();
  } catch (err) {
    console.error("[mcp] templates", err);
    throw new ToolError("Couldn't load the templates from WhatsApp, so nothing was sent. Try again in a minute.");
  }
}

// Old leads from other countries were saved with only 10 digits, which would reach a stranger in India
async function isAbroad(phone: string) {
  if (!phone || isWaUser(phone)) return false;
  const { data, error } = await supabase.from("whatsapp_messages").select("wa_phone").like("wa_phone", `%${phone}`).limit(50);
  if (error) throw new ToolError("Nothing was done. Couldn't check this customer's number. Try again.");
  return data.length > 0 && !data.some((m) => waKey(m.wa_phone) === phone);
}

// The same checks and the same sending as the CRM inbox, plus limits of its own.
async function sendMessage({ phone, text = "", answers, image, template }: Send) {
  const refuse = async (res: Response) => { throw new ToolError(`Nothing was sent. ${(await res.json()).error}`); };
  const blocked = await sendBlocked(phone);
  if (blocked) await refuse(blocked);
  if (template) {
    if (await isAbroad(phone)) throw new ToolError("Nothing was sent. This customer's number is from another country: send it from the CRM inbox.");
    // Templates can cost money and reach people who didn't just write, so fewer of them
    if (await rateLimit(`mcp-template:${phone}`, 1, 600_000)) throw new ToolError("A template was just sent or tried for this customer. Use read_chat to see if it went out.");
    if (await rateLimit("mcp-template", 20, 3_600_000)) throw new ToolError("Nothing was sent. Claude can send at most 20 templates an hour.");
  }
  // One reply per customer message, so a repeated request can't send it twice. And an hourly
  // cap, in case someone turns Claude's "ask first" off.
  if (answers && (await rateLimit(`mcp-send:${answers}`, 1, 120_000))) throw new ToolError("A reply to this message was just sent or tried. Use read_chat to see if it went out.");
  if (await rateLimit("mcp-send", 60, 3_600_000)) throw new ToolError("Nothing was sent. Claude can send at most 60 messages an hour: save a draft instead.");
  let res: Response;
  try {
    res = template ? await sendTemplate(phone, template.name, template.language, template.values, template.links) : image ? await sendImage(phone, image, text) : await sendText(phone, text);
  } catch (err) {
    console.error("[mcp] send", err);
    throw new ToolError("It isn't clear whether the message went out. Ask the person to check the chat on WhatsApp before sending it again.");
  }
  if (!res.ok) await refuse(res);
  return (await res.json()).warning as string | undefined;
}
