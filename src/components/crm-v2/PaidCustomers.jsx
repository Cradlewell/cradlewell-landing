"use client";
/* Paid customers: the list, the customer page and everything recorded from them.
   The rules (use, balances, statuses, suggestions) live in ./customers.js; the
   dialogs are in ./customer-dialogs.jsx. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertCircle, ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, Baby, CalendarCheck, CalendarDays, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock, Download, HeartHandshake, IndianRupee, List, Mail, MessageCircle, MoreHorizontal, Pencil, Phone, PhoneCall, Plus, Printer,
  RefreshCw, RotateCcw, Search, SlidersHorizontal, Sprout, StickyNote, UserRound, Users, Wallet, X,
} from "lucide-react";
import { crmPath } from "@/lib/crm-host";
import { ACT_ICON, FixedMenu, MenuItem, MenuSep, SToggle, SecondaryButton, WhatsAppIcon, describeEvent, fmtINR, inputCls, openCall, uid } from "./CradlewellCRM";
import { fmtIstTime, fmtIstWhen, istDayDiff } from "./myday";
import {
  CARDS, EMPTY_FILTERS, PAYMENT_STATUS, SERVICE_STATUS, addDays, countServiceDays, customerTriggers, customersCsv, daysUntil, filterCount,
  lastServiceDay, matchesFilters, matchesSearch, sortCustomers, ymdIst,
} from "./customers";
import {
  AddPurchase, BookingDialog, CancelServiceDialog, Dash, DetailsDialog, Empty, FollowUpDialog, IconButton, MissedDialog, OrderValueDialog, PaymentDialog, Pill, Primary,
  RulesDialog, ServiceDialog, ServiceIcon, Small, StatusPill, TONE, bookingRow, count, fmtDay, num, serviceAction,
} from "./customer-dialogs";

/* ---------- Data ---------- */

async function request(body) {
  const res = await fetch("/api/crm/customers", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  if (res.status === 401) {
    window.location.href = crmPath("/crm/login");
    throw new Error("Signed out");
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || `Something went wrong (error ${res.status}). Try again.`);
  return j;
}

// Loaded once with the CRM (My day needs the suggested follow-ups), then kept fresh like the rest of it.
// shortcut: every change reloads all purchases; load one customer at a time past a few thousand orders.
export function useCustomerData() {
  const [state, setState] = useState({ data: null, error: null });
  const turn = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const data = await request();
      if (mine === turn.current) setState({ data, error: null });
      return data;
    } catch (e) {
      if (mine === turn.current) setState((s) => ({ ...s, error: e.message }));
      return null;
    }
  }, []);
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (document.hidden || Date.now() - last < 60000) return;
      last = Date.now();
      reload();
    };
    reload();
    const t = setInterval(refresh, 3 * 60000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(t); window.removeEventListener("focus", refresh); };
  }, [reload]);
  // One or more changes in order, then the fresh rows
  const act = useCallback(async (...actions) => {
    for (const a of actions) await request(a);
    return reload();
  }, [reload]);
  return { ...state, reload, act };
}

/* ---------- Small pieces ---------- */

// The website's brand purple, for this section only (the rest of the CRM keeps its own accent)
const BRAND = { "--cw-brand": "95 71 255", "--cw-brand-strong": "74 53 224", "--cw-brand-tint": "246 244 255", "--cw-brand-line": "214 207 255" };

function Progress({ pct, label }) {
  return (
    <span role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="block h-1.5 overflow-hidden rounded-full bg-surface-active">
      <span className={`block h-full rounded-full ${pct >= 100 ? "bg-emerald-600" : "bg-brand"}`} style={{ width: `${pct}%` }} />
    </span>
  );
}

// Text that shows more on hover or keyboard focus, drawn over the table instead of being cut off by it
function Tip({ text, children }) {
  const [at, setAt] = useState(null);
  const show = (e) => { const r = e.currentTarget.getBoundingClientRect(); setAt({ left: Math.min(r.left, window.innerWidth - 260), top: r.bottom + 6 }); };
  return (
    <span tabIndex={0} role="note" aria-label={text.join(", ")} onMouseEnter={show} onMouseLeave={() => setAt(null)} onFocus={show} onBlur={() => setAt(null)} className="inline-flex rounded-md">
      {children}
      {at && (
        <span aria-hidden="true" style={{ position: "fixed", ...at }} className="z-[75] w-max max-w-[244px] rounded-md bg-ink px-2.5 py-2 text-small leading-[18px] text-white shadow-float">
          {text.map((t, i) => <span key={i} className="block">{t}</span>)}
        </span>
      )}
    </span>
  );
}

function ServiceChips({ services, plain }) {
  const live = services.filter((s) => s.status !== "Cancelled");
  const shown = live.length ? live : services;
  if (!shown.length) return <Dash />;
  const extra = shown.length - 3;
  const more = <span className="inline-flex h-6 items-center rounded-md bg-brand-tint px-1.5 text-small font-medium text-brand-strong">+{extra}</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {shown.slice(0, 3).map((s) => (
        <span key={s.id} className="inline-flex h-6 max-w-[170px] items-center gap-1 rounded-md bg-surface-hover px-1.5 text-small text-ink-2">
          <ServiceIcon id={s.catalog_id} className="h-3 w-3 shrink-0 text-ink-4" />
          <span className="truncate">{s.name}</span>
        </span>
      ))}
      {extra > 0 && (plain ? more : <Tip text={shown.map((s) => `${s.name} · ${s.label}`)}>{more}</Tip>)}
    </span>
  );
}

const rowStatus = (c) => (c.status === "Upcoming" && c.services[0]?.label === "Dates needed" ? "Dates needed" : null);

/* ---------- List page ---------- */

const OVERVIEW = [
  ["total", "Total Paid Customers", Users],
  ["pregnancy", "Pregnancy Customers", Sprout],
  ["postpartum", "Postpartum Customers", Baby],
  ["active", "Active Customers", Activity],
  ["renewal", "Renewal Due", RefreshCw],
  ["due", "Payment Pending", Wallet],
];
const TABS = [["all", "All Customers"], ["P", "Pregnancy"], ["B", "Postpartum"]];
const TAB_COUNT = { all: "total", P: "pregnancy", B: "postpartum" };
// What each card shows: it replaces whatever was filtered
const CARD_VIEW = { total: {}, pregnancy: { tab: "P" }, postpartum: { tab: "B" }, active: { filters: { status: ["Active"] } }, renewal: { filters: { renewal: true } }, due: { filters: { due: true } } };
const COLUMNS = [["customer", "Customer", "w-[210px]"], ["stage", "Care Stage", "w-[140px]"], [null, "Purchased Services", "w-[260px]"], ["status", "Service Status", "w-[130px]"], ["paid", "Amount Paid", "w-[160px]"], ["expiry", "Next Expiry", "w-[110px]"], ["followup", "Next Follow-up", "w-[190px]"], ["owner", "Sales Owner", "w-[120px]"], [null, "Actions", "w-[120px]"]];
const PAGE = 25;
const FIRST_VIEW = { tab: "all", filters: EMPTY_FILTERS, query: "", sort: { key: "since", dir: "desc" }, page: 0 };

const filterBtn = (on) => `inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-small transition-colors duration-150 ${on ? "border-brand-line bg-brand-tint text-brand-strong" : "border-line-control bg-white text-ink-3 hover:border-line-strong hover:text-ink"}`;

function FilterMenu({ label, value, options, onChange, single }) {
  const [anchor, setAnchor] = useState(null);
  const close = useCallback(() => setAnchor(null), []);
  const names = options.filter(([v]) => value.includes(v)).map(([, name]) => name);
  return (
    <>
      <button type="button" aria-expanded={!!anchor} onClick={(e) => setAnchor(anchor ? null : e.currentTarget)} className={filterBtn(value.length > 0)}>
        {label}{names.length > 0 && <span className="max-w-[130px] truncate font-medium">{names.length > 1 ? names.length : names[0]}</span>}
        <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
      </button>
      {anchor && (
        <FixedMenu anchor={anchor} onClose={close} width={220}>
          {options.map(([v, name]) => {
            const picked = value.includes(v);
            return (
              <MenuItem key={v} onClick={() => { onChange(single ? (picked ? [] : [v]) : picked ? value.filter((x) => x !== v) : [...value, v]); if (single) close(); }}>
                <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center border ${single ? "rounded-full" : "rounded"} ${picked ? "border-brand bg-brand text-white" : "border-line-heavy"}`}>{picked && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                {name}{picked && <span className="sr-only"> (selected)</span>}
              </MenuItem>
            );
          })}
        </FixedMenu>
      )}
    </>
  );
}

function MoreFilters({ filters, set, owners }) {
  const [anchor, setAnchor] = useState(null);
  const close = useCallback(() => setAnchor(null), []);
  const on = [filters.renewal, filters.due, filters.owner.length, filters.boughtFrom || filters.boughtTo, filters.expiresFrom || filters.expiresTo].filter(Boolean).length;
  const range = (label, from, to) => (
    <fieldset className="px-2 pt-2">
      <legend className="pt-2 text-small text-ink-4">{label}</legend>
      <div className="mt-1 grid grid-cols-2 gap-1.5">
        <input type="date" aria-label={`${label} from`} value={filters[from]} max={filters[to] || undefined} onChange={(e) => set({ [from]: e.target.value })} className={`${inputCls} px-2`} />
        <input type="date" aria-label={`${label} to`} value={filters[to]} min={filters[from] || undefined} onChange={(e) => set({ [to]: e.target.value })} className={`${inputCls} px-2`} />
      </div>
    </fieldset>
  );
  return (
    <>
      <button type="button" aria-expanded={!!anchor} onClick={(e) => setAnchor(anchor ? null : e.currentTarget)} className={filterBtn(on > 0)}>
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> More{on > 0 && <span className="font-medium">{on}</span>}
      </button>
      {anchor && (
        <FixedMenu anchor={anchor} onClose={close} width={310}>
          <div className="space-y-1 pb-2">
            {[["renewal", "Renewal due"], ["due", "Payment pending"]].map(([k, label]) => (
              <div key={k} className="flex h-9 items-center justify-between px-2 text-body">{label}<SToggle on={filters[k]} onChange={(v) => set({ [k]: v })} label={label} /></div>
            ))}
            <label className="block px-2 text-small text-ink-4">Sales owner
              <select value={filters.owner[0] || ""} onChange={(e) => set({ owner: e.target.value ? [e.target.value] : [] })} className={`${inputCls} mt-1 px-2`}>
                <option value="">Anyone</option>
                {owners.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
            {range("Purchase date", "boughtFrom", "boughtTo")}
            {range("Service expiry date", "expiresFrom", "expiresTo")}
          </div>
        </FixedMenu>
      )}
    </>
  );
}

const PaidCell = ({ c }) => (
  <>
    {c.value ? <><span className="font-medium text-ink">{fmtINR(c.paid)}</span><span className="text-ink-4"> / {fmtINR(c.value)}</span></> : <span className="text-ink-4">{c.paid ? `${fmtINR(c.paid)} · no order value` : "No payment recorded"}</span>}
    {c.due > 0 && <span className="block text-small text-amber-700">{fmtINR(c.due)} due</span>}
    {c.refundDue > 0 && <span className="block text-small text-amber-700">{fmtINR(c.refundDue)} refund due</span>}
  </>
);
const ExpiryCell = ({ c, now }) => {
  if (!c.nextExpiry) return <Dash />;
  const left = daysUntil(c.nextExpiry, ymdIst(now));
  const soon = left <= 7;
  return <><span className={soon ? "font-medium text-amber-700" : "text-ink-2"}>{fmtDay(c.nextExpiry, now)}</span>{soon && <span className="block text-small text-amber-700">{left === 0 ? "Today" : `${count(left, "day")} left`}</span>}</>;
};
const FollowCell = ({ c, now }) =>
  c.nextTask ? <><span className={c.nextTask.due < now ? "text-red-700" : "text-ink-2"}>{fmtIstWhen(c.nextTask.due, now)}</span><span className="block truncate text-small text-ink-4" title={c.nextTask.action}>{c.nextTask.action}</span></> : <Dash />;

function Skeleton() {
  const bar = (w) => <div className={`h-3 animate-pulse rounded bg-surface-active motion-reduce:animate-none ${w}`} />;
  return (
    <div role="status" aria-label="Loading customers" className="mt-4 divide-y divide-line-subtle rounded-[10px] border border-line">
      {Array.from({ length: 7 }, (_, i) => <div key={i} className="flex h-16 items-center gap-6 px-4">{bar("w-40")}{bar("w-24")}{bar("hidden w-56 md:block")}{bar("ml-auto w-24")}</div>)}
    </div>
  );
}

function TabBar({ tabs, value, onChange, label }) {
  return (
    <div className="mt-6 flex gap-5 overflow-x-auto border-b border-line" role="tablist" aria-label={label}>
      {tabs.map(([id, name, badge]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)} className={`relative flex h-9 shrink-0 items-center gap-1.5 text-body transition-colors duration-150 ${value === id ? "font-medium text-ink" : "text-ink-4 hover:text-ink"}`}>
          {name}{badge != null && <span className="text-small font-normal tabular-nums text-ink-4">{badge}</span>}
          {value === id && <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-brand" />}
        </button>
      ))}
    </div>
  );
}

function CustomerList({ customers, ready, error, onRetry, catalog, view, setView, onOpen, onAdd, onRules, onWhatsApp, onMenu, now }) {
  const { tab, filters, query, sort, page } = view;
  const patch = (p) => setView((v) => ({ ...v, page: 0, ...p }));
  const setF = (p) => patch({ filters: { ...filters, ...p } });
  const counts = Object.fromEntries(Object.entries(CARDS).map(([k, fn]) => [k, customers.filter(fn).length]));
  const narrowed = tab !== "all" || filterCount(filters) > 0 || !!query.trim();
  const rows = sortCustomers(customers.filter((c) => (tab === "all" || c.stage === tab) && matchesFilters(c, filters) && matchesSearch(c.lead, query)), sort);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * PAGE, at * PAGE + PAGE);
  const owners = [...new Set(customers.map((c) => c.lead.owner || "Unassigned"))].sort();
  const clear = () => patch({ tab: "all", filters: EMPTY_FILTERS, query: "" });

  const wants = (id) => ({ tab: CARD_VIEW[id].tab || "all", filters: { ...EMPTY_FILTERS, ...CARD_VIEW[id].filters } });
  const isOn = (id) => !query.trim() && JSON.stringify({ tab, filters }) === JSON.stringify(wants(id));
  const pickCard = (id) => (isOn(id) ? clear() : patch({ ...wants(id), query: "" }));

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob(["﻿", customersCsv(rows)], { type: "text/csv;charset=utf-8" })); // the mark makes Excel read ₹ and names correctly
    const a = document.createElement("a");
    a.href = url;
    a.download = `paid-customers-${ymdIst(now)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="px-4 pb-16 pt-6 md:px-8 md:pt-8">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-[280px]">
          <h1 className="text-h1 font-medium leading-8 tracking-[-0.01em]">Paid Customers</h1>
          <p className="mt-0.5 text-body text-ink-4">Manage customer purchases, service utilisation, payments and renewals.</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <label className="flex h-8 min-w-[200px] flex-1 items-center gap-2 rounded-md border border-line-control bg-white px-2.5 focus-within:border-brand sm:w-[250px] sm:flex-none">
            <Search className="h-3.5 w-3.5 shrink-0 text-ink-4" aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => patch({ query: e.target.value })} placeholder="Name, mobile or customer ID" aria-label="Search customers by name, mobile number or customer ID" className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-placeholder focus-visible:outline-none" />
          </label>
          <IconButton label="Follow-up rules" onClick={onRules} disabled={!ready} className="border border-line-control bg-white disabled:opacity-40"><Clock className="h-4 w-4" /></IconButton>
          <SecondaryButton onClick={exportCsv} disabled={!ready || !rows.length}><Download className="h-3.5 w-3.5" /> Export</SecondaryButton>
          <Primary onClick={onAdd} disabled={!ready}><Plus className="h-3.5 w-3.5" /> Add Purchase</Primary>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 2xl:grid-cols-6">
        {OVERVIEW.map(([id, label, Icon]) => (
          <button key={id} type="button" aria-pressed={isOn(id)} onClick={() => pickCard(id)} className={`flex items-center gap-3 rounded-[10px] border px-3.5 py-3 text-left transition-colors duration-150 ${isOn(id) && id !== "total" ? "border-brand bg-brand-tint" : "border-line-control bg-white hover:border-line-heavy"}`}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand"><Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></span>
            <span className="min-w-0">
              <span className="block text-title font-semibold leading-6 tabular-nums text-ink">{ready ? counts[id] : "–"}</span>
              <span className="block text-small leading-4 text-ink-4">{label}</span>
            </span>
          </button>
        ))}
      </div>

      <TabBar label="Care stage" value={tab} onChange={(id) => patch({ tab: id })} tabs={TABS.map(([id, name]) => [id, name, ready ? `(${counts[TAB_COUNT[id]]})` : null])} />

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <FilterMenu single label="Care stage" value={tab === "all" ? [] : [tab]} options={TABS.slice(1)} onChange={(v) => patch({ tab: v[0] || "all" })} />
        <FilterMenu label="Combination" value={filters.mix} options={["Nurse Only", "Nurse + Experts", "Experts Only", "Single Service", "Multiple Services"].map((x) => [x, x])} onChange={(mix) => setF({ mix })} />
        <FilterMenu label="Service" value={filters.service} options={catalog.map((k) => [k.id, k.name])} onChange={(service) => setF({ service })} />
        <FilterMenu label="Status" value={filters.status} options={SERVICE_STATUS.map((x) => [x, x])} onChange={(status) => setF({ status })} />
        <FilterMenu label="Payment" value={filters.payment} options={PAYMENT_STATUS.map((x) => [x, x])} onChange={(payment) => setF({ payment })} />
        <MoreFilters filters={filters} set={setF} owners={owners} />
        {narrowed && <button type="button" onClick={clear} className="h-8 px-2 text-small font-medium text-brand hover:text-brand-strong">Clear filters</button>}
        <span role="status" className="ml-auto text-small tabular-nums text-ink-4">{ready && count(rows.length, "customer")}</span>
      </div>

      {error && ready && <div role="alert" className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-small text-amber-900">Couldn&apos;t refresh. Showing what was loaded earlier. <button type="button" onClick={onRetry} className="font-medium underline underline-offset-2">Try again</button></div>}
      {!ready && !error && <Skeleton />}
      {!ready && error && <div className="mt-4" role="alert"><Empty icon={AlertCircle} title="Couldn't load paid customers" action={<Primary onClick={onRetry}><RotateCcw className="h-3.5 w-3.5" /> Try again</Primary>}>{error}</Empty></div>}
      {ready && !customers.length && <div className="mt-4"><Empty icon={Users} title="No paid customers yet" action={<Primary onClick={onAdd}><Plus className="h-3.5 w-3.5" /> Add Purchase</Primary>}>A lead appears here once their first payment is recorded.</Empty></div>}
      {ready && customers.length > 0 && !rows.length && <div className="mt-4"><Empty icon={Search} title={query.trim() ? `No customers match “${query.trim()}”` : "No customers match these filters"} action={<Small onClick={clear}>Clear filters</Small>} /></div>}

      {ready && rows.length > 0 && (
        <>
          {/* Phones and small tablets: one card per customer */}
          <ul className="mt-3 divide-y divide-line-subtle rounded-[10px] border border-line lg:hidden" aria-label="Paid customers">
            {shown.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onOpen(c.id)} className="block w-full space-y-2 px-4 py-3 text-left hover:bg-surface-subtle">
                  <span className="flex items-start gap-3">
                    <span className="min-w-0 flex-1"><span className="block truncate text-body-lg font-medium">{c.lead.name}</span><span className="block text-small text-ink-4">{c.lead.customerId} · {c.detail || c.title}</span></span>
                    <StatusPill status={c.status} label={rowStatus(c)} />
                  </span>
                  <ServiceChips services={c.services} plain />
                  <span className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-body tabular-nums"><span><PaidCell c={c} /></span>{c.nextExpiry && <span className="text-right text-small"><span className="text-ink-4">Expires </span><ExpiryCell c={c} now={now} /></span>}</span>
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-3 hidden overflow-x-auto rounded-[10px] border border-line lg:block">
            <table className="w-full min-w-[1440px] table-fixed border-separate border-spacing-0 text-body">
              <thead>
                <tr className="text-left text-small text-ink-4">
                  {COLUMNS.map(([key, label, w], i) => (
                    <th key={label} scope="col" aria-sort={key && sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined} className={`h-9 border-b border-line bg-surface-subtle px-3 font-medium ${w} ${i === 0 ? "sticky left-0 z-10" : ""}`}>
                      {key ? (
                        <button type="button" onClick={() => patch({ sort: { key, dir: sort.key === key && sort.dir === "asc" ? "desc" : "asc" } })} className={`inline-flex items-center gap-1 hover:text-ink ${sort.key === key ? "text-ink" : ""}`}>
                          {label}{sort.key === key ? (sort.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                        </button>
                      ) : label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {shown.map((c) => (
                  <tr key={c.id} tabIndex={0} aria-label={`Open ${c.lead.name}`} onClick={() => onOpen(c.id)} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") onOpen(c.id); }} className="group cursor-pointer align-middle [&:last-child>td]:border-b-0 [&>td]:h-[60px] [&>td]:border-b [&>td]:border-line-subtle [&>td]:px-3 [&>td]:py-2">
                    <td className="sticky left-0 z-10 border-r bg-white group-hover:bg-surface-subtle">
                      <span className="block truncate font-medium text-ink">{c.lead.name}</span>
                      <span className="block text-small text-ink-4">{c.lead.customerId}</span>
                    </td>
                    <td className="group-hover:bg-surface-subtle"><span className="block text-ink-2">{c.title}</span>{c.detail && <span className="block truncate text-small text-ink-4" title={c.detail}>{c.detail}</span>}</td>
                    <td className="group-hover:bg-surface-subtle"><ServiceChips services={c.services} /></td>
                    <td className="group-hover:bg-surface-subtle"><span className="flex flex-col items-start gap-1"><StatusPill status={c.status} label={rowStatus(c)} />{c.renewalDue && <span className="inline-flex items-center gap-1 text-small text-amber-700"><RefreshCw className="h-3 w-3" aria-hidden="true" /> Renewal due</span>}</span></td>
                    <td className="group-hover:bg-surface-subtle"><PaidCell c={c} /></td>
                    <td className="group-hover:bg-surface-subtle"><ExpiryCell c={c} now={now} /></td>
                    <td className="group-hover:bg-surface-subtle"><FollowCell c={c} now={now} /></td>
                    <td className="truncate text-ink-3 group-hover:bg-surface-subtle">{c.lead.owner || <span className="text-ink-4">Unassigned</span>}</td>
                    <td className="group-hover:bg-surface-subtle" onClick={(e) => e.stopPropagation()}>
                      <span className="flex items-center">
                        <IconButton label={`Call ${c.lead.name}`} onClick={() => openCall(c.lead.phone)}><Phone className="h-4 w-4" /></IconButton>
                        <IconButton label={`WhatsApp ${c.lead.name}`} onClick={() => onWhatsApp(c.lead.phone)}><WhatsAppIcon className="h-4 w-4" /></IconButton>
                        <IconButton label={`More for ${c.lead.name}`} onClick={(e) => onMenu(c, e.currentTarget)}><MoreHorizontal className="h-4 w-4" /></IconButton>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <nav aria-label="Pages" className="mt-3 flex items-center justify-end gap-2 text-small tabular-nums text-ink-4">
              {at * PAGE + 1}–{Math.min(rows.length, at * PAGE + PAGE)} of {rows.length}
              <IconButton label="Previous page" disabled={at === 0} onClick={() => setView((v) => ({ ...v, page: at - 1 }))} className="border border-line-control disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></IconButton>
              <IconButton label="Next page" disabled={at >= pages - 1} onClick={() => setView((v) => ({ ...v, page: at + 1 }))} className="border border-line-control disabled:opacity-40"><ChevronRight className="h-4 w-4" /></IconButton>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

/* ---------- Customer page: tabs ---------- */

const Card = ({ title, action, children, className = "" }) => (
  <section className={`rounded-[10px] border border-line-control bg-white p-4 ${className}`}>
    {title && <div className="mb-3 flex min-h-[28px] items-center justify-between gap-2"><h2 className="text-body-lg font-semibold">{title}</h2>{action}</div>}
    {children}
  </section>
);
const Facts = ({ rows }) => (
  <dl className="grid grid-cols-[minmax(96px,auto)_1fr] gap-x-4 gap-y-2 text-body">
    {rows.map(([k, v]) => <React.Fragment key={k}><dt className="text-ink-4">{k}</dt><dd className="min-w-0 break-words text-ink">{v || <Dash />}</dd></React.Fragment>)}
  </dl>
);
const EditButton = (props) => <Small {...props}><Pencil className="h-3 w-3" /> Edit</Small>;

function Overview({ c, latest, now, rules, go, dialog }) {
  const l = c.lead;
  const needs = customerTriggers(c, rules, now);
  const b = c.nextBooking;
  const button = (t) => {
    const s = c.services.find((x) => x.id === t.serviceId);
    if (t.trigger === "payment") return <Small onClick={() => dialog({ type: "payment", orderId: t.orderId })}>Record payment</Small>;
    if (t.trigger === "notStarted") return <Small onClick={() => dialog({ type: "booking", serviceId: s.id })}>Schedule session</Small>;
    if (t.trigger === "expiry" || t.trigger === "sessions") return <Small onClick={() => dialog({ type: "extend", s })}>{s.kind === "nursing" ? "Extend service" : "Add sessions"}</Small>;
    return <Small onClick={() => openCall(l.phone)}><Phone className="h-3 w-3" /> Call</Small>;
  };
  return (
    <div className="space-y-4">
      {needs.length > 0 && (
        <Card title="Needs attention">
          <ul className="-my-1 divide-y divide-line-subtle">
            {needs.map((t) => <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 text-body"><span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${t.priority === "Low" ? "bg-line-heavy" : "bg-amber-500"}`} /><span className="min-w-[180px] flex-1">{t.action}</span>{button(t)}</li>)}
          </ul>
        </Card>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Card title="Active services" className="lg:col-span-2" action={<Small onClick={() => go("services")}>View all</Small>}>
          {c.activeCount ? (
            <ul className="space-y-3">
              {c.services.filter((s) => s.status === "Active").map((s) => (
                <li key={s.id} className="flex items-center gap-3">
                  <ServiceIcon id={s.catalog_id} className="h-4 w-4 shrink-0 text-brand" />
                  <span className="min-w-0 flex-1"><span className="flex justify-between gap-3 text-body"><span className="truncate font-medium">{s.name}</span><span className="shrink-0 tabular-nums text-ink-3">{count(s.left, s.unit)} left</span></span><span className="mt-1.5 block"><Progress pct={s.pct} label={`${s.name} used`} /></span></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-body text-ink-4">No active services.{c.services.some((s) => s.status === "Upcoming") ? " Upcoming ones are under Purchased Services." : ""}</p>}
        </Card>
        <Card title="Coming up">
          <Facts rows={[
            ["Next booking", b ? <>{fmtIstWhen(b.start_at, now)}<span className="block text-small text-ink-4">{b.service.name}{b.professional ? ` · ${b.professional}` : ""}</span></> : "No upcoming bookings"],
            ["Next follow-up", c.nextTask ? <>{fmtIstWhen(c.nextTask.due, now)}<span className="block text-small text-ink-4">{c.nextTask.action}</span></> : "None"],
            ["Latest contact", latest ? <>{fmtIstWhen(latest.at, now)}<span className="block text-small text-ink-4">{latest.title}</span></> : null],
          ]} />
        </Card>
        <Card title="Personal information" action={<EditButton onClick={() => dialog({ type: "details" })} />}>
          <Facts rows={[["Phone", l.phone], ["Email", l.email], ["Area", l.zone], ["Address", l.address], ["Lead source", l.source], ["Sales owner", l.owner || "Unassigned"], ["Customer since", c.since ? fmtDay(ymdIst(c.since), now) : null]]} />
        </Card>
        <Card title={c.stage === "P" ? "Pregnancy" : "Baby"} action={<EditButton onClick={() => dialog({ type: "details" })} />}>
          <Facts rows={[["Care stage", c.title], [c.stage === "P" ? "Progress" : "Age", c.detail], c.stage === "P" ? ["Due date", l.dueDate ? fmtDay(ymdIst(l.dueDate), now) : null] : ["Birth date", l.babyDob ? fmtDay(ymdIst(l.babyDob), now) : null], ["Babies", l.babies], ["Hospital", l.hospital]]} />
        </Card>
        <Card title="Purchases" action={<Small onClick={() => go("payments")}>View payments</Small>}>
          <ul className="space-y-2.5 text-body">
            {c.purchases.slice(0, 4).map((p) => <li key={p.id} className="flex items-start justify-between gap-3"><span className="min-w-0"><span className="block truncate">{p.name || "Order"}</span><span className="block text-small text-ink-4">{p.orderNo} · {p.at ? fmtDay(ymdIst(p.at), now) : "No date"}</span></span><span className="shrink-0 tabular-nums">{p.known ? fmtINR(p.value) : <Dash />}</span></li>)}
            {!c.purchases.length && <li className="text-ink-4">No purchase recorded</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function ServiceCard({ s, now, order, menu, go, dialog }) {
  const nursing = s.kind === "nursing";
  const open = s.state === "open" && s.status !== "Completed";
  const facts = [
    ["Purchased on", order?.at && fmtDay(ymdIst(order.at), now)],
    ["Start", s.start_date ? fmtDay(s.start_date, now) : !nursing && s.bookings[0] ? fmtDay(ymdIst(s.bookings[0].start_at), now) : null],
    [nursing ? "End" : "Valid until", s.expiry ? <span className={open && s.daysLeft <= 7 ? "font-medium text-amber-700" : ""}>{fmtDay(s.expiry, now)}</span> : nursing ? null : "No expiry"],
    ...(nursing ? [] : [["Next appointment", s.next && fmtIstWhen(s.next.start_at, now)], ["Booked", s.booked || null]]),
    ...(s.missed ? [["Missed or on hold", count(s.missed, "day")]] : []),
  ];
  return (
    <article className="flex flex-col rounded-[10px] border border-line-control bg-white p-4" aria-label={s.name}>
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand"><ServiceIcon id={s.catalog_id} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-body-lg font-semibold">{s.name}</h3>
          <p className="text-small text-ink-4">{[s.professional || (nursing ? "No nurse assigned" : "No expert assigned"), nursing && s.shift && (s.shift === "24 hrs" ? "24 hours" : `${s.shift} shift`), nursing && s.shift_time].filter(Boolean).join(" · ")}</p>
        </div>
        <StatusPill status={s.status} label={s.label} />
        <IconButton label={`More for ${s.name}`} onClick={(e) => menu(s, e.currentTarget)} className="-mr-1 -mt-1"><MoreHorizontal className="h-4 w-4" /></IconButton>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 tabular-nums">
        {[["Purchased", s.total], ["Completed", s.total ? s.done : null], ["Remaining", s.left]].map(([k, v]) => <div key={k}><dt className="text-small text-ink-4">{k}</dt><dd className="text-title-sm font-semibold leading-6">{v ?? <Dash />}{v != null && <span className="text-small font-normal text-ink-4"> {s.unit}{v === 1 ? "" : "s"}</span>}</dd></div>)}
      </dl>
      <div className="mt-2 flex items-center gap-3"><span className="flex-1"><Progress pct={s.pct} label={`${s.name} completed`} /></span><span className="w-9 text-right text-small font-medium tabular-nums text-ink-3">{s.pct}%</span></div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-small sm:grid-cols-3">
        {facts.map(([k, v]) => <div key={k}><dt className="text-ink-4">{k}</dt><dd className="text-ink-2">{v || <Dash />}</dd></div>)}
      </dl>
      {s.notes && <p className="mt-3 text-small text-ink-3">{s.notes}</p>}
      {s.fromSale && <p className="mt-3 text-small text-ink-4">Worked out from the sale record. <button type="button" onClick={() => dialog({ type: "service", s })} className="font-medium text-brand hover:text-brand-strong">Check details</button></p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {!nursing && open && s.toBook > 0 && <Primary small onClick={() => dialog({ type: "booking", serviceId: s.id })}><CalendarPlus className="h-3.5 w-3.5" /> Schedule session</Primary>}
        {s.total && s.status !== "Cancelled" && <Small onClick={() => dialog({ type: "extend", s })}>{nursing ? "Extend service" : "Add sessions"}</Small>}
        <Small onClick={() => go("bookings", s.id)}>View bookings</Small>
        <Small onClick={() => dialog({ type: "service", s })}>{s.total ? "View service details" : "Add dates"}</Small>
      </div>
    </article>
  );
}

const Segment = ({ options, value, onChange, label }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
    {options.map(([id, name]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`h-7 rounded-md px-2.5 text-small transition-colors duration-150 ${value === id ? "bg-brand-tint font-medium text-brand-strong" : "text-ink-3 hover:bg-surface-hover"}`}>{name}</button>)}
  </div>
);

const BOOKING_LABEL = { scheduled: "Scheduled", completed: "Completed", no_show: "No-show", cancelled: "Cancelled" };
const BOOKING_TONE = { scheduled: "brand", completed: "green", no_show: "amber", cancelled: "grey" };
const BOOKING_FILTERS = {
  all: ["All", () => true, null],
  upcoming: ["Upcoming", (b) => b.status === "scheduled", ["Active", "Upcoming", "On hold"]],
  completed: ["Completed", (b) => b.status === "completed", ["Completed"]],
  cancelled: ["Cancelled", (b) => b.status === "cancelled" || b.status === "no_show", ["Cancelled"]],
  moved: ["Rescheduled", (b) => b.moved_from?.length > 0, []],
};
const td = "h-12 border-b border-line-subtle px-3 py-2";

function BookingMonth({ month, setMonth, rows, runs, now }) {
  const first = new Date(`${month}-01T00:00:00Z`);
  const blanks = (first.getUTCDay() + 6) % 7; // weeks start on Monday
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const move = (by) => setMonth(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + by, 1)).toISOString().slice(0, 7));
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px]">
        <div className="mb-2 flex items-center gap-1">
          <IconButton label="Previous month" onClick={() => move(-1)}><ChevronLeft className="h-4 w-4" /></IconButton>
          <span role="status" className="w-36 text-center text-body font-medium">{first.toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" })}</span>
          <IconButton label="Next month" onClick={() => move(1)}><ChevronRight className="h-4 w-4" /></IconButton>
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-[10px] border border-line bg-line">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="bg-surface-subtle px-2 py-1.5 text-small text-ink-4">{d}</div>)}
          {Array.from({ length: blanks }, (_, i) => <div key={`b${i}`} className="bg-white" />)}
          {Array.from({ length: days }, (_, i) => {
            const ymd = `${month}-${String(i + 1).padStart(2, "0")}`;
            return (
              <div key={ymd} className="min-h-[76px] min-w-0 space-y-1 bg-white p-1.5">
                <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-small tabular-nums ${ymd === ymdIst(now) ? "bg-brand text-white" : "text-ink-4"}`}>{i + 1}</span>
                {runs.filter((s) => ymd >= s.start_date && ymd <= (s.end_date || s.start_date) && countServiceDays(ymd, ymd, s.sundays_off)).map((s) => <span key={s.id} title={s.name} className="block truncate rounded bg-surface-hover px-1 text-caption leading-[18px] text-ink-3">{s.name}</span>)}
                {rows.filter((b) => ymdIst(b.start_at) === ymd).map((b) => <span key={b.id} title={`${b.s.name} · ${BOOKING_LABEL[b.status]}`} className={`block truncate rounded px-1 text-caption leading-[18px] ${TONE[BOOKING_TONE[b.status]]}`}>{fmtIstTime(b.start_at)} {b.s.name}</span>)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Bookings({ c, now, serviceId, clearService, dialog, setBooking }) {
  const [filter, setFilter] = useState("all");
  const [view, setView] = useState("list");
  const [month, setMonth] = useState(() => ymdIst(now).slice(0, 7));
  const [, test, runStatus] = BOOKING_FILTERS[filter];
  const services = c.services.filter((s) => !serviceId || s.id === serviceId);
  const rows = services.flatMap((s) => s.bookings.map((b) => ({ ...b, s }))).filter(test).sort((a, b) => (a.start_at < b.start_at ? 1 : -1) * (filter === "upcoming" ? -1 : 1));
  // Nursing runs every day between its dates, so it's one line rather than a booking per day
  const runs = services.filter((s) => s.kind === "nursing" && s.start_date && (!runStatus || runStatus.includes(s.status)));
  const one = serviceId && c.services.find((s) => s.id === serviceId);
  const canBook = c.services.some((s) => s.toBook > 0 && s.state === "open");
  const book = () => dialog({ type: "booking", serviceId: one?.toBook > 0 ? one.id : undefined });
  const started = (b) => new Date(b.start_at) <= now;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segment label="Booking status" value={filter} onChange={setFilter} options={Object.entries(BOOKING_FILTERS).map(([id, [name]]) => [id, name])} />
        {one && <button type="button" onClick={clearService} aria-label={`Showing ${one.name} only. Show all services`} className="inline-flex h-7 items-center gap-1 rounded-md border border-brand-line bg-brand-tint px-2 text-small text-brand-strong">{one.name} <X className="h-3 w-3" /></button>}
        <span className="ml-auto flex items-center gap-1">
          <IconButton label="List view" aria-pressed={view === "list"} onClick={() => setView("list")} className={view === "list" ? "bg-surface-active" : ""}><List className="h-4 w-4" /></IconButton>
          <IconButton label="Calendar view" aria-pressed={view === "calendar"} onClick={() => setView("calendar")} className={view === "calendar" ? "bg-surface-active" : ""}><CalendarDays className="h-4 w-4" /></IconButton>
          {canBook && <Primary className="ml-1" onClick={book}><CalendarPlus className="h-3.5 w-3.5" /> Schedule session</Primary>}
        </span>
      </div>
      {view === "calendar" ? <BookingMonth month={month} setMonth={setMonth} rows={rows} runs={runs} now={now} /> : rows.length + runs.length === 0 ? (
        <Empty icon={CalendarCheck} title={filter === "upcoming" ? "No upcoming bookings" : "No bookings here"} action={canBook ? <Small onClick={book}>Schedule session</Small> : null}>{canBook ? "Some purchased sessions are waiting to be scheduled." : null}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-line">
          <table className="w-full min-w-[960px] border-separate border-spacing-0 text-body [&>tbody>tr:last-child>td]:border-b-0">
            <thead><tr>{["Service", "Nurse or expert", "Date", "Time", "Status", "Attendance", "Actions"].map((h) => <th key={h} scope="col" className="h-9 whitespace-nowrap border-b border-line bg-surface-subtle px-3 text-left text-small font-medium text-ink-4">{h}</th>)}</tr></thead>
            <tbody>
              {runs.map((s) => (
                <tr key={s.id}>
                  <td className={`${td} font-medium`}>{s.name}</td>
                  <td className={`${td} text-ink-3`}>{s.professional || "Not assigned"}</td>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{fmtDay(s.start_date, now)} – {fmtDay(s.end_date, now)}<span className="block text-small text-ink-4">{s.sundays_off ? "Daily except Sundays" : "Every day"}</span></td>
                  <td className={`${td} whitespace-nowrap`}>{s.shift_time || s.shift || <Dash />}</td>
                  <td className={td}><StatusPill status={s.status} label={s.label} /></td>
                  <td className={`${td} tabular-nums text-ink-3`}>{s.total ? `${s.done} of ${count(s.total, "day")}` : <Dash />}{s.missed > 0 && <span className="block text-small text-amber-700">{s.missed} missed</span>}</td>
                  <td className={td}><span className="flex gap-1.5"><Small onClick={() => dialog({ type: "service", s })}>Reschedule</Small>{s.status === "Active" && s.done > 0 && <Small onClick={() => dialog({ type: "missed", s })}>Missed day</Small>}</span></td>
                </tr>
              ))}
              {rows.map((b) => (
                <tr key={b.id}>
                  <td className={`${td} font-medium`}>{b.s.name}{b.mode && <span className="block text-small font-normal text-ink-4">{b.mode}</span>}</td>
                  <td className={`${td} text-ink-3`}>{b.professional || "Not assigned"}</td>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{fmtDay(ymdIst(b.start_at), now)}{b.moved_from?.length > 0 && <span className="block text-small text-ink-4">was {fmtDay(ymdIst(b.moved_from.at(-1).at), now)}</span>}</td>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>{fmtIstTime(b.start_at)} · {b.duration} min</td>
                  <td className={td}><Pill tone={BOOKING_TONE[b.status]}>{BOOKING_LABEL[b.status]}</Pill></td>
                  <td className={`${td} text-ink-3`}>{b.status === "completed" ? "Attended" : b.status === "no_show" ? "Did not attend" : b.status === "scheduled" && started(b) ? <span className="text-amber-700">Needs confirming</span> : <Dash />}</td>
                  <td className={td}>
                    <span className="flex flex-wrap gap-1.5">
                      {b.status === "scheduled" && started(b) && <><Small onClick={() => setBooking(b, "completed")}><Check className="h-3 w-3" /> Completed</Small><Small onClick={() => setBooking(b, "no_show")}>No-show</Small></>}
                      {b.status === "scheduled" && <><Small onClick={() => dialog({ type: "booking", booking: b })}>Reschedule</Small><Small onClick={() => setBooking(b, "cancelled")}>Cancel</Small></>}
                      {(b.status === "completed" || b.status === "no_show") && <Small onClick={() => setBooking(b, "scheduled")}>Undo</Small>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-small text-ink-4">A session counts as used only when it&apos;s marked Completed. Nursing days count once the day is over, less any missed days.</p>
    </div>
  );
}

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
// Opens a printable receipt (Print → Save as PDF to send it)
function printReceipt(c, p, pay) {
  const w = window.open("", "_blank", "width=720,height=820");
  if (!w) return false;
  const refund = pay.amount < 0;
  const row = (k, v) => (v ? `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>` : "");
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${refund ? "Refund" : "Receipt"} ${esc(p.orderNo)}</title><style>body{font:14px/1.5 system-ui,sans-serif;color:#1a1a2e;max-width:560px;margin:40px auto;padding:0 24px}h1{font-size:20px;margin:0}header{border-bottom:2px solid #5f47ff;padding-bottom:12px;margin-bottom:20px}table{width:100%;border-collapse:collapse}td{padding:7px 0;border-bottom:1px solid #eee;vertical-align:top}td:last-child{text-align:right}.t td{font-weight:600;font-size:16px}p{color:#6b7280;font-size:12px}</style></head><body><header><h1>Cradlewell</h1>${refund ? "Refund receipt" : "Payment receipt"}</header><table>${row("Customer", `${c.lead.name} (${c.lead.customerId})`)}${row("Order", p.orderNo)}${row("Services", p.services.map((s) => s.name).join(", "))}${row("Date", fmtDay(pay.paid_at))}${row("Method", pay.method)}${row("Reference", pay.reference)}<tr class="t"><td>${refund ? "Refunded" : "Received"}</td><td>${esc(fmtINR(Math.abs(pay.amount)))}</td></tr>${row("Order value", p.known ? fmtINR(p.value) : "")}${row("Outstanding on this order", p.known ? fmtINR(p.due) : "")}</table><p>This is a payment receipt, not a tax invoice.</p></body></html>`);
  w.document.close();
  w.focus();
  w.print();
  return true;
}

function Payments({ c, now, dialog, showToast }) {
  if (!c.purchases.length) return <Empty icon={IndianRupee} title="No purchase recorded" action={<Primary onClick={() => dialog({ type: "purchase" })}><Plus className="h-3.5 w-3.5" /> Add Purchase</Primary>}>This customer was marked as won without an order.</Empty>;
  return (
    <div className="space-y-4">
      {c.purchases.map((p) => {
        const totals = [
          ["Order value", p.known ? fmtINR(p.value) : "Not recorded"],
          ["Discount", p.discount ? fmtINR(p.discount) : "—"],
          ["Amount received", fmtINR(p.paid)],
          p.refundDue ? ["Refund due", fmtINR(p.refundDue), true] : ["Outstanding", p.known ? fmtINR(p.due) : "—", p.due > 0],
        ];
        return (
          <Card key={p.id}>
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-[200px] flex-1">
                <h3 className="flex flex-wrap items-center gap-2 text-body-lg font-semibold">{p.orderNo} <StatusPill status={p.status} /></h3>
                <p className="mt-0.5 text-small text-ink-4">{p.at ? fmtDay(ymdIst(p.at), now) : "No date"} · {p.services.map((s) => s.name).join(", ")}{p.name && p.services.some((s) => s.fromSale) ? ` · sold as “${p.name}”` : ""}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {!p.known && <Small onClick={() => dialog({ type: "value", p })}>Set order value</Small>}
                {p.paid > 0 && <Small onClick={() => dialog({ type: "refund", orderId: p.id })}>Record refund</Small>}
                {p.due > 0 && <Primary small onClick={() => dialog({ type: "payment", orderId: p.id })}>Record payment</Primary>}
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 border-y border-line-subtle py-3 text-body tabular-nums sm:grid-cols-4">
              {totals.map(([k, v, warn]) => <div key={k}><dt className="text-small text-ink-4">{k}</dt><dd className={`font-medium ${warn ? "text-amber-700" : ""}`}>{v}</dd></div>)}
            </dl>
            {p.payments.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-separate border-spacing-0 text-body">
                  <thead><tr className="text-left text-small text-ink-4">{["Date", "Amount", "Method", "Reference", "Recorded by", "Receipt"].map((h) => <th key={h} scope="col" className="h-9 pr-3 font-medium">{h}</th>)}</tr></thead>
                  <tbody>
                    {p.payments.map((x) => (
                      <tr key={x.id} className="[&>td]:border-t [&>td]:border-line-subtle [&>td]:py-2 [&>td]:pr-3">
                        <td className="whitespace-nowrap tabular-nums">{fmtDay(x.paid_at, now)}</td>
                        <td className="whitespace-nowrap font-medium tabular-nums">{x.amount < 0 ? `− ${fmtINR(-x.amount)} refund` : fmtINR(x.amount)}</td>
                        <td className="text-ink-3">{x.method || <Dash />}</td>
                        <td className="break-all text-ink-3">{x.reference || <Dash />}</td>
                        <td className="text-ink-3">{x.created_by || "Sale record"}{x.notes && !x.fromSale && <span className="block text-small text-ink-4">{x.notes}</span>}</td>
                        <td><Small aria-label={`Receipt for ${fmtINR(Math.abs(x.amount))}`} onClick={() => { if (!printReceipt(c, p, x)) showToast("Allow pop-ups for this site to open the receipt"); }}><Printer className="h-3 w-3" /> Receipt</Small></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="pt-3 text-body text-ink-4">No payment received yet.</p>}
          </Card>
        );
      })}
    </div>
  );
}

const KINDS = { call: "Calls", whatsapp: "WhatsApp", note: "Notes", consult: "Consultations", purchase: "Purchases", payment: "Payments", renewal: "Renewals" };
const KIND_ICON = { call: PhoneCall, whatsapp: MessageCircle, note: StickyNote, consult: CalendarCheck, payment: IndianRupee, purchase: HeartHandshake, renewal: RefreshCw };
const SESSION_END = { completed: "completed", no_show: "missed", cancelled: "cancelled" };
const CONSULT_END = { done: "done", noshow: "missed", cancelled: "cancelled" };

// Everything that happened with a customer, newest first: the CRM's history plus orders, payments, sessions and WhatsApp
function customerEvents(c, { timeline = [], chat, consults, followups, now }) {
  const out = [];
  const text = (...parts) => parts.filter((t) => typeof t === "string" && t).join(" · ");
  for (const e of timeline) {
    if (!(e?.at instanceof Date) || (chat && e.type === "whatsapp")) continue; // the chat itself is the full record
    const d = describeEvent(e);
    if (d) out.push({ id: e.id, at: e.at, kind: e.topic || d[0], title: e.topic ? "Renewal discussion" : d[1], text: d[2], by: e.by });
  }
  for (const p of c.purchases) if (p.at) out.push({ id: `order-${p.id}`, at: p.at, kind: "purchase", title: `Purchased ${p.services.map((s) => s.name).join(", ")}`, text: text(p.orderNo, p.known && fmtINR(p.value)) });
  for (const p of c.payments) if (p.paid_at) out.push({ id: p.id, at: new Date(p.created_at || `${p.paid_at}T12:00:00+05:30`), kind: "payment", title: p.amount < 0 ? "Refund paid" : "Payment received", text: text(fmtINR(Math.abs(p.amount)), p.method, p.orderNo, p.reference), by: p.created_by });
  for (const s of c.services) for (const b of s.bookings) if (SESSION_END[b.status]) out.push({ id: b.id, at: new Date(b.completed_at || b.updated_at || b.start_at), kind: "consult", title: `${s.name} session ${SESSION_END[b.status]}`, text: text(fmtIstWhen(b.start_at, now), b.professional, b.notes), by: b.created_by });
  for (const x of consults) if (CONSULT_END[x.status]) out.push({ id: `consult-${x.id}`, at: x.start, kind: "consult", title: `Consultation ${CONSULT_END[x.status]}`, text: text(x.mode, x.outcome, x.notes) });
  for (const f of followups) if (f.status === "done" && ["expiry", "sessions"].includes(f.trigger) && f.completedAt) out.push({ id: `ren-${f.id}`, at: f.completedAt, kind: "renewal", title: "Renewal follow-up done", text: text(f.outcome, f.action), by: f.completedBy });
  // One line per day of WhatsApp messages
  const byDay = new Map();
  for (const m of chat?.messages || []) if (m.from !== "event") byDay.set(ymdIst(m.at), [...(byDay.get(ymdIst(m.at)) || []), m]);
  for (const [d, ms] of byDay) out.push({ id: `wa-${d}`, at: ms.at(-1).at, kind: "whatsapp", title: `WhatsApp · ${count(ms.length, "message")}`, text: `${ms.at(-1).from === "lead" ? "" : "You: "}${ms.at(-1).text}` });
  return out.sort((a, b) => b.at - a.at);
}

function History({ events, now, onAdd }) {
  const [kind, setKind] = useState("all");
  const [limit, setLimit] = useState(50);
  const [f, setF] = useState({ kind: "note", text: "" });
  const rows = events.filter((e) => kind === "all" || e.kind === kind);
  const days = [];
  for (const e of rows.slice(0, limit)) {
    const d = ymdIst(e.at);
    if (days.at(-1)?.d === d) days.at(-1).items.push(e);
    else days.push({ d, items: [e] });
  }
  const dayName = (d, at) => ({ 0: "Today", "-1": "Yesterday" })[istDayDiff(at, now)] || fmtDay(d, now);
  return (
    <div className="max-w-[860px]">
      <form onSubmit={(e) => { e.preventDefault(); if (!f.text.trim()) return; onAdd(f.kind, f.text.trim()); setF({ ...f, text: "" }); }} className="flex flex-wrap gap-2 rounded-[10px] border border-line-control p-3">
        <select aria-label="Type of interaction" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={`${inputCls} !w-[170px]`}><option value="note">Sales note</option><option value="call">Phone call</option><option value="renewal">Renewal discussion</option></select>
        <input aria-label="Interaction notes" value={f.text} maxLength={2000} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder="What was said or agreed?" className={`${inputCls} min-w-[200px] flex-1`} />
        <Primary type="submit" disabled={!f.text.trim()}>Add</Primary>
      </form>
      <div className="my-3"><Segment label="Type of interaction" value={kind} onChange={setKind} options={[["all", "All"], ...Object.entries(KINDS)]} /></div>
      {!rows.length && <Empty icon={StickyNote} title="Nothing recorded here yet" />}
      {days.map(({ d, items }) => (
        <section key={d} className="pt-4">
          <h3 className="text-small font-medium text-ink-4">{dayName(d, items[0].at)}</h3>
          <ol>
            {items.map((e) => {
              const Icon = KIND_ICON[e.kind] || ACT_ICON[e.kind] || Activity;
              return (
                <li key={e.id} className="flex items-start gap-3 border-b border-line-subtle py-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-hover text-ink-3"><Icon className="h-3.5 w-3.5" /></span>
                  <span className="min-w-0 flex-1 text-body"><span className="font-medium">{e.title}</span>{e.text && <span className="block whitespace-pre-line break-words text-ink-3">{e.text}</span>}</span>
                  <span className="max-w-[160px] shrink-0 text-right text-small tabular-nums text-ink-4">{fmtIstTime(e.at)}{e.by && <span className="block truncate" title={e.by}>{e.by}</span>}</span>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {rows.length > limit && <div className="mt-3"><Small onClick={() => setLimit(limit + 100)}>Show more</Small></div>}
    </div>
  );
}

function FollowUps({ tasks, now, dialog, onDone }) {
  const open = tasks.filter((f) => f.status === "open").sort((a, b) => a.due - b.due);
  const done = tasks.filter((f) => f.status === "done").sort((a, b) => b.completedAt - a.completedAt).slice(0, 20);
  return (
    <div className="max-w-[860px]">
      <div className="mb-3 flex items-center justify-between"><h2 className="text-body-lg font-semibold">Open follow-ups</h2><Primary onClick={() => dialog({ type: "followup" })}><Plus className="h-3.5 w-3.5" /> Add Follow-up</Primary></div>
      {!open.length && <Empty icon={CalendarCheck} title="No open follow-ups">Suggested follow-ups appear here and in My day when a service, payment or renewal needs one.</Empty>}
      <ul className="space-y-2">
        {open.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[10px] border border-line-control px-4 py-3">
            <span className="min-w-[220px] flex-1 text-body">
              <span className="block font-medium">{f.action}</span>
              <span className="mt-0.5 block text-small text-ink-4"><span className={f.due < now ? "font-medium text-red-700" : ""}>{fmtIstWhen(f.due, now)}{f.due < now ? " · overdue" : ""}</span> · {f.type} · {f.owner}{f.priority ? ` · ${f.priority} priority` : ""}{f.trigger ? " · suggested" : ""}</span>
              {f.notes && <span className="mt-1 block text-small text-ink-3">{f.notes}</span>}
            </span>
            <span className="flex gap-2"><Small onClick={() => dialog({ type: "followup", task: f })}>Reschedule</Small><Small onClick={() => onDone(f)}><Check className="h-3 w-3" /> Mark as Completed</Small></span>
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <>
          <h2 className="mb-1 mt-6 text-body-lg font-semibold">Completed</h2>
          <ul className="divide-y divide-line-subtle">{done.map((f) => <li key={f.id} className="flex items-center gap-3 py-2 text-body text-ink-3"><Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /><span className="min-w-0 flex-1 truncate">{f.action}</span><span className="text-small text-ink-4">{f.completedAt ? fmtIstWhen(f.completedAt, now) : ""}</span></li>)}</ul>
        </>
      )}
    </div>
  );
}

/* ---------- Customer page ---------- */

const PROFILE_TABS = [["overview", "Overview"], ["services", "Purchased Services"], ["bookings", "Bookings"], ["payments", "Payments"], ["history", "Interaction History"], ["followups", "Follow-ups"]];
const CONTACT = new Set(["call", "whatsapp", "note", "renewal", "consult"]);

function Profile({ c, tab, setTab, dialog, menu, onBack, onMore, now, rules, timelines, chats, consults, followups, showToast, onWhatsApp, setBooking, addInteraction, completeTask }) {
  const l = c.lead;
  const [serviceId, setServiceId] = useState(null);
  const go = (t, id = null) => { setServiceId(id); setTab(t); };
  const tasks = followups.filter((f) => f.leadId === c.id);
  const events = useMemo(
    () => customerEvents(c, { timeline: timelines[c.id], chat: chats.find((x) => x.leadId === c.id), consults: consults.filter((x) => x.leadId === c.id), followups: followups.filter((f) => f.leadId === c.id), now }),
    [c, timelines, chats, consults, followups, now],
  );
  const badge = { services: c.services.length, bookings: c.services.reduce((s, x) => s + x.booked, 0), followups: c.tasks.length };
  const money = [["Total Purchase Value", c.value ? fmtINR(c.value) : "Not recorded"], ["Total Amount Paid", fmtINR(c.paid)], ["Outstanding Balance", fmtINR(c.due), c.due > 0], ["Active Services", c.activeCount]];
  const StageIcon = c.stage === "P" ? Sprout : Baby;
  const addFirst = <Primary onClick={() => dialog({ type: "purchase" })}><Plus className="h-3.5 w-3.5" /> Add Purchase</Primary>;
  return (
    <div className="px-4 pb-16 pt-4 md:px-8">
      <button type="button" onClick={onBack} className="-ml-2 inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-body text-ink-3 hover:bg-surface-hover hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Paid Customers</button>
      <header className="mt-2 flex flex-wrap items-start gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-[320px]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-h1 font-medium leading-8 tracking-[-0.01em]">{l.name}</h1>
            <StatusPill status={c.status} label={rowStatus(c)} />
            {c.renewalDue && <Pill tone="amber">Renewal due</Pill>}
            {c.due > 0 && <Pill tone="amber">Payment pending</Pill>}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-body text-ink-3 [&>span]:inline-flex [&>span]:items-center [&>span]:gap-1.5 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:text-ink-4">
            <span className="font-medium tabular-nums text-ink-2">{l.customerId}</span>
            <span className="tabular-nums"><Phone aria-hidden="true" />{l.phone || "No phone"}</span>
            <span><Mail aria-hidden="true" />{l.email || "No email"}</span>
            <span><StageIcon aria-hidden="true" />{[c.title, c.detail].filter(Boolean).join(" · ")}</span>
            <span><UserRound aria-hidden="true" />{l.owner || "Unassigned"}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton onClick={() => openCall(l.phone)}><Phone className="h-3.5 w-3.5" /> Call</SecondaryButton>
          <SecondaryButton onClick={() => onWhatsApp(l.phone)}><WhatsAppIcon className="h-3.5 w-3.5" /> WhatsApp</SecondaryButton>
          <SecondaryButton onClick={() => dialog({ type: "payment" })}><IndianRupee className="h-3.5 w-3.5" /> Record Payment</SecondaryButton>
          <SecondaryButton onClick={() => dialog({ type: "followup" })}><CalendarPlus className="h-3.5 w-3.5" /> Add Follow-up</SecondaryButton>
          {addFirst}
          <IconButton label="More" onClick={(e) => onMore(c, e.currentTarget)} className="border border-line-control"><MoreHorizontal className="h-4 w-4" /></IconButton>
        </div>
      </header>

      <dl className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {money.map(([k, v, warn]) => <div key={k} className="rounded-[10px] border border-line-control px-4 py-3"><dt className="text-small text-ink-4">{k}</dt><dd className={`mt-0.5 text-title font-semibold leading-7 tabular-nums ${warn ? "text-amber-700" : ""}`}>{v}</dd></div>)}
      </dl>

      <TabBar label="Customer details" value={tab} onChange={(id) => go(id)} tabs={PROFILE_TABS.map(([id, name]) => [id, name, badge[id] || null])} />

      <div role="tabpanel" aria-label={PROFILE_TABS.find(([id]) => id === tab)[1]} className="pt-5">
        {tab === "overview" && <Overview c={c} latest={events.find((e) => CONTACT.has(e.kind))} now={now} rules={rules} go={go} dialog={dialog} />}
        {tab === "services" && (c.services.length ? (
          <>
            {!c.activeCount && <p className="mb-3 text-body text-ink-4">{c.status === "Completed" ? "All services are completed." : "No active services right now."}</p>}
            <div className="grid gap-4 xl:grid-cols-2">{c.services.map((s) => <ServiceCard key={s.id} s={s} now={now} order={c.purchases.find((o) => o.id === s.closure_id)} menu={menu} go={go} dialog={dialog} />)}</div>
          </>
        ) : <Empty icon={HeartHandshake} title="No services purchased yet" action={addFirst} />)}
        {tab === "bookings" && <Bookings c={c} now={now} serviceId={serviceId} clearService={() => setServiceId(null)} dialog={dialog} setBooking={setBooking} />}
        {tab === "payments" && <Payments c={c} now={now} dialog={dialog} showToast={showToast} />}
        {tab === "history" && <History events={events} now={now} onAdd={(kind, text) => addInteraction(l, kind, text)} />}
        {tab === "followups" && <FollowUps tasks={tasks} now={now} dialog={dialog} onDone={(f) => completeTask(l, f)} />}
      </div>
    </div>
  );
}

/* ---------- Section ---------- */

/**
 * cx: useCustomerData(); customers: buildCustomers(...). Leads, follow-ups and
 * history are the CRM's own state, so changes save the way they do everywhere else.
 */
export default function PaidCustomers({ cx, customers, rules, leads, setLeads, followups, setFollowups, timelines, logEvent, consults, chats, now, showToast, onWhatsApp, openId, onOpen, onFullRecord, onBecameCustomer }) {
  const [view, setView] = useState(FIRST_VIEW);
  const [tab, setTab] = useState("overview");
  const [dlg, setDlg] = useState(null);
  const [menu, setMenu] = useState(null); // { kind, anchor, c | s }
  const scroller = useRef(null);
  const listTop = useRef(0);
  const closeMenu = useCallback(() => setMenu(null), []);
  const close = useCallback(() => setDlg(null), []);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = openId ? 0 : listTop.current; // back to the same place in the list
  }, [openId]);

  const ready = !!cx.data;
  const c = openId ? customers.find((x) => x.id === openId) : null;
  const target = dlg?.c || c; // dialogs can be opened from a list row too
  const catalog = cx.data?.catalog || [];
  const staff = cx.data?.staff || [];
  const owners = [...new Set(leads.map((l) => l.owner).filter(Boolean))].sort();
  const open = (id, t = "overview") => {
    if (!openId) listTop.current = scroller.current?.scrollTop || 0;
    setTab(t);
    onOpen(id);
  };
  const patchLead = (id, patch) => setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const log = (id, ev) => logEvent(id, { id: uid(), by: "You", at: new Date(), ...ev });

  // The lead keeps its own totals for My day and Reports: match them to the orders after money moves
  const syncMoney = (leadId, data, extra = {}) => {
    if (!data) return; // couldn't reload: the next refresh brings the orders, and the server's totals are right
    const mine = data.closures.filter((o) => o.lead_id === leadId);
    const paid = mine.reduce((s, o) => s + num(o.advance_received), 0);
    const due = mine.reduce((s, o) => s + (o.balance != null ? num(o.balance) : Math.max(0, num(o.final_amount) - num(o.advance_received))), 0);
    patchLead(leadId, { ...extra, dealValue: paid + due || null, amountPaid: paid, paymentStatus: due > 0 ? (paid > 0 ? "Partial" : "Not sent") : paid > 0 ? "Paid" : "Refunded" });
  };
  const run = async (message, ...acts) => {
    try {
      await cx.act(...acts);
      showToast(message);
    } catch (e) {
      showToast(e.message);
    }
  };

  const setBooking = (b, status) => {
    if (status === "cancelled" && !window.confirm(`Cancel this ${b.s.name} session?`)) return;
    run({ completed: "Session completed", no_show: "Marked as no-show. The session can be booked again.", cancelled: "Booking cancelled", scheduled: "Moved back to scheduled" }[status], { action: "booking", booking: bookingRow(b, { status }) });
  };
  const addInteraction = (lead, kind, text) => {
    log(lead.id, kind === "call" ? { type: "call", label: "Call", notes: text } : { type: "note", text, ...(kind === "renewal" ? { topic: "renewal" } : {}) });
    if (kind === "call") patchLead(lead.id, { lastActivity: { type: "Call", at: new Date(), by: "You", none: false } });
    showToast("Added to the history");
  };
  const completeTask = (lead, f) => {
    setFollowups((fs) => fs.map((x) => (x.id === f.id ? { ...x, status: "done", completedAt: new Date(), completedBy: "You", outcome: "Completed" } : x)));
    log(lead.id, { type: "followup", done: true, outcome: "Completed", action: f.action });
    showToast("Follow-up completed");
  };
  const saveTask = async (f) => {
    const at = new Date();
    const task = dlg.task;
    if (task) setFollowups((fs) => fs.map((x) => (x.id === task.id ? { ...x, ...f, snoozes: [...(x.snoozes || []), { from: x.due, to: f.due, at, by: "You" }] } : x)));
    else setFollowups((fs) => [...fs, { id: uid(), leadId: target.id, ...f, status: "open", createdAt: at }]);
    log(target.id, { type: "followup", when: f.due, action: f.action, snoozed: !!task });
    showToast(`Follow-up set for ${fmtIstWhen(f.due, at)}`);
  };
  const saveDetails = async (patch) => {
    const born = patch.careKind === "B" && target.stage === "P";
    patchLead(target.id, patch);
    log(target.id, { type: "edit", text: born ? "Moved from pregnancy to postpartum" : "Customer details updated" });
    showToast("Details saved");
  };

  const extendWith = (s) => ({
    leadId: s.lead_id,
    services: [{
      catalog_id: s.catalog_id, professional: s.professional || "",
      ...(s.kind === "nursing" ? { shift: s.shift || "Day", shift_time: s.shift_time || "", sundays_off: !!s.sundays_off, start_date: s.end_date >= ymdIst(now) ? addDays(s.end_date, 1) : ymdIst(now) } : { name: s.name }),
    }],
  });
  const purchaseDone = ({ lead, isNew, data, services, total, paid, method }) => {
    const names = services.map((s) => s.name).join(" + ");
    if (isNew) onBecameCustomer(lead, { package: names, dealValue: total, amountPaid: paid, paymentMethod: method });
    syncMoney(lead.id, data, { package: names, ...(paid ? { lastWin: { at: new Date(), paid } } : {}) });
    log(lead.id, { type: "edit", text: `Purchase added · ${names} · ${fmtINR(total)}${paid ? ` · ${fmtINR(paid)} received` : ""}` });
    close();
    open(lead.id, "services");
    showToast(isNew ? `${lead.name} is now a paid customer` : "Purchase added");
  };
  const moneyDone = (data, pay) => {
    const what = pay.refund ? "Refund" : "Payment";
    syncMoney(target.id, data);
    log(target.id, { type: "edit", text: `${what} recorded · ${fmtINR(num(pay.amount))} · ${pay.orderNo}` });
    showToast(`${what} recorded`);
  };
  const saved = (data, message) => { syncMoney(c.id, data); showToast(message); };

  const serviceMenu = (s) => {
    const today = ymdIst(now);
    const live = s.state === "open" && s.status !== "Completed" && s.total;
    const resume = () => {
      // The days still owed start again from today, and the days on hold don't count as served
      const moved = s.kind === "nursing" && s.start_date && s.start_date <= today && s.left > 0
        ? { end_date: lastServiceDay(today, s.left, s.sundays_off), missed: countServiceDays(s.start_date, addDays(today, -1), s.sundays_off) - s.done }
        : {};
      run(`${s.name} resumed`, serviceAction(s, { state: "open", hold_since: null, ...moved }));
    };
    return [
      ["Edit details", () => setDlg({ type: "service", s })],
      s.kind === "nursing" && s.status === "Active" && s.done > 0 && ["Record missed days", () => setDlg({ type: "missed", s })],
      live && ["Put on hold", () => run(`${s.name} is on hold`, serviceAction(s, { state: "hold", hold_since: today }))],
      s.state === "hold" && ["Resume service", resume],
      live && s.status === "Active" && ["Mark as completed", () => window.confirm(`Mark ${s.name} as completed with ${count(s.left, s.unit)} unused?`) && run(`${s.name} completed`, serviceAction(s, { state: "completed" }))],
      ["completed", "cancelled"].includes(s.state) && ["Reopen", () => run(`${s.name} reopened`, serviceAction(s, { state: "open" }))],
      (live || s.state === "hold") && ["Cancel service", () => setDlg({ type: "cancel", s }), true],
    ].filter(Boolean);
  };
  const pick = (fn) => () => { closeMenu(); fn(); };

  return (
    <div ref={scroller} style={BRAND} className="h-[calc(100dvh-48px)] overflow-y-auto bg-white md:h-[100dvh]">
      {c && ready ? (
        <Profile
          key={c.id} c={c} tab={tab} setTab={setTab} dialog={setDlg} now={now} rules={rules} timelines={timelines} chats={chats} consults={consults} followups={followups} showToast={showToast} onWhatsApp={onWhatsApp}
          setBooking={setBooking} addInteraction={addInteraction} completeTask={completeTask}
          menu={(s, anchor) => setMenu({ kind: "service", s, anchor })} onMore={(x, anchor) => setMenu({ kind: "profile", c: x, anchor })} onBack={() => onOpen(null)}
        />
      ) : (
        <CustomerList
          customers={customers} ready={ready} error={cx.error} onRetry={cx.reload} catalog={catalog} view={view} setView={setView} now={now} onOpen={open} onWhatsApp={onWhatsApp}
          onAdd={() => setDlg({ type: "purchase" })} onRules={() => setDlg({ type: "rules" })} onMenu={(x, anchor) => setMenu({ kind: "row", c: x, anchor })}
        />
      )}

      {menu && (
        <FixedMenu anchor={menu.anchor} onClose={closeMenu} align="right" width={210}>
          {menu.kind === "service" ? serviceMenu(menu.s).map(([label, fn, danger]) => <MenuItem key={label} onClick={pick(fn)}><span className={danger ? "text-red-700" : ""}>{label}</span></MenuItem>) : (
            <>
              {menu.kind === "row" && (
                <>
                  <MenuItem onClick={pick(() => open(menu.c.id))}>Open customer</MenuItem>
                  {[["purchase", "Add purchase"], ["payment", "Record payment"], ["followup", "Add follow-up"]].map(([type, label]) => <MenuItem key={type} onClick={pick(() => setDlg({ type, c: menu.c }))}>{label}</MenuItem>)}
                  <MenuSep />
                </>
              )}
              <MenuItem onClick={pick(() => setDlg({ type: "details", c: menu.c }))}>Edit details</MenuItem>
              <MenuItem onClick={pick(() => onFullRecord(menu.c.id))}>Open full lead record</MenuItem>
            </>
          )}
        </FixedMenu>
      )}

      {(dlg?.type === "purchase" || dlg?.type === "extend") && <AddPurchase leads={leads} catalog={catalog} staff={staff} act={cx.act} initial={dlg.type === "extend" ? extendWith(dlg.s) : { leadId: target?.id }} onClose={close} onDone={purchaseDone} />}
      {(dlg?.type === "payment" || dlg?.type === "refund") && target && <PaymentDialog c={target} refund={dlg.type === "refund"} orderId={dlg.orderId} act={cx.act} onClose={close} onDone={moneyDone} />}
      {dlg?.type === "service" && <ServiceDialog s={dlg.s} staff={staff} act={cx.act} onClose={close} onDone={showToast} />}
      {dlg?.type === "missed" && <MissedDialog s={dlg.s} act={cx.act} onClose={close} onDone={showToast} />}
      {dlg?.type === "booking" && c && <BookingDialog services={c.services} booking={dlg.booking} serviceId={dlg.serviceId} act={cx.act} onClose={close} onDone={showToast} />}
      {dlg?.type === "cancel" && c && <CancelServiceDialog s={dlg.s} order={c.purchases.find((o) => o.id === dlg.s.closure_id)} act={cx.act} onClose={close} onDone={saved} />}
      {dlg?.type === "value" && c && <OrderValueDialog p={dlg.p} act={cx.act} onClose={close} onDone={saved} />}
      {dlg?.type === "rules" && <RulesDialog rules={rules} act={cx.act} onClose={close} onDone={showToast} />}
      {dlg?.type === "details" && target && <DetailsDialog lead={target.lead} owners={owners} onSave={saveDetails} onClose={close} />}
      {dlg?.type === "followup" && target && <FollowUpDialog lead={target.lead} task={dlg.task} owners={owners} onSave={saveTask} onClose={close} />}
    </div>
  );
}
