// One family, two leads (two phone numbers): what the kept lead looks like after a merge.
// Pure, covered by tests/merge-leads.test.mjs. The records themselves (payments, consultations,
// follow-ups, history…) are moved by crm_merge_leads in the database, all or nothing.

import { STAGE_IDS, leadPatch, packageValue, uiLeadToDb } from "./data.js";
import { leadNumbers } from "./whatsapp-inbox.js";

// A paid customer is always kept; otherwise the lead that got further, then the older one
const rank = (l) => ({ Won: 1000, Deferred: -1, Lost: -2 }[l.stage] ?? STAGE_IDS.indexOf(l.stage));
export const keepFirst = (a, b) => (rank(b) - rank(a) || a.createdAt - b.createdAt) <= 0 ? [a, b] : [b, a];

const empty = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);
const NO_NAME = /^(whatsapp (user|contact)|unnamed|new lead)$/i;
// Filled in together, or the kept lead could end up with half of each
const GROUPS = [["shiftType", "shiftHours"], ["careStart", "careEnd"], ["babyDob", "babyAgeUnit"], ["dueDate"], ["hospital"], ["zone"], ["address"], ["email"], ["owner"], ["priority"], ["services"], ["programs"], ["prenatalPrograms"], ["birthWeights"], ["currentWeights"], ["quoted"], ["customerSince"]];
const LISTS = ["keyNotes", "sessions", "payments"]; // both leads' entries are kept

// keepChats / goneChats: whether the customer has written on WhatsApp from that lead's number
export function mergedLead(keep, gone, { keepChats, goneChats }) {
  const next = { ...keep };
  // The kept lead's own details win; the other one only fills what's missing
  for (const keys of GROUPS) if (empty(keep[keys[0]]) && !empty(gone[keys[0]])) for (const k of keys) next[k] = gone[k] ?? null;
  for (const k of LISTS) if (!empty(gone[k])) next[k] = [...(keep[k] || []), ...gone[k]];
  // An agreed price; a paid customer's comes from their orders
  if (keep.stage !== "Won" && !keep.dealValue) next.dealValue = gone.dealValue;
  if (NO_NAME.test(keep.name || "")) next.name = gone.name;
  if (!(keep.babies > 1) && gone.babies > 1) next.babies = gone.babies;
  // A birth moves Expecting to Born, never back
  if (!gone.careUnknown && (keep.careUnknown || (keep.careKind === "P" && gone.careKind === "B"))) Object.assign(next, { careKind: gone.careKind, careUnknown: false });
  if (gone.notes && gone.notes !== keep.notes) next.notes = [keep.notes, gone.notes].filter(Boolean).join("\n");
  // They first came to us through whichever lead is older, so reports credit that source
  if (gone.createdAt < keep.createdAt) Object.assign(next, { createdAt: gone.createdAt, source: gone.source });
  if (gone.lastActivity?.at > (keep.lastActivity?.at || 0)) next.lastActivity = gone.lastActivity;

  // The number they use on WhatsApp is the main one
  const main = !keepChats && goneChats ? gone : keep;
  next.phone = main.phone;
  if (main === gone) Object.assign(next, { waUserId: gone.waUserId ?? null, waUsername: gone.waUsername ?? null });
  next.altPhones = [...new Set([...leadNumbers(keep), ...leadNumbers(gone)])].filter((p) => p !== leadNumbers(main)[0]);

  if (goneChats) {
    next.needsReply = !!(keep.needsReply || gone.needsReply);
    // Both chats become one: it's only read (or resolved) as far as both were
    for (const k of ["inboxReadAt", "inboxResolvedAt"]) {
      const times = (keepChats ? [keep[k], gone[k]] : [gone[k]]).map((v) => (v ? new Date(v) : null));
      next[k] = times.includes(null) ? null : new Date(Math.min(...times));
    }
  }
  return next;
}

// The changed columns and meta keys to save on the kept lead
export function mergePatch(keep, gone, chats) {
  const next = mergedLead(keep, gone, chats);
  const calc = { packageValue, serviceDays: (l) => (l.careStart && l.careEnd ? Math.round((l.careEnd - l.careStart) / 86400000) + 1 : null) };
  const { row, meta } = leadPatch(uiLeadToDb(keep, calc), uiLeadToDb(next, calc)) || { row: {}, meta: { set: {}, unset: [] } };
  // As stored: uiLeadToDb would cut another country's number to 10 digits
  if (next.phone !== keep.phone) row.phone = row.whatsapp = next.phone;
  if (gone.enquiredAt > keep.enquiredAt) row.lead_date = gone.enquiredAt.toISOString();
  if (gone.deals) {
    // Its orders move over: the amounts are read from the orders again, so both are counted
    for (const k of ["amountPaid", "dealValue", "package", "paymentStatus", "packageValue"]) {
      delete meta.set[k];
      meta.unset.push(k);
    }
  }
  return { row, meta };
}
