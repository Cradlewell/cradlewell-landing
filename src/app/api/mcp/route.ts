import { NextRequest, NextResponse } from "next/server";
import { supabase, fetchAllPages } from "@/lib/supabase-server";
import { loadCrmRows } from "@/lib/crm-rows";
import { markChanged } from "@/lib/crm-changes";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { answer, keyMatches, MIN_KEY_LENGTH } from "@/lib/mcp-core";
import { INSTRUCTIONS, TOOLS, ToolError, toolNamed } from "@/lib/claude-tools";
import { pack, shapeCRM, uiFollowupToDb } from "@/components/crm-v2/data";
import { buildChats, EMPTY_WA, mergeWa, RECENT_MS } from "@/components/crm-v2/whatsapp-inbox";
import { isWaUser, waKey } from "@/lib/whatsapp-core";
import { approvedTemplates, sendBlocked, sendImage, sendTemplate, sendText } from "@/lib/whatsapp-send";

/* ==========================================================================
   The Claude connector: https://www.cradlewell.com/api/mcp
   Add it in claude.ai under Customize → Connectors, sign-in method "API key",
   sent as "Authorization: Bearer". The key is CRM_MCP_KEY in Vercel; without it
   the connector is off. Changing the key cuts off whoever has the old one.
   What Claude may do is the list in src/lib/claude-tools.js.
   ========================================================================== */

type Row = Record<string, unknown>;
type Write = { lead: { id: string }; create?: Row; event?: Row | Row[]; done?: Row; followup?: Row; tasks?: Row[]; move?: { id: string; due: Date }; row?: Row; meta?: Row; send?: Send };
type Send = { phone: string; text?: string; answers?: string; image?: string; template?: { name: string; language: string; values: unknown[]; links: unknown[] } };
type Result = Row & { write?: Write };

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
    const crm = { ...(await loadCrm(!!tool.chats, now)), templates: tool.templates ? await loadTemplates() : [] };
    let done = tool.run(crm, args, now) as Result;
    // Changing the lead itself: check against it as it is right now, so what a teammate just did is kept
    if (done.write?.row) {
      const { id } = done.write.lead;
      const fresh = await loadLead(id);
      done = tool.run({ ...crm, leads: crm.leads.flatMap((l: { id: string }) => (l.id === id ? fresh : [l])) }, args, now) as Result;
    }
    const { write, ...result } = done;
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
    if (err instanceof ToolError) return say(err.message, true);
    console.error(`[mcp] ${name}`, err);
    return say("The CRM had a problem. If you were saving something, part of it may be saved: check the lead before trying again.", true);
  }
}

// shortcut: reads every lead on each call, as the CRM does when it opens; query only what a
// tool needs once there are many thousands of leads.
async function loadCrm(withChats: boolean, now: Date) {
  const [rows, wa] = await Promise.all([loadCrmRows(), withChats ? loadWa(now) : null]);
  const crm = shapeCRM(rows);
  return { ...crm, chats: wa ? buildChats({ wa: mergeWa(EMPTY_WA, wa, now), leads: crm.leads, now }) : [] };
}

async function loadLead(id: string) {
  const { data, error } = await supabase.from("leads").select("*").eq("id", id);
  if (error) throw new Error(`lead: ${error.message}`);
  return shapeCRM({ leads: data }).leads;
}

async function loadWa(now: Date) {
  const since = new Date(now.getTime() - RECENT_MS).toISOString();
  const [messages, optedOut] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase.from("whatsapp_messages").select("id, wa_phone, direction, message, created_at").gt("created_at", since).order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to)
    ),
    supabase.from("whatsapp_sessions").select("wa_phone").eq("step", "opted_out"),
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

// The same checks and the same sending as the CRM inbox, plus limits of its own.
async function sendMessage({ phone, text = "", answers, image, template }: Send) {
  const refuse = async (res: Response) => { throw new ToolError(`Nothing was sent. ${(await res.json()).error}`); };
  const blocked = await sendBlocked(phone);
  if (blocked) await refuse(blocked);
  if (template) {
    // Old leads from other countries were saved with only 10 digits, which would reach a stranger in India
    if (!isWaUser(phone)) {
      const { data, error } = await supabase.from("whatsapp_messages").select("wa_phone").like("wa_phone", `%${phone}`).limit(50);
      if (error) throw new ToolError("Nothing was sent. Couldn't check this customer's number. Try again.");
      if (data.length && !data.some((m) => waKey(m.wa_phone) === phone)) throw new ToolError("Nothing was sent. This customer's number is from another country: send it from the CRM inbox.");
    }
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

const must = ({ error }: { error: { message: string } | null }, what: string) => {
  if (error) throw new Error(`${what}: ${error.message}`);
};

async function save({ lead, create, done, followup, tasks = [], move, row, meta, event }: Write) {
  if (create) {
    const ins = await supabase.from("leads").insert(pack(create));
    if (ins.error?.code === "23505") throw new ToolError("A lead with that number was just added. Use find_leads to see it.");
    must(ins, "new lead");
  }
  if (done) {
    // Only while it's still open, so a teammate's own outcome is never replaced
    const upd = await supabase.from("followups").update(uiFollowupToDb(done)).eq("id", done.id).not("completed", "is", true).select("id");
    must(upd, "follow-up");
    if (!upd.data?.length) throw new ToolError("That follow-up was just completed or removed by someone else. Nothing was changed.");
  }
  if (move) {
    // Only while it's still open: a teammate may have just finished it
    const upd = await supabase.from("followups").update({ due_at: move.due.toISOString() }).eq("id", move.id).not("completed", "is", true).select("id");
    must(upd, "follow-up");
    if (!upd.data?.length) throw new ToolError("That follow-up was just completed or removed, so it was not moved.");
  }
  if (row) must(await supabase.from("leads").update(row).eq("id", lead.id), "lead");
  // Upsert: the next step after an outcome can be a follow-up that already exists, moved
  if (followup) must(await supabase.from("followups").upsert(uiFollowupToDb({ id: `fu-claude-${crypto.randomUUID()}`, ...followup })), "follow-up");
  for (const t of tasks) {
    // A follow-up a teammate just finished stays finished, not cancelled
    if (t.status === "cancelled") must(await supabase.from("followups").update(uiFollowupToDb(t)).eq("id", t.id).not("completed", "is", true), "follow-up");
    else must(await supabase.from("followups").upsert(uiFollowupToDb(t)), "follow-up");
  }
  if (meta) must(await supabase.rpc("merge_lead_meta", { p_id: lead.id, p_set: pack(meta), p_unset: [] }), "lead");
  if (event) await addEvents(lead.id, [event].flat().map((e) => ({ id: `claude-${crypto.randomUUID()}`, ...e })));
}

// Adds to a lead's history. Saved only if nobody else changed it in between, so a
// teammate's entry made at the same moment is never lost.
async function addEvents(leadId: string, added: Row[]) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = await supabase.from("crm_timelines").select("events, updated_at").eq("lead_id", leadId).maybeSingle();
    must(cur, "history");
    const updated_at = new Date().toISOString();
    if (cur.data) {
      const events = [...(pack(added) as Row[]), ...((cur.data.events ?? []) as Row[])].slice(0, 600);
      const upd = await supabase.from("crm_timelines").update({ events, updated_at }).eq("lead_id", leadId).eq("updated_at", cur.data.updated_at).select("lead_id");
      must(upd, "history");
      if (upd.data?.length) return;
    } else {
      // No saved history yet: start it with what the CRM shows from the old activity log
      const seeded = (shapeCRM(await loadCrmRows()).seededTimelines as Record<string, Row[]>)[leadId] ?? [];
      const ins = await supabase.from("crm_timelines").insert({ lead_id: leadId, events: pack([...added, ...seeded]), updated_at });
      if (!ins.error) return;
      if (ins.error.code !== "23505") must(ins, "history"); // 23505: someone started it just now, so add to theirs
    }
  }
  throw new Error("history: kept changing");
}
