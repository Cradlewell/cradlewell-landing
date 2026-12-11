import type { SupabaseClient } from "@supabase/supabase-js";

/* Tells open CRM tabs that someone saved something. One crm_settings row holds the time of the
   last save; every tab reads it with its WhatsApp check and reloads when it is newer than what
   it has. Each save also learns which save came before it, so the tab that made it can tell
   "only my own change" (nothing to load) from "someone else saved too". */

const ROW = "last-change";

type Db = Pick<SupabaseClient, "from">;
export type Change = { prev: number; at: number };

// Milliseconds; 0 when nothing was saved yet or it can't be read
export async function lastChange(db: Db): Promise<number> {
  const { data } = await db.from("crm_settings").select("updated_at").eq("id", ROW).maybeSingle();
  return data ? Date.parse(data.updated_at) : 0;
}

// Call after the save itself. Never fails the save: tabs also reload every 3 minutes.
export async function markChanged(db: Db): Promise<Change | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const cur = await db.from("crm_settings").select("updated_at").eq("id", ROW).maybeSingle();
    if (cur.error) break;
    const prev = cur.data ? Date.parse(cur.data.updated_at) : 0;
    const at = Math.max(Date.now(), prev + 1); // always later than the one before, whatever the server clocks say
    const updated_at = new Date(at).toISOString();
    if (cur.data) {
      // Only if nobody else saved in between; otherwise try again after theirs
      const upd = await db.from("crm_settings").update({ updated_at }).eq("id", ROW).eq("updated_at", cur.data.updated_at).select("id");
      if (upd.error) break;
      if (upd.data.length) return { prev, at };
    } else {
      const ins = await db.from("crm_settings").insert({ id: ROW, updated_at });
      if (!ins.error) return { prev, at };
      if (ins.error.code !== "23505") break; // 23505: someone else just made the row
    }
  }
  console.error("[crm] couldn't announce a change");
  return null;
}

// Saves nobody else's screen shows live: which chats were read, and saved Leads views
export const isQuiet = (o: { coll?: string; op?: string; id?: string; row?: Record<string, unknown>; meta?: { set?: Record<string, unknown>; unset?: string[] } }) =>
  (o.coll === "settings" && o.id !== "settings") ||
  (o.coll === "leads" && o.op === "patch" && !Object.keys(o.row ?? {}).length && !o.meta?.unset?.length && Object.keys(o.meta?.set ?? {}).every((k) => k === "inboxReadAt"));
