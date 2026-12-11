import { supabase, fetchAllPages } from "@/lib/supabase-server";

type Row = Record<string, unknown>;

// crm_settings row whose updated_at is when Claude last saved something
export const CLAUDE_SAVED = "claude-saved";

async function all(table: string, order = "id") {
  return fetchAllPages<Row>((from, to) =>
    supabase.from(table).select("*").order(order, { ascending: true }).range(from, to)
  );
}

// Every collection the CRM needs, as raw rows (shapeCRM in crm-v2/data.js turns them into what it shows)
export async function loadCrmRows() {
  const [leads, followups, closures, activity, consults, timelines, settings] = await Promise.all([
    all("leads"),
    all("followups"),
    all("closures"),
    all("activity_logs"),
    all("crm_consults"),
    all("crm_timelines", "lead_id"),
    all("crm_settings"),
  ]);
  return { leads, followups, closures, activity, consults, timelines, settings };
}
