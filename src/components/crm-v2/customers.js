/* ==========================================================================
   Paid customers: what each one bought, what's used, what's owed, what's next.

   Pure functions over the rows from /api/crm/customers plus the CRM's leads and
   follow-ups. Covered by tests/customers.test.mjs.

   customer (a Won lead) → purchases (closures) → services → bookings
                                                → payments
   Days are "YYYY-MM-DD" strings on the Asia/Kolkata calendar.
   ========================================================================== */

import { inDaysAt, istParts, laterToday, tomorrowAt } from "./myday.js";

const DAY = 86400000;

// When the CRM suggests a follow-up. Changed from Paid customers → Follow-up rules.
export const DEFAULT_RULES = {
  auto: true, // create the follow-ups below by themselves
  nursingDays: 5, // nursing ends within this many days
  sessionsLeft: 2, // this many sessions or fewer remain
  notStartedDays: 3, // days after purchase with no session booked or done
  deliveryDays: 30, // due date within this many days
  feedbackDays: 14, // ask for feedback this long after everything is completed
};

/* ---------- Days ---------- */

const pad = (n) => String(n).padStart(2, "0");
export const ymdIst = (d) => {
  const p = istParts(d);
  return `${p.y}-${pad(p.mo + 1)}-${pad(p.d)}`;
};
const num = (ymd) => Date.parse(`${ymd}T00:00:00Z`) / DAY;
const fromNum = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const isSunday = (n) => new Date(n * DAY).getUTCDay() === 0;
export const addDays = (ymd, n) => fromNum(num(ymd) + n);
export const daysUntil = (ymd, today) => num(ymd) - num(today);

// Service days from one date to another, both included
export function countServiceDays(from, to, sundaysOff = false) {
  if (!from || !to || to < from) return 0;
  let n = 0;
  for (let d = num(from), end = num(to); d <= end; d++) if (!sundaysOff || !isSunday(d)) n++;
  return n;
}
// The date on which the nth service day falls
export function lastServiceDay(start, days, sundaysOff = false) {
  if (!start || !(days > 0)) return null;
  let d = num(start);
  for (let left = days; ; d++) if ((!sundaysOff || !isSunday(d)) && --left === 0) return fromNum(d);
}
// Moves an end date later by a number of service days (missed days made up, or time on hold)
export const extendBy = (end, days, sundaysOff) => (days > 0 ? lastServiceDay(addDays(end, 1), days, sundaysOff) : end);

/* ---------- Services ---------- */

export const SERVICE_STATUS = ["Upcoming", "Active", "Completed", "On hold", "Cancelled"];

// Length in days written in an older package name: "3-Days Trial", "60", "1 Month Night Shift service"
export function packageDays(name) {
  const s = String(name || "").toLowerCase();
  const day = s.match(/(\d+)\s*-?\s*(?:days?|nights?)\b/);
  if (day) return Number(day[1]);
  const month = s.match(/(\d+)\s*-?\s*months?\b/);
  if (month) return Number(month[1]) * 30;
  if (/\bmonthly\b/.test(s)) return 30;
  const bare = s.match(/^\s*(\d+)\s*$/);
  return bare ? Number(bare[1]) : null;
}

// A purchase from before services were listed has only a package name. This reads
// it as one service so the customer still shows properly; editing it saves a real row.
function serviceFromSale(c, lead, onlyOne) {
  const said = `${(lead.services || []).join(" ")} ${lead.legacy?.service || ""}`.toLowerCase();
  const days = packageDays(c.final_package) || (onlyOne && lead.careStart instanceof Date && lead.careEnd instanceof Date ? Math.round((lead.careEnd - lead.careStart) / DAY) + 1 : null);
  const japa = /japa|moba/.test(said) && !/nurs/.test(said);
  const sold = c.closure_date ? ymdIst(new Date(c.closure_date)) : null;
  const care = lead.careStart instanceof Date && !isNaN(lead.careStart) ? ymdIst(lead.careStart) : null;
  const start = onlyOne && care && sold && Math.abs(num(care) - num(sold)) <= 60 ? care : sold;
  const shift = lead.shiftType || null;
  return {
    id: `svc-${c.id}`,
    closure_id: c.id,
    lead_id: c.lead_id,
    catalog_id: japa ? "japa" : "nursing",
    name: japa ? "Japa / Moba Care" : `${shift && shift !== "24 hrs" ? `${shift} ` : ""}Nursing Care`,
    kind: "nursing",
    professional: lead.caregiver || null,
    shift,
    shift_time: null,
    quantity: days,
    done_before: 0,
    missed: 0,
    price: Number(c.final_amount || 0),
    discount: 0,
    start_date: start,
    end_date: days && start ? lastServiceDay(start, days) : null,
    valid_until: null,
    sundays_off: false,
    state: "open",
    hold_since: null,
    notes: null,
    created_at: c.closure_date,
    fromSale: true,
  };
}

// One service with its use and status worked out
export function serviceView(s, bookings = [], now = new Date()) {
  const today = ymdIst(now);
  const mine = bookings.filter((b) => b.service_id === s.id).sort((a, b) => (a.start_at < b.start_at ? -1 : 1));
  const next = mine.find((b) => b.status === "scheduled" && Date.parse(b.start_at) >= now.getTime() - 3600000) || null;
  const booked = mine.filter((b) => b.status === "scheduled").length;
  const total = s.quantity || null;
  const nursing = s.kind === "nursing";
  let done;
  if (nursing) {
    // A service day counts once it's over. On hold, counting stops the day the hold began.
    const until = [addDays(s.state === "hold" && s.hold_since ? s.hold_since : today, -1), s.end_date].filter(Boolean).sort()[0];
    done = s.start_date ? Math.max(0, countServiceDays(s.start_date, until, s.sundays_off) - (s.missed || 0)) : 0;
  } else done = (s.done_before || 0) + mine.filter((b) => b.status === "completed").length;
  if (total) done = Math.min(done, total);
  const left = total ? total - done : null;
  const expiry = nursing ? s.end_date : s.valid_until;
  const expired = !!expiry && expiry < today;

  let status;
  let label = null;
  if (s.state === "cancelled") status = "Cancelled";
  else if (s.state === "completed" || (total && left === 0)) status = "Completed";
  else if (s.state === "hold") status = "On hold";
  else if (nursing) {
    if (!total || !s.start_date) [status, label] = ["Upcoming", "Dates needed"];
    else if (expired) status = "Completed";
    else status = s.start_date > today ? "Upcoming" : "Active";
  } else if (expired) [status, label] = ["Completed", `Expired · ${left} unused`];
  else if (done > 0) status = "Active";
  else [status, label] = ["Upcoming", s.start_date && s.start_date > today ? null : "Not started"];

  return {
    ...s,
    unit: nursing ? "day" : "session",
    total, done, left, booked,
    toBook: nursing || !total ? 0 : Math.max(0, left - booked),
    pct: total ? Math.round((done / total) * 100) : 0,
    next, bookings: mine, status, label: label || status, expiry,
    daysLeft: expiry ? daysUntil(expiry, today) : null,
    amount: Number(s.price || 0) - Number(s.discount || 0),
  };
}

/* ---------- Money ---------- */

export const PAYMENT_STATUS = ["Fully paid", "Partially paid", "Not paid", "Refund pending", "Refunded"];

const paymentStatus = ({ value, paid, due, refundDue, refunded }) => {
  if (refundDue > 0) return "Refund pending";
  if (refunded > 0 && paid <= 0) return "Refunded";
  if (!value && !paid) return "Not recorded";
  if (due > 0) return paid > 0 ? "Partially paid" : "Not paid";
  return "Fully paid";
};

function purchaseView(c, payments, services) {
  const known = c.final_amount != null;
  const value = Number(c.final_amount || 0);
  const paid = Number(c.advance_received || 0);
  const rows = payments.filter((p) => p.closure_id === c.id).map((p) => ({ ...p, amount: Number(p.amount) }));
  // Money received before payments were listed one by one, or recorded in My day
  const listed = rows.reduce((s, p) => s + p.amount, 0);
  if (paid - listed > 0.5)
    rows.push({
      id: `sale-${c.id}`, closure_id: c.id, lead_id: c.lead_id, amount: paid - listed, fromSale: true,
      method: /^Paid by (.+)$/.exec(c.notes || "")?.[1] || null, reference: null, notes: "From the sale record",
      paid_at: c.closure_date ? ymdIst(new Date(c.closure_date)) : null, created_at: c.closure_date, created_by: null,
    });
  const due = c.balance != null ? Math.max(0, Number(c.balance)) : known ? Math.max(0, value - paid) : 0;
  const refunded = rows.reduce((s, p) => s + (p.amount < 0 ? -p.amount : 0), 0);
  const refundDue = Number(c.refund_due || 0);
  return {
    id: c.id,
    orderNo: c.order_no ? `ORD-${String(c.order_no).padStart(4, "0")}` : "—",
    at: c.closure_date ? new Date(c.closure_date) : null,
    name: c.final_package || null,
    known, value, paid, due, refundDue, refunded,
    discount: Number(c.discount || 0),
    payments: rows.sort((a, b) => String(b.paid_at).localeCompare(String(a.paid_at)) || String(b.created_at).localeCompare(String(a.created_at))),
    services,
    status: paymentStatus({ value, paid, due, refundDue, refunded }),
  };
}

/* ---------- Customers ---------- */

// Active, then upcoming, then on hold; completed once nothing is left; cancelled when all of it is
export function customerStatus(services) {
  const has = (st) => services.some((s) => s.status === st);
  if (!services.length) return "No services";
  return ["Active", "Upcoming", "On hold", "Completed"].find(has) || "Cancelled";
}

export function serviceMix(services) {
  const live = services.filter((s) => s.status !== "Cancelled");
  const use = live.length ? live : services;
  const nurse = use.some((s) => s.kind === "nursing");
  const expert = use.some((s) => s.kind === "expert");
  const kinds = new Set(use.map((s) => s.catalog_id)).size;
  return [
    nurse && expert ? "Nurse + Experts" : nurse ? "Nurse Only" : expert ? "Experts Only" : null,
    kinds > 1 ? "Multiple Services" : kinds === 1 ? "Single Service" : null,
  ].filter(Boolean);
}

// Already continued: the customer has a later purchase of the same service
const renewed = (s, all) =>
  all.some((o) => o.id !== s.id && o.catalog_id === s.catalog_id && !["Cancelled", "Completed"].includes(o.status) &&
    (s.kind === "nursing" ? (o.start_date || "") > (s.start_date || "") : String(o.created_at) > String(s.created_at)));

const renewalReason = (s, all, rules) => {
  if (s.status !== "Active" || renewed(s, all)) return null;
  if (s.kind === "nursing") return s.daysLeft != null && s.daysLeft <= rules.nursingDays ? "expiry" : null;
  return s.left <= rules.sessionsLeft ? "sessions" : null;
};

export function pregnancyText(dueDate, now) {
  if (!(dueDate instanceof Date) || isNaN(dueDate)) return null;
  const week = Math.min(42, Math.max(4, 40 - Math.ceil((dueDate - now) / (7 * DAY))));
  return { week, month: Math.min(9, Math.max(1, Math.ceil(week / 4.4))) };
}

export function stageText(l, now) {
  if (l.careUnknown) return { stage: null, title: "Not recorded", detail: null };
  if (l.careKind === "P") {
    const p = pregnancyText(l.dueDate, now);
    return { stage: "P", title: "Pregnancy", detail: p ? `Month ${p.month} · week ${p.week}` : "Due date not set" };
  }
  if (l.babyDob instanceof Date && !isNaN(l.babyDob)) {
    const d = Math.max(0, Math.floor((now - l.babyDob) / DAY));
    const months = Math.floor(d / 30.44);
    return { stage: "B", title: "Postpartum", detail: `Baby: ${d < 60 ? `${d} day${d === 1 ? "" : "s"}` : months < 24 ? `${months} months` : `${Math.floor(months / 12)} years`}` };
  }
  // Only an age typed at enquiry: it's out of date by now, so say when it's from
  const said = String(l.legacy?.babyAge || "").trim();
  return { stage: "B", title: "Postpartum", detail: said ? `${said} at enquiry` : "Birth date not set" };
}

export function buildCustomers({ leads = [], data, followups = [], rules = DEFAULT_RULES, now = new Date() }) {
  const by = (rows) => {
    const m = new Map();
    for (const r of rows || []) (m.get(r.lead_id) || m.set(r.lead_id, []).get(r.lead_id)).push(r);
    return (id) => m.get(id) || [];
  };
  const closures = by(data?.closures), services = by(data?.services), bookings = by(data?.bookings), payments = by(data?.payments);
  const tasks = new Map();
  for (const f of followups) if (f.status === "open") (tasks.get(f.leadId) || tasks.set(f.leadId, []).get(f.leadId)).push(f);

  return leads.filter((l) => l.stage === "Won").map((lead) => {
    const sold = closures(lead.id);
    const real = services(lead.id);
    const rows = sold.flatMap((c) => {
      const own = real.filter((s) => s.closure_id === c.id);
      return own.length ? own : [serviceFromSale(c, lead, sold.length === 1)];
    });
    const views = rows.map((s) => serviceView(s, bookings(lead.id), now)).sort((a, b) => RANK[a.status] - RANK[b.status] || String(a.expiry || "9").localeCompare(String(b.expiry || "9")));
    const purchases = sold
      .map((c) => purchaseView(c, payments(lead.id), views.filter((s) => s.closure_id === c.id)))
      .sort((a, b) => (b.at || 0) - (a.at || 0));
    const sum = (k) => purchases.reduce((s, p) => s + p[k], 0);
    const money = { value: sum("value"), paid: sum("paid"), due: sum("due"), refundDue: sum("refundDue"), refunded: sum("refunded") };
    const renewals = views.filter((s) => renewalReason(s, views, rules));
    const active = views.filter((s) => s.status === "Active");
    const open = (tasks.get(lead.id) || []).sort((a, b) => a.due - b.due);
    return {
      id: lead.id,
      lead,
      ...stageText(lead, now),
      services: views,
      purchases,
      payments: purchases.flatMap((p) => p.payments.map((x) => ({ ...x, orderNo: p.orderNo }))),
      ...money,
      paymentStatus: paymentStatus(money),
      status: customerStatus(views),
      activeCount: active.length,
      mix: serviceMix(views),
      renewals,
      renewalDue: renewals.length > 0,
      nextExpiry: active.map((s) => s.expiry).filter(Boolean).sort()[0] || null,
      nextBooking: views.map((s) => s.next && { ...s.next, service: s }).filter(Boolean).sort((a, b) => (a.start_at < b.start_at ? -1 : 1))[0] || null,
      tasks: open,
      nextTask: open[0] || null,
      since: purchases.map((p) => p.at).filter(Boolean).sort((a, b) => a - b)[0] || lead.customerSince || null,
    };
  });
}
const RANK = { Active: 0, Upcoming: 1, "On hold": 2, Completed: 3, Cancelled: 4 };

/* ---------- Search, filters, sorting ---------- */

export const CARDS = {
  total: () => true,
  pregnancy: (c) => c.stage === "P",
  postpartum: (c) => c.stage === "B",
  active: (c) => c.status === "Active",
  renewal: (c) => c.renewalDue,
  due: (c) => c.due > 0,
};

export const EMPTY_FILTERS = { stage: [], mix: [], service: [], status: [], payment: [], renewal: false, due: false, owner: [], boughtFrom: "", boughtTo: "", expiresFrom: "", expiresTo: "" };

export const filterCount = (f) => Object.values(f).filter((v) => (Array.isArray(v) ? v.length : v)).length;

const between = (ymd, from, to) => !!ymd && (!from || ymd >= from) && (!to || ymd <= to);

export function matchesFilters(c, f) {
  const any = (list, test) => !list.length || list.some(test);
  return (
    any(f.stage, (v) => c.stage === v) &&
    any(f.mix, (v) => c.mix.includes(v)) &&
    any(f.service, (v) => c.services.some((s) => s.catalog_id === v)) &&
    // "Purchased service" and "Service status" together mean that service in that status
    any(f.status, (v) => c.services.some((s) => s.status === v && (!f.service.length || f.service.includes(s.catalog_id)))) &&
    any(f.payment, (v) => c.paymentStatus === v) &&
    (!f.renewal || c.renewalDue) &&
    (!f.due || c.due > 0) &&
    any(f.owner, (v) => (c.lead.owner || "Unassigned") === v) &&
    (!(f.boughtFrom || f.boughtTo) || c.purchases.some((p) => p.at && between(ymdIst(p.at), f.boughtFrom, f.boughtTo))) &&
    (!(f.expiresFrom || f.expiresTo) || c.services.some((s) => ["Active", "Upcoming"].includes(s.status) && between(s.expiry, f.expiresFrom, f.expiresTo)))
  );
}

export function matchesSearch(l, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  if (`${l.name || ""}`.toLowerCase().includes(q) || `${l.customerId || ""}`.toLowerCase().includes(q)) return true;
  let d = q.replace(/\D/g, "");
  if (/[a-z]/.test(q) || d.length < 3) return false;
  if (d.length > 10) d = d.slice(-10);
  return String(l.phone || "").replace(/\D/g, "").includes(d);
}

export const SORTS = {
  customer: (c) => c.lead.name.toLowerCase(),
  stage: (c) => `${c.stage || "Z"}${c.detail || ""}`,
  status: (c) => RANK[c.status] ?? 9,
  paid: (c) => c.paid,
  expiry: (c) => c.nextExpiry,
  followup: (c) => c.nextTask?.due?.getTime() ?? null,
  owner: (c) => (c.lead.owner || "").toLowerCase() || null,
  since: (c) => c.since?.getTime() ?? null,
};
// Customers without the value go last whichever way it's sorted
export function sortCustomers(list, { key, dir }) {
  const val = SORTS[key];
  return [...list].sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null || y == null) return (x == null) - (y == null);
    return (x < y ? -1 : x > y ? 1 : 0) * (dir === "desc" ? -1 : 1) || a.lead.name.localeCompare(b.lead.name);
  });
}

/* ---------- Follow-ups the CRM suggests by itself ---------- */

const plural = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"}`;

// Every reason there is right now to contact a customer. The id names the trigger
// and what set it off, so the same reason never makes a second task.
export function customerTriggers(c, rules, now) {
  const out = [];
  const add = (key, trigger, type, action, priority, serviceId = null, orderId = null) => out.push({ id: `fu-cx-${key}`, trigger, type, action, priority, serviceId, orderId });
  for (const s of c.services) {
    const why = renewalReason(s, c.services, rules);
    if (why === "expiry") add(`exp-${s.id}-${s.end_date}`, "expiry", "Call", `Discuss nursing extension · ends ${s.daysLeft === 0 ? "today" : `in ${plural(s.daysLeft, "day")}`}`, "High", s.id);
    if (why === "sessions") add(`low-${s.id}`, "sessions", "Call", `Discuss more ${s.name} sessions · ${s.left} left`, "Medium", s.id);
    if (s.kind === "expert" && s.status === "Upcoming" && !s.booked && !s.done) {
      const from = [ymdIst(new Date(s.created_at || now)), s.start_date].filter(Boolean).sort().at(-1);
      if (daysUntil(from, ymdIst(now)) <= -rules.notStartedDays) add(`ns-${s.id}`, "notStarted", "Call", `Help schedule ${s.name} · ${plural(s.left, "session")} not started`, "Medium", s.id);
    }
  }
  for (const p of c.purchases) if (p.due > 0) add(`pay-${p.id}`, "payment", "Payment", `Collect ₹${Math.round(p.due).toLocaleString("en-IN")} due on ${p.orderNo}`, "High", null, p.id);
  if (c.stage === "P" && c.lead.dueDate instanceof Date) {
    const days = daysUntil(ymdIst(c.lead.dueDate), ymdIst(now));
    const hasNurse = c.services.some((s) => s.kind === "nursing" && ["Active", "Upcoming"].includes(s.status));
    if (days <= rules.deliveryDays && days >= -14 && !hasNurse) add(`del-${c.id}-${ymdIst(c.lead.dueDate)}`, "delivery", "Call", "Discuss postpartum support · delivery is close", "High");
  }
  if (c.status === "Completed") {
    const ends = c.services.filter((s) => s.status === "Completed").map((s) => (s.kind === "nursing" ? s.end_date : s.bookings.filter((b) => b.status === "completed").at(-1)?.start_at?.slice(0, 10) || s.valid_until)).filter(Boolean).sort();
    const last = ends.at(-1);
    const ago = last ? -daysUntil(last, ymdIst(now)) : null;
    if (ago != null && ago >= 0 && ago <= rules.feedbackDays) add(`fb-${c.id}-${c.purchases[0]?.id}`, "feedback", "Call", "Collect feedback · all services completed", "Low");
  }
  return out;
}

const AUTO_LABEL = { expiry: "Nursing ending", sessions: "Few sessions left", notStarted: "Not started", payment: "Balance due", delivery: "Delivery close", feedback: "Care completed" };

/**
 * Adds the follow-ups customers need and closes the ones that no longer apply
 * (renewed, sessions booked). Returns the same array when nothing changes, so it
 * is safe to run on every update; a task that was completed is never made again.
 */
export function syncCustomerTasks(followups, customers, rules = DEFAULT_RULES, now = new Date()) {
  if (!rules.auto) return followups;
  const have = new Set(followups.map((f) => f.id));
  const byId = new Map(customers.map((c) => [c.id, c]));
  const add = [];
  const h = istParts(now).h;
  const due = h < 9 ? inDaysAt(now, 0) : h < 18 ? laterToday(now, 2) : tomorrowAt(now);
  for (const c of customers)
    for (const t of customerTriggers(c, rules, now)) {
      if (have.has(t.id)) continue;
      // One payment task per customer is enough, whoever made it
      if (t.type === "Payment" && [...followups, ...add].some((f) => f.leadId === c.id && f.type === "Payment" && f.status === "open")) continue;
      add.push({ id: t.id, leadId: c.id, type: t.type, action: t.action, priority: t.priority, trigger: t.trigger, serviceId: t.serviceId, auto: AUTO_LABEL[t.trigger], due, owner: c.lead.owner || "You", status: "open", createdAt: now });
    }
  let changed = add.length > 0;
  const out = followups.map((f) => {
    if (f.status !== "open" || !["expiry", "sessions", "notStarted"].includes(f.trigger)) return f;
    const c = byId.get(f.leadId);
    const s = c?.services.find((x) => x.id === f.serviceId);
    if (!s) return f;
    const settled = f.trigger === "notStarted" ? s.booked > 0 || s.done > 0 : renewed(s, c.services);
    if (!settled && s.status !== "Cancelled") return f;
    changed = true;
    return { ...f, status: "cancelled", closedBy: "No longer needed", completedAt: now };
  });
  return changed ? [...out, ...add] : followups;
}

/* ---------- Export ---------- */

// A cell starting with = + - @ would run as a formula in Excel or Sheets
const cell = (v) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function customersCsv(list) {
  const head = ["Customer ID", "Name", "Phone", "Care stage", "Stage detail", "Services", "Status", "Renewal due", "Order value", "Paid", "Outstanding", "Payment status", "Next expiry", "Next follow-up", "Follow-up purpose", "Sales owner", "Customer since"];
  const rows = list.map((c) => [
    c.lead.customerId, c.lead.name, c.lead.phone, c.title, c.detail,
    c.services.map((s) => `${s.name} (${s.total ? `${s.done}/${s.total} ${s.unit}s` : s.label})`).join("; "),
    c.status, c.renewalDue ? "Yes" : "No", c.value, c.paid, c.due, c.paymentStatus, c.nextExpiry,
    c.nextTask ? ymdIst(c.nextTask.due) : "", c.nextTask?.action, c.lead.owner || "Unassigned", c.since ? ymdIst(c.since) : "",
  ]);
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
