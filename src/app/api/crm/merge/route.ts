import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase-server";
import { currentUser, requireAuth } from "@/lib/auth-guard";
import { loadCrmRows } from "@/lib/crm-rows";
import { markChanged } from "@/lib/crm-changes";
import { toWaNumber } from "@/lib/whatsapp-core";
import { pack, shapeCRM } from "@/components/crm-v2/data";
import { keepFirst, mergePatch } from "@/components/crm-v2/merge-leads";
import { waKey } from "@/components/crm-v2/whatsapp-inbox";

/* Merge button (signed-in team only): POST { keep, gone } makes two leads of one family into one.
   What the kept lead looks like is worked out in crm-v2/merge-leads.js; the database then moves
   every record in one step (migrations/merge-leads.sql), so a failure changes nothing. */

const Body = z.object({ keep: z.string().min(1).max(120), gone: z.string().min(1).max(120) });

async function wroteFrom(phone: string) {
  const key = waKey(phone);
  const { data, error } = await supabase.from("whatsapp_messages").select("id").in("wa_phone", [toWaNumber(key), key]).eq("direction", "inbound").limit(1);
  if (error) throw new Error(error.message);
  return data.length > 0;
}

export async function POST(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.keep === parsed.data.gone) return NextResponse.json({ error: "Pick two different leads." }, { status: 400 });
  const stop = (error: string) => NextResponse.json({ error }, { status: 409 });
  try {
    const rows = await loadCrmRows();
    const crm = shapeCRM(rows);
    const find = (id: string) => ({ lead: crm.leads.find((l: { id: string }) => l.id === id), row: rows.leads.find((r) => r.id === id) });
    const keep = find(parsed.data.keep);
    const gone = find(parsed.data.gone);
    if (!keep.lead || !keep.row || !gone.lead || !gone.row) return stop("One of these leads was just removed. Nothing was changed.");
    if (!keep.lead.phone || !gone.lead.phone) return stop("Both leads need a phone number before they can be merged.");
    if (keepFirst(keep.lead, gone.lead)[0] !== keep.lead) return stop("One of these leads just changed stage. Close this and try again.");

    const [keepChats, goneChats] = await Promise.all([wroteFrom(keep.lead.phone), wroteFrom(gone.lead.phone)]);
    const { row, meta } = mergePatch(keep.lead, gone.lead, { keepChats, goneChats });
    // Copied as stored: working the day out again here could shift it, the server isn't on India time
    if ("care_start_date" in row) row.care_start_date = gone.row.care_start_date;
    const seeded = crm.seededTimelines as Record<string, unknown>;
    const g = gone.lead;
    const { error } = await supabase.rpc("crm_merge_leads", {
      p_keep: keep.lead.id, p_gone: g.id,
      p_keep_phone: keep.row.phone, p_gone_phone: gone.row.phone, p_gone_meta: gone.row.meta ?? {},
      p_row: row, p_set: meta.set, p_unset: meta.unset,
      p_keep_events: pack(seeded[keep.lead.id] ?? []), p_gone_events: pack(seeded[g.id] ?? []),
      p_note: pack({ id: `merge-${g.id}`, type: "note", by: "You", at: new Date(), text: `Merged with ${g.customerId}: ${g.name}, from ${g.source}, stage ${g.stage}.` }),
      p_by: currentUser(req),
    });
    if (error?.message.startsWith("cx:")) return stop(error.message.slice(3));
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, change: await markChanged(supabase) });
  } catch (err) {
    console.error("[crm/merge]", err);
    return NextResponse.json({ error: "Couldn't merge them. Nothing was changed; try again." }, { status: 500 });
  }
}
