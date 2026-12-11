// Sales figures from real leads, for the Reports page and the Claude connector.
// Pure functions, covered by tests/claude-tools.test.mjs.
import { packageValue, STAGE_IDS } from "./data.js";

const DAY = 86400000;

// One row per lead, with the time it entered each stage (from its timeline), its outcome,
// consult and revenue
export function buildReportRows({ leads, consults, timelines, seededTimelines }) {
  const PIPELINE = STAGE_IDS.slice(0, -2); // New … Won
  const consultsBy = {};
  consults.forEach((c) => (consultsBy[c.leadId] ||= []).push(c));
  return leads.map((l) => {
    const created = l.createdAt.getTime();
    const evs = timelines[l.id] || seededTimelines[l.id] || [];
    const at = { New: created };
    // Earliest time the lead entered each stage
    evs.filter((e) => e.type === "stage" && e.to && e.at).forEach((e) => {
      const t = e.at.getTime();
      if (at[e.to] == null || t < at[e.to]) at[e.to] = t;
    });
    const since = (l.stageSince || l.createdAt).getTime();
    if (at[l.stage] == null) at[l.stage] = since;
    // A lead that reached a later stage has passed the earlier ones: back-fill missing steps
    const reached = l.stage === "Lost" || l.stage === "Deferred" ? l.prevStage : l.stage;
    const ri = PIPELINE.indexOf(reached);
    for (let i = ri - 1; i >= 1; i--) if (at[PIPELINE[i]] == null) at[PIPELINE[i]] = at[PIPELINE[i + 1]] ?? since;

    const babyDays = l.babyDob ? Math.floor((created - l.babyDob.getTime()) / DAY) : null;
    const hour = l.createdAt.getHours();
    const mine = (consultsBy[l.id] || []).filter((c) => c.status !== "cancelled").sort((a, b) => b.start - a.start);
    const c = mine[0];
    const r = {
      id: l.id,
      created,
      source: l.source || "Other",
      zone: l.zone || "Unknown",
      hospital: l.hospital || "Unknown",
      careKind: l.careKind,
      ageBand: l.careKind === "P" ? "Expecting" : babyDays == null ? "Unknown" : babyDays < 8 ? "0–7 days" : babyDays <= 30 ? "8–30 days" : babyDays <= 90 ? "1–3 months" : "3+ months",
      shift: l.shiftType || "Unknown",
      arrival: hour >= 20 || hour < 8 ? "Night (8 pm–8 am)" : "Day (8 am–8 pm)",
      pkg: l.package || "None",
      at,
      outcome: null,
      outcomeAt: null,
      consult: c ? { at: c.start.getTime(), show: c.status === "done", noShow: c.status === "noshow", objections: c.objections || [], paid: l.stage === "Won" } : undefined,
    };
    if (l.stage === "Won") {
      const wonAt = at.Won ?? (l.customerSince ? l.customerSince.getTime() : since);
      r.outcome = "won";
      r.outcomeAt = wonAt;
      r.daysToPaid = Math.max(0, (wonAt - created) / DAY);
      r.deferredBefore = 0;
      r.revenue = packageValue(l) || l.amountPaid || 0;
    } else if (l.stage === "Lost") {
      r.outcome = "lost";
      r.outcomeAt = since;
      r.lostReason = l.lostReason || "Other";
      r.lostStage = l.prevStage || "Qualified";
    } else if (l.stage === "Deferred") {
      r.outcome = "deferred";
      r.outcomeAt = since;
      r.lostStage = l.prevStage || "Qualified";
      r.deferDays = l.deferredUntil ? Math.max(0, Math.round((l.deferredUntil - since) / DAY)) : 30;
    }
    return r;
  });
}

// A range is { start, end } in ms
export const prevRange = ({ start, end }) => ({ start: start - (end - start), end: start });
export const inRange = (t, r) => t != null && t >= r.start && t < r.end;

export function kpis(rows, range) {
  const created = rows.filter((r) => inRange(r.created, range));
  const won = rows.filter((r) => r.outcome === "won" && inRange(r.outcomeAt, range));
  const revenue = won.reduce((s, r) => s + r.revenue, 0);
  // Flow-based: payments in the period ÷ leads in the period (a cohort measure undercounts recent periods)
  const bornWon = won.filter((r) => r.careKind === "B" && !(r.deferredBefore > 30));
  const avgDays = bornWon.length ? bornWon.reduce((s, r) => s + r.daysToPaid, 0) / bornWon.length : null;
  return { leads: created.length, won: won.length, revenue, conv: created.length ? (won.length / created.length) * 100 : 0, avgDays };
}

// Leads that entered each stage during the period
export const stagesReached = (rows, range) =>
  STAGE_IDS.slice(0, -2).map((name) => ({ name, value: rows.filter((r) => inRange(r.at[name], range)).length }));

export function lostReasons(rows, range) {
  const n = {};
  rows.filter((r) => r.outcome === "lost" && inRange(r.outcomeAt, range)).forEach((r) => (n[r.lostReason] = (n[r.lostReason] || 0) + 1));
  return Object.entries(n).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

export const salesBySource = (rows, range, sources) =>
  sources.map((name) => ({ name, ...kpis(rows.filter((r) => r.source === name), range) })).sort((a, b) => b.leads - a.leads);
