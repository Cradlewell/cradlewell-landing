import { supabase } from "@/lib/supabase-server";
import { loadCrmRows } from "@/lib/crm-rows";
import { ToolError } from "@/lib/claude-tools";
import { pack, shapeCRM, uiFollowupToDb } from "@/components/crm-v2/data";

/* Saving to a lead from outside a CRM tab: the Claude connector and Cal.com bookings. */

export type Row = Record<string, unknown>;
export type Write = { lead: { id: string }; create?: Row; event?: Row | Row[]; done?: Row; followup?: Row; tasks?: Row[]; move?: { id: string; due: Date }; row?: Row; meta?: Row; consult?: Row };

const must = ({ error }: { error: { message: string } | null }, what: string) => {
  if (error) throw new Error(`${what}: ${error.message}`);
};

export async function save({ lead, create, done, followup, tasks = [], move, row, meta, consult, event }: Write) {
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
  if (consult) must(await supabase.from("crm_consults").upsert({ id: consult.id, lead_id: lead.id, data: pack(consult), updated_at: new Date().toISOString() }), "consult");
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
