import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabase, fetchAllPages } from "@/lib/supabase-server";
import { currentUser, requireAuth } from "@/lib/auth-guard";
import { markChanged } from "@/lib/crm-changes";

/* ==========================================================================
   Paid customers: purchases, services, bookings and payments (signed-in team only).
   GET  → every row the Paid customers page needs; the browser works out use,
          balances and statuses from them (src/components/crm-v2/customers.js).
   POST → one action at a time. Money and booking limits are enforced in the
          database (migrations/customer-services.sql), and every id comes from
          the browser, so a retried request never records anything twice.
   ========================================================================== */

type Row = Record<string, unknown>;

const id = z.string().min(1).max(120);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date");
const text = (max: number) => z.string().trim().max(max);
const money = z.number().finite().min(0).max(100_000_000);

const Payment = z.object({
  id, amount: z.number().finite().min(-100_000_000).max(100_000_000).refine((n) => n !== 0),
  method: text(40).nullish(), reference: text(120).nullish(), paid_at: day, notes: text(1000).nullish(),
});
const ServiceFields = z.object({
  name: text(120).min(1),
  professional: text(120).nullish(), shift: z.enum(["Day", "Night", "24 hrs"]).nullish(), shift_time: text(60).nullish(),
  quantity: z.number().int().min(1).max(2000),
  start_date: day.nullish(), end_date: day.nullish(), valid_until: day.nullish(),
  sundays_off: z.boolean(), notes: text(1000).nullish(),
});
const NewService = ServiceFields.extend({ id, catalog_id: id, price: money, discount: money });
const ServicePatch = ServiceFields.extend({
  done_before: z.number().int().min(0).max(2000), missed: z.number().int().min(0).max(2000),
  state: z.enum(["open", "hold", "completed", "cancelled"]), hold_since: day.nullable(),
}).partial();

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("purchase"), purchase: z.object({ id, lead_id: id, notes: text(1000).nullish(), services: z.array(NewService).min(1).max(20), payment: Payment.nullish() }) }),
  z.object({ action: z.literal("payment"), payment: Payment.extend({ closure_id: id }) }),
  // base: an older purchase read from its sale record has no service row yet; the first edit saves one
  z.object({ action: z.literal("service"), id, patch: ServicePatch, base: ServiceFields.extend({ closure_id: id, catalog_id: id }).nullish() }),
  z.object({ action: z.literal("booking"), booking: z.object({ id, service_id: id, professional: text(120).nullish(), start_at: z.iso.datetime(), duration: z.number().int().min(5).max(1440), mode: text(40).nullish(), status: z.enum(["scheduled", "completed", "no_show", "cancelled"]), notes: text(1000).nullish() }) }),
  z.object({ action: z.literal("order"), id, value: money.positive().optional(), refund_due: money.optional(), clear_balance: z.boolean().optional() }),
  z.object({ action: z.literal("rules"), rules: z.object({ auto: z.boolean(), nursingDays: z.number().int().min(0).max(60), sessionsLeft: z.number().int().min(0).max(20), notStartedDays: z.number().int().min(0).max(60), deliveryDays: z.number().int().min(0).max(120), feedbackDays: z.number().int().min(0).max(90) }) }),
]);

const all = (table: string, order = "id") =>
  fetchAllPages<Row>((from, to) => supabase.from(table).select("*").order(order, { ascending: true }).range(from, to));

export async function GET(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  try {
    const [closures, services, bookings, payments, catalog, staff, rules] = await Promise.all([
      fetchAllPages<Row>((from, to) => supabase.from("closures").select("id, lead_id, order_no, final_package, final_amount, discount, advance_received, balance, refund_due, closure_date, notes").eq("type", "Won").order("id", { ascending: true }).range(from, to)),
      all("crm_services"),
      all("crm_bookings"),
      all("crm_payments"),
      all("crm_service_catalog", "sort"),
      fetchAllPages<Row>((from, to) => supabase.from("ops_staff").select("id, name, role").order("name", { ascending: true }).range(from, to)),
      supabase.from("crm_settings").select("data").eq("id", "customer-rules").maybeSingle(),
    ]);
    if (rules.error) throw new Error(rules.error.message);
    return NextResponse.json({ closures, services, bookings, payments, catalog, staff, rules: rules.data?.data ?? null });
  } catch (err) {
    console.error("[crm/customers GET]", err);
    return NextResponse.json({ error: "Couldn't load customer purchases." }, { status: 500 });
  }
}

// "cx:" marks the messages the database functions write for the person using the CRM
class UserError extends Error {}
function check(error: { message: string } | null) {
  if (!error) return;
  if (error.message.startsWith("cx:")) throw new UserError(error.message.slice(3));
  throw new Error(error.message);
}

export async function POST(req: NextRequest) {
  const authErr = await requireAuth(req);
  if (authErr) return authErr;
  const parsed = Action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json({ error: `Check the ${String(issue?.path.at(-1) ?? "form").replace(/_/g, " ")} and try again.` }, { status: 400 });
  }
  const a = parsed.data;
  const by = currentUser(req);
  const now = new Date().toISOString();
  try {
    switch (a.action) {
      case "purchase":
        if (a.purchase.services.some((s) => s.discount > s.price)) throw new UserError("A discount can't be more than the price.");
        check((await supabase.rpc("crm_create_purchase", { p: a.purchase, p_by: by })).error);
        break;
      case "payment":
        check((await supabase.rpc("crm_record_payment", { p: a.payment, p_by: by })).error);
        break;
      case "booking":
        check((await supabase.rpc("crm_save_booking", { p: a.booking, p_by: by })).error);
        break;
      case "service": {
        if (a.base) {
          const { data: c, error } = await supabase.from("closures").select("id, lead_id, final_amount").eq("id", a.base.closure_id).eq("type", "Won").maybeSingle();
          check(error);
          if (!c) throw new UserError("This order no longer exists.");
          const { data: k, error: kErr } = await supabase.from("crm_service_catalog").select("kind").eq("id", a.base.catalog_id).maybeSingle();
          check(kErr);
          if (!k) throw new UserError("Unknown service.");
          // Only the first edit inserts; if someone else just did, the update below applies to theirs
          check((await supabase.from("crm_services").upsert(
            { ...a.base, id: a.id, lead_id: c.lead_id, kind: k.kind, price: c.final_amount ?? 0, created_by: by },
            { onConflict: "id", ignoreDuplicates: true }
          )).error);
        }
        const { data, error } = await supabase.from("crm_services").update({ ...a.patch, updated_at: now }).eq("id", a.id).select("id");
        check(error);
        if (!data?.length) throw new UserError("This service no longer exists.");
        break;
      }
      case "order": {
        const { data: c, error } = await supabase.from("closures").select("final_amount, advance_received").eq("id", a.id).eq("type", "Won").maybeSingle();
        check(error);
        if (!c) throw new UserError("This order no longer exists.");
        const paid = Number(c.advance_received ?? 0);
        const patch: Row = {};
        if (a.value !== undefined) {
          if (c.final_amount != null) throw new UserError("This order already has a value.");
          if (a.value < paid) throw new UserError("The order value can't be less than what's been paid.");
          Object.assign(patch, { final_amount: a.value, balance: a.value - paid, payment_status: a.value === paid ? "Paid" : paid > 0 ? "Partial" : "Pending" });
        }
        if (a.refund_due !== undefined) {
          if (a.refund_due > paid) throw new UserError("The refund can't be more than the customer has paid.");
          patch.refund_due = a.refund_due;
        }
        if (a.clear_balance) patch.balance = 0;
        if (Object.keys(patch).length) check((await supabase.from("closures").update(patch).eq("id", a.id)).error);
        break;
      }
      case "rules":
        check((await supabase.from("crm_settings").upsert({ id: "customer-rules", data: a.rules, updated_at: now }, { onConflict: "id" })).error);
        break;
    }
    return NextResponse.json({ ok: true, change: await markChanged(supabase) });
  } catch (err) {
    if (err instanceof UserError) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error(`[crm/customers POST] ${a.action}`, err);
    return NextResponse.json({ error: "Couldn't save that. Nothing was changed; try again." }, { status: 500 });
  }
}
