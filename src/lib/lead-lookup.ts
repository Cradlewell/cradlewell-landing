import { supabase } from "@/lib/supabase-server";

// The lead a number belongs to: its main number first, then a second number noted on a
// family's lead (meta.altPhones). phones: the number as stored on leads (see waKey).
export async function leadByNumber<T>(phones: string[], columns: string): Promise<T | undefined> {
  const { data, error } = await supabase.from("leads").select(columns).in("phone", phones).order("created_at", { ascending: true }).limit(1);
  if (error) throw new Error(`lead lookup: ${error.message}`);
  if (data?.[0]) return data[0] as T;
  const alt = await supabase.from("leads").select(columns).contains("meta", { altPhones: [phones[0]] }).order("created_at", { ascending: true }).limit(1);
  if (alt.error) throw new Error(`lead lookup: ${alt.error.message}`);
  return alt.data?.[0] as T | undefined;
}
