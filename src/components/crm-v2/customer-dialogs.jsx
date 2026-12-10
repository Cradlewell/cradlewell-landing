"use client";
/* Paid customers: the forms (add purchase, payments, services, bookings, follow-ups)
   and the small pieces they share with the page in ./PaidCustomers.jsx. */
import React, { useMemo, useState } from "react";
import { Activity, Baby, Brain, Check, ClipboardList, HandHeart, HeartHandshake, HeartPulse, Music, Salad, Search, Stethoscope, X } from "lucide-react";
import { Avatar, Field, Modal, PAYMENT_METHODS, SToggle, SecondaryButton, fmtINR, inputCls, uid } from "./CradlewellCRM";
import { fmtIstWhen, fromIstInput, toIstInput, tomorrowAt } from "./myday";
import { countServiceDays, extendBy, lastServiceDay, matchesSearch, ymdIst } from "./customers";

/* ---------- Shared pieces ---------- */

const ICONS = { nursing: HeartPulse, japa: HandHeart, yoga: Activity, nutrition: Salad, wellness: Brain, garbha: Music, labour: ClipboardList, lactation: Baby, physio: Stethoscope, other: HeartHandshake };
export function ServiceIcon({ id, className = "h-4 w-4" }) {
  const Icon = ICONS[id] || HeartHandshake;
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />;
}

export const Primary = ({ className = "", small, ...props }) => (
  <button type="button" {...props} className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-brand font-medium text-white transition-colors duration-150 hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-40 ${small ? "h-7 px-2.5 text-small" : "h-8 px-3 text-body"} ${className}`} />
);
export const Small = ({ className = "", ...props }) => (
  <button type="button" {...props} className={`inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-line-control bg-white px-2.5 text-small font-medium text-ink-2 transition-colors duration-150 hover:border-line-strong hover:bg-surface-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 ${className}`} />
);
export const IconButton = ({ label, className = "", ...props }) => (
  <button type="button" title={label} aria-label={label} {...props} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors duration-150 hover:bg-surface-active hover:text-ink ${className}`} />
);

export const TONE = { green: "bg-emerald-50 text-emerald-800", brand: "bg-brand-tint text-brand-strong", amber: "bg-amber-50 text-amber-800", grey: "bg-surface-active text-ink-3" };
const STATUS_TONE = { Active: "green", Completed: "green", Upcoming: "brand", "On hold": "amber", "Fully paid": "green", "Partially paid": "amber", "Not paid": "amber", "Refund pending": "amber" };
export const Pill = ({ tone, children }) => <span className={`inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 text-caption font-medium ${TONE[tone] || TONE.grey}`}>{children}</span>;
export const StatusPill = ({ status, label }) => <Pill tone={/^(Expired|Dates needed)/.test(label || "") ? "amber" : STATUS_TONE[status]}>{label || status}</Pill>;
export const Dash = () => <span className="text-ink-faint">—</span>;

export const num = (v) => Number(v) || 0;
export const count = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"}`;
export function fmtDay(ymd, now = new Date()) {
  if (!ymd) return "—";
  const otherYear = ymd.slice(0, 4) !== ymdIst(now).slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short", ...(otherYear ? { year: "numeric" } : {}) }).format(new Date(`${ymd}T00:00:00Z`));
}

export function Empty({ icon: Icon = ClipboardList, title, children, action }) {
  return (
    <div className="flex flex-col items-center rounded-[10px] border border-dashed border-line-strong px-6 py-12 text-center">
      <Icon className="h-5 w-5 text-ink-4" strokeWidth={1.75} aria-hidden="true" />
      <div className="mt-2 text-body font-medium text-ink">{title}</div>
      {children && <div className="mt-1 max-w-[44ch] text-small text-ink-4">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const ErrorNote = ({ children }) => (children ? <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-small text-red-800">{children}</div> : null);
const Hint = ({ error, children }) => (error ? <span className="mt-1 block text-small leading-4 text-red-700">{error}</span> : children ? <span className="mt-1 block text-small leading-4 text-ink-4">{children}</span> : null);
const CheckRow = ({ checked, onChange, children, className = "" }) => (
  <label className={`flex cursor-pointer items-start gap-2 text-body text-ink-2 ${className}`}><input type="checkbox" className="mt-[3px] shrink-0" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>
);
const Pair = ({ children }) => <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2">{children}</div>;

// A form in a dialog that saves to the server: busy while saving, and the server's reason if it can't.
function FormDialog({ title, width = 480, onClose, onSave, save = "Save", problem, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const wrong = problem?.();
    if (wrong) return setError(wrong);
    setBusy(true);
    setError(null);
    try {
      await onSave();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Modal title={title} width={width} onClose={busy ? null : onClose}>
      <form onSubmit={submit} noValidate aria-busy={busy}>
        <div className="max-h-[calc(88vh-8rem)] space-y-4 overflow-y-auto p-5">
          {children}
          <ErrorNote>{error}</ErrorNote>
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <SecondaryButton type="button" onClick={onClose} disabled={busy}>Cancel</SecondaryButton>
          <Primary type="submit" disabled={busy}>{busy ? "Saving…" : save}</Primary>
        </div>
      </form>
    </Modal>
  );
}
const Notice = ({ title, children, onClose }) => (
  <Modal title={title} onClose={onClose} width={400}>
    <div className="p-5 text-body text-ink-3">{children}</div>
    <div className="flex justify-end px-5 pb-5"><SecondaryButton onClick={onClose}>OK</SecondaryButton></div>
  </Modal>
);

/* ---------- Payments ---------- */

const newPayment = (amount = "") => ({ id: `pay-${uid()}`, amount: amount ? String(amount) : "", method: "UPI", reference: "", paid_at: ymdIst(new Date()), notes: "" });
const paymentRow = (p, sign = 1) => ({ id: p.id, amount: sign * num(p.amount), method: p.method, reference: p.reference, paid_at: p.paid_at, notes: p.notes });

function paymentProblems(p, { max, required }) {
  const e = {};
  const amount = num(p.amount);
  if (!amount) { if (required) e.amount = "Enter the amount."; }
  else if (amount < 0) e.amount = "Enter an amount above zero.";
  else if (max != null && amount > max) e.amount = `That's more than ${fmtINR(max)}.`;
  if (amount && !p.paid_at) e.paid_at = "Choose the date.";
  if (p.paid_at > ymdIst(new Date())) e.paid_at = "The date can't be in the future.";
  return e;
}

function PaymentFields({ p, set, errors, label = "Payment amount (₹)", children }) {
  return (
    <Pair>
      <Field label={label} required><input type="number" inputMode="decimal" min="0" value={p.amount} aria-invalid={!!errors.amount} onChange={(e) => set({ amount: e.target.value })} className={`${inputCls} tabular-nums`} /><Hint error={errors.amount}>{children}</Hint></Field>
      <Field label="Payment date" required><input type="date" max={ymdIst(new Date())} value={p.paid_at} aria-invalid={!!errors.paid_at} onChange={(e) => set({ paid_at: e.target.value })} className={inputCls} /><Hint error={errors.paid_at} /></Field>
      <Field label="Payment method"><select value={p.method} onChange={(e) => set({ method: e.target.value })} className={inputCls}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Transaction reference"><input value={p.reference} maxLength={120} onChange={(e) => set({ reference: e.target.value })} placeholder="UTR or receipt number" className={inputCls} /></Field>
      <Field label="Payment notes" className="sm:col-span-2"><input value={p.notes} maxLength={1000} onChange={(e) => set({ notes: e.target.value })} className={inputCls} /></Field>
    </Pair>
  );
}

export function PaymentDialog({ c, refund, orderId, act, onClose, onDone }) {
  const orders = c.purchases.filter((p) => (refund ? p.paid > 0 : p.due > 0));
  const suggest = (p) => (refund ? p?.refundDue : p?.due) || "";
  const [order, setOrder] = useState(() => (orders.find((p) => p.id === orderId) || orders[0])?.id);
  const p = orders.find((x) => x.id === order);
  const [pay, setPay] = useState(() => newPayment(suggest(p)));
  const [tried, setTried] = useState(false);
  if (!p)
    return (
      <Notice title={refund ? "Record a refund" : "Record payment"} onClose={onClose}>
        {refund ? "There's no payment to refund." : c.purchases.some((x) => !x.known) ? "This order has no value yet. Set it under Payments, then record the payment." : "Nothing is outstanding. To record money for a new service, add a purchase."}
      </Notice>
    );
  const errors = paymentProblems(pay, { max: refund ? p.paid : p.due, required: true });
  const pickOrder = (id) => {
    setOrder(id);
    setPay((x) => ({ ...x, amount: String(suggest(orders.find((o) => o.id === id))) }));
  };
  return (
    <FormDialog
      title={`${refund ? "Record a refund" : "Record payment"} · ${c.lead.name}`} onClose={onClose} save={refund ? "Record refund" : "Record payment"}
      problem={() => { setTried(true); return Object.values(errors)[0] || null; }}
      onSave={async () => onDone(await act({ action: "payment", payment: { ...paymentRow(pay, refund ? -1 : 1), closure_id: p.id } }), { amount: pay.amount, refund, orderNo: p.orderNo })}
    >
      {orders.length > 1 && <Field label="Order"><select value={p.id} onChange={(e) => pickOrder(e.target.value)} className={inputCls}>{orders.map((o) => <option key={o.id} value={o.id}>{o.orderNo} · {o.name || "Order"} · {refund ? `${fmtINR(o.paid)} paid` : `${fmtINR(o.due)} due`}</option>)}</select></Field>}
      <PaymentFields p={pay} set={(x) => setPay((o) => ({ ...o, ...x }))} errors={tried ? errors : {}} label={refund ? "Refund amount (₹)" : undefined}>{p.orderNo} · {refund ? `${fmtINR(p.paid)} paid` : `${fmtINR(p.due)} outstanding`}</PaymentFields>
    </FormDialog>
  );
}

export function OrderValueDialog({ p, act, onClose, onDone }) {
  const [v, setV] = useState("");
  return (
    <FormDialog title={`Order value · ${p.orderNo}`} width={400} onClose={onClose} problem={() => (num(v) > 0 && num(v) >= p.paid ? null : p.paid ? `Enter at least ${fmtINR(p.paid)}, the amount already paid.` : "Enter the order value.")} onSave={async () => onDone(await act({ action: "order", id: p.id, value: num(v) }), "Order value saved")}>
      <Field label="Agreed amount (₹)" required><input autoFocus type="number" min="1" value={v} onChange={(e) => setV(e.target.value)} className={inputCls} /><Hint>No amount was recorded with this sale</Hint></Field>
    </FormDialog>
  );
}

/* ---------- Add purchase ---------- */

const TIMINGS = { Day: ["9 AM – 5 PM", "8 AM – 4 PM", "10 AM – 6 PM", "8 AM – 8 PM"], Night: ["9 PM – 6 AM", "8 PM – 8 AM"], "24 hrs": ["24 hours"] };
const shiftName = (s) => (s === "24 hrs" ? "24 Hours" : s);
const ShiftSelect = (props) => <select {...props} className={inputCls}>{Object.keys(TIMINGS).map((x) => <option key={x} value={x}>{shiftName(x)}</option>)}</select>;
const STEPS = ["Customer", "Services", "Configure", "Summary", "Payment"];

const nursingName = (k, shift) => (k.id === "nursing" ? `${shift === "24 hrs" ? "24-Hour" : shift} Nursing Care` : `${k.name} · ${shiftName(shift)}`);
const expertName = (k, stage) => ({ yoga: stage === "P" ? "Prenatal Yoga" : "Postnatal Yoga", lactation: stage === "P" ? "Lactation Preparation" : "Lactation Consultation" })[k.id] || k.name;
const titleOf = (s) => (s.kind === "nursing" ? nursingName(s.k, s.shift) : s.name || s.k.name);
const newService = (k, stage, over = {}) => ({
  id: `svc-${uid()}`, catalog_id: k.id, kind: k.kind, k, professional: "", price: "", discount: "", sundays_off: false,
  ...(k.kind === "nursing" ? { shift: "Day", shift_time: TIMINGS.Day[0], start_date: ymdIst(new Date()), quantity: "30" } : { name: expertName(k, stage), quantity: "", perSession: true, valid_until: "" }),
  ...over,
});
const priceOf = (s) => (s.perSession ? num(s.price) * num(s.quantity) : num(s.price));
const wholeBetween = (v, min, max) => Number.isInteger(num(v)) && num(v) >= min && num(v) <= max;
const endOf = (s) => (wholeBetween(s.quantity, 1, 2000) ? lastServiceDay(s.start_date, num(s.quantity), s.sundays_off) : null);

function serviceProblems(s) {
  const e = {};
  if (!wholeBetween(s.quantity, 1, 2000)) e.quantity = s.kind === "nursing" ? "Enter the number of service days." : "Enter the number of sessions.";
  if (s.price === "" || num(s.price) < 0) e.price = "Enter a price (0 if it's free).";
  if (num(s.discount) < 0 || num(s.discount) > priceOf(s)) e.discount = "The discount can't be more than the price.";
  if (s.kind === "nursing" && !s.start_date) e.start_date = "Choose the first service day.";
  if (s.kind === "expert" && !s.name.trim()) e.name = "Name this service.";
  return e;
}

function ServiceForm({ s, set, tried, onRemove }) {
  const err = tried ? serviceProblems(s) : {};
  const field = (key, label, extra) => (
    <Field label={label} required={key !== "discount"}><input type="number" inputMode="decimal" min="0" value={s[key]} aria-invalid={!!err[key]} onChange={(e) => set({ [key]: e.target.value })} className={`${inputCls} tabular-nums`} {...extra} /><Hint error={err[key]} /></Field>
  );
  return (
    <fieldset className="min-w-0 rounded-[10px] border border-line-control p-4">
      <legend className="sr-only">{titleOf(s)}</legend>
      <div className="mb-3 flex items-center gap-2">
        <ServiceIcon id={s.catalog_id} className="h-4 w-4 text-brand" />
        <span className="min-w-0 flex-1 truncate text-body-lg font-medium">{titleOf(s)}</span>
        <span className="text-body font-medium tabular-nums">{fmtINR(priceOf(s) - num(s.discount))}</span>
        {onRemove && <IconButton label={`Remove ${titleOf(s)}`} onClick={onRemove}><X className="h-4 w-4" /></IconButton>}
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
        {s.kind === "nursing" ? (
          <>
            <Field label="Shift" required><ShiftSelect value={s.shift} onChange={(e) => set({ shift: e.target.value, shift_time: TIMINGS[e.target.value][0] })} /></Field>
            <Field label="Shift timings"><input list={`cx-t-${s.id}`} value={s.shift_time} maxLength={60} onChange={(e) => set({ shift_time: e.target.value })} className={inputCls} /><datalist id={`cx-t-${s.id}`}>{TIMINGS[s.shift].map((t) => <option key={t} value={t} />)}</datalist></Field>
            <Field label="Assigned nurse"><input list="cx-staff" value={s.professional} maxLength={120} placeholder="Assign later" onChange={(e) => set({ professional: e.target.value })} className={inputCls} /></Field>
            <Field label="Start date" required><input type="date" value={s.start_date} aria-invalid={!!err.start_date} onChange={(e) => set({ start_date: e.target.value })} className={inputCls} /><Hint error={err.start_date} /></Field>
            {field("quantity", "Service days", { step: 1, inputMode: "numeric" })}
            <Field label="End date"><input type="date" min={s.start_date} value={endOf(s) || ""} onChange={(e) => e.target.value >= s.start_date && set({ quantity: String(countServiceDays(s.start_date, e.target.value, s.sundays_off)) })} className={inputCls} /></Field>
            <CheckRow className="col-span-2 sm:col-span-3" checked={s.sundays_off} onChange={(v) => set({ sundays_off: v })}>No service on Sundays</CheckRow>
          </>
        ) : (
          <>
            <Field label="Service name" required><input value={s.name} maxLength={120} aria-invalid={!!err.name} onChange={(e) => set({ name: e.target.value })} className={inputCls} /><Hint error={err.name} /></Field>
            {field("quantity", "Number of sessions", { step: 1, inputMode: "numeric" })}
            <Field label="Assigned expert"><input value={s.professional} maxLength={120} placeholder="Assign later" onChange={(e) => set({ professional: e.target.value })} className={inputCls} /></Field>
            <Field label="Priced"><select value={s.perSession ? "session" : "package"} onChange={(e) => set({ perSession: e.target.value === "session" })} className={inputCls}><option value="session">Per session</option><option value="package">As a package</option></select></Field>
          </>
        )}
        {field("price", s.kind === "expert" ? (s.perSession ? "Price per session (₹)" : "Package price (₹)") : "Price (₹)")}
        {field("discount", "Discount (₹)", { placeholder: "0" })}
        {s.kind === "expert" && <Field label="Valid until"><input type="date" min={ymdIst(new Date())} value={s.valid_until} onChange={(e) => set({ valid_until: e.target.value })} className={inputCls} /><Hint>Leave empty if it doesn&apos;t expire</Hint></Field>}
      </div>
    </fieldset>
  );
}

export function AddPurchase({ leads, catalog, staff, initial, act, onClose, onDone }) {
  const stageOf = (l) => (!l || l.careUnknown ? null : l.careKind);
  const [leadId, setLeadId] = useState(initial.leadId || null);
  const lead = leads.find((l) => l.id === leadId) || null;
  const stage = stageOf(lead);
  const [step, setStep] = useState(initial.services ? 2 : initial.leadId ? 1 : 0);
  const [q, setQ] = useState("");
  const [items, setItems] = useState(() => (initial.services || []).map((s) => newService(catalog.find((k) => k.id === s.catalog_id), stage, s)));
  const [showAll, setShowAll] = useState(false);
  const [pay, setPay] = useState(newPayment);
  const [orderId] = useState(() => `cl-${uid()}`); // fixed, so saving again after a lost connection can't record it twice
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const isNew = !!lead && lead.stage !== "Won";
  const gross = items.reduce((s, x) => s + priceOf(x), 0);
  const off = items.reduce((s, x) => s + num(x.discount), 0);
  const total = gross - off;
  const left = Math.max(0, total - num(pay.amount));
  const payErr = paymentProblems(pay, { max: total, required: isNew });
  const problem = [
    () => !lead && "Choose a customer.",
    () => !items.length && "Choose at least one service.",
    () => (items.some((s) => Object.keys(serviceProblems(s)).length) ? "Fix the highlighted fields." : total <= 0 && "The order total must be more than zero."),
    () => num(pay.amount) !== 0 && payErr.amount,
    () => Object.values(payErr)[0],
  ][step]();

  const found = useMemo(() => (q.trim() ? leads.filter((l) => matchesSearch(l, q)).sort((a, b) => (b.stage === "Won") - (a.stage === "Won")).slice(0, 8) : []), [leads, q]);
  const offered = catalog.filter((k) => k.active !== false && (showAll || !stage || k.stages.includes(stage) || items.some((x) => x.catalog_id === k.id)));
  const go = (i) => { setStep(i); setTried(false); setError(null); };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (problem) return setTried(true);
    if (step < 4) return go(step + 1);
    setBusy(true);
    setError(null);
    const services = items.map((s) => ({
      id: s.id, catalog_id: s.catalog_id, name: titleOf(s).trim(), professional: s.professional, quantity: num(s.quantity), price: priceOf(s), discount: num(s.discount), sundays_off: s.sundays_off,
      ...(s.kind === "nursing" ? { shift: s.shift, shift_time: s.shift_time, start_date: s.start_date, end_date: endOf(s) } : { valid_until: s.valid_until || null }),
    }));
    const paid = num(pay.amount);
    try {
      const data = await act({ action: "purchase", purchase: { id: orderId, lead_id: lead.id, services, payment: paid ? paymentRow(pay) : null } });
      onDone({ lead, isNew, data, services, total, paid, method: paid ? pay.method : null });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Add purchase" width={760} onClose={busy ? null : onClose}>
      <form onSubmit={submit} noValidate aria-busy={busy}>
        <ol className="flex gap-1 overflow-x-auto border-b border-line px-5 py-2.5 text-small">
          {STEPS.map((name, i) => (
            <li key={name} aria-current={i === step ? "step" : undefined}>
              <button type="button" disabled={i >= step || busy} onClick={() => go(i)} className={`flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2 ${i === step ? "bg-brand-tint font-medium text-brand-strong" : i < step ? "text-ink-2 hover:bg-surface-hover" : "text-ink-4"}`}>
                <span className={`flex h-4 w-4 items-center justify-center rounded-full text-micro ${i < step ? "bg-brand text-white" : i === step ? "border border-brand" : "border border-line-heavy"}`}>{i < step ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : i + 1}</span>
                {name}
              </button>
            </li>
          ))}
        </ol>
        <div className="max-h-[calc(88vh-11rem)] min-h-[280px] overflow-y-auto p-5">
          {lead && step > 0 && <div className="mb-4 text-small text-ink-4">For <span className="font-medium text-ink">{lead.name}</span> · {lead.customerId} · {{ P: "Pregnancy", B: "Postpartum" }[stage] || "Care stage not recorded"}</div>}

          {step === 0 && (
            <>
              <label className="flex h-9 items-center gap-2 rounded-md border border-line-control px-3 focus-within:border-brand">
                <Search className="h-4 w-4 text-ink-4" aria-hidden="true" />
                <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setLeadId(null); }} placeholder="Name, phone number or customer ID" aria-label="Find the customer" className="min-w-0 flex-1 bg-transparent text-body outline-none focus-visible:outline-none" />
              </label>
              <div className="mt-2" role="radiogroup" aria-label="Customer">
                {found.map((l) => (
                  <button key={l.id} type="button" role="radio" aria-checked={leadId === l.id} onClick={() => setLeadId(l.id)} className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left ${leadId === l.id ? "border-brand bg-brand-tint" : "border-transparent hover:bg-surface-subtle"}`}>
                    <Avatar name={l.name} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-body font-medium">{l.name}</span><span className="block text-small tabular-nums text-ink-4">{l.customerId} · {l.phone}</span></span>
                    <Pill tone={l.stage === "Won" ? "green" : "grey"}>{l.stage === "Won" ? "Paid customer" : `Lead · ${l.stage}`}</Pill>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-small text-ink-4">{!q.trim() ? "Search paid customers and leads. A lead becomes a paid customer once their payment is recorded." : !found.length ? "Nobody matches. Add them as a lead first, then come back." : ""}</p>
            </>
          )}

          {step === 1 && (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                {offered.map((k) => {
                  const on = items.some((x) => x.catalog_id === k.id);
                  return (
                    <button key={k.id} type="button" aria-pressed={on} onClick={() => setItems((xs) => (on ? xs.filter((x) => x.catalog_id !== k.id) : [...xs, newService(k, stage)]))} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150 ${on ? "border-brand bg-brand-tint" : "border-line-control hover:border-line-heavy"}`}>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-tint text-brand"><ServiceIcon id={k.id} /></span>
                      <span className="min-w-0 flex-1"><span className="block text-body font-medium">{k.kind === "expert" ? expertName(k, stage) : k.name}</span><span className="block text-small text-ink-4">{k.kind === "nursing" ? "By service day" : "By session"}</span></span>
                      <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded border ${on ? "border-brand bg-brand text-white" : "border-line-heavy"}`}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                    </button>
                  );
                })}
              </div>
              {stage && <CheckRow className="mt-4" checked={showAll} onChange={setShowAll}>Show services for every care stage</CheckRow>}
            </>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {items.map((s) => <ServiceForm key={s.id} s={s} tried={tried} set={(p) => setItems((xs) => xs.map((x) => (x.id === s.id ? { ...x, ...p } : x)))} onRemove={items.length > 1 ? () => setItems((xs) => xs.filter((x) => x.id !== s.id)) : null} />)}
              <datalist id="cx-staff">{staff.map((x) => <option key={x.id} value={x.name} />)}</datalist>
            </div>
          )}

          {step === 3 && (
            <div className="text-body tabular-nums">
              <ul className="divide-y divide-line-subtle">
                {items.map((s) => (
                  <li key={s.id} className="flex items-start gap-3 py-2.5">
                    <ServiceIcon id={s.catalog_id} className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    <span className="min-w-0 flex-1"><span className="block font-medium">{titleOf(s)}</span><span className="block text-small text-ink-4">{s.kind === "nursing" ? `${count(num(s.quantity), "service day")} · ${fmtDay(s.start_date)} – ${fmtDay(endOf(s))} · ${s.shift_time}` : `${count(num(s.quantity), "session")}${s.valid_until ? ` · valid until ${fmtDay(s.valid_until)}` : ""}`}</span></span>
                    <span className="text-right">{fmtINR(priceOf(s))}{num(s.discount) > 0 && <span className="block text-small text-ink-4">− {fmtINR(num(s.discount))}</span>}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-2 border-t border-line pt-3 [&>div]:flex [&>div]:items-center [&>div]:justify-between">
                <div><dt className="text-ink-4">Total amount</dt><dd>{fmtINR(gross)}</dd></div>
                <div><dt className="text-ink-4">Discount</dt><dd>{off ? `− ${fmtINR(off)}` : fmtINR(0)}</dd></div>
                <div className="text-body-lg font-semibold"><dt>Final payable amount</dt><dd>{fmtINR(total)}</dd></div>
                <div><dt className="text-ink-4"><label htmlFor="cx-received">Amount received (₹)</label></dt><dd><input id="cx-received" type="number" inputMode="decimal" min="0" value={pay.amount} placeholder="0" onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} className={`${inputCls} !w-36 text-right tabular-nums`} /></dd></div>
                <div><dt className="text-ink-4">Outstanding balance</dt><dd className={left > 0 ? "font-medium text-amber-700" : ""}>{fmtINR(left)}</dd></div>
              </dl>
            </div>
          )}

          {step === 4 && (
            <>
              <PaymentFields p={pay} set={(x) => setPay((p) => ({ ...p, ...x }))} errors={tried ? payErr : {}}>Order total {fmtINR(total)} · {fmtINR(left)} stays outstanding</PaymentFields>
              <p className="mt-4 text-small text-ink-4">{isNew ? `${lead.name} moves to Paid Customers when this payment is saved.` : "Leave the amount empty if nothing has been received yet. The order will show as payment pending."}</p>
            </>
          )}
          {(error || (tried && problem)) && <div className="mt-4"><ErrorNote>{error || problem}</ErrorNote></div>}
        </div>
        <div className="flex items-center gap-2 border-t border-line px-5 py-3">
          {step > 1 && <span className="text-body tabular-nums text-ink-4">Total <span className="font-medium text-ink">{fmtINR(total)}</span></span>}
          <SecondaryButton type="button" className="ml-auto" disabled={busy} onClick={step ? () => go(step - 1) : onClose}>{step ? "Back" : "Cancel"}</SecondaryButton>
          <Primary type="submit" disabled={busy}>{busy ? "Saving…" : step < 4 ? "Continue" : "Save purchase"}</Primary>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Services ---------- */

// What a service needs to be saved when it was only read from an old sale record
const baseOf = (s) =>
  s.fromSale
    ? { closure_id: s.closure_id, catalog_id: s.catalog_id, name: s.name, professional: s.professional, shift: TIMINGS[s.shift] ? s.shift : null, shift_time: null, quantity: s.quantity || 1, start_date: s.start_date, end_date: s.end_date, valid_until: null, sundays_off: false, notes: null }
    : null;
export const serviceAction = (s, patch) => ({ action: "service", id: s.id, patch, base: baseOf(s) });

export function ServiceDialog({ s, staff, act, onClose, onDone }) {
  const nursing = s.kind === "nursing";
  const [f, setF] = useState({ name: s.name, professional: s.professional || "", shift: TIMINGS[s.shift] ? s.shift : "Day", shift_time: s.shift_time || "", start_date: s.start_date || "", quantity: String(s.quantity || ""), end_date: s.end_date || "", sundays_off: !!s.sundays_off, valid_until: s.valid_until || "", done_before: String(s.done_before || 0), notes: s.notes || "" });
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const text = (key) => ({ value: f[key], onChange: (e) => set({ [key]: e.target.value }), className: inputCls });
  // Start, days or Sundays changed: the end follows, with any missed days still made up
  const redo = (p) => setF((x) => { const y = { ...x, ...p }; return { ...y, end_date: y.start_date && wholeBetween(y.quantity, 1, 2000) ? lastServiceDay(y.start_date, num(y.quantity) + (s.missed || 0), y.sundays_off) : y.end_date }; });
  const used = s.bookings.filter((b) => ["completed", "scheduled"].includes(b.status)).length + num(f.done_before);
  const problem = () => {
    if (!f.name.trim()) return "Name this service.";
    if (!wholeBetween(f.quantity, 1, 2000)) return `Enter the number of ${nursing ? "service days" : "sessions"}.`;
    if (nursing && !f.start_date) return "Choose the start date.";
    if (nursing && f.end_date < f.start_date) return "The end date can't be before the start.";
    if (!nursing && !wholeBetween(f.done_before, 0, 2000)) return "Enter how many sessions were used outside the CRM.";
    return !nursing && used > num(f.quantity) ? `${count(used, "session")} already used or booked.` : null;
  };
  const save = async () => {
    const dates = nursing ? { shift: f.shift, shift_time: f.shift_time, start_date: f.start_date, end_date: f.end_date, sundays_off: f.sundays_off } : { valid_until: f.valid_until || null, done_before: num(f.done_before) };
    await act(serviceAction(s, { name: f.name.trim(), professional: f.professional, quantity: num(f.quantity), notes: f.notes, ...dates }));
    onDone(`${f.name.trim()} updated`);
  };
  return (
    <FormDialog title={`${s.name} · details`} width={560} onClose={onClose} problem={problem} onSave={save}>
      {s.fromSale && <p className="rounded-md bg-brand-tint px-3 py-2 text-small text-brand-strong">This order was recorded before services were tracked, so these details were worked out from the sale. Check them and save.</p>}
      <Pair>
        <Field label="Service name" required><input maxLength={120} {...text("name")} /></Field>
        <Field label={nursing ? "Assigned nurse" : "Assigned expert"}><input list={nursing ? "cx-staff-edit" : undefined} maxLength={120} placeholder="Not assigned" {...text("professional")} /><datalist id="cx-staff-edit">{staff.map((x) => <option key={x.id} value={x.name} />)}</datalist></Field>
        {nursing ? (
          <>
            <Field label="Shift"><ShiftSelect value={f.shift} onChange={(e) => set({ shift: e.target.value })} /></Field>
            <Field label="Shift timings"><input maxLength={60} placeholder="9 PM – 6 AM" {...text("shift_time")} /></Field>
            <Field label="Start date" required><input type="date" value={f.start_date} onChange={(e) => redo({ start_date: e.target.value })} className={inputCls} /></Field>
            <Field label="Service days purchased" required><input type="number" min="1" value={f.quantity} onChange={(e) => redo({ quantity: e.target.value })} className={inputCls} /></Field>
            <Field label="End date"><input type="date" min={f.start_date} {...text("end_date")} /></Field>
            <CheckRow className="sm:pt-7" checked={f.sundays_off} onChange={(v) => redo({ sundays_off: v })}>No service on Sundays</CheckRow>
          </>
        ) : (
          <>
            <Field label="Sessions purchased" required><input type="number" min="1" {...text("quantity")} /></Field>
            <Field label="Valid until"><input type="date" {...text("valid_until")} /></Field>
            <Field label="Sessions already used outside the CRM"><input type="number" min="0" {...text("done_before")} /></Field>
          </>
        )}
        <Field label="Notes" className="sm:col-span-2"><input maxLength={1000} {...text("notes")} /></Field>
      </Pair>
    </FormDialog>
  );
}

export function MissedDialog({ s, act, onClose, onDone }) {
  const [days, setDays] = useState("1");
  const [makeUp, setMakeUp] = useState(true);
  const ok = wholeBetween(days, 1, s.done);
  const end = ok ? extendBy(s.end_date, num(days), s.sundays_off) : s.end_date;
  return (
    <FormDialog title={`Missed days · ${s.name}`} width={420} onClose={onClose} problem={() => (ok ? null : `Enter between 1 and ${s.done} days.`)}
      onSave={async () => { await act(serviceAction(s, { missed: (s.missed || 0) + num(days), ...(makeUp ? { end_date: end } : {}) })); onDone(`${count(num(days), "missed day")} recorded`); }}>
      <Field label="Days the nurse didn't come" required><input autoFocus type="number" min="1" max={s.done} value={days} onChange={(e) => setDays(e.target.value)} className={inputCls} /><Hint>{s.done} of {s.total} days counted as completed so far</Hint></Field>
      <CheckRow checked={makeUp} onChange={setMakeUp}>Make them up at the end{makeUp && <span className="block text-small text-ink-4">New end date: {fmtDay(end)}</span>}</CheckRow>
    </FormDialog>
  );
}

export function CancelServiceDialog({ s, order, act, onClose, onDone }) {
  const [refund, setRefund] = useState("");
  const [clear, setClear] = useState(false);
  const room = Math.max(0, order.paid - order.refundDue);
  const save = async () => {
    const money = { ...(num(refund) ? { refund_due: order.refundDue + num(refund) } : {}), ...(clear ? { clear_balance: true } : {}) };
    const data = await act(
      ...s.bookings.filter((b) => b.status === "scheduled").map((b) => ({ action: "booking", booking: bookingRow(b, { status: "cancelled" }) })),
      ...(Object.keys(money).length ? [{ action: "order", id: order.id, ...money }] : []),
      serviceAction(s, { state: "cancelled" }),
    );
    onDone(data, `${s.name} cancelled`);
  };
  return (
    <FormDialog title={`Cancel ${s.name}?`} width={440} save="Cancel service" onClose={onClose} problem={() => (num(refund) < 0 || num(refund) > room ? `The refund can be at most ${fmtINR(room)}.` : null)} onSave={save}>
      <p className="text-body text-ink-3">{count(s.left, s.unit)} left. Booked sessions for this service are cancelled too. Its history stays.</p>
      <Field label="Refund owed to the customer (₹)"><input type="number" min="0" max={room} value={refund} placeholder="0" onChange={(e) => setRefund(e.target.value)} className={inputCls} /><Hint>Shows as Refund pending until you record the refund</Hint></Field>
      {order.due > 0 && <CheckRow checked={clear} onChange={setClear}>The customer no longer owes the {fmtINR(order.due)} outstanding on {order.orderNo}</CheckRow>}
    </FormDialog>
  );
}

/* ---------- Bookings ---------- */

export const bookingRow = (b, p = {}) => ({ id: b.id, service_id: b.service_id, professional: b.professional, start_at: new Date(b.start_at).toISOString(), duration: b.duration, mode: b.mode, status: b.status, notes: b.notes, ...p });

export function BookingDialog({ services, booking, serviceId, act, onClose, onDone }) {
  const open = booking ? services.filter((s) => s.id === booking.service_id) : services.filter((s) => s.kind === "expert" && s.state === "open" && s.toBook > 0);
  const [f, setF] = useState(() => ({ id: booking?.id || `bk-${uid()}`, service: serviceId || open[0]?.id, at: toIstInput(booking ? booking.start_at : tomorrowAt(new Date())), duration: String(booking?.duration || 60), mode: booking?.mode || "Home visit", professional: booking?.professional ?? null, notes: booking?.notes || "" }));
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const s = open.find((x) => x.id === f.service) || open[0];
  if (!s) return <Notice title="Schedule a session" onClose={onClose}>Every purchased session is already used or booked. Add a purchase to book more.</Notice>;
  const professional = f.professional ?? s.professional ?? "";
  const at = fromIstInput(f.at);
  const problem = () => {
    if (!at) return "Choose the date and time.";
    if (at < new Date()) return "Choose a time in the future.";
    if (s.valid_until && ymdIst(at) > s.valid_until) return `These sessions are valid until ${fmtDay(s.valid_until)}.`;
    return wholeBetween(f.duration, 5, 1440) ? null : "Enter how many minutes it takes.";
  };
  return (
    <FormDialog title={booking ? `Reschedule ${s.name}` : "Schedule a session"} onClose={onClose} save={booking ? "Reschedule" : "Schedule"} problem={problem}
      onSave={async () => { await act({ action: "booking", booking: { id: f.id, service_id: s.id, professional, start_at: at.toISOString(), duration: num(f.duration), mode: f.mode, status: "scheduled", notes: f.notes } }); onDone(`${s.name} ${booking ? "moved to" : "booked for"} ${fmtIstWhen(at, new Date())}`); }}>
      {!booking && <Field label="Service" required><select value={s.id} onChange={(e) => set({ service: e.target.value, professional: null })} className={inputCls}>{open.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.toBook} to book</option>)}</select></Field>}
      <Pair>
        <Field label="Date and time" required><input type="datetime-local" value={f.at} onChange={(e) => set({ at: e.target.value })} className={inputCls} /></Field>
        <Field label="Length (minutes)"><input type="number" min="5" step="5" value={f.duration} onChange={(e) => set({ duration: e.target.value })} className={inputCls} /></Field>
        <Field label="Expert"><input value={professional} maxLength={120} placeholder="Not assigned" onChange={(e) => set({ professional: e.target.value })} className={inputCls} /></Field>
        <Field label="Where"><select value={f.mode} onChange={(e) => set({ mode: e.target.value })} className={inputCls}>{["Home visit", "Video", "Clinic"].map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Notes" className="sm:col-span-2"><input value={f.notes} maxLength={1000} onChange={(e) => set({ notes: e.target.value })} className={inputCls} /></Field>
      </Pair>
    </FormDialog>
  );
}

/* ---------- Follow-ups and details ---------- */

const RULE_ROWS = [
  ["nursingDays", "Nursing ends within", "days", "Discuss nursing extension", 60],
  ["sessionsLeft", "Expert sessions left", "or fewer", "Discuss additional sessions", 20],
  ["notStartedDays", "Sessions not started after", "days", "Help customer schedule sessions", 60],
  ["deliveryDays", "Due date within", "days", "Discuss postpartum support", 120],
  ["feedbackDays", "All services completed in the last", "days", "Collect customer feedback", 90],
];
export function RulesDialog({ rules, act, onClose, onDone }) {
  const [r, setR] = useState(rules);
  const bad = RULE_ROWS.find(([k, , , , max]) => r[k] === "" || !wholeBetween(r[k], 0, max));
  return (
    <FormDialog title="Follow-up rules" width={520} onClose={onClose} problem={() => (bad ? `“${bad[1]}” takes a whole number up to ${bad[4]}.` : null)}
      onSave={async () => { await act({ action: "rules", rules: { auto: r.auto, ...Object.fromEntries(RULE_ROWS.map(([k]) => [k, num(r[k])])) } }); onDone("Follow-up rules saved"); }}>
      <div className="flex items-center justify-between gap-4 text-body"><span>Create these follow-ups automatically<span className="block text-small text-ink-4">They appear in My day, Follow-ups and the customer&apos;s page</span></span><SToggle on={r.auto} onChange={(auto) => setR({ ...r, auto })} label="Create follow-ups automatically" /></div>
      <div className="divide-y divide-line-subtle border-y border-line-subtle">
        {RULE_ROWS.map(([k, label, unit, task]) => (
          <label key={k} className="flex items-center gap-3 py-2.5 text-body"><span className="min-w-0 flex-1">{label}<span className="block text-small text-ink-4">{task}</span></span><input type="number" min="0" value={r[k]} onChange={(e) => setR({ ...r, [k]: e.target.value })} className={`${inputCls} !w-16 px-2 text-center tabular-nums`} /><span className="w-14 text-small text-ink-4">{unit}</span></label>
        ))}
      </div>
      <p className="text-small text-ink-4">An outstanding payment always suggests a payment follow-up.</p>
    </FormDialog>
  );
}

const dayOf = (d) => (d instanceof Date && !isNaN(d) ? ymdIst(d) : "");
const dateFrom = (ymd) => (ymd ? new Date(`${ymd}T00:00:00+05:30`) : null);

export function DetailsDialog({ lead, owners, onSave, onClose }) {
  const [f, setF] = useState({ email: lead.email || "", owner: lead.owner || "", care: lead.careUnknown ? "" : lead.careKind, due: dayOf(lead.dueDate), dob: dayOf(lead.babyDob), hospital: lead.hospital || "", zone: lead.zone || "", address: lead.address || "" });
  const text = (key, max = 120) => ({ value: f[key], maxLength: max, onChange: (e) => setF((x) => ({ ...x, [key]: e.target.value })), className: inputCls });
  const born = f.care === "B";
  return (
    <FormDialog title={`Edit details · ${lead.name}`} width={560} onClose={onClose}
      problem={() => (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim()) ? "Check the email address." : born && f.dob > ymdIst(new Date()) ? "The birth date can't be in the future." : null)}
      onSave={() => onSave({ email: f.email.trim() || null, owner: f.owner.trim() || null, hospital: f.hospital.trim() || null, zone: f.zone.trim() || null, address: f.address.trim(), dueDate: dateFrom(f.due), babyDob: dateFrom(f.dob), ...(f.care ? { careKind: f.care, careUnknown: false } : {}) })}>
      <Pair>
        <Field label="Care stage"><select {...text("care")}>{!f.care && <option value="">Not recorded</option>}<option value="P">Pregnancy</option><option value="B">Postpartum (baby born)</option></select><Hint>Purchases and the customer ID stay the same</Hint></Field>
        {born ? <Field label="Baby's birth date"><input type="date" max={ymdIst(new Date())} {...text("dob")} /></Field> : <Field label="Expected delivery date"><input type="date" {...text("due")} /></Field>}
        <Field label="Email"><input type="email" {...text("email", 200)} /></Field>
        <Field label="Sales owner"><input list="cx-owners" placeholder="Unassigned" {...text("owner")} /><datalist id="cx-owners">{owners.map((o) => <option key={o} value={o} />)}</datalist></Field>
        <Field label="Hospital"><input {...text("hospital")} /></Field>
        <Field label="Area"><input {...text("zone")} /></Field>
        <Field label="Address" className="sm:col-span-2"><input {...text("address", 500)} /></Field>
      </Pair>
    </FormDialog>
  );
}

export function FollowUpDialog({ lead, task, owners, onSave, onClose }) {
  const [f, setF] = useState(() => ({ type: task?.type || "Call", at: toIstInput(task && task.due > new Date() ? task.due : tomorrowAt(new Date())), action: task?.action || "", owner: task?.owner || lead.owner || "You", priority: task?.priority || "Medium", notes: task?.notes || "" }));
  const text = (key, max = 120) => ({ value: f[key], maxLength: max, onChange: (e) => setF((x) => ({ ...x, [key]: e.target.value })), className: inputCls });
  const at = fromIstInput(f.at);
  return (
    <FormDialog title={task ? "Reschedule follow-up" : `Add follow-up · ${lead.name}`} onClose={onClose} save={task ? "Reschedule" : "Add follow-up"}
      problem={() => (!f.action.trim() ? "Say what the follow-up is for." : !at ? "Choose the date and time." : at < new Date() ? "Choose a time in the future." : null)}
      onSave={() => onSave({ type: f.type, due: at, action: f.action.trim(), owner: f.owner.trim() || "You", priority: f.priority, notes: f.notes.trim() })}>
      <Field label="Reason" required><input autoFocus placeholder="e.g. Discuss nursing extension" {...text("action", 300)} /></Field>
      <Pair>
        <Field label="Date and time" required><input type="datetime-local" {...text("at")} /></Field>
        <Field label="Type"><select {...text("type")}>{["Call", "WhatsApp", "Payment", "Consult"].map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Assigned to"><input list="cx-owners-fu" {...text("owner")} /><datalist id="cx-owners-fu">{owners.map((o) => <option key={o} value={o} />)}</datalist></Field>
        <Field label="Priority"><select {...text("priority")}>{["High", "Medium", "Low"].map((p) => <option key={p}>{p}</option>)}</select></Field>
      </Pair>
      <Field label="Notes"><textarea rows={2} {...text("notes", 1000)} className={`${inputCls} !h-auto resize-none py-2`} /></Field>
    </FormDialog>
  );
}
