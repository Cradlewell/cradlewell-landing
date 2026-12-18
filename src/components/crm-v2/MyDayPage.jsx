"use client";
/* My Day: the salesperson's daily workspace. Every list and number comes from
   buildMyDay (./myday.js), and every action works on the same task, lead and
   purchase records as the rest of the CRM. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle, ArrowRight, Baby, CalendarCheck, CalendarClock, CalendarDays, CalendarPlus, Check, ChevronDown, CircleCheck, Clock, HeartHandshake,
  IndianRupee, ListChecks, MessageCircle, MoreHorizontal, RefreshCw, TriangleAlert, UserPlus, Wallet,
} from "lucide-react";
import { Field, FixedMenu, MenuItem, Modal, SecondaryButton, WhatsAppIcon, btn, buildTimeline, fmtINR, inputCls, uid, waText } from "./ui";
import { LOST_REASONS, flush, isStashed, retryStash } from "./data";
import { careText, groupServices } from "./customers";
import {
  FILTERS, NOT_RENEWING_REASONS, OUTCOMES, SORTS, applyOutcome, backlogOf, dueText, fmtIstDay, fmtIstLongDate, fmtIstTime, fmtIstWhen, fmtSpan, fromIstInput, inDaysAt, inFilter,
  istGreeting, lastContactOf, lastContactText, laterToday, outcomeProblem, outcomesFor, snoozeTask, sortRows, toIstInput, tomorrowAt,
} from "./myday";

const PAGE = 10;
const TABS = [["today", "Today"], ["overdue", "Overdue"], ["completed", "Completed"]];
const CHANNELS = ["WhatsApp", "Call", "In person"];
const WAIT_REASONS = ["Discussing with family", "Waiting for the baby's arrival", "Comparing options", "Will confirm after hospital discharge"];
const KIND_ICON = {
  urgent: TriangleAlert, callback: CalendarClock, reply: MessageCircle, newLead: UserPlus, payment: IndianRupee, extension: RefreshCw, sessions: RefreshCw, delivery: Baby,
  consultOutcome: CalendarCheck, postConsult: CalendarCheck, booking: CalendarPlus, notStarted: CalendarPlus, feedback: HeartHandshake, checkin: HeartHandshake, review: Clock, deferred: Clock,
};
const CONSULT_STATUS = {
  upcoming: ["Upcoming", "text-amber-700"], rescheduled: ["Rescheduled", "text-amber-700"], live: ["In progress", "text-emerald-700"], needsOutcome: ["Outcome needed", "text-red-700"],
  completed: ["Completed", "text-emerald-700"], noshow: ["No show", "text-red-700"], cancelled: ["Cancelled", "text-ink-4"],
};
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const small = (v = "secondary") => `${btn(v, "sm")} !h-8`;
const heading = "text-body-lg font-semibold text-ink";
const smooth = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

// Tab, filter, sort and open paid box, kept while moving around the CRM
let kept = { tab: null, filter: "all", sort: "priority", paid: null };

/* ---------- Choosing a time ---------- */

const PRESETS = { later: ["Later today", (now) => laterToday(now)], tomorrow: ["Tomorrow", (now) => tomorrowAt(now)], days3: ["After 3 days", (now) => inDaysAt(now, 3)] };
const whenOf = (v, now) => (PRESETS[v.preset] ? PRESETS[v.preset][1](now) : fromIstInput(v.custom));

const pill = (on) => `h-8 rounded-md border px-2.5 text-small transition-colors duration-150 ${on ? "border-brand bg-brand-tint text-brand-strong font-medium" : "border-line-control text-ink-3 hover:border-line-strong hover:text-ink"}`;

function Pills({ label, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-small leading-4 text-ink-3">{label}</legend>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={typeof label === "string" ? label : undefined}>
        {options.map(([id, text]) => (
          <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className={pill(value === id)}>{waText(text)}</button>
        ))}
      </div>
    </fieldset>
  );
}

function WhenPicker({ label, value, onChange, now }) {
  const at = whenOf(value, now);
  return (
    <div>
      <Pills
        label={label} value={value.preset} options={[...Object.entries(PRESETS).map(([id, [text]]) => [id, text]), ["custom", "Custom"]]}
        onChange={(preset) => onChange({ preset, custom: value.custom || toIstInput(tomorrowAt(now)) })}
      />
      {value.preset === "custom" && (
        <input type="datetime-local" aria-label={`${label}: date and time (IST)`} value={value.custom} min={toIstInput(now)} onChange={(e) => onChange({ ...value, custom: e.target.value })} className={`${inputCls} mt-2 tabular-nums`} />
      )}
      <p className="mt-1.5 text-small leading-4 text-ink-3 tabular-nums" aria-live="polite">{at ? `${fmtIstWhen(at, now)} IST` : "Pick a date and time"}</p>
    </div>
  );
}

function FormError({ children }) {
  return children ? (
    <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-small leading-5 text-red-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {children}
    </div>
  ) : null;
}

/* ---------- Record outcome ---------- */

const HANDOFF = {
  booking: ["Choose a slot", "Next, pick the slot. This task closes once the consultation is booked."],
  purchase: ["Record the purchase", "Next, record the package and amount. They become a paid customer only when that's saved."],
  payment: ["Record the payment", "Next, record the payment on their order. The payment task closes when nothing is left to pay."],
  renewal: ["Add the renewal", "Next, add the renewal purchase. The renewal task closes when that's saved."],
};

function OutcomeDialog({ row, lastContact, now, onCancel, onSubmit, onHandoff }) {
  const [ids] = useState(() => ({ next: uid(), done: uid(), stage: uid(), planned: uid() }));
  const [f, setF] = useState({ outcome: null, channel: "WhatsApp", reason: "", note: "", plan: false, action: "", wait: WAIT_REASONS[0], when: { preset: "tomorrow", custom: "" } });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const set = (x) => { setF((cur) => ({ ...cur, ...x })); setError(null); };
  const rule = OUTCOMES[f.outcome] || {};
  const step = rule.next || (f.plan ? "task" : null);
  const pick = (outcome) => {
    const o = OUTCOMES[outcome];
    set({ outcome, reason: "", plan: false, action: o.action || "Follow up on WhatsApp", when: { preset: o.when || "tomorrow", custom: "" } });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const at = new Date();
    const due = step && whenOf(f.when, at);
    const next = step === "task" ? { kind: "task", type: rule.type, action: f.action.trim(), due } : step === "wait" ? { kind: "wait", reason: f.wait.trim(), reviewAt: due } : null;
    const problem = outcomeProblem({ ...f, next, now: at });
    if (problem) return setError(problem);
    if (rule.handoff) return onHandoff(rule.handoff, f.outcome);
    setError(null);
    setSaving(true);
    const res = await onSubmit({ outcome: f.outcome, channel: f.channel, reason: f.reason || null, note: f.note.trim(), next, ids });
    if (res.ok) return;
    setSaving(false);
    setError(res.error);
  };

  const reasons = rule.reason === "lost" ? LOST_REASONS : rule.reason ? NOT_RENEWING_REASONS : null;
  return (
    <Modal title={`Record outcome · ${row.name}`} onClose={saving ? null : onCancel} width={520}>
      <form onSubmit={submit} aria-busy={saving}>
        <div className="max-h-[66vh] space-y-4 overflow-y-auto p-5">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg bg-surface-subtle px-3 py-2.5 text-small leading-5">
            <dt className="text-ink-4">Sales stage</dt><dd className="text-ink-2">{row.lead.stage === "Won" ? "Paid customer" : row.lead.stage}</dd>
            <dt className="text-ink-4">Reason</dt><dd className="truncate text-ink-2" title={row.reason}>{waText(row.reason)}</dd>
            <dt className="text-ink-4">Last contact</dt><dd className="text-ink-2 tabular-nums">{waText(lastContactText(lastContact, now))}</dd>
          </dl>

          <fieldset>
            <legend className="mb-1.5 block text-small leading-4 text-ink-3">What happened? <span className="text-brand">*</span></legend>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Outcome">
              {outcomesFor(row).map((o) => (
                <button key={o} type="button" role="radio" aria-checked={f.outcome === o} onClick={() => pick(o)} className={`flex min-h-9 items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-left text-body transition-colors duration-150 ${f.outcome === o ? "border-brand bg-brand-tint font-medium text-brand-strong" : "border-line-control text-ink-2 hover:border-line-strong"}`}>
                  {o}{f.outcome === o && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </fieldset>

          {rule.handoff && <p className="text-small leading-5 text-ink-3">{HANDOFF[rule.handoff][1]}</p>}

          {f.outcome && !rule.handoff && (
            <>
              <Pills label="How did you reach them?" options={CHANNELS.map((c) => [c, c])} value={f.channel} onChange={(channel) => set({ channel })} />
              {reasons && (
                <Field label="Reason" required>
                  <select value={f.reason} onChange={(e) => set({ reason: e.target.value })} className={inputCls}>
                    <option value="">Choose a reason</option>
                    {reasons.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </Field>
              )}
              <Field label="Notes" required={rule.note}>
                <textarea value={f.note} onChange={(e) => set({ note: e.target.value })} rows={2} placeholder={rule.note ? "What is the concern?" : "Optional"} className="w-full resize-none rounded-md border border-line-control px-3 py-2 text-body outline-none placeholder:text-ink-placeholder focus:border-line-heavy" />
              </Field>
              {!rule.next && !rule.lost && (
                <label className="flex cursor-pointer items-center gap-2 text-body text-ink-2">
                  <input type="checkbox" checked={f.plan} onChange={(e) => set({ plan: e.target.checked })} /> Plan a follow-up
                </label>
              )}
              {step && (
                <div className="space-y-3 rounded-lg border border-line p-3.5">
                  {step === "task" ? (
                    <Field label="Follow-up reason" required><input value={f.action} onChange={(e) => set({ action: e.target.value })} className={inputCls} /></Field>
                  ) : (
                    <Field label="Waiting for" required>
                      <input list="cw-wait-reasons" value={f.wait} onChange={(e) => set({ wait: e.target.value })} className={inputCls} />
                      <datalist id="cw-wait-reasons">{WAIT_REASONS.map((w) => <option key={w} value={w} />)}</datalist>
                    </Field>
                  )}
                  <WhenPicker label={step === "task" ? "Follow up" : "Check back"} value={f.when} onChange={(when) => set({ when })} now={now} />
                </div>
              )}
            </>
          )}
          <FormError>{error}</FormError>
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <SecondaryButton type="button" onClick={onCancel} disabled={saving}>Cancel</SecondaryButton>
          <button type="submit" disabled={saving || !f.outcome} className={btn("primary")}>{saving ? "Saving…" : rule.handoff ? HANDOFF[rule.handoff][0] : "Save outcome"}</button>
        </div>
      </form>
    </Modal>
  );
}

function RescheduleDialog({ row, now, onCancel, onSubmit }) {
  const [taskId] = useState(uid);
  const [when, setWhen] = useState({ preset: "tomorrow", custom: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const at = whenOf(when, new Date());
    if (!at) return setError("Pick a date and time.");
    if (at <= new Date()) return setError("Pick a time in the future.");
    setSaving(true);
    const res = await onSubmit(at, taskId);
    if (res.ok) return;
    setSaving(false);
    setError(res.error);
  };
  return (
    <Modal title={`Reschedule · ${row.name}`} onClose={saving ? null : onCancel} width={420}>
      <form onSubmit={submit} className="space-y-4 p-5" aria-busy={saving}>
        <p className="text-body text-ink-3">{waText(row.reason)}</p>
        <WhenPicker label="Move to" value={when} onChange={(w) => { setWhen(w); setError(null); }} now={now} />
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-2">
          <SecondaryButton type="button" onClick={onCancel} disabled={saving}>Cancel</SecondaryButton>
          <button type="submit" disabled={saving} className={btn("primary")}>{saving ? "Saving…" : "Reschedule"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Pieces ---------- */

function StatCard({ icon: Icon, label, value, unit, sub, tone = "text-ink-4", active, onClick }) {
  return (
    <button
      type="button" onClick={onClick} aria-pressed={active}
      className={`flex min-w-0 flex-col rounded-lg border px-3.5 py-3 text-left transition-colors duration-150 ${active ? "border-brand bg-brand-tint" : "border-line bg-white hover:border-line-strong"}`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-small leading-4 text-ink-3">{label}</span>
        <span className="-mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-tint text-brand"><Icon className="h-3.5 w-3.5" strokeWidth={1.75} /></span>
      </span>
      <span className="mt-1 flex items-baseline gap-1.5 tabular-nums">
        <span className="text-title font-semibold leading-6 text-ink">{value}</span>
        <span className="truncate text-small text-ink-4">{unit}</span>
      </span>
      <span className={`mt-1 text-small leading-4 tabular-nums ${tone}`}>{sub}</span>
    </button>
  );
}

function Skeleton({ rows = 3 }) {
  return (
    <div role="status" aria-label="Loading" className="divide-y divide-line-subtle">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-4">
          <span className="h-8 w-8 rounded-md bg-surface-hover" />
          <span className="flex-1 space-y-2"><span className="block h-3 w-40 max-w-full rounded bg-surface-hover" /><span className="block h-3 w-64 max-w-full rounded bg-surface-subtle" /></span>
        </div>
      ))}
    </div>
  );
}

function Nothing({ title, text, action, onAction, done }) {
  return (
    <div className="flex flex-col items-center gap-1 px-4 py-7 text-center">
      {done && <CircleCheck className="mb-1 h-5 w-5 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />}
      <div className="text-body font-medium text-ink-2">{title}</div>
      {text && <div className="text-small text-ink-4">{text}</div>}
      {action && <button type="button" onClick={onAction} className={`${small()} mt-2`}>{action}</button>}
    </div>
  );
}

function Failed({ children, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-small text-amber-900">
      <span className="min-w-0 flex-1">{children}</span>
      <button type="button" onClick={onRetry} className="font-medium underline underline-offset-2">Try again</button>
    </div>
  );
}

const servicesOf = (row) => (row.customer ? groupServices(row.customer.services).map((g) => g.name) : row.lead.services || []).join(", ");

// For the paid boxes: what they bought, what's left of it, when it ends and what's owed, minus what the line above already says
function purchaseLine(row) {
  const c = row.customer;
  if (!c) return "";
  const s = c.services.find((x) => x.id === row.serviceId);
  return [
    s ? s.name : servicesOf(row),
    s?.left != null && row.kind !== "extension" && `${count(s.left, s.unit)} left`,
    s?.expiry && `ends ${fmtIstDay(`${s.expiry}T12:00:00+05:30`, new Date())}`,
    c.due > 0 && row.kind !== "payment" && `${fmtINR(c.due)} due`,
  ].filter((x) => x && !row.reason.includes(x)).join(" · ");
}

function whenText(row, now) {
  if (row.doneAt) return { text: fmtIstTime(row.doneAt), cls: "text-ink-4" };
  if (row.overdueBy) return { text: `Overdue ${fmtSpan(row.overdueBy)}`, cls: "text-red-700 font-medium", title: dueText(row, now) };
  if (row.since) return { text: dueText(row, now), cls: row.late ? "text-red-700 font-medium" : "text-amber-700" };
  if (!row.due) return { text: "Not scheduled", cls: "text-ink-4" };
  return { text: fmtIstWhen(row.due, now), cls: fmtIstDay(row.due, now) === "Today" ? "text-amber-700" : "text-ink-3" };
}

function TaskRow({ row, now, line, onOpen, onWhatsApp, onRecord, onMenu }) {
  const Icon = row.doneAt ? Check : KIND_ICON[row.kind] || ListChecks;
  const when = whenText(row, now);
  const services = servicesOf(row);
  const about = line ?? (services && !row.reason.startsWith(services) ? services : "");
  const tint = row.doneAt ? "bg-emerald-50 text-emerald-700" : row.overdueBy || row.late ? "bg-red-50 text-red-600" : "bg-brand-tint text-brand";
  return (
    <li onClick={onOpen} className="flex min-h-[76px] cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 transition-colors duration-150 hover:bg-surface-subtle lg:flex-nowrap">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${tint}`} aria-hidden="true"><Icon className="h-4 w-4" strokeWidth={1.75} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} className="max-w-full truncate text-left text-body font-semibold text-ink hover:underline">{row.name}</button>
          <span className="text-small leading-4 text-ink-4">{[careText(row.lead, now), row.lead.stage === "Won" ? "Customer" : row.lead.stage].filter(Boolean).join(" · ")}</span>
        </div>
        <div className="truncate text-body text-ink-2" title={row.reason}>{row.quote ? `“${row.reason}”` : waText(row.reason)}{row.outcome && <span className="text-emerald-700"> · {row.outcome}</span>}</div>
        {about && <div className="truncate text-small leading-4 text-ink-4">{about}</div>}
      </div>
      <div className="flex basis-full flex-wrap items-center gap-2 pl-11 lg:basis-auto lg:flex-nowrap lg:pl-0" onClick={(e) => e.stopPropagation()}>
        <span title={when.title} className={`mr-auto whitespace-nowrap text-small max-[380px]:basis-full tabular-nums lg:mr-2 lg:text-right ${when.cls}`}>{when.text}</span>
        {!row.doneAt && (
          <>
            {row.chat && <button type="button" onClick={onWhatsApp} aria-label={`WhatsApp ${row.name}`} className={small()}><WhatsAppIcon className="h-3.5 w-3.5" /> {waText("WhatsApp")}</button>}
            <button type="button" onClick={onRecord} aria-label={`Record outcome for ${row.name}`} className={small("primary")}><span className="hidden sm:inline">Record outcome</span><span className="sm:hidden">Outcome</span></button>
            <button type="button" onClick={(e) => onMenu(e.currentTarget)} aria-label={`More for ${row.name}`} className={`${small("ghost")} !px-1.5`}><MoreHorizontal className="h-4 w-4" /></button>
          </>
        )}
      </div>
    </li>
  );
}

// Ten at a time; starts over when the list it shows is a different one
function Rows({ rows, empty, render }) {
  const [shown, setShown] = useState(PAGE);
  if (!rows.length) return empty;
  return (
    <>
      <ul className="divide-y divide-line-subtle">{rows.slice(0, shown).map(render)}</ul>
      {rows.length > shown && (
        <button type="button" onClick={() => setShown(shown + PAGE)} className="flex h-9 w-full items-center justify-center gap-1.5 border-t border-line-subtle text-small text-ink-3 transition-colors duration-150 hover:bg-surface-subtle hover:text-ink">
          Show {Math.min(PAGE, rows.length - shown)} more <span className="text-ink-4">of {rows.length - shown}</span> <ChevronDown className="h-3.5 w-3.5" />
        </button>
      )}
    </>
  );
}

function Consultations({ list, now, onOpen, onConsult, onWhatsApp, onMenu }) {
  const [showDone, setShowDone] = useState(false);
  const finished = list.filter((c) => c.finished);
  if (!list.length) return <div className="px-3 py-4 text-body text-ink-4">No consultations scheduled today.</div>;
  return (
    <>
      <ul className="divide-y divide-line-subtle">
        {list.filter((c) => showDone || !c.finished).map((c) => {
          const [label, tone] = CONSULT_STATUS[c.status];
          const ready = c.status === "needsOutcome";
          return (
            <li key={c.id} onClick={() => onOpen(c.leadId)} className={`flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 transition-colors duration-150 lg:flex-nowrap ${c.next ? "bg-brand-tint" : "hover:bg-surface-subtle"}`}>
              <div className="w-[68px] shrink-0 text-body font-semibold tabular-nums text-ink">{fmtIstTime(c.start)}<div className="text-small font-normal text-ink-4">{c.duration} min</div></div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(c.leadId); }} className="max-w-full truncate text-left text-body font-semibold text-ink hover:underline">{c.name}</button>
                  <span className="text-small leading-4 text-ink-4">{careText(c.lead, now)}</span>
                </div>
                <div className="truncate text-small leading-5 text-ink-3">{[(c.lead.services || []).join(", "), c.mode && `${c.mode} consultation`].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="flex basis-full flex-wrap items-center gap-2 sm:pl-[84px] lg:basis-auto lg:flex-nowrap lg:pl-0" onClick={(e) => e.stopPropagation()}>
                <span className={`mr-auto whitespace-nowrap text-small max-[380px]:basis-full lg:mr-2 ${tone}`}>{c.soon ? `Starts in ${fmtSpan(c.start - now)}` : label}{c.finished && c.outcome ? ` · ${c.outcome}` : ""}</span>
                {!c.finished && (
                  <>
                    {c.chat && <button type="button" onClick={() => onWhatsApp(c.chat)} aria-label={`WhatsApp ${c.name}`} className={small()}><WhatsAppIcon className="h-3.5 w-3.5" /> {waText("WhatsApp")}</button>}
                    <button type="button" onClick={() => onConsult(c.id, ready ? "outcome" : "call")} aria-label={`${ready ? "Record outcome for" : "Start consult with"} ${c.name}`} className={small("primary")}>{ready ? <span>Record<span className="hidden sm:inline"> outcome</span></span> : <span>Start<span className="hidden sm:inline"> consult</span></span>}</button>
                    <button type="button" onClick={(e) => onMenu(c, e.currentTarget)} aria-label={`More for ${c.name}`} className={`${small("ghost")} !px-1.5`}><MoreHorizontal className="h-4 w-4" /></button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {finished.length > 0 && (
        <button type="button" aria-expanded={showDone} onClick={() => setShowDone(!showDone)} className="flex h-9 w-full items-center justify-center gap-1.5 border-t border-line-subtle text-small text-ink-3 transition-colors duration-150 hover:bg-surface-subtle hover:text-ink">
          {showDone ? "Hide" : "Show"} {finished.length} finished <ChevronDown className={`h-3.5 w-3.5 ${showDone ? "rotate-180" : ""}`} />
        </button>
      )}
    </>
  );
}

function Revenue({ revenue, onEdit }) {
  const pct = Math.round((revenue.amount / revenue.target) * 100);
  const left = revenue.target - revenue.amount;
  return (
    <button type="button" onClick={onEdit} title="Money received on deals closed this month. Click to change the target." className="w-full rounded-lg border border-line px-3.5 py-2.5 text-left transition-colors duration-150 hover:border-line-strong sm:w-[280px]">
      <span className="block text-small leading-4 text-ink-3">{revenue.month} Revenue</span>
      <span className="mt-0.5 block text-body-lg font-semibold tabular-nums text-ink">{fmtINR(revenue.amount)} <span className="font-normal text-ink-4">/ {fmtINR(revenue.target)}</span></span>
      <span className="mt-1.5 flex items-center gap-2">
        <span role="progressbar" aria-label="Monthly target" aria-valuenow={Math.min(100, pct)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-active">
          <span className={`block h-full rounded-full ${pct >= 100 ? "bg-emerald-600" : "bg-brand"}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
        </span>
        <span className="text-small tabular-nums text-ink-3">{pct}%</span>
      </span>
      <span className="mt-1 block text-small leading-4 tabular-nums text-ink-4">{left > 0 ? `${fmtINR(left)} remaining` : "Target reached"}</span>
    </button>
  );
}

const PAID_BOXES = [
  ["nursing", "Nursing Extensions", RefreshCw, "Nothing ending soon."],
  ["sessions", "Expert Session Renewals", CalendarCheck, "Nobody is running low on sessions."],
  ["payments", "Outstanding Payments", IndianRupee, "Nothing is outstanding."],
  ["checkins", "Customer Check-ins", HeartHandshake, "No check-ins planned."],
];

/* ---------- The page ---------- */

/**
 * day: buildMyDay(...). loading / errors cover the two things fetched after the CRM opens:
 * WhatsApp messages (replies) and purchases (paid customers).
 */
export default function MyDay({
  day, now, name, revenue, leads, followups, timelines, status, chatsState, purchasesState, setFollowups, setLeads, setTimelines, showToast,
  onOpenLead, onOpenConsult, onDeleteConsult, onDeleteLead, setRules, dismissToast, onOpenChat, onStage, onStageForm, onCustomerForm, onReviewUnscheduled, onEditTarget,
}) {
  const { queue, cards, consultations, paid, metrics, unscheduled } = day;
  const [view, setViewState] = useState(kept);
  const setView = (x) => setViewState((v) => (kept = { ...v, ...x }));
  const [dialog, setDialog] = useState(null); // { type: "outcome" | "reschedule", row }
  const [menu, setMenu] = useState(null); // { anchor, items: [[label, fn]] }
  const closeMenu = useCallback(() => setMenu(null), []);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const waiting = chatsState === "loading";
  const newToday = view.filter === "newToday"; // a plain list, without the tabs
  const only = newToday || view.filter === "replies"; // just this list: the rest of the page is hidden
  const tab = newToday ? "today" : view.tab || (queue.today.length || !queue.overdue.length ? "today" : "overdue");
  const rowsIn = (id) => newToday ? day.newToday : queue[id].filter((r) => inFilter(r, view.filter));
  const rows = tab === "completed" ? rowsIn(tab) : sortRows(rowsIn(tab), view.sort);
  const show = (filter) => {
    if (view.filter === filter) return setView({ filter: "all", tab: null }); // clicked again: show everything
    const has = (id) => queue[id].some((r) => inFilter(r, filter));
    setView({ filter, tab: !has("today") && has("overdue") ? "overdue" : "today" });
    if (filter !== "newToday" && filter !== "replies") smooth("sec-attention"); // those two lists move up under the cards
  };

  /* ----- saving ----- */

  // Writes go through the CRM's save queue. This waits for the server and reports
  // whether the change reached it; if not, it stays queued on this device.
  const confirmSaved = async (keys) => {
    await new Promise((r) => setTimeout(r, 60)); // let the save effect queue the change
    const stuck = () => keys.some(([coll, id]) => isStashed(coll, id));
    if (stuck()) await retryStash(); // a retry after a failure sends the kept write again right away
    else await flush();
    return stuck() ? { ok: false, error: "Couldn't reach the server, so this isn't saved yet. It's kept on this device and will retry by itself. You can also try again now." } : { ok: true };
  };
  const addEvents = (lead, events) =>
    setTimelines((t) => {
      const cur = t[lead.id] || buildTimeline(lead);
      const have = new Set(cur.map((e) => e.id));
      return { ...t, [lead.id]: [...events.filter((e) => !have.has(e.id)), ...cur] };
    });
  const patchLead = (id, patch) => setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const finish = async (keys, message) => {
    const saved = await confirmSaved(keys);
    if (saved.ok) {
      if (alive.current) setDialog(null);
      showToast(message);
    }
    return saved;
  };
  const gone = { ok: false, error: "This lead no longer exists." };

  const submitOutcome = async (row, { ids, ...o }) => {
    const lead = leads.find((l) => l.id === row.leadId);
    if (!lead) return gone;
    const input = { ...o, lead, row, now: new Date(), nextId: ids.next, eventIds: { done: ids.done, stage: ids.stage, next: ids.planned } };
    const res = applyOutcome({ ...input, followups });
    setFollowups((fs) => applyOutcome({ ...input, followups: fs }).followups);
    patchLead(lead.id, res.leadPatch);
    addEvents(lead, res.events);
    if (OUTCOMES[o.outcome].lost) onStage(lead.id, "Lost", { lostReason: o.reason });
    return finish(
      [["leads", lead.id], ...[row.taskId, res.nextTaskId].filter(Boolean).map((id) => ["followups", id])],
      o.next ? `${o.outcome} · next ${fmtIstWhen(o.next.due || o.next.reviewAt, new Date())}` : `Saved · ${o.outcome}`,
    );
  };

  // The existing forms take over. The task closes when the booking, purchase or payment is saved.
  const handoff = (row, to, outcome) => {
    setDialog(null);
    if (to === "booking" || to === "purchase") return onStageForm(row, to === "booking" ? "Consult booked" : "Won", outcome);
    onCustomerForm(row.leadId, to === "payment" ? "payment" : "extend", row.serviceId);
  };

  const submitReschedule = async (row, at, taskId) => {
    const lead = leads.find((l) => l.id === row.leadId);
    if (!lead) return gone;
    const now2 = new Date();
    const id = row.taskId || taskId;
    if (row.kind === "review") patchLead(lead.id, { waiting: { ...lead.waiting, reviewAt: at } });
    else if (row.taskId) setFollowups((fs) => snoozeTask(fs, id, at, now2));
    else {
      // Nothing was planned yet (a new lead, or money owed): this time becomes its task
      const task = { id, leadId: lead.id, type: row.type, action: row.kind === "payment" ? "Collect the payment due" : "First message", due: at, owner: lead.owner || "You", status: "open", createdAt: now2 };
      setFollowups((fs) => (fs.some((f) => f.id === id) ? fs.map((f) => (f.id === id ? { ...f, due: at } : f)) : [...fs, task]));
      patchLead(lead.id, { nextFollowUp: at });
    }
    addEvents(lead, [{ id: `ev-snooze-${row.id}-${at.getTime()}`, type: "followup", by: "You", at: now2, when: at, snoozed: true, action: row.action || row.reason }]);
    return finish([row.kind === "review" ? ["leads", lead.id] : ["followups", id]], `Rescheduled to ${fmtIstWhen(at, now2)}`);
  };

  const noReplyNeeded = (row) => {
    patchLead(row.leadId, { needsReply: false });
    addEvents(row.lead, [{ id: uid(), type: "edit", by: "You", at: new Date(), text: "Marked as no reply needed" }]);
    showToast(`${row.name} removed from customer replies`);
  };

  // One-off clear-out of everything from before today. Leads stay; undo puts it all back.
  const backlog = backlogOf(queue, now);
  const clearBacklog = () => {
    const { taskIds, replyLeadIds, waitLeadIds, newLeadsSince } = backlog;
    const before = new Map(leads.filter((l) => replyLeadIds.includes(l.id) || waitLeadIds.includes(l.id)).map((l) => [l.id, l]));
    const at = new Date();
    let rules;
    setFollowups((fs) => fs.map((f) => (taskIds.includes(f.id) && f.status === "open" ? { ...f, status: "cancelled", closedBy: "Cleared from My day", completedAt: at } : f)));
    setLeads((ls) => ls.map((l) => (!before.has(l.id) ? l : { ...l, ...(replyLeadIds.includes(l.id) ? { needsReply: false } : {}), ...(waitLeadIds.includes(l.id) ? { waiting: null } : {}) })));
    setRules((r) => { rules = r; return { ...r, newLeadsSince }; });
    setDialog(null);
    showToast(`Cleared ${backlog.rows.length} older item${backlog.rows.length === 1 ? "" : "s"} from My day`, () => {
      setFollowups((fs) => fs.map((f) => (taskIds.includes(f.id) && f.closedBy === "Cleared from My day" ? { ...f, status: "open", closedBy: null, completedAt: null } : f)));
      setLeads((ls) => ls.map((l) => (before.has(l.id) ? { ...l, needsReply: before.get(l.id).needsReply, waiting: before.get(l.id).waiting } : l)));
      setRules(() => rules);
      dismissToast();
    });
  };

  /* ----- rows ----- */

  const record = (row) => (row.consultId ? onOpenConsult(row.consultId, "outcome") : setDialog({ type: "outcome", row }));
  const rowMenu = (row, anchor) =>
    setMenu({
      anchor,
      items: [
        row.consultId ? ["Reschedule", () => onOpenConsult(row.consultId, "notes")] : row.kind !== "reply" && [row.due || row.since ? "Reschedule" : "Schedule follow-up", () => setDialog({ type: "reschedule", row })],
        row.kind === "reply" && ["No reply needed", () => noReplyNeeded(row)],
        row.customer?.due > 0 && ["Record payment", () => onCustomerForm(row.leadId, "payment")],
        ["Open profile", () => onOpenLead(row.leadId)],
        row.consultId && ["Delete consultation", () => onDeleteConsult(row.consultId)],
        row.lead?.stage !== "Won" && ["Delete lead", () => onDeleteLead(row.leadId)],
      ].filter(Boolean),
    });
  const taskRow = (row, line) => (
    <TaskRow key={row.id} row={row} now={now} line={line} onOpen={() => onOpenLead(row.leadId)} onWhatsApp={() => onOpenChat(row.chat)} onRecord={() => record(row)} onMenu={(anchor) => rowMenu(row, anchor)} />
  );

  const filterName = FILTERS.find(([id]) => id === view.filter)[1];
  const empty =
    view.filter !== "all" ? <Nothing title={`Nothing in “${filterName}”`} action="Show all tasks" onAction={() => setView({ filter: "all" })} />
      : tab === "completed" ? <Nothing title="Nothing completed yet today" />
      : tab === "overdue" ? <Nothing done title="Nothing overdue" />
      : queue.overdue.length ? <Nothing title="Nothing due today" action={`See ${queue.overdue.length} overdue`} onAction={() => setView({ tab: "overdue" })} />
      : <Nothing done title="You're all caught up." text="No pending actions for today." />;

  const next = cards.consultations.next;
  const box = PAID_BOXES.find(([id]) => id === view.paid);
  const dueNow = (list) => list.filter((r) => r.overdueBy || (r.due && fmtIstDay(r.due, now) === "Today")).length;
  const recent = unscheduled.filter((u) => u.recent).length;
  const figures = [
    ["Calls made", metrics.calls], ["Replies handled", waiting ? "–" : metrics.replies], ["Tasks completed", metrics.tasks], ["Consultations booked", metrics.booked],
    ["Customers converted", metrics.converted], ["Revenue collected", metrics.revenue == null ? "–" : fmtINR(metrics.revenue)],
  ];

  return (
    <>
    <div className="mx-auto max-w-[1240px] space-y-6 px-4 pb-14 pt-5 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="text-small leading-4 text-ink-4">{fmtIstLongDate(now)}</div>
          <h1 className="mt-1 text-title font-semibold tracking-[-0.01em] text-ink">{istGreeting(now)}{name ? `, ${name}` : ""}</h1>
          <p className="mt-1 text-body tabular-nums text-ink-3">
            {count(queue.today.length, "action")} due today · <span className={queue.overdue.length ? "text-red-700" : ""}>{queue.overdue.length} overdue</span> · {count(cards.consultations.total, "consultation")}
          </p>
        </div>
        <Revenue revenue={revenue} onEdit={onEditTarget} />
      </header>

      {status.error && <Failed onRetry={status.onRetry}>Couldn&apos;t refresh. This is the data from {fmtIstTime(status.updatedAt)}.</Failed>}
      {chatsState === "error" && <Failed onRetry={status.onRetryChats}>Couldn&apos;t load WhatsApp messages, so customer replies may be out of date.</Failed>}

      <section aria-label="Overview" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 min-[1100px]:grid-cols-5">
        <StatCard
          icon={UserPlus} label="New Leads" value={cards.newLeads.received} unit="today" active={newToday} onClick={() => show("newToday")}
          sub={cards.newLeads.needContact ? `${cards.newLeads.needContact} need first contact` : "All contacted"} tone={cards.newLeads.needContact ? "text-amber-700" : undefined}
        />
        <StatCard
          icon={MessageCircle} label="Customer Replies" value={waiting ? "–" : cards.replies.awaiting} unit="awaiting" active={view.filter === "replies"} onClick={() => show("replies")}
          sub={waiting ? "Loading" : cards.replies.late ? `${cards.replies.late} waiting too long` : "None waiting too long"} tone={cards.replies.late && !waiting ? "text-red-700" : undefined}
        />
        <StatCard
          icon={CalendarDays} label="Consultations" value={cards.consultations.total} unit="today" onClick={() => { if (only) setView({ filter: "all", tab: null }); setTimeout(() => smooth("sec-consults"), 60); /* once it is back on the page */ }}
          sub={!cards.consultations.total ? "None scheduled" : [`${cards.consultations.completed} completed`, next && (next.status === "live" ? "one in progress" : `next ${fmtIstTime(next.start)}`), !next && cards.consultations.toRecord > 0 && `${cards.consultations.toRecord} to record`].filter(Boolean).join(" · ")}
        />
        <StatCard
          icon={ListChecks} label="Follow-ups" value={cards.followups.today} unit="due today" active={view.filter === "followups"} onClick={() => show("followups")}
          sub={cards.followups.overdue ? `${cards.followups.overdue} overdue` : "None overdue"} tone={cards.followups.overdue ? "text-red-700" : undefined}
        />
        <StatCard
          icon={Wallet} label="Paid Customer Actions" value={cards.paid.customers} unit={cards.paid.customers === 1 ? "customer" : "customers"} active={view.filter === "paid"} onClick={() => show("paid")}
          sub={cards.paid.customers ? `${count(cards.paid.renewals, "renewal")} · ${count(cards.paid.other, "other action")}` : "Nothing due today"}
        />
      </section>

      {!only && <section id="sec-consults" aria-labelledby="h-consults" className="scroll-mt-16">
        <h2 id="h-consults" className={heading}>Today&apos;s consultations</h2>
        <div className="mt-2 overflow-hidden rounded-lg border border-line">
          <Consultations
            list={consultations} now={now} onOpen={onOpenLead} onConsult={onOpenConsult} onWhatsApp={onOpenChat}
            onMenu={(c, anchor) => setMenu({ anchor, items: [["Reschedule", () => onOpenConsult(c.id, "notes")], ["Record outcome", () => onOpenConsult(c.id, "outcome")], ["Open profile", () => onOpenLead(c.leadId)], c.start <= now ? ["Delete", () => onDeleteConsult(c.id)] : ["Cancel consult", () => onOpenConsult(c.id, "notes")]] })}
          />
        </div>
      </section>}

      <section id="sec-attention" aria-labelledby="h-attention" className="scroll-mt-16">
        <h2 id="h-attention" className={heading}>Needs your attention</h2>
        <div className="mt-2 overflow-hidden rounded-lg border border-line">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-3 py-2">
            {newToday ? <span id="tab-today" className="px-2.5 text-body font-medium text-brand-strong">{filterName} <span className="text-small font-normal tabular-nums">{waiting ? "" : rows.length}</span></span> : <div role="tablist" aria-label="Tasks" className="flex gap-1">
              {TABS.map(([id, label]) => (
                <button
                  key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="queue-panel" onClick={() => setView({ tab: id })}
                  className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-body transition-colors duration-150 ${tab === id ? "bg-brand-tint font-medium text-brand-strong" : "text-ink-3 hover:bg-surface-hover"}`}
                >
                  {label} <span className={`text-small tabular-nums ${id === "overdue" && rowsIn(id).length ? "font-medium text-red-700" : "font-normal"}`}>{waiting ? "" : rowsIn(id).length}</span>
                </button>
              ))}
            </div>}
            <div className="flex w-full min-w-0 gap-2 sm:w-auto">
              {!waiting && backlog.rows.length > 0 && <button type="button" onClick={() => setDialog({ type: "clear" })} className={small("ghost")}>Clear older items ({backlog.rows.length})</button>}
              {[["filter", "Show", FILTERS], ["sort", "Sort by", Object.entries(SORTS).map(([id, [label]]) => [id, label])]].slice(0, tab === "completed" ? 1 : 2).map(([key, label, options]) => (
                <select key={key} aria-label={label} value={view[key]} onChange={(e) => setView({ [key]: e.target.value })} className={`h-8 min-w-0 flex-1 rounded-md border bg-white px-2 text-small outline-none sm:flex-none ${key === "filter" && view.filter !== "all" ? "border-brand text-brand-strong" : "border-line-control text-ink-3"}`}>
                  {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
                </select>
              ))}
            </div>
          </div>
          <div id="queue-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {waiting ? <Skeleton /> : <Rows key={`${tab}|${view.filter}|${view.sort}`} rows={rows} empty={empty} render={(r) => taskRow(r)} />}
          </div>
        </div>
      </section>

      {!only && <>
      <section aria-labelledby="h-paid">
        <h2 id="h-paid" className={heading}>Paid customer actions</h2>
        {purchasesState === "error" && <div className="mt-2"><Failed onRetry={status.onRetryPurchases}>Couldn&apos;t load purchases, so balances and renewals may be missing.</Failed></div>}
        <div className="mt-2 overflow-hidden rounded-lg border border-line">
          <div className="grid grid-cols-2 gap-px bg-line lg:grid-cols-4">
            {PAID_BOXES.map(([id, label, Icon]) => {
              const on = view.paid === id;
              const list = paid[id];
              const due = dueNow(list);
              return (
                <button key={id} type="button" aria-expanded={on} aria-controls="paid-list" onClick={() => setView({ paid: on ? null : id })} className={`min-w-0 px-3 py-2.5 text-left transition-colors duration-150 ${on ? "bg-brand-tint" : "bg-white hover:bg-surface-subtle"}`}>
                  <span className="flex items-center gap-1.5 text-small leading-4 text-ink-3"><Icon className="h-3.5 w-3.5 shrink-0 text-brand" strokeWidth={1.75} /><span className="truncate" title={label}>{label}</span></span>
                  <span className="mt-1 flex flex-wrap items-baseline gap-x-2 tabular-nums">
                    <span className="text-title-sm font-semibold text-ink">{purchasesState === "loading" ? "–" : new Set(list.map((r) => r.leadId)).size}</span>
                    <span className={`text-small ${due ? "text-amber-700" : "text-ink-4"}`}>{id === "payments" && day.paidDue > 0 ? `${fmtINR(day.paidDue)} total` : due ? `${due} due now` : list.length ? "none due today" : ""}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {box && (
            <div id="paid-list" className="border-t border-line">
              {purchasesState === "loading" ? <Skeleton rows={2} /> : <Rows key={box[0]} rows={paid[box[0]]} empty={<Nothing title={box[3]} />} render={(r) => taskRow(r, purchaseLine(r))} />}
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="h-unscheduled">
        <h2 id="h-unscheduled" className="sr-only">Unscheduled leads</h2>
        {unscheduled.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-body text-ink-3"><CircleCheck className="h-4 w-4 text-emerald-600" strokeWidth={1.75} /> Every open lead has a next action.</div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line px-3 py-2.5">
            <CalendarClock className="h-4 w-4 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
            <div className="min-w-0 flex-1 text-body text-ink-2">
              <span className="font-semibold tabular-nums">{count(unscheduled.length, "lead")}</span> without a scheduled next action
              <div className="text-small leading-4 tabular-nums text-ink-4">{recent} active in the last 30 days · {unscheduled.length - recent} older</div>
            </div>
            <button type="button" onClick={onReviewUnscheduled} className={small()}>Review leads <ArrowRight className="h-3.5 w-3.5" /></button>
          </div>
        )}
      </section>

      <section aria-labelledby="h-performance">
        <h2 id="h-performance" className={heading}>Today&apos;s performance</h2>
        <dl className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 min-[1100px]:grid-cols-6">
          {figures.map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse justify-end bg-white px-3 py-2.5">
              <dt className="text-small leading-4 text-ink-4">{label}</dt>
              <dd className="text-title-sm font-semibold tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      </>}
    </div>

      {menu && (
        <FixedMenu anchor={menu.anchor} onClose={closeMenu} align="right" width={190}>
          {menu.items.map(([label, fn]) => <MenuItem key={label} onClick={() => { closeMenu(); fn(); }}>{label}</MenuItem>)}
        </FixedMenu>
      )}
      {dialog?.type === "outcome" && (
        <OutcomeDialog
          key={dialog.row.id} row={dialog.row} now={now} lastContact={lastContactOf(dialog.row.lead, timelines[dialog.row.leadId])}
          onCancel={() => setDialog(null)} onSubmit={(o) => submitOutcome(dialog.row, o)} onHandoff={(to, outcome) => handoff(dialog.row, to, outcome)}
        />
      )}
      {dialog?.type === "clear" && (
        <Modal title={`Clear ${backlog.rows.length} older item${backlog.rows.length === 1 ? "" : "s"}?`} onClose={() => setDialog(null)} width={420}>
          <div className="space-y-2 p-5 text-body text-ink-2">
            <p>Everything on this list from before today comes off My day: old follow-ups are closed, old chats are marked as needing no reply, and older new leads stop showing here.</p>
            <p className="text-small leading-4 text-ink-4">No lead is deleted, and money owed and consultations stay. Anything new from today still shows. You can undo for a few seconds.</p>
          </div>
          <div className="flex justify-end gap-2 px-5 pb-5">
            <SecondaryButton onClick={() => setDialog(null)}>Cancel</SecondaryButton>
            <button type="button" onClick={clearBacklog} className={btn("primary")}>Clear</button>
          </div>
        </Modal>
      )}
      {dialog?.type === "reschedule" && <RescheduleDialog key={dialog.row.id} row={dialog.row} now={now} onCancel={() => setDialog(null)} onSubmit={(at, id) => submitReschedule(dialog.row, at, id)} />}
    </>
  );
}
