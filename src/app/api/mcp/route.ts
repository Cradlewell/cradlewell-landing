import { NextRequest, NextResponse } from "next/server";
import { supabase, fetchAllPages } from "@/lib/supabase-server";
import { CLAUDE_SAVED, loadCrmRows } from "@/lib/crm-rows";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { answer, keyMatches, MIN_KEY_LENGTH } from "@/lib/mcp-core";
import { INSTRUCTIONS, TOOLS, ToolError, toolNamed } from "@/lib/claude-tools";
import { pack, shapeCRM, uiFollowupToDb } from "@/components/crm-v2/data";
import { buildChats, EMPTY_WA, mergeWa, RECENT_MS } from "@/components/crm-v2/whatsapp-inbox";
import { waKey } from "@/lib/whatsapp-core";

/* ==========================================================================
   The Claude connector: https://www.cradlewell.com/api/mcp
   Add it in claude.ai under Customize → Connectors, sign-in method "API key",
   sent as "Authorization: Bearer". The key is CRM_MCP_KEY in Vercel; without it
   the connector is off. Changing the key cuts off whoever has the old one.
   What Claude may do is the list in src/lib/claude-tools.js.
   ========================================================================== */

type Row = Record<string, unknown>;
type Write = { lead: { id: string }; event?: Row; followup?: Row; meta?: Row };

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
    const { write, ...result } = tool.run(await loadCrm(!!tool.chats, now), args, now) as Row & { write?: Write };
    if (write) {
      try {
        await save(write);
      } finally {
        await announce(); // even after an error: part of it may be saved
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

const must = ({ error }: { error: { message: string } | null }, what: string) => {
  if (error) throw new Error(`${what}: ${error.message}`);
};

async function save({ lead, followup, meta, event }: Write) {
  if (followup) must(await supabase.from("followups").insert(uiFollowupToDb({ id: `fu-claude-${crypto.randomUUID()}`, ...followup })), "follow-up");
  if (meta) must(await supabase.rpc("merge_lead_meta", { p_id: lead.id, p_set: pack(meta), p_unset: [] }), "lead");
  if (event) await addEvent(lead.id, { id: `claude-${crypto.randomUUID()}`, ...event });
}

// Tells open CRM tabs to load the change: they read this time with every WhatsApp check.
// Best effort, since they also reload every 3 minutes.
async function announce() {
  const { error } = await supabase.from("crm_settings").upsert({ id: CLAUDE_SAVED, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) console.error("[mcp] announce", error);
}

// Adds one event to a lead's history. Saved only if nobody else changed it in between, so a
// teammate's entry made at the same moment is never lost.
async function addEvent(leadId: string, event: Row) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = await supabase.from("crm_timelines").select("events, updated_at").eq("lead_id", leadId).maybeSingle();
    must(cur, "history");
    const updated_at = new Date().toISOString();
    if (cur.data) {
      const events = [pack(event), ...((cur.data.events ?? []) as Row[])].slice(0, 600);
      const upd = await supabase.from("crm_timelines").update({ events, updated_at }).eq("lead_id", leadId).eq("updated_at", cur.data.updated_at).select("lead_id");
      must(upd, "history");
      if (upd.data?.length) return;
    } else {
      // No saved history yet: start it with what the CRM shows from the old activity log
      const seeded = (shapeCRM(await loadCrmRows()).seededTimelines as Record<string, Row[]>)[leadId] ?? [];
      const ins = await supabase.from("crm_timelines").insert({ lead_id: leadId, events: pack([event, ...seeded]), updated_at });
      if (!ins.error) return;
      if (ins.error.code !== "23505") must(ins, "history"); // 23505: someone started it just now, so add to theirs
    }
  }
  throw new Error("history: kept changing");
}
