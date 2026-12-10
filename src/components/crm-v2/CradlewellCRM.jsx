"use client";
/* Cradlewell CRM — UI from the CradlewellCRM prototype, wired to Supabase via ./data.js */
import React, { useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } from "react";
import {
  Home, MessageSquare, ListChecks, CalendarDays, Kanban, BarChart3, Users, Flame, Clock,
  Calendar, IndianRupee, PauseCircle, Plus, MessageCircle, Phone, Settings, Search,
  ChevronDown, ChevronRight, Menu, X, Check, AlarmClock, CornerDownLeft, ArrowRight, UserPlus, AlertCircle, Table2, ListFilter, ArrowUpDown, Layers, Upload,
  ArrowUp, ArrowDown, ExternalLink, AlertTriangle, CircleDot, Baby, Package, Megaphone, Building2, MapPin, Hash,
  EyeOff, Globe, Infinity as InfinityIcon, CalendarClock, UserRound, Zap, Weight, SunMoon, Timer, CircleX, CalendarCheck, CalendarPlus,
  HandHeart, Wallet, IdCard, CalendarRange, StickyNote, FileText, MoreHorizontal, Copy, ChevronLeft, Send, Paperclip, PhoneCall, Slash, ArrowRightLeft, Pencil, CheckCheck, PhoneMissed, Image as ImageIcon,
  ArrowLeft, CircleCheck, Rows3, Video, PhoneOff, UserX, Sprout, List,
  LogOut, Flag, ChevronUp, Trash2, GripVertical, HeartHandshake, ArrowUpRight,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from "recharts";
import { EMPTY_WA, mergeWa, buildChats, startChats, canStartChat, typedPhone, quietFor, RECENT_MS, waKey, showPhone } from "./whatsapp-inbox";
import { crmPath } from "@/lib/crm-host";
import { loadCRM, enqueue, enqueueLater, cancelLater, flush, hasPending, restoreStash, retryStash, discardStash, setSaveStatusHandler, settleTasks, stageKey, leadPatch, mergeRemote, mergeRemoteMap, isBusy, isRemote, setSaveErrorHandler, setAssignedHandler, recordWin, diffById, diffTimelines, uiLeadToDb, uiFollowupToDb, pack, isStashed } from "./data";
import {
  buildMyDay, applyOutcome, outcomeProblem, snoozeTask, reconcileTasks, followUpDatesToTasks, taskVisible, balanceOf,
  OUTCOMES_FOR, CLOSING_OUTCOMES, MYDAY_RULES, istDayDiff, istParts, istAt, fromIstInput, toIstInput, laterToday, tomorrowAt, inDaysAt,
  fmtIstTime, fmtIstDay, fmtIstWhen, fmtIstLongDate, istGreeting, dueText, lastContactText,
} from "./myday";

/* ==========================================================================
   LIVE DATA — leads, follow-ups, consultations and timelines are loaded from
   Supabase on start (see ./data.js). My day is built from that same data by
   ./myday.js (its rules, counts and task lifecycle live there).
   ========================================================================== */

// Placeholder activity history for the lead drawer, by section
const ACTIVITY_TEMPLATES = {
  respond: ["Lead messaged on WhatsApp", "Package overview sent", "Brochure sent on WhatsApp"],
  new: ["Lead created", "Auto-welcome sent on WhatsApp", "Brochure sent on WhatsApp"],
  overdue: ["Follow-up missed", "WhatsApp sent · no reply", "Discovery call · 6 min"],
  due: ["Follow-up scheduled for today", "Call · 9 min", "Brochure sent on WhatsApp"],
  payment: ["Payment link sent", "Consult completed", "Consult booked"],
  schedule: ["Slot booked for today", "Call · 4 min", "Lead created"],
};

// Stat deltas and the "My leads" filter options (mock)

/* ==========================================================================
   Design tokens
   ========================================================================== */

const ACCENT = "#B4436C";

// Status tags get a 6px coloured dot; package names are plain grey text.
// Packages the team actually sells (names used on real closures). Free text is still allowed in the Won dialog.
const REAL_PACKAGES = ["1-Day Trial", "3-Days Trial", "7-Days Trial", "15 Days", "1 Month", "Monthly Day shift package", "1 Month Night Shift service", "60 Days"];
const PACKAGES = new Set(REAL_PACKAGES);
// Expert sessions (lactation, yoga, nutrition…) and their prices came from the prototype. Hidden until real ones exist.
const SELL_EXPERTS = false;
const TAG_DOTS = {
  New: "bg-brand",
  Interested: "bg-blue-500",
  "Not responding": "bg-red-500",
  Deferred: "bg-stone-400",
  "Price concern": "bg-amber-500",
  Converted: "bg-emerald-500",
  Lost: "bg-stone-300",
};

const OUTCOMES = ["Interested", "Not responding", "Deferred", "Price concern", "Converted", "Lost"];

/* ==========================================================================
   Utilities
   ========================================================================== */

const initials = (name) =>
  name.split(" ").map((p) => p[0]).join("").replace(".", "").slice(0, 2).toUpperCase();

const fmtTime = (d) => {
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${ampm}`;
};

const fmtDay = (d) =>
  `${d.toLocaleDateString("en-GB", { weekday: "short" })}, ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;

const isTypingTarget = (el) =>
  el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

function useOutsideClick(ref, onOutside, active) {
  useEffect(() => {
    if (!active) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onOutside();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, onOutside, active]);
}

/* ==========================================================================
   Small building blocks
   ========================================================================== */

function Avatar({ name, size = "sm" }) {
  const dims = size === "lg" ? "h-10 w-10 text-sm" : "h-6 w-6 text-micro";
  return (
    <div className={`${dims} shrink-0 rounded-full bg-surface-active text-ink-3 flex items-center justify-center font-medium tracking-wide`}>
      {initials(name)}
    </div>
  );
}

function Tag({ label, className = "" }) {
  if (!label) return null;
  if (PACKAGES.has(label) || !TAG_DOTS[label]) {
    return <span className={`text-ink-3 whitespace-nowrap ${className}`}>{label}</span>;
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-ink-3 whitespace-nowrap ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${TAG_DOTS[label]}`} />
      {label}
    </span>
  );
}

function Kbd({ children }) {
  return (
    <kbd className="inline-flex min-w-[16px] h-4 items-center justify-center rounded border border-line-control bg-white px-1 font-sans text-micro text-ink-4 tabular-nums">
      {children}
    </kbd>
  );
}

// Simple WhatsApp-style glyph: speech bubble with a handset inside
function WhatsAppIcon({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 20.5l1.3-4.1A8.5 8.5 0 1 1 8 19.6z" />
      <path d="M9.2 8.6c-.3.9 0 2.3 1.1 3.6 1.2 1.4 2.8 2.2 3.9 2l.9-1-1.6-1.1-.8.6c-.6-.3-1.4-1-1.8-1.7l.6-.8-1-1.7z" fill="currentColor" strokeWidth="0.6" />
    </svg>
  );
}

function GhostIcon({ title, onClick, active, children }) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`h-7 w-7 rounded-md flex items-center justify-center transition-colors duration-150 ${
        active ? "bg-surface-active text-ink" : "text-ink-4 hover:bg-surface-active hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

/* Buttons: one recipe for every rectangular button.
   btn(variant, size) → class string. variant: primary | secondary | ghost | danger; size: sm (28px) | md (32px) | lg (36px) */
const BTN_BASE = "inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed";
const BTN_SIZE = { sm: "h-7 px-2.5 text-small", md: "h-8 px-3 text-body", lg: "h-9 px-3.5 text-body" };
const BTN_VARIANT = {
  primary: "bg-ink text-white hover:bg-black",
  secondary: "border border-line-control bg-white text-ink hover:border-line-strong hover:bg-surface-subtle",
  ghost: "text-ink-3 hover:bg-surface-hover hover:text-ink",
  danger: "bg-red-700 text-white hover:bg-red-800",
};
const btn = (variant = "secondary", size = "md") => `${BTN_BASE} ${BTN_SIZE[size]} ${BTN_VARIANT[variant]}`;

function SmallButton({ onClick, children, className = "" }) {
  return (
    <button onClick={onClick} className={`${btn("secondary", "sm")} ${className}`}>
      {children}
    </button>
  );
}

function MenuItem({ onClick, hint, children }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-2 rounded-md px-2 h-8 text-body text-left text-ink transition-colors duration-150 hover:bg-surface-hover">
      <span className="flex-1 flex items-center gap-2">{children}</span>
      {hint && <Kbd>{hint}</Kbd>}
    </button>
  );
}

/* ==========================================================================
   Sidebar
   ========================================================================== */

/* ==========================================================================
   Sidebar
   ========================================================================== */

function NavItem({ item, active, onClick }) {
  const Icon = item.icon;
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`group w-full flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-body-lg leading-5 border transition-colors ${
        active
          ? "bg-white border-line-control text-ink font-medium"
          : "border-transparent text-ink-2 hover:bg-black/[0.04]"
      }`}
    >
      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-ink" : "text-ink-3"}`} strokeWidth={1.75} />
      <span className="flex-1 text-left truncate">{item.label}</span>
      {item.badge && item.badge.text && (
        <span
          className={`text-caption leading-none rounded-md px-1.5 py-1 font-medium ${
            {
              blue: "bg-blue-50 text-blue-700",
              red: "bg-red-50 text-red-700",
              amber: "bg-amber-50 text-amber-700",
              muted: "text-ink-4 font-normal px-0",
            }[item.badge.tone]
          }`}
        >
          {item.badge.text}
        </span>
      )}
    </button>
  );
}

function Sidebar({ sections, activeNav, setActiveNav, onSearch, open, onClose, savedViews = [], onOpenView, onNewView, onDeleteView }) {
  return (
    <>
      {/* Mobile overlay */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-30 bg-black/20 md:hidden transition-opacity ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-body-lg leading-5 focus:shadow-md">Skip to content</a>
      <aside
        aria-label="Sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-[260px] bg-surface-sidebar border-r border-line-control flex flex-col transition-transform ease-[cubic-bezier(0.22,1,0.36,1)] md:translate-x-0 ${
          open ? "translate-x-0 duration-[400ms]" : "-translate-x-full duration-[350ms]"
        }`}
      >
        {/* Product name */}
        <div className="px-3 pt-3 pb-2 flex items-center gap-1">
          <div className="flex-1 flex items-center gap-2 px-2 py-1.5">
            <span className="h-6 w-6 rounded-md text-white text-small leading-4 font-semibold flex items-center justify-center" style={{ backgroundColor: ACCENT }} aria-hidden="true">
              C
            </span>
            <span className="text-body-lg leading-5 font-medium text-ink">Cradlewell sales</span>
          </div>
          <button onClick={onClose} className="md:hidden h-8 w-8 rounded-md flex items-center justify-center text-ink-3 hover:bg-black/[0.04]" aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-3">
          {sections.map((section) => (
            <div key={section.title} className="mt-4 first:mt-2">
              <div className="px-2.5 mb-1 text-small leading-4 text-ink-4">{section.title}</div>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavItem
                    key={item.id}
                    item={item}
                    active={activeNav === item.id}
                    onClick={() => {
                      setActiveNav(item.id);
                      onClose();
                    }}
                  />
                ))}
                {section.footer && (
                  <button className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-body-lg leading-5 text-ink-4 hover:bg-black/[0.04]">
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    {section.footer}
                  </button>
                )}
              </div>
            </div>
          ))}

        </nav>

        <div className="border-t border-line-control p-3 space-y-0.5">
          <NavItem
            item={{ id: "settings", label: "Settings", icon: Settings }}
            active={activeNav === "settings"}
            onClick={() => {
              setActiveNav("settings");
              onClose();
            }}
          />
          <NavItem
            item={{ id: "logout", label: "Log out", icon: LogOut }}
            active={false}
            onClick={async () => {
              await flush();
              if (hasPending() && !window.confirm("Some changes couldn't be saved yet and will be lost if you log out. Log out anyway?")) return;
              discardStash();
              await fetch("/api/crm/auth", { method: "DELETE" }).catch(() => {});
              window.location.href = crmPath("/crm/login");
            }}
          />
        </div>
      </aside>
    </>
  );
}

/* ==========================================================================
   Overlays: toast, lead drawer, command palette
   ========================================================================== */

function Toast({ toast, onClose, raised }) {
  if (!toast) return <div role="status" aria-live="polite" className="sr-only" />;
  return (
    <div role="status" aria-live="polite" className={`fixed ${raised ? "bottom-20" : "bottom-5 md:bottom-14"} left-1/2 -translate-x-1/2 md:left-[calc(50%+130px)] z-[80]`}>
      <div key={toast.id} className="cw-toast flex items-center gap-3 rounded-lg bg-ink text-white text-body-lg leading-5 pl-3.5 pr-2 py-2 shadow-lg">
        <span>{toast.message}</span>
        {toast.undo && (
          <button onClick={toast.undo} className="rounded-md px-2 py-0.5 text-body-lg leading-5 font-medium text-[#F3B6CC] hover:bg-white/10">
            Undo
          </button>
        )}
        <button onClick={onClose} className="h-6 w-6 rounded-md flex items-center justify-center text-white/60 hover:bg-white/10" aria-label="Dismiss">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function LeadDrawer({ lead, onClose, onToast }) {
  const open = !!lead;
  const [shown, setShown] = useState(lead);
  useEffect(() => {
    if (lead) setShown(lead);
  }, [lead]);
  const l = lead || shown;
  const panelRef = useRef(null);
  const backdropRef = useRef(null);
  usePanelFocus(open, panelRef, onClose);
  const grab = useSheetDrag(panelRef, backdropRef, onClose);
  const tone = { respond: "amber", new: "sky", overdue: "red", due: "neutral", payment: "green", schedule: "neutral" }[l?.section] || "neutral";
  const activities = l ? ACTIVITY_TEMPLATES[l.section] || ACTIVITY_TEMPLATES.schedule : [];

  return (
    <>
      <div ref={backdropRef} onClick={onClose} className={`fixed inset-0 z-40 bg-black/10 max-md:bg-black/25 transition-opacity max-md:duration-500 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <aside
        ref={panelRef}
        tabIndex={-1}
        inert={!open}
        aria-label="Follow-up"
        onPointerDown={(e) => e.target.closest("[data-sheet-grab]") && grab(e)}
        className={sheetCls(open)}
      >
        <SheetHandle />
        {l && (
          <>
            <div data-sheet-grab className="flex items-center justify-between px-5 py-3 border-b border-line max-md:touch-none">
              <span className="text-small leading-4 text-ink-4">Lead</span>
              <button onClick={onClose} className="h-8 w-8 rounded-md flex items-center justify-center text-ink-3 hover:bg-surface-hover" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-6 overflow-y-auto">
              <div className="flex items-center gap-3">
                <Avatar name={l.name} tone={tone} size="lg" />
                <div>
                  <div className="text-title font-semibold leading-tight">{l.name}</div>
                  <div className="mt-1"><Tag label={l.tag} /></div>
                </div>
              </div>

              <div className="flex gap-2">
                <button onClick={() => openCall(l.phone)} className="flex-1 h-9 rounded-lg text-body-lg leading-5 font-medium text-white flex items-center justify-center gap-1.5" style={{ backgroundColor: ACCENT }}>
                  <Phone className="h-4 w-4" /> Call
                </button>
                <button onClick={() => openWhatsApp(l.phone)} className="flex-1 h-9 rounded-lg text-body-lg leading-5 font-medium border border-line-control hover:bg-stone-50 flex items-center justify-center gap-1.5">
                  <MessageCircle className="h-4 w-4" /> WhatsApp
                </button>
              </div>

              <dl className="space-y-3 text-body-lg leading-5">
                {[
                  ["Phone", l.phone],
                  ["Stage", l.stage],
                  ["Source", l.source],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-4">
                    <dt className="w-20 shrink-0 text-small leading-4 text-ink-4 pt-0.5">{k}</dt>
                    <dd className="text-ink">{v || "—"}</dd>
                  </div>
                ))}
              </dl>

              <div>
                <div className="text-small leading-4 text-ink-4 mb-2">Last 3 activities</div>
                <ol className="relative border-l border-line-control ml-1.5 space-y-4">
                  {activities.map((a, i) => (
                    <li key={a} className="pl-4 relative">
                      <span className="absolute -left-[4.5px] top-1.5 h-2 w-2 rounded-full bg-line-strong" />
                      <div className="text-body-lg leading-5">{a}</div>
                      <div className="text-small leading-4 text-ink-4">{["Today", "Yesterday", "2 days ago"][i]}</div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </>
        )}
      </aside>
    </>
  );
}

function CommandPalette({ open, onClose, leads, onSelect }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setIdx(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digitsQ = s.replace(/\D/g, "");
    return (s ? leads.filter((l) => l.name.toLowerCase().includes(s) || (digitsQ.length >= 3 && String(l.phone || "").replace(/\D/g, "").includes(digitsQ))) : leads).slice(0, 8);
  }, [q, leads]);

  if (!open) return null;

  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && results[idx]) {
      onSelect(results[idx]);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center pt-[15vh] px-4">
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />
      <div className="relative w-full max-w-[560px] rounded-xl border border-line-control bg-white shadow-modal overflow-hidden">
        <div className="flex items-center gap-2 px-4 border-b border-line">
          <Search className="h-4 w-4 text-ink-4" />
          <input
            ref={inputRef}
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIdx(0);
            }}
            onKeyDown={onKey}
            placeholder="Search leads by name or number"
            className="flex-1 py-3.5 text-body-lg leading-5 outline-none placeholder:text-ink-placeholder"
          />
          <kbd className="text-caption rounded border border-line-control px-1.5 py-0.5 text-ink-4">Esc</kbd>
        </div>
        <div className="max-h-[320px] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="px-3 py-6 text-center text-body-lg leading-5 text-ink-4">No leads match &quot;{q}&quot;</div>
          ) : (
            <>
              <div className="px-2.5 pt-1 pb-1.5 text-small leading-4 text-ink-4">Leads</div>
              {results.map((l, i) => (
                <button
                  key={l.id}
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => onSelect(l)}
                  className={`w-full flex items-center gap-3 rounded-lg px-2.5 py-2 text-left ${i === idx ? "bg-stone-100" : ""}`}
                >
                  <Avatar name={l.name} tone="neutral" />
                  <div className="flex-1 min-w-0">
                    <div className="text-body-lg leading-5 font-medium">{l.name}</div>
                    <div className="text-small leading-4 text-ink-3 truncate">{[l.stage, l.source].filter(Boolean).join(" · ")}</div>
                  </div>
                  {i === idx && <CornerDownLeft className="h-3.5 w-3.5 text-ink-4" />}
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Queue: menus, rows, sections
   ========================================================================== */

/* ==========================================================================
   Right column: timeline
   ========================================================================== */

/* ==========================================================================
   Pages
   ========================================================================== */

function PlaceholderPage({ item }) {
  const Icon = item?.icon || Home;
  return (
    <div className="px-5 md:px-12 py-10 max-w-[1160px]">
      <h1 className="text-h1 font-medium tracking-[-0.01em]">{item?.label}</h1>
      <div className="mt-10 border-t border-line pt-20 flex flex-col items-center text-center">
        <Icon className="h-5 w-5 text-ink-4 mb-3" strokeWidth={1.75} />
        <div className="text-body font-medium">{item?.label} is coming next</div>
        <div className="text-small leading-4 text-ink-4 mt-1">This screen is a placeholder in the prototype.</div>
      </div>
    </div>
  );
}

/* ---------- My day ----------
   The salesperson's daily workspace: who needs attention, why, what to do next
   and when. Every list and count comes from buildMyDay (./myday.js), and every
   action works on the same task records as Follow-ups. */

const QUEUE_TABS = [
  { id: "today", label: "Today", empty: "Nothing due today" },
  { id: "overdue", label: "Overdue", empty: "Nothing overdue" },
  { id: "scheduling", label: "Needs scheduling", empty: "Every open lead has a next step" },
];
const KIND_FILTERS = { followups: { label: "Follow-ups only", test: (r) => !!r.taskId } };
const QUEUE_PREVIEW = 4; // rows each list shows until "Show all" is clicked
const KIND_ICON = { reply: MessageCircle, consultOutcome: CalendarCheck, newLead: UserPlus, payment: IndianRupee, booking: CalendarPlus, postConsult: CalendarCheck, contact: Phone, review: Clock, schedule: CalendarClock };
const WAIT_REASONS = ["Discussing with family", "Waiting for the baby's arrival", "Comparing options", "Will confirm after hospital discharge"];
const ACTION_DEFAULT = { contact: "Call back", newLead: "Follow-up call", postConsult: "Follow up on the plan", reply: "Follow-up call", review: "Check in", booking: "Call to book a consultation", payment: "Payment follow-up", schedule: "Follow-up call" };
const mdBtn = (v = "secondary") => `${btn(v, "sm")} h-8`;

// Fields for picking a due time: shortcuts plus a custom IST date-time, with a plain-language preview
function WhenPicker({ label, value, onChange, now, idPrefix }) {
  const presets = [
    ["later", "Later today", laterToday(now)],
    ["tomorrow", "Tomorrow", tomorrowAt(now)],
    ["custom", "Custom", null],
  ];
  const at = value.preset === "custom" ? fromIstInput(value.custom) : presets.find((p) => p[0] === value.preset)?.[2];
  return (
    <fieldset>
      <legend className="block text-small leading-4 text-ink-3 mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {presets.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value.preset === id}
            onClick={() => onChange({ ...value, preset: id, custom: value.custom || toIstInput(tomorrowAt(now)) })}
            className={`h-8 rounded-md border px-2.5 text-small transition-colors duration-150 ${value.preset === id ? "border-ink bg-surface-hover text-ink" : "border-line-control text-ink-3 hover:border-line-strong"}`}
          >
            {text}
          </button>
        ))}
      </div>
      {value.preset === "custom" && (
        <input
          id={`${idPrefix}-custom`}
          aria-label={`${label}: date and time (IST)`}
          type="datetime-local"
          value={value.custom}
          min={toIstInput(now)}
          onChange={(e) => onChange({ ...value, custom: e.target.value })}
          className={`${inputCls} mt-2 tabular-nums`}
        />
      )}
      <p className="mt-1.5 text-small leading-4 text-ink-3 tabular-nums" aria-live="polite">
        {at ? <>Due {fmtIstWhen(at, now)} <span className="text-ink-4">IST</span></> : "Pick a date and time"}
      </p>
    </fieldset>
  );
}
const whenOf = (v, now) => (v.preset === "later" ? laterToday(now) : v.preset === "tomorrow" ? tomorrowAt(now) : fromIstInput(v.custom));

// Record outcome (mode "outcome") or plan the next step for an unscheduled lead (mode "schedule")
function ActionDialog({ mode, row, lead, now, onCancel, onSubmit, onHandoff }) {
  const kind = row.kind;
  const options = mode === "outcome" ? OUTCOMES_FOR[kind] || OUTCOMES_FOR.contact : [];
  const balance = balanceOf(lead);
  const [ids] = useState(() => ({ nextId: uid(), done: uid(), next: uid() }));
  const [outcome, setOutcome] = useState(null);
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [nextKind, setNextKind] = useState("task");
  const [type, setType] = useState(row.type && FU_TYPES.includes(row.type) ? row.type : kind === "payment" ? "Payment" : "Call");
  const [action, setAction] = useState(ACTION_DEFAULT[kind] || "Follow-up call");
  const [when, setWhen] = useState({ preset: "tomorrow", custom: "" });
  const [waitReason, setWaitReason] = useState(WAIT_REASONS[0]);
  const [review, setReview] = useState({ preset: "custom", custom: toIstInput(inDaysAt(now, 3)) });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const closing = outcome && CLOSING_OUTCOMES.has(outcome);
  // Booking a consultation, and a payment on a lead that isn't a customer yet, go through the existing forms
  const handoff = outcome === "Consultation booked" ? "Consult booked" : outcome === "Payment received" && lead.stage !== "Won" ? "Won" : null;
  const payingNow = outcome === "Payment received" && !handoff;
  const paid = Number(amount) || 0;
  const settles = payingNow && balance.known && paid >= balance.due;
  const needsNext = mode === "schedule" || (!!outcome && !closing && !handoff && !settles && (MYDAY_RULES.activeStages.includes(lead.stage) || lead.stage === "Deferred" || kind === "payment" || lead.stage === "Won"));
  const next = !needsNext ? null : nextKind === "task" ? { kind: "task", type, action: action.trim(), due: whenOf(when, now) } : { kind: "wait", reason: waitReason.trim(), reviewAt: whenOf(review, now) };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (handoff) return onHandoff(handoff);
    const problem =
      mode === "schedule"
        ? outcomeProblem({ outcome: "Scheduled", next, now: new Date() })
        : payingNow && !(paid > 0)
          ? "Enter the amount received."
          : outcomeProblem({ outcome, next, payment: payingNow ? { amount: paid } : null, balance, now: new Date(), needsNext });
    if (problem) return setError(problem);
    setError(null);
    setSaving(true);
    const res = await onSubmit({ outcome: mode === "schedule" ? null : outcome, note: note.trim(), next, payment: payingNow ? { amount: paid } : null, ids, closing });
    if (!res?.ok) {
      setSaving(false);
      setError(res?.error || "Couldn't save. Your entries are still here: try again.");
    }
  };

  const title = mode === "schedule" ? `Plan the next step · ${lead.name}` : `Record outcome · ${lead.name}`;
  return (
    <Modal title={title} onClose={saving ? null : onCancel} width={500}>
      <form onSubmit={submit} className="p-5 space-y-5 max-h-[70vh] overflow-y-auto" aria-busy={saving}>
        <div className="text-body text-ink-3">
          {row.reason}
          {row.due && <span className="text-ink-4"> · {dueText(row, now)}</span>}
        </div>

        {mode === "outcome" && (
          <fieldset>
            <legend className="block text-small leading-4 text-ink-3 mb-1.5">What happened? <span className="text-brand">*</span></legend>
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Outcome">
              {options.map((o) => (
                <button key={o} type="button" role="radio" aria-checked={outcome === o} onClick={() => { setOutcome(o); setError(null); }} className={`min-h-9 rounded-md border px-3 py-1.5 text-left text-body flex items-center justify-between gap-2 transition-colors duration-150 ${outcome === o ? "border-ink ring-1 ring-ink bg-surface-hover text-ink font-medium" : "border-line-control text-ink-2 hover:border-line-strong"}`}>
                  {o}
                  {outcome === o && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {payingNow && (
          <Field label={balance.known ? `Amount received now (₹) · ${fmtINR(balance.due)} due` : "Amount received now (₹)"} required>
            <input type="number" inputMode="numeric" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} tabular-nums`} />
            {balance.known && paid > 0 && paid <= balance.due && (
              <span className="mt-1 block text-small text-ink-4">{settles ? "Paid in full: the payment follow-up closes." : `${fmtINR(balance.due - paid)} will still be due, so plan the next payment follow-up.`}</span>
            )}
          </Field>
        )}

        {handoff === "Consult booked" && <p className="text-small leading-5 text-ink-3">Next, pick the slot in the booking form. The booking task closes once the consultation is on the calendar.</p>}
        {handoff === "Won" && <p className="text-small leading-5 text-ink-3">Next, record the package and amount in the payment form. The payment task closes only when the full amount is received.</p>}
        {closing && <p className="text-small leading-5 text-ink-3">After saving, confirm the lost reason. If you cancel that, the lead stays open under Needs scheduling.</p>}

        {mode === "outcome" && outcome && !handoff && (
          <Field label="Note">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Optional · what was said" className="w-full rounded-md border border-line-control px-3 py-2 text-body outline-none resize-none placeholder:text-ink-placeholder focus:border-line-heavy" />
          </Field>
        )}

        {needsNext && (
          <div className="space-y-4 rounded-lg border border-line p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-body font-medium">Next step</div>
              <div className="h-8 flex items-center rounded-md border border-line-control p-0.5" role="radiogroup" aria-label="Next step">
                {[["task", "Schedule an action"], ["wait", "Wait for customer"]].map(([k, l]) => (
                  <button key={k} type="button" role="radio" aria-checked={nextKind === k} onClick={() => setNextKind(k)} className={`h-[26px] rounded px-2 text-small transition-colors duration-150 ${nextKind === k ? "bg-surface-active text-ink" : "text-ink-4 hover:text-ink"}`}>{l}</button>
                ))}
              </div>
            </div>
            {nextKind === "task" ? (
              <>
                <fieldset>
                  <legend className="block text-small leading-4 text-ink-3 mb-1.5">Type</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {FU_TYPES.map((t) => (
                      <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={`h-8 rounded-md border px-2.5 text-small inline-flex items-center gap-1.5 transition-colors duration-150 ${type === t ? "border-ink bg-surface-hover" : "border-line-control text-ink-3 hover:border-line-strong"}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${FU_TYPE_COLOR[t].dot}`} />
                        {t}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <Field label="Next action" required>
                  <input value={action} onChange={(e) => setAction(e.target.value)} className={inputCls} />
                </Field>
                <WhenPicker label="When" value={when} onChange={setWhen} now={now} idPrefix="due" />
              </>
            ) : (
              <>
                <Field label="Waiting for" required>
                  <input list="cw-wait-reasons" value={waitReason} onChange={(e) => setWaitReason(e.target.value)} className={inputCls} />
                  <datalist id="cw-wait-reasons">{WAIT_REASONS.map((w) => <option key={w} value={w} />)}</datalist>
                </Field>
                <WhenPicker label="Review on" value={review} onChange={setReview} now={now} idPrefix="review" />
              </>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-small leading-5 text-red-800">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <SecondaryButton type="button" onClick={onCancel} disabled={saving}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving || (mode === "outcome" && !outcome)}>
            {saving ? "Saving…" : handoff === "Consult booked" ? "Open booking form" : handoff === "Won" ? "Open payment form" : closing ? "Save and choose lost reason" : mode === "schedule" ? "Save next step" : "Save outcome"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function SnoozeDialog({ row, now, onCancel, onSubmit }) {
  const [when, setWhen] = useState({ preset: "tomorrow", custom: "" });
  const [ids] = useState(() => ({ taskId: uid() }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const at = whenOf(when, now);
    if (!at) return setError("Pick a date and time.");
    if (at <= new Date()) return setError("Pick a time in the future.");
    setSaving(true);
    const res = await onSubmit(at, ids);
    if (!res?.ok) {
      setSaving(false);
      setError(res?.error || "Couldn't save. Try again.");
    }
  };
  return (
    <Modal title={`Snooze · ${row.name}`} onClose={saving ? null : onCancel} width={420}>
      <form onSubmit={submit} className="p-5 space-y-4" aria-busy={saving}>
        <p className="text-body text-ink-3">{row.reason}. The same task moves to the new time and comes back to the queue then.</p>
        <WhenPicker label="Snooze until" value={when} onChange={setWhen} now={now} idPrefix="snooze" />
        {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-small text-red-800">{error}</div>}
        <div className="flex justify-end gap-2">
          <SecondaryButton type="button" onClick={onCancel} disabled={saving}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>{saving ? "Saving…" : "Snooze"}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function PaymentsDialog({ payments, now, onOpenLead, onClose }) {
  return (
    <Modal title="Outstanding payments" onClose={onClose} width={560}>
      <div className="max-h-[65vh] overflow-y-auto">
        {payments.list.length === 0 ? (
          <div className="p-8 text-center text-body text-ink-4">No outstanding payments</div>
        ) : (
          <ul className="divide-y divide-line-subtle">
            {payments.list.map(({ lead, known, due, total, task }) => (
              <li key={lead.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-body font-medium text-ink truncate">{lead.name} <span className="font-normal text-ink-4">· {lead.stage === "Won" ? "Customer" : lead.stage}</span></div>
                  <div className="text-small text-ink-4 tabular-nums">
                    {known ? `${fmtINR(due)} due of ${fmtINR(total)}` : "Amount not recorded yet"} · {task ? `Payment follow-up ${dueText({ due: task.due, overdueBy: Math.max(0, now - task.due) }, now)}` : "No payment follow-up scheduled"}
                  </div>
                </div>
                <button type="button" onClick={() => onOpenLead(lead.id)} className={mdBtn()}>Open</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="px-5 py-3 border-t border-line text-small text-ink-4">A payment appears in your queue when its follow-up is due.</div>
    </Modal>
  );
}

function SummaryCard({ label, icon: Icon, onClick, ariaLabel, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="group/c text-left rounded-xl border border-line bg-white px-4 py-3.5 min-h-[92px] transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-lift min-w-0"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-small leading-4 text-ink-4">{label}</span>
        <Icon className="h-[15px] w-[15px] text-ink-4 shrink-0 group-hover/c:text-ink-3" strokeWidth={1.75} />
      </div>
      {children}
    </button>
  );
}

function ActionRow({ row, now, selected, called, onSelect, onOpenLead, onWhatsApp, onRecord, onSnooze, onSchedule, onRecordConsult }) {
  const Icon = KIND_ICON[row.kind] || Phone;
  const late = row.overdueBy > 0;
  const ref = useRef(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);
  const primary =
    row.kind === "schedule" ? { label: "Schedule follow-up", run: onSchedule }
      : row.kind === "consultOutcome" ? { label: "Record outcome", run: onRecordConsult }
      : { label: "Record outcome", run: onRecord };
  const canSnooze = row.kind !== "schedule" && row.kind !== "consultOutcome" && row.kind !== "reply";
  return (
    <li
      ref={ref}
      data-row={row.id}
      onClick={() => onSelect(row.id)}
      className={`relative grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2.5 px-3 sm:px-4 py-3 transition-colors duration-150 ${selected ? "bg-surface-hover" : "hover:bg-surface-subtle"}`}
    >
      {selected && <span className="absolute left-0 top-3 bottom-3 w-[2px] rounded-full" style={{ backgroundColor: ACCENT }} aria-hidden="true" />}
      <div className="min-w-0 flex gap-3">
        <span className={`mt-0.5 h-7 w-7 shrink-0 rounded-md flex items-center justify-center ${late ? "bg-red-50 text-red-600" : row.kind === "reply" ? "bg-amber-50 text-amber-700" : "bg-surface-hover text-ink-3"}`} aria-hidden="true">
          <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <button type="button" onClick={(e) => { e.stopPropagation(); onOpenLead(); }} className="font-medium text-ink hover:underline underline-offset-2 decoration-line-heavy text-left">
              {row.name}
            </button>
            {row.care && <span className="text-small text-ink-4">· {row.care}</span>}
            {row.stage && row.kind === "schedule" && <span className="text-small text-ink-4">· {row.stage}</span>}
          </div>
          <div className="mt-0.5 text-body text-ink-2">
            {row.reason}
            {row.nextAction && row.nextAction !== row.reason && row.kind !== "schedule" && <span className="text-ink-4"> · Next: {row.nextAction}</span>}
          </div>
          <div className="mt-1 text-small leading-4 text-ink-4 tabular-nums">
            {row.kind !== "schedule" && (
              <>
                <span className={late ? "text-red-700 font-medium" : row.due && istDayDiff(row.due, now) === 0 ? "text-ink-3" : ""}>{dueText(row, now)}</span>
                {" · "}
              </>
            )}
            {lastContactText(row.lastContact, now)}
          </div>
          {(row.note || row.automation || row.amount) && (
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-small leading-4 text-ink-4">
              {row.amount && <span>{row.amount.known ? `${fmtINR(row.amount.due)} due of ${fmtINR(row.amount.total)}` : "Amount not recorded yet"}</span>}
              {row.note && <span>{row.note[0].toUpperCase() + row.note.slice(1)}</span>}
              {row.automation && <span className="inline-flex items-center gap-1"><WhatsAppIcon className="h-3 w-3" /> {row.automation}</span>}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pl-10 sm:pl-0 sm:justify-end sm:self-center" onClick={(e) => e.stopPropagation()}>
        {row.phone && row.kind !== "schedule" && (
          <button type="button" onClick={onWhatsApp} className={mdBtn()} aria-label={`WhatsApp ${row.name}`}><WhatsAppIcon className="h-3.5 w-3.5" /> WhatsApp</button>
        )}
        {row.kind === "schedule" && <button type="button" onClick={onOpenLead} className={mdBtn()}>Review lead</button>}
        {canSnooze && <button type="button" onClick={onSnooze} className={mdBtn("ghost")} aria-label={`Snooze ${row.name}`}><AlarmClock className="h-3.5 w-3.5" /> Snooze</button>}
        <button type="button" onClick={primary.run} className={`${mdBtn("primary")} ${called ? "ring-2 ring-brand/40" : ""}`} aria-label={`${primary.label} for ${row.name}`}>
          {primary.label}
        </button>
      </div>
    </li>
  );
}


function MyDay({ now, leads, followups, consults, timelines, rules, revenue, dataStatus, opportunities, setFollowups, setLeads, setTimelines, showToast, onOpenLead, onOpenConsult, onOpenChat, onOpenNewLeads, onRequestStage, onEditTarget }) {
  const minute = Math.floor(now / 60000);
  const day = useMemo(() => buildMyDay({ leads, followups, consults, timelines, now, rules }), [leads, followups, consults, timelines, rules, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const { queue, cards, consultations } = day;
  const [tab, setTab] = useState(() => (queue.overdue.length && !queue.today.length ? "overdue" : "today"));
  const [kindFilter, setKindFilter] = useState(null);
  const [shownBy, setShownBy] = useState({}); // group id → true when opened to show every row
  const [olderOpen, setOlderOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [dialog, setDialog] = useState(null); // { type: "outcome" | "schedule" | "snooze", row }
  const [paymentsOpen, setPaymentsOpen] = useState(false);
  const [called, setCalled] = useState(() => new Set());
  const queueRef = useRef(null);

  const filterRows = (rows) => (kindFilter ? rows.filter(KIND_FILTERS[kindFilter].test) : rows);
  const counts = Object.fromEntries(QUEUE_TABS.map((t) => [t.id, filterRows(queue[t.id]).length]));
  const rows = filterRows(queue[tab]);
  const recentDays = rules?.schedulingRecentDays ?? MYDAY_RULES.schedulingRecentDays;
  // Needs scheduling: leads active recently first; the older backlog stays listed, folded away
  const groups =
    tab === "scheduling"
      ? [
          { id: "recent", label: `Active in the last ${recentDays} days`, rows: rows.filter((r) => r.recent) },
          { id: "older", label: `Older backlog · nothing happened for ${recentDays}+ days`, rows: rows.filter((r) => !r.recent), folded: !olderOpen },
        ].filter((g) => g.rows.length)
      : [{ id: "all", label: null, rows }];
  const shownIn = (g) => (shownBy[g.id] ? g.rows : g.rows.slice(0, QUEUE_PREVIEW));
  const visible = groups.flatMap((g) => (g.folded ? [] : shownIn(g)));
  const leadOf = (id) => leads.find((l) => l.id === id);
  useEffect(() => setShownBy({}), [tab, kindFilter]);

  const goQueue = (t, k = null) => {
    setTab(t);
    setKindFilter(k);
    setTimeout(() => queueRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 20);
  };

  // Writes go through the CRM's save queue. This waits for the server and reports
  // whether the change reached it; if not, it stays queued on this device.
  const confirmSaved = async (keys) => {
    await new Promise((r) => setTimeout(r, 60)); // let the save effect queue the change
    // A retry after a failure sends the kept write again right away
    if (keys.some(([coll, id]) => isStashed(coll, id))) await retryStash();
    else await flush();
    if (keys.some(([coll, id]) => isStashed(coll, id))) {
      return { ok: false, error: "Couldn't reach the server, so this isn't saved yet. It's kept on this device and will retry automatically. You can also try again now." };
    }
    return { ok: true };
  };

  const addEvents = (lead, events) =>
    setTimelines((t) => {
      const cur = t[lead.id] || buildTimeline(lead);
      const have = new Set(cur.map((e) => e.id));
      return { ...t, [lead.id]: [...events.filter((e) => !have.has(e.id)), ...cur] };
    });

  const whatsapp = (row) => { onOpenChat(row.phone); setCalled((s) => new Set(s).add(row.id)); };

  const submitAction = async (row, { outcome, note, next, payment, ids, closing }) => {
    const lead = leadOf(row.leadId);
    if (!lead) return { ok: false, error: "This lead no longer exists." };
    const input = { lead, row: dialog.type === "schedule" ? null : row, outcome, note, next, payment, now: new Date(), by: ME, nextId: ids.nextId, eventIds: { done: ids.done, next: ids.next } };
    const res = applyOutcome({ ...input, followups });
    setFollowups((fs) => applyOutcome({ ...input, followups: fs }).followups);
    setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, ...res.leadPatch } : l)));
    addEvents(lead, res.events);
    const keys = [["leads", lead.id], ...(row.taskId ? [["followups", row.taskId]] : []), ...(next?.kind === "task" ? [["followups", ids.nextId]] : [])];
    const saved = await confirmSaved(keys);
    if (!saved.ok) return saved;
    setDialog(null);
    setCalled((s) => { const n = new Set(s); n.delete(row.id); return n; });
    if (closing) onRequestStage(lead.id, "Lost");
    else
      showToast(
        next?.kind === "task" ? `Saved · next: ${next.action}, ${fmtIstWhen(next.due, new Date())}` : next?.kind === "wait" ? `Saved · review ${fmtIstWhen(next.reviewAt, new Date())}` : `Saved · ${outcome}`,
      );
    return { ok: true };
  };

  const submitSnooze = async (row, at, ids) => {
    const lead = leadOf(row.leadId);
    if (!lead) return { ok: false, error: "This lead no longer exists." };
    const now2 = new Date();
    let keys;
    if (row.taskId) {
      setFollowups((fs) => snoozeTask(fs, row.taskId, at, now2, ME));
      keys = [["followups", row.taskId]];
    } else if (row.kind === "review") {
      setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, waiting: { ...l.waiting, reviewAt: at } } : l)));
      keys = [["leads", lead.id]];
    } else {
      // A new lead without a task: the snooze becomes its first-contact task
      setFollowups((fs) => (fs.some((f) => f.id === ids.taskId) ? fs.map((f) => (f.id === ids.taskId ? { ...f, due: at } : f)) : [...fs, { id: ids.taskId, leadId: lead.id, type: "Call", action: NEXT_ACTION_BY_STAGE.New, due: at, owner: lead.owner || ME, status: "open", createdAt: now2 }]));
      setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, nextFollowUp: at } : l)));
      keys = [["followups", ids.taskId]];
    }
    addEvents(lead, [{ id: `ev-snooze-${row.id}-${at.getTime()}`, type: "followup", by: ME, at: now2, when: at, snoozed: true, action: row.nextAction || row.reason }]);
    const saved = await confirmSaved(keys);
    if (!saved.ok) return saved;
    setDialog(null);
    showToast(`Snoozed until ${fmtIstWhen(at, new Date())}`);
    return { ok: true };
  };

  // Keyboard: J/K move, Enter opens the lead, W WhatsApp, E record outcome, S snooze
  useEffect(() => {
    const onKey = (e) => {
      if (dialog || paymentsOpen || isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const key = e.key.toLowerCase();
      const idx = visible.findIndex((r) => r.id === selectedId);
      if (key === "j" || key === "k") {
        e.preventDefault();
        if (!visible.length) return;
        const n = idx === -1 ? 0 : key === "j" ? Math.min(idx + 1, visible.length - 1) : Math.max(idx - 1, 0);
        setSelectedId(visible[n].id);
        return;
      }
      const row = visible[idx];
      if (!row) return;
      if (e.key === "Enter") onOpenLead(row.leadId);
      else if (key === "w" && row.phone) whatsapp(row);
      else if (key === "e") row.kind === "consultOutcome" ? onOpenConsult(row.consultId, "outcome") : setDialog({ type: row.kind === "schedule" ? "schedule" : "outcome", row });
      else if (key === "s" && row.taskId) setDialog({ type: "snooze", row });
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const consultSummary =
    consultations.length === 0
      ? "No consultations scheduled today"
      : consultations.every((c) => c.status === "completed" || c.status === "noshow")
        ? "All consultations completed"
        : [cards.consultations.upcoming && `${cards.consultations.upcoming} upcoming`, cards.consultations.toRecord && `${cards.consultations.toRecord} to record`, cards.consultations.completed && `${cards.consultations.completed} completed`].filter(Boolean).join(" · ");
  const summary = [`${queue.today.length} action${queue.today.length === 1 ? "" : "s"} due today`, `${queue.overdue.length} overdue`, `${consultations.length} consultation${consultations.length === 1 ? "" : "s"}`].join(" · ");
  const dialogLead = dialog ? leadOf(dialog.row.leadId) : null;

  return (
    <div className="px-4 sm:px-6 md:px-12 pt-6 sm:pt-10 pb-16 max-w-[1080px]">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="text-small leading-4 text-ink-4">{fmtIstLongDate(now)}</div>
          <h1 className="mt-1.5 text-h1 font-medium tracking-[-0.01em] text-ink">{istGreeting(now)}</h1>
          <p className="mt-1 text-body-lg text-ink-3 tabular-nums">{summary}</p>
        </div>
        <div className="sm:text-right text-small leading-5 text-ink-4 tabular-nums">
          {revenue && (
            <button type="button" onClick={onEditTarget} className="hover:text-ink transition-colors duration-150" title="Received on deals closed this month · change the target in Settings">
              Revenue · {revenue.month} <span className="text-ink-2 font-medium">{fmtShortINR(revenue.amount)}</span> of {fmtShortINR(revenue.target)}
            </button>
          )}
          <div role="status" className={dataStatus.error ? "text-amber-700" : ""}>
            {dataStatus.error ? (
              <>Couldn&apos;t refresh · showing data from {fmtIstTime(dataStatus.updatedAt)} · <button type="button" onClick={dataStatus.onRetry} className="underline underline-offset-2">Retry</button></>
            ) : (
              <>Updated {fmtIstTime(dataStatus.updatedAt)}</>
            )}
          </div>
        </div>
      </header>

      {/* Summary cards */}
      <div className="mt-6 sm:mt-8 grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <SummaryCard label="New leads today" icon={UserPlus} onClick={onOpenNewLeads} ariaLabel={`New leads today: ${cards.newLeads.received}, ${cards.newLeads.needContact} need first contact. Open the list.`}>
          <div className="mt-1.5 text-title leading-none font-medium tabular-nums text-ink">{cards.newLeads.received}</div>
          <div className="mt-1.5 text-caption text-ink-4 tabular-nums">{cards.newLeads.received ? (cards.newLeads.needContact ? `${cards.newLeads.needContact} need first contact` : "All contacted") : "None yet today"}</div>
        </SummaryCard>
        <SummaryCard label="Consultations today" icon={CalendarDays} onClick={() => document.getElementById("sec-consults")?.scrollIntoView({ behavior: "smooth", block: "start" })} ariaLabel={`Consultations today: ${consultations.length}. ${consultSummary}.`}>
          <div className="mt-1.5 text-title leading-none font-medium tabular-nums text-ink">{consultations.length}</div>
          <div className={`mt-1.5 text-caption tabular-nums ${cards.consultations.toRecord ? "text-amber-700" : "text-ink-4"}`}>{consultations.length ? consultSummary : "None scheduled"}</div>
        </SummaryCard>
        <SummaryCard label="Follow-ups" icon={ListChecks} onClick={() => goQueue(cards.followups.overdue && !cards.followups.dueToday ? "overdue" : "today", "followups")} ariaLabel={`Follow-ups: ${cards.followups.dueToday} due today, ${cards.followups.overdue} overdue. Show them in the queue.`}>
          <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
            <span className="text-title leading-none font-medium text-ink">{cards.followups.dueToday}</span>
            <span className="text-small text-ink-4">due today</span>
          </div>
          <div className={`mt-1.5 text-caption tabular-nums ${cards.followups.overdue ? "text-red-700 font-medium" : "text-ink-4"}`}>{cards.followups.overdue ? `${cards.followups.overdue} overdue` : "None overdue"}</div>
        </SummaryCard>
        <SummaryCard label="Outstanding payments" icon={IndianRupee} onClick={() => setPaymentsOpen(true)} ariaLabel={`Outstanding payments: ${cards.payments.customers} customers, ${fmtINR(cards.payments.amount)} outstanding${cards.payments.unknown ? `, ${cards.payments.unknown} without an amount` : ""}. Open the list.`}>
          <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
            <span className="text-title leading-none font-medium text-ink">{cards.payments.customers}</span>
            <span className="text-small text-ink-4">customer{cards.payments.customers === 1 ? "" : "s"}</span>
          </div>
          <div className="mt-1.5 text-caption text-ink-4 tabular-nums truncate">
            {cards.payments.customers ? `${fmtINR(cards.payments.amount)} outstanding${cards.payments.unknown ? ` · ${cards.payments.unknown} amount not set` : ""}` : "Nothing outstanding"}
          </div>
        </SummaryCard>
      </div>

      {/* Action queue */}
      <section ref={queueRef} id="sec-attention" aria-labelledby="h-attention" className="mt-8 sm:mt-10 scroll-mt-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line">
          <div>
            <h2 id="h-attention" className="text-body-lg font-medium text-ink">Needs your attention</h2>
            <div role="tablist" aria-label="Action queue" className="mt-2 flex items-center gap-5">
              {QUEUE_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls="queue-panel"
                  onClick={() => setTab(t.id)}
                  className={`relative h-9 flex items-center gap-1.5 text-body transition-colors duration-150 ${tab === t.id ? "text-ink font-medium" : "text-ink-4 hover:text-ink"}`}
                >
                  {t.label}
                  <span className={`text-caption tabular-nums ${t.id === "overdue" && counts.overdue ? "text-red-700 font-medium" : "text-ink-4 font-normal"}`}>{counts[t.id]}</span>
                  {tab === t.id && <span className="absolute -bottom-px left-0 right-0 h-[1.5px] rounded-full bg-ink" />}
                </button>
              ))}
            </div>
          </div>
          {kindFilter && (
            <span className="mb-2 inline-flex items-center gap-1 h-7 rounded-md border border-brand-line bg-brand-tint pl-2 pr-1 text-small text-brand-strong">
              {KIND_FILTERS[kindFilter].label}
              <button type="button" onClick={() => setKindFilter(null)} aria-label="Show all actions" className="h-5 w-5 flex items-center justify-center rounded hover:bg-brand-line"><X className="h-3 w-3" /></button>
            </span>
          )}
        </div>
        <div id="queue-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "scheduling" && rows.length > 0 && (
            <p className="px-1 pt-3 text-small leading-5 text-ink-4">Open leads with no task, no booked consultation and no waiting date. Give each a next step or a date to wait until.</p>
          )}
          {rows.length === 0 ? (
            <div className="py-12 text-center">
              <Check className="h-5 w-5 mx-auto text-ink-4 mb-2" />
              <div className="text-body text-ink-3">{QUEUE_TABS.find((t) => t.id === tab).empty}</div>
            </div>
          ) : (
            groups.map((g) => {
              const list = shownIn(g);
              return (
                <div key={g.id}>
                  {g.label && (
                    <div className="flex items-center justify-between gap-3 px-1 pt-4 pb-1.5">
                      <h3 className="text-small font-medium text-ink-3">{g.label} <span className="font-normal text-ink-4 tabular-nums">· {g.rows.length}</span></h3>
                      {g.id === "older" && (
                        <button type="button" onClick={() => setOlderOpen((o) => !o)} aria-expanded={!g.folded} className="text-small text-ink-3 hover:text-ink underline-offset-2 hover:underline">
                          {g.folded ? "Show" : "Hide"}
                        </button>
                      )}
                    </div>
                  )}
                  {!g.folded && (
                    <>
                      <ul className="divide-y divide-line-subtle border-y border-line-subtle" aria-label={`${g.label || QUEUE_TABS.find((t) => t.id === tab).label}: ${g.rows.length} action${g.rows.length === 1 ? "" : "s"}`}>
                        {list.map((row) => (
                          <ActionRow
                            key={row.id}
                            row={row}
                            now={now}
                            selected={selectedId === row.id}
                            called={called.has(row.id)}
                            onSelect={setSelectedId}
                            onOpenLead={() => onOpenLead(row.leadId)}
                            onWhatsApp={() => whatsapp(row)}
                            onRecord={() => setDialog({ type: "outcome", row })}
                            onSchedule={() => setDialog({ type: "schedule", row })}
                            onSnooze={() => setDialog({ type: "snooze", row })}
                            onRecordConsult={() => onOpenConsult(row.consultId, "outcome")}
                          />
                        ))}
                      </ul>
                      {g.rows.length > QUEUE_PREVIEW && (
                        <button type="button" onClick={() => setShownBy((m) => ({ ...m, [g.id]: !m[g.id] }))} aria-expanded={!!shownBy[g.id]} className="mt-1 w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-md text-small text-ink-3 hover:bg-surface-hover hover:text-ink transition-colors duration-150">
                          {shownBy[g.id] ? "Show less" : `Show all ${g.rows.length}`}
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-150 ${shownBy[g.id] ? "rotate-180" : ""}`} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Today's consultations */}
      <section id="sec-consults" aria-labelledby="h-consults" className="mt-10 scroll-mt-6">
        <div className="flex items-center justify-between gap-3 pb-2 border-b border-line">
          <h2 id="h-consults" className="text-body-lg font-medium text-ink">Today&apos;s consultations</h2>
          <span className="text-small text-ink-4 tabular-nums">{consultSummary}</span>
        </div>
        {consultations.length === 0 ? (
          <div className="py-8 text-center text-body text-ink-4">No consultations scheduled today</div>
        ) : (
          <ul className="divide-y divide-line-subtle border-b border-line-subtle">
            {consultations.map((c) => {
              // Same status wording as the Consultations page
              const st = consultStatus(c.raw, now);
              const care = leadCareLine(c.lead, now);
              const services = (c.lead.services || []).join(", ");
              return (
                <li key={c.id} className="grid grid-cols-1 sm:grid-cols-[72px_minmax(0,1fr)_auto] gap-x-4 gap-y-2 px-3 sm:px-4 py-3">
                  <div className="text-body font-medium text-ink tabular-nums">{fmtIstTime(c.start)}</div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-1.5">
                      <button type="button" onClick={() => onOpenLead(c.leadId)} className="font-medium text-ink hover:underline underline-offset-2 decoration-line-heavy">{c.name}</button>
                      {c.care && <span className="text-small text-ink-4">· {c.care}</span>}
                    </div>
                    <div className="mt-0.5 text-small text-ink-4 truncate">{[services, care, c.mode && `${c.mode[0].toUpperCase()}${c.mode.slice(1)} consultation`].filter(Boolean).join(" · ") || "Care requirement not recorded"}</div>
                    <div className={`mt-1 inline-flex items-center gap-1.5 h-[22px] rounded-md px-2 text-small ${st.cls}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                      {st.label}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:justify-end sm:self-center">
                    {(c.status === "upcoming" || c.status === "live") && c.phone && c.mode === "video" && (
                      <button type="button" onClick={() => openWhatsApp(c.phone)} className={mdBtn()} aria-label={`Join meeting with ${c.name} on WhatsApp`}><Video className="h-3.5 w-3.5" /> Join meeting</button>
                    )}
                    <button type="button" onClick={() => onOpenLead(c.leadId)} className={mdBtn()}>Open lead</button>
                    {(c.status === "upcoming" || c.status === "live" || c.status === "needsOutcome") && (
                      <button type="button" onClick={() => onOpenConsult(c.id, "notes")} className={mdBtn("ghost")}>Reschedule</button>
                    )}
                    {c.status === "needsOutcome" && (
                      <button type="button" onClick={() => onOpenConsult(c.id, "outcome")} className={mdBtn("primary")}>Record outcome</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Customer opportunities: only evidence-based ones (care plan ending), hidden when there are none */}
      {opportunities.length > 0 && (
        <section aria-labelledby="h-opps" className="mt-10">
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-line">
            <h2 id="h-opps" className="text-body-lg font-medium text-ink">Customer opportunities</h2>
            <span className="text-small text-ink-4">Care plans ending soon</span>
          </div>
          <ul className="divide-y divide-line-subtle border-b border-line-subtle">
            {opportunities.map(({ lead, plan }) => (
              <li key={lead.id} className="flex flex-wrap items-center gap-3 px-3 sm:px-4 py-3">
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => onOpenLead(lead.id)} className="font-medium text-ink hover:underline underline-offset-2 decoration-line-heavy">{lead.name}</button>
                  <div className="text-small text-ink-4">Care ends in {plan.left} day{plan.left === 1 ? "" : "s"}{lead.careEnd ? ` · ${fmtIstDay(lead.careEnd, now)}` : ""} · ask about extending</div>
                </div>
                <button type="button" onClick={() => onOpenLead(lead.id)} className={mdBtn()}>Open</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {dialog && dialogLead && (dialog.type === "snooze" ? (
        <SnoozeDialog row={dialog.row} now={now} onCancel={() => setDialog(null)} onSubmit={(at, ids) => submitSnooze(dialog.row, at, ids)} />
      ) : (
        <ActionDialog
          key={dialog.row.id}
          mode={dialog.type}
          row={dialog.row}
          lead={dialogLead}
          now={now}
          onCancel={() => setDialog(null)}
          onSubmit={(p) => submitAction(dialog.row, p)}
          onHandoff={(stage) => { setDialog(null); onRequestStage(dialogLead.id, stage); }}
        />
      ))}
      {paymentsOpen && <PaymentsDialog payments={cards.payments} now={now} onClose={() => setPaymentsOpen(false)} onOpenLead={(id) => { setPaymentsOpen(false); onOpenLead(id); }} />}
    </div>
  );
}

/* ==========================================================================
   LEADS PAGE — mock data
   ========================================================================== */

// Single-user CRM: every action is done by "you"
const ME = "You";
const HOSPITALS = ["Cloudnine", "Motherhood", "Rainbow", "Manipal", "Apollo Cradle", "Other"];
const ZONES = ["Whitefield", "Marathahalli", "HSR Layout", "Bellandur", "Sarjapur Road", "Koramangala", "Indiranagar", "Jayanagar", "JP Nagar", "Hebbal", "Yelahanka", "Electronic City"];
const SOURCES = ["WhatsApp", "Website", "Aria Chat", "Walk-in", "Meta ad", "Instagram", "Hospital referral", "Referral"];
// Postnatal program a "Baby born" family is interested in (Leads → Baby born, lead record → Care requirements)
const POSTNATAL_PROGRAMS = ["Nursing care", "Lactation", "Yoga", "Nutrition", "Mental therapy"];
// Prenatal program a pregnancy lead is interested in (Leads → Pregnancy, lead record → Care requirements)
const PRENATAL_PROGRAMS = ["Yoga", "Nutrition", "Garbha Samskara", "Labour preparation", "Childbirth education", "Mental therapy"];
const SERVICES = ["Nurse care", "Moba / Japa care", "Newborn care", "Mother care", "Night care", "Lactation support", "Massage"];
const SHIFT_TYPES = ["Day", "Night", "24 hrs"];
const PAYMENT_STATUSES = ["Not sent", "Link sent", "Partial", "Paid", "Refunded"];
const BOOKING_STATUSES = ["Not booked", "Tentative", "Confirmed", "Cancelled"];
const PAYMENT_DOT = { "Not sent": "bg-stone-300", "Link sent": "bg-amber-500", Partial: "bg-blue-500", Paid: "bg-emerald-500", Refunded: "bg-red-400" };
const BOOKING_DOT = { "Not booked": "bg-stone-300", Tentative: "bg-amber-500", Confirmed: "bg-emerald-500", Cancelled: "bg-red-400" };

const PACKAGE_OPTIONS = REAL_PACKAGES;
const LOST_REASONS = ["Price", "Not responding", "Chose competitor", "Family will manage", "Not needed", "Invalid lead", "Other"];
const OUTCOME_TAGS = ["Interested", "Price concern", "Not responding", "Deferred", "Converted", "Lost"];
const WA_TEMPLATES = ["Welcome & brochure", "Consult reminder", "Payment link reminder", "Gentle check-in"];

// Mock per-day rates used to make amounts realistic (not final package pricing)
const DAY_RATE = { "Day-8": 3000, "Day-10": 3500, "Day-12": 4000, "Night-10": 4000, "Night-12": 4500, "24 hrs-24": 7000 };

const STAGES = [
  { id: "New", dot: "bg-stone-400" },
  { id: "Qualified", dot: "bg-teal-500" },
  { id: "Consult booked", dot: "bg-blue-500" },
  { id: "Consult done", dot: "bg-amber-500" },
  { id: "Payment pending", dot: "bg-emerald-500" },
  { id: "Won", dot: "bg-emerald-800" },
  { id: "Deferred", dot: "bg-line-heavy" },
  { id: "Lost", dot: "bg-red-500" },
];
const STAGE_DOT = Object.fromEntries(STAGES.map((s) => [s.id, s.dot]));

// [name, number, stage, [P = due in N days | B = born N days ago], hospital, zone, source, package,
//  (unused), score, outcome tag, [last interaction type, minutes ago], next follow-up in hours ("now" = unread WhatsApp, null = none), extra]

// Full detail for the 12 "Baby born" leads. Dates are offsets in days from today.
// w = [birth weight kg per baby], cw = [current weight kg per baby]

// Days each lead has been in its current stage (drives the Pipeline "Stuck" rule)

// Earlier history shown in the lead panel, by stage (newest first, after the last activity)

/* ==========================================================================
   Leads helpers
   ========================================================================== */

const DAY = 86400000;
const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const dayDiff = (a, b) => Math.round((startOfDay(a) - startOfDay(b)) / DAY);
const atTen = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(10, 0, 0, 0);
  return d;
};
const roundQuarter = (d) => {
  const x = new Date(d);
  x.setMinutes(Math.round(x.getMinutes() / 15) * 15, 0, 0);
  return x;
};
// Push mock follow-ups that land after 8 pm to 10 am the next day
const workHours = (d) => {
  if (d.getHours() >= 20 || d.getHours() < 9) {
    const x = new Date(d);
    if (x.getHours() >= 20) x.setDate(x.getDate() + 1);
    x.setHours(10, 0, 0, 0);
    return x;
  }
  return d;
};
const fmtShortDate = (d) => (d && !isNaN(d) ? `${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}` : "—");
const fmtDate = (d) => (d ? `${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })} ${d.getFullYear()}` : "—");
const digits = (s) => (s || "").replace(/\D/g, "").slice(-10);
// Raw mobile digits for validation: drops a leading 91 or 0, keeps typos visible (no truncation)
const mobileDigits = (s) => (s || "").replace(/\D/g, "").replace(/^(91(?=\d{10}$)|0(?=\d{10}$))/, "");
const fmtINR = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
// One short money format across the app: lakh with one decimal, crore with two (₹4.8L, ₹68.0L, ₹1.67Cr)
const fmtShortINR = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : fmtINR(n));
const fmtKg = (arr) => (arr && arr.length ? arr.map((w) => (w == null ? "—" : Number(w).toFixed(1))).join(" / ") : "—");
// One permanent ID per customer, CW-C-0001: it doesn't change when a pregnancy lead's baby is born
const customerId = (n) => `CW-C-${String(n).padStart(4, "0")}`;

// Auto-calculated fields
const serviceDays = (l) => (l.careStart && l.careEnd ? dayDiff(l.careEnd, l.careStart) + 1 : null);
const packageValue = (l) => {
  // Real money only: the closed deal amount or budget (dealValue), else what was quoted.
  // (The prototype estimated from placeholder day rates; those numbers weren't Cradlewell prices.)
  if (l.dealValue > 0) return l.dealValue;
  if (l.quoted > 0) return l.quoted;
  return 0;
};
const babyAge = (l, now) => {
  if (!l.babyDob) return null;
  const d = Math.max(0, Math.floor((now - l.babyDob) / DAY));
  if (d === 0) return "Today";
  if (d < 14) return `${d} day${d > 1 ? "s" : ""}`;
  if (d < 84) return `${Math.floor(d / 7)} wks`;
  return `${Math.floor(d / 30)} mo`;
};

// Current pregnancy week from the expected delivery date (40 weeks at the EDD); null without an EDD
const pregnancyWeek = (l, now) => (l.careKind === "P" && l.dueDate ? Math.min(42, Math.max(4, 40 - Math.ceil((l.dueDate - now) / (7 * DAY)))) : null);
// Trimesters: weeks 1–13, 14–27, 28 onwards
const trimesterOf = (l, now) => {
  const w = pregnancyWeek(l, now);
  return w == null ? null : w <= 13 ? "1st" : w <= 27 ? "2nd" : "3rd";
};
const careStage = (l, now) => {
  // Many real leads have no due date / birth date yet: show the plain care stage then
  if (l.careKind === "P") {
    const w = pregnancyWeek(l, now);
    return w == null ? "Pregnancy" : `Pregnancy · ${w}w`;
  }
  const age = babyAge(l, now);
  return age ? `Born · ${age}` : "Born";
};

// "Born · 3 weeks" / "Expecting · 32w", or just "Born" / "Expecting" when the date isn't known (never "· —")
// Short chat sounds made with Web Audio (no sound files). Browsers stay silent until the page has been clicked once.
let chatAudio = null;
const playChatSound = (kind) => {
  try {
    chatAudio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (chatAudio.state === "suspended") chatAudio.resume();
    // sent: one quick rising blip; received: two soft notes
    const notes = kind === "sent" ? [[880, 0, 0.08]] : [[660, 0, 0.12], [880, 0.14, 0.16]];
    for (const [freq, start, len] of notes) {
      const t = chatAudio.currentTime + start;
      const osc = chatAudio.createOscillator();
      const gain = chatAudio.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      if (kind === "sent") osc.frequency.exponentialRampToValueAtTime(1320, t + len);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(gain).connect(chatAudio.destination);
      osc.start(t);
      osc.stop(t + len + 0.02);
    }
  } catch {
    /* no audio available: stay silent */
  }
};

const careLabel = (l, now, expecting = "Expecting") => {
  if (l.careUnknown) return "Not known yet";
  if (l.careKind === "B") {
    const age = babyAge(l, now);
    return age ? `Born · ${age}` : "Born";
  }
  const w = careStage(l, now).split(" · ")[1];
  return w ? `${expecting} · ${w}` : expecting;
};

const fmtRel = (ms) => {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 14) return `${d}d ago`;
  return `${Math.floor(d / 7)}w ago`;
};

const fmtFollowUp = (l, now) => {
  if (l.needsReply) return { text: "Now", late: true };
  if (!l.nextFollowUp) return { text: "—", late: false, empty: true };
  const d = l.nextFollowUp;
  const diff = dayDiff(d, now);
  if (diff < 0) return { text: `${-diff} day${diff < -1 ? "s" : ""} late`, late: true };
  if (diff === 0) return { text: `Today, ${fmtTime(d)}`, late: d < now };
  if (diff === 1) return { text: `Tomorrow, ${fmtTime(d)}`, late: false };
  return { text: `${fmtDay(d)}, ${fmtTime(d)}`, late: false };
};

// get() may return an array (e.g. services); a filter matches if any value is selected
const FILTER_FIELDS = [
  { id: "stage", label: "Sales stage", values: STAGES.map((s) => s.id), get: (l) => l.stage },
  { id: "care", label: "Care stage", values: ["Pregnancy", "Born"], get: (l) => (l.careKind === "P" ? "Pregnancy" : "Born") },
  { id: "services", label: "Required service", values: SERVICES, get: (l) => l.services },
  { id: "programs", label: "Postnatal program", values: POSTNATAL_PROGRAMS, get: (l) => l.programs || [] },
  { id: "prenatal", label: "Prenatal program", values: PRENATAL_PROGRAMS, get: (l) => l.prenatalPrograms || [] },
  { id: "trimester", label: "Trimester", values: ["1st", "2nd", "3rd"], get: (l) => trimesterOf(l, new Date()) },
  { id: "shiftType", label: "Shift type", values: SHIFT_TYPES, get: (l) => l.shiftType },
  { id: "babies", label: "No. of babies", values: ["1", "2", "3"], get: (l) => String(l.babies) },
  { id: "package", label: "Package", values: [...PACKAGE_OPTIONS, "None"], get: (l) => l.package || "None" },
  { id: "payment", label: "Payment status", values: PAYMENT_STATUSES, get: (l) => l.paymentStatus },
  { id: "booking", label: "Booking status", values: BOOKING_STATUSES, get: (l) => l.bookingStatus },
  { id: "hospital", label: "Hospital", values: HOSPITALS, get: (l) => l.hospital },
  { id: "zone", label: "Area / zone", values: ZONES, get: (l) => l.zone },
  { id: "source", label: "Lead source", values: SOURCES, get: (l) => l.source },
  { id: "tag", label: "Outcome tag", values: OUTCOME_TAGS, get: (l) => l.tag || "" },
  { id: "priority", label: "Priority", values: ["High", "Medium", "Low"], get: (l) => leadPriority(l) },
  // Leads that arrived (or enquired again) today, by the IST calendar day
  { id: "received", label: "Received", values: ["Today"], get: (l) => (istDayDiff(l.enquiredAt || l.createdAt, new Date()) === 0 ? "Today" : "") },
];
const FIELD = Object.fromEntries(FILTER_FIELDS.map((f) => [f.id, f]));
const fieldMatches = (l, f, value) => [].concat(FIELD[f].get(l)).includes(value);

// Won leads are customers: they leave the Leads tabs and live in Paid customers
const LEAD_TABS = [
  { id: "pregnancy", label: "Pregnancy", fn: (l) => l.stage !== "Won" && l.careKind === "P" && !l.careUnknown },
  { id: "born", label: "Baby born", fn: (l) => l.stage !== "Won" && l.careKind === "B" && !l.careUnknown },
  { id: "unknown", label: "Not known yet", fn: (l) => l.stage !== "Won" && !!l.careUnknown },
  // No tab button: only saved views and My day's "new leads" link use it
  { id: "all", label: "All", hidden: true, fn: (l) => l.stage !== "Won" },
];
const DRAG_LEAD = "text/x-cw-lead";
const CARE_DROP = { pregnancy: "P", born: "B", unknown: "?" }; // tabs a lead can be dropped on, and the care stage they set
// While dragging, the pointer carries a small chip with the lead's ID and name, not the whole row
function leadDragImage(e, l) {
  const chip = document.createElement("div");
  chip.textContent = `${l.customerId} · ${l.name}`;
  Object.assign(chip.style, { position: "fixed", top: "-100px", left: "0", padding: "6px 10px", borderRadius: "8px", background: "#1c1917", color: "#fff", font: "500 13px system-ui, sans-serif", whiteSpace: "nowrap" });
  document.body.appendChild(chip);
  e.dataTransfer.setDragImage(chip, 12, 16);
  setTimeout(() => chip.remove(), 0);
}
const leadTab = (l) => (l.careUnknown ? "unknown" : l.careKind === "B" ? "born" : "pregnancy");
// Leads and Pipeline search: name, phone number (spaces, dashes and a +91 / 0
// prefix are ignored, 3+ digits) or customer ID (CW-C-0575, or just 575)
const leadMatchesSearch = (l, query) => {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  if ((l.name || "").toLowerCase().includes(q)) return true;
  if ((l.customerId || "").toLowerCase().includes(q)) return true;
  let digits = q.replace(/\D/g, "");
  if (/[a-z]/.test(q.replace(/^cw-?c?-?/, ""))) return false; // words only match names
  if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length < 3) return false;
  const phone = (l.phone || "").replace(/\D/g, "").slice(-10);
  return phone.includes(digits) || (l.customerNo != null && String(l.customerNo) === String(Number(digits)));
};
const openLeadsTotal = (leads) => leads.filter((l) => l.stage !== "Won").length;

const SORT_FIELDS = [
  { id: "next", label: "Next follow-up", dir: "asc", val: (l) => (l.needsReply ? 0 : l.nextFollowUp ? l.nextFollowUp.getTime() : Infinity) },
  { id: "last", label: "Last interaction", dir: "desc", val: (l) => (l.lastActivity.none ? Infinity : l.lastActivity.at.getTime()) },
  { id: "careStart", label: "Care start date", dir: "asc", val: (l) => (l.careStart ? l.careStart.getTime() : Infinity) },
  { id: "created", label: "Created date", dir: "desc", val: (l) => l.createdAt.getTime() },
  { id: "amount", label: "Amount paid", dir: "desc", val: (l) => l.amountPaid || 0 },
  { id: "name", label: "Name", dir: "asc", val: (l) => l.name.toLowerCase() },
  { id: "priority", label: "Priority", dir: "asc", val: (l) => ["High", "Medium", "Low"].indexOf(leadPriority(l)) },
  { id: "deferred", label: "Deferred until", dir: "asc", val: (l) => (l.deferredUntil ? l.deferredUntil.getTime() : Infinity) },
];
// Newest leads first, so a customer messaging on WhatsApp doesn't move a lead up the list
const DEFAULT_SORT = { field: "created", dir: "desc" };
// Undo toast shows for 5 s; the delete reaches the server just after it closes
const LEAD_DELETE_DELAY = 6000;

const GROUP_OPTIONS = [
  { id: "none", label: "None" },
  { id: "stage", label: "Sales stage" },
  { id: "paymentStatus", label: "Payment status" },
  { id: "shiftType", label: "Shift type" },
  { id: "hospital", label: "Hospital" },
  { id: "source", label: "Lead source" },
  { id: "priority", label: "Priority" },
];

// icon = header type icon · ai: "auto" = calculated from dates · align = number alignment
// Customer ID and Name are frozen columns rendered separately, before these.
const LEAD_COLUMNS = [
  // Sales: what you sort and act on
  { id: "stage", label: "Sales stage", width: 165, icon: CircleDot },
  { id: "priority", label: "Priority", width: 110, icon: Flag },
  { id: "next", label: "Next follow-up", width: 170, icon: CalendarClock },
  { id: "interaction", label: "Last interaction", width: 170, icon: MessageCircle },
  { id: "care", label: "Care stage", width: 130, icon: Baby },
  { id: "package", label: "Package", width: 120, icon: Package },
  { id: "value", label: "Value", width: 120, icon: IndianRupee, align: "right" },
  { id: "phone", label: "Number", width: 150, icon: Phone },
  { id: "source", label: "Lead source", width: 165, icon: Megaphone },
  // Optional, hidden by default (turn on from the Hide columns menu)
  { id: "payment", label: "Payment status", width: 150, icon: Wallet },
  { id: "amount", label: "Amount paid (INR)", width: 160, icon: IndianRupee, align: "right" },
  { id: "booking", label: "Booking status", width: 145, icon: CalendarCheck },
  { id: "reason", label: "Lost / deferred reason", width: 260, icon: CircleX },
  { id: "services", label: "Required service", width: 250, icon: HandHeart },
  { id: "programs", label: "Postnatal program", width: 280, icon: HandHeart },
  { id: "shiftType", label: "Shift type", width: 110, icon: SunMoon },
  { id: "shiftHours", label: "Shift hours", width: 120, icon: Timer, align: "right" },
  { id: "careStart", label: "Care start date", width: 140, icon: CalendarRange },
  { id: "careEnd", label: "Care end date", width: 135, icon: CalendarRange },
  { id: "serviceDays", label: "Service days", width: 165, icon: Hash, ai: "auto", align: "right" },
  { id: "due", label: "Expected delivery date (EDD)", width: 235, icon: Calendar },
  { id: "pregWeek", label: "Pregnancy week", width: 165, icon: Baby, ai: "auto", align: "right" },
  { id: "trimester", label: "Trimester", width: 140, icon: Baby, ai: "auto" },
  { id: "prenatal", label: "Prenatal program", width: 280, icon: HandHeart },
  { id: "dob", label: "Baby date of birth", width: 165, icon: Calendar },
  { id: "babyAge", label: "Baby age", width: 150, icon: Baby, ai: "auto", align: "right" },
  { id: "babies", label: "Number of babies", width: 160, icon: Users, align: "right" },
  { id: "birthWeight", label: "Birth weight (kg)", width: 150, icon: Weight, align: "right" },
  { id: "currentWeight", label: "Current weight (kg)", width: 165, icon: Weight, align: "right" },
  { id: "hospital", label: "Hospital", width: 140, icon: Building2 },
  { id: "zone", label: "Area / zone", width: 140, icon: MapPin },
  { id: "address", label: "Full address", width: 300, icon: MapPin },
  { id: "interactionAt", label: "Last interaction at", width: 200, icon: Clock },
  { id: "interactionType", label: "Last interaction type", width: 185, icon: MessageCircle },
  { id: "created", label: "Lead created", width: 175, icon: CalendarPlus },
];
const COLUMN = Object.fromEntries(LEAD_COLUMNS.map((c) => [c.id, c]));
const LEAD_COLS_KEY = "cw-crm-lead-columns-2"; // -2: adds "Lead created" to choices saved before it

// Default visible columns. Order here = order in the table (after the frozen Customer ID and Name).
// Each tab has its own set; the Columns menu changes them and the choice is remembered per tab.
const DEFAULT_COLS = {
  // All uses the Baby born order
  default: ["phone", "created", "stage", "interactionAt", "source", "address", "zone", "care", "hospital", "babies", "dob", "babyAge", "birthWeight", "currentWeight", "programs", "next", "amount", "booking", "reason"],
  born:["phone", "created", "stage", "interactionAt", "source", "address", "zone", "care", "hospital", "babies", "dob", "babyAge", "birthWeight", "currentWeight", "programs", "next", "amount", "booking", "reason"],
  pregnancy: ["phone", "created", "stage", "interactionAt", "source", "address", "zone", "care", "due", "hospital", "pregWeek", "trimester", "prenatal", "next", "amount", "booking", "reason"],
};
// Columns that only apply to the other kind of lead aren't offered on a tab
const TAB_EXCLUDED_COLS = {
  born: ["due", "pregWeek", "trimester", "prenatal"],
  pregnancy: ["dob", "babyAge", "birthWeight", "currentWeight", "programs"],
};
const colKeyFor = (tab) => (tab === "born" || tab === "pregnancy" ? tab : "default");

/* ==========================================================================
   Leads building blocks
   ========================================================================== */

// Menu anchored to an element with fixed positioning, so it is never clipped by scrolling containers.
function FixedMenu({ anchor, onClose, width = 220, align = "left", children }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!ref.current || !anchor) return;
    const r = anchor.getBoundingClientRect();
    const h = ref.current.offsetHeight;
    let top = r.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    let left = align === "right" ? r.right - width : r.left;
    left = Math.min(Math.max(8, left), window.innerWidth - width - 8);
    if (!pos || pos.top !== top || pos.left !== left) setPos({ top, left });
  });

  useEffect(() => {
    const down = (e) => {
      if (ref.current?.contains(e.target) || anchor?.contains(e.target)) return;
      onClose();
    };
    const key = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    const scroll = (e) => {
      if (ref.current?.contains(e.target)) return;
      onClose();
    };
    document.addEventListener("mousedown", down);
    window.addEventListener("keydown", key, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", onClose);
    };
  }, [anchor, onClose]);

  return (
    <div
      ref={ref}
      style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? -9999, width }}
      className="z-[70] max-h-[min(420px,70vh)] overflow-y-auto rounded-lg border border-line-control bg-white p-1 text-ink shadow-pop"
    >
      {children}
    </div>
  );
}

const MenuHeading = ({ children }) => <div className="px-2 pt-1 pb-1.5 text-caption text-ink-4">{children}</div>;
const MenuSep = () => <div className="my-1 h-px bg-surface-active" />;

function StageLabel({ lead }) {
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STAGE_DOT[lead.stage]}`} />
      <span className="text-ink whitespace-nowrap">{lead.stage}</span>
      {lead.stage === "Lost" && lead.lostReason && <span className="text-ink-4 truncate">· {lead.lostReason}</span>}
      {lead.stage === "Deferred" && lead.deferredUntil && (
        <span className="text-ink-4 whitespace-nowrap tabular-nums">· till {fmtShortDate(lead.deferredUntil)}</span>
      )}
    </span>
  );
}

function FollowUp({ lead, now }) {
  const f = fmtFollowUp(lead, now);
  return (
    <span className={`tabular-nums whitespace-nowrap ${f.late ? "text-red-700" : f.empty ? "text-ink-4" : "text-ink-3"}`}>
      {f.text}
    </span>
  );
}

function Chip({ onClick, active, children, className = "" }) {
  return (
    <button
      onClick={onClick}
      className={`h-7 inline-flex items-center gap-1.5 rounded-md border px-2 text-small whitespace-nowrap transition-colors duration-150 ${
        active ? "border-line-strong bg-surface-hover text-ink" : "border-line-control bg-white text-ink-3 hover:text-ink hover:border-line-strong"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function Checkbox({ checked, indeterminate, onChange, label }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      className="h-3.5 w-3.5 rounded accent-ink cursor-pointer"
    />
  );
}

function FollowUpPicker({ onPick }) {
  const [date, setDate] = useState("");
  return (
    <>
      <MenuHeading>Next follow-up</MenuHeading>
      {[
        ["Later today", () => roundQuarter(new Date(Date.now() + 3 * 3600000))],
        ["Tomorrow", () => atTen(1)],
        ["In 3 days", () => atTen(3)],
        ["Next week", () => atTen(7)],
      ].map(([label, fn]) => (
        <MenuItem key={label} onClick={() => onPick(fn())}>
          {label}
        </MenuItem>
      ))}
      <div className="px-2 py-1.5">
        <input
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            if (e.target.value) onPick(new Date(`${e.target.value}T10:00:00`));
          }}
          className="w-full h-8 rounded-md border border-line-control px-2 text-body outline-none focus:border-line-heavy"
        />
      </div>
      <MenuSep />
      <MenuItem onClick={() => onPick(null)}>
        <span className="text-ink-4">Clear follow-up</span>
      </MenuItem>
    </>
  );
}

/* ---------- Modals ---------- */

function Modal({ title, onClose, children, width = 440 }) {
  const boxRef = useRef(null);
  const [opener] = useState(() => document.activeElement);
  useEffect(() => () => { if (opener && opener.isConnected) setTimeout(() => opener.focus?.(), 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose?.();
        return;
      }
      if (e.key === "Tab" && boxRef.current) {
        const f = [...boxRef.current.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (!boxRef.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[65] flex items-start justify-center px-4 pt-[12vh]">
      <div className="absolute inset-0 bg-black/20" onClick={() => onClose?.()} />
      <div ref={boxRef} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} className="cw-modal relative w-full rounded-xl border border-line-control bg-white shadow-modal" style={{ maxWidth: width }}>
        <div className="flex items-center justify-between px-5 h-12 border-b border-line">
          <div className="text-body-lg font-semibold">{title}</div>
          {onClose && (
            <button onClick={onClose} className="h-7 w-7 rounded-md flex items-center justify-center text-ink-4 hover:bg-surface-hover hover:text-ink" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

const PrimaryButton = ({ children, className = "", ...props }) => (
  <button
    {...props}
    className={`${btn("primary", "md")} ${className}`}
  >
    {children}
  </button>
);

const SecondaryButton = ({ children, className = "", ...props }) => (
  <button
    {...props}
    className={`${btn("secondary", "md")} ${className}`}
  >
    {children}
  </button>
);

// Package names the team has used on real closures (free text; these are only suggestions)
const PACKAGE_SUGGESTIONS = REAL_PACKAGES;
const PAYMENT_METHODS = ["UPI", "Bank transfer", "Cash", "Card", "Razorpay link"];
const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

// Everything a Won lead needs so revenue reports get real numbers
function wonFields(extra) {
  return { package: extra.package, dealValue: extra.dealValue, amountPaid: extra.amountPaid, paymentMethod: extra.paymentMethod || null, customerSince: null, lastWin: { at: new Date(), paid: extra.amountPaid || 0 } };
}

// What a stage change does to a lead, wherever it's made from
const stagePatch = (l, stage, extra = {}) => ({
  prevStage: stage === "Lost" || stage === "Deferred" ? (PIPELINE.includes(l.stage) ? l.stage : l.prevStage) : null,
  nextAction: NEXT_ACTION_BY_STAGE[stage] || null,
  stage,
  lostReason: stage === "Lost" ? extra.lostReason : null,
  deferredUntil: stage === "Deferred" ? extra.deferredUntil : null,
  deferNote: stage === "Deferred" ? extra.deferNote || "" : "",
  ...(stage === "Deferred" ? { nextFollowUp: extra.deferredUntil, needsReply: false } : {}),
  ...(stage === "Lost" || stage === "Won" ? { nextFollowUp: null, needsReply: false } : {}),
  ...(stage === "Lost" || stage === "Won" || stage === "Deferred" ? { waiting: null } : {}),
  ...(stage === "Won" && extra.dealValue ? wonFields(extra) : {}),
  ...(extra.consult ? { nextFollowUp: extra.consult.start, needsReply: false, waiting: null } : {}),
});
const stageEventExtra = (stage, extra = {}) =>
  stage === "Lost" ? extra.lostReason : stage === "Deferred" ? [extra.deferredUntil && `Until ${fmtShortDate(extra.deferredUntil)}`, extra.deferNote].filter(Boolean).join(" · ") : extra.consult ? `${extra.consult.mode} consult · ${fmtDay(extra.consult.start)}, ${fmtTime(extra.consult.start)}` : null;

function WonForm({ lead, count, onCancel, onConfirm, newDeal = false }) {
  const [pkg, setPkg] = useState(newDeal ? "" : lead?.package || "");
  const [total, setTotal] = useState(!newDeal && lead?.dealValue ? String(lead.dealValue) : "");
  const [paid, setPaid] = useState("");
  const [method, setMethod] = useState("UPI");
  const t = Number(total) || 0;
  const p = Number(paid) || 0;
  const tooMuch = p > t && t > 0;
  const ok = pkg.trim() && t > 0 && p >= 0 && !tooMuch;
  if (count > 1)
    return (
      <Modal title="Mark as won" onClose={onCancel} width={400}>
        <div className="p-5 text-body text-ink-2">Mark leads as won one at a time, so each customer&apos;s package and payment are recorded.</div>
        <div className="flex justify-end px-5 pb-5"><SecondaryButton onClick={onCancel}>OK</SecondaryButton></div>
      </Modal>
    );
  const status = !t ? "" : p >= t ? "Fully paid" : p > 0 ? `Part paid · ${inr(t - p)} due` : `Nothing received yet · ${inr(t)} due`;
  return (
    <Modal title={newDeal ? `Record a deal for ${lead?.name || "this customer"}` : `Mark ${lead?.name || "this lead"} as won`} onClose={onCancel} width={420}>
      <form
        className="p-5 space-y-4"
        onSubmit={(e) => { e.preventDefault(); if (ok) onConfirm({ package: pkg.trim(), dealValue: t, amountPaid: p, paymentMethod: p > 0 ? method : null }); }}
      >
        <Field label="Package" required>
          <input autoFocus list="cw-package-suggestions" value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder="e.g. 1 Month" className={inputCls} />
          <datalist id="cw-package-suggestions">{PACKAGE_SUGGESTIONS.map((x) => <option key={x} value={x} />)}</datalist>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Total amount (₹)" required>
            <input type="number" inputMode="numeric" min="1" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="55000" className={inputCls} />
          </Field>
          <Field label="Received so far (₹)">
            <input type="number" inputMode="numeric" min="0" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" className={inputCls} />
          </Field>
        </div>
        {p > 0 && (
          <Field label="Paid by">
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
              {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </Field>
        )}
        <div className={`text-small leading-4 ${tooMuch ? "text-red-700" : "text-ink-4"}`}>{tooMuch ? "Received can't be more than the total." : status}</div>
        <div className="flex justify-end gap-2 pt-1">
          <SecondaryButton type="button" onClick={onCancel}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={!ok}>{newDeal ? "Record deal" : "Mark as won"}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function StageExtraModal({ pending, count, lead, consults = [], onCancel, onConfirm }) {
  if (pending.stage === "Won") return <WonForm lead={lead} count={count} onCancel={onCancel} onConfirm={onConfirm} />;
  if (pending.stage === "Consult booked") {
    if (count > 1 || !lead)
      return (
        <Modal title="Book consultations" onClose={onCancel} width={400}>
          <div className="p-5 text-body text-ink-2">Book consultations one lead at a time, so each one gets its own slot.</div>
          <div className="flex justify-end px-5 pb-5"><SecondaryButton onClick={onCancel}>OK</SecondaryButton></div>
        </Modal>
      );
    return <BookConsultModal leads={[lead]} consults={consults} now={new Date()} initial={{ leadName: lead.name }} onClose={onCancel} onBook={(b) => onConfirm({ consult: b })} />;
  }
  return <LostOrDeferModal pending={pending} count={count} onCancel={onCancel} onConfirm={onConfirm} />;
}

// Undo puts back just the deleted lead, in its old place, so edits made to
// other leads during the Undo window are kept.
const restoreLead = (list, lead, at) => (!lead || list.some((x) => x.id === lead.id) ? list : [...list.slice(0, at), lead, ...list.slice(at)]);

function DeleteLeadModal({ lead, followups = [], consults = [], onCancel, onConfirm }) {
  const tasks = followups.filter((f) => f.leadId === lead.id && f.status === "open").length;
  const booked = consults.filter((c) => c.leadId === lead.id).length;
  const paid = lead.amountPaid || 0;
  const goes = [
    tasks && `${tasks} open follow-up${tasks === 1 ? "" : "s"}`,
    booked && `${booked} consultation${booked === 1 ? "" : "s"}`,
    paid && `payment records (${fmtINR(paid)} received)`,
    "notes and activity history",
  ].filter(Boolean);
  return (
    <Modal title={`Delete ${lead.name}?`} onClose={onCancel} width={400}>
      <div className="p-5 text-body text-ink-2">
        <p>This also deletes their {goes.length > 1 ? `${goes.slice(0, -1).join(", ")} and ${goes[goes.length - 1]}` : goes[0]}.</p>
        <p className="mt-2 text-small leading-4 text-ink-4">You can undo for a few seconds after deleting. After that it can&apos;t be recovered.</p>
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
        <button
          onClick={onConfirm}
          className="h-8 px-3 rounded-md text-body font-medium text-white bg-red-600 hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          Delete lead
        </button>
      </div>
    </Modal>
  );
}

function LostOrDeferModal({ pending, count, onCancel, onConfirm }) {
  const [reason, setReason] = useState("Price");
  const [date, setDate] = useState(() => atTen(14).toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const isLost = pending.stage === "Lost";
  const who = count === 1 ? "this lead" : `${count} leads`;
  return (
    <Modal title={isLost ? `Mark ${who} as lost` : `Defer ${who}`} onClose={onCancel} width={400}>
      <div className="p-5">
        {isLost ? (
          <>
            <div className="text-small leading-4 text-ink-4 mb-2">Reason</div>
            <div className="space-y-0.5">
              {LOST_REASONS.map((r) => (
                <label key={r} className="flex items-center gap-2.5 h-8 px-2 -mx-2 rounded-md text-body cursor-pointer hover:bg-surface-sidebar">
                  <input type="radio" name="lost-reason" checked={reason === r} onChange={() => setReason(r)} className="accent-ink" />
                  {r}
                </label>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="text-small leading-4 text-ink-4 mb-2">Reconnect on</div>
            <input
              type="date"
              autoFocus
              value={date}
              min={new Date(Date.now() + DAY).toISOString().slice(0, 10)}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-9 rounded-md border border-line-control px-3 text-body outline-none focus:border-line-heavy"
            />
            <div className="mt-2 text-small leading-4 text-ink-4">A reconnect call is added for this date, and the lead&apos;s other open tasks are cleared.</div>
            <div className="text-small leading-4 text-ink-4 mt-4 mb-2">Note</div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="e.g. In-laws visiting till 22 Nov"
              className="w-full rounded-md border border-line-control px-3 py-2 text-body outline-none resize-none placeholder:text-ink-placeholder focus:border-line-heavy"
            />
          </>
        )}
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
        <PrimaryButton
          disabled={!isLost && !date}
          onClick={() => onConfirm(isLost ? { lostReason: reason } : { deferredUntil: new Date(`${date}T10:00:00`), deferNote: note.trim() })}
        >
          {isLost ? "Mark as lost" : "Defer"}
        </PrimaryButton>
      </div>
    </Modal>
  );
}

function Field({ label, required, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-small leading-4 text-ink-3 mb-1.5">
        {label}
        {required && <span className="text-brand"> *</span>}
      </span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full h-9 rounded-md border border-line-control bg-white px-3 text-body text-ink outline-none transition-colors duration-150 placeholder:text-ink-placeholder focus:border-line-heavy";

// Searchable dropdown (used for Hospital)
function SearchSelect({ value, onChange, options, placeholder = "Search…" }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useOutsideClick(ref, close, open);
  const list = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()));

  const pick = (o) => {
    onChange(o);
    setQ("");
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <input
        value={open ? q : value}
        onFocus={() => {
          setOpen(true);
          setIdx(0);
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setIdx(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setIdx((i) => Math.min(i + 1, list.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setIdx((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && open && list[idx]) {
            e.preventDefault();
            pick(list[idx]);
          } else if (e.key === "Escape" && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
        placeholder={value || placeholder}
        className={`${inputCls} pr-8`}
      />
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-4" />
      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-20 max-h-56 overflow-y-auto rounded-lg border border-line-control bg-white p-1 shadow-pop">
          {list.length === 0 ? (
            <div className="px-2 py-2 text-body text-ink-4">No matches</div>
          ) : (
            list.map((o, i) => (
              <button
                type="button"
                key={o}
                onMouseEnter={() => setIdx(i)}
                onClick={() => pick(o)}
                className={`w-full flex items-center h-8 px-2 rounded-md text-body text-left ${i === idx ? "bg-surface-hover" : ""}`}
              >
                <span className="flex-1">{o}</span>
                {o === value && <Check className="h-3.5 w-3.5 text-ink-3" />}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function NewLeadModal({ leads, onClose, onCreate, onOpenExisting }) {
  const [f, setF] = useState({ phone: "", name: "", status: "P", date: "", hospital: "", zone: "", source: "", priority: "" });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target ? e.target.value : e }));
  const d = mobileDigits(f.phone);
  const valid = /^[6-9]\d{9}$/.test(d);
  const [touched, setTouched] = useState(false);
  const dateVal = f.date ? new Date(`${f.date}T00:00:00`) : null;
  const today0 = startOfDay(new Date());
  const dateError = !dateVal
    ? null
    : f.status === "P"
      ? dateVal < new Date(+today0 - 14 * DAY) || dateVal > new Date(+today0 + 42 * 7 * DAY) ? "Due date should be between 2 weeks ago and 42 weeks from today." : null
      : dateVal > today0 ? "Birth date can't be in the future." : null;
  const existing = d.length === 10 ? leads.find((l) => digits(l.phone) === d) : null;

  const sent = useRef(false); // ignore a second click while the first save is still going through
  const submit = () => {
    setTouched(true);
    if (!valid || existing || dateError || sent.current) return;
    sent.current = true;
    onCreate({ ...f, phone: d });
  };

  return (
    <Modal title="New lead" onClose={onClose} width={520}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="p-5 grid grid-cols-2 gap-x-4 gap-y-4">
          <Field label="Number" required className="col-span-2">
            <div className="flex">
              <span className="h-9 px-3 flex items-center rounded-l-md border border-r-0 border-line-control bg-surface-subtle text-body text-ink-4">+91</span>
              <input autoFocus value={f.phone} onChange={set("phone")} onBlur={() => d.length && setTouched(true)} placeholder="98450 12345" inputMode="tel" aria-invalid={touched && !valid} className={`${inputCls} rounded-l-none tabular-nums ${touched && !valid ? "border-red-300" : ""}`} />
            </div>
            {existing ? (
              <div className="mt-2 flex items-center gap-2 rounded-md bg-amber-50 px-2.5 py-2 text-small text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">
                  Lead already exists: <span className="font-medium">{existing.name}</span> · {existing.customerId} · {existing.stage}
                </span>
                <button type="button" onClick={() => onOpenExisting(existing)} className="font-medium underline underline-offset-2">
                  Open
                </button>
              </div>
            ) : (
              !valid && (touched || d.length >= 10) ? (
                <div role="alert" className="mt-1.5 text-small text-red-700">
                  {d.length ? `Enter a 10-digit mobile number starting with 6–9 (${d.length} digits so far).` : "Enter the mobile number to create the lead."}
                </div>
              ) : (
                !d.length && <div className="mt-1.5 text-small text-ink-4">We&apos;ll check it against existing leads</div>
              )
            )}
          </Field>
          <Field label="Name" className="col-span-2">
            <input value={f.name} onChange={set("name")} placeholder="Full name" maxLength={80} className={inputCls} />
          </Field>
          <Field label="Care stage">
            <div className="flex h-9 rounded-md border border-line-control p-0.5">
              {[
                ["P", "Pregnancy"],
                ["B", "Born"],
              ].map(([k, label]) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => setF((s) => ({ ...s, status: k }))}
                  className={`flex-1 rounded text-small transition-colors duration-150 ${f.status === k ? "bg-surface-active text-ink font-medium" : "text-ink-4 hover:text-ink"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Field>
          <Field label={f.status === "P" ? "Due date" : "Baby date of birth"}>
            <input type="date" value={f.date} onChange={set("date")} aria-invalid={!!dateError} className={`${inputCls} ${dateError ? "border-red-300" : ""}`} />
            {dateError && <div role="alert" className="mt-1.5 text-small text-red-700">{dateError}</div>}
          </Field>
          <Field label="Hospital">
            <SearchSelect value={f.hospital} onChange={(v) => setF((s) => ({ ...s, hospital: v }))} options={HOSPITALS} placeholder="Search hospital" />
          </Field>
          {[
            ["zone", "Area / zone", ZONES],
            ["source", "Lead source", SOURCES],
            ["priority", "Priority", PRIORITIES],
          ].map(([k, label, opts]) => (
            <Field key={k} label={label}>
              <select value={f[k]} onChange={set(k)} className={`${inputCls} ${f[k] ? "" : "text-ink-4"}`}>
                <option value="">{k === "priority" ? "Auto" : "Select"}</option>
                {opts.map((o) => (
                  <option key={o} value={o} className="text-ink">
                    {o}
                  </option>
                ))}
              </select>
            </Field>
          ))}
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-line">
          <SecondaryButton type="button" onClick={onClose}>
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" disabled={!!existing}>
            Create lead
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Side panel ---------- */

function PanelSection({ title, children }) {
  return (
    <section className="mt-7">
      <div className="text-small leading-4 font-medium text-ink-4 pb-2 border-b border-line">{title}</div>
      <dl className="mt-1">{children}</dl>
    </section>
  );
}

function PanelRow({ label, auto, children }) {
  return (
    <div className="flex gap-4 py-2 text-body">
      <dt className="w-[132px] shrink-0 text-ink-4 flex items-center gap-1">
        {label}
        {auto && <span className="text-ink-4">· auto</span>}
      </dt>
      <dd className="min-w-0 flex-1 text-ink">{children}</dd>
    </div>
  );
}

const Muted = ({ children = "—" }) => <span className="text-ink-4">{children}</span>;

function DotLabel({ dot, children }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
      {children}
    </span>
  );
}

function ServiceTags({ services, max }) {
  if (!services?.length) return <Muted />;
  const shown = max ? services.slice(0, max) : services;
  const rest = services.length - shown.length;
  return (
    <span className={`flex items-center gap-1 ${max ? "overflow-hidden" : "flex-wrap"}`}>
      {shown.map((s) => (
        <span key={s} className="shrink-0 rounded-md border border-line-control bg-white px-1.5 py-px text-small text-ink-2 whitespace-nowrap">
          {s}
        </span>
      ))}
      {rest > 0 && <span className="shrink-0 text-small text-ink-4 tabular-nums">+{rest}</span>}
    </span>
  );
}

function WeightsList({ weights }) {
  if (!weights?.length) return <Muted />;
  if (weights.length === 1) return <span className="tabular-nums">{weights[0].toFixed(1)} kg</span>;
  return (
    <span className="flex flex-col gap-0.5">
      {weights.map((w, i) => (
        <span key={i} className="flex justify-between gap-4 tabular-nums">
          <span className="text-ink-4">Baby {i + 1}</span>
          <span>{w.toFixed(1)} kg</span>
        </span>
      ))}
    </span>
  );
}

// ── Gestures ─────────────────────────────────────────────────────────────────
// Phone bottom sheets: drag the handle or header down to close.
// While the finger is down the sheet follows it 1:1 (direct transform writes, no re-renders);
// on release, distance (30% of the sheet) or a quick flick closes it, otherwise it settles back.
// The backdrop fades in step with the drag so both always agree.
const SHEET_EASE = "cubic-bezier(0.32, 0.72, 0, 1)"; // the iOS-style sheet curve (as in Vaul)
function useSheetDrag(panelRef, backdropRef, onClose) {
  return (e) => {
    const el = panelRef.current;
    if (!el || !window.matchMedia("(max-width: 767px)").matches) return;
    if (e.button !== 0 || e.target.closest("button, a, input, textarea, select")) return;
    const h = el.getBoundingClientRect().height;
    const y0 = e.clientY;
    let dy = 0, lastY = y0, lastT = performance.now(), v = 0;
    el.style.transition = "none";
    if (backdropRef?.current) backdropRef.current.style.transition = "none";
    const move = (ev) => {
      const raw = ev.clientY - y0;
      dy = raw < 0 ? raw * 0.2 : raw; // pulling up meets resistance instead of a wall
      const t = performance.now();
      v = (ev.clientY - lastY) / Math.max(1, t - lastT);
      lastY = ev.clientY; lastT = t;
      el.style.transform = `translateY(${dy}px)`;
      if (backdropRef?.current) backdropRef.current.style.opacity = String(Math.max(0, 1 - dy / h));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const close = dy > h * 0.3 || (v > 0.5 && dy > 24);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.style.transition = reduce ? "transform 150ms ease-out" : `transform 500ms ${SHEET_EASE}`;
      el.style.transform = "";
      if (backdropRef?.current) {
        backdropRef.current.style.transition = `opacity 500ms ${SHEET_EASE}`;
        backdropRef.current.style.opacity = "";
      }
      if (close) onClose?.();
      setTimeout(() => {
        el.style.transition = "";
        if (backdropRef?.current) backdropRef.current.style.transition = "";
      }, 520);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
}
// Shared classes: a right-hand panel on desktop, a bottom sheet on phones
const sheetCls = (open, width = "max-w-[400px]") =>
  `fixed inset-y-0 right-0 z-50 w-full ${width} bg-white border-l border-line flex flex-col transition-transform ease-[cubic-bezier(0.22,1,0.36,1)] ` +
  `max-md:top-auto max-md:h-[92dvh] max-md:max-w-none max-md:rounded-t-2xl max-md:border-l-0 max-md:shadow-modal max-md:ease-[cubic-bezier(0.32,0.72,0,1)] ` +
  (open ? "translate-x-0 translate-y-0 duration-[400ms] max-md:duration-500" : "md:translate-x-full max-md:translate-y-full duration-[350ms] max-md:duration-500");
const SheetHandle = () => (
  <div className="md:hidden shrink-0 flex justify-center pt-2 pb-1 cursor-grab touch-none" data-sheet-grab aria-hidden="true">
    <span className="h-1 w-10 rounded-full bg-line-strong" />
  </div>
);

// Side panels: move focus in on open, Esc closes, focus goes back to whatever opened it
function usePanelFocus(open, ref, onClose) {
  const opener = useRef(null);
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const t = setTimeout(() => ref.current?.focus({ preventScroll: true }), 30);
    const k = (e) => {
      if (e.key !== "Escape" || document.querySelector('[role="dialog"]')) return;
      e.stopPropagation();
      onClose?.();
    };
    window.addEventListener("keydown", k);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", k);
      const o = opener.current;
      if (o && o.isConnected && ref.current?.contains(document.activeElement) !== false) setTimeout(() => o.focus?.({ preventScroll: true }), 0);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}

function LeadPanel({ lead, now, onClose, onSnooze, onToast, onOpenRecord }) {
  const [snoozeAnchor, setSnoozeAnchor] = useState(null);
  const open = !!lead;
  const [shown, setShown] = useState(lead);
  useEffect(() => {
    if (lead) setShown(lead);
  }, [lead]);
  const l = lead || shown;
  const panelRef = useRef(null);
  const backdropRef = useRef(null);
  usePanelFocus(open, panelRef, onClose);
  const grab = useSheetDrag(panelRef, backdropRef, onClose);
  // On touch, a card opens the sheet as the finger lifts; the browser's follow-up click must not land on the backdrop and close it
  const openedAt = useRef(0);
  useEffect(() => { if (open) openedAt.current = Date.now(); }, [open]);

  const activities = l
    ? (LIVE.timelines[l.id] || buildTimeline(l))
        .map((ev) => [ev, describeEvent(ev)])
        .filter(([, d]) => d)
        .slice(0, 5)
        .map(([ev, d]) => ({ label: [d[1], d[2]].filter(Boolean).join(" · "), at: fmtRel(now - ev.at) }))
    : [];

  const born = l?.careKind === "B";
  const days = l ? serviceDays(l) : null;

  return (
    <>
    <div ref={backdropRef} onClick={() => Date.now() - openedAt.current > 450 && onClose()} aria-hidden="true" className={`md:hidden fixed inset-0 z-40 bg-black/25 transition-opacity duration-500 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
    <aside
      ref={panelRef}
      tabIndex={-1}
      inert={!open}
      aria-label="Lead preview"
      onPointerDown={(e) => e.target.closest("[data-sheet-grab]") && grab(e)}
      className={`${sheetCls(open, "max-w-[420px]")} md:shadow-panel`}
    >
      <SheetHandle />
      {l && (
        <>
          <div data-sheet-grab className="flex items-center justify-between h-12 px-5 border-b border-line max-md:touch-none">
            <span className="text-small leading-4 text-ink-4 tabular-nums">{l.customerId}</span>
            <button onClick={onClose} className="h-7 w-7 rounded-md flex items-center justify-center text-ink-4 hover:bg-surface-hover hover:text-ink" aria-label="Close panel">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pt-6 pb-10">
            <div className="flex items-center gap-3">
              <Avatar name={l.name} size="lg" />
              <div className="min-w-0">
                <div className="text-title font-semibold tracking-[-0.01em] truncate">{l.name}</div>
                <div className="text-body text-ink-4 tabular-nums">{l.phone}</div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-1.5">
              <SecondaryButton onClick={() => openWhatsApp(l.phone)} className="px-0 flex items-center justify-center gap-1.5 text-small">
                <WhatsAppIcon className="h-3.5 w-3.5" /> WhatsApp
              </SecondaryButton>
              <SecondaryButton onClick={() => openCall(l.phone)} className="px-0 flex items-center justify-center gap-1.5 text-small">
                <Phone className="h-3.5 w-3.5 shrink-0" /> Call
              </SecondaryButton>
              <SecondaryButton onClick={(e) => setSnoozeAnchor(snoozeAnchor ? null : e.currentTarget)} className="px-0 flex items-center justify-center gap-1.5 text-small">
                <AlarmClock className="h-3.5 w-3.5 shrink-0" /> Snooze
              </SecondaryButton>
              <SecondaryButton onClick={() => onOpenRecord(l.id)} className="px-0 flex items-center justify-center gap-1.5 text-small">
                <ExternalLink className="h-3.5 w-3.5 shrink-0" /> Open
              </SecondaryButton>
            </div>
            {snoozeAnchor && (
              <FixedMenu anchor={snoozeAnchor} onClose={() => setSnoozeAnchor(null)} width={220}>
                <FollowUpPicker
                  onPick={(d) => {
                    setSnoozeAnchor(null);
                    onSnooze(l, d);
                  }}
                />
              </FixedMenu>
            )}

            <PanelSection title="Baby">
              <PanelRow label="Care stage">{born ? "Born" : "Pregnancy"}</PanelRow>
              {born ? (
                <>
                  <PanelRow label="Date of birth"><span className="tabular-nums">{fmtDate(l.babyDob)}</span></PanelRow>
                  <PanelRow label="Baby age" auto><span className="tabular-nums">{babyAge(l, now)}</span></PanelRow>
                </>
              ) : (
                <PanelRow label="Due date">
                  {l.dueDate ? (
                    <><span className="tabular-nums">{fmtDate(l.dueDate)}</span> <span className="text-ink-4">· {(careStage(l, now).split(" · ")[1] || "—")}</span></>
                  ) : (
                    <span className="text-ink-4">Not known yet</span>
                  )}
                </PanelRow>
              )}
              <PanelRow label="Number of babies">
                <span className="tabular-nums">{l.babies}</span>
                {l.babies === 2 && <span className="text-ink-4"> · twins</span>}
                {l.babies === 3 && <span className="text-ink-4"> · triplets</span>}
              </PanelRow>
              {born && (
                <>
                  <PanelRow label="Birth weight"><WeightsList weights={l.birthWeights} /></PanelRow>
                  <PanelRow label="Current weight"><WeightsList weights={l.currentWeights} /></PanelRow>
                </>
              )}
            </PanelSection>

            <PanelSection title="Service">
              <PanelRow label="Required service"><ServiceTags services={l.services} /></PanelRow>
              <PanelRow label="Shift"><span className="tabular-nums">{!l.shiftType ? "—" : l.shiftType === "24 hrs" ? "24 hrs (round the clock)" : `${l.shiftType} · ${l.shiftHours} hrs`}</span></PanelRow>
              <PanelRow label="Care start"><span className="tabular-nums">{fmtDate(l.careStart)}</span></PanelRow>
              <PanelRow label="Care end"><span className="tabular-nums">{fmtDate(l.careEnd)}</span></PanelRow>
              <PanelRow label="Service days" auto><span className="tabular-nums">{days ?? "—"}</span></PanelRow>
              <PanelRow label="Package">{l.package || <Muted />}</PanelRow>
            </PanelSection>

            <PanelSection title="Sales">
              <PanelRow label="Sales stage"><StageLabel lead={l} /></PanelRow>
              {l.stage === "Lost" && <PanelRow label="Lost reason">{l.lostReason || <Muted />}</PanelRow>}
              {l.stage === "Deferred" && (
                <PanelRow label="Deferred until">
                  <span className="tabular-nums">{fmtDate(l.deferredUntil)}</span>
                  {l.deferNote && <span className="block text-small text-ink-4 mt-0.5">{l.deferNote}</span>}
                </PanelRow>
              )}
              <PanelRow label="Priority"><span className="inline-flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[leadPriority(l)]}`} />{leadPriority(l)}</span></PanelRow>
              <PanelRow label="Lead source">
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-ink-4"><SourceIcon source={l.source} /></span>
                  {l.source}
                </span>
              </PanelRow>
              <PanelRow label="Last interaction">
                {l.lastActivity.none ? <Muted>No interactions</Muted> : <span className="tabular-nums">{l.lastActivity.type} · {fmtRel(now - l.lastActivity.at)}</span>}
              </PanelRow>
              <PanelRow label="Next follow-up"><FollowUp lead={l} now={now} /></PanelRow>
              <PanelRow label="Created"><span className="tabular-nums">{fmtDate(l.createdAt)}</span></PanelRow>
            </PanelSection>

            <PanelSection title="Location">
              <PanelRow label="Hospital">{l.hospital || <Muted />}</PanelRow>
              <PanelRow label="Area / zone">{l.zone || <Muted />}</PanelRow>
              <PanelRow label="Full address"><span className="leading-snug">{l.address || <Muted />}</span></PanelRow>
            </PanelSection>

            <PanelSection title="Payment">
              <PanelRow label="Payment status"><DotLabel dot={PAYMENT_DOT[l.paymentStatus]}>{l.paymentStatus}</DotLabel></PanelRow>
              <PanelRow label="Amount paid"><span className="tabular-nums">{l.amountPaid ? fmtINR(l.amountPaid) : <Muted>₹0</Muted>}</span></PanelRow>
              <PanelRow label="Booking status"><DotLabel dot={BOOKING_DOT[l.bookingStatus]}>{l.bookingStatus}</DotLabel></PanelRow>
            </PanelSection>

            <section className="mt-8">
              <div className="text-small leading-4 font-medium text-ink-4 pb-2 border-b border-line">Recent activity</div>
              <ol className="mt-3">
                {activities.map((a, i) => (
                  <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < activities.length - 1 && <span className="absolute left-[3px] top-3 bottom-0 w-px bg-surface-active" />}
                    <span className={`relative mt-1.5 h-[7px] w-[7px] shrink-0 rounded-full ${i === 0 ? "bg-ink" : "bg-line-strong"}`} />
                    <div className="flex-1 text-body">
                      <div>{a.label}</div>
                      <div className="text-small leading-4 text-ink-4 tabular-nums">{a.at}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </>
      )}
    </aside>
    </>
  );
}

/* ---------- Table chrome: header icons, source icons, actor chips ---------- */

function InstagramIcon({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" />
    </svg>
  );
}

function SourceIcon({ source }) {
  const cls = "h-3.5 w-3.5 shrink-0";
  switch (source) {
    case "Meta ad":
      return <InfinityIcon className={cls} strokeWidth={2} />;
    case "Instagram":
      return <InstagramIcon className={cls} />;
    case "WhatsApp":
      return <WhatsAppIcon className={cls} />;
    case "Website":
      return <Globe className={cls} strokeWidth={1.75} />;
    case "Hospital referral":
      return <Building2 className={cls} strokeWidth={1.75} />;
    default:
      return <Users className={cls} strokeWidth={1.75} />;
  }
}

function ColumnHeading({ icon: Icon, label, ai, align }) {
  return (
    <span className={`flex items-center gap-1.5 ${align === "right" ? "" : ""}`}>
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-ink-faint" strokeWidth={1.75} />}
      <span className={`truncate ${align === "right" ? "flex-1 text-right" : ""}`}>{label}</span>
      {ai && <span className="shrink-0 text-caption font-normal text-ink-4" title={AUTO_HINT}>· auto</span>}
    </span>
  );
}

function HeaderIconButton({ title, active, onClick, children }) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`h-8 min-w-8 px-2 rounded-md flex items-center justify-center gap-1 text-small tabular-nums transition-colors duration-150 ${
        active ? "bg-surface-active text-ink" : "text-ink-3 hover:bg-surface-hover hover:text-ink"
      }`}
    >
      <span className="sr-only">{title}</span>
      {children}
    </button>
  );
}

/* ---------- Page ---------- */

/* ==========================================================================
   LEAD RECORD PAGE
   ========================================================================== */

const PIPELINE = ["New", "Qualified", "Consult booked", "Consult done", "Payment pending", "Won"];

const NEXT_ACTION_BY_STAGE = {
  New: "First call to understand needs",
  Qualified: "Book a consult",
  "Consult booked": "Consult call",
  "Consult done": "Share plan and payment link",
  "Payment pending": "Check on the payment link",
  Won: "Onboarding call before care starts",
  Deferred: "Reconnect as promised",
  Lost: "",
};

// Quick replies: type "/" in a WhatsApp reply box. Editable in Settings → Quick
// replies (saved for the whole team); these are the starting set. Placeholders in
// curly braces are filled from the lead, with a sensible wording when it's unknown.
const DEFAULT_QUICK_REPLIES = [
  ["Welcome", "Hi {name}, this is the Cradlewell care team. Thank you for reaching out. I'd love to understand how you and your baby are doing and what support would help most at home. Is now a good time for a quick call?"],
  ["Package details", "Hi {name}, sharing the details of your {care plan}: {services}, {shifts}, with a care coordinator checking in every week. Happy to walk you through it."],
  ["Payment link", "Hi {name}, here is the secure payment link for your {care plan} ({price}): [paste payment link]. Your care starts on {care start}."],
  ["Payment reminder", "Hi {name}, a gentle reminder about the payment link for your care plan. Once it's done we'll confirm your caregiver and share their profile. Let me know if you have any questions."],
  ["Consult reminder", "Hi {name}, a reminder about your consult with our care team. We'll talk through your baby's routine, your recovery and the right plan. Reply here if you need to reschedule."],
].map(([name, text], i) => ({ id: `qr${i + 1}`, name, text }));
// What the CRM uses right now: kept in step with Settings by CRMApp
const QUICK_REPLIES = DEFAULT_QUICK_REPLIES.map((r) => ({ ...r }));
const QUICK_REPLY_TOKENS = [
  ["{name}", "first name"],
  ["{care plan}", "e.g. \"Together care plan\", or \"care plan\""],
  ["{price}", "package price, or \"the agreed amount\""],
  ["{care start}", "care start date, or \"the date we agreed\""],
  ["{services}", "services, or \"newborn and mother care\""],
  ["{shifts}", "e.g. \"night shifts of 12 hrs\", or \"flexible shifts\""],
];
const fillQuickReply = (text, l) => {
  const lead = l || { name: "" };
  const values = {
    name: firstName({ name: lead.name || "" }) || "there",
    "care plan": lead.package ? `${lead.package} care plan` : "care plan",
    price: packageValue(lead) ? fmtINR(packageValue(lead)) : "the agreed amount",
    "care start": lead.careStart ? fmtShortDate(lead.careStart) : "the date we agreed",
    services: (lead.services || []).join(", ").toLowerCase() || "newborn and mother care",
    shifts: lead.shiftType ? `${lead.shiftType.toLowerCase()} shifts of ${lead.shiftHours} hrs` : "flexible shifts",
  };
  return String(text || "").replace(/\{\s*([a-z ]+?)\s*\}/gi, (m, k) => values[k.toLowerCase()] ?? m);
};
// Replies whose name contains what's typed after "/"
const quickRepliesFor = (q) => QUICK_REPLIES.filter((r) => r.name.trim() && r.text.trim() && r.name.toLowerCase().includes(q));
const CONSULT_REMINDER = DEFAULT_QUICK_REPLIES.find((r) => r.name === "Consult reminder").text;

const firstName = (l) => l.name.split(" ")[0];
const uid = () => `e${Date.now()}${Math.random().toString(36).slice(2, 7)}`;
const toLocalInput = (d) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 16);
};

/* ---------- Timelines ---------- */

// Starting history per lead (from the old activity log), filled in by the app root after loading.
// Once anything is logged against a lead, its full list lives in `timelines` state and is saved.
const SEED_TIMELINES = {};
// Latest saved timelines, for components that only receive a lead (set by the app root each render)
const LIVE = { timelines: {} };
function buildTimeline(l) {
  if (!SEED_TIMELINES[l.id]) SEED_TIMELINES[l.id] = [{ id: `created-${l.id}`, type: "created", by: ME, at: l.createdAt, source: l.source }];
  return SEED_TIMELINES[l.id];
}

/* ---------- Small pieces ---------- */

function AutoBadge() {
  return <span className="text-ink-4" title={AUTO_HINT}>· auto</span>;
}

/* ---------- Inline-editable properties (left panel) ---------- */

const valueBtn =
  "w-full min-h-[28px] -mx-1.5 px-1.5 rounded-md text-left flex items-center transition-colors duration-150 hover:bg-surface-active";
const Empty = ({ label }) => <span className="text-ink-4">{label || "Empty"}</span>;

function ReadOnly({ children }) {
  return <div className="min-h-[28px] flex items-center text-ink-3">{children}</div>;
}

function EditSelect({ value, options, onSave, render, searchable, width = 220, emptyLabel }) {
  const [anchor, setAnchor] = useState(null);
  const [q, setQ] = useState("");
  const close = useCallback(() => {
    setAnchor(null);
    setQ("");
  }, []);
  const list = options.filter((o) => String(o).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <button onClick={(e) => setAnchor(anchor ? null : e.currentTarget)} className={`${valueBtn} ${anchor ? "bg-surface-active" : ""}`}>
        {value == null || value === "" ? <Empty label={emptyLabel} /> : render ? render(value) : <span className="truncate">{value}</span>}
      </button>
      {anchor && (
        <FixedMenu anchor={anchor} onClose={close} width={width}>
          {searchable && (
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && list[0] != null) {
                  onSave(list[0]);
                  close();
                }
              }}
              placeholder="Search"
              className="w-full h-8 mb-1 rounded-md border border-line-control px-2 text-body outline-none focus:border-line-heavy"
            />
          )}
          {list.map((o) => (
            <MenuItem
              key={String(o)}
              onClick={() => {
                close();
                if (o !== value) onSave(o);
              }}
            >
              <span className="flex-1 flex items-center gap-2">{render ? render(o) : o}</span>
              {o === value && <Check className="h-3.5 w-3.5 text-ink-3" />}
            </MenuItem>
          ))}
          {list.length === 0 && <div className="px-2 py-2 text-body text-ink-4">No matches</div>}
        </FixedMenu>
      )}
    </>
  );
}

function EditDate({ value, onSave, withTime, display, emptyLabel }) {
  const [anchor, setAnchor] = useState(null);
  const close = useCallback(() => setAnchor(null), []);
  const toInput = (d) => (withTime ? toLocalInput(d) : toLocalInput(d).slice(0, 10));
  return (
    <>
      <button onClick={(e) => setAnchor(anchor ? null : e.currentTarget)} className={`${valueBtn} ${anchor ? "bg-surface-active" : ""}`}>
        {value ? <span className="tabular-nums truncate">{display ? display(value) : fmtDate(value)}</span> : <Empty label={emptyLabel} />}
      </button>
      {anchor && (
        <FixedMenu anchor={anchor} onClose={close} width={230}>
          <div className="p-1.5">
            <input
              autoFocus
              type={withTime ? "datetime-local" : "date"}
              defaultValue={value ? toInput(value) : ""}
              onChange={(e) => {
                if (!e.target.value) return;
                onSave(withTime ? new Date(e.target.value) : startOfDay(new Date(`${e.target.value}T00:00:00`)));
              }}
              className="w-full h-8 rounded-md border border-line-control px-2 text-body outline-none focus:border-line-heavy"
            />
          </div>
          <MenuSep />
          <MenuItem
            onClick={() => {
              close();
              onSave(null);
            }}
          >
            <span className="text-ink-4">Clear</span>
          </MenuItem>
        </FixedMenu>
      )}
    </>
  );
}

/* ---------- Timeline ---------- */

/* ---------- Composer ---------- */

function Composer({ lead, tab, setTab, focusKey, onWhatsApp, onNote, onCall, onFollowUp, only, prefill, placeholder: customPlaceholder, onAttach }) {
  const [text, setText] = useState("");
  const [tplIdx, setTplIdx] = useState(0);
  const [call, setCall] = useState({ duration: "", outcome: "Interested", notes: "" });
  const [fu, setFu] = useState(() => ({ when: toLocalInput(atTen(1)), action: lead.nextAction || NEXT_ACTION_BY_STAGE[lead.stage] || "" }));
  const ref = useRef(null);

  useEffect(() => {
    if (focusKey) ref.current?.focus();
  }, [focusKey]);
  useEffect(() => {
    if (prefill?.text) {
      setText(prefill.text);
      setTimeout(() => ref.current?.focus(), 0);
    }
  }, [prefill]);

  const slash = tab === "whatsapp" && /^\/[^\n/]*$/.test(text);
  const q = slash ? text.slice(1).toLowerCase() : "";
  const templates = quickRepliesFor(q);

  const pickTemplate = (t) => {
    setText(fillQuickReply(t.text, lead));
    setTplIdx(0);
    setTimeout(() => ref.current?.focus(), 0);
  };
  const send = () => {
    const v = text.trim();
    if (!v || slash) return;
    if (tab === "whatsapp") onWhatsApp(v);
    else onNote(v);
    setText("");
  };

  const tabs = [
    ["whatsapp", "WhatsApp"],
    ["note", "Note"],
    ["call", "Log call"],
    ["followup", "Follow-up"],
  ];

  return (
    <div className="border-t border-line bg-white px-4 md:px-8 py-3">
      <div className="relative rounded-xl border border-line-control focus-within:border-line-heavy transition-colors duration-150">
        {slash && templates.length > 0 && (
          <div className="absolute left-2 bottom-full mb-2 w-72 max-h-72 overflow-y-auto overscroll-contain rounded-lg border border-line-control bg-white p-1 shadow-pop z-20">
            <MenuHeading>Quick replies</MenuHeading>
            {templates.map((t, i) => (
              <button
                key={t.id}
                onMouseEnter={() => setTplIdx(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickTemplate(t)}
                className={`w-full flex items-center gap-2 h-8 px-2 rounded-md text-body text-left ${i === tplIdx ? "bg-surface-hover" : ""}`}
              >
                <Slash className="h-3 w-3 text-ink-4" />
                {t.name}
              </button>
            ))}
          </div>
        )}

        <div className={`flex items-center gap-4 px-3 pt-2 ${only ? "hidden" : ""}`}>
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`relative h-7 text-small transition-colors duration-150 ${tab === id ? "text-ink font-medium" : "text-ink-4 hover:text-ink"}`}
            >
              {label}
              {tab === id && <span className="absolute -bottom-px left-0 right-0 h-[1.5px] rounded-full bg-ink" />}
            </button>
          ))}
        </div>

        {(tab === "whatsapp" || tab === "note") && (
          <div className="flex items-end gap-2 px-3 pb-2.5 pt-1.5">
            <textarea
              ref={ref}
              rows={2}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setTplIdx(0);
              }}
              onKeyDown={(e) => {
                if (slash && templates.length) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setTplIdx((i) => Math.min(i + 1, templates.length - 1));
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setTplIdx((i) => Math.max(i - 1, 0));
                    return;
                  }
                  if (e.key === "Enter") {
                    e.preventDefault();
                    pickTemplate(templates[tplIdx]);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setText("");
                    return;
                  }
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder={customPlaceholder || (tab === "whatsapp" ? `Message ${firstName(lead)} on WhatsApp… type / for templates` : "Write a note…")}
              className="flex-1 resize-none bg-transparent text-body leading-relaxed outline-none placeholder:text-ink-placeholder"
            />
            {onAttach && tab === "whatsapp" && (
              <label className="h-8 w-8 shrink-0 rounded-md flex items-center justify-center text-ink-4 cursor-pointer transition-colors duration-150 hover:bg-surface-hover hover:text-ink" title="Attach file">
                <Paperclip className="h-4 w-4" />
                <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onAttach(f); e.target.value = ""; }} />
              </label>
            )}
            <button
              onClick={send}
              disabled={!text.trim() || slash}
              className={`h-8 shrink-0 rounded-md px-3 text-small font-medium flex items-center gap-1.5 transition-colors duration-150 disabled:opacity-35 ${
                tab === "whatsapp" ? "bg-ink text-white hover:bg-black" : "bg-ink text-white hover:bg-black"
              }`}
            >
              {tab === "whatsapp" ? <><Send className="h-3.5 w-3.5" /> Send</> : <><StickyNote className="h-3.5 w-3.5" /> Add note</>}
            </button>
          </div>
        )}

        {tab === "call" && (
          <div className="px-3 pb-3 pt-2 space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <label className="flex items-center gap-1.5 text-small text-ink-4">
                Duration
                <input
                  ref={ref}
                  type="number"
                  min="1"
                  value={call.duration}
                  onChange={(e) => setCall((c) => ({ ...c, duration: e.target.value }))}
                  className="w-16 h-7 rounded-md border border-line-control px-2 text-body text-ink outline-none tabular-nums focus:border-line-heavy"
                />
                min
              </label>
              <span className="h-4 w-px bg-surface-active mx-1" />
              {OUTCOMES.map((o) => (
                <button
                  key={o}
                  onClick={() => setCall((c) => ({ ...c, outcome: o }))}
                  className={`h-7 rounded-md border px-2 text-small inline-flex items-center gap-1.5 transition-colors duration-150 ${
                    call.outcome === o ? "border-ink bg-surface-hover text-ink" : "border-line-control text-ink-3 hover:border-line-strong"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${TAG_DOTS[o]}`} />
                  {o}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={call.notes}
                onChange={(e) => setCall((c) => ({ ...c, notes: e.target.value }))}
                placeholder="What was discussed?"
                className="flex-1 resize-none rounded-md border border-line px-2 py-1.5 text-body outline-none placeholder:text-ink-placeholder focus:border-line-heavy"
              />
              <PrimaryButton
                disabled={!Number(call.duration)}
                onClick={() => {
                  onCall({ duration: Number(call.duration), outcome: call.outcome, notes: call.notes.trim() });
                  setCall({ duration: "", outcome: "Interested", notes: "" });
                }}
              >
                Log call
              </PrimaryButton>
            </div>
          </div>
        )}

        {tab === "followup" && (
          <div className="px-3 pb-3 pt-2 flex items-center gap-2 flex-wrap">
            <input
              ref={ref}
              type="datetime-local"
              value={fu.when}
              onChange={(e) => setFu((f) => ({ ...f, when: e.target.value }))}
              className="h-8 rounded-md border border-line-control px-2 text-body outline-none tabular-nums focus:border-line-heavy"
            />
            <input
              value={fu.action}
              onChange={(e) => setFu((f) => ({ ...f, action: e.target.value }))}
              placeholder="Next action, e.g. Call about payment"
              className="flex-1 min-w-[200px] h-8 rounded-md border border-line-control px-2 text-body outline-none placeholder:text-ink-placeholder focus:border-line-heavy"
            />
            <PrimaryButton disabled={!fu.when || !fu.action.trim()} onClick={() => onFollowUp(new Date(fu.when), fu.action.trim())}>
              Set follow-up
            </PrimaryButton>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Next step card + modal ---------- */

function NextFollowUpModal({ lead, outcome, onSave, onCancel }) {
  const [when, setWhen] = useState(() => toLocalInput(atTen(1)));
  const [action, setAction] = useState(NEXT_ACTION_BY_STAGE[lead.stage] || "");
  return (
    <Modal title="Set next follow-up" onClose={onCancel} width={420}>
      <div className="p-5 space-y-4">
        <div className="text-body text-ink-3">
          Logged as <Tag label={outcome} />. Every open lead needs a next step.
        </div>
        <Field label="When" required>
          <input autoFocus type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Action" required>
          <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. Call Arjun about the payment link" className={inputCls} />
        </Field>
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
        <PrimaryButton disabled={!when || !action.trim()} onClick={() => onSave(new Date(when), action.trim())}>
          Set follow-up
        </PrimaryButton>
      </div>
    </Modal>
  );
}

/* ---------- Stage stepper ---------- */

/* ---------- The page ---------- */

/* ==========================================================================
   LEAD RECORD — default (Attio-style) and Chat-first views
   ========================================================================== */

/* ---------- Shared actions for the new views ---------- */

function useRecordActions({ lead, timeline, onUpdate, onEvent, showToast, dismissToast, onRequestStage }) {
  const set = (patch, ev) => {
    onUpdate(lead.id, patch);
    if (ev) onEvent(lead.id, ev);
  };
  const touch = (type) => ({ lastActivity: { type, at: new Date(), by: ME, none: false } });
  return {
    set,
    changeStage: (to) => {
      if (to === lead.stage) return;
      if (to === "Lost" || to === "Deferred" || to === "Won" || to === "Consult booked") return onRequestStage(lead.id, to);
      const snapshot = { ...lead };
      const evId = uid();
      set(
        { stage: to, lostReason: null, deferredUntil: null, deferNote: "", prevStage: null, nextAction: NEXT_ACTION_BY_STAGE[to], ...(to === "Won" ? { nextFollowUp: null, needsReply: false } : {}) },
        { id: evId, type: "stage", from: lead.stage, to, by: ME, at: new Date() }
      );
      showToast(`Moved to ${to}`, () => {
        onUpdate(lead.id, snapshot);
        onEvent(lead.id, null, (evs) => evs.filter((e) => e.id !== evId));
        dismissToast();
      });
    },
    setPayment: (status) => {
      const autoConfirm = status === "Paid" && lead.bookingStatus !== "Confirmed";
      const amount = status === "Paid" ? packageValue(lead) || lead.amountPaid : status === "Not sent" || status === "Link sent" ? 0 : lead.amountPaid;
      set(
        { paymentStatus: status, amountPaid: amount, paymentLinkOpened: status === "Link sent" ? false : lead.paymentLinkOpened, ...(autoConfirm ? { bookingStatus: "Confirmed" } : {}) },
        status === "Paid"
          ? { id: uid(), type: "payment", status: "paid", amount, by: ME, at: new Date() }
          : status === "Link sent"
          ? { id: uid(), type: "payment", status: "sent", amount: packageValue(lead), by: ME, at: new Date(), note: "Not opened yet" }
          : { id: uid(), type: "edit", by: ME, at: new Date(), text: `Payment status set to ${status}` }
      );
      if (autoConfirm) showToast("Marked as paid · booking confirmed");
    },
    sendWhatsApp: (text) => {
      openWhatsApp(lead.phone, text); // the CRM can't send by itself yet: WhatsApp opens with the message ready
      const top = timeline[0];
      if (top && top.type === "whatsapp" && top.by === ME && Date.now() - top.at < 2 * 3600000)
        onEvent(lead.id, null, (evs) => evs.map((e, i) => (i === 0 ? { ...e, at: new Date(), messages: [...e.messages, { from: "agent", text, at: new Date() }] } : e)));
      else onEvent(lead.id, { id: uid(), type: "whatsapp", by: ME, at: new Date(), messages: [{ from: "agent", text, at: new Date() }] });
      onUpdate(lead.id, touch("WhatsApp"));
    },
    addNote: (text) => onEvent(lead.id, { id: uid(), type: "note", by: ME, at: new Date(), text }),
    logCall: (c) => {
      onEvent(lead.id, { id: uid(), type: "call", label: "Call", by: ME, at: new Date(), ...c });
      onUpdate(lead.id, { ...touch("Call"), tag: c.outcome });
      showToast(`Call logged · ${c.outcome}`);
    },
    setFollowUp: (when, action) => {
      set({ nextFollowUp: when, nextAction: action, needsReply: false }, { id: uid(), type: "followup", by: ME, at: new Date(), when, action });
      showToast(`Follow-up set for ${fmtDay(when)}, ${fmtTime(when)}`);
    },
    snooze: (d) => {
      set({ nextFollowUp: d, needsReply: false }, d ? { id: uid(), type: "followup", by: ME, at: new Date(), when: d, snoozed: true, action: lead.nextAction || NEXT_ACTION_BY_STAGE[lead.stage] } : null);
      showToast(d ? `Snoozed to ${fmtDay(d)}, ${fmtTime(d)}` : "Follow-up cleared");
    },
    // Returns true if a next follow-up must now be set
    done: (outcome) => {
      set(
        { tag: outcome, ...touch("Follow-up") },
        { id: uid(), type: "followup", done: true, by: ME, at: new Date(), outcome, action: lead.needsReply ? "Reply on WhatsApp" : lead.nextAction || NEXT_ACTION_BY_STAGE[lead.stage] }
      );
      if (lead.stage === "Won" || lead.stage === "Lost") {
        set({ nextFollowUp: null, needsReply: false });
        showToast(`Marked as ${outcome}`);
        return false;
      }
      return true;
    },
    copyPhone: () => {
      try {
        navigator.clipboard?.writeText(lead.phone);
      } catch (e) {}
      showToast(`Copied ${lead.phone}`);
    },
    addFile: (file) => {
      onEvent(lead.id, { id: uid(), type: "file", by: ME, at: new Date(), name: file.name, size: file.size });
      showToast(`Uploaded ${file.name}`);
    },
  };
}

const fmtBytes = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/* ---------- ⋯ menu shared by all three views ---------- */

/* ---------- WhatsApp conversation (WhatsApp tab + Chat-first view) ---------- */

const dayLabel = (d, now) => {
  const diff = dayDiff(d, now);
  if (diff === 0) return "Today";
  if (diff === -1) return "Yesterday";
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })}, ${fmtShortDate(d)}`;
};

function InlineEvent({ ev, lead }) {
  let content;
  if (ev.type === "call") content = <><PhoneCall className="h-3 w-3" /> {ev.label || "Call"} · {ev.duration} min · {ev.outcome}</>;
  else if (ev.type === "stage") content = <><ArrowRightLeft className="h-3 w-3" /> {ev.from} → {ev.to}</>;
  else if (ev.type === "payment") content = <><IndianRupee className="h-3 w-3" /> {ev.status === "paid" ? `Payment received · ${fmtINR(ev.amount)}` : `Payment link sent · ${fmtINR(ev.amount)}${lead.paymentLinkOpened ? "" : " · not opened"}`}</>;
  else return null;
  return (
    <div className="flex justify-center py-1.5">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-caption text-ink-3 tabular-nums">
        {content}
        <span className="text-ink-4">· {fmtTime(ev.at)}</span>
      </span>
    </div>
  );
}

function WhatsAppConversation({ lead, timeline, now, onSend, showToast, maxWidth = 760 }) {
  const scrollRef = useRef(null);
  const [prefill, setPrefill] = useState(null);

  const items = useMemo(() => {
    const out = [];
    timeline.forEach((ev) => {
      if (ev.type === "whatsapp") ev.messages.forEach((m, i) => out.push({ kind: "msg", key: `${ev.id}-${i}`, at: m.at, from: m.from, sender: m.from === "lead" ? firstName(lead) : ev.by, text: m.text }));
      else if (["call", "stage", "payment"].includes(ev.type)) out.push({ kind: "event", key: ev.id, at: ev.at, ev });
    });
    return out.sort((a, b) => a.at - b.at);
  }, [timeline, lead]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [items.length]);

  let lastDay = null;
  let lastSender = null;

  return (
    <div className="flex flex-col h-full min-h-0">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto bg-surface-subtle">
        <div className="mx-auto px-5 md:px-8 py-6" style={{ maxWidth }}>
          {items.map((it) => {
            const day = dayLabel(it.at, now);
            const showDay = day !== lastDay;
            lastDay = day;
            if (it.kind === "event") {
              lastSender = null;
              return (
                <React.Fragment key={it.key}>
                  {showDay && <DaySep label={day} />}
                  <InlineEvent ev={it.ev} lead={lead} />
                </React.Fragment>
              );
            }
            const mine = it.from !== "lead";
            const showSender = it.from !== lastSender || showDay;
            lastSender = it.from;
            const tone = !mine ? "bg-surface-active text-ink rounded-bl-md" : "bg-[#DCF3E3] text-[#173A26] rounded-br-md";
            return (
              <React.Fragment key={it.key}>
                {showDay && <DaySep label={day} />}
                <div className={`flex ${mine ? "justify-end" : "justify-start"} ${showSender ? "mt-3" : "mt-1"}`}>
                  <div className="max-w-[78%]">
                    {showSender && (
                      <div className={`mb-1 text-caption text-ink-4 ${mine ? "text-right" : ""}`}>
                        {mine ? "You" : it.sender}
                      </div>
                    )}
                    <div className={`rounded-2xl px-3.5 py-2 text-body leading-relaxed whitespace-pre-line break-words ${tone}`}>
                      {it.text}
                      <span className="ml-2 align-bottom text-micro text-ink-4 tabular-nums">{fmtTime(it.at)}</span>
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
          {items.length === 0 && <div className="py-20 text-center text-body text-ink-4">No WhatsApp messages yet</div>}
        </div>
      </div>

      <div className="mx-auto w-full" style={{ maxWidth: maxWidth + 64 }}>
        <Composer key={lead.id} lead={lead} tab="whatsapp" setTab={() => {}} only="whatsapp" prefill={prefill} onWhatsApp={onSend} />
      </div>
    </div>
  );
}

function DaySep({ label }) {
  return (
    <div className="my-4 flex items-center gap-3 text-caption text-ink-4">
      <span className="h-px flex-1 bg-surface-active" />
      {label}
      <span className="h-px flex-1 bg-surface-active" />
    </div>
  );
}

/* ---------- Left panel pieces ---------- */

function DetailRow({ icon: Icon, label, auto, top, children }) {
  return (
    <div className={`flex gap-2 min-h-[32px] ${top ? "items-start py-1" : "items-center"}`}>
      <div className={`w-[128px] shrink-0 flex items-center gap-2 text-small text-ink-4 ${top ? "pt-1.5" : ""}`}>
        <Icon className="h-3.5 w-3.5 shrink-0 text-ink-4" strokeWidth={1.75} />
        <span className="leading-tight">{label}</span>
        {auto && <AutoBadge />}
      </div>
      <div className="min-w-0 flex-1 text-body">{children}</div>
    </div>
  );
}

/* ---------- Overview pieces ---------- */

function DoneOutcomeMenu({ anchor, onClose, onPick }) {
  return (
    <FixedMenu anchor={anchor} onClose={onClose} width={220}>
      <MenuHeading>What was the outcome?</MenuHeading>
      {OUTCOMES.map((o) => (
        <MenuItem key={o} onClick={() => { onClose(); onPick(o); }}>
          <span className={`h-1.5 w-1.5 rounded-full ${TAG_DOTS[o]}`} />
          {o}
        </MenuItem>
      ))}
    </FixedMenu>
  );
}

/* ---------- Default record view ---------- */

/* ---------- Chat-first view ---------- */

/* ---------- Simple record view (default when a lead is opened) ---------- */

const STAGE_PILL = {
  New: "bg-surface-hover text-ink-2",
  Qualified: "bg-[#E5F5F3] text-[#0F6B63]",
  "Consult booked": "bg-[#E8F1FE] text-[#2F5BD3]",
  "Consult done": "bg-[#FEF3E2] text-[#A86A0E]",
  "Payment pending": "bg-[#FDEDE3] text-[#B4541A]",
  Won: "bg-[#E7F6EC] text-[#1F7A4A]",
  Deferred: "bg-surface-hover text-ink-3",
  Lost: "bg-[#FDECEC] text-[#C2383A]",
};
const PRIORITIES = ["High", "Medium", "Low"];
// Priority is about importance, not lateness, so it stays out of red/amber (those mean late or waiting).
const PRIORITY_DOT = { High: "bg-ink", Medium: "bg-ink-4", Low: "bg-line-heavy" };
// A priority someone set wins. Otherwise it comes from real signals (the old "temperature" column was "Cold" on every lead).
const autoPriority = (l) => {
  if (["Lost", "Deferred"].includes(l.stage) || l.tag === "Not responding") return "Low";
  if (["Consult booked", "Consult done", "Payment pending"].includes(l.stage) || l.needsReply) return "High";
  const now = Date.now();
  if (l.careKind === "P" && l.dueDate && l.dueDate - now <= 30 * DAY && now - l.dueDate <= 14 * DAY) return "High";
  if (l.careKind === "B" && l.babyDob && now - l.babyDob <= 30 * DAY) return "High";
  return "Medium";
};
const leadPriority = (l) => l.priority || autoPriority(l);
const fmtConsult = (d) => `${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}, ${fmtTime(d)}`;

// Starting key notes for the demo leads, written as a person would jot them down
const fmtShortDateY = (d) => d && d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
function seedKeyNotes(l) {
  const out = [];
  if (l.tag === "Price concern") out.push("Price-sensitive — show the per-night cost and a shorter first block");
  if (l.babies > 1) out.push("Twins — night help is the priority");
  if (l.deferNote) out.push(l.deferNote);
  if (l.careKind === "B" && l.services?.includes("Lactation support")) out.push("Struggling with feeding — mention lactation visits early");
  if (l.careKind === "P" && l.hospital) out.push(`Delivering at ${l.hospital}`);
  return out.slice(0, 3).map((text, i) => ({ id: `k${i}`, text }));
}

// Activity rows without names: neutral type icon + bold event + grey preview + short time
const ACT_ICON = {
  whatsapp: WhatsAppIcon, call: PhoneCall, consult: CalendarCheck, payment: IndianRupee, package: FileText, stage: ArrowRightLeft,
  created: UserPlus, note: StickyNote, followup: CalendarClock, file: Paperclip, service: HeartHandshake,
};
const shortRel = (at, now) => {
  const m = Math.max(0, Math.floor((now - at) / 60000));
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};
const shortWhen = (d) => `${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}, ${fmtTime(d).replace(":00", "")}`;
function describeEvent(ev) {
  const q = (t) => (t ? `“${t}”` : "");
  switch (ev.type) {
    case "whatsapp": {
      const msgs = ev.messages || [];
      const pdf = msgs.find((m) => m.kind === "pdf");
      if (pdf) return ["package", "Package sent", pdf.text];
      const last = msgs[msgs.length - 1];
      return ["whatsapp", last?.from === "lead" ? "WhatsApp received" : "WhatsApp sent", q(last?.text)];
    }
    case "unread": return ["whatsapp", "WhatsApp received", ev.reason];
    case "call": return [ev.label === "Consult" ? "consult" : "call", ev.label === "Consult" ? "Consult done" : `Call${ev.duration ? ` · ${ev.duration} min` : ""}`, [ev.outcome, ev.notes].filter(Boolean).join(" · ")];
    case "payment": return ["payment", ev.status === "paid" ? "Payment received" : ev.status === "opened" ? "Payment link opened" : "Payment link sent", [ev.amount ? fmtINR(ev.amount) : null, ev.note].filter(Boolean).join(" · ")];
    case "stage": return [/Consult/.test(ev.to) ? "consult" : "stage", ev.to === "Consult booked" ? "Consult booked" : ev.to === "Consult done" ? "Consult done" : "Stage changed", ev.to === "Consult booked" && ev.when ? `for ${shortWhen(ev.when)}` : `${ev.from} → ${ev.to}${ev.extra ? ` · ${ev.extra}` : ""}`];
    case "created": return ["created", "Lead created", ev.source ? `from ${ev.source}` : ""];
    case "note": return ["note", "Note added", ev.text];
    case "followup": return ["followup", ev.done ? "Follow-up done" : ev.snoozed ? "Follow-up moved" : "Follow-up set", ev.done ? [ev.outcome, ev.action].filter(Boolean).join(" · ") : ev.when ? `${fmtDay(ev.when)}, ${fmtTime(ev.when)}${ev.action ? ` · ${ev.action}` : ""}` : ""];
    case "file": return ["file", "File added", ev.name];
    case "service": return ["service", "Service sold", `${EXPERT[ev.expert]?.name || ""}${ev.pack > 1 ? ` · pack of ${ev.pack}` : ""}`];
    case "edit": return ["stage", "Details updated", ev.text || ev.field || ""];
    default: return null;
  }
}
function ActivityList({ events, now, limit, wrap }) {
  const rows = events.map((ev) => [ev, describeEvent(ev)]).filter(([, d]) => d).slice(0, limit || 999);
  if (!rows.length) return <div className="py-6 text-body text-ink-4">No activity yet</div>;
  return (
    <ul className="divide-y divide-line-subtle">
      {rows.map(([ev, [kind, title, preview]], i) => {
        const Icon = ACT_ICON[kind] || ArrowRightLeft;
        return (
          <li key={ev.id} className="cw-row-in flex items-start gap-3 py-2.5 min-w-0" style={{ animationDelay: `${Math.min(i, 7) * 40}ms` }}>
            <span className="mt-px h-[22px] w-[22px] shrink-0 rounded-md bg-surface-hover text-ink-3 flex items-center justify-center"><Icon className="h-3 w-3" strokeWidth={2} /></span>
            <div className={`min-w-0 flex-1 text-body leading-[22px] ${wrap ? "line-clamp-2" : "truncate"}`}>
              <span className="font-medium text-ink">{title}</span>
              {preview && <span className="text-ink-4"> {preview}</span>}
            </div>
            <span className="shrink-0 text-small leading-[22px] text-ink-4 tabular-nums">{shortRel(ev.at, now)}</span>
          </li>
        );
      })}
    </ul>
  );
}

const AUTO_HINT = "Worked out automatically from the dates on this lead";
const Lbl = ({ children, auto }) => (
  <div className="text-small text-ink-4">
    {children}
    {auto && <span title={typeof auto === "string" ? auto : AUTO_HINT} className="text-ink-4 cursor-help"> · auto</span>}
  </div>
);
const OvCard = ({ title, right, children, className = "", style, delay = 0 }) => (
  <section className={`cw-rise rounded-xl border border-line-control bg-white p-4 transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-raise ${className}`} style={{ animationDelay: `${delay}ms`, ...style }}>
    <div className="flex items-center mb-3 min-h-[24px]">
      <h2 className="text-body-lg font-semibold text-ink">{title}</h2>
      {right && <div className="ml-auto">{right}</div>}
    </div>
    {children}
  </section>
);
const Val = ({ children }) => <div className="mt-0.5 text-body-lg font-medium text-ink break-words">{children === null || children === undefined || children === "" ? <span className="font-normal text-ink-faint">—</span> : children}</div>;
const editInput = "w-full h-8 rounded-md border border-line-control bg-white px-2 text-body outline-none focus:border-line-heavy";

// A card of label/value pairs with a pencil that turns it into a small form
function EditCard({ title, fields, onSave, top, bottom, delay = 0, validate, className = "" }) {
  const [draft, setDraft] = useState(null);
  const editing = !!draft;
  const errors = editing && validate ? validate(draft) : {};
  const hasErrors = Object.values(errors).some(Boolean);
  const start = () => setDraft(Object.fromEntries(fields.filter((f) => f.edit).map((f) => [f.key, f.edit.value])));
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const renderEdit = (f) => {
    const e = f.edit;
    const v = draft[f.key];
    if (e.type === "select")
      return (
        <select value={v ?? ""} onChange={(x) => set(f.key, x.target.value)} className={editInput}>
          {e.allowEmpty && <option value="">—</option>}
          {e.options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>))}
        </select>
      );
    if (e.type === "multi")
      return (
        <div className="flex flex-wrap gap-1.5">
          {e.options.map((o) => {
            const on = (v || []).includes(o);
            return (
              <button key={o} type="button" onClick={() => set(f.key, on ? v.filter((x) => x !== o) : [...(v || []), o])} className={`h-7 rounded-md border px-2 text-small inline-flex items-center gap-1 transition-colors duration-150 ${on ? "border-ink bg-surface-hover text-ink" : "border-line-control text-ink-3 hover:border-line-strong"}`}>
                {on && <Check className="h-3 w-3" />}{o}
              </button>
            );
          })}
        </div>
      );
    return <input type={e.type} value={v ?? ""} onChange={(x) => set(f.key, x.target.value)} aria-invalid={!!errors[f.key]} className={`${editInput} tabular-nums ${errors[f.key] ? "border-red-300 focus:border-red-400" : ""}`} />;
  };
  return (
    <OvCard
      title={title}
      delay={delay}
      className={className}
      right={
        editing ? (
          <div className="flex items-center gap-1.5">
            <button onClick={() => setDraft(null)} className="h-7 rounded-md px-2 text-small text-ink-3 hover:bg-surface-hover">Cancel</button>
            <button disabled={hasErrors} onClick={() => { onSave(draft); setDraft(null); }} className={btn("primary", "sm")}>Save</button>
          </div>
        ) : (
          <button onClick={start} aria-label={`Edit ${title.toLowerCase()}`} className="h-7 w-7 rounded-md flex items-center justify-center text-ink-4 hover:bg-surface-hover hover:text-ink"><Pencil className="h-3.5 w-3.5" /></button>
        )
      }
    >
      {top}
      <div className="grid grid-cols-2 gap-x-6 gap-y-3.5">
        {fields.map((f, fi) => {
          const showEdit = editing && f.edit;
          return (
            <div key={f.key} className={`cw-field-in min-w-0 ${f.full ? `col-span-2 ${f.divider ? "pt-3.5 border-t border-line-subtle" : ""}` : ""}`} style={{ animationDelay: `${delay + 80}ms` }}>
              <Lbl auto={f.auto && !showEdit}>{showEdit && f.editLabel ? f.editLabel : f.label}</Lbl>
              {showEdit ? (
                <div className="mt-1">
                  {renderEdit(f)}
                  {errors[f.key] && <div role="alert" className="mt-1 text-small text-red-700">{errors[f.key]}</div>}
                </div>
              ) : (
                <Val>{f.view}</Val>
              )}
            </div>
          );
        })}
      </div>
      {bottom}
    </OvCard>
  );
}

function KeyNotes({ notes, onChange, compact, addSignal, hideAdd, divided }) {
  const [editing, setEditing] = useState(null); // id | "new"
  const [draft, setDraft] = useState("");
  useEffect(() => {
    if (addSignal) { setEditing("new"); setDraft(""); }
  }, [addSignal]);
  const save = () => {
    const t = draft.trim();
    if (editing === "new") { if (t) onChange([...notes, { id: uid(), text: t }]); }
    else if (t) onChange(notes.map((n) => (n.id === editing ? { ...n, text: t } : n)));
    setEditing(null);
    setDraft("");
  };
  const input = (
    <input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") { setEditing(null); setDraft(""); } }}
      placeholder="Type a note and press Enter"
      className="w-full h-8 rounded-md border border-line-strong px-2.5 text-body outline-none focus:border-line-heavy"
    />
  );
  return (
    <div>
      <ul className={divided ? "divide-y divide-line-subtle" : "space-y-0.5"}>
        {notes.map((n) => (
          <li key={n.id} className={`group flex items-start gap-2.5 rounded-md px-1.5 -mx-1.5 hover:bg-surface-subtle ${divided ? "py-2" : "py-1.5"}`}>
            {editing === n.id ? input : (
              <>
                <span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-ink-4" />
                <span className="min-w-0 flex-1 text-body-lg leading-[20px] font-medium text-ink">{n.text}</span>
                <span className="shrink-0 flex items-center opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 transition-opacity duration-150">
                  <button onClick={() => { setEditing(n.id); setDraft(n.text); }} aria-label="Edit note" className="h-6 w-6 rounded flex items-center justify-center text-ink-4 hover:bg-surface-active hover:text-ink"><Pencil className="h-3 w-3" /></button>
                  <button onClick={() => onChange(notes.filter((x) => x.id !== n.id))} aria-label="Delete note" className="h-6 w-6 rounded flex items-center justify-center text-ink-4 hover:bg-red-50 hover:text-red-700"><Trash2 className="h-3 w-3" /></button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
      {editing === "new" ? <div className="mt-1.5">{input}</div> : !notes.length && !compact && <div className="text-body text-ink-4">No key notes yet</div>}
      {editing !== "new" && !hideAdd && (
        <button onClick={() => { setEditing("new"); setDraft(""); }} className="mt-1.5 text-small font-medium hover:underline underline-offset-2" style={{ color: ACCENT }}>+ Add</button>
      )}
    </div>
  );
}

const SHIFT_OPTIONS = [["Day|8", "Day · 8 hrs"], ["Day|10", "Day · 10 hrs"], ["Day|12", "Day · 12 hrs"], ["Night|10", "Night · 10 hrs"], ["Night|12", "Night · 12 hrs"], ["24 hrs|24", "24 hrs"]];
const dateInput = (d) => (d ? toLocalInput(d).slice(0, 10) : "");
const fromDateInput = (s) => (s ? new Date(`${s}T00:00:00`) : null);

// The family's journey on one line: pregnancy or birth → care start → care end, with today marked.
function careTimeline(l, now) {
  const born = l.careKind === "B";
  const anchor = born ? l.babyDob : l.dueDate;
  if (!anchor) return null;
  const start = born ? anchor : new Date(anchor - 16 * 7 * DAY);
  const careS = l.careStart || null;
  const careE = l.careEnd || null;
  const end = new Date(Math.max(careE ? +careE + 5 * DAY : 0, +anchor + (born ? 10 : 6) * 7 * DAY, +now + 7 * DAY));
  const span = end - start;
  const pct = (d) => Math.min(100, Math.max(0, ((d - start) / span) * 100));
  return { born, anchor, start, end, careS, careE, pct, today: pct(now), anchorAt: pct(anchor), inCare: careS && careE && now >= careS && now <= careE };
}
function CareTimeline({ lead, now, compact }) {
  const t = careTimeline(lead, now);
  if (!t) return null;
  const fmt = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const weeks = (careStage(lead, now).split(" · ")[1] || "—");
  const title = `${t.born ? `Born ${fmt(t.anchor)}` : `Due ${fmt(t.anchor)}`}${t.careS && t.careE ? ` · care ${fmt(t.careS)} – ${fmt(t.careE)}` : " · care dates not set"}`;
  const bar = (
    <div className={`relative ${compact ? "h-1" : "h-1.5"} rounded-full bg-surface-active`} role="img" aria-label={`Care timeline: ${title}`}>
      {t.careS && t.careE && (
        <span className="absolute inset-y-0 rounded-full bg-line-heavy" style={{ left: `${t.pct(t.careS)}%`, width: `${Math.max(2, t.pct(t.careE) - t.pct(t.careS))}%` }} />
      )}
      <span className="absolute inset-y-0 rounded-l-full bg-line-control" style={{ left: 0, width: `${t.today}%` }} />
      {!compact && <span className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-line-heavy" style={{ left: `${t.anchorAt}%` }} />}
      <span className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-white ${compact ? "h-2 w-2" : "h-2.5 w-2.5"}`} style={{ left: `${t.today}%` }} />
    </div>
  );
  if (compact) return <div className="mt-3" title={title}>{bar}</div>;
  return (
    <div className="mb-4">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <span className="text-small text-ink-4">Care timeline</span>
        <span className="text-small text-ink-3 tabular-nums">{t.inCare ? "In care now" : t.born ? `Baby ${babyAge(lead, now) || "—"}` : `Week ${String(weeks || "—").replace("w", "")}`}</span>
      </div>
      {bar}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-3 tabular-nums">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ink" />Today</span>
        <span className="inline-flex items-center gap-1.5">{!t.born && <span className="h-2.5 w-px bg-line-heavy" />}{t.born ? `Born ${fmt(t.anchor)}` : `Due ${fmt(t.anchor)}`}</span>
        {t.careS && t.careE ? (
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-line-heavy" />Care {fmt(t.careS)} – {fmt(t.careE)}</span>
        ) : (
          <span className="text-ink-4">Care dates not set</span>
        )}
      </div>
    </div>
  );
}

function CallsTab({ calls, now, onLog }) {
  const [form, setForm] = useState(null);
  return (
    <div className="cw-fade-in max-w-[820px]">
      <div className="flex items-center mb-3">
        <span className="text-body text-ink-4">{calls.length ? `${calls.length} call${calls.length > 1 ? "s" : ""}` : "No calls yet"}</span>
        {!form && <button onClick={() => setForm({ duration: "5", outcome: "Interested", notes: "" })} className="ml-auto h-8 rounded-md border border-line-control px-2.5 inline-flex items-center gap-1.5 text-small text-ink-2 hover:bg-surface-subtle"><Plus className="h-3.5 w-3.5" /> Log call</button>}
      </div>
      {form && (
        <div className="mb-4 rounded-xl border border-line-control p-3.5 space-y-3">
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <label className="text-small text-ink-4">Minutes<input type="number" min={0} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} className={`${editInput} mt-1`} /></label>
            <label className="text-small text-ink-4">Outcome<select value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })} className={`${editInput} mt-1`}>{OUTCOMES.map((o) => <option key={o}>{o}</option>)}</select></label>
          </div>
          <textarea rows={3} autoFocus value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="What was discussed?" className="w-full resize-none rounded-md border border-line-control px-2.5 py-2 text-body outline-none focus:border-line-heavy" />
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setForm(null)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={() => { onLog({ duration: +form.duration || 0, outcome: form.outcome, notes: form.notes.trim() }); setForm(null); }}>Log call</PrimaryButton>
          </div>
        </div>
      )}
      <ul className="divide-y divide-line-subtle border-t border-line-subtle">
        {calls.map((c) => (
          <li key={c.id} className="py-3 flex gap-3">
            <span className="mt-px h-[22px] w-[22px] shrink-0 rounded-md bg-surface-hover text-ink-3 flex items-center justify-center">{c.label === "Consult" ? <CalendarCheck className="h-3 w-3" /> : <PhoneCall className="h-3 w-3" />}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-body">
                <span className="font-medium text-ink">{c.label === "Consult" ? "Consultation" : "Call"}</span>
                <span className="text-ink-4 tabular-nums">{c.duration ? `${c.duration} min` : "No answer"}</span>
                {c.outcome && <Tag label={c.outcome} className="text-small" />}
                <span className="ml-auto text-small text-ink-4 tabular-nums">{fmtDay(c.at)}, {fmtTime(c.at)}</span>
              </div>
              {c.notes && <div className="mt-1 text-body leading-relaxed text-ink-2">{c.notes}</div>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FollowUpsTab({ items, now, onAdd, onDone }) {
  const [form, setForm] = useState(null);
  const [doneMenu, setDoneMenu] = useState(null);
  const open = items.filter((f) => f.status === "open").sort((a, b) => a.due - b.due);
  const done = items.filter((f) => f.status === "done").sort((a, b) => b.completedAt - a.completedAt);
  const row = (f) => {
    const g = fuGroup(f, now);
    const d = fuDueLabel(f, now, g);
    const when = f.status === "done" ? `${fmtDay(f.completedAt)}, ${fmtTime(f.completedAt)}` : g === "today" || g === "overdue" ? d.text : `${fmtDay(f.due)}, ${fmtTime(f.due)}`;
    return (
      <li key={f.id} className="group h-11 flex items-center gap-3 text-body">
        <FuTypeIcon type={f.type} size="sm" />
        <span className={`min-w-0 flex-1 truncate ${f.status === "done" ? "text-ink-4" : "text-ink"}`}>{f.action}</span>
        {f.status === "done" && f.outcome && <Tag label={f.outcome} className="text-small" />}
        <span className={`shrink-0 text-small tabular-nums ${f.status === "open" && d.late ? "text-red-700" : "text-ink-4"}`}>{f.status === "open" && g === "today" ? `Today, ${when}` : when}</span>
        {f.status === "open" && (
          <button onClick={(e) => setDoneMenu({ id: f.id, anchor: e.currentTarget })} className="h-7 rounded-md border border-line-control px-2 inline-flex items-center gap-1 text-small text-ink-2 hover:bg-surface-subtle"><Check className="h-3 w-3" /> Done</button>
        )}
      </li>
    );
  };
  return (
    <div className="cw-fade-in max-w-[820px]">
      <div className="flex items-center mb-2">
        <span className="text-body text-ink-4">{open.length} open</span>
        {!form && <button onClick={() => setForm({ type: "Call", when: toLocalInput(atTen(1)), action: "" })} className="ml-auto h-8 rounded-md border border-line-control px-2.5 inline-flex items-center gap-1.5 text-small text-ink-2 hover:bg-surface-subtle"><Plus className="h-3.5 w-3.5" /> New follow-up</button>}
      </div>
      {form && (
        <div className="mb-4 rounded-xl border border-line-control p-3.5 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {FU_TYPES.map((t) => (
              <button key={t} type="button" onClick={() => setForm({ ...form, type: t })} className={`h-7 rounded-md border px-2.5 text-small inline-flex items-center gap-1.5 ${form.type === t ? "border-ink bg-surface-hover" : "border-line-control text-ink-3"}`}><span className={`h-1.5 w-1.5 rounded-full ${FU_TYPE_COLOR[t].dot}`} />{t}</button>
            ))}
          </div>
          <div className="grid grid-cols-[200px_1fr] gap-3">
            <input type="datetime-local" value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} className={`${editInput} tabular-nums`} />
            <input autoFocus value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })} placeholder="What should happen?" className={editInput} />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton onClick={() => setForm(null)}>Cancel</SecondaryButton>
            <PrimaryButton disabled={!form.when} onClick={() => { onAdd({ type: form.type, due: new Date(form.when), action: form.action.trim() || `${form.type} follow-up` }); setForm(null); }}>Create follow-up</PrimaryButton>
          </div>
        </div>
      )}
      {open.length > 0 && <ul className="divide-y divide-line-subtle border-t border-line-subtle">{open.map(row)}</ul>}
      {!open.length && !form && <div className="py-6 text-body text-ink-4 border-t border-line-subtle">Nothing scheduled</div>}
      {done.length > 0 && (
        <>
          <div className="mt-7 mb-1 text-small font-medium text-ink-4">Completed</div>
          <ul className="divide-y divide-line-subtle border-t border-line-subtle">{done.map(row)}</ul>
        </>
      )}
      {doneMenu && (
        <FixedMenu anchor={doneMenu.anchor} onClose={() => setDoneMenu(null)} width={220} align="right">
          <MenuHeading>What happened?</MenuHeading>
          {OUTCOMES.map((o) => (
            <MenuItem key={o} onClick={() => { onDone(doneMenu.id, o); setDoneMenu(null); }}>
              <span className={`h-1.5 w-1.5 rounded-full ${TAG_DOTS[o] || "bg-line-heavy"}`} />
              <span className="flex-1">{o}</span>
            </MenuItem>
          ))}
        </FixedMenu>
      )}
    </div>
  );
}

function LeadRecordSimple({ lead, now, timeline, onBack, onUpdate, onEvent, showToast, dismissToast, onRequestStage, crumbRoot = "Leads", initialTab, onSell, consults = [], onDelete, followups = [], setFollowups, nav }) {
  const actions = useRecordActions({ lead, timeline, onUpdate, onEvent, showToast, dismissToast, onRequestStage });
  const isCustomer = lead.stage === "Won";
  const [tab, setTab] = useState(initialTab || "overview");
  const [menu, setMenu] = useState(null); // { type, anchor, outcome? }
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dealOpen, setDealOpen] = useState(false);
  const [note, setNote] = useState("");
  const [addNote, setAddNote] = useState(0);
  const fileRef = useRef(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const born = lead.careKind === "B";
  const keyNotes = lead.keyNotes || seedKeyNotes(lead);
  const setKeyNotes = (list) => onUpdate(lead.id, { keyNotes: list });
  const sorted = [...timeline].sort((a, b) => b.at - a.at);
  const notes = sorted.filter((e) => e.type === "note");
  const files = sorted.filter((e) => e.type === "file");
  const calls = sorted.filter((e) => e.type === "call");
  const bookedFor = consults.filter((c) => c.leadId === lead.id && c.status === "scheduled").sort((a, b) => a.start - b.start)[0];
  const activity = sorted.map((e) => (e.type === "stage" && e.to === "Consult booked" && bookedFor && !e.when ? { ...e, when: bookedFor.start } : e));
  const myFus = followups.filter((f) => f.leadId === lead.id && f.status !== "leaving");
  const openFus = myFus.filter((f) => f.status === "open").length;
  const waCount = timeline.filter((e) => e.type === "whatsapp").reduce((s, e) => s + (e.messages?.length || 1), 0);
  const consult = consults.filter((c) => c.leadId === lead.id && c.status === "scheduled" && c.start > now - 30 * 60000).sort((a, b) => a.start - b.start)[0];
  const priority = leadPriority(lead);
  const edit = (patch, text) => actions.set(patch, { id: uid(), type: "edit", by: ME, at: new Date(), text });

  const tabs = [
    ["overview", "Overview"],
    ["whatsapp", "WhatsApp", waCount],
    ["calls", "Calls", calls.length],
    ["activity", "Activity", sorted.length],
    ["followups", "Follow-ups", openFus],
    ...(isCustomer ? [["services", SELL_EXPERTS ? "Services" : "Care plan", SELL_EXPERTS ? liveSessions(lead).length : null]] : []),
    ["notes", "Notes", notes.length + keyNotes.length],
    ["files", "Files", files.length],
  ];
  const tabRefs = useRef({});
  const [ind, setInd] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const el = tabRefs.current[tab];
    if (el) setInd({ left: el.offsetLeft, width: el.offsetWidth });
  }, [tab, tabs.length]);

  /* ----- Keyboard: same keys as My day (J/K move, W WhatsApp, S snooze, E done, Esc back) ----- */
  const snoozeRef = useRef(null);
  const doneRef = useRef(null);
  useEffect(() => {
    const k = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || menu) return;
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      const key = e.key.toLowerCase();
      if (key === "j" && nav?.next) nav.next();
      else if (key === "k" && nav?.prev) nav.prev();
      else if (key === "w") setTab("whatsapp");
      else if (key === "s" && snoozeRef.current) setMenu({ type: "snooze", anchor: snoozeRef.current });
      else if (key === "e" && doneRef.current) setMenu({ type: "done", anchor: doneRef.current });
      else if (e.key === "Escape") onBack();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  /* ----- Next action ----- */
  const unread = lead.needsReply;
  const unreadEv = sorted.find((e) => e.type === "unread");
  const actionText = unread
    ? /price|cost|how much/i.test(unreadEv?.reason || "") || lead.tag === "Price concern" ? "Reply to price question on WhatsApp" : "Reply on WhatsApp"
    : lead.nextAction || NEXT_ACTION_BY_STAGE[lead.stage] || null;
  let due = null;
  if (unread) {
    const mins = Math.max(1, Math.round((now - lead.lastActivity.at) / 60000));
    due = { tone: "amber", text: `Waiting ${mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} hr`} · due now` };
  } else if (lead.nextFollowUp) {
    const d = dayDiff(lead.nextFollowUp, now);
    due =
      d < 0 ? { tone: "red", text: `Overdue · ${-d} day${d === -1 ? "" : "s"}` }
      : lead.nextFollowUp <= now ? { tone: "amber", text: `Due now · ${fmtTime(lead.nextFollowUp)}` }
      : d === 0 ? { tone: "amber", text: `Due today, ${fmtTime(lead.nextFollowUp)}` }
      : { tone: "grey", text: `${d === 1 ? "Tomorrow" : fmtDay(lead.nextFollowUp)}, ${fmtTime(lead.nextFollowUp)}` };
  }
  const tone = {
    red: ["border-red-200 bg-red-50", "text-red-700", "text-red-700/80"],
    amber: ["border-amber-200 bg-amber-50", "text-amber-800", "text-amber-800"],
    grey: ["border-line-control bg-surface-subtle", "text-ink", "text-ink-4"],
  }[due?.tone || "grey"];
  const primary = unread || /whatsapp|reply/i.test(actionText || "")
    ? { label: "Reply", Icon: MessageCircle, run: () => setTab("whatsapp") }
    : lead.stage === "Payment pending" || /link/i.test(actionText || "")
      ? { label: "Send link", Icon: Send, run: () => { openWhatsApp(lead.phone); actions.setPayment("Link sent"); showToast("WhatsApp opened · paste the payment link. Marked as link sent"); } }
      : { label: "WhatsApp", Icon: MessageCircle, run: () => setTab("whatsapp") };
  const ActionIcon = primary.Icon;
  const snoozeTo = (k) => {
    const d = new Date();
    if (k === "later") d.setHours(d.getHours() + 3, 0, 0, 0);
    else { d.setDate(d.getDate() + (k === "tomorrow" ? 1 : k === "3days" ? 3 : 7)); d.setHours(10, 0, 0, 0); }
    actions.snooze(workHours(d));
    closeMenu();
  };
  const addFollowup = ({ type, due: when, action }) => {
    actions.setFollowUp(when, action);
    setFollowups?.((fs) => [...fs, { id: uid(), leadId: lead.id, type, action, due: when, owner: ME, status: "open", createdAt: new Date() }]);
  };
  const nextAfter = (days) => {
    if (days == null) { onUpdate(lead.id, { nextFollowUp: null, needsReply: false }); showToast(`Marked as ${menu.outcome} · no follow-up`); closeMenu(); return; }
    const d = new Date(); d.setDate(d.getDate() + days); d.setHours(10, 0, 0, 0);
    addFollowup({ type: "Call", due: d, action: NEXT_ACTION_BY_STAGE[lead.stage] || "Follow-up call" });
    closeMenu();
  };
  // "Done" in the header completes the lead's earliest open task (it used to only tag the lead)
  const closeOpenTask = (outcome) => {
    const open = followups.filter((x) => x.leadId === lead.id && x.status === "open").sort((a, b) => a.due - b.due)[0];
    if (open) setFollowups?.((fs) => fs.map((x) => (x.id === open.id ? { ...x, status: "done", completedAt: new Date(), completedBy: ME, outcome } : x)));
  };
  const fuDone = (id, outcome) => {
    const f = followups.find((x) => x.id === id);
    setFollowups?.((fs) => fs.map((x) => (x.id === id ? { ...x, status: "done", completedAt: new Date(), completedBy: ME, outcome } : x)));
    onEvent(lead.id, { id: uid(), type: "followup", done: true, by: ME, at: new Date(), outcome, action: f?.action });
    onUpdate(lead.id, { tag: outcome });
    showToast(`Follow-up marked as ${outcome}`);
  };

  const shift = lead.shiftType ? (lead.shiftType === "24 hrs" ? "24 hrs" : `${lead.shiftType} · ${lead.shiftHours} hrs`) : null;
  const value = packageValue(lead);
  const quoted = lead.quoted ?? value;
  const la = lead.lastActivity;
  const lastInteraction = la.none ? null : `${la.type} · ${shortRel(la.at, now)}`;
  const careWeeks = careLabel(lead, now);
  const consultLine = consult ? `Consult ${fmtConsult(consult.start)}` : null;
  const days = serviceDays(lead);

  /* ----- Overview cards ----- */
  const customerFields = [
    { key: "care", label: "Care stage", view: lead.careUnknown ? "Not known yet" : careWeeks, edit: { type: "select", value: lead.careUnknown ? "" : born ? "Baby born" : "Pregnancy", options: ["Pregnancy", "Baby born"], allowEmpty: lead.careUnknown } },
    born
      ? { key: "babyDob", label: "Baby born", view: fmtShortDateY(lead.babyDob), edit: { type: "date", value: dateInput(lead.babyDob) } }
      : { key: "dueDate", label: "Due date", view: fmtShortDateY(lead.dueDate), edit: { type: "date", value: dateInput(lead.dueDate) } },
    { key: "hospital", label: "Hospital", view: lead.hospital, edit: { type: "select", value: lead.hospital || "", options: HOSPITALS, allowEmpty: true } },
    { key: "babies", label: "Babies", view: lead.babies > 1 ? `${lead.babies} (twins)` : lead.babies, edit: { type: "select", value: String(lead.babies), options: ["1", "2", "3"] } },
    { key: "phone", label: "Phone", view: <span className="tabular-nums whitespace-nowrap">{lead.phone}</span>, edit: { type: "tel", value: lead.phone } },
    { key: "zone", label: "Zone", view: lead.zone, edit: { type: "select", value: lead.zone || "", options: ZONES, allowEmpty: true } },
    ...(born
      ? [
          { key: "birthW", label: "Birth weight", view: lead.birthWeights?.length ? `${fmtKg(lead.birthWeights)} kg` : null },
          { key: "currentW", label: "Current weight", view: lead.currentWeights?.length ? `${fmtKg(lead.currentWeights)} kg` : null },
        ]
      : []),
    { key: "address", label: "Address", full: true, divider: true, view: lead.address, edit: { type: "text", value: lead.address || "" } },
  ];
  const validateCustomer = (d) => {
    const ph = mobileDigits(d.phone);
    const raw = born ? d.babyDob : d.dueDate;
    const date = fromDateInput(raw);
    const changed = !!raw && raw !== dateInput(born ? lead.babyDob : lead.dueDate);
    const today = startOfDay(new Date());
    return {
      phone: /^[6-9]\d{9}$/.test(ph) ? null : "Enter a 10-digit mobile number starting with 6–9.",
      dueDate: !born && changed && (!date || date < new Date(+today - 14 * DAY) || date > new Date(+today + 42 * 7 * DAY)) ? "Due date should be between 2 weeks ago and 42 weeks from today." : null,
      babyDob: born && changed && (!date || date > today || date < new Date(+today - 365 * DAY)) ? "Birth date can't be in the future or over a year ago." : null,
    };
  };
  const saveCustomer = (d) => {
    const ph = mobileDigits(d.phone);
    const patch = { hospital: d.hospital || null, babies: +d.babies, phone: ph, zone: d.zone || null, address: d.address.trim() || null };
    if (d.care) Object.assign(patch, { careKind: d.care === "Baby born" ? "B" : "P", careUnknown: false });
    if (born) patch.babyDob = fromDateInput(d.babyDob) || lead.babyDob;
    else patch.dueDate = fromDateInput(d.dueDate) || lead.dueDate;
    edit(patch, born ? "Customer and baby details" : "Customer and pregnancy details");
    showToast("Details saved");
  };
  const careFields = [
    { key: "package", label: "Package", view: lead.package || "Not decided", edit: { type: "select", value: lead.package || "", options: PACKAGE_OPTIONS, allowEmpty: true } },
    { key: "shift", label: "Shift", view: shift, edit: { type: "select", value: lead.shiftType ? `${lead.shiftType}|${lead.shiftHours}` : "", options: SHIFT_OPTIONS, allowEmpty: true } },
    { key: "careStart", label: "Care start", view: fmtShortDateY(lead.careStart), edit: { type: "date", value: dateInput(lead.careStart) } },
    { key: "careEnd", label: "Care end", view: fmtShortDateY(lead.careEnd), edit: { type: "date", value: dateInput(lead.careEnd) } },
    { key: "duration", label: "Duration", auto: true, view: days ? `${days} days` : null },
    { key: "value", label: "Package value", view: value ? fmtINR(value) : null },
    { key: "services", label: "Required services", full: true, divider: true, view: lead.services?.join(", "), edit: { type: "multi", value: lead.services || [], options: SERVICES } },
    born
      ? { key: "programs", label: "Postnatal program", full: true, view: lead.programs?.join(", "), edit: { type: "multi", value: lead.programs || [], options: POSTNATAL_PROGRAMS } }
      : { key: "prenatalPrograms", label: "Prenatal program", full: true, view: lead.prenatalPrograms?.join(", "), edit: { type: "multi", value: lead.prenatalPrograms || [], options: PRENATAL_PROGRAMS } },
  ];
  const validateCare = (d) => ({
    careEnd: d.careStart && d.careEnd && fromDateInput(d.careEnd) <= fromDateInput(d.careStart) ? "Care end must be after care start." : d.careEnd && !d.careStart ? "Add a care start date first." : null,
  });
  const saveCare = (d) => {
    const [st, sh] = d.shift ? d.shift.split("|") : [null, null];
    edit({ package: d.package || null, shiftType: st, shiftHours: sh ? +sh : null, careStart: fromDateInput(d.careStart), careEnd: fromDateInput(d.careEnd), services: d.services, ...(born ? { programs: d.programs || [] } : { prenatalPrograms: d.prenatalPrograms || [] }) }, "Care requirements");
    showToast("Care requirements saved");
  };
  const payFields = [
    { key: "quoted", label: "Quoted", view: quoted ? fmtINR(quoted) : null, edit: { type: "number", value: quoted || "" } },
    { key: "paymentStatus", label: "Payment", view: <span className="inline-flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${PAYMENT_DOT[lead.paymentStatus] || "bg-line-heavy"}`} />{lead.paymentStatus}</span>, edit: { type: "select", value: lead.paymentStatus, options: PAYMENT_STATUSES } },
    { key: "amountPaid", label: "Amount paid", view: fmtINR(lead.amountPaid || 0), edit: { type: "number", value: lead.amountPaid || 0 } },
    { key: "bookingStatus", label: "Care booking", view: lead.bookingStatus, edit: { type: "select", value: lead.bookingStatus, options: BOOKING_STATUSES } },
  ];
  const validatePay = (d) => ({
    quoted: d.quoted !== "" && (+d.quoted < 0 || isNaN(+d.quoted)) ? "Enter an amount in rupees." : null,
    amountPaid: +d.amountPaid < 0 || isNaN(+d.amountPaid) ? "Enter an amount in rupees." : d.quoted !== "" && +d.amountPaid > +d.quoted ? "Amount paid is more than the quote." : null,
  });
  const savePay = (d) => {
    edit({ quoted: d.quoted === "" ? null : +d.quoted, paymentStatus: d.paymentStatus, amountPaid: +d.amountPaid || 0, bookingStatus: d.bookingStatus }, "Consultation and payment");
    showToast("Payment details saved");
  };
  const consultBox = consult ? (
    <div className="mb-4 rounded-lg bg-surface-sidebar p-3 flex flex-wrap items-center gap-3">
      <CalendarDays className="h-4 w-4 shrink-0 text-ink-3" />
      <div className="min-w-[150px] flex-1">
        <div className="text-body-lg font-medium text-ink tabular-nums">{consult.start.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · {fmtTime(consult.start)}</div>
        <div className={`mt-0.5 inline-flex items-center gap-1.5 text-small ${consult.confirmed ? "text-emerald-700" : "text-amber-700"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${consult.confirmed ? "bg-emerald-500" : "bg-amber-500"}`} />{consult.confirmed ? "Confirmed" : "Not confirmed"} · {consult.mode === "Video" ? "Video" : "Phone"}
        </div>
      </div>
      <button
        onClick={() => { actions.sendWhatsApp(fillQuickReply(QUICK_REPLIES.find((r) => r.name === "Consult reminder")?.text || CONSULT_REMINDER, lead)); showToast("WhatsApp opened with the reminder · press send there"); }}
        className="h-8 rounded-md border border-line-control bg-white px-2.5 text-small text-ink-2 hover:bg-surface-subtle"
      >
        Send reminder
      </button>
      {consult.mode === "Video" && (
        <button onClick={() => openWhatsApp(lead.phone)} className="h-8 rounded-md border border-line-control bg-white px-3 text-small font-medium text-ink hover:bg-surface-subtle">Join</button>
      )}
    </div>
  ) : (
    <div className="mb-4 rounded-lg bg-surface-sidebar p-3 flex items-center gap-3 text-body text-ink-4">
      <CalendarDays className="h-4 w-4 shrink-0" /> No consultation booked
    </div>
  );

  return (
    <div className="flex flex-col h-[calc(100dvh-48px)] md:h-[100dvh] bg-white">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="px-5 md:px-8 pt-4 pb-16 max-w-[1180px]">
          <div className="flex items-center gap-3">
            <button onClick={() => onBack()} title="Back (Esc)" className="inline-flex items-center gap-1 text-small text-ink-4 hover:text-ink transition-colors duration-150">
              <ChevronLeft className="h-3.5 w-3.5" /> {crumbRoot}
            </button>
            {nav && (
              <div className="ml-auto flex items-center gap-1 text-small text-ink-4 tabular-nums">
                <span className="mr-1.5 hidden sm:inline">{nav.index + 1} of {nav.total}</span>
                <button onClick={nav.prev} disabled={!nav.prev} title="Previous lead (K)" aria-label="Previous lead" aria-keyshortcuts="K" className="h-7 rounded-md border border-line-control px-1.5 inline-flex items-center gap-1 hover:bg-surface-subtle disabled:opacity-35 disabled:cursor-not-allowed"><ChevronUp className="h-3.5 w-3.5" /><Kbd>K</Kbd></button>
                <button onClick={nav.next} disabled={!nav.next} title="Next lead (J)" aria-label="Next lead" aria-keyshortcuts="J" className="h-7 rounded-md border border-line-control px-1.5 inline-flex items-center gap-1 hover:bg-surface-subtle disabled:opacity-35 disabled:cursor-not-allowed"><ChevronDown className="h-3.5 w-3.5" /><Kbd>J</Kbd></button>
              </div>
            )}
          </div>

          {/* Header */}
          <div className="mt-3 flex flex-wrap items-start gap-x-3.5 gap-y-3">
            <span className="cw-avatar-in h-10 w-10 sm:h-12 sm:w-12 shrink-0 rounded-full bg-surface-active text-ink-2 text-title-sm font-medium flex items-center justify-center">
              {lead.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
            </span>
            <div className="cw-rise min-w-0 flex-1" style={{ animationDelay: "40ms" }}>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-title sm:text-title font-semibold tracking-[-0.01em] text-ink text-balance">{lead.name}</h1>
                <button onClick={(e) => setMenu(menu?.type === "stage" ? null : { type: "stage", anchor: e.currentTarget })} title="Change stage" className={`h-[22px] rounded-full px-2.5 text-small inline-flex items-center gap-1.5 hover:opacity-80 ${STAGE_PILL[lead.stage] || STAGE_PILL.New}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${STAGE_DOT[lead.stage] || "bg-stone-400"}`} />{lead.stage}<ChevronDown className="h-3 w-3 opacity-60" />
                </button>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-body text-ink-3 tabular-nums">
                {[lead.customerId, lead.phone, consultLine].filter(Boolean).map((t, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <span aria-hidden="true" className="text-ink-faint">·</span>}
                    <span className="whitespace-nowrap">{t}</span>
                  </React.Fragment>
                ))}
              </div>
            </div>
            <div className="cw-rise hidden sm:flex shrink-0 items-center gap-2" style={{ animationDelay: "90ms" }}>
              <button onClick={() => setTab("whatsapp")} title="WhatsApp (W)" aria-keyshortcuts="W" className="inline-flex flex-none justify-center h-8 rounded-md px-3 inline-flex items-center gap-1.5 text-small font-medium text-white bg-ink hover:bg-black"><WhatsAppIcon className="h-3.5 w-3.5" /> WhatsApp</button>
              <button onClick={(e) => setMenu(menu?.type === "more" ? null : { type: "more", anchor: e.currentTarget })} aria-label="More" className={`h-9 w-9 sm:h-8 sm:w-8 rounded-lg border border-line-control flex items-center justify-center text-ink-3 hover:bg-surface-subtle ${menu?.type === "more" ? "bg-surface-hover" : ""}`}><MoreHorizontal className="h-4 w-4" /></button>
            </div>
          </div>

          {/* Tabs */}
          <div className="cw-rise relative mt-5 -mx-5 px-5 sm:mx-0 sm:px-0 flex items-center gap-5 sm:gap-6 border-b border-line overflow-x-auto [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none]" style={{ animationDelay: "110ms" }}>
            {tabs.map(([id, label, count]) => (
              <button key={id} ref={(el) => (tabRefs.current[id] = el)} onClick={() => setTab(id)} className={`h-10 shrink-0 inline-flex items-center gap-1.5 text-body transition-colors duration-150 ${tab === id ? "text-ink font-medium" : "text-ink-4 hover:text-ink"}`}>
                {label}
                {count > 0 && <span className="text-small font-normal text-ink-4 tabular-nums">{count}</span>}
              </button>
            ))}
            <span className="absolute -bottom-px left-0 h-[2px] w-px rounded-full origin-left transition-transform duration-[250ms]" style={{ transform: `translateX(${ind.left}px) scaleX(${ind.width})`, backgroundColor: "#1F1F1F", transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }} />
          </div>

          <div key={tab} className="mt-5">
            {tab === "overview" && (
              <div className="space-y-4">
                {/* Next action */}
                {(actionText || due) && !["Won", "Lost"].includes(lead.stage) && (
                  <div className={`cw-rise rounded-xl border px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2.5 ${tone[0]}`} style={{ animationDelay: "60ms" }}>
                    <ActionIcon className={`h-4 w-4 shrink-0 ${tone[1]}`} />
                    <div className="min-w-0 flex-1">
                      <div className={`text-body-lg font-medium ${tone[1]}`}>{actionText || "Follow up"}</div>
                      {due && <div className={`mt-0.5 text-small tabular-nums ${tone[2]}`}>{due.text}</div>}
                    </div>
                    <div className="w-full sm:w-auto flex items-center gap-2">
                      <button onClick={primary.run} className="flex-1 sm:flex-none h-9 sm:h-8 rounded-md border border-black/10 bg-white px-3 text-small font-medium text-ink hover:bg-surface-subtle">{primary.label}</button>
                      <button ref={snoozeRef} onClick={(e) => setMenu({ type: "snooze", anchor: e.currentTarget })} title="Snooze (S)" aria-label="Snooze" aria-keyshortcuts="S" className="h-9 sm:h-8 min-w-9 sm:min-w-8 rounded-lg border border-black/10 bg-white px-2 inline-flex items-center justify-center gap-1.5 text-small text-ink-2 hover:bg-surface-subtle"><Clock className="h-3.5 w-3.5" /><span className="hidden md:inline">Snooze</span></button>
                      <button ref={doneRef} onClick={(e) => setMenu({ type: "done", anchor: e.currentTarget })} title="Done (E)" aria-label="Done" aria-keyshortcuts="E" className="h-9 sm:h-8 min-w-9 sm:min-w-8 rounded-lg border border-black/10 bg-white px-2 inline-flex items-center justify-center gap-1.5 text-small text-ink-2 hover:bg-surface-subtle"><Check className="h-3.5 w-3.5" /><span className="hidden md:inline">Done</span></button>
                    </div>
                  </div>
                )}

                {/* On a phone the two columns dissolve into one list, ordered by what you act on first */}
                <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start">
                  <div className="contents lg:block lg:space-y-4 lg:min-w-0">
                    <EditCard title={born ? "Customer and baby" : "Customer and pregnancy"} fields={customerFields} onSave={saveCustomer} validate={validateCustomer} delay={80} className="order-4 lg:order-none" />
                    <EditCard title="Care requirements" fields={careFields} onSave={saveCare} validate={validateCare} delay={160} className="order-5 lg:order-none" top={<CareTimeline lead={lead} now={now} />} />
                    <EditCard title="Consultation and payment" fields={payFields} onSave={savePay} validate={validatePay} top={consultBox} delay={240} className="order-2 lg:order-none" />
                  </div>
                  <div className="contents lg:block lg:space-y-4 lg:min-w-0">
                    <OvCard title="Key notes" delay={120} className="order-1 lg:order-none" right={<button onClick={() => setAddNote(Date.now())} className="h-7 rounded-md px-1.5 text-small text-ink-4 hover:bg-surface-hover hover:text-ink">+ Add</button>}>
                      <KeyNotes notes={keyNotes} onChange={setKeyNotes} addSignal={addNote} hideAdd divided />
                    </OvCard>
                    <OvCard title="Sales" delay={200} className="order-3 lg:order-none">
                      <div className="grid grid-cols-2 gap-x-6 gap-y-3.5">
                        <div>
                          <Lbl>Stage</Lbl>
                          <button onClick={(e) => setMenu({ type: "stage", anchor: e.currentTarget })} className="group mt-0.5 inline-flex items-center gap-1 text-body-lg font-medium text-ink">{lead.stage}<ChevronDown className="h-3.5 w-3.5 text-ink-4 opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 transition-opacity" /></button>
                        </div>
                        <div>
                          <Lbl>Priority</Lbl>
                          <button onClick={(e) => setMenu({ type: "priority", anchor: e.currentTarget })} className="group mt-0.5 inline-flex items-center gap-1.5 text-body-lg font-medium text-ink"><span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[priority]}`} />{priority}<ChevronDown className="h-3.5 w-3.5 text-ink-4 opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 transition-opacity" /></button>
                        </div>
                        <div><Lbl>Source</Lbl><Val>{lead.source}</Val></div>
                        <div><Lbl auto="Updated automatically from the latest call, message or payment">Last interaction</Lbl><Val>{lastInteraction}</Val></div>
                        <div>
                          <Lbl>Outcome tag</Lbl>
                          <button onClick={(e) => setMenu({ type: "tag", anchor: e.currentTarget })} className="group mt-0.5 inline-flex items-center gap-1.5 text-body-lg font-medium text-ink">{lead.tag ? <><span className={`h-1.5 w-1.5 rounded-full ${TAG_DOTS[lead.tag] || "bg-line-heavy"}`} />{lead.tag}</> : <span className="font-normal text-ink-faint">—</span>}<ChevronDown className="h-3.5 w-3.5 text-ink-4 opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 transition-opacity" /></button>
                        </div>
                        <div><Lbl>Next follow-up</Lbl><Val>{unread ? "Now" : lead.nextFollowUp ? `${fmtDay(lead.nextFollowUp)}, ${fmtTime(lead.nextFollowUp)}` : null}</Val></div>
                        <div><Lbl>Created</Lbl><Val>{fmtShortDateY(lead.createdAt)}</Val></div>
                        <div><Lbl>Customer ID</Lbl><Val><span className="tabular-nums">{lead.customerId}</span></Val></div>
                        {lead.stage === "Lost" && <div className="col-span-2"><Lbl>Lost reason</Lbl><Val>{lead.lostReason}</Val></div>}
                        {lead.stage === "Deferred" && <div className="col-span-2"><Lbl>Deferred until</Lbl><Val>{lead.deferredUntil ? `${fmtShortDateY(lead.deferredUntil)}${lead.deferNote ? ` · ${lead.deferNote}` : ""}` : null}</Val></div>}
                      </div>
                    </OvCard>
                    <OvCard title="Recent activity" delay={280} className="order-6 lg:order-none" right={<button onClick={() => setTab("activity")} className="text-small text-ink-4 hover:text-ink">View all</button>}>
                      <ActivityList events={activity} now={now} limit={5} wrap />
                    </OvCard>
                  </div>
                </div>
              </div>
            )}

            {tab === "calls" && <CallsTab calls={calls} now={now} onLog={actions.logCall} />}

            {tab === "followups" && <FollowUpsTab items={myFus} now={now} onAdd={(f) => { addFollowup(f); showToast(`Follow-up set for ${fmtDay(f.due)}, ${fmtTime(f.due)}`); }} onDone={fuDone} />}

            {tab === "services" && isCustomer && (
              <div className="cw-fade-in max-w-[900px]">
                <CustomerServices lead={lead} now={now} onUpdate={onUpdate} onEvent={onEvent} onSell={(e) => onSell?.(e)} showToast={showToast} />
              </div>
            )}

            {tab === "activity" && (
              <div className="max-w-[860px]"><ActivityList events={activity} now={now} wrap /></div>
            )}

            {tab === "whatsapp" && (
              <div className="cw-fade-in h-[560px] max-w-[860px] rounded-xl border border-line overflow-hidden">
                <WhatsAppConversation lead={lead} timeline={timeline} now={now} onSend={actions.sendWhatsApp} showToast={showToast} />
              </div>
            )}

            {tab === "notes" && (
              <div className="cw-fade-in max-w-[760px] space-y-8">
                <section>
                  <h3 className="text-body font-medium text-ink mb-2">Key notes</h3>
                  <KeyNotes notes={keyNotes} onChange={setKeyNotes} />
                </section>
                <section>
                  <h3 className="text-body font-medium text-ink mb-2">Call and visit notes</h3>
                  <div className="rounded-xl border border-line-control focus-within:border-line-heavy transition-colors">
                    <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Write a note about this lead…" className="w-full resize-none rounded-xl px-3.5 py-3 text-body outline-none placeholder:text-ink-placeholder" />
                    <div className="flex justify-end px-2 pb-2">
                      <PrimaryButton disabled={!note.trim()} onClick={() => { actions.addNote(note.trim()); setNote(""); showToast("Note added"); }}>Add note</PrimaryButton>
                    </div>
                  </div>
                  <div className="mt-4 divide-y divide-line-subtle">
                    {notes.map((n) => (
                      <div key={n.id} className="py-3.5">
                        <div className="text-body-lg text-ink whitespace-pre-wrap">{n.text}</div>
                        <div className="mt-1 text-small text-ink-4">{fmtRel(now - n.at)}</div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {tab === "files" && (
              <div className="cw-fade-in max-w-[760px]">
                <input ref={fileRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) actions.addFile(f); e.target.value = ""; }} />
                <button onClick={() => fileRef.current?.click()} className="w-full h-20 rounded-xl border border-dashed border-line-strong text-body text-ink-4 hover:border-line-heavy hover:text-ink inline-flex items-center justify-center gap-2 transition-colors"><Upload className="h-4 w-4" /> Upload a file</button>
                <div className="mt-4 divide-y divide-line-subtle">
                  {files.map((f) => (
                    <div key={f.id} className="py-3 flex items-center gap-3 text-body">
                      <span className="h-8 w-8 rounded-lg bg-surface-hover flex items-center justify-center"><FileText className="h-4 w-4 text-ink-3" /></span>
                      <span className="min-w-0 flex-1 truncate">{f.name}</span>
                      <span className="text-small text-ink-4">{fmtRel(now - f.at)}</span>
                    </div>
                  ))}
                  {!files.length && <div className="py-8 text-body text-ink-4">No files yet</div>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Phones: the main actions sit at the bottom, in thumb reach */}
      <div className="sm:hidden shrink-0 border-t border-line bg-white px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] flex items-center gap-2">
        <button onClick={() => setTab("whatsapp")} className="flex-1 h-11 rounded-md inline-flex items-center justify-center gap-1.5 text-body font-medium text-white bg-ink hover:bg-black"><WhatsAppIcon className="h-4 w-4" /> WhatsApp</button>
        <button onClick={(e) => setMenu(menu?.type === "more" ? null : { type: "more", anchor: e.currentTarget })} aria-label="More" className="h-11 w-11 shrink-0 rounded-md border border-line-control flex items-center justify-center text-ink-3"><MoreHorizontal className="h-4 w-4" /></button>
      </div>

      {menu && (
        <FixedMenu anchor={menu.anchor} onClose={closeMenu} width={menu.type === "done" ? 240 : 220} align={["more", "snooze", "done"].includes(menu.type) ? "right" : "left"}>
          {menu.type === "stage" &&
            STAGES.map((s) => (
              <MenuItem key={s.id} onClick={() => { closeMenu(); actions.changeStage(s.id); }}>
                <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                <span className="flex-1">{s.id}</span>
                {lead.stage === s.id && <Check className="h-3.5 w-3.5 text-ink-3" />}
              </MenuItem>
            ))}
          {menu.type === "priority" &&
            PRIORITIES.map((p) => (
              <MenuItem key={p} onClick={() => { closeMenu(); onUpdate(lead.id, { priority: p }); showToast(`Priority set to ${p}`); }}>
                <span className={`h-2 w-2 rounded-full ${PRIORITY_DOT[p]}`} />
                <span className="flex-1">{p}</span>
                {priority === p && <Check className="h-3.5 w-3.5 text-ink-3" />}
              </MenuItem>
            ))}
          {menu.type === "tag" &&
            OUTCOME_TAGS.filter((t) => !["Converted", "Lost", "Deferred"].includes(t)).map((t) => (
              <MenuItem key={t} onClick={() => { closeMenu(); edit({ tag: t }, `Outcome tag · ${t}`); showToast(`Tagged ${t}`); }}>
                <span className={`h-2 w-2 rounded-full ${TAG_DOTS[t] || "bg-line-heavy"}`} />
                <span className="flex-1">{t}</span>
                {lead.tag === t && <Check className="h-3.5 w-3.5 text-ink-3" />}
              </MenuItem>
            ))}
          {menu.type === "snooze" && (
            <>
              <MenuHeading>Snooze until</MenuHeading>
              {[["later", "Later today"], ["tomorrow", "Tomorrow, 10 am"], ["3days", "In 3 days"], ["week", "Next week"]].map(([k, l]) => (
                <MenuItem key={k} onClick={() => snoozeTo(k)}><span className="flex-1">{l}</span></MenuItem>
              ))}
            </>
          )}
          {menu.type === "done" && !menu.outcome && (
            <>
              <MenuHeading>What happened?</MenuHeading>
              {OUTCOMES.filter((o) => o !== "Converted").map((o) => (
                <MenuItem key={o} onClick={() => {
                  if (o === "Lost") { closeMenu(); return onRequestStage(lead.id, "Lost"); }
                  if (o === "Deferred") { closeMenu(); return onRequestStage(lead.id, "Deferred"); }
                  const needsNext = actions.done(o);
                  closeOpenTask(o);
                  if (needsNext) setMenu((m) => ({ ...m, outcome: o }));
                  else closeMenu();
                }}>
                  <span className={`h-1.5 w-1.5 rounded-full ${TAG_DOTS[o] || "bg-line-heavy"}`} />
                  <span className="flex-1">{o}</span>
                </MenuItem>
              ))}
            </>
          )}
          {menu.type === "done" && menu.outcome && (
            <>
              <MenuHeading>Next follow-up</MenuHeading>
              {[[1, "Tomorrow, 10 am"], [2, "In 2 days"], [7, "In a week"], [null, "No follow-up"]].map(([d, l]) => (
                <MenuItem key={l} onClick={() => nextAfter(d)}><span className="flex-1">{l}</span></MenuItem>
              ))}
            </>
          )}
          {menu.type === "more" && (
            <>
              <MenuItem onClick={() => { closeMenu(); onRequestStage(lead.id, "Lost"); }}><CircleX className="h-3.5 w-3.5 text-ink-4" /> Mark lost</MenuItem>
              <MenuItem onClick={() => { closeMenu(); onRequestStage(lead.id, "Deferred"); }}><PauseCircle className="h-3.5 w-3.5 text-ink-4" /> Defer</MenuItem>
              <MenuItem onClick={() => { closeMenu(); actions.copyPhone(); }}><Copy className="h-3.5 w-3.5 text-ink-4" /> Copy phone</MenuItem>
              {isCustomer && <MenuItem onClick={() => { closeMenu(); setDealOpen(true); }}><Plus className="h-3.5 w-3.5 text-ink-4" /> Record a deal</MenuItem>}
              <MenuSep />
              <MenuItem onClick={() => { closeMenu(); setConfirmDelete(true); }}><Trash2 className="h-3.5 w-3.5 text-red-500" /> <span className="text-red-700">Delete</span></MenuItem>
            </>
          )}
        </FixedMenu>
      )}
      {dealOpen && (
        <WonForm
          lead={lead}
          count={1}
          newDeal
          onCancel={() => setDealOpen(false)}
          onConfirm={(deal) => {
            // A renewal, an extension, or a customer whose first deal was never entered.
            // The new deal is added to the customer's totals, as on the server.
            recordWin(lead.id, deal);
            onUpdate(lead.id, {
              package: deal.package || lead.package,
              dealValue: (lead.dealValue || 0) + deal.dealValue,
              amountPaid: (lead.amountPaid || 0) + (deal.amountPaid || 0),
              paymentMethod: deal.paymentMethod || lead.paymentMethod || null,
            });
            onEvent?.(lead.id, { id: uid(), type: "edit", by: ME, at: new Date(), text: `Deal recorded · ${deal.package} · ${fmtINR(deal.dealValue)}${deal.amountPaid ? ` · ${fmtINR(deal.amountPaid)} received` : ""}` });
            setDealOpen(false);
            showToast(`Deal recorded for ${lead.name}`);
          }}
        />
      )}
      {confirmDelete && (
        <DeleteLeadModal
          lead={lead}
          followups={followups}
          consults={consults}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => { setConfirmDelete(false); onDelete?.(lead.id); }}
        />
      )}
    </div>
  );
}

function LeadRecord(props) {
  return <LeadRecordSimple {...props} />;
}

// Number that rolls up (or down) when it changes, as in the selection bar
function RollingNumber({ value }) {
  const [state, setState] = useState({ cur: value, prev: null, dir: "up", key: 0 });
  useEffect(() => {
    setState((s) => (s.cur === value ? s : { cur: value, prev: s.cur, dir: value > s.cur ? "up" : "down", key: s.key + 1 }));
  }, [value]);
  useEffect(() => {
    if (state.prev == null) return;
    const t = setTimeout(() => setState((s) => ({ ...s, prev: null })), 170);
    return () => clearTimeout(t);
  }, [state.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className="relative inline-flex overflow-hidden h-5 align-middle tabular-nums">
      <span key={`c${state.key}`} className={state.key ? `cw-roll-${state.dir}-in` : ""}>{state.cur}</span>
      {state.prev != null && <span key={`p${state.key}`} className={`absolute inset-0 cw-roll-${state.dir}-out`}>{state.prev}</span>}
    </span>
  );
}

// One-shot requests (open a record, apply a filter, open the new-lead form) are kept in App state.
// Leads remounts whenever you come back to it, so remember which ones were already applied.
const handledRequests = new Set();
const firstTime = (req) => {
  if (!req || handledRequests.has(req)) return false;
  handledRequests.add(req);
  return true;
};

function LeadsPage({ leads, setLeads, now, showToast, dismissToast, setToastRaised, timelines, setTimelines, recordRequest, filterRequest, viewRequest, viewRowMatch, onViewChange, onStateChange, onNewView, onSell, newLeadRequest, consults = [], followups = [], setFollowups, onBookConsult, onReturn }) {
  const [activeView, setActiveView] = useState(null);
  // Opened from another section (the inbox): Back goes there, not to the Leads list
  const [backTo, setBackTo] = useState(null); // { nav, label }
  const [tab, setTab] = useState("pregnancy");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({}); // field id -> [values]
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [groupBy, setGroupBy] = useState("none");
  // Shown columns per tab, from the Columns menu. Remembered on this device, so they survive a refresh.
  const [colsByKey, setColsByKey] = useState(() => {
    try {
      let saved = JSON.parse(localStorage.getItem(LEAD_COLS_KEY) || "null");
      if (!saved) {
        saved = JSON.parse(localStorage.getItem("cw-crm-lead-columns") || "{}");
        for (const k in saved) if (Array.isArray(saved[k]) && !saved[k].includes("created")) saved[k].splice(Math.max(saved[k].indexOf("phone") + 1, 0), 0, "created");
      }
      const out = { ...DEFAULT_COLS };
      Object.keys(DEFAULT_COLS).forEach((k) => {
        if (Array.isArray(saved[k])) out[k] = saved[k].filter((id) => COLUMN[id]);
      });
      return out;
    } catch {
      return DEFAULT_COLS;
    }
  });
  useEffect(() => {
    try { localStorage.setItem(LEAD_COLS_KEY, JSON.stringify(colsByKey)); } catch { /* private window: choices last until refresh */ }
  }, [colsByKey]);
  const colKey = colKeyFor(tab);
  const cols = colsByKey[colKey];
  const setCols = (fn) => setColsByKey((c) => ({ ...c, [colKey]: typeof fn === "function" ? fn(c[colKey]) : fn }));
  const availableCols = LEAD_COLUMNS.filter((c) => !(TAB_EXCLUDED_COLS[tab] || []).includes(c.id));
  const [selected, setSelected] = useState(() => new Set());
  const [panelId, setPanelId] = useState(null);
  const [menu, setMenu] = useState(null); // { type, anchor, leadId?, field? }
  const [pendingStage, setPendingStage] = useState(null); // { ids, stage }
  const [recordId, setRecordId] = useState(null);
  const [recordView, setRecordView] = useState("simple");
  useEffect(() => {
    if (firstTime(filterRequest)) {
      setTab("all");
      setRecordId(null);
      setActiveView(null);
      setFilters(filterRequest.filters);
    }
  }, [filterRequest]);
  // Saved view opened from the sidebar (view: null = plain Leads, clear everything)
  useEffect(() => {
    if (!viewRequest) return;
    const v = viewRequest.view;
    setRecordId(null);
    setQuery("");
    setSelected(new Set());
    setActiveView(v);
    setTab(v?.tab || "all");
    setFilters(v?.filters || {});
    setSort(v?.sort || DEFAULT_SORT);
  }, [viewRequest]);
  useEffect(() => {
    onViewChange?.(activeView?.id || null);
  }, [activeView]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    onStateChange?.({ tab, filters, viewId: activeView?.id || null });
  }, [tab, filters, activeView]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearView = () => {
    if (!activeView) return;
    if (activeView.sort) setSort(DEFAULT_SORT);
    if (activeView.custom) {
      setFilters({});
      setTab("pregnancy");
    }
    setActiveView(null);
  };
  useEffect(() => {
    if (firstTime(recordRequest)) {
      const rl = leads.find((x) => x.id === recordRequest.id);
      setTab(rl ? leadTab(rl) : "pregnancy");
      setRecordId(recordRequest.id);
      setBackTo(recordRequest.back || null);
    }
  }, [recordRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  // Timeline events, built lazily per lead and kept in App state
  const logEvent = (id, ev, transform) =>
    setTimelines((t) => {
      const lead = leads.find((l) => l.id === id);
      const cur = t[id] || (lead ? buildTimeline(lead) : []);
      const next = transform ? transform(cur) : [ev, ...cur];
      return { ...t, [id]: next };
    });
  const updateLead = (id, patch) => setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  // Lead rows dragged onto the Pregnancy / Baby born tab (all selected rows, if the dragged one is selected)
  const [dropTab, setDropTab] = useState(null);
  const moveCare = (id, toTab) => {
    if (!id) return;
    const ids = selected.has(id) ? [...selected] : [id];
    const kind = CARE_DROP[toTab];
    setLeads((prev) => prev.map((l) => (ids.includes(l.id) ? (kind === "?" ? { ...l, careUnknown: true } : { ...l, careKind: kind, careUnknown: false }) : l)));
    setSelected(new Set());
    const one = leads.find((l) => l.id === ids[0]);
    showToast(`${ids.length > 1 ? `${ids.length} leads` : one?.name || "Lead"} moved to ${LEAD_TABS.find((t) => t.id === toTab).label}`);
  };
  const openRecord = (id) => {
    setPanelId(null);
    setRecordId(id);
  };
  const [newOpen, setNewOpen] = useState(false);
  useEffect(() => {
    if (firstTime(newLeadRequest)) {
      setRecordId(null);
      setNewOpen(true);
    }
  }, [newLeadRequest]);

  useEffect(() => {
    setToastRaised(selected.size > 0);
    return () => setToastRaised(false);
  }, [selected.size, setToastRaised]);

  // Esc closes the panel (menus and modals handle their own Esc first)
  useEffect(() => {
    const k = (e) => {
      if (e.key !== "Escape" || menu || pendingStage || newOpen) return;
      if (panelId) setPanelId(null);
      else if (selected.size) setSelected(new Set());
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const openMenu = (type, e, extra = {}) => {
    e.stopPropagation();
    const anchor = e.currentTarget;
    setMenu((m) => (m && m.anchor === anchor ? null : { type, anchor, ...extra }));
  };
  const closeMenu = useCallback(() => setMenu(null), []);

  /* ----- mutations with undo ----- */
  const mutate = (ids, patchFn, message) => {
    const snapshot = leads;
    const idSet = new Set(ids);
    setLeads((prev) => prev.map((l) => (idSet.has(l.id) ? { ...l, ...patchFn(l) } : l)));
    showToast(message, () => {
      setLeads(snapshot);
      dismissToast();
    });
  };
  const nameOrCount = (ids) => (ids.length === 1 ? leads.find((l) => l.id === ids[0])?.name : `${ids.length} leads`);

  const commitStage = (ids, stage, extra = {}) => {
    if (stage === "Won" && extra.dealValue) ids.forEach((id) => recordWin(id, extra));
    if (stage === "Consult booked" && extra.consult) onBookConsult?.(extra.consult);
    ids.forEach((id) => {
      const l = leads.find((x) => x.id === id);
      if (l && l.stage !== stage)
        logEvent(id, { id: uid(), type: "stage", from: l.stage, to: stage, by: ME, at: new Date(), extra: stageEventExtra(stage, extra) });
    });
    mutate(
      ids,
      (l) => stagePatch(l, stage, extra),
      stage === "Won" ? `${nameOrCount(ids)} ${ids.length > 1 ? "are" : "is"} now in Paid customers` : extra.consult ? `Consult booked for ${nameOrCount(ids)} · ${fmtDay(extra.consult.start)}, ${fmtTime(extra.consult.start)}` : `Moved ${nameOrCount(ids)} to ${stage}`
    );
  };
  const requestStage = (ids, stage) => {
    if (stage === "Lost" || stage === "Deferred" || stage === "Won" || stage === "Consult booked") setPendingStage({ ids, stage });
    else commitStage(ids, stage);
  };
  const setFollowUp = (ids, date) =>
    mutate(ids, () => ({ nextFollowUp: date, needsReply: false }), date ? `Follow-up set for ${dayDiff(date, now) === 0 ? `today, ${fmtTime(date)}` : fmtDay(date)}` : "Follow-up cleared");

  const createLead = (f) => {
    const t = Date.now();
    const date = f.date ? startOfDay(new Date(`${f.date}T10:00:00`)) : null;
    // A real first-call task, so the lead shows up in Follow-ups and My day (not just a date on the lead)
    const firstCall = { id: uid(), leadId: `N${t}`, type: "Call", action: NEXT_ACTION_BY_STAGE.New, due: workHours(roundQuarter(new Date(t + 3600000))), owner: ME, status: "open", createdAt: new Date(t) };
    const nextNo = Math.max(0, ...leads.map((l) => l.customerNo || 0)) + 1;
    const lead = {
      id: `N${t}`,
      customerNo: nextNo,
      customerId: customerId(nextNo),
      name: f.name.trim() || "New lead",
      phone: f.phone,
      priority: f.priority || null,
      createdAt: new Date(t),
      stage: "New",
      careKind: f.status,
      dueDate: f.status === "P" ? date : null,
      babyDob: f.status === "B" ? date : null,
      babies: 1,
      birthWeights: [],
      currentWeights: [],
      services: [],
      shiftType: null,
      shiftHours: null,
      careStart: null,
      careEnd: null,
      package: null,
      hospital: f.hospital || null,
      zone: f.zone || null,
      address: "",
      source: f.source || "Website",
      score: 50,
      tag: null,
      lastActivity: { type: "Created", at: new Date(t), by: null, none: true },
      unread: 0,
      needsReply: false,
      nextFollowUp: firstCall.due,
      nextAction: firstCall.action,
      lostReason: null,
      deferredUntil: null,
      deferNote: "",
      paymentStatus: "Not sent",
      amountPaid: 0,
      bookingStatus: "Not booked",
      paymentLinkOpened: false,
    };
    setLeads((prev) => [lead, ...prev]);
    setFollowups?.((fs) => [...fs, firstCall]);
    setNewOpen(false);
    setPanelId(lead.id);
    showToast(`${lead.name} added · first call due ${fmtTime(firstCall.due)}${dayDiff(firstCall.due, new Date(t)) ? `, ${fmtDay(firstCall.due)}` : ""}`, () => {
      setFollowups?.((fs) => fs.filter((x) => x.id !== firstCall.id));
      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
      setPanelId(null);
      dismissToast();
    });
  };

  /* ----- derived rows ----- */
  const q = query.trim().toLowerCase();
  const tabFn = LEAD_TABS.find((t) => t.id === tab).fn;
  const matchesFilters = (l) => Object.entries(filters).every(([f, vals]) => !vals.length || vals.some((v) => fieldMatches(l, f, v)));
  const matchesSearch = (l) => leadMatchesSearch(l, q);

  const rows = useMemo(() => {
    const sf = SORT_FIELDS.find((s) => s.id === sort.field);
    const mul = sort.dir === "asc" ? 1 : -1;
    return leads
      .filter((l) => tabFn(l) && matchesSearch(l) && matchesFilters(l) && (!activeView || viewRowMatch(activeView, l)))
      .sort((a, b) => {
        const va = sf.val(a);
        const vb = sf.val(b);
        if (va === vb) return 0;
        if (va === Infinity) return 1;
        if (vb === Infinity) return -1;
        return (va > vb ? 1 : -1) * mul;
      });
  }, [leads, tab, q, filters, sort, activeView, viewRowMatch]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    if (groupBy === "none") return [{ key: null, rows }];
    const get = (l) => (groupBy === "priority" ? leadPriority(l) : l[groupBy] ?? "—");
    const keys = groupBy === "stage" ? STAGES.map((s) => s.id) : [...new Set(rows.map(get))].sort();
    return keys.map((k) => ({ key: k, rows: rows.filter((l) => get(l) === k) })).filter((g) => g.rows.length);
  }, [rows, groupBy]);

  const tabCounts = useMemo(() => {
    const base = activeView ? leads.filter((l) => viewRowMatch(activeView, l)) : leads;
    return Object.fromEntries(LEAD_TABS.map((t) => [t.id, base.filter(t.fn).length]));
  }, [leads, activeView, viewRowMatch]);
  const panelLead = leads.find((l) => l.id === panelId) || null;
  const selectedIds = [...selected].filter((id) => leads.some((l) => l.id === id));
  // Rows cascade in again whenever the list itself changes (tab, filters, sort, grouping, view)
  const rowsAnimKey = `${tab}|${JSON.stringify(filters)}|${sort.field}${sort.dir}|${groupBy}|${activeView?.id || ""}`;
  const rowOrder = new Map(groups.flatMap((g) => g.rows).map((l, i) => [l.id, i]));
  // Long lists render 100 rows at a time so the table stays fast with thousands of leads
  const ROW_PAGE = 100;
  const [rowLimit, setRowLimit] = useState(ROW_PAGE);
  useEffect(() => setRowLimit(ROW_PAGE), [rowsAnimKey, q]);
  // Keep the bar mounted while it slides away, showing the last count
  const [barCount, setBarCount] = useState(0);
  useEffect(() => {
    if (selectedIds.length) setBarCount(selectedIds.length);
  }, [selectedIds.length]);
  const allVisibleSelected = rows.length > 0 && rows.every((l) => selected.has(l.id));
  const someVisibleSelected = rows.some((l) => selected.has(l.id));

  const toggleRow = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allVisibleSelected) rows.forEach((l) => n.delete(l.id));
      else rows.forEach((l) => n.add(l.id));
      return n;
    });

  const toggleFilterValue = (field, value) =>
    setFilters((f) => {
      const cur = f[field] || [];
      const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
      const out = { ...f, [field]: next };
      if (!next.length) delete out[field];
      return out;
    });

  const sortField = SORT_FIELDS.find((s) => s.id === sort.field);
  const visibleCols = cols.map((id) => COLUMN[id]).filter((c) => c && availableCols.includes(c));

  /* ----- table cells ----- */
  // "WhatsApp all" and "Assign" act on the selection, or on every lead in the current view
  const targetIds = selectedIds.length ? selectedIds : rows.map((l) => l.id);
  const targetLabel = selectedIds.length
    ? `${selectedIds.length} selected lead${selectedIds.length > 1 ? "s" : ""}`
    : `${rows.length} lead${rows.length === 1 ? "" : "s"} in this view`;
  const hiddenCount = availableCols.length - visibleCols.length;

  // Shadow on the frozen columns once the table is scrolled sideways
  const [scrolledX, setScrolledX] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const editableCell = (type, lead, content, align = "left") => (
    <button
      onClick={(e) => openMenu(type, e, { leadId: lead.id })}
      className={`-mx-1.5 px-1.5 h-7 w-[calc(100%+12px)] rounded-md flex items-center transition-colors duration-150 hover:bg-surface-active ${
        align === "right" ? "justify-end" : ""
      } ${menu?.leadId === lead.id && menu?.type === type ? "bg-surface-active" : ""}`}
    >
      {content}
    </button>
  );

  const NA = <span className="text-ink-faint">—</span>;
  const num = (v) => <span className="block text-right tabular-nums text-ink">{v ?? NA}</span>;
  const dateCell = (d) => (d ? <span className="text-ink-3 whitespace-nowrap tabular-nums">{fmtShortDate(d)}</span> : NA);

  const renderCell = (col, l) => {
    const born = l.careKind === "B";
    switch (col) {
      case "customerId":
        return <span className="text-ink-3 tabular-nums whitespace-nowrap">{l.customerId}</span>;
      case "phone":
        return <span className="text-ink-3 whitespace-nowrap tabular-nums">{l.phone}</span>;
      case "created":
        return <span className="text-ink-3 whitespace-nowrap tabular-nums">{fmtShortDateY(l.createdAt)}, {fmtTime(l.createdAt)}</span>;
      case "stage":
        return editableCell("stage", l, <StageLabel lead={l} />);
      case "care":
        return <span className="text-ink whitespace-nowrap tabular-nums">{l.careUnknown ? <span className="text-ink-4">Not known yet</span> : born ? careLabel(l, now) : (careStage(l, now).split(" · ")[1] || <span className="text-ink-4">Expecting</span>)}</span>;
      case "value": {
        const v = packageValue(l);
        return v ? num(fmtINR(v)) : NA;
      }
      case "interactionAt":
        return l.lastActivity.none ? (
          NA
        ) : (
          <span className="text-ink-3 whitespace-nowrap tabular-nums" title={fmtRel(now - l.lastActivity.at)}>
            {fmtShortDateY(l.lastActivity.at)}, {fmtTime(l.lastActivity.at)}
          </span>
        );
      case "interactionType":
        return l.lastActivity.none ? (
          <span className="text-ink-4 whitespace-nowrap">No interactions</span>
        ) : (
          <span className="flex items-center gap-1.5 whitespace-nowrap text-ink">
            {l.lastActivity.type}
          </span>
        );
      case "reason":
        if (l.stage === "Lost") return <span className="text-ink whitespace-nowrap"><span className="text-ink-4">Lost · </span>{l.lostReason}</span>;
        if (l.stage === "Deferred")
          return (
            <span className="block truncate text-ink" title={l.deferNote}>
              <span className="text-ink-4 tabular-nums">Till {l.deferredUntil ? fmtShortDate(l.deferredUntil) : "—"}{l.deferNote ? " · " : ""}</span>
              {l.deferNote}
            </span>
          );
        return NA;
      case "address":
        return l.address ? <span className="block truncate text-ink-3" title={l.address}>{l.address}</span> : NA;
      case "due":
        return dateCell(l.dueDate);
      case "pregWeek": {
        const w = pregnancyWeek(l, now);
        return w == null ? NA : num(`Week ${w}`);
      }
      case "trimester": {
        const t = trimesterOf(l, now);
        return t ? <span className="text-ink">{t}</span> : NA;
      }
      case "prenatal":
        return <ServiceTags services={l.prenatalPrograms} max={2} />;
      case "dob":
        return dateCell(l.babyDob);
      case "babyAge":
        return born ? num(babyAge(l, now)) : NA;
      case "babies":
        return num(l.babies);
      case "birthWeight":
        return born && l.birthWeights.length ? num(fmtKg(l.birthWeights)) : NA;
      case "currentWeight":
        return born && l.currentWeights.length ? num(fmtKg(l.currentWeights)) : NA;
      case "services":
        return <ServiceTags services={l.services} max={2} />;
      case "programs":
        return <ServiceTags services={l.programs} max={2} />;
      case "shiftType":
        return l.shiftType ? <span className="text-ink">{l.shiftType}</span> : NA;
      case "shiftHours":
        return num(l.shiftHours);
      case "careStart":
        return dateCell(l.careStart);
      case "careEnd":
        return dateCell(l.careEnd);
      case "serviceDays":
        return num(serviceDays(l));
      case "package":
        return editableCell("package", l, <span className={l.package ? "text-ink" : "text-ink-4"}>{l.package || "—"}</span>);
      case "source":
        return (
          <span className="flex items-center gap-1.5 text-ink-3 whitespace-nowrap">
            <SourceIcon source={l.source} />
            {l.source}
          </span>
        );
      case "interaction":
        return l.lastActivity.none ? (
          <span className="text-ink-4 whitespace-nowrap">No interactions</span>
        ) : (
          <span className="text-ink-3 whitespace-nowrap">
            {l.lastActivity.type} · <span className="tabular-nums">{fmtRel(now - l.lastActivity.at)}</span>
          </span>
        );
      case "next":
        return editableCell("next", l, <FollowUp lead={l} now={now} />);
      case "lostReason":
        return l.stage === "Lost" ? <span className="text-ink-3 whitespace-nowrap">{l.lostReason}</span> : NA;
      case "deferredUntil":
        return l.stage === "Deferred" && l.deferredUntil ? (
          <span className="text-ink-3 whitespace-nowrap tabular-nums" title={l.deferNote}>{fmtShortDate(l.deferredUntil)}</span>
        ) : (
          NA
        );
      case "hospital":
        return l.hospital ? <span className="text-ink-3 whitespace-nowrap">{l.hospital}</span> : NA;
      case "zone":
        return l.zone ? <span className="text-ink-3 whitespace-nowrap">{l.zone}</span> : NA;
      case "payment":
        return editableCell("payment", l, <DotLabel dot={PAYMENT_DOT[l.paymentStatus]}>{l.paymentStatus}</DotLabel>);
      case "amount":
        return l.amountPaid ? num(fmtINR(l.amountPaid)) : <span className="block text-right tabular-nums text-ink-faint">₹0</span>;
      case "booking":
        return editableCell("booking", l, <DotLabel dot={BOOKING_DOT[l.bookingStatus]}>{l.bookingStatus}</DotLabel>);
      case "priority": {
        const p = leadPriority(l);
        return <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-ink"><span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[p]}`} />{p}</span>;
      }
      default:
        return null;
    }
  };

  // Payment status drives booking: Paid → Confirmed automatically
  const setPayment = (id, status) => {
    const lead = leads.find((l) => l.id === id);
    const autoConfirm = status === "Paid" && lead.bookingStatus !== "Confirmed";
    mutate(
      [id],
      (l) => ({
        paymentStatus: status,
        amountPaid: status === "Paid" ? packageValue(l) || l.amountPaid : status === "Not sent" || status === "Link sent" ? 0 : l.amountPaid,
        ...(autoConfirm ? { bookingStatus: "Confirmed" } : {}),
      }),
      autoConfirm ? `Marked as paid · booking confirmed` : `Payment status set to ${status}`
    );
  };

  const NAME_W = 210;
  const CHECK_W = 0; // no selection tick boxes in the Leads table
  const ID_W = 112;
  // Every tab lists Customer ID before Name
  const idFirst = true;
  const NAME_LEFT = CHECK_W + (idFirst ? ID_W : 0);
  const ID_LEFT = CHECK_W + (idFirst ? 0 : NAME_W);
  const frozenPair = (name, id) => (idFirst ? [id, name] : [name, id]);
  const tableWidth = CHECK_W + ID_W + NAME_W + visibleCols.reduce((s, c) => s + c.width, 0) + 72;
  const frozenShadow = scrolledX ? "shadow-[6px_0_8px_-6px_rgba(0,0,0,0.10)]" : "";
  const rowBg = (isSel, active) =>
    isSel ? "bg-brand-tint" : active ? "bg-surface-sidebar" : "bg-white group-hover:bg-surface-subtle";
  const th = "sticky top-0 z-10 bg-white h-9 border-b border-line text-left text-small leading-4 font-semibold text-ink whitespace-nowrap";
  const GRID = "border-r border-line";

  const recordLead = recordId ? leads.find((l) => l.id === recordId) : null;
  const stageModal = pendingStage && (
    <StageExtraModal
      pending={pendingStage}
      count={pendingStage.ids.length}
      lead={leads.find((l) => l.id === pendingStage.ids[0])}
      consults={consults}
      onCancel={() => setPendingStage(null)}
      onConfirm={(extra) => {
        commitStage(pendingStage.ids, pendingStage.stage, extra);
        setPendingStage(null);
      }}
    />
  );
  if (recordLead)
    return (
      <>
        <LeadRecord
          key={recordLead.id}
          nav={(() => {
            const list = groups.flatMap((g) => g.rows);
            const i = list.findIndex((l) => l.id === recordLead.id);
            if (i < 0) return null;
            return { index: i, total: list.length, prev: i > 0 ? () => setRecordId(list[i - 1].id) : null, next: i < list.length - 1 ? () => setRecordId(list[i + 1].id) : null };
          })()}
          lead={recordLead}
          leads={leads}
          now={now}
          tabLabel={LEAD_TABS.find((t) => t.id === tab)?.label || "All"}
          timeline={timelines[recordLead.id] || buildTimeline(recordLead)}
          onBack={(toTab) => {
            if (backTo) { setBackTo(null); setRecordId(null); onReturn?.(backTo.nav, recordLead); return; }
            if (toTab) setTab(toTab);
            setRecordId(null);
          }}
          onUpdate={updateLead}
          onEvent={logEvent}
          showToast={showToast}
          dismissToast={dismissToast}
          onRequestStage={(id, stage) => setPendingStage({ ids: [id], stage })}
          onSell={(expert) => onSell?.(recordLead.id, expert)}
          crumbRoot={backTo?.label || (recordLead.stage === "Won" ? "Paid customers" : "Leads")}
          consults={consults}
          followups={followups}
          setFollowups={setFollowups}
          onDelete={(id) => {
            const at = leads.findIndex((x) => x.id === id);
            const l = leads[at];
            setRecordId(null);
            setLeads((prev) => prev.filter((x) => x.id !== id));
            showToast(`Deleted ${l?.name || "lead"}`, () => { setLeads((prev) => restoreLead(prev, l, at)); dismissToast(); });
          }}
          view={recordView}
          setView={setRecordView}
        />
        {stageModal}
      </>
    );

  return (
    <div className="flex flex-col h-[calc(100dvh-48px)] md:h-[100dvh]">
      {/* Header */}
      <div className="px-5 md:px-8 pt-8 md:pt-10">
        <div className="cw-fade-in flex items-center justify-between gap-4 flex-wrap">
          <h1 className="text-h1 font-medium tracking-[-0.01em] flex items-baseline gap-2">
            Leads <span className="text-title-sm font-normal text-ink-4 tabular-nums">{openLeadsTotal(leads)}</span>
          </h1>
          <div className="flex items-center gap-1.5 flex-wrap">
            <PrimaryButton onClick={() => setNewOpen(true)} className="flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" /> New lead
            </PrimaryButton>
            <span className="mx-1 h-5 w-px bg-surface-active" />
              <HeaderIconButton title="Hide columns" active={menu?.type === "columns"} onClick={(e) => openMenu("columns", e)}>
                <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                <span aria-hidden="true">Columns{hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ""}</span>
              </HeaderIconButton>
            <HeaderIconButton title="Filter" active={menu?.type === "filter" || menu?.type === "filterValues" || Object.keys(filters).length > 0} onClick={(e) => openMenu("filter", e)}>
              <ListFilter className="h-4 w-4" strokeWidth={1.75} />
              {Object.keys(filters).length > 0 && <span>{Object.keys(filters).length}</span>}
            </HeaderIconButton>
            <HeaderIconButton title="Sort" active={menu?.type === "sort"} onClick={(e) => openMenu("sort", e)}>
              <ArrowUpDown className="h-4 w-4" strokeWidth={1.75} />
            </HeaderIconButton>
            {searchOpen || query ? (
              <label className="h-8 w-56 inline-flex items-center gap-1.5 rounded-md border border-line-strong px-2 text-body">
                <Search className="h-3.5 w-3.5 text-ink-4" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onBlur={() => !query && setSearchOpen(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setQuery("");
                      setSearchOpen(false);
                    }
                  }}
                  placeholder="Search name or phone"
                  className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-ink-placeholder"
                />
                {query && (
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery("");
                      searchRef.current?.focus();
                    }}
                    className="text-ink-4 hover:text-ink"
                    aria-label="Clear search"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </label>
            ) : (
              <HeaderIconButton title="Search" onClick={() => setSearchOpen(true)}>
                <Search className="h-4 w-4" strokeWidth={1.75} />
              </HeaderIconButton>
            )}
          </div>
        </div>

        {/* View tabs */}
        <div className="cw-fade-in mt-6 flex items-center gap-5 border-b border-line overflow-x-auto" style={{ animationDelay: "70ms" }}>
          {LEAD_TABS.filter((t) => !t.hidden || tab === t.id).map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                setSelected(new Set());
              }}
              // A lead row dropped here moves to Pregnancy / Baby born
              onDragOver={CARE_DROP[t.id] ? (e) => { if (!e.dataTransfer.types.includes(DRAG_LEAD)) return; e.preventDefault(); setDropTab(t.id); } : undefined}
              onDragLeave={CARE_DROP[t.id] ? () => setDropTab(null) : undefined}
              onDrop={CARE_DROP[t.id] ? (e) => { e.preventDefault(); setDropTab(null); moveCare(e.dataTransfer.getData(DRAG_LEAD), t.id); } : undefined}
              className={`relative h-9 flex items-center gap-1.5 text-body whitespace-nowrap transition-colors duration-150 ${
                dropTab === t.id ? "text-white font-medium rounded-md bg-ink px-2 -mx-2 [&>span]:text-white/70" : tab === t.id ? "text-ink font-medium" : "text-ink-4 hover:text-ink"
              }`}
            >
              {t.label}
              <span className="text-caption text-ink-4 font-normal tabular-nums">{tabCounts[t.id]}</span>
              {tab === t.id && <span className="absolute -bottom-px left-0 right-0 h-[1.5px] bg-ink rounded-full" />}
            </button>
          ))}
          {onNewView && <button
            onClick={() => onNewView?.()}
            title="Save as view"
            className="h-9 w-6 flex items-center justify-center text-ink-4 hover:text-ink"
            aria-label="New view"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>}
        </div>

        {/* Active filters, sort, grouping, view toggle */}
        <div className="cw-fade-in py-3 min-h-[52px] flex items-center gap-1.5 flex-wrap" style={{ animationDelay: "140ms" }}>
          {activeView && (
            <span title={activeView.desc} className="h-7 inline-flex items-center rounded-md border border-brand-line bg-brand-tint text-small text-brand-strong">
              <span className="pl-2 pr-1.5 flex items-center gap-1.5 max-w-[340px]">
                {activeView.icon && <activeView.icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />}
                <span className="font-medium">{activeView.label}</span>
                {activeView.note && <span className="text-brand/75 truncate">· {activeView.note}</span>}
              </span>
              <button onClick={clearView} className="h-full px-1.5 text-brand/70 hover:text-brand-strong border-l border-brand-line" aria-label={`Remove ${activeView.label} view`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {Object.entries(filters).map(([f, vals]) => (
            <span key={f} className="h-7 inline-flex items-center rounded-md border border-line-strong bg-surface-hover text-small">
              <button onClick={(e) => openMenu("filterValues", e, { field: f })} className="pl-2 pr-1 h-full flex items-center gap-1 max-w-[260px]">
                <span className="text-ink-4">{FIELD[f].label}</span>
                <span className="text-ink-4">{vals.length > 1 ? "is any of" : "is"}</span>
                <span className="text-ink truncate">{vals.join(", ")}</span>
              </button>
              <button
                onClick={() => setFilters((x) => { const n = { ...x }; delete n[f]; return n; })}
                className="h-full px-1.5 text-ink-4 hover:text-ink border-l border-line-control"
                aria-label={`Remove ${FIELD[f].label} filter`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          <Chip onClick={(e) => openMenu("group", e)} active={menu?.type === "group" || groupBy !== "none"}>
            <Layers className="h-3.5 w-3.5" />
            {groupBy === "none" ? "Group by" : <>Group by <span className="text-ink">{GROUP_OPTIONS.find((g) => g.id === groupBy).label}</span></>}
          </Chip>

        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0">
          <>
          {/* Phones: a card list instead of a squeezed table */}
          <div className="lg:hidden h-full overflow-y-auto px-4 md:px-8 pb-28">
            {rows.length === 0 ? (
              <div className="py-16 text-center">
                <div className="text-body font-medium">{leads.some((l) => l.stage !== "Won") ? "No leads match" : "No leads yet"}</div>
                <div className="text-small leading-4 text-ink-4 mt-1">{leads.some((l) => l.stage !== "Won") ? "Try another view or remove a filter." : "New enquiries will appear here."}</div>
              </div>
            ) : (
              <ul className="divide-y divide-line-subtle" aria-label="Leads">
                {rows.slice(0, rowLimit).map((l) => {
                  const p = leadPriority(l);
                  return (
                    <li key={l.id} className="flex items-center gap-2">
                      <button onClick={() => openRecord(l.id)} className="min-w-0 flex-1 min-h-[60px] py-3 flex items-start gap-3 text-left">
                        <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT[p]}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-3">
                            <span className="font-medium text-ink truncate">{l.name}</span>
                            <span className="sr-only">, {p} priority,</span>
                            <span className="ml-auto shrink-0 text-small"><StageLabel lead={l} /></span>
                          </span>
                          <span className="mt-1 flex items-center gap-1.5 text-small text-ink-4 min-w-0">
                            <span className="whitespace-nowrap">{l.careUnknown ? "Stage not known" : l.careKind === "B" ? careLabel(l, now) : (careStage(l, now).split(" · ")[1] || "Expecting")}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">Next: <FollowUp lead={l} now={now} /></span>
                          </span>
                          <span className="mt-0.5 block text-small text-ink-4 tabular-nums">{l.phone ? `${l.phone} · ` : ""}Created {fmtShortDateY(l.createdAt)}, {fmtTime(l.createdAt)}</span>
                        </span>
                      </button>
                      {l.phone && (
                        <a href={telHref(l.phone)} aria-label={`Call ${l.name}`} className="h-11 w-11 shrink-0 rounded-full border border-line-control flex items-center justify-center text-ink-2 active:bg-surface-hover">
                          <Phone className="h-4 w-4" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {rows.length > rowLimit && (
              <button onClick={() => setRowLimit((n) => n + ROW_PAGE)} className={`mt-3 w-full ${btn("secondary", "md")}`}>Show {Math.min(ROW_PAGE, rows.length - rowLimit)} more</button>
            )}
          </div>
          <div className="hidden lg:block h-full overflow-auto" onScroll={(e) => setScrolledX(e.currentTarget.scrollLeft > 0)}>
            <div className="inline-block min-w-full align-top pl-5 md:pl-8 pr-5 md:pr-8 pb-28">
              <table className="border-separate border-spacing-0 text-body table-fixed" style={{ width: tableWidth, minWidth: "100%" }}>
                <colgroup>
                  {frozenPair(<col key="n" style={{ width: NAME_W }} />, <col key="i" style={{ width: ID_W }} />)}
                  {visibleCols.map((c) => (
                    <col key={c.id} style={{ width: c.width }} />
                  ))}
                  <col style={{ width: 72 }} />
                </colgroup>
                <thead>
                  <tr>
                    {frozenPair(
                      <th key="n" className={`${th} z-30 border-t ${GRID} ${idFirst ? frozenShadow : ""} px-2`} style={{ left: NAME_LEFT }}>
                        <ColumnHeading icon={UserRound} label="Name" />
                      </th>,
                      <th key="i" className={`${th} z-30 border-t ${GRID} ${idFirst ? "" : frozenShadow} px-2`} style={{ left: ID_LEFT }}>
                        <ColumnHeading icon={IdCard} label="Customer ID" />
                      </th>
                    )}
                    {visibleCols.map((c) => (
                      <th key={c.id} className={`${th} border-t ${GRID} px-3`}>
                        <ColumnHeading icon={c.icon} label={c.label} ai={c.ai} align={c.align} />
                      </th>
                    ))}
                    <th className={`${th} border-t`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody key={rowsAnimKey}>
                  {groups.map((g) => (
                    <React.Fragment key={g.key ?? "all"}>
                      {g.key != null && (
                        <tr>
                          <td colSpan={visibleCols.length + 3} className="h-9 pt-3 border-b border-line bg-white">
                            <span className="sticky left-3 inline-flex items-center gap-1.5 pl-3 text-small leading-4 font-medium text-ink-3">
                              {(groupBy === "stage" || groupBy === "paymentStatus") && <span className={`h-1.5 w-1.5 rounded-full ${(groupBy === "stage" ? STAGE_DOT : PAYMENT_DOT)[g.key]}`} />}
                              {g.key}
                              <span className="text-ink-4 tabular-nums">{g.rows.length}</span>
                            </span>
                          </td>
                        </tr>
                      )}
                      {g.rows.filter((l) => (rowOrder.get(l.id) ?? 0) < rowLimit).map((l) => {
                        const rowIndex = rowOrder.get(l.id) ?? 0;
                        const isSel = selected.has(l.id);
                        const bg = rowBg(isSel, panelId === l.id);
                        const cell = `h-10 border-b border-line transition-colors duration-150 ${bg}`;
                        return (
                          <tr key={l.id} onClick={() => setPanelId(l.id)} draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG_LEAD, l.id); e.dataTransfer.effectAllowed = "move"; leadDragImage(e, l); }} className="group cursor-default cw-row-in" style={{ animationDelay: `${80 + Math.min(rowIndex, 6) * 40}ms` }}>
                            {frozenPair(
                            <td key="n" className={`${cell} sticky z-[2] px-2 ${GRID} ${idFirst ? frozenShadow : ""}`} style={{ left: NAME_LEFT }}>
                              <span className="flex items-center gap-2 min-w-0">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openRecord(l.id);
                                  }}
                                  className="font-medium truncate hover:underline underline-offset-2 decoration-line-heavy"
                                >
                                  {l.name}
                                </button>
                              </span>
                            </td>,
                            <td key="i" className={`${cell} sticky z-[2] px-2 ${GRID} ${idFirst ? "" : frozenShadow}`} style={{ left: ID_LEFT }}>
                              <button onClick={(e) => { e.stopPropagation(); openRecord(l.id); }} className="text-ink-3 tabular-nums whitespace-nowrap hover:text-ink hover:underline underline-offset-2 decoration-line-heavy">{l.customerId}</button>
                            </td>
                            )}
                            {visibleCols.map((c) => (
                              <td key={c.id} className={`${cell} px-3 ${GRID} overflow-hidden`}>
                                {renderCell(c.id, l)}
                              </td>
                            ))}
                            <td className={`${cell} pr-2`}>
                              <span className="flex justify-end gap-0.5 opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 transition-opacity duration-150" onClick={(e) => e.stopPropagation()}>
                                <GhostIcon title="WhatsApp" onClick={() => openWhatsApp(l.phone)}>
                                  <WhatsAppIcon className="h-[15px] w-[15px]" />
                                </GhostIcon>
                                <GhostIcon title="Call" onClick={() => openCall(l.phone)}>
                                  <Phone className="h-[14px] w-[14px]" strokeWidth={1.75} />
                                </GhostIcon>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))}
                  {/* folk-style "Add lead" row */}
                  <tr className="group cursor-pointer" tabIndex={0} aria-label="Add lead" onClick={() => setNewOpen(true)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setNewOpen(true); } }}>
                    <td colSpan={visibleCols.length + 3} className="h-10 border-b border-line bg-white transition-colors duration-150 group-hover:bg-surface-subtle">
                      <span className="sticky left-0 inline-flex items-center gap-2 pl-3 text-body text-ink-4 transition-colors duration-150 group-hover:text-ink">
                        <Plus className="h-3.5 w-3.5" /> Add lead
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
              {rows.length === 0 ? (
                <div className="sticky left-0 w-[min(100%,calc(100vw-320px))] py-16 text-center">
                  {leads.some((l) => l.stage !== "Won") ? (
                    <>
                      <div className="text-body font-medium">No leads match</div>
                      <div className="text-small leading-4 text-ink-4 mt-1">Try another view or remove a filter.</div>
                    </>
                  ) : (
                    <>
                      <div className="text-body font-medium">No leads yet</div>
                      <div className="text-small leading-4 text-ink-4 mt-1">New enquiries from WhatsApp, Meta ads and the website will appear here.</div>
                      <button onClick={() => setNewOpen(true)} className={`mt-3 ${btn("primary", "sm")}`}><Plus className="h-3.5 w-3.5" /> New lead</button>
                    </>
                  )}
                </div>
              ) : (
                <div key={rowsAnimKey} className="cw-fade-in sticky left-0 pt-3 pl-3 text-small leading-4 text-ink-4 tabular-nums" style={{ animationDelay: `${120 + Math.min(rows.length, 6) * 40}ms` }}>
                  {rows.length > rowLimit && (
                    <button onClick={() => setRowLimit((n) => n + ROW_PAGE)} className={`mb-3 ${btn("secondary", "sm")}`}>
                      Show {Math.min(ROW_PAGE, rows.length - rowLimit)} more · {rows.length - rowLimit} hidden
                    </button>
                  )}
                  <div>{rows.length} of {openLeadsTotal(leads)} leads · {leads.filter((l) => l.stage !== "Won").length} loaded in this prototype</div>
                </div>
              )}
            </div>
          </div>
          </>
      </div>

      {/* Selection bar — slides up with a springy settle; count rolls as rows are ticked */}
      <div
        inert={!selectedIds.length}
        className={`fixed bottom-6 left-1/2 md:left-[calc(50%+130px)] z-40 transition-[transform,opacity] ${selectedIds.length ? "duration-[250ms] opacity-100" : "duration-150 opacity-0 pointer-events-none"}`}
        style={{
          transform: `translateX(-50%) translateY(${selectedIds.length ? 0 : 8}px) scale(${selectedIds.length ? 1 : 0.96})`,
          transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        aria-hidden={!selectedIds.length}
      >
        <div className="flex items-center gap-0.5 rounded-xl bg-ink p-1 text-body text-white shadow-float">
          <span className="h-8 rounded-lg bg-white/[0.08] px-2.5 inline-flex items-center gap-1 whitespace-nowrap">
            <RollingNumber value={selectedIds.length || barCount} /> Selected
          </span>
          <span className="h-4 w-px bg-white/15 mx-1.5" />
          {[
            ["bulkPriority", "Set priority", Flag],
            ["bulkStage", "Change stage", CircleDot],
          ].map(([type, label, Icon]) => (
            <button
              key={type}
              onClick={(e) => openMenu(type, e)}
              className={`h-8 rounded-lg px-2.5 inline-flex items-center gap-1.5 whitespace-nowrap text-white/85 transition-colors duration-150 hover:bg-white/10 hover:text-white ${menu?.type === type ? "bg-white/10 text-white" : ""}`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.75} /> {label}
            </button>
          ))}
          <span className="h-4 w-px bg-white/15 mx-1.5" />
          {[
            ["bulkSnooze", "Snooze follow-ups", (p) => <AlarmClock {...p} strokeWidth={1.75} />],
          ].map(([type, label, render]) => (
            <button
              key={type}
              title={label}
              aria-label={label}
              onClick={(e) => openMenu(type, e)}
              className={`h-8 w-8 rounded-lg inline-flex items-center justify-center text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white ${menu?.type === type ? "bg-white/10 text-white" : ""}`}
            >
              {render({ className: "h-[15px] w-[15px]" })}
            </button>
          ))}
          <span className="h-4 w-px bg-white/15 mx-1.5" />
          <button onClick={() => setSelected(new Set())} title="Clear selection (Esc)" aria-label="Clear selection" className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-white/60 transition-colors duration-150 hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Menus */}
      {menu && (
        <FixedMenu
          anchor={menu.anchor}
          onClose={closeMenu}
          width={["filterValues", "filter", "bulkTemplate", "waAll"].includes(menu.type) ? 260 : 220}
          align={["columns", "filter", "sort", "waAll"].includes(menu.type) ? "right" : "left"}
        >
          {menu.type === "filter" && (
            <>
              <MenuHeading>Filter by</MenuHeading>
              {FILTER_FIELDS.map((f) => (
                <MenuItem key={f.id} onClick={() => setMenu((m) => ({ ...m, type: "filterValues", field: f.id }))}>
                  <span className="flex-1">{f.label}</span>
                  {filters[f.id] && <span className="text-caption text-ink-4 tabular-nums">{filters[f.id].length}</span>}
                  <ChevronRight className="h-3.5 w-3.5 text-ink-4" />
                </MenuItem>
              ))}
            </>
          )}
          {menu.type === "filterValues" && (
            <>
              <button onClick={() => setMenu((m) => ({ ...m, type: "filter" }))} className="w-full flex items-center gap-1 px-2 pt-1 pb-1.5 text-caption text-ink-4 hover:text-ink">
                <ChevronRight className="h-3 w-3 rotate-180" /> {FIELD[menu.field].label}
              </button>
              {FIELD[menu.field].values.map((v) => {
                const on = (filters[menu.field] || []).includes(v);
                return (
                  <MenuItem key={v} onClick={() => toggleFilterValue(menu.field, v)}>
                    <span className={`h-3.5 w-3.5 rounded border flex items-center justify-center ${on ? "bg-ink border-ink" : "border-line-strong"}`}>
                      {on && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}
                    </span>
                    {menu.field === "stage" && <span className={`h-1.5 w-1.5 rounded-full ${STAGE_DOT[v]}`} />}
                    <span className="flex-1">{v}</span>
                    <span className="text-caption text-ink-4 tabular-nums">{leads.filter((l) => fieldMatches(l, menu.field, v)).length}</span>
                  </MenuItem>
                );
              })}
            </>
          )}
          {menu.type === "sort" && (
            <>
              <MenuHeading>Sort by</MenuHeading>
              {SORT_FIELDS.map((s) => (
                <MenuItem key={s.id} onClick={() => setSort({ field: s.id, dir: s.dir })}>
                  <span className="flex-1">{s.label}</span>
                  {sort.field === s.id && <Check className="h-3.5 w-3.5 text-ink-3" />}
                </MenuItem>
              ))}
              <MenuSep />
              <div className="flex gap-1 p-1">
                {[
                  ["asc", "Ascending", ArrowUp],
                  ["desc", "Descending", ArrowDown],
                ].map(([d, label, Icon]) => (
                  <button
                    key={d}
                    onClick={() => setSort((s) => ({ ...s, dir: d }))}
                    className={`flex-1 h-7 rounded-md text-small flex items-center justify-center gap-1 transition-colors duration-150 ${sort.dir === d ? "bg-surface-active text-ink" : "text-ink-4 hover:text-ink"}`}
                  >
                    <Icon className="h-3 w-3" /> {label}
                  </button>
                ))}
              </div>
            </>
          )}
          {menu.type === "group" && (
            <>
              <MenuHeading>Group by</MenuHeading>
              {GROUP_OPTIONS.map((g) => (
                <MenuItem
                  key={g.id}
                  onClick={() => {
                    setGroupBy(g.id);
                    closeMenu();
                  }}
                >
                  <span className="flex-1">{g.label}</span>
                  {groupBy === g.id && <Check className="h-3.5 w-3.5 text-ink-3" />}
                </MenuItem>
              ))}
            </>
          )}
          {menu.type === "columns" && (
            <>
              <MenuHeading>Show columns</MenuHeading>
              {availableCols.map((c) => {
                const on = cols.includes(c.id);
                return (
                  <MenuItem key={c.id} onClick={() => setCols((cs) => (on ? cs.filter((x) => x !== c.id) : [...cs, c.id]))}>
                    <span className={`h-3.5 w-3.5 rounded border flex items-center justify-center ${on ? "bg-ink border-ink" : "border-line-strong"}`}>
                      {on && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}
                    </span>
                    <span className="flex-1">{c.label}</span>
                  </MenuItem>
                );
              })}
              <MenuSep />
              <MenuItem onClick={() => setCols(DEFAULT_COLS[colKey])}>
                <span className="text-ink-4">Reset to default</span>
              </MenuItem>
            </>
          )}
          {(menu.type === "stage" || menu.type === "bulkStage") && (
            <>
              <MenuHeading>{menu.type === "bulkStage" ? `Move ${selectedIds.length} leads to` : "Stage"}</MenuHeading>
              {STAGES.map((s) => {
                const current = menu.leadId && leads.find((l) => l.id === menu.leadId)?.stage === s.id;
                return (
                  <MenuItem
                    key={s.id}
                    onClick={() => {
                      closeMenu();
                      if (!current) requestStage(menu.leadId ? [menu.leadId] : selectedIds, s.id);
                    }}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                    <span className="flex-1">{s.id}</span>
                    {current && <Check className="h-3.5 w-3.5 text-ink-3" />}
                    {(s.id === "Lost" || s.id === "Deferred") && !current && <span className="text-caption text-ink-4">{s.id === "Lost" ? "reason" : "date"}</span>}
                  </MenuItem>
                );
              })}
            </>
          )}
          {menu.type === "payment" && (
            <>
              <MenuHeading>Payment status</MenuHeading>
              {PAYMENT_STATUSES.map((p) => {
                const current = leads.find((l) => l.id === menu.leadId)?.paymentStatus === p;
                return (
                  <MenuItem
                    key={p}
                    onClick={() => {
                      closeMenu();
                      if (!current) setPayment(menu.leadId, p);
                    }}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${PAYMENT_DOT[p]}`} />
                    <span className="flex-1">{p}</span>
                    {current ? <Check className="h-3.5 w-3.5 text-ink-3" /> : p === "Paid" && <span className="text-caption text-ink-4">confirms booking</span>}
                  </MenuItem>
                );
              })}
            </>
          )}
          {menu.type === "booking" && (
            <>
              <MenuHeading>Booking status</MenuHeading>
              {BOOKING_STATUSES.map((s) => {
                const current = leads.find((l) => l.id === menu.leadId)?.bookingStatus === s;
                return (
                  <MenuItem
                    key={s}
                    onClick={() => {
                      closeMenu();
                      if (!current) mutate([menu.leadId], () => ({ bookingStatus: s }), `Booking set to ${s}`);
                    }}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${BOOKING_DOT[s]}`} />
                    <span className="flex-1">{s}</span>
                    {current && <Check className="h-3.5 w-3.5 text-ink-3" />}
                  </MenuItem>
                );
              })}
            </>
          )}
          {menu.type === "package" && (
            <>
              <MenuHeading>Package</MenuHeading>
              {[...PACKAGE_OPTIONS, null].map((p) => {
                const current = leads.find((l) => l.id === menu.leadId)?.package === p;
                return (
                  <MenuItem
                    key={p || "none"}
                    onClick={() => {
                      closeMenu();
                      if (!current) mutate([menu.leadId], () => ({ package: p }), p ? `Package set to ${p}` : "Package cleared");
                    }}
                  >
                    <span className={`flex-1 ${p ? "" : "text-ink-4"}`}>{p || "No package"}</span>
                    {current && <Check className="h-3.5 w-3.5 text-ink-3" />}
                  </MenuItem>
                );
              })}
            </>
          )}
          {(menu.type === "next" || menu.type === "bulkSnooze") && (
            <FollowUpPicker
              onPick={(d) => {
                closeMenu();
                setFollowUp(menu.type === "next" ? [menu.leadId] : selectedIds, d);
              }}
            />
          )}
          {menu.type === "bulkPriority" && (
            <>
              <MenuHeading>Set priority for {selectedIds.length} leads</MenuHeading>
              {PRIORITIES.map((p) => (
                <MenuItem key={p} onClick={() => { closeMenu(); mutate(selectedIds, () => ({ priority: p }), `Set ${nameOrCount(selectedIds)} to ${p} priority`); }}>
                  <span className={`h-2 w-2 rounded-full ${PRIORITY_DOT[p]}`} />
                  <span className="flex-1">{p}</span>
                </MenuItem>
              ))}
            </>
          )}
          {menu.type === "waAll" && (
            <>
              <MenuHeading>Send a template to {targetLabel}</MenuHeading>
              {WA_TEMPLATES.map((t) => (
                <MenuItem
                  key={t}
                  onClick={() => {
                    closeMenu();
                    showToast(`Sent “${t}” to ${nameOrCount(targetIds)}`);
                  }}
                >
                  <WhatsAppIcon className="h-3.5 w-3.5 text-ink-4" />
                  {t}
                </MenuItem>
              ))}
            </>
          )}
          {menu.type === "bulkTemplate" && (
            <>
              <MenuHeading>WhatsApp template</MenuHeading>
              {WA_TEMPLATES.map((t) => (
                <MenuItem
                  key={t}
                  onClick={() => {
                    closeMenu();
                    showToast(`Sent “${t}” to ${nameOrCount(selectedIds)}`);
                  }}
                >
                  <WhatsAppIcon className="h-3.5 w-3.5 text-ink-4" />
                  {t}
                </MenuItem>
              ))}
            </>
          )}
        </FixedMenu>
      )}

      <LeadPanel
        lead={panelLead}
        now={now}
        onClose={() => setPanelId(null)}
        onSnooze={(l, d) => setFollowUp([l.id], d)}
        onOpenRecord={openRecord}
        onToast={showToast}
      />

      {pendingStage && (
        <StageExtraModal
          pending={pendingStage}
          count={pendingStage.ids.length}
          lead={leads.find((l) => l.id === pendingStage.ids[0])}
          consults={consults}
          onCancel={() => setPendingStage(null)}
          onConfirm={(extra) => {
            commitStage(pendingStage.ids, pendingStage.stage, extra);
            setPendingStage(null);
          }}
        />
      )}

      {newOpen && (
        <NewLeadModal
          leads={leads}
          onClose={() => setNewOpen(false)}
          onCreate={createLead}
          onOpenExisting={(l) => {
            setNewOpen(false);
            setPanelId(l.id);
          }}
        />
      )}
    </div>
  );
}

/* ==========================================================================
   INBOX — real WhatsApp conversations (./whatsapp-inbox.js), linked to leads by phone
   ========================================================================== */

// Tags are labels, not alarms: neutral, except a complaint which needs attention
const CHAT_TAG_STYLES = {
  Price: "bg-surface-hover text-ink-3",
  Payment: "bg-surface-hover text-ink-3",
  Complaint: "bg-red-50 text-red-700",
  Callback: "bg-surface-hover text-ink-3",
};

const chatName = (c, leads) => (c.leadId ? leads.find((l) => l.id === c.leadId)?.name : c.contact?.name) || "Unknown";
const lastMessage = (c) => [...c.messages].reverse().find((m) => m.from !== "event");

const waitTone = (ms) => {
  const m = ms / 60000;
  if (m < 3) return "text-emerald-700";
  if (m <= 5) return "text-amber-600";
  if (m <= 60) return "text-red-700";
  return "text-ink-4";
};
const shortAgo = (ms) => {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "Yesterday" : `${d}d`;
};

/* ---------- Message pieces ---------- */

function Ticks({ state }) {
  if (!state) return null;
  if (state === "sending") return <Clock className="inline h-3 w-3 text-ink-4" aria-label="Sending" />;
  if (state === "failed") return <AlertCircle className="inline h-3 w-3 text-red-600" aria-label="Not delivered" />;
  if (state === "sent") return <Check className="inline h-3 w-3 text-ink-4" />;
  return <CheckCheck className={`inline h-3 w-3 ${state === "read" ? "text-[#53bdeb]" : "text-ink-4"}`} />;
}

function MessageBody({ m }) {
  if (m.kind === "pdf" || m.kind === "file")
    return (
      <div className="flex items-center gap-2.5 rounded-lg bg-white/80 border border-black/[0.06] px-2.5 py-2 min-w-[220px]">
        <span className="h-8 w-8 rounded-md bg-red-50 text-red-700 flex items-center justify-center text-micro font-semibold">{m.kind === "pdf" ? "PDF" : "FILE"}</span>
        <span className="min-w-0">
          <span className="block truncate text-body text-ink">{m.text}</span>
          <span className="text-caption text-ink-4 tabular-nums">{m.size}</span>
        </span>
      </div>
    );
  if (m.kind === "payment")
    return (
      <div className="rounded-lg bg-white/80 border border-black/[0.06] px-3 py-2.5 min-w-[230px]">
        <div className="flex items-center gap-1.5 text-caption text-ink-4"><IndianRupee className="h-3 w-3" /> Payment link</div>
        <div className="mt-0.5 text-title-sm font-medium tabular-nums text-ink">{fmtINR(m.amount)}</div>
        <div className="text-small text-ink-3">{m.text}</div>
        <div className="mt-2 flex items-center justify-between text-caption">
          <span className="text-ink underline underline-offset-2">pay.cradlewell.com</span>
          <DotLabel dot={PAYMENT_DOT[m.status] || "bg-stone-300"}><span className="text-ink-3">{m.status === "Link sent" ? "Not opened" : m.status}</span></DotLabel>
        </div>
      </div>
    );
  if (m.kind === "image")
    return (
      <div className="w-[220px] overflow-hidden rounded-lg border border-black/[0.06] bg-white">
        <div className="bg-gradient-to-b from-[#F3F7F4] to-white px-3 pt-3 pb-2.5 text-center">
          <div className="mx-auto h-8 w-8 rounded-full bg-emerald-500 text-white flex items-center justify-center"><Check className="h-4 w-4" strokeWidth={3} /></div>
          <div className="mt-1.5 text-caption text-ink-3">Paid to Tenderkin Wellness</div>
          <div className="text-title font-semibold tabular-nums text-ink">{fmtINR(m.amount)}</div>
          <div className="text-micro text-ink-4 tabular-nums">UPI · UTR 4318 2290 7741</div>
        </div>
        <div className="flex items-center gap-1 border-t border-line px-2.5 py-1.5 text-caption text-ink-4"><ImageIcon className="h-3 w-3" /> payment-screenshot.jpg</div>
      </div>
    );
  if (m.mediaId) return <ChatPhoto id={m.mediaId} caption={String(m.text || "").replace(/^📷 Photo(?: · |\n)?/, "")} />;
  const loc = /^📍 Location(?:: ([\s\S]*?))? \((-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\)$/.exec(m.text || "");
  if (loc) return <ChatLocation address={loc[1]} lat={+loc[2]} lng={+loc[3]} />;
  return <span className="whitespace-pre-line">{m.text}</span>;
}

function ChatPhoto({ id, caption }) {
  const [failed, setFailed] = useState(false);
  const src = `/api/crm/whatsapp?media=${encodeURIComponent(id)}`;
  return (
    <div className="-mx-2 -mt-0.5">
      {failed ? (
        <div className="flex h-24 w-[240px] items-center justify-center gap-1.5 rounded-md bg-black/[0.04] text-caption text-ink-4"><ImageIcon className="h-4 w-4" /> Photo no longer available</div>
      ) : (
        <a href={src} target="_blank" rel="noopener noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={caption || "Photo from chat"} loading="lazy" onError={() => setFailed(true)} className="block max-h-80 w-[260px] max-w-full rounded-md bg-black/[0.04] object-cover" />
        </a>
      )}
      {caption && <div className="px-2 pt-1.5 whitespace-pre-line">{caption}</div>}
    </div>
  );
}

// A 3×3 block of OpenStreetMap tiles, shifted so the pin sits in the middle of the card
function ChatLocation({ address, lat, lng }) {
  const z = 16, n = 2 ** z, W = 280, H = 150;
  const fx = ((lng + 180) / 360) * n;
  const r = (lat * Math.PI) / 180;
  const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const left = W / 2 - (fx - tx + 1) * 256, top = H / 2 - (fy - ty + 1) * 256;
  const maps = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  // "Raja Ritz Avenue, BLOCK-2, HOSUR ROAD, …" → place name on top, the rest below
  const [place, ...rest] = (address || "").split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <a href={maps} target="_blank" rel="noopener noreferrer" className="group -mx-2 -mt-0.5 block w-[280px] max-w-full overflow-hidden rounded-lg bg-white ring-1 ring-black/[0.06]">
      <div className="relative overflow-hidden bg-[#eef0ee]" style={{ height: H }}>
        <div className="absolute grid grid-cols-3 saturate-[0.55] contrast-[0.95] brightness-[1.03] transition-transform duration-500 ease-out group-hover:scale-[1.04]" style={{ left, top, width: 768, transformOrigin: `${W / 2 - left}px ${H / 2 - top}px` }}>
          {[-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={`${dx},${dy}`} src={`https://tile.openstreetmap.org/${z}/${tx + dx}/${ty + dy}.png`} alt="" width={256} height={256} loading="lazy" className="block" />
          )))}
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-white/10" />
        {/* Pin: soft halo on the spot, a dark teardrop above it */}
        <span className="absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0b141a]/10" style={{ left: W / 2, top: H / 2 }} />
        <span className="absolute h-1.5 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/25 blur-[1px]" style={{ left: W / 2, top: H / 2 }} />
        <span className="absolute -translate-x-1/2 drop-shadow-[0_3px_4px_rgba(0,0,0,0.3)]" style={{ left: W / 2, top: H / 2 - 34 }}>
          <span className="flex h-7 w-7 rotate-45 items-center justify-center rounded-full rounded-br-none bg-[#0b141a] ring-2 ring-white">
            <span className="h-2 w-2 rounded-full bg-white" />
          </span>
        </span>
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-micro font-medium text-[#111b21] shadow-sm backdrop-blur">
          <MapPin className="h-3 w-3" /> Location
        </span>
        <span className="absolute bottom-0.5 right-1.5 text-[9px] text-black/40">© OpenStreetMap</span>
      </div>
      <div className="px-3 pt-2.5 pb-2">
        <div className="truncate text-body font-medium text-[#111b21]">{place || "Shared location"}</div>
        {rest.length > 0 && <div className="mt-0.5 line-clamp-2 text-caption leading-snug text-[#667781]">{rest.join(", ")}</div>}
      </div>
      <div className="flex items-center justify-center gap-1.5 border-t border-black/[0.06] py-2 text-caption font-medium text-[#027eb5] transition-colors group-hover:bg-[#f5f6f6]">
        <ExternalLink className="h-3.5 w-3.5" /> Open in Google Maps
      </div>
    </a>
  );
}

// WhatsApp's look for the inbox chat: beige wallpaper with faint line drawings
// (small clouds and hearts), white date chips
const WA_HEART = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 3c-2-3-7-1.5-5.5 2.5 1 2.5 5.5 5.5 5.5 5.5s4.5-3 5.5-5.5C7 1.5 2 0 0 3z"/>`;
const WA_CLOUD = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M2 10a6 6 0 0 1 3-9 7 7 0 0 1 12 1 5 5 0 0 1 3 9H4a3 3 0 0 1-2-1z"/>`;
const WA_DOODLES = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" fill="none" stroke="#cfc6b8" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.6">${[
  WA_CLOUD(30, 40, 1.3), WA_HEART(60, 86), WA_CLOUD(146, 140, 1.1), WA_HEART(170, 176, 0.8),
  WA_CLOUD(130, 30), WA_CLOUD(40, 150, 0.8), WA_CLOUD(186, 92, 0.6), WA_CLOUD(92, 196, 0.55),
  WA_HEART(100, 40), WA_HEART(176, 64, 0.7), WA_HEART(22, 108, 0.8), WA_HEART(104, 120), WA_HEART(200, 196, 0.7), WA_HEART(64, 196, 0.6),
].join("")}</svg>`;
const WA_WALLPAPER = { backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(WA_DOODLES)}")`, backgroundSize: "220px 220px" };
function WaDay({ label }) {
  return (
    <div className="my-3 flex justify-center">
      <span className="rounded-md bg-white px-3 py-1 text-caption text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">{label}</span>
    </div>
  );
}

function ChatThread({ chat, lead, name, now, scrollKey }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [chat.id, scrollKey]);
  let lastDay = null;
  let lastSender = null;
  return (
    <div ref={ref} className="flex-1 min-h-0 overflow-y-auto bg-[#efeae2]" style={WA_WALLPAPER}>
      <div className="mx-auto max-w-[760px] px-5 md:px-8 py-5">
        {chat.messages.map((m) => {
          const day = dayLabel(m.at, now);
          const showDay = day !== lastDay;
          lastDay = day;
          if (m.from === "event") {
            lastSender = null;
            const Icon = { missed: PhoneMissed, call: PhoneCall, stage: ArrowRightLeft, resolved: CircleCheck }[m.icon] || Clock;
            return (
              <React.Fragment key={m.id}>
                {showDay && <WaDay label={day} />}
                <div className="flex justify-center py-1.5">
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-caption tabular-nums ${m.icon === "missed" ? "border-red-100 bg-red-50/60 text-red-700" : "border-transparent bg-white text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]"}`}>
                    <Icon className="h-3 w-3" />
                    {m.text}
                    <span className="opacity-60">· {fmtTime(m.at)}</span>
                  </span>
                </div>
              </React.Fragment>
            );
          }
          const mine = m.from !== "lead";
          const sender = m.from === "lead" ? firstName({ name }) : "You";
          const showSender = sender !== lastSender || showDay;
          lastSender = sender;
          const tone = !mine ? "bg-white text-[#111b21] rounded-tl-sm" : "bg-[#d9fdd3] text-[#111b21] rounded-tr-sm";
          return (
            <React.Fragment key={m.id}>
              {showDay && <WaDay label={day} />}
              <div className={`flex ${mine ? "justify-end" : "justify-start"} ${showSender ? "mt-3" : "mt-1"}`}>
                <div className="max-w-[76%]">
                  {showSender && mine && (
                    <div className="mb-1 text-right text-caption text-ink-4">{sender}</div>
                  )}
                  <div className={`rounded-lg px-3 py-1.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] text-body leading-relaxed whitespace-pre-line break-words ${tone}`}>
                    <MessageBody m={m} />
                    <div className="mt-0.5 flex items-center justify-end gap-1 text-micro text-[#667781] tabular-nums">
                      {fmtTime(m.at)}
                      {mine && <Ticks state={m.ticks} />}
                    </div>
                  </div>
                  {m.error && <div className="mt-1 text-right text-caption text-red-700">Not delivered: {m.error}</div>}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Details pane ---------- */

function InboxDetails({ chat, lead, now, actions, onOpenRecord, onCreateLead }) {
  const [doneAnchor, setDoneAnchor] = useState(null);
  const [force, setForce] = useState(null);
  const closeDone = useCallback(() => setDoneAnchor(null), []);
  if (!lead)
    return (
      <div className="p-5">
        <div className="text-body font-medium">{chat.contact?.name}</div>
        <div className="text-small text-ink-4 tabular-nums">{chat.contact?.phone}</div>
        <div className="mt-5 rounded-lg border border-dashed border-line-control p-4 text-center">
          <div className="text-body">Not a lead yet</div>
          <div className="mt-1 text-small text-ink-4">Add this contact to track the conversation.</div>
          <PrimaryButton onClick={onCreateLead} className="mt-3 inline-flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" /> Create lead</PrimaryButton>
        </div>
      </div>
    );
  const { set } = actions;
  const born = lead.careKind === "B";
  const hasUpcoming = lead.stage !== "Lost" && (lead.nextFollowUp || lead.needsReply);
  const overdue = hasUpcoming && (lead.needsReply || lead.nextFollowUp < now);
  const today = hasUpcoming && !overdue && dayDiff(lead.nextFollowUp, now) === 0;
  return (
    <div className="p-4">
      <div className="text-small font-medium text-ink-4 mb-1">Stage</div>
      <EditSelect value={lead.stage} options={STAGES.map((s) => s.id)} render={(v) => <DotLabel dot={STAGE_DOT[v]}>{v}</DotLabel>} onSave={actions.changeStage} />

      <div className="mt-4 text-small font-medium text-ink-4 mb-1">Key facts</div>
      <div className="space-y-0.5">
        {born ? (
          <DetailRow icon={Baby} label="Baby age" auto>
            <ReadOnly><span className="tabular-nums text-ink">{babyAge(lead, now)}{lead.babies > 1 ? " · twins" : ""}</span></ReadOnly>
          </DetailRow>
        ) : (
          <DetailRow icon={Calendar} label="Due date">
            <EditDate value={lead.dueDate} emptyLabel="Set due date" onSave={(d) => d && set({ dueDate: d })} display={(d) => fmtShortDate(d)} />
          </DetailRow>
        )}
        <DetailRow icon={Building2} label="Hospital">
          <EditSelect value={lead.hospital} options={HOSPITALS} searchable emptyLabel="Set hospital" onSave={(v) => set({ hospital: v })} />
        </DetailRow>
        <DetailRow icon={MapPin} label="Zone">
          <EditSelect value={lead.zone} options={ZONES} searchable emptyLabel="Set zone" onSave={(v) => set({ zone: v })} />
        </DetailRow>
        <DetailRow icon={Package} label="Package">
          <EditSelect value={lead.package} options={PACKAGE_OPTIONS} width={180} emptyLabel="Set interest" onSave={(v) => set({ package: v })} />
        </DetailRow>
        <DetailRow icon={Megaphone} label="Source">
          <EditSelect value={lead.source} options={SOURCES} render={(v) => <span className="inline-flex items-center gap-1.5"><span className="text-ink-4"><SourceIcon source={v} /></span>{v}</span>} onSave={(v) => set({ source: v })} />
        </DetailRow>
        <DetailRow icon={Flag} label="Priority">
          <EditSelect value={leadPriority(lead)} options={PRIORITIES} width={160} render={(v) => <DotLabel dot={PRIORITY_DOT[v]}>{v}</DotLabel>} onSave={(v) => set({ priority: v })} />
        </DetailRow>
      </div>

      <div className="mt-4 text-small font-medium text-ink-4 mb-1.5">Next step</div>
      {hasUpcoming ? (
        <div className={`rounded-xl border px-3 py-2.5 ${overdue ? "border-red-200 bg-red-50/50" : today ? "border-amber-200 bg-amber-50/50" : "border-line"}`}>
          <div className="text-body leading-snug">{lead.needsReply ? "Reply on WhatsApp" : lead.nextAction || NEXT_ACTION_BY_STAGE[lead.stage]}</div>
          <div className="mt-0.5 flex items-center justify-between">
            <FollowUp lead={lead} now={now} />
            <button onClick={(e) => setDoneAnchor(e.currentTarget)} className="h-6 rounded-md border border-line-control bg-white px-2 text-small inline-flex items-center gap-1 hover:bg-surface-subtle"><Check className="h-3 w-3" /> Done</button>
          </div>
        </div>
      ) : (
        <div className="text-body text-ink-4">Nothing scheduled</div>
      )}

      <button onClick={() => onOpenRecord(lead.id)} className="mt-5 inline-flex items-center gap-1 text-body text-ink hover:underline underline-offset-2 decoration-line-heavy">
        Open full record <ArrowRight className="h-3.5 w-3.5" />
      </button>

      {doneAnchor && <DoneOutcomeMenu anchor={doneAnchor} onClose={closeDone} onPick={(o) => { if (actions.done(o)) setForce(o); }} />}
      {force && (
        <NextFollowUpModal
          lead={lead}
          outcome={force}
          onSave={(when, action) => {
            set({ nextFollowUp: when, nextAction: action, needsReply: false }, { id: uid(), type: "followup", by: ME, at: new Date(), when, action });
            setForce(null);
          }}
          onCancel={() => setForce(null)}
        />
      )}
    </div>
  );
}

/* ---------- Page ---------- */

// A chat needs a reply when the lead spoke last or called and we missed it
const lastTalk = (c) => { for (let i = c.messages.length - 1; i >= 0; i--) if (c.messages[i].from !== "event") return c.messages[i]; return null; };
// Only the last 30 days count: older unanswered chats are from the old bot era and stay under All.
const NEEDS_REPLY_MAX_AGE = RECENT_MS;
const needsHumanReply = (c) => {
  if (c.status === "resolved") return false;
  const last = lastTalk(c);
  return last?.from === "lead" && Date.now() - last.at <= NEEDS_REPLY_MAX_AGE;
};

const INBOX_FILTERS = [
  { id: "all", label: "All", fn: () => true },
  { id: "unread", label: "Unread", fn: (c) => c.unread },
];

// Sends through /api/crm/whatsapp. Errors carry the server's own wording.
async function postWa(body) {
  const res = await fetch("/api/crm/whatsapp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (res.status === 401) {
    window.location.href = crmPath("/crm/login");
    throw new Error("Signed out");
  }
  if (!res.ok) {
    const e = new Error(j.error || `Couldn't send (error ${res.status}). Try again.`);
    e.windowClosed = !!j.windowClosed;
    throw e;
  }
  return j;
}

const fillTpl = (body, vars) => String(body || "").replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => (vars[Number(n) - 1] || "").trim() || `{{${n}}}`);
let templatesCache = null; // shown at once while the latest list loads

function TemplateDialog({ chat, lead, name, onClose, onSent }) {
  const [state, setState] = useState(() => (templatesCache ? { list: templatesCache, error: null, fresh: false } : null));
  const [pick, setPick] = useState(null);
  const [vars, setVars] = useState([]);
  const [links, setLinks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  // Always ask for the current list, so a template approved since the last open shows up
  useEffect(() => {
    let live = true;
    fetch("/api/crm/whatsapp?templates=1", { cache: "no-store" })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!live) return;
        if (ok) templatesCache = j.templates || [];
        setState((s) => (ok ? { list: j.templates || [], error: null, fresh: true } : { list: s?.list || [], error: j.error || "Couldn't load templates.", fresh: true }));
      })
      .catch(() => live && setState((s) => ({ list: s?.list || [], error: "Couldn't load templates. Check your connection and try again.", fresh: true })));
    return () => { live = false; };
  }, []);
  const choose = (t) => {
    setPick(t);
    setError(null);
    // {{1}} is the customer's first name, unless the chat only has a phone number
    const first = /^[+\d]/.test(String(name || "").trim()) ? "" : firstName({ name });
    setVars(Array.from({ length: t.params }, (_, i) => (i === 0 ? first : "")));
    setLinks((t.links || []).map(() => ""));
  };
  const send = async (e) => {
    e.preventDefault();
    if (!pick || busy) return;
    if (vars.some((v) => !v.trim())) return setError(`Fill in all ${pick.params} value${pick.params === 1 ? "" : "s"}.`);
    const noLink = (pick.links || []).find((_, i) => !(links[i] || "").trim());
    if (noLink) return setError(`Add the link for the "${noLink.text}" button.`);
    setBusy(true);
    setError(null);
    try {
      const j = await postWa({ action: "template", phone: chat.phone, name: pick.name, language: pick.language, vars, links });
      onSent(j, j.message?.message || fillTpl(pick.body, vars));
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  const usable = (state?.list || []).filter((t) => t.supported);
  const unusable = (state?.list || []).filter((t) => !t.supported);
  const label = (t) => t.name.replace(/_/g, " ");
  return (
    <Modal title={`Send a template · ${name}`} onClose={busy ? null : onClose} width={600}>
      <form onSubmit={send} className="flex flex-col max-h-[calc(88vh-5rem)]" aria-busy={busy}>
        <div className="p-5 space-y-4 overflow-y-auto min-h-0">
        <p className="text-body text-ink-3">
          {chat.windowOpen ? "Templates are approved messages from WhatsApp Manager." : `${chat.lastInboundAt ? `It's been more than 24 hours since ${lead ? firstName({ name }) : "this customer"}'s last message` : `${lead ? firstName({ name }) : "This customer"} hasn't messaged you yet`}, so WhatsApp only allows an approved template. Once they reply you can write freely${chat.lastInboundAt ? " again" : ""}.`}
        </p>
        {!state ? (
          <div className="text-body text-ink-4">Loading approved templates…</div>
        ) : (
          <>
            {state.error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-small text-red-800">{state.error}</div>}
            {usable.length === 0 && !state.error && state.fresh && (
              <div className="rounded-md border border-line px-3 py-3 text-body text-ink-3">No approved templates the CRM can send. Create one in WhatsApp Manager (Message templates) and wait for approval.</div>
            )}
            {(usable.length > 0 || unusable.length > 0) && (
              <div role="radiogroup" aria-label="Template" className="max-h-56 overflow-y-auto rounded-lg border border-line divide-y divide-line-subtle">
                {usable.map((t) => {
                  const on = pick?.name === t.name && pick?.language === t.language;
                  return (
                    <button type="button" role="radio" aria-checked={on} key={`${t.name}-${t.language}`} onClick={() => choose(t)} className={`w-full text-left px-3 py-2.5 ${on ? "bg-surface-hover" : "hover:bg-surface-subtle"}`}>
                      <div className="flex items-center gap-2 text-body font-medium">
                        {on && <Check className="h-3.5 w-3.5" />}
                        {label(t)}
                        <span className="text-caption font-normal text-ink-4">{t.language} · {t.category.toLowerCase()}{t.params ? ` · ${t.params} value${t.params === 1 ? "" : "s"}` : ""}{t.links?.length ? " · link" : ""}</span>
                      </div>
                      <div className="mt-0.5 text-small text-ink-3 line-clamp-2">{t.body}</div>
                    </button>
                  );
                })}
                {unusable.map((t) => (
                  <div key={`${t.name}-${t.language}`} aria-disabled="true" className="px-3 py-2.5 opacity-60">
                    <div className="flex flex-wrap items-center gap-x-2 text-body font-medium text-ink-3">
                      {label(t)}
                      <span className="text-caption font-normal text-ink-4">Can&apos;t send from the CRM: {String(t.reason || "").toLowerCase()}</span>
                    </div>
                    <div className="mt-0.5 text-small text-ink-4 line-clamp-1">{t.body}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {pick && (
          <>
            {(pick.params > 0 || pick.links?.length > 0) && (
              <div className="grid gap-2 sm:grid-cols-2">
                {vars.map((v, i) => (
                  <label key={`v${i}`} className="block text-small text-ink-4">
                    {`{{${i + 1}}}`}{pick.examples?.[i] ? ` · e.g. ${pick.examples[i]}` : ""}
                    <input value={v} placeholder={pick.examples?.[i] || ""} onChange={(e) => setVars((vs) => vs.map((x, j) => (j === i ? e.target.value : x)))} className="mt-1 w-full h-8 rounded-md border border-line-control px-2 text-body text-ink outline-none focus:border-line-heavy" />
                  </label>
                ))}
                {(pick.links || []).map((l, i) => (
                  <label key={`l${i}`} className="block text-small text-ink-4 sm:col-span-2">
                    &quot;{l.text}&quot; button link
                    <input value={links[i] || ""} placeholder={l.example || `${l.prefix}…`} onChange={(e) => setLinks((ls) => ls.map((x, j) => (j === i ? e.target.value : x)))} className="mt-1 w-full h-8 rounded-md border border-line-control px-2 text-body text-ink outline-none focus:border-line-heavy" />
                    <span className="mt-0.5 block text-caption text-ink-4">Paste the full link, or just the part after {l.prefix}</span>
                  </label>
                ))}
              </div>
            )}
            <div>
              <div className="text-small text-ink-4 mb-1">Preview</div>
              <div className="max-h-48 overflow-y-auto rounded-2xl rounded-br-md bg-[#DCF3E3] px-3.5 py-2 text-body text-[#173A26] whitespace-pre-line">{fillTpl(pick.body, vars)}</div>
              {pick.buttons?.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {pick.buttons.map((b) => <span key={b} className="rounded-md border border-line bg-white px-2 py-1 text-small text-[#1D7A4C]">{b}</span>)}
                </div>
              )}
            </div>
          </>
        )}
        {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-small text-red-800">{error}</div>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
          <SecondaryButton type="button" onClick={onClose} disabled={busy}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={!pick || busy}>{busy ? "Sending…" : "Send template"}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

// Reply box for a real WhatsApp conversation: free text inside the 24-hour
// window (with the "/" quick replies), an approved template outside it.
function InboxComposer({ chat, lead, name, canSend, blockedReason, sending, error, onSend, onTemplate }) {
  const [text, setText] = useState("");
  const [tplIdx, setTplIdx] = useState(0);
  const ref = useRef(null);
  const fileRef = useRef(null);
  const [photo, setPhoto] = useState(null); // { dataUrl, name }: sent as a WhatsApp photo with the text as caption
  const [photoError, setPhotoError] = useState(null);
  useEffect(() => {
    if (error?.text) setText(error.text); // a failed message comes back to the box
    if (error?.photo) setPhoto(error.photo);
  }, [error]);
  const pickPhoto = (file) => {
    setPhotoError(null);
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) return setPhotoError("WhatsApp takes JPEG or PNG photos.");
    if (file.size > 3 * 1024 * 1024) return setPhotoError("The photo must be under 3 MB.");
    const reader = new FileReader();
    reader.onload = () => { setPhoto({ dataUrl: reader.result, name: file.name }); ref.current?.focus(); };
    reader.onerror = () => setPhotoError("Couldn't read that photo.");
    reader.readAsDataURL(file);
  };
  // The box grows with the message (up to about 12 lines), so a picked quick reply shows in full
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 288)}px`;
  }, [text]);
  const composerLead = lead || { name, package: null, services: [], careStart: null, shiftType: null };
  const slash = /^\/[^\n/]*$/.test(text);
  const q = slash ? text.slice(1).toLowerCase() : "";
  const quick = quickRepliesFor(q);
  const pickQuick = (t) => {
    setText(fillQuickReply(t.text, composerLead));
    if (t.image) setPhoto({ dataUrl: t.image, name: `${t.name} image` });
    setTplIdx(0);
    setTimeout(() => ref.current?.focus(), 0);
  };
  const submit = () => {
    const v = text.trim();
    if ((!v && !photo) || slash || sending) return;
    if (photo && v.length > 1024) return setPhotoError("With a photo, the message can be at most 1024 characters.");
    onSend(v, photo);
    setText("");
    setPhoto(null);
    setPhotoError(null);
  };
  let notice = null;
  if (chat.optedOut) notice = `${firstName({ name })} replied STOP, so WhatsApp messages to this number are blocked. They can reply START to receive messages again.`;
  else if (!canSend) notice = blockedReason || "Sending isn't available right now.";
  const closed = !chat.optedOut && canSend && !chat.windowOpen;
  return (
    <div className="bg-[#f0f2f5] px-4 md:px-8 py-3">
      {notice ? (
        <div role="status" className="rounded-lg border border-line bg-surface-subtle px-3 py-2.5 text-body text-ink-3">{notice}</div>
      ) : closed ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2.5 flex items-center gap-3 flex-wrap">
          <span className="flex-1 min-w-[220px] text-body text-ink-2">
            {chat.lastInboundAt ? `More than 24 hours since ${lead ? firstName({ name }) : "this customer"}'s last message.` : `${lead ? firstName({ name }) : "This customer"} hasn't messaged you yet.`} WhatsApp only allows an approved template until they reply.
          </span>
          <PrimaryButton onClick={onTemplate} className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> Send a template</PrimaryButton>
        </div>
      ) : (
        <div className="relative rounded-xl border border-transparent bg-white focus-within:border-[#00a884] transition-colors duration-150">
          {slash && quick.length > 0 && (
            <div className="absolute left-2 bottom-full mb-2 w-96 max-w-[calc(100vw-3rem)] max-h-80 overflow-y-auto overscroll-contain rounded-lg border border-line-control bg-white p-1 shadow-pop z-20">
              <MenuHeading>Quick replies</MenuHeading>
              {quick.map((t, i) => (
                <button key={t.id} ref={i === tplIdx ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined} onMouseEnter={() => setTplIdx(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pickQuick(t)} className={`w-full flex items-start gap-2 px-2 py-1.5 rounded-md text-body text-left ${i === tplIdx ? "bg-surface-hover" : ""}`}>
                  <Slash className="h-3 w-3 mt-1 shrink-0 text-ink-4" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">{t.name}{t.image && <ImageIcon className="h-3 w-3 text-ink-4" aria-label="with image" />}</span>
                    <span className="block truncate text-small text-ink-4">{fillQuickReply(t.text, composerLead)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          {photo && (
            <div className="flex items-center gap-2 px-3 pt-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element -- local data: preview */}
              <img src={photo.dataUrl} alt="" className="h-14 w-14 rounded-md object-cover border border-line" />
              <span className="flex-1 min-w-0 truncate text-small text-ink-3">{photo.name} · the message below goes as its caption</span>
              <button onClick={() => setPhoto(null)} aria-label="Remove photo" className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center text-ink-4 hover:bg-surface-hover hover:text-ink">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2 px-3 pb-2.5 pt-2">
            <textarea
              ref={ref}
              rows={2}
              value={text}
              aria-label={`Reply to ${name} on WhatsApp`}
              onChange={(e) => { setText(e.target.value); setTplIdx(0); }}
              onKeyDown={(e) => {
                if (slash && quick.length) {
                  if (e.key === "ArrowDown") { e.preventDefault(); setTplIdx((i) => Math.min(i + 1, quick.length - 1)); return; }
                  if (e.key === "ArrowUp") { e.preventDefault(); setTplIdx((i) => Math.max(i - 1, 0)); return; }
                  if (e.key === "Enter") { e.preventDefault(); pickQuick(quick[tplIdx]); return; }
                  if (e.key === "Escape") { e.stopPropagation(); setText(""); return; }
                }
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
              }}
              placeholder="Reply on WhatsApp… type / for quick replies"
              className="flex-1 resize-none overflow-y-auto bg-transparent text-body leading-relaxed outline-none focus-visible:outline-none placeholder:text-ink-placeholder"
            />
            <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
            <button onClick={() => fileRef.current?.click()} title="Attach a photo (e.g. payment QR code)" aria-label="Attach a photo" className="h-8 w-8 shrink-0 rounded-md flex items-center justify-center text-ink-4 hover:bg-surface-hover hover:text-ink">
              <ImageIcon className="h-4 w-4" />
            </button>
            <button onClick={onTemplate} title="Send an approved template" aria-label="Send an approved template" className="h-8 w-8 shrink-0 rounded-md flex items-center justify-center text-ink-4 hover:bg-surface-hover hover:text-ink">
              <FileText className="h-4 w-4" />
            </button>
            <button onClick={submit} disabled={(!text.trim() && !photo) || slash || sending} className="h-8 shrink-0 rounded-md px-3 text-small font-medium flex items-center gap-1.5 bg-[#00a884] text-white hover:bg-[#008f72] transition-colors duration-150 disabled:opacity-35">
              <Send className="h-3.5 w-3.5" /> {sending ? "Sending…" : "Send"}
            </button>
          </div>
        </div>
      )}
      {photoError && <div role="alert" className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-small text-red-800">{photoError}</div>}
      {error && <div role="alert" className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-small text-red-800">Not sent. {error.message}</div>}
    </div>
  );
}

// The chat with the newest message
const latestChatId = (chats) => chats.reduce((best, c) => (!best || (lastMessage(c)?.at || 0) > (lastMessage(best)?.at || 0) ? c : best), null)?.id;

function InboxPage({ chats, wa, onContactRead, leads, setLeads, setFollowups, now, showToast, dismissToast, onOpenRecord, setTimelines, timelines, resetKey, openRequest, onSent, onReload, onChatDeleted }) {
  const [filter, setFilter] = useState("all");
  // Clicking Inbox in the sidebar always lands on All, with the latest chat open
  useEffect(() => {
    if (!resetKey) return;
    setFilter("all");
    setSelectedId((id) => (chats.some((c) => c.id === id) ? id : latestChatId(chats)));
  }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(() => latestChatId(chats));
  // Opened before the messages finished loading: open the newest chat once they arrive
  const autoPicked = useRef(chats.length > 0);
  useEffect(() => {
    if (autoPicked.current || !chats.length) return;
    autoPicked.current = true;
    setSelectedId((id) => id || latestChatId(chats));
  }, [chats]);
  const [pendingStage, setPendingStage] = useState(null);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  // Sent here from My day: open that customer's chat, ready to reply
  useEffect(() => {
    if (!openRequest) return;
    setFilter("all");
    setQuery("");
    setSelectedId(openRequest.id);
    setMobileShowChat(true);
  }, [openRequest?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sending, setSending] = useState(null); // { chatId, text, at }
  const [sendError, setSendError] = useState(null); // { chatId, text, message }
  const [tplOpen, setTplOpen] = useState(false);
  const [listLimit, setListLimit] = useState(60);

  const counts = Object.fromEntries(INBOX_FILTERS.map((f) => [f.id, chats.filter(f.fn).length]));
  const q = query.trim().toLowerCase();
  const leadOf = (c) => (c.leadId ? leads.find((l) => l.id === c.leadId) : null);
  const typed = typedPhone(query);
  const list = chats
    .filter(INBOX_FILTERS.find((f) => f.id === filter).fn)
    .filter((c) => {
      if (!q || c.id === typed) return true;
      const l = leadOf(c);
      return l ? leadMatchesSearch(l, q) : c.phone.includes(q.replace(/\D/g, "") || "~");
    })
    .sort((a, b) => {
      if (filter === "unread") return (a.waitingSince || Infinity) - (b.waitingSince || Infinity) || (lastMessage(b)?.at || 0) - (lastMessage(a)?.at || 0);
      return (lastMessage(b)?.at || 0) - (lastMessage(a)?.at || 0);
    });

  // Searching also finds leads with no chat yet, and any whole number typed in, to message first
  const started = new Set(q ? chats.flatMap((c) => [c.id, c.leadId]) : []);
  const newPhones = q && wa.loaded
    ? [...new Set([typed, ...leads.filter((l) => !started.has(l.id) && leadMatchesSearch(l, q)).map((l) => waKey(l.phone))])].filter((p) => p && canStartChat(p) && !started.has(p)).slice(0, 20)
    : [];
  const newChats = newPhones.length ? startChats({ wa, leads, phones: newPhones }) : [];

  const baseChat = chats.find((c) => c.id === selectedId) || (wa.loaded && canStartChat(selectedId) ? startChats({ wa, leads, phones: [selectedId] })[0] : null);
  // The message being sent shows straight away, marked as sending
  const chat = baseChat && sending?.chatId === baseChat.id ? { ...baseChat, messages: [...baseChat.messages, { id: "sending", from: "agent", text: sending.text, at: sending.at, ticks: "sending" }] } : baseChat;
  const lead = chat ? leadOf(chat) : null;
  const name = chat ? chatName(chat, leads) : "";
  const timeline = lead ? timelines[lead.id] || buildTimeline(lead) : [];

  const updateLead = (id, patch) => setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const logEvent = (id, ev, transform) =>
    setTimelines((t) => {
      const l = leads.find((x) => x.id === id);
      const cur = t[id] || (l ? buildTimeline(l) : []);
      return { ...t, [id]: transform ? transform(cur) : [ev, ...cur] };
    });
  const actions = useRecordActions({ lead: lead || { id: null, name: "", stage: "New" }, timeline, onUpdate: updateLead, onEvent: logEvent, showToast, dismissToast, onRequestStage: (id, stage) => setPendingStage({ ids: [id], stage }) });

  // Opening a conversation marks it read, remembered on the lead
  const select = (id) => {
    setSelectedId(id);
    setSendError(null);
    setMobileShowChat(true);
    const c = chats.find((x) => x.id === id);
    const l = c && leadOf(c);
    if (c?.unread) {
      if (l) updateLead(l.id, { inboxReadAt: new Date() });
      else onContactRead(c.phone); // no lead to save it on
    }
  };
  useEffect(() => {
    // A new message arriving in the open conversation is read already
    if (!baseChat?.unread) return;
    if (lead) updateLead(lead.id, { inboxReadAt: new Date() });
    else onContactRead(baseChat.phone);
  }, [baseChat?.lastInboundAt?.getTime?.()]); // eslint-disable-line react-hooks/exhaustive-deps

  const afterSent = (c, j, shown) => {
    playChatSound("sent");
    onSent(j.message);
    const l = leadOf(c);
    const at = new Date(j.message.created_at);
    if (l) {
      logEvent(l.id, { id: uid(), type: "whatsapp", by: ME, at, messages: [{ from: "agent", text: shown, at }] });
      updateLead(l.id, { lastActivity: { type: "WhatsApp", at, by: ME, none: false }, needsReply: false, inboxReadAt: at });
    }
    if (j.warning) showToast(j.warning);
  };

  const send = async (text, photo) => {
    if (!chat || sending) return;
    const c = baseChat;
    setSendError(null);
    setSending({ chatId: c.id, text: photo ? (text ? `📷 Photo
${text}` : "📷 Photo") : text, at: new Date() });
    try {
      const j = await postWa(photo ? { action: "image", phone: c.phone, text, image: photo.dataUrl } : { action: "send", phone: c.phone, text });
      afterSent(c, j, j.message?.message || text);
    } catch (err) {
      setSendError({ chatId: c.id, text, photo, message: err.message });
      if (err.windowClosed) onReload();
    } finally {
      setSending(null);
    }
  };

  const [deleting, setDeleting] = useState(false);
  const deleteChat = async () => {
    const c = baseChat;
    if (!c || deleting) return;
    if (!window.confirm(`Delete the whole WhatsApp chat with ${name}? This removes the messages from the CRM for everyone and can't be undone. The customer still has them on their phone, and the lead stays.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/crm/whatsapp?phone=${encodeURIComponent(c.phone)}`, { method: "DELETE" });
      if (res.status === 401) return void (window.location.href = crmPath("/crm/login"));
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || `Couldn't delete the chat (error ${res.status}).`);
      onChatDeleted(c.phone);
      setSelectedId(latestChatId(chats.filter((x) => x.id !== c.id)));
      setMobileShowChat(false);
      showToast(`Chat with ${name} deleted`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setDeleting(false);
    }
  };

  // A number with messages but no lead (its lead was deleted): add it properly
  const createLead = () => {
    const t = Date.now();
    const nextNo = Math.max(0, ...leads.map((l) => l.customerNo || 0)) + 1;
    const firstCall = { id: uid(), leadId: `N${t}`, type: "Call", action: NEXT_ACTION_BY_STAGE.New, due: workHours(roundQuarter(new Date(t + 3600000))), owner: ME, status: "open", createdAt: new Date(t) };
    const lastIn = chat.lastInboundAt || lastMessage(chat)?.at || new Date(t);
    const nl = {
      id: `N${t}`, customerNo: nextNo, customerId: customerId(nextNo), name: "WhatsApp contact", phone: chat.phone, priority: null, createdAt: new Date(t),
      stage: "New", careKind: "P", dueDate: null, babyDob: null, babies: 1, birthWeights: [], currentWeights: [], services: [], shiftType: null, shiftHours: null,
      careStart: null, careEnd: null, package: null, hospital: null, zone: null, address: "", source: "WhatsApp", score: 50, tag: null,
      lastActivity: { type: "WhatsApp", at: lastIn, by: null, none: false, inbound: true, uncontacted: true }, unread: 0, needsReply: needsHumanReply(chat),
      nextFollowUp: firstCall.due, nextAction: firstCall.action, lostReason: null, deferredUntil: null, deferNote: "", paymentStatus: "Not sent", amountPaid: 0,
      bookingStatus: "Not booked", paymentLinkOpened: false, inboxReadAt: new Date(t),
    };
    setLeads((prev) => [nl, ...prev]);
    setFollowups?.((fs) => [...fs, firstCall]);
    showToast(`Added as a lead (${nl.customerId}). Open the record to add their name and details.`);
  };

  const careLine = lead ? [lead.careUnknown ? null : `${careLabel(lead, now)}${lead.babies > 1 ? " · twins" : ""}`, lead.phone].filter(Boolean).join(" · ") : chat?.phone ? showPhone(chat.phone) : "";
  const quiet = wa.loaded ? quietFor(wa, now) : null;

  return (
    <div className="flex h-[calc(100dvh-48px)] md:h-[100dvh]">
      {/* ---------- Pane 1: list ---------- */}
      <div className={`w-full md:w-[340px] shrink-0 flex-col border-r border-line bg-white ${mobileShowChat ? "hidden md:flex" : "flex"}`}>
        <div className="shrink-0 px-3 pt-3 pb-2">
          <h1 className="px-1 text-title-sm font-semibold tracking-[-0.01em] text-[#111b21]">Inbox</h1>
          <label className="mt-2.5 h-9 flex items-center gap-2.5 rounded-lg bg-[#f0f2f5] px-3 text-body">
            <Search className="h-4 w-4 shrink-0 text-[#54656f]" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setQuery(""); } }} placeholder="Search or type a number to chat" aria-label="Search chats by name, phone or ID, or type a number to start a chat" className="flex-1 min-w-0 bg-transparent text-[#111b21] outline-none focus-visible:outline-none placeholder:text-[#667781]" />
            {query && <button onClick={() => setQuery("")} className="text-[#54656f] hover:text-[#111b21]" aria-label="Clear search"><X className="h-3.5 w-3.5" /></button>}
          </label>
        </div>
        {wa.error && (
          <div role="alert" className="mx-2.5 mb-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-small text-red-800">
            {wa.loaded ? "Couldn't refresh messages. Showing what was loaded earlier." : "Couldn't load WhatsApp messages."}{" "}
            <button onClick={onReload} className="underline underline-offset-2">Retry</button>
          </div>
        )}
        {!wa.error && quiet != null && quiet > 2 * DAY && (
          <div role="status" className="mx-2.5 mb-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-small text-amber-900">
            No customer message for {Math.floor(quiet / DAY)} days. If that&apos;s unexpected, check the webhook in Meta&apos;s WhatsApp settings.
          </div>
        )}
        <div className="px-2.5 pb-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {INBOX_FILTERS.map((f) => (
            <button key={f.id} onClick={() => { setFilter(f.id); setListLimit(60); }} className={`h-7 shrink-0 rounded-full px-2.5 text-small inline-flex items-center gap-1 transition-colors duration-150 ${filter === f.id ? "bg-[#d9fdd3] text-[#008069] font-medium" : "bg-[#f0f2f5] text-[#54656f] hover:bg-[#e9edef]"}`}>
              {f.label}
              {f.id === "unread" && <span className={`tabular-nums ${filter === f.id ? "text-[#008069]/70" : "text-[#667781]"}`}>{counts[f.id]}</span>}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pb-2">
          {!wa.loaded && !wa.error && <div className="px-3 py-10 text-center text-small text-ink-4">Loading conversations…</div>}
          {list.slice(0, listLimit).map((c) => {
            const nm = chatName(c, leads);
            const last = lastMessage(c);
            const sel = c.id === selectedId;
            const waiting = c.waitingSince && needsHumanReply(c);
            const right = waiting ? (
              <span className={`tabular-nums ${waitTone(now - c.waitingSince)}`}>{shortAgo(now - c.waitingSince)}</span>
            ) : (
              <span className={`tabular-nums ${c.unread ? "text-[#1fa855] font-medium" : "text-[#667781]"}`}>{last ? shortAgo(now - last.at) : ""}</span>
            );
            return (
              <button key={c.id} onClick={() => select(c.id)} className={`w-full text-left pl-3 flex items-center gap-3 transition-colors duration-150 ${sel ? "bg-[#f0f2f5]" : "hover:bg-[#f5f6f6]"}`}>
                <span className="h-12 w-12 shrink-0 rounded-full bg-[#dfe5e7] text-[#54656f] flex items-center justify-center text-body font-medium tracking-wide">{initials(nm)}</span>
                <span className="min-w-0 flex-1 py-3 pr-3 border-b border-[#e9edef]">
                  <span className="flex items-baseline gap-2">
                    <span className="flex-1 truncate text-body-lg text-[#111b21]">{nm}</span>
                    <span className="text-caption">{right}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-2">
                    <span className={`flex-1 truncate text-body ${c.unread ? "text-[#111b21] font-medium" : "text-[#667781]"}`}>
                      {last?.from === "agent" ? "You: " : ""}
                      {last?.text}
                    </span>
                    {c.unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#25d366]" aria-label="Unread" />}
                  </span>
                </span>
              </button>
            );
          })}
          {list.length > listLimit && (
            <button onClick={() => setListLimit((n) => n + 100)} className="mt-1 w-full h-9 rounded-md text-small text-ink-3 hover:bg-surface-active">Show {Math.min(100, list.length - listLimit)} more of {list.length - listLimit}</button>
          )}
          {newChats.length > 0 && <div className="px-4 pt-4 pb-1 text-small font-medium text-[#008069]">Start a new chat</div>}
          {newChats.map((c) => {
            const l = leadOf(c);
            const nm = chatName(c, leads);
            return (
              <button key={c.id} onClick={() => select(c.id)} className={`w-full text-left pl-3 flex items-center gap-3 transition-colors duration-150 ${c.id === selectedId ? "bg-[#f0f2f5]" : "hover:bg-[#f5f6f6]"}`}>
                <span className="h-12 w-12 shrink-0 rounded-full bg-[#dfe5e7] text-[#54656f] flex items-center justify-center text-body font-medium tracking-wide">{initials(nm)}</span>
                <span className="min-w-0 flex-1 py-3 pr-3 border-b border-[#e9edef]">
                  <span className="block truncate text-body-lg text-[#111b21]">{nm}</span>
                  <span className="mt-0.5 block truncate text-body text-[#667781] tabular-nums">{l ? [showPhone(c.phone), l.source].filter(Boolean).join(" · ") : "Not a lead yet"}</span>
                </span>
              </button>
            );
          })}
          {wa.loaded && list.length === 0 && newChats.length === 0 && <div className="px-3 py-10 text-center text-small text-ink-4">{q ? (/^[+\d\s().-]+$/.test(q) ? "No match. Type the full number to start a new chat (with + and the country code if it's outside India)." : "No chats or leads match") : filter === "unread" ? "All caught up" : "No chats here"}</div>}
        </div>
      </div>

      {/* ---------- Pane 2: conversation ---------- */}
      <div className={`flex-1 min-w-0 flex-col ${mobileShowChat ? "flex" : "hidden md:flex"}`}>
        {chat ? (
          <>
            <div className="h-[60px] shrink-0 px-4 flex items-center gap-3 bg-[#f0f2f5]">
              <button onClick={() => setMobileShowChat(false)} className="md:hidden h-8 w-8 -ml-1 rounded-full flex items-center justify-center text-[#54656f] hover:bg-black/5" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
              <span className="h-10 w-10 shrink-0 rounded-full bg-[#dfe5e7] text-[#54656f] flex items-center justify-center text-small font-medium tracking-wide">{initials(name)}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-body-lg text-[#111b21]">{name}</div>
                <div className="text-small text-[#667781] tabular-nums truncate">{careLine}</div>
              </div>
              {chat.messages.length > 0 && (
                <button onClick={deleteChat} disabled={deleting} title="Delete chat" aria-label={`Delete chat with ${name}`} className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center text-[#54656f] hover:bg-black/5 hover:text-red-700 disabled:opacity-40">
                  <Trash2 className="h-[18px] w-[18px]" />
                </button>
              )}
            </div>

            <ChatThread chat={chat} lead={lead} name={name} now={now} scrollKey={chat.messages.length} />

            <div className="shrink-0 w-full bg-[#f0f2f5]">
              <InboxComposer
                key={chat.id}
                chat={chat}
                lead={lead}
                name={name}
                canSend={wa.canSend}
                blockedReason={wa.sendBlockedReason}
                sending={!!sending}
                error={sendError?.chatId === chat.id ? sendError : null}
                onSend={send}
                onTemplate={() => setTplOpen(true)}
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <MessageSquare className="h-5 w-5 text-ink-4 mb-2" />
            <div className="text-body font-medium">No chat selected</div>
            <div className="text-small text-ink-4 mt-1">Pick a conversation from the list.</div>
          </div>
        )}
      </div>

      {/* ---------- Pane 3: details ---------- */}
      {chat && (
        <aside aria-label="Contact details" className="hidden xl:block w-[260px] shrink-0 border-l border-line overflow-y-auto">
          <InboxDetails chat={chat} lead={lead} now={now} actions={actions} onOpenRecord={onOpenRecord} onCreateLead={createLead} />
        </aside>
      )}

      {tplOpen && chat && (
        <TemplateDialog
          chat={chat}
          lead={lead}
          name={name}
          onClose={() => setTplOpen(false)}
          onSent={(j, shown) => afterSent(baseChat, j, shown)}
        />
      )}

      {pendingStage && (
        <StageExtraModal
          pending={pendingStage}
          count={1}
          lead={leads.find((l) => l.id === pendingStage.ids[0])}
          onCancel={() => setPendingStage(null)}
          onConfirm={(extra) => {
            const id = pendingStage.ids[0];
            const l = leads.find((x) => x.id === id);
            if (pendingStage.stage === "Won") recordWin(id, extra);
            updateLead(id, stagePatch(l, pendingStage.stage, extra));
            logEvent(id, { id: uid(), type: "stage", from: l.stage, to: pendingStage.stage, by: ME, at: new Date(), extra: stageEventExtra(pendingStage.stage, extra) });
            setPendingStage(null);
          }}
        />
      )}
    </div>
  );
}

/* ==========================================================================
   FOLLOW-UPS — mock data
   ========================================================================== */

const FU_TYPES = ["Call", "WhatsApp", "Payment", "Consult"];
const FU_TYPE_COLOR = {
  Call: { block: "bg-blue-50 border-blue-400 text-blue-900", dot: "bg-blue-500" },
  WhatsApp: { block: "bg-emerald-50 border-emerald-500 text-emerald-900", dot: "bg-emerald-500" },
  Payment: { block: "bg-amber-50 border-amber-500 text-amber-900", dot: "bg-amber-500" },
  Consult: { block: "bg-brand/[0.07] border-brand text-brand-strong", dot: "bg-brand" },
};

// due: ["d", days, hour, minute] relative to today, or ["t", minutes from now] for later today

// [lead, type, action, days ago, hour, outcome, completed by, extra]

/* ---------- Helpers ---------- */

const fuGroup = (f, now) => {
  if (f.due < now) return "overdue"; // past its due time, same as My day
  const diff = istDayDiff(f.due, now);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff <= 6) return "week";
  return "later";
};
const FU_GROUPS = [
  { id: "overdue", label: "Overdue" },
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "week", label: "This week" },
  { id: "later", label: "Later" },
];

function FuTypeIcon({ type, size = "md" }) {
  const cls = "h-3.5 w-3.5";
  const icon = {
    Call: <Phone className={cls} strokeWidth={1.75} />,
    WhatsApp: <WhatsAppIcon className={cls} />,
    Payment: <IndianRupee className={cls} strokeWidth={1.75} />,
    Consult: <CalendarCheck className={cls} strokeWidth={1.75} />,
  }[type];
  return (
    <span title={type} className={`${size === "sm" ? "h-6 w-6" : "h-7 w-7"} shrink-0 rounded-md flex items-center justify-center bg-surface-hover text-ink-3`}>
      {icon}
    </span>
  );
}

const leadCareLine = (l, now) =>
  l ? [l.careUnknown ? (l.babies > 1 ? "Twins" : "") : `${l.careKind === "B" ? (babyAge(l, now) ? `Baby ${babyAge(l, now)}` : "Baby born") : (careStage(l, now).split(" · ")[1] ? `Expecting ${careStage(l, now).split(" · ")[1]}` : "Expecting")}${l.babies > 1 ? " · twins" : ""}`, l.package].filter(Boolean).join(" · ") : "";

const fuDueLabel = (f, now, group) => {
  if (group === "overdue") return { text: dueText({ due: f.due, overdueBy: now - f.due }, now).replace(/ · was .*/, ""), late: true };
  if (group === "today") return { text: fmtTime(f.due), late: f.due < now };
  if (group === "tomorrow") return { text: fmtTime(f.due), late: false };
  return { text: `${f.due.toLocaleDateString("en-GB", { weekday: "short" })} ${f.due.getDate()} · ${fmtTime(f.due)}`, late: false };
};

const primaryForType = (t) => ({ Call: "Call", WhatsApp: "WhatsApp", Payment: "Send link", Consult: "Reschedule" }[t]);

/* ---------- Modals ---------- */

function NextFollowUpTypedModal({ outcome, leadName, defaultType, onSave, onCancel }) {
  const [type, setType] = useState(defaultType || "Call");
  const [when, setWhen] = useState(() => toLocalInput(atTen(outcome === "Deferred" ? 7 : 2)));
  const [action, setAction] = useState("");
  return (
    <Modal title="Set next follow-up" onClose={onCancel} width={440}>
      <div className="p-5 space-y-4">
        <div className="text-body text-ink-3">
          {leadName} · logged as <Tag label={outcome} />. Open leads always need a next step.
        </div>
        <Field label="Type" required>
          <div className="flex flex-wrap gap-1.5">
            {FU_TYPES.map((t) => (
              <button key={t} type="button" onClick={() => setType(t)} className={`h-8 rounded-md border px-2.5 text-small inline-flex items-center gap-1.5 transition-colors duration-150 ${type === t ? "border-ink bg-surface-hover" : "border-line-control text-ink-3 hover:border-line-strong"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${FU_TYPE_COLOR[t].dot}`} />
                {t}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Due" required>
          <input autoFocus type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Action">
          <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. Call about the payment link" className={inputCls} />
        </Field>
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <SecondaryButton onClick={onCancel}>Cancel</SecondaryButton>
        <PrimaryButton disabled={!when} onClick={() => onSave({ type, due: new Date(when), action: action.trim() || `${type} follow-up` })}>
          Set follow-up
        </PrimaryButton>
      </div>
    </Modal>
  );
}

function NewFollowUpModal({ leads, onClose, onCreate }) {
  const [leadName, setLeadName] = useState("");
  const [type, setType] = useState("Call");
  const [when, setWhen] = useState(() => toLocalInput(atTen(1)));
  const [note, setNote] = useState("");
  const lead = leads.find((l) => l.name === leadName);
  return (
    <Modal title="New follow-up" onClose={onClose} width={480}>
      <div className="p-5 grid grid-cols-2 gap-x-4 gap-y-4">
        <Field label="Lead" required className="col-span-2">
          <SearchSelect value={leadName} onChange={setLeadName} options={leads.map((l) => l.name)} placeholder="Search leads" />
          {lead && <div className="mt-1.5 text-small text-ink-4 tabular-nums">{lead.customerId} · {lead.phone} · {leadCareLine(lead, new Date())}</div>}
        </Field>
        <Field label="Type" required className="col-span-2">
          <div className="flex flex-wrap gap-1.5">
            {FU_TYPES.map((t) => (
              <button key={t} type="button" onClick={() => setType(t)} className={`h-8 rounded-md border px-2.5 text-small inline-flex items-center gap-1.5 transition-colors duration-150 ${type === t ? "border-ink bg-surface-hover" : "border-line-control text-ink-3 hover:border-line-strong"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${FU_TYPE_COLOR[t].dot}`} />
                {t}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Due date and time" required className="col-span-2">
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Note" className="col-span-2">
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should happen on this follow-up?" className={`${inputCls} h-auto py-2 resize-none`} />
        </Field>
      </div>
      <div className="flex justify-end gap-2 px-5 py-4 border-t border-line">
        <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton disabled={!lead || !when} onClick={() => onCreate({ leadId: lead.id, type, due: new Date(when), owner: ME, action: note.trim() || `${type} follow-up` })}>
          Create follow-up
        </PrimaryButton>
      </div>
    </Modal>
  );
}

/* ---------- Calendar ---------- */

const CAL_START = 7;
const CAL_END = 24;
const SLOT_H = 26; // px per 30 min

function FollowUpCalendar({ items, leads, now, onMove, onOpenLead }) {
  const [weekOffset, setWeekOffset] = useState(0);
  const [dragId, setDragId] = useState(null);
  const [over, setOver] = useState(null);
  const monday = useMemo(() => {
    const d = startOfDay(new Date());
    const dow = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dow + weekOffset * 7);
    return d;
  }, [weekOffset]);
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * DAY));
  const slots = Array.from({ length: (CAL_END - CAL_START) * 2 }, (_, i) => i);
  const nameOf = (id) => leads.find((l) => l.id === id)?.name || "";

  const blocksFor = (day) => {
    const list = items.filter((f) => dayDiff(f.due, day) === 0).sort((a, b) => a.due - b.due);
    const bySlot = {};
    return list.map((f) => {
      const mins = f.due.getHours() * 60 + f.due.getMinutes();
      const slot = Math.min(Math.max(Math.floor((mins - CAL_START * 60) / 30), 0), slots.length - 1);
      bySlot[slot] = (bySlot[slot] || 0) + 1;
      return { f, slot, col: bySlot[slot] - 1 };
    }).map((b, _, arr) => ({ ...b, cols: arr.filter((x) => x.slot === b.slot).length }));
  };

  const nowMins = now.getHours() * 60 + now.getMinutes();
  const nowTop = ((nowMins - CAL_START * 60) / 30) * SLOT_H;

  return (
    <div className="h-full flex flex-col">
      <div className="px-5 md:px-8 pb-3 flex items-center gap-2">
        <span className="text-body font-medium tabular-nums">
          {fmtShortDate(days[0])} – {fmtShortDate(days[6])} {days[6].getFullYear()}
        </span>
        <div className="ml-2 flex items-center gap-1">
          <button onClick={() => setWeekOffset((w) => w - 1)} className="h-7 w-7 rounded-md border border-line-control flex items-center justify-center text-ink-3 hover:bg-surface-subtle" aria-label="Previous week"><ChevronLeft className="h-3.5 w-3.5" /></button>
          <button onClick={() => setWeekOffset(0)} className="h-7 rounded-md border border-line-control px-2 text-small text-ink-3 hover:bg-surface-subtle">This week</button>
          <button onClick={() => setWeekOffset((w) => w + 1)} className="h-7 w-7 rounded-md border border-line-control flex items-center justify-center text-ink-3 hover:bg-surface-subtle" aria-label="Next week"><ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
        <div className="ml-auto hidden md:flex items-center gap-3 text-caption text-ink-4">
          {FU_TYPES.map((t) => (
            <span key={t} className="inline-flex items-center gap-1"><span className={`h-2 w-2 rounded-sm ${FU_TYPE_COLOR[t].dot}`} />{t}</span>
          ))}
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-auto px-5 md:px-8 pb-8">
        <div className="min-w-[860px]">
          <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] sticky top-0 z-10 bg-white border-b border-line">
            <div />
            {days.map((d) => {
              const today = dayDiff(d, now) === 0;
              return (
                <div key={d.toISOString()} className="h-10 flex items-center justify-center gap-1.5 text-small">
                  <span className="text-ink-4">{d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                  <span className={`tabular-nums h-6 min-w-6 px-1 rounded-full flex items-center justify-center ${today ? "bg-ink text-white" : "text-ink"}`}>{d.getDate()}</span>
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))]">
            <div>
              {slots.map((s) => (
                <div key={s} className="relative" style={{ height: SLOT_H }}>
                  {s % 2 === 0 && <span className="absolute -top-1.5 right-2 text-micro text-ink-4 tabular-nums">{fmtTime(new Date(2000, 0, 1, CAL_START + s / 2)).replace(":00", "")}</span>}
                </div>
              ))}
            </div>
            {days.map((d) => {
              const blocks = blocksFor(d);
              const today = dayDiff(d, now) === 0;
              return (
                <div key={d.toISOString()} className={`relative border-l border-line ${today ? "bg-surface-subtle" : ""}`}>
                  {slots.map((s) => {
                    const key = `${d.toDateString()}-${s}`;
                    return (
                      <div
                        key={s}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (over !== key) setOver(key);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const id = e.dataTransfer.getData("text/plain");
                          const nd = new Date(d);
                          nd.setHours(CAL_START + Math.floor(s / 2), (s % 2) * 30, 0, 0);
                          setOver(null);
                          setDragId(null);
                          onMove(id, nd);
                        }}
                        className={`${s % 2 === 0 ? "border-t border-line-subtle" : ""} ${over === key ? "bg-brand-tint" : ""}`}
                        style={{ height: SLOT_H }}
                      />
                    );
                  })}
                  {today && nowTop > 0 && nowTop < slots.length * SLOT_H && (
                    <div className="pointer-events-none absolute left-0 right-0 z-[2] border-t border-red-400" style={{ top: nowTop }}>
                      <span className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-red-500" />
                    </div>
                  )}
                  {blocks.map(({ f, slot, col, cols }) => (
                    <div
                      key={f.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", f.id);
                        setDragId(f.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOver(null);
                      }}
                      onClick={() => onOpenLead(f.leadId)}
                      title={`${f.type} · ${f.action} · ${nameOf(f.leadId)} · ${fmtTime(f.due)}`}
                      className={`absolute z-[1] overflow-hidden rounded-md border-l-2 px-1.5 text-caption cursor-grab active:cursor-grabbing transition-opacity duration-150 ${FU_TYPE_COLOR[f.type].block} ${dragId === f.id ? "opacity-40" : ""}`}
                      style={{ top: slot * SLOT_H + 1, height: SLOT_H - 2, left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` }}
                    >
                      <div className="truncate leading-[20px]">
                        <span className="font-medium">{nameOf(f.leadId).split(" ")[0]}</span>
                        <span className="opacity-70 tabular-nums"> · {fmtTime(f.due)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

function FollowUpsPage({ followups, setFollowups, leads, setLeads, now, showToast, dismissToast, setTimelines, onOpenRecord, setToastRaised }) {
  const [tab, setTab] = useState("open");
  const [view, setView] = useState("list");
  const [types, setTypes] = useState([]);
  const [stages, setStages] = useState([]);
  const [tags, setTags] = useState([]);
  const [range, setRange] = useState("week");
  const [collapsed, setCollapsed] = useState({ later: true });
  const [selected, setSelected] = useState(() => new Set());
  const [menu, setMenu] = useState(null); // { type, anchor, id? }
  const [pendingNext, setPendingNext] = useState(null); // { ids, outcome, undo }
  const [newOpen, setNewOpen] = useState(false);
  const [panelLeadId, setPanelLeadId] = useState(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = (type, e, extra = {}) => {
    e.stopPropagation();
    const anchor = e.currentTarget;
    setMenu((m) => (m && m.anchor === anchor ? null : { type, anchor, ...extra }));
  };

  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape" && !menu && !pendingNext && !newOpen) {
        if (panelLeadId) setPanelLeadId(null);
        else setSelected(new Set());
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  useEffect(() => {
    setToastRaised(selected.size > 0);
    return () => setToastRaised(false);
  }, [selected.size, setToastRaised]);

  const leadById = (id) => leads.find((l) => l.id === id);
  const passes = (f) => {
    const l = leadById(f.leadId);
    return (!types.length || types.includes(f.type)) && (!stages.length || stages.includes(l?.stage)) && (!tags.length || tags.includes(l?.tag));
  };

  const open = followups.filter((f) => (f.status === "open" || f.status === "leaving") && leadById(f.leadId)?.stage !== "Lost" && passes(f));
  const openCount = open.filter((f) => f.status === "open").length;
  const rangeStart = range === "today" ? startOfDay(now) : range === "week" ? new Date(startOfDay(now) - 6 * DAY) : new Date(startOfDay(now) - 29 * DAY);
  const completed = followups.filter((f) => f.status === "done" && passes(f) && f.completedAt >= rangeStart).sort((a, b) => b.completedAt - a.completedAt);
  const grouped = FU_GROUPS.map((g) => ({ ...g, items: open.filter((f) => fuGroup(f, now) === g.id).sort((a, b) => a.due - b.due) }));

  /* ----- mutations ----- */
  const patch = (ids, fn) => setFollowups((fs) => fs.map((f) => (ids.includes(f.id) ? { ...f, ...fn(f) } : f)));
  const logLead = (leadId, ev) => {
    const l = leadById(leadId);
    if (!l) return;
    setTimelines((t) => ({ ...t, [leadId]: [ev, ...(t[leadId] || buildTimeline(l))] }));
  };

  const reschedule = (ids, date) => {
    const snapshot = followups;
    patch(ids, () => ({ due: date, ...(ids.length ? {} : {}) }));
    showToast(`${ids.length > 1 ? `${ids.length} follow-ups` : "Follow-up"} moved to ${dayDiff(date, now) === 0 ? "today" : fmtDay(date)}, ${fmtTime(date)}`, () => {
      setFollowups(snapshot);
      dismissToast();
    });
  };

  const completeIds = (ids, outcome, next) => {
    const snapshot = followups;
    const leadSnapshot = leads;
    const at = new Date();
    patch(ids, () => ({ status: "leaving" }));
    setTimeout(() => patch(ids, (f) => (f.status === "leaving" ? { status: "done", completedAt: at, completedBy: ME, outcome } : {})), 160);
    const created = [];
    ids.forEach((id) => {
      const f = followups.find((x) => x.id === id);
      logLead(f.leadId, { id: uid(), type: "followup", done: true, by: ME, at, outcome, action: f.action });
      if (next && !["Won", "Lost"].includes(leadById(f.leadId)?.stage)) {
        const nf = { id: uid(), leadId: f.leadId, type: next.type, action: next.action, due: next.due, owner: ME, status: "open", createdAt: at };
        created.push(nf);
      }
    });
    if (created.length) setTimeout(() => setFollowups((fs) => [...fs, ...created]), 170);
    setLeads((prev) =>
      prev.map((l) => {
        const mine = ids.map((id) => followups.find((x) => x.id === id)).find((f) => f.leadId === l.id);
        if (!mine) return l;
        const nx = created.find((c) => c.leadId === l.id);
        return { ...l, tag: outcome, nextFollowUp: nx ? nx.due : outcome === "Converted" || outcome === "Lost" ? null : l.nextFollowUp, nextAction: nx ? nx.action : l.nextAction, needsReply: false, lastActivity: { type: "Follow-up", at, by: ME, none: false } };
      })
    );
    setSelected(new Set());
    showToast(`${ids.length > 1 ? `${ids.length} follow-ups` : "Follow-up"} marked as ${outcome}${created.length ? ` · next set for ${fmtDay(created[0].due)}` : ""}`, () => {
      setFollowups(snapshot);
      setLeads(leadSnapshot);
      dismissToast();
    });
  };

  const isClosedLead = (fuId) => ["Won", "Lost"].includes(leadById(followups.find((x) => x.id === fuId)?.leadId)?.stage);
  const pickOutcome = (ids, outcome) => {
    if (outcome === "Converted" || outcome === "Lost") return completeIds(ids, outcome, null);
    // Paid customers and lost leads: complete it, no next step needed
    if (ids.every(isClosedLead)) return completeIds(ids, outcome, null);
    if (ids.length > 1) {
      // Bulk: each gets a next follow-up of the same type in 2 days
      const due = atTen(outcome === "Deferred" ? 7 : 2);
      const f = followups.find((x) => x.id === ids[0]);
      return completeIds(ids, outcome, { type: f.type, due, action: "Follow-up after last outcome" });
    }
    setPendingNext({ ids, outcome });
  };

  const primaryAction = (f, e) => {
    const fl = leadById(f.leadId);
    if (f.type === "Call") openCall(fl?.phone);
    else if (f.type === "WhatsApp" || f.type === "Payment") openWhatsApp(fl?.phone);
    else openMenu("reschedule", e, { id: f.id });
  };

  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const selIds = [...selected].filter((id) => followups.some((f) => f.id === id && f.status === "open"));

  /* ----- rows ----- */
  const renderOpenRow = (f, group) => {
    const l = leadById(f.leadId);
    const due = fuDueLabel(f, now, group);
    const leaving = f.status === "leaving";
    const isSel = selected.has(f.id);
    const menuOpen = menu?.id === f.id;
    return (
      <div className={`grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows,opacity] duration-150 ${leaving ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]"}`}>
        <div className={leaving ? "overflow-hidden" : ""}>
          <div className={`group relative grid grid-cols-[28px_32px_minmax(0,1fr)_200px_118px] items-center gap-2 h-11 px-3 border-b border-line text-body transition-colors duration-150 ${isSel ? "bg-brand-tint" : "hover:bg-surface-subtle"}`}>
            <Checkbox checked={isSel} onChange={() => toggle(f.id)} label={`Select ${f.action}`} />
            <FuTypeIcon type={f.type} />
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="truncate text-ink">{f.action}</span>
              <span className="text-ink-faint">·</span>
              <button onClick={() => setPanelLeadId(f.leadId)} className="max-w-[45%] sm:max-w-[12rem] truncate font-medium hover:underline underline-offset-2 decoration-line-heavy">
                {l ? l.name : "—"}
              </button>
              {f.auto && (
                <span title={`Auto follow-up: ${f.auto}`} className="shrink-0 inline-flex items-center gap-0.5 text-caption text-ink-4"><Zap className="h-3 w-3" /> Auto</span>
              )}
            </div>
            <span className="hidden sm:inline truncate text-small text-ink-4 tabular-nums">{leadCareLine(l, now)}</span>
            <span className={`text-right tabular-nums text-small ${due.late ? "text-red-700" : "text-ink-3"}`}>{due.text}</span>

            <div className={`absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 rounded-lg pl-6 pr-1 py-1 bg-gradient-to-r from-transparent via-surface-subtle to-surface-subtle transition-opacity duration-150 ${menuOpen ? "opacity-100" : "opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 focus-within:opacity-100"}`}>
              <SmallButton onClick={(e) => primaryAction(f, e)}>
                {f.type === "WhatsApp" ? <WhatsAppIcon className="h-3.5 w-3.5" /> : f.type === "Payment" ? <IndianRupee className="h-3.5 w-3.5" /> : f.type === "Call" ? <Phone className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}
                {primaryForType(f.type)}
              </SmallButton>
              <SmallButton onClick={(e) => openMenu("snooze", e, { id: f.id })}>
                <AlarmClock className="h-3.5 w-3.5" /> Snooze
              </SmallButton>
              <SmallButton onClick={(e) => openMenu("done", e, { id: f.id })}>
                <Check className="h-3.5 w-3.5" /> Done
              </SmallButton>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const chip = (label, active, onClick, onClear) => (
    <span className={`h-7 inline-flex items-center rounded-md border text-small ${active ? "border-line-strong bg-surface-hover" : "border-line-control bg-white"}`}>
      <button onClick={onClick} className={`h-full px-2 inline-flex items-center gap-1 ${active ? "text-ink" : "text-ink-3 hover:text-ink"}`}>{label}</button>
      {active && onClear && (
        <button onClick={onClear} className="h-full px-1.5 border-l border-line-control text-ink-4 hover:text-ink" aria-label="Clear filter"><X className="h-3 w-3" /></button>
      )}
    </span>
  );

  const menuFor = menu && followups.find((f) => f.id === menu.id);
  const overdueTotal = followups.filter((f) => f.status === "open" && fuGroup(f, now) === "overdue").length;
  const panelLead = panelLeadId ? leadById(panelLeadId) : null;

  return (
    <div className="flex flex-col h-[calc(100dvh-48px)] md:h-[100dvh]">
      <div className="px-5 md:px-8 pt-8 md:pt-10 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-h1 font-medium tracking-[-0.01em] flex items-baseline gap-2">
            Follow-ups <span className="text-title-sm font-normal text-ink-4 tabular-nums">{openCount}</span>
          </h1>
          <PrimaryButton onClick={() => setNewOpen(true)} className="flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" /> New follow-up</PrimaryButton>
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-small text-ink-4">
          {overdueTotal > 0 && <span className="text-red-700">{overdueTotal} overdue</span>}
        </div>

        <div className="mt-6 flex items-center gap-5 border-b border-line">
          {[
            ["open", "Open", openCount],
            ["completed", "Completed", followups.filter((f) => f.status === "done" && passes(f)).length],
          ].map(([id, label, n]) => (
            <button key={id} onClick={() => { setTab(id); setSelected(new Set()); }} className={`relative h-9 flex items-center gap-1.5 text-body transition-colors duration-150 ${tab === id ? "text-ink font-medium" : "text-ink-4 hover:text-ink"}`}>
              {label}
              <span className="text-caption font-normal text-ink-4 tabular-nums">{n}</span>
              {tab === id && <span className="absolute -bottom-px left-0 right-0 h-[1.5px] rounded-full bg-ink" />}
            </button>
          ))}
        </div>

        {(
          <div className="py-3 flex items-center gap-1.5 flex-wrap">
            {chip(types.length ? <><span className="text-ink-4">Type</span> {types.join(", ")}</> : "Type", types.length > 0, (e) => openMenu("types", e), () => setTypes([]))}
            {chip(stages.length ? <><span className="text-ink-4">Stage</span> {stages.join(", ")}</> : "Stage", stages.length > 0, (e) => openMenu("stages", e), () => setStages([]))}
            {chip(tags.length ? <><span className="text-ink-4">Outcome</span> {tags.join(", ")}</> : "Outcome tag", tags.length > 0, (e) => openMenu("tags", e), () => setTags([]))}
            {tab === "completed" && (
              <div className="ml-2 h-7 flex items-center rounded-md border border-line-control p-0.5">
                {[
                  ["today", "Today"],
                  ["week", "This week"],
                  ["month", "This month"],
                ].map(([id, label]) => (
                  <button key={id} onClick={() => setRange(id)} className={`h-[22px] rounded px-2 text-small transition-colors duration-150 ${range === id ? "bg-surface-active text-ink" : "text-ink-4 hover:text-ink"}`}>{label}</button>
                ))}
              </div>
            )}
            {tab === "open" && (
              <div className="ml-auto h-7 flex items-center rounded-md border border-line-control p-0.5">
                {[
                  ["list", Rows3, "List view"],
                  ["calendar", CalendarDays, "Calendar view"],
                ].map(([v, Icon, label]) => (
                  <button key={v} title={label} aria-label={label} onClick={() => setView(v)} className={`h-[22px] w-7 rounded flex items-center justify-center transition-colors duration-150 ${view === v ? "bg-surface-active text-ink" : "text-ink-4 hover:text-ink"}`}>
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0">
        {tab === "open" && view === "calendar" ? (
          <FollowUpCalendar items={open.filter((f) => f.status === "open")} leads={leads} now={now} onOpenLead={setPanelLeadId} onMove={(id, d) => reschedule([id], d)} />
        ) : (
          <div className="h-full overflow-y-auto">
            <div className="px-5 md:px-8 pb-28 min-w-[760px]">
              {tab === "open" &&
                (openCount === 0 ? (
                  <div className="py-24 text-center">
                    <Check className="h-5 w-5 mx-auto text-ink-4 mb-2" />
                    <div className="text-body font-medium">No open follow-ups</div>
                    <div className="text-small text-ink-4 mt-1">Try removing a filter.</div>
                  </div>
                ) : (
                  <div className="space-y-6 pt-1">
                    {grouped.map((g) => {
                      const live = g.items.filter((f) => f.status === "open").length;
                      if (!g.items.length) return null;
                      const isCollapsed = collapsed[g.id];
                      return (
                        <section key={g.id}>
                          <button onClick={() => setCollapsed((c) => ({ ...c, [g.id]: !c[g.id] }))} className="group/h flex items-center gap-1.5 h-7 text-small leading-4 font-medium">
                            <span className={g.id === "overdue" ? "text-red-700" : "text-ink-4 group-hover/h:text-ink"}>{g.label}</span>
                            <span className={`tabular-nums ${g.id === "overdue" ? "text-red-700" : "text-ink-4"}`}>{live}</span>
                            <ChevronDown className={`h-3 w-3 text-ink-4 transition-transform duration-150 ${isCollapsed ? "-rotate-90" : ""}`} />
                          </button>
                          {!isCollapsed && (
                            <div className="mt-1 border-t border-line">
                              {g.items.map((f) => (
                                <React.Fragment key={f.id}>{renderOpenRow(f, g.id)}</React.Fragment>
                              ))}
                            </div>
                          )}
                        </section>
                      );
                    })}
                  </div>
                ))}

              {tab === "completed" && (
                <div className="border-t border-line">
                  {completed.map((f) => {
                    const l = leadById(f.leadId);
                    return (
                      <div key={f.id} className="grid grid-cols-[32px_minmax(0,1fr)_190px_150px_140px] items-center gap-2 h-11 px-3 border-b border-line text-body hover:bg-surface-subtle transition-colors duration-150">
                        <FuTypeIcon type={f.type} />
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="truncate text-ink-3">{f.action}</span>
                          <span className="text-ink-faint">·</span>
                          <button onClick={() => setPanelLeadId(f.leadId)} className="max-w-[45%] sm:max-w-[12rem] truncate font-medium hover:underline underline-offset-2 decoration-line-heavy">{l ? l.name : "—"}</button>
                        </div>
                        <span className="hidden sm:inline truncate text-small text-ink-4 tabular-nums">{leadCareLine(l, now)}</span>
                        <span className="text-small text-ink-3 tabular-nums">
                          {dayDiff(f.completedAt, now) === 0 ? `Today, ${fmtTime(f.completedAt)}` : dayDiff(f.completedAt, now) === -1 ? `Yesterday, ${fmtTime(f.completedAt)}` : `${fmtShortDate(f.completedAt)}, ${fmtTime(f.completedAt)}`}
                        </span>
                        <Tag label={f.outcome} className="text-small" />
                      </div>
                    );
                  })}
                  {completed.length === 0 && <div className="py-16 text-center text-body text-ink-4">Nothing completed in this period</div>}
                </div>
              )}

            </div>
          </div>
        )}
      </div>

      {/* Bulk bar */}
      {selIds.length > 0 && tab === "open" && (
        <div className="cw-toast fixed bottom-6 left-1/2 md:left-[calc(50%+130px)] -translate-x-1/2 z-40 flex items-center gap-0.5 rounded-xl bg-ink p-1 pl-3.5 text-body text-white shadow-float">
          <span className="pr-2 tabular-nums whitespace-nowrap">{selIds.length} selected</span>
          <span className="h-4 w-px bg-white/15 mx-1" />
          {[
            ["bulkReschedule", "Reschedule"],
          ].map(([type, label]) => (
            <button key={type} onClick={(e) => openMenu(type, e)} className={`h-8 rounded-lg px-2.5 whitespace-nowrap transition-colors duration-150 hover:bg-white/10 ${menu?.type === type ? "bg-white/10" : ""}`}>{label}</button>
          ))}
          <button onClick={(e) => openMenu("bulkDone", e)} className={`h-8 rounded-lg px-2.5 whitespace-nowrap transition-colors duration-150 hover:bg-white/10 ${menu?.type === "bulkDone" ? "bg-white/10" : ""}`}>Mark done</button>
          <span className="h-4 w-px bg-white/15 mx-1" />
          <button onClick={() => setSelected(new Set())} className="h-8 rounded-lg px-2.5 text-white/60 transition-colors duration-150 hover:bg-white/10 hover:text-white">Clear</button>
        </div>
      )}

      {/* Menus */}
      {menu && (
        <FixedMenu anchor={menu.anchor} onClose={closeMenu} width={["types", "stages", "tags"].includes(menu.type) ? 220 : 230} align={["snooze", "done", "reschedule"].includes(menu.type) ? "right" : "left"}>
          {(menu.type === "snooze" || menu.type === "reschedule") && menuFor && (
            <>
              <MenuHeading>{menu.type === "snooze" ? "Snooze until" : "Reschedule to"}</MenuHeading>
              {[
                ["Later today", () => roundQuarter(new Date(Date.now() + 3 * 3600000))],
                ["Tomorrow", () => atTen(1)],
                ["In 3 days", () => atTen(3)],
              ].map(([label, fn]) => (
                <MenuItem key={label} onClick={() => { closeMenu(); reschedule([menuFor.id], fn()); }}>{label}</MenuItem>
              ))}
              <div className="px-2 py-1.5">
                <div className="text-caption text-ink-4 mb-1">Pick a date</div>
                <input type="datetime-local" defaultValue={toLocalInput(atTen(1))} onChange={(e) => e.target.value && (closeMenu(), reschedule([menuFor.id], new Date(e.target.value)))} className="w-full h-8 rounded-md border border-line-control px-2 text-body outline-none tabular-nums focus:border-line-heavy" />
              </div>
            </>
          )}
          {(menu.type === "done" || menu.type === "bulkDone") && (
            <>
              <MenuHeading>{menu.type === "bulkDone" ? `Outcome for ${selIds.length} follow-ups` : "What was the outcome?"}</MenuHeading>
              {OUTCOMES.map((o) => (
                <MenuItem key={o} onClick={() => { closeMenu(); pickOutcome(menu.type === "done" ? [menu.id] : selIds, o); }}>
                  <span className={`h-1.5 w-1.5 rounded-full ${TAG_DOTS[o]}`} />
                  <span className="flex-1">{o}</span>
                  {o !== "Converted" && o !== "Lost" && !(menu.type === "done" ? [menu.id] : selIds).every(isClosedLead) && <span className="text-caption text-ink-4">+ next</span>}
                </MenuItem>
              ))}
            </>
          )}
          {menu.type === "bulkReschedule" && (
            <>
              <MenuHeading>Reschedule {selIds.length} follow-ups</MenuHeading>
              <MenuItem onClick={() => { closeMenu(); reschedule(selIds, atTen(1)); setSelected(new Set()); }}>Tomorrow, 10:00 am</MenuItem>
              <div className="px-2 py-1.5">
                <div className="text-caption text-ink-4 mb-1">Pick a date</div>
                <input type="datetime-local" defaultValue={toLocalInput(atTen(2))} onChange={(e) => { if (e.target.value) { closeMenu(); reschedule(selIds, new Date(e.target.value)); setSelected(new Set()); } }} className="w-full h-8 rounded-md border border-line-control px-2 text-body outline-none tabular-nums focus:border-line-heavy" />
              </div>
            </>
          )}
          {["types", "stages", "tags"].includes(menu.type) && (() => {
            const [vals, setVals, opts, dot] =
              menu.type === "types" ? [types, setTypes, FU_TYPES, (v) => FU_TYPE_COLOR[v].dot] : menu.type === "stages" ? [stages, setStages, STAGES.map((s) => s.id), (v) => STAGE_DOT[v]] : [tags, setTags, OUTCOMES, (v) => TAG_DOTS[v]];
            return (
              <>
                <MenuHeading>{menu.type === "types" ? "Type" : menu.type === "stages" ? "Lead stage" : "Outcome tag"}</MenuHeading>
                {opts.map((v) => {
                  const on = vals.includes(v);
                  return (
                    <MenuItem key={v} onClick={() => setVals((x) => (on ? x.filter((y) => y !== v) : [...x, v]))}>
                      <span className={`h-3.5 w-3.5 rounded border flex items-center justify-center ${on ? "bg-ink border-ink" : "border-line-strong"}`}>{on && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}</span>
                      <span className={`h-1.5 w-1.5 rounded-full ${dot(v)}`} />
                      <span className="flex-1">{v}</span>
                    </MenuItem>
                  );
                })}
              </>
            );
          })()}
        </FixedMenu>
      )}

      {pendingNext && (
        <NextFollowUpTypedModal
          outcome={pendingNext.outcome}
          leadName={leadById(followups.find((f) => f.id === pendingNext.ids[0])?.leadId)?.name}
          defaultType={(() => { const t = followups.find((f) => f.id === pendingNext.ids[0])?.type; return t; })()}
          onSave={(next) => {
            completeIds(pendingNext.ids, pendingNext.outcome, next);
            setPendingNext(null);
          }}
          onCancel={() => setPendingNext(null)}
        />
      )}

      {newOpen && (
        <NewFollowUpModal
          leads={leads}
          onClose={() => setNewOpen(false)}
          onCreate={(f) => {
            const nf = { id: uid(), status: "open", createdAt: new Date(), ...f };
            setFollowups((fs) => [...fs, nf]);
            setNewOpen(false);
            const l = leadById(f.leadId);
            showToast(`Follow-up added for ${l?.name} · ${dayDiff(f.due, now) === 0 ? "today" : fmtDay(f.due)}, ${fmtTime(f.due)}`, () => {
              setFollowups((fs) => fs.filter((x) => x.id !== nf.id));
              dismissToast();
            });
          }}
        />
      )}

      <LeadPanel
        lead={panelLead}
        now={now}
        onClose={() => setPanelLeadId(null)}
        onSnooze={(l, d) => setLeads((prev) => prev.map((x) => (x.id === l.id ? { ...x, nextFollowUp: d } : x)))}
        onToast={showToast}
        onOpenRecord={(id) => { setPanelLeadId(null); onOpenRecord(id); }}
      />
    </div>
  );
}

/* ==========================================================================
   CONSULTATIONS — mock data
   ========================================================================== */

const CONSULT_OUTCOMES = ["Interested", "Needs time", "Price concern", "Not interested", "Paid on call"];
const CONSULT_OBJECTIONS = ["Price", "Family help available", "Caregiver preference", "Timing", "Trust"];
const NICU_DAYS = {};
// Historic baseline for the stats strip (last 30 days, before this mock week)
const CONSULT_HISTORY = { shows: 0, noShows: 0, paid: 0 };
const OUTCOME_DOT = { Interested: "bg-blue-500", "Needs time": "bg-stone-400", "Price concern": "bg-amber-500", "Not interested": "bg-red-500", "Paid on call": "bg-emerald-500" };

/* ---------- Helpers ---------- */

const consultStatus = (c, now, nextId) => {
  if (c.status === "cancelled") return { key: "cancelled", label: "Cancelled", cls: "bg-surface-hover text-ink-4", dot: "bg-stone-400" };
  if (c.status === "noshow") return { key: "noshow", label: "No-show", cls: "bg-red-50 text-red-700", dot: "bg-red-500" };
  if (c.status === "done") return { key: "done", label: `Done · ${c.outcome}`, cls: "bg-surface-hover text-ink-2", dot: OUTCOME_DOT[c.outcome] || "bg-stone-400" };
  const end = c.start.getTime() + c.duration * 60000;
  if (end < now) return { key: "needs", label: "Outcome needed", cls: "bg-amber-50 text-amber-700", dot: "bg-amber-500" };
  if (c.start <= now) return { key: "live", label: "In progress", cls: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500", soon: true };
  const mins = Math.round((c.start - now) / 60000);
  if (mins <= 60) return { key: "next", label: `Starts in ${mins} min`, cls: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500", soon: true };
  if (c.rescheduledFrom) return { key: "rescheduled", label: "Rescheduled", cls: "bg-orange-50 text-orange-700", dot: "bg-orange-400" };
  if (c.confirmed) return { key: "upcoming", label: "Confirmed", cls: "bg-blue-50 text-blue-700", dot: "bg-blue-500" };
  return { key: "upcoming", label: "Awaiting reply", cls: "bg-surface-hover text-ink-3", dot: "bg-stone-400" };
};
const freeSlots = (consults, date, now, excludeId) => {
  const out = [];
  for (let m = 9 * 60; m <= 20 * 60 + 30; m += 30) {
    const s = startOfDay(date);
    s.setMinutes(m);
    if (s < now) continue;
    const clash = consults.some((c) => c.id !== excludeId && c.status !== "noshow" && c.status !== "cancelled" && Math.abs(c.start - s) < 30 * 60000);
    if (!clash) out.push(s);
  }
  return out;
};

const consultFlags = (l) => [l?.babies > 1 ? "Twins" : null, NICU_DAYS[l?.name] ? "NICU" : null].filter(Boolean);

const eventLine = (e) => {
  switch (e.type) {
    case "whatsapp": return `WhatsApp · ${e.messages.length} message${e.messages.length > 1 ? "s" : ""}`;
    case "call": return `${e.label || "Call"} · ${e.duration} min${e.outcome ? ` · ${e.outcome}` : ""}`;
    case "payment": return e.status === "paid" ? `Payment received · ${fmtINR(e.amount)}` : `Payment link sent · ${fmtINR(e.amount)}`;
    case "stage": return `${e.from} → ${e.to}`;
    case "unread": return "Unread WhatsApp";
    case "note": return `Note · ${e.text}`;
    case "created": return `Lead created · ${e.source}`;
    case "followup": return e.done ? `Follow-up done · ${e.outcome}` : `Follow-up set · ${e.action || ""}`;
    case "file": return `File · ${e.name}`;
    case "service": return `Service sold · ${EXPERT[e.expert]?.name}${e.pack > 1 ? ` · pack of ${e.pack}` : ""}`;
    default: return e.type;
  }
};

/* ---------- Book modal ---------- */

function BookConsultModal({ leads, consults, now, initial = {}, onClose, onBook }) {
  const [leadName, setLeadName] = useState(initial.leadName || "");
  const [date, setDate] = useState(() => toLocalInput(initial.date || atTen(1)).slice(0, 10));
  const [slot, setSlot] = useState(initial.date ? initial.date.getTime() : null);
  const [mode, setMode] = useState("Phone");
  const [note, setNote] = useState("");
  const lead = leads.find((l) => l.name === leadName);
  const slots = freeSlots(consults, new Date(`${date}T00:00:00`), now);
  return (
    <Modal title="Book consultation" onClose={onClose} width={520}>
      <div className="p-5 space-y-4">
        <Field label="Lead" required>
          <SearchSelect value={leadName} onChange={setLeadName} options={leads.filter((l) => !["Won", "Lost"].includes(l.stage)).map((l) => l.name)} placeholder="Search leads" />
          {lead && <div className="mt-1.5 text-small text-ink-4 tabular-nums">{lead.customerId} · {lead.phone} · {leadCareLine(lead, now)}</div>}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date">
            <input type="date" value={date} min={toLocalInput(new Date()).slice(0, 10)} onChange={(e) => { setDate(e.target.value); setSlot(null); }} className={`${inputCls} tabular-nums`} />
          </Field>
        </div>
        <Field label="Free slots · 30 min" required>
          {slots.length ? (
            <div className="grid grid-cols-5 gap-1.5 max-h-[132px] overflow-y-auto pr-1">
              {slots.map((s) => (
                <button key={s.getTime()} type="button" onClick={() => setSlot(s.getTime())} className={`h-8 rounded-md border text-small tabular-nums transition-colors duration-150 ${slot === s.getTime() ? "border-ink bg-ink text-white" : "border-line-control text-ink-2 hover:border-line-heavy"}`}>
                  {fmtTime(s)}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-body text-ink-4">No free slots this day. Try another date</div>
          )}
        </Field>
        <Field label="Mode">
          <div className="flex h-9 w-[220px] rounded-md border border-line-control p-0.5">
            {[["Phone", Phone], ["Video", Video]].map(([m, Icon]) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={`flex-1 rounded text-small inline-flex items-center justify-center gap-1.5 transition-colors duration-150 ${mode === m ? "bg-surface-active font-medium" : "text-ink-4 hover:text-ink"}`}><Icon className="h-3.5 w-3.5" /> {m}</button>
            ))}
          </div>
        </Field>
        <Field label="Note">
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Husband joining, NICU discharge plan" className={`${inputCls} h-auto py-2 resize-none`} />
        </Field>
      </div>
      <div className="flex items-center justify-between gap-2 px-5 py-4 border-t border-line">
        <span />
        <div className="flex gap-2">
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton disabled={!lead || !slot} onClick={() => onBook({ leadId: lead.id, start: new Date(slot), mode, note: note.trim() })}>Book consultation</PrimaryButton>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Outcome form (inside the consult panel) ---------- */

function ConsultOutcomeForm({ consult, lead, callNotes, onCancel, onSave }) {
  const [outcome, setOutcome] = useState("Interested");
  const [pkg, setPkg] = useState(lead.package || PACKAGE_OPTIONS[0]);
  const [price, setPrice] = useState(String(packageValue(lead) || ""));
  const [obj, setObj] = useState([]);
  const [sendLink, setSendLink] = useState(false);
  const [next, setNext] = useState(() => toLocalInput(roundQuarter(new Date(Date.now() + 24 * 3600000))));
  const [notes, setNotes] = useState(callNotes || "");
  const needsNext = outcome !== "Paid on call" && outcome !== "Not interested";
  const lbl = "block text-small font-medium text-ink-4 mb-1.5";
  return (
    <div className="space-y-4">
      <div>
        <span className={lbl}>Outcome</span>
        <div className="flex flex-wrap gap-1.5">
          {CONSULT_OUTCOMES.map((o) => (
            <button key={o} onClick={() => setOutcome(o)} className={`h-7 rounded-md border px-2 text-small inline-flex items-center gap-1.5 transition-colors duration-150 ${outcome === o ? "border-ink bg-surface-hover" : "border-line-control text-ink-3 hover:border-line-strong"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${OUTCOME_DOT[o]}`} /> {o}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className={lbl}>Package quoted</span>
          <select value={pkg} onChange={(e) => setPkg(e.target.value)} className={`${inputCls} h-8`}>
            {PACKAGE_OPTIONS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={lbl}>Price quoted</span>
          <div className="flex">
            <span className="h-8 px-2 flex items-center rounded-l-md border border-r-0 border-line-control bg-surface-subtle text-small text-ink-4">₹</span>
            <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className={`${inputCls} h-8 rounded-l-none tabular-nums`} />
          </div>
        </label>
      </div>
      <div>
        <span className={lbl}>Objections</span>
        <div className="space-y-1">
          {CONSULT_OBJECTIONS.map((o) => (
            <label key={o} className="flex items-center gap-2 text-body cursor-pointer">
              <input type="checkbox" checked={obj.includes(o)} onChange={() => setObj((x) => (x.includes(o) ? x.filter((y) => y !== o) : [...x, o]))} className="h-3.5 w-3.5 accent-ink" />
              {o}
            </label>
          ))}
        </div>
      </div>
      <label className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 cursor-pointer">
        <span className="text-body">Payment link sent</span>
        <button type="button" role="switch" aria-checked={sendLink} onClick={() => setSendLink((s) => !s)} disabled={outcome === "Paid on call" || outcome === "Not interested"} className={`relative h-5 w-9 rounded-full transition-colors duration-150 disabled:opacity-35 ${sendLink ? "bg-ink" : "bg-line-control"}`}>
          <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ${sendLink ? "translate-x-4" : "translate-x-0"}`} />
        </button>
      </label>
      {needsNext && (
        <label className="block">
          <span className={lbl}>Next follow-up <span className="text-brand">*</span></span>
          <input type="datetime-local" value={next} onChange={(e) => setNext(e.target.value)} className={`${inputCls} h-8 tabular-nums`} />
        </label>
      )}
      <label className="block">
        <span className={lbl}>Notes</span>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What was discussed?" className={`${inputCls} h-auto py-2 resize-none`} />
      </label>
      <div className="flex gap-2">
        <SecondaryButton onClick={onCancel} className="flex-1">Cancel</SecondaryButton>
        <PrimaryButton
          disabled={needsNext && !next}
          onClick={() => onSave({ outcome, packageQuoted: pkg, priceQuoted: Number(price) || 0, objections: obj, sendLink: sendLink && outcome !== "Paid on call" && outcome !== "Not interested", next: needsNext ? new Date(next) : null, notes: notes.trim() })}
          className="flex-1"
        >
          Save outcome
        </PrimaryButton>
      </div>
    </div>
  );
}

/* ---------- Week view ---------- */

// ---------- Consultations calendar (Day / Week / Month) ----------
const CC_START = 8; // 8 AM
const CC_END = 22; // 10 PM
const CC_HOUR = 112; // px per hour
const MODE_STYLE = {
  Video: { block: "bg-[#EFF6FE] border-[#C9DEF7]", active: "border-[#3B82F6] shadow-[0_0_0_1px_#3B82F6]", time: "text-[#2F6FD6]", dot: "bg-[#3B82F6]", label: "Video call" },
  Phone: { block: "bg-[#F6F1FB] border-[#DCCDEB]", active: "border-[#8B5CC7] shadow-[0_0_0_1px_#8B5CC7]", time: "text-[#7B3FB8]", dot: "bg-[#8B5CC7]", label: "Phone call" },
};
const modeStyle = (m) => MODE_STYLE[m] || MODE_STYLE.Video;
const fmtT2 = (d) => d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
// "12:00 – 12:30 PM" (drops the first AM/PM when both match)
const fmtRange = (a, b) => {
  const [ta, pa] = fmtT2(a).split(" ");
  const [tb, pb] = fmtT2(b).split(" ");
  return pa === pb ? `${ta} – ${tb} ${pb}` : `${ta} ${pa} – ${tb} ${pb}`;
};

// Lay out overlapping consults side by side within a day
function layoutDay(list) {
  const items = [...list].sort((a, b) => a.start - b.start);
  const out = [];
  let cluster = [];
  let clusterEnd = 0;
  const flush = () => {
    const cols = [];
    cluster.forEach((c) => {
      let col = cols.findIndex((end) => end <= c.start.getTime());
      if (col === -1) { col = cols.length; cols.push(0); }
      cols[col] = c.start.getTime() + c.duration * 60000;
      out.push({ c, col });
    });
    out.slice(out.length - cluster.length).forEach((o) => (o.cols = cols.length));
    cluster = [];
  };
  items.forEach((c) => {
    const s = c.start.getTime();
    if (cluster.length && s >= clusterEnd) flush();
    cluster.push(c);
    clusterEnd = Math.max(clusterEnd, s + c.duration * 60000);
  });
  if (cluster.length) flush();
  return out;
}

function ConsultPopover({ c, lead, st, anchor, onClose, onDetails, onJoin }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const w = 300, h = ref.current?.offsetHeight || 240;
    let left = r.right + 10;
    if (left + w > window.innerWidth - 12) left = r.left - w - 10;
    let top = Math.min(Math.max(12, r.top - 8), window.innerHeight - h - 12);
    setPos({ left: Math.max(12, left), top });
  }, [anchor]);
  useOutsideClick(ref, onClose, true);
  const ms = modeStyle(c.mode);
  return (
    <div ref={ref} className="cw-toast fixed z-[75] w-[300px] rounded-xl border border-line-control bg-white p-4 shadow-pop" style={pos || { left: -9999, top: 0 }}>
      <div className="flex items-start gap-3">
        <Avatar name={lead?.name || "?"} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="text-body-lg font-semibold text-ink truncate">{lead?.name}</div>
          <div className="mt-0.5 flex items-center gap-2 text-small text-ink-3 min-w-0">
            <Phone className="h-3 w-3 shrink-0" /> <span className="tabular-nums truncate">{lead?.phone}</span>
          </div>
        </div>
      </div>
      <div className="mt-3">
        <span className={`inline-flex items-center gap-1.5 rounded-md px-2 h-6 text-small ${st.cls}`}><span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />{st.label}</span>
      </div>
      <div className="mt-3.5 grid grid-cols-2 gap-y-3 gap-x-4 text-small">
        <div><div className="text-ink-4">Consultation type</div><div className="mt-0.5 text-body text-ink inline-flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${ms.dot}`} />{ms.label}</div></div>
        <div><div className="text-ink-4">Priority</div><div className="mt-0.5 text-body text-ink">{lead ? leadPriority(lead) : "—"}</div></div>
        <div><div className="text-ink-4">Care stage</div><div className="mt-0.5 text-body text-ink">{lead ? careLabel(lead, new Date()) : "—"}</div></div>
        <div><div className="text-ink-4">Package</div><div className="mt-0.5 text-body text-ink">{lead?.package || "Not decided"}</div></div>
      </div>
      <div className="mt-4 space-y-2 text-small text-ink-2">
        <div className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5 text-ink-4" /><span className="tabular-nums">{c.start.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}, {fmtT2(c.start)} · {c.duration} min</span></div>
        <div className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-ink-4" /><span className="truncate">{[lead?.hospital, lead?.zone].filter(Boolean).join(" · ") || "—"}</span></div>
        {c.note && <div className="flex items-center gap-2"><StickyNote className="h-3.5 w-3.5 text-ink-4" /><span className="truncate">{c.note}</span></div>}
      </div>
      <div className="mt-4 flex gap-2">
        {(st.key === "next" || st.key === "live" || st.key === "upcoming") && (
          <button onClick={onJoin} className={`flex-1 ${btn("primary", "lg")}`}>
            {c.mode === "Video" ? <Video className="h-3.5 w-3.5" /> : <Phone className="h-3.5 w-3.5" />} {c.mode === "Video" ? "Join" : "Call"}
          </button>
        )}
        <button onClick={onDetails} className="h-9 flex-1 rounded-lg border border-line-control text-body text-ink inline-flex items-center justify-center gap-1.5 hover:bg-surface-subtle">
          {st.key === "needs" ? "Log outcome" : "View details"} <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function ConsultCalendar({ consults, leads, now, nextId, onMove, onSelect, onJoin, onBookSlot }) {
  const [mode, setMode] = useState("week"); // day | week | month
  const [anchorDate, setAnchorDate] = useState(() => startOfDay(new Date()));
  const [pop, setPop] = useState(null); // { id, anchor }
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [dragId, setDragId] = useState(null);
  const [dropHint, setDropHint] = useState(null); // { day, mins }
  const scrollRef = useRef(null);
  const leadOf = (id) => leads.find((l) => l.id === id);

  const q = query.trim().toLowerCase();
  const visible = consults.filter((c) => {
    if (q && !(leadOf(c.leadId)?.name || "").toLowerCase().includes(q)) return false;
    if (status === "All") return true;
    const k = consultStatus(c, now, nextId).key;
    return status === "Upcoming" ? ["upcoming", "next", "rescheduled", "live"].includes(k) : status === "Outcome needed" ? k === "needs" : status === "Done" ? k === "done" : k === "noshow";
  });

  const weekStart = useMemo(() => {
    const d = new Date(anchorDate);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }, [anchorDate]);
  const days = mode === "day" ? [anchorDate] : Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY));
  const step = (dir) => {
    const d = new Date(anchorDate);
    if (mode === "day") d.setDate(d.getDate() + dir);
    else if (mode === "week") d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir, 1);
    setAnchorDate(startOfDay(d));
  };
  const rangeLabel =
    mode === "day"
      ? anchorDate.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric" })
      : mode === "week"
        ? `${fmtShortDate(days[0])} – ${fmtShortDate(days[6])} ${days[6].getFullYear()}`
        : anchorDate.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const inRange = mode === "month"
    ? visible.filter((c) => c.start.getMonth() === anchorDate.getMonth() && c.start.getFullYear() === anchorDate.getFullYear())
    : visible.filter((c) => days.some((d) => dayDiff(c.start, d) === 0));

  // Open on the current hour
  useEffect(() => {
    if (mode === "month" || !scrollRef.current) return;
    const h = Math.max(CC_START, Math.min(new Date().getHours() - 1, CC_END - 4));
    scrollRef.current.scrollTop = (h - CC_START) * CC_HOUR;
  }, [mode]);

  const minsFromY = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const raw = ((e.clientY - r.top) / CC_HOUR) * 60 + CC_START * 60;
    return Math.max(CC_START * 60, Math.min(CC_END * 60 - 30, Math.floor(raw / 30) * 30));
  };
  const atMins = (day, mins) => { const d = new Date(day); d.setHours(Math.floor(mins / 60), mins % 60, 0, 0); return d; };
  const hours = Array.from({ length: CC_END - CC_START }, (_, i) => CC_START + i);
  const popC = pop && consults.find((c) => c.id === pop.id);

  return (
    <div className="h-full flex flex-col">
      {/* Top bar */}
      <div className="px-5 md:px-8 pb-3 flex items-center gap-2 flex-wrap">
        <span className="text-body text-ink"><span className="font-semibold tabular-nums">{inRange.length}</span> <span className="text-ink-3">consultations</span></span>
        <div className="ml-auto flex items-center gap-2">
          <div className="h-8 w-48 rounded-md border border-line-control px-2.5 flex items-center gap-1.5 focus-within:border-line-heavy">
            <Search className="h-3.5 w-3.5 text-ink-4" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name" className="min-w-0 flex-1 text-body outline-none placeholder:text-ink-placeholder" />
          </div>
          <div className="relative">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 appearance-none rounded-md border border-line-control bg-white pl-2.5 pr-7 text-body text-ink outline-none cursor-pointer hover:border-line-heavy">
              {["All", "Upcoming", "Outcome needed", "Done", "No-show"].map((s) => <option key={s} value={s}>{s === "All" ? "All status" : s}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-4" />
          </div>
        </div>
      </div>

      <div className="mx-5 md:mx-8 mb-6 flex-1 min-h-0 flex flex-col rounded-xl border border-line-control bg-white overflow-hidden">
        {/* Calendar header */}
        <div className="h-12 shrink-0 px-4 flex items-center gap-3 border-b border-line-control">
          <span className="text-body-lg font-semibold text-ink">{anchorDate.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-small text-[#2F6FD6]"><span className="h-2 w-2 rounded-full bg-[#3B82F6]" />Video call</span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-small text-[#7B3FB8]"><span className="h-2 w-2 rounded-full bg-[#8B5CC7]" />Phone call</span>
          <div className="ml-auto flex items-center gap-2">
            <div className="h-8 flex items-center rounded-md border border-line-control overflow-hidden">
              {[["day", "Day"], ["week", "Week"], ["month", "Month"]].map(([k, l], i) => (
                <button key={k} onClick={() => setMode(k)} className={`h-full px-3 text-small transition-colors duration-150 ${i ? "border-l border-line-control" : ""} ${mode === k ? "text-white" : "text-ink-2 hover:bg-surface-subtle"}`} style={mode === k ? { backgroundColor: ACCENT } : undefined}>{l}</button>
              ))}
            </div>
            <div className="h-8 flex items-center rounded-md border border-line-control">
              <button onClick={() => step(-1)} aria-label="Previous" className="h-full w-7 flex items-center justify-center text-ink-3 hover:text-ink"><ChevronLeft className="h-3.5 w-3.5" /></button>
              <button onClick={() => setAnchorDate(startOfDay(new Date()))} className="h-full px-2 inline-flex items-center gap-1.5 text-small text-ink-2 tabular-nums border-x border-line-control hover:bg-surface-subtle" title="Go to today">
                <CalendarDays className="h-3.5 w-3.5 text-ink-4" /> {rangeLabel}
              </button>
              <button onClick={() => step(1)} aria-label="Next" className="h-full w-7 flex items-center justify-center text-ink-3 hover:text-ink"><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>

        {mode === "month" ? (
          <MonthGrid anchorDate={anchorDate} consults={visible} leadOf={leadOf} now={now} nextId={nextId} onPick={(c, el) => setPop({ id: c.id, anchor: el })} onDay={(d) => { setAnchorDate(startOfDay(d)); setMode("day"); }} />
        ) : (
          <div ref={scrollRef} className="flex-1 min-h-0 overflow-auto">
            <div style={{ minWidth: mode === "day" ? 0 : 64 + 7 * 150 }}>
              {/* Day headers */}
              <div className="sticky top-0 z-[3] grid bg-surface-subtle border-b border-line-control" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0,1fr))` }}>
                <div />
                {days.map((d) => {
                  const today = dayDiff(d, now) === 0;
                  return (
                    <div key={d.getTime()} className="h-10 border-l border-line-control flex items-center justify-center gap-1.5 text-small">
                      <span className={today ? "font-semibold text-ink" : "font-medium text-ink-2"}>{d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                      <span className={`tabular-nums ${today ? "h-6 min-w-6 px-1.5 rounded-full text-white font-medium flex items-center justify-center" : "font-medium text-ink-2"}`} style={today ? { backgroundColor: ACCENT } : undefined}>{String(d.getDate()).padStart(2, "0")}</span>
                    </div>
                  );
                })}
              </div>
              {/* Body */}
              <div className="relative grid" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0,1fr))` }}>
                <div>
                  {hours.map((h) => (
                    <div key={h} className="relative" style={{ height: CC_HOUR }}>
                      <span className="absolute -top-2 right-3 text-small font-medium text-ink-2 tabular-nums">{h === 12 ? "12 PM" : h > 12 ? `${h - 12} PM` : `${h} AM`}</span>
                    </div>
                  ))}
                </div>
                {days.map((d) => {
                  const mine = layoutDay(visible.filter((c) => dayDiff(c.start, d) === 0));
                  const today = dayDiff(d, now) === 0;
                  const nowTop = ((now.getHours() * 60 + now.getMinutes() - CC_START * 60) / 60) * CC_HOUR;
                  return (
                    <div
                      key={d.getTime()}
                      className={`relative border-l border-line-control ${today ? "bg-brand-tint" : ""}`}
                      style={{ height: hours.length * CC_HOUR }}
                      onDragOver={(e) => { if (!dragId) return; e.preventDefault(); const m = minsFromY(e); if (!dropHint || dropHint.mins !== m || dropHint.day !== d.getTime()) setDropHint({ day: d.getTime(), mins: m }); }}
                      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropHint(null); }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const id = e.dataTransfer.getData("text/plain");
                        const c = consults.find((x) => x.id === id);
                        const when = atMins(d, minsFromY(e));
                        setDragId(null); setDropHint(null);
                        if (c && when > now) onMove(id, when);
                      }}
                      onClick={(e) => {
                        if (e.target !== e.currentTarget) return;
                        const when = atMins(d, minsFromY(e));
                        if (when > now) onBookSlot(when);
                      }}
                    >
                      {hours.map((h, i) => (
                        <div key={h} className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-line-control" style={{ top: i * CC_HOUR }} />
                      ))}
                      {dropHint && dropHint.day === d.getTime() && (
                        <div className="pointer-events-none absolute left-1.5 right-1.5 rounded-lg border border-dashed border-brand bg-brand/[0.05] text-caption text-brand px-2 py-1 tabular-nums" style={{ top: ((dropHint.mins - CC_START * 60) / 60) * CC_HOUR + 2, height: CC_HOUR / 2 - 4 }}>
                          Move to {fmtT2(atMins(d, dropHint.mins))}
                        </div>
                      )}
                      {today && nowTop > 0 && nowTop < hours.length * CC_HOUR && (
                        <div className="pointer-events-none absolute left-0 right-0 z-[2]" style={{ top: nowTop }}>
                          <div className="h-px" style={{ backgroundColor: ACCENT }} />
                          <span className="absolute -left-1 -top-[3px] h-[7px] w-[7px] rounded-full" style={{ backgroundColor: ACCENT }} />
                        </div>
                      )}
                      {mine.map(({ c, col, cols }) => {
                        const lead = leadOf(c.leadId);
                        const st = consultStatus(c, now, nextId);
                        const ms = modeStyle(c.mode);
                        const mins = c.start.getHours() * 60 + c.start.getMinutes();
                        const top = ((mins - CC_START * 60) / 60) * CC_HOUR;
                        if (top < 0 || top >= hours.length * CC_HOUR) return null;
                        const height = Math.max((c.duration / 60) * CC_HOUR - 4, 40);
                        const end = new Date(c.start.getTime() + c.duration * 60000);
                        const movable = c.status === "scheduled" && c.start > now;
                        const muted = st.key === "noshow" || st.key === "cancelled";
                        const isOpen = pop?.id === c.id;
                        return (
                          <button
                            key={c.id}
                            draggable={movable}
                            onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; setDragId(c.id); setPop(null); }}
                            onDragEnd={() => { setDragId(null); setDropHint(null); }}
                            onClick={(e) => setPop(isOpen ? null : { id: c.id, anchor: e.currentTarget })}
                            className={`absolute z-[1] text-left rounded-lg border px-2 py-1.5 overflow-hidden transition-[box-shadow,border-color,opacity] duration-150 hover:shadow-lift ${ms.block} ${isOpen ? ms.active : ""} ${muted ? "opacity-60" : ""} ${dragId === c.id ? "opacity-40" : ""} ${movable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
                            style={{ top: top + 2, height, left: `calc(${(col / cols) * 100}% + 6px)`, width: `calc(${100 / cols}% - 12px)` }}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="h-5 w-5 shrink-0 rounded-full bg-white/80 border border-black/[0.06] text-micro font-medium text-ink-3 flex items-center justify-center">{(lead?.name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("")}</span>
                              <span className={`truncate text-small font-medium text-ink ${muted ? "line-through" : ""}`}>{lead?.name || "—"}</span>
                              {["needs", "noshow", "done", "next", "live"].includes(st.key) && <span title={st.label} className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full ${st.dot}`} />}
                            </div>
                            {height >= 44 && <div className={`mt-1 text-small tabular-nums truncate ${ms.time}`}>{fmtRange(c.start, end)}</div>}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {popC && (
        <ConsultPopover
          c={popC}
          lead={leadOf(popC.leadId)}
          st={consultStatus(popC, now, nextId)}
          anchor={pop.anchor}
          onClose={() => setPop(null)}
          onDetails={() => { setPop(null); onSelect(popC.id); }}
          onJoin={() => { setPop(null); onJoin(popC.id); }}
        />
      )}
    </div>
  );
}

function MonthGrid({ anchorDate, consults, leadOf, now, nextId, onPick, onDay }) {
  const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="grid grid-cols-7 bg-surface-subtle border-b border-line-control">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => <div key={d} className={`h-9 flex items-center justify-center text-small font-medium text-ink-2 ${i ? "border-l border-line-control" : ""}`}>{d}</div>)}
      </div>
      <div className="flex-1 min-h-0 grid grid-cols-7 auto-rows-[minmax(118px,1fr)] overflow-auto">
        {cells.map((d, i) => {
          const inMonth = d.getMonth() === anchorDate.getMonth();
          const today = dayDiff(d, now) === 0;
          const list = consults.filter((c) => dayDiff(c.start, d) === 0).sort((a, b) => a.start - b.start);
          return (
            <div key={i} className={`p-1.5 border-b border-line-control ${i % 7 ? "border-l" : ""} ${inMonth ? "" : "bg-surface-subtle"}`}>
              <button onClick={() => onDay(d)} className={`h-6 min-w-6 px-1.5 rounded-full text-small tabular-nums ${today ? "text-white font-medium" : inMonth ? "text-ink-2 hover:bg-surface-hover" : "text-ink-faint"}`} style={today ? { backgroundColor: ACCENT } : undefined}>{d.getDate()}</button>
              <div className="mt-1 space-y-1">
                {list.slice(0, 3).map((c) => {
                  const ms = modeStyle(c.mode);
                  return (
                    <button key={c.id} onClick={(e) => onPick(c, e.currentTarget)} className={`w-full flex items-center gap-1.5 rounded-md border px-1.5 h-[22px] text-small text-left ${ms.block}`}>
                      <span className={`tabular-nums shrink-0 ${ms.time}`}>{fmtTime(c.start)}</span>
                      <span className="truncate text-ink">{leadOf(c.leadId)?.name.split(" ")[0]}</span>
                    </button>
                  );
                })}
                {list.length > 3 && <button onClick={() => onDay(d)} className="px-1.5 text-caption text-ink-4 hover:text-ink">+{list.length - 3} more</button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

function ConsultationsPage({ consults, setConsults, leads, setLeads, now, showToast, dismissToast, timelines, setTimelines, setFollowups, onOpenRecord, request }) {
  const [view, setView] = useState("list");
  const [tab, setTab] = useState("today");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef(null);
  const drawerBackdropRef = useRef(null);
  usePanelFocus(drawerOpen, drawerRef, () => {});
  const grabDrawer = useSheetDrag(drawerRef, drawerBackdropRef, () => setDrawerOpen(false));
  const pendingMode = useRef(null);
  const [showPast, setShowPast] = useState(false);
  const [needsOnly, setNeedsOnly] = useState(false);
  const [bookOpen, setBookOpen] = useState(null); // {} or { date }
  const [panel, setPanel] = useState("notes"); // notes | call | outcome
  const [call, setCall] = useState(null); // { startedAt, notes }
  // The in-call timer ticks every second on the real clock; the page's `now`
  // only moves every 30 s and can lag behind the call start (which showed -1:-19).
  const [, setCallTick] = useState(0);
  useEffect(() => {
    if (!call) return;
    const t = setInterval(() => setCallTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [call]);
  const [confirmNoShow, setConfirmNoShow] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [resAnchor, setResAnchor] = useState(null);
  const closeRes = useCallback(() => setResAnchor(null), []);

  const leadById = (id) => leads.find((l) => l.id === id);
  const upcomingSorted = consults.filter((c) => c.status === "scheduled" && c.start > now).sort((a, b) => a.start - b.start);
  const nextId = upcomingSorted[0]?.id;
  const [selectedId, setSelectedId] = useState(() => nextId || consults[0]?.id);
  const sel = consults.find((c) => c.id === selectedId);
  const selLead = sel ? leadById(sel.leadId) : null;

  useEffect(() => {
    const mode = pendingMode.current || "notes";
    pendingMode.current = null;
    setPanel(mode);
    setCall(mode === "call" ? { startedAt: Date.now(), notes: "" } : null);
  }, [selectedId]);
  const openConsult = (id, mode = "notes") => {
    if (id === selectedId) {
      setPanel(mode);
      if (mode === "call") setCall({ startedAt: Date.now(), notes: "" });
    } else {
      pendingMode.current = mode;
      setSelectedId(id);
    }
    setDrawerOpen(true);
  };
  // My day's "Record outcome" and "Reschedule" open the consultation here, in the existing forms
  useEffect(() => {
    if (request?.id && consults.some((c) => c.id === request.id)) openConsult(request.id, request.mode || "notes");
  }, [request]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape" && drawerOpen && !confirmNoShow && !confirmCancel && !bookOpen) setDrawerOpen(false);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  /* ----- stats ----- */
  const todayStart = startOfDay(now);
  const weekEnd = new Date(todayStart.getTime() + 7 * DAY);
  const isNeeds = (c) => c.status === "scheduled" && c.start.getTime() + c.duration * 60000 < now;
  const active = (c) => c.status !== "rescheduled-old";
  const todayCount = consults.filter((c) => active(c) && dayDiff(c.start, now) === 0).length;
  const weekCount = consults.filter((c) => active(c) && c.start >= todayStart && c.start < weekEnd).length;
  const doneLive = consults.filter((c) => c.status === "done").length;
  const noShowLive = consults.filter((c) => c.status === "noshow").length;
  const paidLive = consults.filter((c) => c.status === "done" && (c.outcome === "Paid on call" || leadById(c.leadId)?.paymentStatus === "Paid")).length;
  const showRate = Math.round(((CONSULT_HISTORY.shows + doneLive) / (CONSULT_HISTORY.shows + CONSULT_HISTORY.noShows + doneLive + noShowLive)) * 100);
  const paidRate = Math.round(((CONSULT_HISTORY.paid + paidLive) / (CONSULT_HISTORY.shows + doneLive)) * 100);
  const needsCount = consults.filter(isNeeds).length;

  /* ----- list ----- */
  const listItems = consults
    .filter((c) => (needsOnly ? isNeeds(c) : showPast ? true : c.start >= todayStart))
    .sort((a, b) => a.start - b.start);
  const groups = [];
  listItems.forEach((c) => {
    const k = startOfDay(c.start).getTime();
    let g = groups.find((x) => x.k === k);
    if (!g) groups.push((g = { k, date: startOfDay(c.start), items: [] }));
    g.items.push(c);
  });
  const groupLabel = (d) => {
    const diff = dayDiff(d, now);
    const base = `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
    if (diff === 0) return `Today · ${base}`;
    if (diff === 1) return `Tomorrow · ${base}`;
    if (diff === -1) return `Yesterday · ${base}`;
    return base;
  };

  /* ----- mutations ----- */
  const updateLead = (id, patch) => setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const logEvents = (leadId, evs) =>
    setTimelines((t) => {
      const l = leadById(leadId);
      return { ...t, [leadId]: [...evs, ...(t[leadId] || (l ? buildTimeline(l) : []))] };
    });
  const patchConsult = (id, p) => setConsults((cs) => cs.map((c) => (c.id === id ? { ...c, ...p } : c)));

  const book = (b) => {
    const nc = { id: uid(), duration: 30, status: "scheduled", bookedAt: new Date(), ...b };
    const l = leadById(b.leadId);
    setConsults((cs) => [...cs, nc]);
    const evs = [{ id: uid(), type: "followup", by: ME, at: new Date(), when: b.start, action: `Consult booked · ${b.mode}` }];
    if (["New", "Qualified"].includes(l.stage)) evs.unshift({ id: uid(), type: "stage", from: l.stage, to: "Consult booked", by: ME, at: new Date() });
    logEvents(l.id, evs);
    updateLead(l.id, { ...(["New", "Qualified"].includes(l.stage) ? { stage: "Consult booked" } : {}), nextFollowUp: b.start, nextAction: "Consult call" });
    setBookOpen(null);
    setSelectedId(nc.id);
    showToast(`Consult booked for ${l.name} · ${fmtDay(b.start)}, ${fmtTime(b.start)}`, () => {
      setConsults((cs) => cs.filter((c) => c.id !== nc.id));
      dismissToast();
    });
  };

  const reschedule = (id, start) => {
    const c = consults.find((x) => x.id === id);
    if (!c || c.status !== "scheduled") return;
    const snapshot = consults;
    patchConsult(id, { start, rescheduledFrom: c.rescheduledFrom || c.start });
    logEvents(c.leadId, [{ id: uid(), type: "followup", by: ME, at: new Date(), when: start, action: `Consult rescheduled from ${fmtDay(c.start)}, ${fmtTime(c.start)}` }]);
    updateLead(c.leadId, { nextFollowUp: start, nextAction: "Consult call" });
    showToast(`Rescheduled to ${fmtDay(start)}, ${fmtTime(start)}`, () => {
      setConsults(snapshot);
      dismissToast();
    });
  };

  // With no consult left on the calendar, "Consult booked" is no longer true:
  // the lead goes back to Qualified so it shows up for a rebook.
  const releaseBooking = (c, l, at) => {
    const another = consults.some((x) => x.id !== c.id && x.leadId === l.id && x.status === "scheduled");
    if (another || l.stage !== "Consult booked") return [];
    return [{ id: uid(), type: "stage", from: "Consult booked", to: "Qualified", by: ME, at: new Date(at.getTime() + 1) }];
  };

  const markNoShow = () => {
    const c = sel;
    const l = selLead;
    if (!c || !l || c.start > Date.now()) return; // a consult that hasn't started can't be missed
    patchConsult(c.id, { status: "noshow" });
    const at = new Date();
    const stageEvs = releaseBooking(c, l, at);
    logEvents(l.id, [...stageEvs, { id: uid(), type: "edit", by: ME, at, text: `Consult marked no-show · ${fmtTime(c.start)}` }]);
    const due = workHours(roundQuarter(new Date(Date.now() + 4 * 3600000)));
    setFollowups((fs) => [...fs, { id: uid(), leadId: l.id, type: "Call", action: "Call to rebook consult", due, owner: ME, status: "open", auto: "Consult no-show", createdAt: at }]);
    updateLead(l.id, { ...(stageEvs.length ? { stage: "Qualified" } : {}), nextFollowUp: due, nextAction: "Call to rebook consult", tag: "Not responding" });
    setConfirmNoShow(false);
    showToast(`Marked no-show · rebook call set for ${dayDiff(due, now) === 0 ? "today" : "tomorrow"}, ${fmtTime(due)}`);
  };

  const cancelConsult = (reason, rebook) => {
    const c = sel;
    const l = selLead;
    if (!c || !l || c.status !== "scheduled") return;
    const snapshot = { consults, lead: l };
    patchConsult(c.id, { status: "cancelled", cancelReason: reason, cancelledAt: new Date() });
    const at = new Date();
    const stageEvs = releaseBooking(c, l, at);
    logEvents(l.id, [...stageEvs, { id: uid(), type: "edit", by: ME, at, text: `Consult on ${fmtDay(c.start)}, ${fmtTime(c.start)} cancelled · ${reason}` }]);
    const due = rebook ? workHours(roundQuarter(new Date(Date.now() + DAY))) : null;
    const fuId = rebook ? uid() : null;
    if (rebook) setFollowups((fs) => [...fs, { id: fuId, leadId: l.id, type: "Call", action: "Call to rebook consult", due, owner: ME, status: "open", auto: "Consult cancelled", createdAt: at }]);
    updateLead(l.id, { ...(stageEvs.length ? { stage: "Qualified" } : {}), nextFollowUp: due, nextAction: rebook ? "Call to rebook consult" : null });
    setConfirmCancel(false);
    showToast(`Consult cancelled${rebook ? " · rebook call set for tomorrow" : ""}`, () => {
      setConsults(snapshot.consults);
      updateLead(l.id, { stage: snapshot.lead.stage, nextFollowUp: snapshot.lead.nextFollowUp, nextAction: snapshot.lead.nextAction });
      if (fuId) setFollowups((fs) => fs.filter((f) => f.id !== fuId));
      dismissToast();
    });
  };

  const saveOutcome = (o) => {
    const c = sel;
    const l = selLead;
    const at = new Date();
    const duration = call ? Math.max(1, Math.round((Date.now() - call.startedAt) / 60000)) : c.duration;
    patchConsult(c.id, { status: "done", outcome: o.outcome, packageQuoted: o.packageQuoted, priceQuoted: o.priceQuoted, objections: o.objections, notes: o.notes });
    const tag = { Interested: "Interested", "Needs time": "Deferred", "Price concern": "Price concern", "Not interested": "Lost", "Paid on call": "Converted" }[o.outcome];
    const evs = [{ id: uid(), type: "call", label: "Consult", by: ME, at, duration, outcome: tag, notes: [o.notes, o.objections.length ? `Objections: ${o.objections.join(", ")}` : "", `Quoted ${o.packageQuoted} at ${fmtINR(o.priceQuoted)}`].filter(Boolean).join(" · ") }];
    let patch = { tag, package: o.packageQuoted, lastActivity: { type: "Consult", at, by: ME, none: false } };
    const toStage = (to) => {
      if (l.stage !== to) evs.unshift({ id: uid(), type: "stage", from: l.stage, to, by: ME, at: new Date(at.getTime() + 1000) });
      patch.stage = to;
    };
    if (o.outcome === "Paid on call") {
      // Ending a call never marks a sale as won — payment has to be verified first
      toStage("Payment pending");
      const verifyAt = workHours(roundQuarter(new Date(Date.now() + 2 * 3600000)));
      patch = { ...patch, nextFollowUp: verifyAt, nextAction: "Verify payment received", needsReply: false };
      evs.unshift({ id: uid(), type: "followup", by: ME, at: new Date(at.getTime() + 2000), when: verifyAt, action: `Verify payment received · ${fmtINR(o.priceQuoted)} said paid on call` });
      setFollowups((fs) => [...fs, { id: uid(), leadId: l.id, type: "Payment", action: "Verify payment received", due: verifyAt, owner: ME, status: "open", createdAt: at }]);
    } else if (o.outcome === "Not interested") {
      toStage("Lost");
      patch = { ...patch, lostReason: o.objections.includes("Price") ? "Price" : o.objections.includes("Family help available") ? "Family will manage" : "Not needed", prevStage: "Consult done", nextFollowUp: null };
    } else if (o.sendLink) {
      toStage("Payment pending");
      patch = { ...patch, paymentStatus: "Link sent", paymentLinkOpened: false };
      evs.unshift({ id: uid(), type: "payment", status: "sent", amount: o.priceQuoted, by: ME, at: new Date(at.getTime() + 2000), note: "Not opened yet" });
    } else toStage("Consult done");
    if (o.next) {
      patch = { ...patch, nextFollowUp: o.next, nextAction: o.sendLink ? "Check on the payment link" : "Follow up after consult" };
      evs.unshift({ id: uid(), type: "followup", by: ME, at: new Date(at.getTime() + 3000), when: o.next, action: patch.nextAction });
      setFollowups((fs) => [...fs, { id: uid(), leadId: l.id, type: o.sendLink ? "Payment" : "Call", action: patch.nextAction, due: o.next, owner: ME, status: "open", createdAt: at }]);
    }
    updateLead(l.id, patch);
    logEvents(l.id, evs);
    setPanel("notes");
    setCall(null);
    setDrawerOpen(false);
    showToast(`Outcome saved · ${o.outcome}${o.sendLink ? " · marked payment link as sent" : o.outcome === "Paid on call" ? " · verify payment to mark Won" : ""}`);
  };

  /* ----- side panel: key notes, call notes, outcome ----- */
  const renderPanel = () => {
    if (!sel || !selLead) return <div className="p-6 text-center text-body text-ink-4">Select a consultation</div>;
    const l = selLead;
    const st = consultStatus(sel, now, nextId);
    const tl = (timelines[l.id] || buildTimeline(l)).filter((e) => e.type !== "edit").slice(0, 3);
    const born = l.careKind === "B";
    const facts = [l.careUnknown ? null : born ? (babyAge(l, now) ? `Baby ${babyAge(l, now)}` : "Baby born") : careStage(l, now).split(" · ")[1] ? `${careStage(l, now).split(" · ")[1].replace("w", " weeks")}` : "Expecting", NICU_DAYS[l.name] ? `NICU ${NICU_DAYS[l.name]} days` : null, l.babies > 1 ? "Twins" : null, l.hospital, l.zone].filter(Boolean).join(" · ");
    const section = (title, children, icon) => (
      <div className="mt-4">
        <div className="flex items-center gap-1 text-small font-medium text-ink-4 mb-1">{icon}{title}</div>
        {children}
      </div>
    );
    const elapsed = call ? Math.max(0, Math.floor((Date.now() - call.startedAt) / 1000)) : 0;
    return (
      <div className="p-4">
        <div className="flex items-center gap-1.5 text-caption text-ink-4">
          {panel === "call" ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> In call · <span className="tabular-nums">{String(Math.floor(elapsed / 60)).padStart(2, "0")}:{String(elapsed % 60).padStart(2, "0")}</span></span>
          ) : panel === "outcome" ? (
            <span className="font-medium text-ink">Log outcome · {fmtTime(sel.start)}</span>
          ) : (
            <>Consultation · <span className="tabular-nums">{fmtTime(sel.start)}</span></>
          )}
          <span className="ml-auto inline-flex items-center gap-1">{sel.mode === "Video" ? <Video className="h-3 w-3" /> : <Phone className="h-3 w-3" />} {sel.mode}</span>
        </div>
        <button onClick={() => onOpenRecord(l.id)} className="mt-2 text-title-sm font-semibold tracking-[-0.01em] hover:underline underline-offset-2 decoration-line-heavy">{l.name}</button>
        <div className="text-small text-ink-4 tabular-nums leading-snug">{facts}</div>

        {panel === "call" && (
          <div className="mt-4">
            <textarea autoFocus rows={9} value={call.notes} onChange={(e) => setCall((c) => ({ ...c, notes: e.target.value }))} placeholder="Notes while you talk: needs, objections, who decides, dates…" className="w-full resize-none rounded-lg border border-line-control px-3 py-2 text-body leading-relaxed outline-none placeholder:text-ink-placeholder focus:border-line-heavy" />
            <PrimaryButton onClick={() => setPanel("outcome")} className="mt-3 w-full flex items-center justify-center gap-1.5 bg-red-600 hover:bg-red-700"><PhoneOff className="h-3.5 w-3.5" /> End call and log outcome</PrimaryButton>
          </div>
        )}

        {panel === "outcome" && (
          <div className="mt-4">
            <ConsultOutcomeForm consult={sel} lead={l} callNotes={call?.notes} onCancel={() => setPanel(call ? "call" : "notes")} onSave={saveOutcome} />
          </div>
        )}

        {panel === "notes" && (
          <>
            {sel.status === "done" ? (
              section(
                "Outcome",
                <div className="text-body leading-relaxed">
                  <DotLabel dot={OUTCOME_DOT[sel.outcome] || "bg-stone-400"}>{sel.outcome}</DotLabel>
                  {sel.packageQuoted && <div className="text-ink-3 tabular-nums">Quoted {sel.packageQuoted} · {fmtINR(sel.priceQuoted)}</div>}
                  {sel.objections?.length > 0 && <div className="text-ink-3">Objections: {sel.objections.join(", ")}</div>}
                  {sel.notes && <div className="mt-1 text-ink-2">{sel.notes}</div>}
                </div>
              )
            ) : sel.status === "noshow" ? (
              section(
                "No-show",
                <div className="text-body text-ink-3">
                  A call to rebook is in Follow-ups.
                  {l.phone && (
                    <button
                      onClick={() => openWhatsApp(l.phone, `Hi ${firstName(l)}, we missed you for the consult today. No worries at all — would you like to pick a new time? Reply with a day that suits you.`)}
                      className="mt-2 flex items-center gap-1.5 text-body text-ink-2 hover:text-ink underline underline-offset-2"
                    >
                      <WhatsAppIcon className="h-3.5 w-3.5" /> Send a rebook message on WhatsApp
                    </button>
                  )}
                </div>
              )
            ) : sel.status === "cancelled" ? (
              section("Cancelled", <div className="text-body text-ink-3">{sel.cancelReason || "Cancelled"}</div>)
            ) : null}
            {section("Key notes", <KeyNotes notes={l.keyNotes || seedKeyNotes(l)} onChange={(list) => updateLead(l.id, { keyNotes: list })} />)}
            {section(
              "Last 3 interactions",
              <ul className="space-y-1">
                {tl.map((e) => (
                  <li key={e.id} className="flex items-baseline gap-2 text-small">
                    <span className="min-w-0 flex-1 truncate text-ink-2">{eventLine(e)}</span>
                    <span className="shrink-0 text-ink-4 tabular-nums">{fmtRel(now - e.at)}</span>
                  </li>
                ))}
              </ul>
            )}
            {sel.status === "scheduled" && (
              <div className="mt-5 flex items-center gap-1.5">
                {st.key === "needs" ? (
                  <PrimaryButton onClick={() => setPanel("outcome")} className="flex-1 flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-700"><Check className="h-3.5 w-3.5" /> Log outcome</PrimaryButton>
                ) : (
                  <PrimaryButton onClick={() => { setCall({ startedAt: Date.now(), notes: "" }); setPanel("call"); }} className="flex-1 flex items-center justify-center gap-1.5"><Phone className="h-3.5 w-3.5" /> Start call</PrimaryButton>
                )}
                <button onClick={(e) => setResAnchor(resAnchor ? null : e.currentTarget)} title="Reschedule" aria-label="Reschedule" className="h-8 w-8 rounded-md border border-line-control flex items-center justify-center text-ink-3 hover:bg-surface-subtle hover:text-ink"><CalendarClock className="h-4 w-4" /></button>
                <button
                  onClick={() => setConfirmNoShow(true)}
                  disabled={sel.start > now}
                  title={sel.start > now ? "No-show can be marked once the consult time has passed" : "Mark no-show"}
                  aria-label="Mark no-show"
                  className="h-8 w-8 rounded-md border border-line-control flex items-center justify-center text-ink-3 hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-40 disabled:pointer-events-none"
                >
                  <UserX className="h-4 w-4" />
                </button>
                <button onClick={() => setConfirmCancel(true)} title="Cancel consult" aria-label="Cancel consult" className="h-8 w-8 rounded-md border border-line-control flex items-center justify-center text-ink-3 hover:bg-surface-subtle hover:text-ink"><CircleX className="h-4 w-4" /></button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  // The family's journey as quiet text (the CRM's signature), not a coloured category chip
  const careChip = (l) => (
    <span className="inline-flex items-center gap-1 text-small text-ink-3 tabular-nums whitespace-nowrap">
      {l.careUnknown ? null : l.careKind === "B" ? <Baby className="h-3.5 w-3.5 text-ink-placeholder" strokeWidth={1.5} /> : <Sprout className="h-3.5 w-3.5 text-ink-placeholder" strokeWidth={1.5} />}
      {careLabel(l, now, "Pregnancy")}
    </span>
  );

  const TABS = [
    { id: "today", label: "Today", fn: (c) => dayDiff(c.start, now) === 0 && c.status !== "cancelled", sort: 1 },
    { id: "upcoming", label: "Upcoming", fn: (c) => c.status === "scheduled" && dayDiff(c.start, now) > 0, sort: 1 },
    { id: "completed", label: "Completed", fn: (c) => c.status === "done", sort: -1 },
    { id: "cancelled", label: "Cancelled", fn: (c) => c.status === "cancelled", sort: 1 },
    { id: "noshow", label: "No-show", fn: (c) => c.status === "noshow", sort: -1 },
  ];
  const tabDef = TABS.find((t) => t.id === tab);
  const rows = consults.filter(tabDef.fn).sort((a, b) => (a.start - b.start) * tabDef.sort);

  const rebook = (c) => setBookOpen({ leadName: leadById(c.leadId)?.name });

  const actionFor = (c, st) => {
    const base = "h-8 rounded-lg px-3 text-body font-medium inline-flex items-center gap-1.5 transition-colors duration-150";
    const secondary = `${base} border border-line-control bg-white text-ink hover:bg-surface-subtle hover:border-line-strong`;
    if (c.status === "cancelled" || c.status === "noshow")
      return <button onClick={(e) => { e.stopPropagation(); rebook(c); }} className={secondary}><CalendarPlus className="h-3.5 w-3.5" /> Rebook</button>;
    if (c.status === "done") return <button onClick={(e) => { e.stopPropagation(); openConsult(c.id); }} className={secondary}>View outcome</button>;
    if (st.key === "needs") return <button onClick={(e) => { e.stopPropagation(); openConsult(c.id, "outcome"); }} className={secondary}>Log outcome</button>;
    const Icon = c.mode === "Video" ? Video : Phone;
    return (
      <button
        onClick={(e) => { e.stopPropagation(); openConsult(c.id, "call"); }}
        className={st.soon ? `${base} bg-ink text-white shadow-xs hover:bg-black` : secondary}
      >
        <Icon className="h-3.5 w-3.5" /> {c.mode === "Video" ? "Join" : "Call"}
      </button>
    );
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-48px)] md:h-[100dvh]">
      <div className="px-5 md:px-8 pt-8 md:pt-10 shrink-0">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-h1 font-medium tracking-[-0.01em]">Consultations</h1>
            <p className="mt-1 text-body text-ink-4">Join, then record the outcome. Ending a call never marks a sale as won.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 flex items-center rounded-md border border-line-control bg-surface-subtle p-0.5">
              {[["list", "List", List], ["week", "Calendar", CalendarDays]].map(([v, label, Icon]) => (
                <button key={v} onClick={() => setView(v)} className={`h-[26px] rounded-md px-2.5 text-small inline-flex items-center gap-1.5 transition-colors duration-150 ${view === v ? "bg-white text-ink font-medium shadow-ring-line" : "text-ink-4 hover:text-ink"}`}>
                  <Icon className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>
            <SecondaryButton onClick={() => setBookOpen({})} className="flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" /> Book consultation</SecondaryButton>
          </div>
        </div>

        {view === "list" && (
          <div className="mt-6 flex items-center gap-6 border-b border-line overflow-x-auto">
            {TABS.map((t) => {
              const n = consults.filter(t.fn).length;
              const on = tab === t.id;
              return (
                <button key={t.id} onClick={() => setTab(t.id)} className={`relative h-10 flex items-center gap-2 text-body whitespace-nowrap transition-colors duration-150 ${on ? "text-ink font-medium" : "text-ink-4 hover:text-ink"}`}>
                  {t.label}
                  <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-caption font-medium tabular-nums flex items-center justify-center ${on ? "bg-brand/10 text-brand" : "bg-surface-active text-ink-3"}`}>{n}</span>
                  {on && <span className="absolute -bottom-px left-0 right-0 h-[1.5px] rounded-full bg-ink" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0">
        {view === "week" ? (
          <div className="h-full flex flex-col pt-4">
            <div className="px-5 md:px-8 pb-2 flex items-center gap-1.5 text-small text-ink-4">
              <span className="text-ink-4">Click an empty slot to book · drag a consultation to move it</span>
            </div>
            <div className="flex-1 min-h-0">
              <ConsultCalendar consults={consults.filter((c) => c.status !== "cancelled")} leads={leads} now={now} nextId={nextId} onMove={reschedule} onSelect={(id) => openConsult(id, consultStatus(consults.find((c) => c.id === id), now, nextId).key === "needs" ? "outcome" : "notes")} onJoin={(id) => openConsult(id, "call")} onBookSlot={(date) => setBookOpen({ date })} />
            </div>
          </div>
        ) : (
          <div className="h-full overflow-y-auto">
            <div className="px-5 md:px-8 py-5 pb-24 max-w-[1180px]">
              {/* Automatic WhatsApp consult reminders are not connected yet */}
              {rows.length ? (
                <div className="overflow-hidden rounded-xl border border-line bg-white">
                  {rows.map((c, i) => {
                    const l = leadById(c.leadId);
                    if (!l) return null;
                    const st = consultStatus(c, now, nextId);
                    const showDate = tab !== "today";
                    const prevDay = i > 0 && dayDiff(rows[i - 1].start, c.start) === 0;
                    return (
                      <div
                        key={c.id}
                        onClick={() => openConsult(c.id)}
                        className={`group grid grid-cols-[60px_minmax(0,1fr)] sm:grid-cols-[92px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 sm:gap-4 px-4 sm:px-5 py-3.5 cursor-pointer transition-colors duration-150 ${i ? "border-t border-line" : ""} ${st.soon ? "bg-brand/[0.035] hover:bg-brand/[0.06]" : drawerOpen && selectedId === c.id ? "bg-surface-sidebar" : "hover:bg-surface-subtle"}`}
                      >
                        <div>
                          <div className={`text-body font-medium tabular-nums ${c.status === "cancelled" ? "text-ink-4 line-through" : "text-ink"}`}>{fmtTime(c.start).toUpperCase()}</div>
                          <div className="text-small text-ink-4 tabular-nums">{showDate ? (dayDiff(c.start, now) === 1 ? "Tomorrow" : dayDiff(c.start, now) === -1 ? "Yesterday" : fmtDay(c.start)) : `${c.duration} min`}</div>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-body-lg font-medium text-ink">{l.name}</span>
                            {careChip(l)}
                            {consultFlags(l).map((f) => (
                              <span key={f} className="rounded-md bg-surface-hover px-1.5 py-px text-caption text-ink-3">{f}</span>
                            ))}
                          </div>
                          <div className="mt-1 flex items-center gap-2 flex-wrap text-small text-ink-4">
                            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-caption font-medium tabular-nums ${st.cls}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${st.dot} ${st.key === "live" ? "animate-pulse" : ""}`} />
                              {st.label}
                            </span>
                            <span className="truncate">
                              {l.careKind === "B" ? "Postnatal consultation" : "Prenatal consultation"}{l.zone ? ` · ${l.zone}` : ""}
                              {c.status === "cancelled" && c.cancelReason ? ` · ${c.cancelReason}` : ""}
                              {c.rescheduledFrom && c.status === "scheduled" ? ` · moved from ${fmtDay(c.rescheduledFrom)}` : ""}
                            </span>
                          </div>
                        </div>
                        <div className="col-start-2 sm:col-start-auto flex items-center gap-3">
                          {actionFor(c, st)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-line-control py-16 text-center">
                  <CalendarDays className="h-5 w-5 mx-auto text-ink-4 mb-2" />
                  <div className="text-body font-medium">No {tabDef.label.toLowerCase()} consultations</div>
                  {tab !== "completed" && tab !== "noshow" && (
                    <button onClick={() => setBookOpen({})} className="mt-2 text-small text-ink-3 underline underline-offset-2 hover:text-ink">Book consultation</button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right-side panel: key notes, in-call notes, outcome */}
      <div ref={drawerBackdropRef} onClick={() => setDrawerOpen(false)} className={`fixed inset-0 z-40 bg-black/10 max-md:bg-black/25 transition-opacity duration-200 max-md:duration-500 ${drawerOpen ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <aside ref={drawerRef} tabIndex={-1} inert={!drawerOpen} aria-label="Consultation details" onPointerDown={(e) => e.target.closest("[data-sheet-grab]") && grabDrawer(e)} className={`${sheetCls(drawerOpen)} md:shadow-panel`}>
        <SheetHandle />
        <div data-sheet-grab className="h-12 shrink-0 flex items-center justify-between px-4 border-b border-line max-md:touch-none">
          <span className="text-small leading-4 text-ink-4">Consultation</span>
          <button onClick={() => setDrawerOpen(false)} className="h-7 w-7 rounded-md flex items-center justify-center text-ink-4 hover:bg-surface-hover hover:text-ink" aria-label="Close panel"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto">{renderPanel()}</div>
      </aside>

      {resAnchor && sel && (
        <FixedMenu anchor={resAnchor} onClose={closeRes} width={260} align="right">
          <MenuHeading>Reschedule · free slots</MenuHeading>
          {[0, 1, 2].map((off) => {
            const d = startOfDay(new Date(Date.now() + off * DAY));
            const s = freeSlots(consults, d, now, sel.id).slice(0, 8);
            if (!s.length) return null;
            return (
              <div key={off} className="px-2 py-1.5">
                <div className="text-caption text-ink-4 mb-1">{off === 0 ? "Today" : off === 1 ? "Tomorrow" : fmtDay(d)}</div>
                <div className="grid grid-cols-4 gap-1">
                  {s.map((x) => (
                    <button key={x.getTime()} onClick={() => { closeRes(); reschedule(sel.id, x); }} className="h-7 rounded-md border border-line-control text-caption tabular-nums hover:border-ink">{fmtTime(x).replace(" ", "")}</button>
                  ))}
                </div>
              </div>
            );
          })}
        </FixedMenu>
      )}

      {confirmNoShow && sel && (
        <Modal title="Mark as no-show?" onClose={() => setConfirmNoShow(false)} width={400}>
          <div className="p-5 text-body leading-relaxed text-ink-2">
            {selLead?.name} didn&apos;t join the {fmtTime(sel.start)} consult. A call to rebook is added to your follow-ups in about 4 hours{selLead?.stage === "Consult booked" ? ", and the lead moves back to Qualified" : ""}. You can send them a WhatsApp from the consult afterwards.
          </div>
          <div className="flex justify-end gap-2 px-5 pb-5">
            <SecondaryButton onClick={() => setConfirmNoShow(false)}>Cancel</SecondaryButton>
            <PrimaryButton onClick={markNoShow} className="bg-red-600 hover:bg-red-700">Mark no-show</PrimaryButton>
          </div>
        </Modal>
      )}

      {confirmCancel && sel && <CancelConsultModal consult={sel} lead={selLead} onClose={() => setConfirmCancel(false)} onConfirm={cancelConsult} />}

      {bookOpen && <BookConsultModal leads={leads} consults={consults} now={now} initial={bookOpen} onClose={() => setBookOpen(null)} onBook={book} />}
    </div>
  );
}

const CANCEL_REASONS = ["Family asked to cancel", "Family will rebook later", "Booked by mistake", "Other"];

function CancelConsultModal({ consult, lead, onClose, onConfirm }) {
  const [reason, setReason] = useState(CANCEL_REASONS[0]);
  const [rebook, setRebook] = useState(true);
  return (
    <Modal title="Cancel this consult?" onClose={onClose} width={400}>
      <div className="p-5 text-body text-ink-2">
        <p>
          {lead?.name}, {fmtDay(consult.start)} at {fmtTime(consult.start)}.
          {lead?.stage === "Consult booked" ? " The lead moves back to Qualified." : ""}
        </p>
        <div className="mt-4 mb-2 text-small leading-4 text-ink-4">Reason</div>
        <div className="space-y-0.5">
          {CANCEL_REASONS.map((r) => (
            <label key={r} className="flex items-center gap-2.5 h-8 px-2 -mx-2 rounded-md text-body cursor-pointer hover:bg-surface-sidebar">
              <input type="radio" name="cancel-reason" checked={reason === r} onChange={() => setReason(r)} className="accent-ink" />
              {r}
            </label>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2.5 text-body cursor-pointer">
          <input type="checkbox" checked={rebook} onChange={(e) => setRebook(e.target.checked)} className="accent-ink" />
          Add a call to rebook tomorrow
        </label>
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <SecondaryButton onClick={onClose}>Keep consult</SecondaryButton>
        <PrimaryButton onClick={() => onConfirm(reason, rebook)} className="bg-red-600 hover:bg-red-700">Cancel consult</PrimaryButton>
      </div>
    </Modal>
  );
}

/* ==========================================================================
   PIPELINE — kanban over the same leads
   ========================================================================== */

const PIPE_COLUMNS = ["New", "Qualified", "Consult booked", "Consult done", "Payment pending"];
// Days in stage before a card counts as stuck (Consult booked is measured from the consult time)
const STUCK_LIMITS = { Qualified: 3, "Consult booked": 1, "Consult done": 2, "Payment pending": 2 };

const leadValue = (l) => packageValue(l);
const fmtLakh = (n) => fmtShortINR(n);

// The New column lists the newest enquiries first: nothing in New counts as
// stuck, so "Stuck first" put the oldest on top and pushed today's leads past
// the first page of cards.
const defaultPipeSort = (stage) => (stage === "New" ? "newest" : "stuck");
// When a card entered its stage. For New that includes a repeat enquiry from
// the website (which reopens the lead without a stage change in the CRM).
const inStageSince = (l) => {
  const t = (d) => (d instanceof Date ? d.getTime() : d ? new Date(d).getTime() : 0) || 0;
  const since = t(l.stageSince) || t(l.createdAt);
  return l.stage === "New" ? Math.max(since, t(l.enquiredAt), t(l.createdAt)) : since;
};

function stuckDays(l, consults, now) {
  const limit = STUCK_LIMITS[l.stage];
  if (!limit) return 0;
  if (l.stage === "Consult booked") {
    const past = consults.filter((c) => c.leadId === l.id && c.status === "scheduled" && c.start < now).sort((a, b) => b.start - a.start)[0];
    if (!past) return 0;
    const over = Math.floor((now - past.start) / DAY);
    return over >= limit ? over : 0;
  }
  const since = l.stageSince || l.createdAt;
  const d = Math.floor((now - since) / DAY);
  return d > limit ? d : 0;
}

// ---------- Pipeline cards (Pivora-style) ----------
const STAGE_BAR = { New: "#A8A29E", Qualified: "#14B8A6", "Consult booked": "#3B82F6", "Consult done": "#F59E0B", "Payment pending": "#F97316", Won: "#10B981" };
// Colour is reserved for urgency: only High priority gets a tint; package and source stay neutral
const PRIORITY_TAG = { High: "bg-ink text-white", Medium: "bg-surface-hover text-ink-2", Low: "bg-surface-hover text-ink-3" };
const priorityOf = (l) => leadPriority(l);
const PIPE_FIELDS = [
  ["priority", "Priority"],
  ["package", "Package"],
  ["source", "Source icon"],
  ["status", "Next step"],
  ["value", "Value"],
  ["date", "Key date"],
  ["timeline", "Care timeline"],
];
const PIPE_SORTS = [
  ["stuck", "Stuck first"],
  ["value", "Highest value"],
  ["newest", "Newest in stage"],
  ["manual", "Manual (drag order)"],
];
const Tag2 = ({ cls, children }) => <span className={`inline-flex items-center h-[22px] rounded-md px-2 text-small font-medium leading-none whitespace-nowrap ${cls}`}>{children}</span>;

function pipeStatus(l, consults, now) {
  const consult = consults.filter((c) => c.leadId === l.id && c.status === "scheduled" && c.start > now).sort((a, b) => a.start - b.start)[0];
  if (l.stage === "Won") return { text: `Paid · ${l.package || "care plan"} confirmed`, tone: "text-ink-3" };
  if (l.needsReply) return { text: "Unread WhatsApp · reply now", tone: "text-red-700" };
  if (consult) return { text: `Consult ${dayDiff(consult.start, now) === 0 ? "today" : dayDiff(consult.start, now) === 1 ? "tomorrow" : fmtDay(consult.start)}, ${fmtTime(consult.start)}`, tone: "text-ink-3" };
  if (l.paymentStatus === "Link sent") return { text: `Payment link ${l.paymentLinkOpened ? "opened, not paid" : "sent, not opened"}`, tone: "text-ink-3" };
  if (l.nextFollowUp && dayDiff(l.nextFollowUp, now) < 0) return { text: `Follow-up ${-dayDiff(l.nextFollowUp, now)}d late · ${l.nextAction || NEXT_ACTION_BY_STAGE[l.stage] || "call"}`, tone: "text-red-700" };
  return { text: l.nextAction || NEXT_ACTION_BY_STAGE[l.stage] || "Follow up", tone: "text-ink-3" };
}

function PipeCard({ l, consults, now, fields, active, lifted }) {
  const stuck = stuckDays(l, consults, now);
  const st = pipeStatus(l, consults, now);
  const pr = priorityOf(l);
  const value = l.stage === "Won" ? l.amountPaid || packageValue(l) : packageValue(l);
  const born = l.careKind === "B";
  const keyDate = born ? (l.babyDob ? `Born ${fmtShortDate(l.babyDob)}` : "Born") : l.dueDate ? `Due ${fmtShortDate(l.dueDate)}` : "Expecting";
  return (
    <div
      className={`rounded-xl border bg-white px-3.5 pt-3 pb-3 select-none ${
        lifted
          ? "border-line-control shadow-[0_22px_48px_-14px_rgba(16,24,40,0.28),0_4px_10px_rgba(16,24,40,0.06)]"
          : active
            ? "border-brand shadow-[0_0_0_1px_#B4436C]"
            : "border-line-control shadow-xs group-hover/card:border-line-strong group-hover/card:shadow-raise"
      } transition-[border-color,box-shadow] duration-150`}
    >
      <div className="flex items-center gap-1.5 min-h-[22px]">
        {fields.priority && <Tag2 cls={PRIORITY_TAG[pr]}>{pr}</Tag2>}
        {fields.package && <span className={`text-small whitespace-nowrap ${l.package ? "text-ink-3" : "text-ink-4"}`}>{l.package || "No package"}</span>}
        <span className="ml-auto flex items-center gap-1.5">
          {stuck > 0 && <span title={`Stuck ${stuck} days in ${l.stage}`} className="inline-flex items-center gap-1 h-[22px] rounded-md px-1.5 text-caption font-medium text-red-700 bg-red-50 tabular-nums"><AlertTriangle className="h-3 w-3" />{stuck}d</span>}
          {l.unread > 0 && <span title={`${l.unread} unread on WhatsApp`} className="inline-flex items-center gap-1 text-small text-ink-4 tabular-nums"><MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />{l.unread}</span>}
        </span>
      </div>
      <div className="mt-2.5 flex items-center gap-2 min-w-0">
        {fields.source && (
          <span title={l.source} className="shrink-0 flex text-ink-placeholder">
            <SourceIcon source={l.source} />
          </span>
        )}
        <span className="truncate text-body-lg font-semibold text-ink tracking-[-0.005em]">{l.name}</span>
      </div>
      {fields.status && <div className={`mt-1 text-small truncate ${st.tone}`}>{st.text}</div>}
      {fields.timeline && <CareTimeline lead={l} now={now} compact />}
      {(fields.value || fields.date) && (
        <div className="mt-3 pt-2.5 border-t border-line-subtle flex items-center gap-2 text-small tabular-nums min-w-0">
          {fields.value && value > 0 && <span className="font-medium text-ink-2">{fmtINR(value)}</span>}
          {fields.value && fields.date && <span className="h-1 w-1 rounded-full bg-line-heavy shrink-0" />}
          {fields.date && <span className="text-ink-4 truncate">{keyDate}</span>}
        </div>
      )}
    </div>
  );
}

const ToolbarButton = ({ children, active, primary, ...p }) => (
  <button
    {...p}
    className={`h-8 rounded-md border px-3 inline-flex items-center gap-1.5 text-body transition-colors duration-150 ${
      primary ? "border-transparent bg-ink font-medium text-white hover:bg-black" : active ? "border-line-heavy bg-surface-hover text-ink" : "border-line-control bg-white text-ink-2 hover:border-line-heavy hover:bg-surface-subtle"
    }`}
  >
    {children}
  </button>
);

// FLIP: animate cards sliding to their new position whenever the board re-lays out
function useCardFlip(rootRef) {
  const prev = useRef(new Map());
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const next = new Map();
    root.querySelectorAll("[data-flip]").forEach((n) => {
      const key = n.dataset.flip;
      const pos = { col: n.dataset.col, top: n.offsetTop };
      next.set(key, pos);
      const p = prev.current.get(key);
      if (p && p.col === pos.col && Math.abs(p.top - pos.top) > 1) {
        // Cards run an entrance animation on the wrapper, so slide the inner card instead
        const t = n.hasAttribute("data-flip-inner") ? n.firstElementChild : n;
        t.style.transition = "none";
        t.style.transform = `translateY(${p.top - pos.top}px)`;
        requestAnimationFrame(() => {
          t.style.transition = "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)";
          t.style.transform = "";
        });
      }
    });
    prev.current = next;
  });
}

function PipelinePage({ leads, setLeads, consults, now, showToast, dismissToast, setTimelines, onOpenRecord, onAddLead, onOpenTable, onBookConsult }) {
  const [prio, setPrio] = useState("All");
  const [care, setCare] = useState("All");
  const [source, setSource] = useState("All");
  const [pkg, setPkg] = useState("All");
  const [menu, setMenu] = useState(null);
  const [pending, setPending] = useState(null); // { ids, stage }
  const [panelId, setPanelId] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [fields, setFields] = useState({ priority: true, package: true, source: true, status: true, value: true, date: true, timeline: true });
  const [collapsedCols, setCollapsedCols] = useState({});
  const [colSort, setColSort] = useState({});
  const [order, setOrder] = useState({}); // stage -> ids (manual order)
  const [drag, setDrag] = useState(null); // { id, from, w, h, offX, offY, x, y, overStage, overIndex, zone, phase, tx, ty }
  const dragRef = useRef(null);
  const pressRef = useRef(null);
  const boardRef = useRef(null);
  const colRefs = useRef({});
  const listRefs = useRef({});
  const zoneRefs = useRef({});
  const phRef = useRef(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  useCardFlip(boardRef);

  useEffect(() => {
    const k = (e) => {
      if (e.key !== "Escape" || pending || menu) return;
      if (dragRef.current) return cancelDrag();
      if (panelId) setPanelId(null);
      else if (searchOpen) { setSearchOpen(false); setQuery(""); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const q = query.trim().toLowerCase();
  const passes = (l) =>
    (prio === "All" || leadPriority(l) === prio) &&
    (care === "All" || (care === "Born" ? l.careKind === "B" : l.careKind === "P")) &&
    (source === "All" || l.source === source) &&
    (pkg === "All" || (pkg === "None" ? !l.package : l.package === pkg)) &&
    (leadMatchesSearch(l, q) || (l.hospital || "").toLowerCase().includes(q));
  const visible = leads.filter(passes);
  const open = visible.filter((l) => PIPE_COLUMNS.includes(l.stage));
  const openValue = open.reduce((s, l) => s + leadValue(l), 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const wonMonth = visible.filter((l) => l.stage === "Won" && (l.customerSince || l.stageSince || l.createdAt) >= monthStart);
  const filterCount = [prio, care, source, pkg].filter((v) => v !== "All").length;
  const hiddenFields = PIPE_FIELDS.filter(([k]) => !fields[k]).length;
  const columns = [...PIPE_COLUMNS, "Won"];

  const sortCards = (cards, stage) => {
    const s = colSort[stage] || defaultPipeSort(stage);
    const base = [...cards].sort((a, b) =>
      s === "value" ? leadValue(b) - leadValue(a) : s === "newest" ? inStageSince(b) - inStageSince(a) : stuckDays(b, consults, now) - stuckDays(a, consults, now) || inStageSince(a) - inStageSince(b)
    );
    if (s !== "manual" || !order[stage]) return base;
    const idx = (l) => { const i = order[stage].indexOf(l.id); return i === -1 ? 1e6 + base.indexOf(l) : i; };
    return base.sort((a, b) => idx(a) - idx(b));
  };
  const cardsFor = (stage) => sortCards(stage === "Won" ? wonMonth : open.filter((l) => l.stage === stage), stage);

  const move = (id, to, extra = {}) => {
    const l = leads.find((x) => x.id === id);
    if (!l || l.stage === to) return;
    if (to === "Won" && !extra.dealValue) return setPending({ ids: [id], stage: "Won" });
    if (to === "Won") recordWin(id, extra);
    if (to === "Consult booked" && !extra.consult) return setPending({ ids: [id], stage: "Consult booked" });
    if (extra.consult) onBookConsult?.(extra.consult);
    const snapshot = { ...l };
    const evId = uid();
    setLeads((prev) =>
      prev.map((x) =>
        x.id === id
          ? {
              ...x,
              stage: to,
              prevStage: to === "Lost" || to === "Deferred" ? (PIPELINE.includes(x.stage) ? x.stage : x.prevStage) : null,
              lostReason: to === "Lost" ? extra.lostReason : null,
              deferredUntil: to === "Deferred" ? extra.deferredUntil : null,
              deferNote: to === "Deferred" ? extra.deferNote || "" : "",
              nextAction: NEXT_ACTION_BY_STAGE[to] || null,
              stageSince: new Date(),
              ...(to === "Deferred" ? { nextFollowUp: extra.deferredUntil, needsReply: false } : {}),
              ...(to === "Lost" || to === "Won" ? { nextFollowUp: null, needsReply: false } : {}),
              ...(to === "Won" ? wonFields(extra) : {}),
              ...(extra.consult ? { nextFollowUp: extra.consult.start, needsReply: false } : {}),
            }
          : x
      )
    );
    setTimelines((t) => ({
      ...t,
      [id]: [
        { id: evId, type: "stage", from: l.stage, to, by: ME, at: new Date(), extra: to === "Lost" ? extra.lostReason : to === "Deferred" ? [extra.deferredUntil && `Until ${fmtShortDate(extra.deferredUntil)}`, extra.deferNote].filter(Boolean).join(" · ") : null },
        ...(t[id] || buildTimeline(l)),
      ],
    }));
    showToast(to === "Won" ? `${l.name} is now a paid customer` : `${l.name} moved to ${to}`, () => {
      setLeads((prev) => prev.map((x) => (x.id === id ? snapshot : x)));
      setTimelines((t) => ({ ...t, [id]: (t[id] || []).filter((e) => e.id !== evId) }));
      dismissToast();
    });
  };

  /* ----- Pointer drag: lift, tilt, follow, make room, settle ----- */
  const setDragBoth = (d) => {
    dragRef.current = d;
    setDrag(d);
  };
  const hitTest = (x, y, d) => {
    for (const z of ["Deferred", "Lost"]) {
      const r = zoneRefs.current[z]?.getBoundingClientRect();
      if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { zone: z, overStage: null, overIndex: 0 };
    }
    for (const stage of columns) {
      const el = colRefs.current[stage];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (x < r.left || x > r.right) continue;
      const list = listRefs.current[stage];
      let idx = 0;
      if (list) {
        const cards = [...list.querySelectorAll("[data-card]")].filter((n) => n.dataset.card !== d.id);
        idx = cards.length;
        for (let i = 0; i < cards.length; i++) {
          const cr = cards[i].getBoundingClientRect();
          if (y < cr.top + cr.height / 2) { idx = i; break; }
        }
      }
      return { zone: null, overStage: stage, overIndex: idx };
    }
    return { zone: null, overStage: null, overIndex: 0 };
  };
  const onPointerMove = (e) => {
    const press = pressRef.current;
    if (!press) return;
    let d = dragRef.current;
    if (!d) {
      // Touch: a quick swipe scrolls; only a press-and-hold picks the card up
      if (press.touch && !press.armed) {
        if (Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > 8) abortRef.current?.(true);
        return;
      }
      if (!press.armed && Math.hypot(e.clientX - press.sx, e.clientY - press.sy) < 5) return;
      const r = press.el.getBoundingClientRect();
      d = { id: press.id, from: press.stage, w: r.width, h: r.height, offX: press.sx - r.left, offY: press.sy - r.top, ox: r.left, oy: r.top, phase: "drag", overStage: press.stage, overIndex: press.index, zone: null };
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
    }
    const hit = hitTest(e.clientX, e.clientY, d);
    // Nudge the board sideways near its edges
    const br = boardRef.current?.getBoundingClientRect();
    if (br) {
      if (e.clientX > br.right - 70) boardRef.current.scrollLeft += 16;
      else if (e.clientX < br.left + 70) boardRef.current.scrollLeft -= 16;
    }
    setDragBoth({ ...d, x: e.clientX, y: e.clientY, ...hit });
  };
  const finishDrag = () => {
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    setDragBoth(null);
  };
  const cancelDrag = () => {
    const d = dragRef.current;
    if (!d) return;
    setDragBoth({ ...d, phase: "drop", tx: d.ox, ty: d.oy, overStage: d.from, zone: null });
    setTimeout(finishDrag, 220);
  };
  const onPointerUp = () => {
    const press = pressRef.current;
    pressRef.current = null;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    abortRef.current?.();
    const d = dragRef.current;
    if (!d) {
      if (press) setPanelId(press.id); // a click, not a drag
      return;
    }
    if (d.zone) {
      finishDrag();
      setPending({ ids: [d.id], stage: d.zone });
      return;
    }
    if (!d.overStage || collapsedCols[d.overStage]) {
      if (d.overStage && d.overStage !== d.from) { finishDrag(); move(d.id, d.overStage); return; }
      return cancelDrag();
    }
    const ph = phRef.current?.getBoundingClientRect();
    setDragBoth({ ...d, phase: "drop", tx: ph ? ph.left : d.ox, ty: ph ? ph.top : d.oy });
    setTimeout(() => {
      const ids = cardsFor(d.overStage).map((l) => l.id).filter((x) => x !== d.id);
      ids.splice(d.overIndex, 0, d.id);
      const sameSpot = d.overStage === d.from && cardsFor(d.from).map((l) => l.id).indexOf(d.id) === d.overIndex;
      if (!sameSpot) {
        setOrder((o) => ({ ...o, [d.overStage]: ids }));
        setColSort((s) => ({ ...s, [d.overStage]: "manual" }));
      }
      if (d.overStage !== d.from) move(d.id, d.overStage);
      finishDrag();
    }, 230);
  };
  // A drag can be interrupted: the browser takes the touch to scroll, the window loses focus, or Esc.
  // Each puts the card back where it was so the next drag works.
  const abortRef = useRef(null);
  const COL_PAGE = 30;
  const [colLimit, setColLimit] = useState({});
  const onCardPointerDown = (e, l, stage, index) => {
    if (e.button !== 0 || dragRef.current) return;
    const press = { id: l.id, stage, index, sx: e.clientX, sy: e.clientY, el: e.currentTarget, touch: e.pointerType === "touch", armed: false };
    pressRef.current = press;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    // While a touch drag is live, stop the page from scrolling under the finger
    const blockScroll = (ev) => { if (press.armed) ev.preventDefault(); };
    let holdTimer = null;
    if (press.touch) {
      // Also on the card itself: once lifted, the card element leaves the page, and touch events keep going to it
      window.addEventListener("touchmove", blockScroll, { passive: false });
      press.el.addEventListener("touchmove", blockScroll, { passive: false });
      holdTimer = setTimeout(() => {
        if (pressRef.current !== press) return;
        press.armed = true;
        navigator.vibrate?.(8);
        onPointerMove({ clientX: press.sx, clientY: press.sy });
      }, 320);
    }
    const interrupt = (quiet) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      cleanup();
      pressRef.current = null;
      if (dragRef.current) cancelDrag();
      else { document.body.style.cursor = ""; document.body.style.userSelect = ""; }
    };
    const onKey = (ev) => { if (ev.key === "Escape" && dragRef.current) { ev.stopPropagation(); interrupt(); } };
    const cleanup = () => {
      clearTimeout(holdTimer);
      window.removeEventListener("touchmove", blockScroll);
      press.el.removeEventListener("touchmove", blockScroll);
      window.removeEventListener("pointercancel", interrupt);
      window.removeEventListener("blur", interrupt);
      window.removeEventListener("keydown", onKey, true);
      abortRef.current = null;
    };
    window.addEventListener("pointercancel", interrupt);
    window.addEventListener("blur", interrupt);
    window.addEventListener("keydown", onKey, true);
    abortRef.current = (scrolling) => (scrolling === true ? interrupt(true) : cleanup());
  };
  useEffect(() => () => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    abortRef.current?.();
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chip = (label, value, key, options) => (
    <button
      onClick={(e) => setMenu(menu?.key === key ? null : { key, anchor: e.currentTarget, options })}
      className={`h-7 rounded-lg border px-2.5 text-small inline-flex items-center gap-1 transition-colors duration-150 ${value !== "All" ? "border-line-strong bg-surface-hover text-ink" : "border-line-control text-ink-3 hover:text-ink hover:border-line-strong"}`}
    >
      <span className="text-ink-4">{label}</span> {value}
      <ChevronDown className="h-3 w-3 text-ink-4" />
    </button>
  );
  const setters = { prio: setPrio, care: setCare, source: setSource, pkg: setPkg };
  const values = { prio, care, source, pkg };
  const dragging = drag && drag.phase === "drag";
  const draggedLead = drag ? leads.find((l) => l.id === drag.id) : null;

  return (
    <div className="flex flex-col h-[calc(100dvh-48px)] md:h-[100dvh] bg-white">
      {/* Title row */}
      <div className="cw-fade-in shrink-0 px-5 md:px-8 pt-8 md:pt-10 pb-4 flex items-center gap-4 flex-wrap">
        <h1 className="text-h1 font-medium tracking-[-0.01em] flex items-baseline gap-2">
          Pipeline <span className="text-title-sm font-normal text-ink-4 tabular-nums">{open.length} open{openValue > 0 ? ` · ${fmtLakh(openValue)} quoted` : ""}</span>
        </h1>
        <div className="ml-auto">
          {searchOpen ? (
            <div className="h-8 w-56 rounded-md border border-line-heavy bg-white pl-2.5 pr-1 flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5 text-ink-4" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, phone or hospital" className="min-w-0 flex-1 text-body outline-none placeholder:text-ink-placeholder" />
              <button onClick={() => { setSearchOpen(false); setQuery(""); }} aria-label="Close search" className="h-6 w-6 rounded-md flex items-center justify-center text-ink-4 hover:bg-surface-hover"><X className="h-3 w-3" /></button>
            </div>
          ) : (
            <button onClick={() => setSearchOpen(true)} aria-label="Search cards" className="h-8 rounded-md border border-line-control px-2.5 inline-flex items-center gap-1.5 text-small text-ink-4 hover:border-line-heavy hover:text-ink">
              <Search className="h-3.5 w-3.5" /> Search
            </button>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="shrink-0 px-5 md:px-8 py-2.5 flex items-center gap-2 border-b border-line-subtle flex-wrap">
        <ToolbarButton active={showFilters || filterCount > 0} onClick={() => setShowFilters((s) => !s)}>
          <ListFilter className="h-3.5 w-3.5" /> Filter{filterCount > 0 && <span className="tabular-nums text-ink-4">· {filterCount}</span>}
        </ToolbarButton>
        <ToolbarButton active={menu?.key === "sortAll"} onClick={(e) => setMenu(menu?.key === "sortAll" ? null : { key: "sortAll", anchor: e.currentTarget })}>
          <ArrowUpDown className="h-3.5 w-3.5" /> Sort
        </ToolbarButton>
        <ToolbarButton active={menu?.key === "fields"} onClick={(e) => setMenu(menu?.key === "fields" ? null : { key: "fields", anchor: e.currentTarget })}>
          <EyeOff className="h-3.5 w-3.5" /> Fields{hiddenFields > 0 && <span className="tabular-nums text-ink-4">· {hiddenFields} hidden</span>}
        </ToolbarButton>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden md:inline-flex"><ToolbarButton onClick={onOpenTable}><Table2 className="h-3.5 w-3.5" /> Table</ToolbarButton></span>

          <ToolbarButton primary onClick={onAddLead}><Plus className="h-3.5 w-3.5" /> New lead</ToolbarButton>
        </div>
      </div>

      {(showFilters || filterCount > 0) && (
        <div className="shrink-0 px-5 md:px-8 py-2.5 flex items-center gap-1.5 flex-wrap border-b border-line-subtle">
          {chip("Priority", prio, "prio", ["All", ...PRIORITIES])}
          {chip("Care stage", care, "care", ["All", "Born", "Expecting"])}
          {chip("Source", source, "source", ["All", ...SOURCES])}
          {chip("Package", pkg, "pkg", ["All", ...PACKAGE_OPTIONS, "None"])}
          {filterCount > 0 && <button onClick={() => { setPrio("All"); setCare("All"); setSource("All"); setPkg("All"); }} className="h-7 px-2 text-small text-ink-4 hover:text-ink">Clear</button>}
        </div>
      )}

      {/* Board */}
      <div ref={boardRef} className="flex-1 min-h-0 overflow-x-auto bg-white snap-x snap-mandatory scroll-px-5 md:snap-none">
        <p id="cw-pipe-hint" className="sr-only">Press Enter to open. Press Alt with the left or right arrow to move to the next stage.</p>
        <div className="h-full flex gap-3.5 px-5 md:px-8 py-4 w-max">
          {columns.map((stage, ci) => {
            const isWon = stage === "Won";
            const all = cardsFor(stage);
            const limit = colLimit[stage] || COL_PAGE;
            const cards = (drag ? all.filter((l) => l.id !== drag.id) : all).slice(0, limit);
            const hiddenCards = all.length - (drag && all.some((l) => l.id === drag.id) ? 1 : 0) - cards.length;
            const value = all.reduce((s, l) => s + (isWon ? l.amountPaid || leadValue(l) : leadValue(l)), 0);
            const showPh = drag && !drag.zone && drag.overStage === stage && !collapsedCols[stage];
            const label = isWon ? "Won · this month" : stage;
            if (collapsedCols[stage])
              return (
                <div
                  key={stage}
                  ref={(el) => (colRefs.current[stage] = el)}
                  onClick={() => setCollapsedCols((c) => ({ ...c, [stage]: false }))}
                  title={`Show ${label}`}
                  className={`w-11 shrink-0 rounded-xl flex flex-col items-center gap-2 pt-3 cursor-pointer transition-colors duration-150 ${drag?.overStage === stage ? "bg-surface-active" : "bg-surface-sidebar hover:bg-surface-hover"}`}
                >
                  <span className="text-small text-ink-4 tabular-nums">{all.length}</span>
                  <span className="h-3.5 w-[3px] rounded-full" style={{ backgroundColor: STAGE_BAR[stage] }} />
                  <span className="[writing-mode:vertical-rl] rotate-180 text-small text-ink-2">{label}</span>
                </div>
              );
            return (
              <div
                key={stage}
                ref={(el) => (colRefs.current[stage] = el)}
                className={`group/col w-[calc(100vw-64px)] max-w-[320px] md:w-[288px] snap-start shrink-0 min-h-0 flex flex-col rounded-xl transition-colors duration-200 ${showPh && drag.from !== stage ? "bg-surface-hover" : "bg-surface-sidebar"}`}
              >
                <div className="h-11 shrink-0 flex items-center gap-1.5 pl-2 pr-2.5">
                  <GripVertical className="h-3.5 w-3.5 text-ink-4" />
                  <span className="h-3.5 w-[3px] rounded-full" style={{ backgroundColor: STAGE_BAR[stage] }} />
                  <span className="text-body font-medium text-ink truncate">{label}</span>
                  <span className="ml-auto text-small text-ink-4 tabular-nums opacity-0 group-hover/col:opacity-100 transition-opacity duration-150">{value > 0 ? fmtLakh(value) : ""}</span>
                  <button onClick={(e) => setMenu(menu?.key === `col-${stage}` ? null : { key: `col-${stage}`, anchor: e.currentTarget, stage })} aria-label={`${stage} options`} className="h-6 w-6 -mr-1 rounded-md flex items-center justify-center text-ink-4 opacity-0 group-hover/col:opacity-100 hover:bg-surface-active hover:text-ink transition-opacity duration-150"><MoreHorizontal className="h-3.5 w-3.5" /></button>
                  <span className="text-small text-ink-2 tabular-nums min-w-[14px] text-right">{all.length}</span>
                </div>
                <div ref={(el) => (listRefs.current[stage] = el)} className="relative flex-1 min-h-0 overflow-y-auto px-2 pb-2 space-y-2">
                  {(() => {
                    const out = [];
                    cards.forEach((l, i) => {
                      if (showPh && drag.overIndex === i) out.push(<div key="__ph" ref={phRef} data-flip="__ph" data-col={stage} className="cw-ph rounded-xl border border-dashed border-line-strong bg-surface-active/70" style={{ height: drag.h }} />);
                      out.push(
                        <div
                          key={l.id}
                          data-card={l.id}
                          data-flip={l.id}
                          data-flip-inner=""
                          data-col={stage}
                          onPointerDown={(e) => onCardPointerDown(e, l, stage, i)}
                          onDragStart={(e) => e.preventDefault()}
                          onContextMenu={(e) => { if (pressRef.current?.touch) e.preventDefault(); }}
                          draggable={false}
                          tabIndex={0}
                          role="button"
                          aria-describedby="cw-pipe-hint"
                          aria-keyshortcuts="Enter Alt+ArrowLeft Alt+ArrowRight"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPanelId(l.id); return; }
                            if (e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft") && stage !== "Won") {
                              e.preventDefault();
                              const ci2 = columns.indexOf(stage) + (e.key === "ArrowRight" ? 1 : -1);
                              const to = columns[ci2];
                              if (to && to !== "Won") { move(l.id, to); setTimeout(() => document.querySelector(`[data-card="${l.id}"]`)?.focus(), 60); }
                            }
                          }}
                          className="group/card cw-card-in cursor-grab touch-pan-x touch-pan-y select-none [-webkit-touch-callout:none] rounded-xl focus-visible:outline-offset-2"
                          style={{ animationDelay: `${Math.min(ci * 40 + i * 40, 280)}ms` }}
                        >
                          <PipeCard l={l} consults={consults} now={now} fields={fields} active={panelId === l.id} />
                        </div>
                      );
                    });
                    if (hiddenCards > 0) out.push(
                      <button key="__more" onClick={() => setColLimit((m) => ({ ...m, [stage]: limit + COL_PAGE }))} className="w-full h-8 rounded-lg text-small text-ink-3 hover:bg-surface-active hover:text-ink transition-colors duration-150">
                        Show {Math.min(COL_PAGE, hiddenCards)} more · {hiddenCards} hidden
                      </button>
                    );
                    if (showPh && drag.overIndex >= cards.length) out.push(<div key="__ph" ref={phRef} data-flip="__ph" data-col={stage} className="cw-ph rounded-xl border border-dashed border-line-strong bg-surface-active/70" style={{ height: drag.h }} />);
                    return out;
                  })()}
                  {!isWon && (
                    <button data-flip={`add-${stage}`} data-col={stage} onClick={onAddLead} className="w-full h-9 rounded-lg text-small text-ink-3 inline-flex items-center justify-center gap-1.5 bg-surface-hover/70 hover:bg-surface-active hover:text-ink transition-colors duration-150">
                      <Plus className="h-3.5 w-3.5" /> Add lead
                    </button>
                  )}
                  {isWon && cards.length === 0 && !showPh && <div className="h-20 rounded-xl border border-dashed border-line-strong flex items-center justify-center text-small text-ink-4">Drop here when paid</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating card under the cursor */}
      {drag && draggedLead && (
        <div
          className="fixed z-[90] pointer-events-none"
          style={{
            left: drag.phase === "drop" ? drag.tx : drag.x - drag.offX,
            top: drag.phase === "drop" ? drag.ty : drag.y - drag.offY,
            width: drag.w,
            transform: drag.phase === "drop" ? "rotate(0deg) scale(1)" : "rotate(-3deg) scale(1.03)",
            transition: drag.phase === "drop" ? "left 220ms cubic-bezier(0.22,1,0.36,1), top 220ms cubic-bezier(0.22,1,0.36,1), transform 220ms cubic-bezier(0.22,1,0.36,1)" : "transform 160ms cubic-bezier(0.22,1,0.36,1)",
          }}
        >
          <PipeCard l={draggedLead} consults={consults} now={now} fields={fields} lifted={drag.phase === "drag"} />
        </div>
      )}

      {/* Defer / Lost targets appear only while dragging */}
      <div className={`pointer-events-none fixed bottom-6 left-1/2 md:left-[calc(50%+130px)] -translate-x-1/2 z-[85] flex gap-3 transition-[opacity,transform] ease-[cubic-bezier(0.22,1,0.36,1)] ${dragging ? "opacity-100 translate-y-0 duration-[250ms]" : "opacity-0 translate-y-2 duration-150"}`}>
        {[
          { stage: "Deferred", label: "Defer", sub: "pick a return date", Icon: PauseCircle, on: "border-line-heavy bg-surface-active text-ink-2 scale-[1.03]" },
          { stage: "Lost", label: "Lost", sub: "pick a reason", Icon: CircleX, on: "border-red-400 bg-red-50 text-red-700 scale-[1.03]" },
        ].map(({ stage, label, sub, Icon, on }) => (
          <div
            key={stage}
            ref={(el) => (zoneRefs.current[stage] = el)}
            className={`h-14 w-56 rounded-xl border border-dashed px-4 flex items-center gap-3 bg-white shadow-lift transition-[border-color,background-color,color,transform] duration-150 ${drag?.zone === stage ? on : "border-line-strong text-ink-2"}`}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <div>
              <div className="text-body font-medium">{label}</div>
              <div className="text-caption text-ink-4">{sub}</div>
            </div>
          </div>
        ))}
      </div>

      {menu && (
        <FixedMenu anchor={menu.anchor} onClose={closeMenu} width={menu.key === "fields" ? 220 : 210}>
          {menu.key === "fields" ? (
            <>
              <div className="px-2 pt-1 pb-1.5 text-caption text-ink-4">Show on cards</div>
              {PIPE_FIELDS.map(([k, label]) => (
                <MenuItem key={k} onClick={() => setFields((f) => ({ ...f, [k]: !f[k] }))}>
                  <span className="flex-1">{label}</span>
                  {fields[k] ? <Check className="h-3.5 w-3.5 text-ink" /> : <EyeOff className="h-3.5 w-3.5 text-ink-faint" />}
                </MenuItem>
              ))}
            </>
          ) : menu.key === "sortAll" || menu.key.startsWith("col-") ? (
            <>
              <div className="px-2 pt-1 pb-1.5 text-caption text-ink-4">{menu.key === "sortAll" ? "Sort every column" : "Sort cards"}</div>
              {PIPE_SORTS.map(([k, label]) => {
                const cur = menu.key === "sortAll" ? null : colSort[menu.stage] || defaultPipeSort(menu.stage);
                return (
                  <MenuItem key={k} onClick={() => { if (menu.key === "sortAll") setColSort(Object.fromEntries(columns.map((c) => [c, k]))); else setColSort((s) => ({ ...s, [menu.stage]: k })); closeMenu(); }}>
                    <span className="flex-1">{label}</span>
                    {cur === k && <Check className="h-3.5 w-3.5 text-ink-3" />}
                  </MenuItem>
                );
              })}
              {menu.key.startsWith("col-") && (
                <>
                  <div className="my-1 h-px bg-surface-hover" />
                  <MenuItem onClick={() => { setCollapsedCols((c) => ({ ...c, [menu.stage]: true })); closeMenu(); }}><span className="flex-1">Collapse column</span></MenuItem>
                </>
              )}
            </>
          ) : (
            menu.options.map((o) => (
              <MenuItem key={o} onClick={() => { setters[menu.key](o); closeMenu(); }}>
                {menu.key === "source" && o !== "All" && <span className="text-ink-4"><SourceIcon source={o} /></span>}
                <span className="flex-1">{o}</span>
                {values[menu.key] === o && <Check className="h-3.5 w-3.5 text-ink-3" />}
              </MenuItem>
            ))
          )}
        </FixedMenu>
      )}

      {pending && (
        <StageExtraModal
          pending={pending}
          count={1}
          lead={leads.find((l) => l.id === pending.ids[0])}
          consults={consults}
          onCancel={() => setPending(null)}
          onConfirm={(extra) => {
            move(pending.ids[0], pending.stage, extra);
            setPending(null);
          }}
        />
      )}

      <LeadPanel
        lead={panelId ? leads.find((l) => l.id === panelId) : null}
        now={now}
        onClose={() => setPanelId(null)}
        onSnooze={(l, d) => setLeads((prev) => prev.map((x) => (x.id === l.id ? { ...x, nextFollowUp: d, needsReply: false } : x)))}
        onToast={showToast}
        onOpenRecord={(id) => { setPanelId(null); onOpenRecord(id); }}
      />
    </div>
  );
}

/* ==========================================================================
   REPORTS — synthetic sales history (seeded, ~13 months) + aggregations
   ========================================================================== */

const FUNNEL_STAGES = ["New", "Qualified", "Consult booked", "Consult done", "Payment pending", "Won"];
const CHART_TRACK = "#F1EFEA";

// Report rows built from real leads: one row per lead, with the time it entered each stage
// (from its timeline), its outcome, consult and revenue. The app root sets REPORT_INPUT.
const REPORT_INPUT = { leads: [], consults: [], timelines: {}, version: 0 };
function buildReportData() {
  const { leads, consults, timelines } = REPORT_INPUT;
  const consultsBy = {};
  consults.forEach((c) => (consultsBy[c.leadId] ||= []).push(c));
  return leads.map((l) => {
    const created = l.createdAt.getTime();
    const evs = timelines[l.id] || SEED_TIMELINES[l.id] || [];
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
    const ri = FUNNEL_STAGES.indexOf(reached);
    for (let i = ri - 1; i >= 1; i--) if (at[FUNNEL_STAGES[i]] == null) at[FUNNEL_STAGES[i]] = at[FUNNEL_STAGES[i + 1]] ?? since;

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

let REPORT_DATA = null;
let REPORT_VERSION = -1;
const reportData = () => {
  if (!REPORT_DATA || REPORT_VERSION !== REPORT_INPUT.version) {
    REPORT_DATA = buildReportData();
    REPORT_VERSION = REPORT_INPUT.version;
  }
  return REPORT_DATA;
};

/* ---------- Aggregations ---------- */

const PERIODS = [
  { id: "today", label: "Today", days: 1 },
  { id: "week", label: "Week", days: 7 },
  { id: "month", label: "Month", days: 30 },
  { id: "quarter", label: "Quarter", days: 90 },
  { id: "year", label: "Year", days: 365 },
  { id: "custom", label: "Custom" },
];

const periodRange = (period, custom) => {
  const end = Date.now();
  if (period === "custom" && custom.from && custom.to) {
    const s = new Date(`${custom.from}T00:00:00`).getTime();
    const e = Math.min(end, new Date(`${custom.to}T23:59:59`).getTime());
    return { start: s, end: e };
  }
  const p = PERIODS.find((x) => x.id === period) || PERIODS[2];
  const start = period === "today" ? startOfDay(new Date()).getTime() : startOfDay(new Date(end - (p.days - 1) * DAY)).getTime();
  return { start, end };
};
const prevRange = ({ start, end }) => ({ start: start - (end - start), end: start });
const inRange = (t, r) => t != null && t >= r.start && t < r.end;

function kpis(rows, range) {
  const created = rows.filter((r) => inRange(r.created, range));
  const won = rows.filter((r) => r.outcome === "won" && inRange(r.outcomeAt, range));
  const revenue = won.reduce((s, r) => s + r.revenue, 0);
  // Flow-based: payments in the period ÷ leads in the period (a cohort measure undercounts recent periods)
  const bornWon = won.filter((r) => r.careKind === "B" && !(r.deferredBefore > 30));
  const avgDays = bornWon.length ? bornWon.reduce((s, r) => s + r.daysToPaid, 0) / bornWon.length : null;
  return { leads: created.length, won: won.length, revenue, conv: created.length ? (won.length / created.length) * 100 : 0, avgDays };
}

const fmtMoneyShort = (n) => fmtShortINR(n);
const pct = (n) => `${Math.round(n)}%`;

/* ---------- Small pieces ---------- */

function ChartTip({ active, payload, label, fmt, extra }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  const more = extra ? extra(p.payload) : null;
  return (
    <div className="rounded-md bg-ink px-2.5 py-1.5 text-small text-white shadow-lg">
      <div className="text-white/60">{p.payload.name || label}</div>
      <div className="tabular-nums">{fmt ? fmt(p.value, p.payload) : p.value}</div>
      {more && <div className="mt-0.5 text-white/70 tabular-nums">{more}</div>}
    </div>
  );
}

// Bars sit a step back from the numbers; only the stage that matters is in the accent
const CHART_BAR = "#8A8680";

// Horizontal bars, one series. Bars are a quiet grey; one row can be picked out in the accent
// (with bold text too, so it never relies on colour alone).
// track: draw the 0–100% rail behind each bar. Only for percentages, where the rail means "the whole".
// avg: a hairline at the average, labelled, so each row reads as above or below it.
const CHART_TEXT = "#5C5C5C"; // ink-3
const CHART_VALUE = "#3A3A3A"; // ink-2
const CHART_GRID = "#C9C6C0"; // line-heavy
function HBars({ data, valueKey = "value", fmt, onClick, height, highlight, track = false, avg, avgLabel, tip }) {
  const h = height || Math.max(120, data.length * 34 + 10) + (avg != null ? 18 : 0);
  const isHi = (d) => !!(highlight && highlight(d));
  const Tick = ({ x, y, payload }) => {
    const d = data.find((r) => r.name === payload.value);
    const hi = d && isHi(d);
    return (
      <text x={x} y={y} dy={4} textAnchor="end" fontSize={12} fill={hi ? "#1F1F1F" : CHART_TEXT} fontWeight={hi ? 600 : 400}>
        {payload.value}
      </text>
    );
  };
  const ValueLabel = ({ x, y, width, height: bh, value, index }) => {
    const hi = isHi(data[index]);
    return (
      <text x={x + width + 6} y={y + bh / 2} dy={4} fontSize={12} fill={hi ? "#1F1F1F" : CHART_VALUE} fontWeight={hi ? 600 : 400} style={{ fontVariantNumeric: "tabular-nums" }}>
        {fmt ? fmt(value) : value}
      </text>
    );
  };
  return (
    <div style={{ height: h }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: avg != null ? 18 : 0, right: 48, bottom: 0, left: 0 }} barCategoryGap={10}>
          <XAxis type="number" hide domain={track ? [0, 100] : [0, "dataMax"]} />
          <YAxis type="category" dataKey="name" width={156} interval={0} tickLine={false} axisLine={false} tick={<Tick />} />
          <Tooltip cursor={{ fill: "#FAFAF8" }} content={<ChartTip fmt={fmt} extra={tip} />} />
          <Bar
            dataKey={valueKey}
            radius={[0, 4, 4, 0]}
            barSize={14}
            background={track ? { fill: CHART_TRACK, radius: 4 } : undefined}
            onClick={onClick ? (d) => onClick(d) : undefined}
            cursor={onClick ? "pointer" : undefined}
            label={<ValueLabel />}
            isAnimationActive={false}
          >
            {data.map((d, i) => (
              <Cell key={i} fill={isHi(d) ? "#B4436C" : CHART_BAR} />
            ))}
          </Bar>
          {avg != null && (
            <ReferenceLine x={avg} stroke={CHART_GRID} strokeWidth={1} ifOverflow="extendDomain"
              label={{ value: avgLabel || `Avg ${fmt ? fmt(avg) : avg}`, position: "top", fontSize: 11, fill: CHART_TEXT }} />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Kpi({ label, value, cur, prev, goodWhenUp = true, fmtDelta, first }) {
  let delta = null;
  if (prev != null && cur != null && prev !== 0) {
    let d = fmtDelta ? cur - prev : ((cur - prev) / prev) * 100;
    if (Math.abs(d) < (fmtDelta ? 0.05 : 0.5)) d = 0;
    const up = d > 0;
    const good = d === 0 ? null : up === goodWhenUp;
    delta = (
      <span className={good == null ? "text-ink-4" : good ? "text-emerald-700" : "text-red-700"}>
        {d === 0 ? "No change" : `${up ? "↑" : "↓"} ${fmtDelta ? fmtDelta(Math.abs(d)) : `${Math.abs(Math.round(d))}%`}`}
      </span>
    );
  }
  return (
    <div className={first ? "" : "md:border-l border-line md:pl-5"}>
      <div className="text-small leading-4 text-ink-4">{label}</div>
      <div className="mt-1.5 text-stat leading-none font-medium tracking-[-0.02em] tabular-nums">{value}</div>
      <div className="mt-2 text-small leading-4 tabular-nums">
        {delta || <span className="text-ink-4">—</span>} <span className="text-ink-4">vs previous</span>
      </div>
    </div>
  );
}

const Card = ({ title, right, children, className = "" }) => (
  <section className={className}>
    <div className="flex items-baseline gap-2 mb-3">
      <h2 className="text-body font-medium">{title}</h2>
      {right && <div className="ml-auto text-small text-ink-4">{right}</div>}
    </div>
    {children}
  </section>
);

function SimpleTable({ cols, rows, foot }) {
  return (
    <table className="w-full text-body border-separate border-spacing-0">
      <thead>
        <tr>
          {cols.map((c, i) => (
            <th key={c.key} className={`h-8 border-b border-line text-small leading-4 font-medium text-ink-4 ${i ? "text-right" : "text-left"} ${c.w || ""}`}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, ri) => (
          <tr key={ri} className="hover:bg-surface-subtle transition-colors duration-150">
            {cols.map((c, i) => (
              <td key={c.key} className={`h-9 border-b border-line-subtle tabular-nums ${i ? "text-right" : "text-left"} ${c.cls ? c.cls(r) : ""}`}>{c.render ? c.render(r) : r[c.key]}</td>
            ))}
          </tr>
        ))}
        {foot && (
          <tr>
            {cols.map((c, i) => (
              <td key={c.key} className={`h-9 tabular-nums font-medium ${i ? "text-right" : "text-left"}`}>{c.render ? c.render(foot) : foot[c.key]}</td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  );
}

/* ---------- Page ---------- */

const SEGMENT_DIMS = [
  { id: "zone", label: "Zone" },
  { id: "hospital", label: "Hospital" },
  { id: "care", label: "Care stage", get: (r) => (r.careKind === "B" ? "Born" : "Expecting") },
  { id: "ageBand", label: "Baby age band" },
  { id: "shift", label: "Shift type" },
  { id: "arrival", label: "Day / night arrival" },
];

function ReportsPage({ onOpenLeads, followups }) {
  const [period, setPeriod] = useState("month");
  const [custom, setCustom] = useState(() => ({ from: toLocalInput(new Date(Date.now() - 13 * DAY)).slice(0, 10), to: toLocalInput(new Date()).slice(0, 10) }));
  const [tab, setTab] = useState("overview");
  const [dim, setDim] = useState("zone");

  const all = reportData();
  const rows = all;
  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const prev = prevRange(range);
  const days = Math.max(1, Math.round((range.end - range.start) / DAY));

  const cur = useMemo(() => kpis(rows, range), [rows, range]);
  const before = useMemo(() => kpis(rows, prev), [rows, prev.start]);
  const created = useMemo(() => rows.filter((r) => inRange(r.created, range)), [rows, range]);

  /* ----- funnel ----- */
  // Stage throughput: leads that entered each stage during the period
  const funnel = FUNNEL_STAGES.map((s) => ({ name: s, value: rows.filter((r) => inRange(r.at[s], range)).length }));
  let biggest = null;
  for (let i = 1; i < funnel.length; i++) {
    const a = funnel[i - 1].value;
    const drop = a ? (a - funnel[i].value) / a : 0;
    if (!biggest || drop > biggest.drop) biggest = { i, drop, from: funnel[i - 1].name, to: funnel[i].name };
  }
  const dropReasons = {};
  rows.filter((r) => r.lostStage === biggest?.from && r.outcome === "lost" && inRange(r.outcomeAt, range)).forEach((r) => (dropReasons[r.lostReason] = (dropReasons[r.lostReason] || 0) + 1));
  const topDropReason = Object.entries(dropReasons).sort((a, b) => b[1] - a[1])[0];

  /* ----- lost reasons ----- */
  const lostMap = {};
  rows.filter((r) => r.outcome === "lost" && inRange(r.outcomeAt, range)).forEach((r) => (lostMap[r.lostReason] = (lostMap[r.lostReason] || 0) + 1));
  const lost = Object.entries(lostMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  /* ----- by source ----- */
  const avgConv = cur.conv;
  const bySource = SOURCES.map((s) => {
    const c = created.filter((r) => r.source === s);
    const w = rows.filter((r) => r.source === s && r.outcome === "won" && inRange(r.outcomeAt, range));
    return { name: s, leads: c.length, won: w.length, conv: c.length ? (w.length / c.length) * 100 : 0, revenue: w.reduce((t, r) => t + r.revenue, 0) };
  }).sort((a, b) => b.leads - a.leads);

  /* ----- follow-ups on time (done in the period; late = completed after the day it was due) ----- */
  const fuStats = useMemo(() => {
    const list = followups || [];
    const doneList = list.filter((f) => f.status === "done" && f.completedAt && inRange(f.completedAt.getTime(), range));
    const late = doneList.filter((f) => f.due && dayDiff(f.completedAt, f.due) > 0).length;
    const overdue = list.filter((f) => f.status === "open" && dayDiff(f.due, new Date()) < 0).length;
    return { done: doneList.length, late, overdue, onTime: doneList.length ? ((doneList.length - late) / doneList.length) * 100 : 100 };
  }, [range, followups]);

  /* ----- segments ----- */
  const dimDef = SEGMENT_DIMS.find((d) => d.id === dim);
  const getDim = dimDef.get || ((r) => r[dim]);
  const segRows = useMemo(() => {
    const map = {};
    created.forEach((r) => {
      const k = getDim(r);
      (map[k] ||= { name: k, leads: 0, cohortWon: 0 }).leads++;
      if (r.outcome === "won") map[k].cohortWon++;
    });
    rows.filter((r) => r.outcome === "won" && inRange(r.outcomeAt, range)).forEach((r) => {
      const k = getDim(r);
      const m = (map[k] ||= { name: k, leads: 0, cohortWon: 0 });
      m.won = (m.won || 0) + 1;
      m.revenue = (m.revenue || 0) + r.revenue;
      if (r.careKind === "B" && !(r.deferredBefore > 30)) {
        m.dSum = (m.dSum || 0) + r.daysToPaid;
        m.dN = (m.dN || 0) + 1;
      }
    });
    return Object.values(map)
      .map((m) => ({ ...m, won: m.won || 0, revenue: m.revenue || 0, conv: m.leads ? ((m.won || 0) / m.leads) * 100 : 0, avgDays: m.dN ? m.dSum / m.dN : null }))
      .sort((a, b) => b.leads - a.leads);
  }, [created, rows, range, dim]);

  /* ----- consultations ----- */
  const consultRows = rows.filter((r) => r.consult && inRange(r.consult.at, range));
  const cStats = (list) => {
    const shows = list.filter((r) => r.consult.show).length;
    const noShows = list.filter((r) => r.consult.noShow).length;
    const settled = list.filter((r) => r.consult.show && r.outcome && r.outcomeAt <= Date.now());
    const paid = settled.filter((r) => r.consult.paid).length;
    return { booked: list.length, shows, noShows, showRate: list.length ? (shows / list.length) * 100 : 0, paidRate: settled.length ? (paid / settled.length) * 100 : 0, paid };
  };
  const cAll = cStats(consultRows);
  const cPrev = cStats(rows.filter((r) => r.consult && inRange(r.consult.at, prev)));
  const cBySource = SOURCES.map((s) => ({ name: s, ...cStats(consultRows.filter((r) => r.source === s)) })).filter((r) => r.booked > 0).sort((a, b) => b.booked - a.booked);
  const objMap = {};
  consultRows.forEach((r) => r.consult.objections.forEach((o) => (objMap[o] = (objMap[o] || 0) + 1)));
  const objections = Object.entries(objMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  /* ----- daily ----- */
  const daily = useMemo(() => {
    const out = [];
    const fus = followups || [];
    for (let t = startOfDay(new Date(range.end)).getTime(); t >= range.start - 1; t -= DAY) {
      const end = Math.min(t + DAY, Date.now());
      const newLeads = rows.filter((r) => r.created >= t && r.created < end).length;
      const conversions = rows.filter((r) => r.outcome === "won" && r.outcomeAt >= t && r.outcomeAt < end).length;
      const running = rows.filter((r) => r.created < end && !(r.outcomeAt && r.outcomeAt < end) && end - r.created < 90 * DAY).length;
      const deferred = rows.filter((r) => r.outcome === "deferred" && r.outcomeAt < end && r.outcomeAt + r.deferDays * DAY > end).length;
      const completed = fus.filter((f) => f.status === "done" && f.completedAt && f.completedAt.getTime() >= t && f.completedAt.getTime() < end).length;
      const pending = fus.filter((f) => f.status === "open" && f.due && f.due.getTime() >= t && f.due.getTime() < t + DAY).length;
      out.push({ date: new Date(t), newLeads, completed, pending, ratio: completed + pending ? (completed / (completed + pending)) * 100 : 100, conversions, running, deferred });
      if (out.length >= 400) break;
    }
    return out;
  }, [rows, range, followups]);

  const exportCsv = () => {
    const head = ["Date", "New leads", "Follow-ups completed", "Follow-ups pending", "Completion %", "Conversions", "Running leads", "Deferred leads"];
    const lines = [head.join(",")].concat(
      daily.map((d) => [toLocalInput(d.date).slice(0, 10), d.newLeads, d.completed, d.pending, Math.round(d.ratio), d.conversions, d.running, d.deferred].join(","))
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cradlewell-daily-${period}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const rangeLabel = `${fmtShortDate(new Date(range.start))} – ${fmtShortDate(new Date(range.end))}`;

  return (
    <div className="h-[calc(100dvh-48px)] md:h-[100dvh] overflow-y-auto">
      <div className="px-5 md:px-8 pt-8 md:pt-10 pb-16 max-w-[1240px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-baseline gap-3">
            <h1 className="text-h1 font-medium tracking-[-0.01em]">Reports</h1>
            <span className="text-body text-ink-4 tabular-nums">{rangeLabel}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="h-8 flex items-center rounded-md border border-line-control bg-surface-subtle p-0.5">
              {PERIODS.map((p) => (
                <button key={p.id} onClick={() => setPeriod(p.id)} className={`h-[26px] rounded-md px-2.5 text-small transition-colors duration-150 ${period === p.id ? "bg-white text-ink font-medium shadow-ring-line" : "text-ink-4 hover:text-ink"}`}>{p.label}</button>
              ))}
            </div>
            {period === "custom" && (
              <div className="flex items-center gap-1 text-small">
                <input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="h-8 rounded-md border border-line-control px-2 tabular-nums outline-none focus:border-line-heavy" />
                <span className="text-ink-4">–</span>
                <input type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="h-8 rounded-md border border-line-control px-2 tabular-nums outline-none focus:border-line-heavy" />
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center gap-5 border-b border-line">
          {[["overview", "Overview"], ["segments", "Segments"], ["consults", "Consultations"], ["daily", "Daily"]].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className={`relative h-9 text-body transition-colors duration-150 ${tab === id ? "text-ink font-medium" : "text-ink-4 hover:text-ink"}`}>
              {label}
              {tab === id && <span className="absolute -bottom-px left-0 right-0 h-[1.5px] rounded-full bg-ink" />}
            </button>
          ))}
        </div>

        {/* KPI strip (Overview + Segments) */}
        {(tab === "overview" || tab === "segments") && (
          <div className="mt-7 grid grid-cols-2 md:grid-cols-5 gap-y-5">
            <Kpi first label="Leads" value={cur.leads} cur={cur.leads} prev={before.leads} />
            <Kpi label="Won" value={cur.won} cur={cur.won} prev={before.won} />
            <Kpi label="Revenue" value={fmtMoneyShort(cur.revenue)} cur={cur.revenue} prev={before.revenue} />
            <Kpi label="Lead → paid" value={pct(cur.conv)} cur={cur.conv} prev={before.conv} fmtDelta={(d) => `${d.toFixed(1)} pts`} />
            <Kpi label="Avg days to paid · Born" value={cur.avgDays == null ? "—" : cur.avgDays.toFixed(1)} cur={cur.avgDays} prev={before.avgDays} goodWhenUp={false} fmtDelta={(d) => `${d.toFixed(1)} days`} />
          </div>
        )}

        {tab === "overview" && (
          <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-10">
            <div className="space-y-10 min-w-0">
              <Card title="Funnel" right="Leads entering each stage in this period · click a bar to open the list">
                <HBars data={funnel} onClick={(d) => onOpenLeads(d.name)} highlight={(d) => biggest && d.name === biggest.to} tip={(d) => { const i = funnel.findIndex((f) => f.name === d.name); if (i < 1 || !funnel[0].value) return null; const ofNew = `${Math.round((d.value / funnel[0].value) * 100)}% of New`; return i === 1 ? ofNew : `${ofNew} · ${funnel[i - 1].value ? Math.round((d.value / funnel[i - 1].value) * 100) : 0}% of ${funnel[i - 1].name}`; }} />
                {biggest && biggest.drop > 0 && (
                  <div className="mt-2 text-small">
                    <span className="inline-flex items-center gap-1.5 text-ink-2 tabular-nums"><span className="h-2 w-2 rounded-sm bg-brand" aria-hidden="true" />Biggest drop: <span className="font-medium text-ink">{biggest.from} → {biggest.to}</span> (−{Math.round(biggest.drop * 100)}%)</span>
                    {topDropReason && <span className="text-ink-4"> · top reason: <span className="text-ink-2">{topDropReason[0]}</span></span>}
                  </div>
                )}
              </Card>
              <Card title="Lost reasons" right={`${lost.reduce((s, x) => s + x.value, 0)} lost in this period`}>
                {lost.length ? <HBars data={lost} /> : <div className="text-body text-ink-4">No lost leads in this period</div>}
              </Card>
            </div>
            <div className="space-y-10 min-w-0">
              <Card title="By source" right={`Avg conversion ${pct(avgConv)} · above it in green`}>
                <SimpleTable
                  cols={[
                    { key: "name", label: "Source", render: (r) => r.name === "Total" ? "Total" : <span className="inline-flex items-center gap-1.5"><span className="text-ink-4"><SourceIcon source={r.name} /></span>{r.name}</span> },
                    { key: "leads", label: "Leads" },
                    { key: "won", label: "Won" },
                    { key: "conv", label: "Conv %", render: (r) => pct(r.conv), cls: (r) => (r.leads < 5 ? "text-ink-4" : r.conv >= avgConv ? "text-emerald-700 font-medium" : "text-ink-3") },
                    { key: "revenue", label: "Revenue", render: (r) => fmtMoneyShort(r.revenue) },
                  ]}
                  rows={bySource}
                  foot={{ name: "Total", leads: cur.leads, won: cur.won, conv: cur.conv, revenue: cur.revenue }}
                />
              </Card>
              <Card title="Follow-ups on time" right="Overdue is live, right now">
                <div className="flex items-end gap-8">
                  <div>
                    <div className={`text-display font-semibold tracking-[-0.02em] tabular-nums leading-none ${fuStats.onTime >= 90 ? "text-ink" : "text-red-700"}`}>{pct(fuStats.onTime)}</div>
                    <div className="mt-1.5 text-small text-ink-4">done on or before the due time</div>
                  </div>
                  <div className="grid grid-cols-3 gap-6 text-body tabular-nums">
                    <div><div className="text-ink-4 text-small">Done</div><div className="mt-0.5 text-ink">{fuStats.done}</div></div>
                    <div><div className="text-ink-4 text-small">Done late</div><div className="mt-0.5 text-ink">{fuStats.late}</div></div>
                    <div><div className="text-ink-4 text-small">Overdue now</div><div className={`mt-0.5 ${fuStats.overdue ? "text-red-700" : "text-ink"}`}>{fuStats.overdue}</div></div>
                  </div>
                </div>
                {/* Meter against the 90% target: the fill turns red only when below it */}
                <div className="relative mt-6" role="img" aria-label={`${pct(fuStats.onTime)} on time, target 90%`}>
                  <div className="h-1.5 rounded-full bg-surface-active overflow-hidden">
                    <div className={`h-full rounded-full ${fuStats.onTime >= 90 ? "bg-ink-2" : "bg-red-600"}`} style={{ width: `${Math.round(fuStats.onTime)}%` }} />
                  </div>
                  <span className="absolute -top-1.5 h-[18px] w-px bg-ink" style={{ left: "90%" }} aria-hidden="true" />
                  <span className="absolute top-3 -translate-x-1/2 whitespace-nowrap text-caption text-ink-3 tabular-nums" style={{ left: "90%" }} aria-hidden="true">Target 90%</span>
                </div>
                <div className="h-4" />
              </Card>
            </div>
          </div>
        )}

        {tab === "segments" && (
          <div className="mt-10">
            <div className="flex items-center gap-1.5 flex-wrap mb-5">
              <span className="text-small text-ink-4 mr-1">Slice by</span>
              {SEGMENT_DIMS.map((d) => (
                <button key={d.id} onClick={() => setDim(d.id)} className={`h-7 rounded-full px-2.5 text-small transition-colors duration-150 ${dim === d.id ? "bg-ink text-white" : "border border-line-control text-ink-3 hover:text-ink"}`}>{d.label}</button>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-x-12 gap-y-8">
              <Card title={`By ${dimDef.label.toLowerCase()}`}>
                <SimpleTable
                  cols={[
                    { key: "name", label: dimDef.label },
                    { key: "leads", label: "Leads" },
                    { key: "won", label: "Won" },
                    { key: "conv", label: "Lead → paid", render: (r) => pct(r.conv), cls: (r) => (r.leads < 5 ? "text-ink-4" : r.conv >= cur.conv ? "text-emerald-700 font-medium" : "text-ink-3") },
                    { key: "revenue", label: "Revenue", render: (r) => fmtMoneyShort(r.revenue) },
                    { key: "avgDays", label: "Days to paid", render: (r) => (r.avgDays == null ? "—" : r.avgDays.toFixed(1)) },
                  ]}
                  rows={segRows}
                />
              </Card>
              <Card title="Lead → paid %" right="High to low · line marks the average">
                <HBars data={segRows.map((r) => ({ name: r.name, value: Math.round(r.conv) })).sort((a, b) => b.value - a.value)} fmt={(v) => `${v}%`} track avg={Math.round(cur.conv)} />
              </Card>
            </div>
          </div>
        )}

        {tab === "consults" && (
          <div className="mt-7">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-y-5">
              <Kpi first label="Booked" value={cAll.booked} cur={cAll.booked} prev={cPrev.booked} />
              <Kpi label="Show rate" value={pct(cAll.showRate)} cur={cAll.showRate} prev={cPrev.showRate} fmtDelta={(d) => `${d.toFixed(1)} pts`} />
              <Kpi label="Consult → paid" value={pct(cAll.paidRate)} cur={cAll.paidRate} prev={cPrev.paidRate} fmtDelta={(d) => `${d.toFixed(1)} pts`} />
              <Kpi label="No-shows" value={cAll.noShows} cur={cAll.noShows} prev={cPrev.noShows} goodWhenUp={false} />
            </div>
            <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-10">
              <div className="space-y-10 min-w-0">
                <Card title="By lead source">
                  <SimpleTable
                    cols={[
                      { key: "name", label: "Source" },
                      { key: "booked", label: "Booked" },
                      { key: "showRate", label: "Show rate", render: (r) => pct(r.showRate) },
                      { key: "noShows", label: "No-shows", cls: (r) => (r.noShows ? "text-red-700" : "") },
                      { key: "paid", label: "Paid" },
                      { key: "paidRate", label: "Consult → paid", render: (r) => pct(r.paidRate), cls: (r) => (r.paid + r.shows < 5 ? "text-ink-4" : r.paidRate >= cAll.paidRate ? "text-emerald-700 font-medium" : "text-ink-3") },
                    ]}
                    rows={cBySource}
                  />
                </Card>
                <Card title="Consult → paid by source" right="High to low · line marks the average">
                  <HBars data={cBySource.map((p) => ({ name: p.name, value: Math.round(p.paidRate) })).sort((a, b) => b.value - a.value)} fmt={(v) => `${v}%`} track avg={Math.round(cAll.paidRate)} />
                </Card>
              </div>
              <Card title="Top objections" right="Logged on consults in this period" className="min-w-0">
                {objections.length ? <HBars data={objections} /> : <div className="text-body text-ink-4">No objections logged</div>}
              </Card>
            </div>
          </div>
        )}

        {tab === "daily" && (
          <div className="mt-7">
            <div className="flex items-center mb-3">
              <span className="text-small text-ink-4 tabular-nums">{daily.length} days · newest first</span>
              <SecondaryButton onClick={exportCsv} className="ml-auto flex items-center gap-1.5"><Upload className="h-3.5 w-3.5 rotate-180" /> Export CSV</SecondaryButton>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-body border-separate border-spacing-0">
                <thead className="sticky top-0 bg-white">
                  <tr>
                    {["Date", "New leads", "Follow-ups done", "Pending", "Completion", "Conversions", "Running leads", "Deferred"].map((h, i) => (
                      <th key={h} className={`h-9 border-b border-line text-small leading-4 font-medium text-ink-4 ${i ? "text-right" : "text-left"}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {daily.map((d) => (
                    <tr key={d.date.getTime()} className="hover:bg-surface-subtle transition-colors duration-150">
                      <td className="h-9 border-b border-line-subtle tabular-nums">{dayDiff(d.date, new Date()) === 0 ? "Today" : `${d.date.toLocaleDateString("en-GB", { weekday: "short" })} ${fmtShortDate(d.date)}`}</td>
                      <td className="h-9 border-b border-line-subtle text-right tabular-nums">{d.newLeads}</td>
                      <td className="h-9 border-b border-line-subtle text-right tabular-nums">{d.completed}</td>
                      <td className={`h-9 border-b border-line-subtle text-right tabular-nums ${d.pending > 5 ? "text-red-700" : ""}`}>{d.pending}</td>
                      <td className={`h-9 border-b border-line-subtle text-right tabular-nums ${d.ratio >= 90 ? "text-emerald-700" : d.ratio < 85 ? "text-red-700" : ""}`}>{pct(d.ratio)}</td>
                      <td className="h-9 border-b border-line-subtle text-right tabular-nums">{d.conversions}</td>
                      <td className="h-9 border-b border-line-subtle text-right tabular-nums">{d.running}</td>
                      <td className="h-9 border-b border-line-subtle text-right tabular-nums text-ink-3">{d.deferred}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="mt-12 text-small text-ink-4">Reports are built from your live leads: stage dates come from each lead&apos;s history (older leads only have the stage changes the previous CRM recorded). Conversion = payments in the period ÷ leads in the period.</div>
      </div>

    </div>
  );
}

/* ==========================================================================
   SETTINGS
   ========================================================================== */

const SETTINGS_MENU = [
  {
    group: "Sales setup",
    items: [
      // Lead fields, packages, hospitals/zones and defer reasons are fixed in
      // this version of the CRM; their pages changed nothing, so they're hidden.
      ["stages", "Pipeline stages", CircleDot],
      ["reasons", "Lost reasons", CircleX],
      ["quick-replies", "Quick replies", MessageSquare],
      ["targets", "Targets", BarChart3],
    ],
  },
];

function TargetSettings({ s, upd, showToast }) {
  const current = Number(s.revenueTarget) || 500000;
  const [v, setV] = useState(String(current));
  const n = Number(v);
  const ok = n > 0 && n !== current;
  return (
    <div>
      <SHeader title="Targets" desc="The monthly revenue goal on My day. Revenue counts money received on deals closed that month." />
      <div className="mt-5 max-w-[360px]">
        <Field label="Monthly revenue target (₹)">
          <input type="number" inputMode="numeric" min="1" value={v} onChange={(e) => setV(e.target.value)} className={`${inputCls} tabular-nums`} />
        </Field>
        <div className="mt-1.5 text-small text-ink-4 tabular-nums">{n > 0 ? `${fmtINR(n)} a month` : "Enter an amount in rupees"}</div>
        <div className="mt-4">
          <PrimaryButton disabled={!ok} onClick={() => { upd("revenueTarget", n); showToast(`Monthly target set to ${fmtINR(n)}`); }}>Save target</PrimaryButton>
        </div>
      </div>
    </div>
  );
}

const sid = () => Math.random().toString(36).slice(2, 9);
const moveItem = (arr, a, b) => {
  const c = [...arr];
  const [x] = c.splice(a, 1);
  c.splice(b, 0, x);
  return c;
};

/* ---------- Seed ---------- */
function buildSettings() {
  const step = (type, label, delay) => ({ id: sid(), type, label, delay });
  const typeOf = {
    phone: "Phone", dob: "Date", babyAge: "Formula", babies: "Number", birthWeight: "Number", currentWeight: "Number", care: "Select",
    services: "Multi-select", programs: "Multi-select", prenatal: "Multi-select", due: "Date", pregWeek: "Formula", trimester: "Formula", shiftType: "Select", shiftHours: "Select", careStart: "Date", careEnd: "Date", serviceDays: "Formula",
    package: "Select", source: "Select", stage: "Status", interactionAt: "Date & time", interactionType: "Select", next: "Date & time",
    reason: "Text", hospital: "Select", zone: "Select", address: "Long text", payment: "Select", amount: "Currency", booking: "Select",
  };
  const fieldCols = LEAD_COLUMNS.slice(0, LEAD_COLUMNS.findIndex((c) => c.id === "created"));
  return {
    notifications: [
      ["New lead arrives", 1, 1, 0],
      ["New WhatsApp message from a lead", 1, 1, 0],
      ["Follow-up becomes overdue", 1, 0, 0],
      ["Consult starts in 15 minutes", 1, 1, 0],
      ["Payment received", 1, 1, 1],
      ["Payment link opened", 1, 0, 0],
      ["Daily summary at 8 pm", 0, 0, 1],
    ].map(([name, app, wa, mail]) => ({ id: sid(), name, app: !!app, wa: !!wa, mail: !!mail })),
    stages: [
      ["New", "#A8A29E", null], ["Qualified", "#14B8A6", 3], ["Consult booked", "#3B82F6", 1], ["Consult done", "#F59E0B", 2],
      ["Payment pending", "#10B981", 2], ["Won", "#065F46", null], ["Deferred", "#A8A29E", null], ["Lost", "#EF4444", null],
    ].map(([name, color, stuck]) => ({ id: sid(), name, color, stuck })),
    lostReasons: LOST_REASONS.map((name) => ({ id: sid(), name })),
    quickReplies: DEFAULT_QUICK_REPLIES.map((r) => ({ ...r })),
    deferReasons: ["Baby not born yet", "Family visiting for now", "Budget next month", "Travelling", "Still deciding", "Other"].map((name) => ({ id: sid(), name })),
    fields: [
      { id: "customerId", label: "Customer ID", type: "Auto ID", shown: true, required: true, auto: true, icon: IdCard },
      { id: "name", label: "Name", type: "Text", shown: true, required: true, auto: false, icon: UserRound },
      ...fieldCols.map((c) => ({ id: c.id, label: c.label, type: typeOf[c.id] || "Text", shown: true, required: ["phone", "source", "stage"].includes(c.id), auto: !!c.ai, icon: c.icon })),
    ],
    packages: [
      { id: "essential", name: "Essential", desc: "Stage-wise guidance, key expert visits and short in-home support", durations: [3, 6], shifts: [["Day", 8], ["Day", 10]] },
      { id: "together", name: "Together", desc: "Guidance, coordinated experts and regular in-home shifts", durations: [3, 6, 12], shifts: [["Day", 12], ["Night", 10], ["Night", 12]] },
      { id: "complete", name: "Complete", desc: "Full care team with extended in-home support through the first year", durations: [6, 12], shifts: [["Night", 12], ["24 hrs", 24]] },
    ].map((p) => ({ ...p, shifts: p.shifts.map(([type, hours]) => ({ id: sid(), type, hours, price: DAY_RATE[`${type}-${hours}`] || 4000, on: true })) })),
    experts: EXPERTS.map((e) => ({ id: e.id, name: e.name, ...EXPERT_CFG[e.id], included: [...EXPERT_CFG[e.id].included] })),
    hospitals: HOSPITALS.filter((h) => h !== "Other").map((name, i) => ({ id: sid(), name, zone: ["Whitefield", "Hebbal", "Marathahalli", "Koramangala", "Jayanagar"][i], partner: i < 2 })),
    zones: ZONES.map((name, i) => ({ id: sid(), name, serviceable: i !== 10 })),
    rules: [
      { trigger: "Consult done", condition: "No payment", steps: [step("call", "Payment call", { kind: "after", n: 24, u: "h" })], on: true },
      { trigger: "Payment link sent", condition: "Link not opened", steps: [step("whatsapp", "WhatsApp reminder", { kind: "after", n: 24, u: "h" })], on: true },
      { trigger: "Messages sent", condition: "2 messages, no reply", steps: [step("call", "Call", { kind: "after", n: 48, u: "h" })], on: true },
      { trigger: "Deferred date reached", condition: "Any reason", steps: [step("call", "Call", { kind: "sameday" })], on: true },
      { trigger: "Expecting reaches", condition: "36 weeks", steps: [step("call", "Pre-delivery check-in", { kind: "now" })], on: true },
      { trigger: "Baby born detected", condition: "From WhatsApp", steps: [step("call", "Call", { kind: "within", n: 2, u: "h" })], on: true },
      { trigger: "Consult no-show", condition: "Any consult", steps: [step("autowa", "Consult rebook template", { kind: "now" }), step("call", "Call to rebook", { kind: "after", n: 4, u: "h" })], on: true },
      { trigger: "Lead stuck in", condition: "Qualified 3 days", steps: [step("notify", "Notify me", { kind: "now" })], on: false },
    ].map((r) => ({ id: sid(), ...r })),
    templates: [
      ["Welcome and brochure", "welcome", "Marketing", "Approved", "Hi {{1}}, thank you for reaching out to Cradlewell 🌸 Here is how we support you and your baby from discharge through the first year. Would you like a quick call with our care advisor?"],
      ["Consult reminder", "remind", "Utility", "Approved", "Hi {{1}}, a reminder that your consultation with {{2}} is at {{3}} today. Reply 1 to confirm or 2 to reschedule."],
      ["Payment link", "pay", "Utility", "Approved", "Hi {{1}}, here is your secure payment link for the {{2}} plan: {{3}}. Your care team is confirmed as soon as payment is received."],
      ["Payment reminder", "payrem", "Utility", "Approved", "Hi {{1}}, just checking whether you had a chance to look at the payment link for {{2}}. Happy to help if you have any questions."],
      ["Gentle check-in", "checkin", "Marketing", "Approved", "Hi {{1}}, hope you and the baby are doing well. Is there anything we can help you with this week?"],
      ["Consult rebook", "rebook", "Utility", "Approved", "Hi {{1}}, we missed you at today's consultation. Would you like to pick a new time? {{2}}"],
      ["Pre-delivery check-in", "36w", "Marketing", "Pending", "Hi {{1}}, you are close to your due date 💛 Shall we plan your support for the first weeks at home?"],
      ["Congratulations", "congrats", "Marketing", "Pending", "Congratulations {{1}} on the arrival of your little one! 🎉 Our care advisor will call you shortly to plan your first weeks at home."],
    ].map(([name, shortcut, category, status, body]) => ({ id: sid(), name, shortcut, category, status, body })),
    webhooks: [
      { id: sid(), event: "lead.created", url: "https://n8n.cradlewell.com/webhook/lead-created", on: true },
      { id: sid(), event: "lead.stage_changed", url: "https://n8n.cradlewell.com/webhook/stage-changed", on: true },
      { id: sid(), event: "payment.received", url: "https://n8n.cradlewell.com/webhook/payment", on: true },
      { id: sid(), event: "consult.no_show", url: "https://n8n.cradlewell.com/webhook/no-show", on: false },
    ],
    connections: { whatsapp: true, razorpay: true, cashfree: false, n8n: true, calcom: true },
  };
}

/* ---------- Building blocks (all top-level: App ticks every second) ---------- */

function SToggle({ on, onChange, label }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!on);
      }}
      className={`relative h-5 w-8 shrink-0 rounded-full transition-colors duration-150 ${on ? "bg-ink" : "bg-line-strong"}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${on ? "translate-x-3" : "translate-x-0"}`} />
    </button>
  );
}

const inlineCls =
  "h-8 rounded-md border border-transparent bg-transparent px-2 -mx-2 text-body outline-none transition-colors duration-150 hover:border-line-control focus:border-line-heavy focus:bg-white";

function InlineInput({ value, onChange, className = "", ...rest }) {
  return <input value={value} onChange={(e) => onChange(e.target.value)} className={`${inlineCls} ${className}`} {...rest} />;
}

function SHeader({ title, desc, action }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6">
      <div>
        <h1 className="text-title font-semibold tracking-[-0.01em]">{title}</h1>
        <p className="mt-1 text-body text-ink-4">{desc}</p>
      </div>
      {action}
    </div>
  );
}
const NewButton = ({ children = "New", ...p }) => (
  <PrimaryButton {...p} className="shrink-0 inline-flex items-center gap-1.5">
    <Plus className="h-3.5 w-3.5" /> {children}
  </PrimaryButton>
);
const RowDelete = ({ onClick, label = "Delete" }) => (
  <button onClick={onClick} aria-label={label} className="h-7 w-7 rounded-md flex items-center justify-center text-ink-4 opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 hover:bg-surface-hover hover:text-red-700 transition">
    <Trash2 className="h-3.5 w-3.5" />
  </button>
);

// Drag-to-reorder: only the grip arms the row, so inputs inside stay editable.
function useReorder(onMove) {
  const [armed, setArmed] = useState(null);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const rowProps = (i) => ({
    draggable: armed === i,
    onDragStart: (e) => {
      setDrag(i);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(i));
    },
    onDragOver: (e) => {
      if (drag == null) return;
      e.preventDefault();
      if (over !== i) setOver(i);
    },
    onDrop: (e) => {
      e.preventDefault();
      if (drag != null && drag !== i) onMove(drag, i);
      setDrag(null);
      setOver(null);
      setArmed(null);
    },
    onDragEnd: () => {
      setDrag(null);
      setOver(null);
      setArmed(null);
    },
  });
  const grip = (i) => (
    <span onMouseDown={() => setArmed(i)} onMouseUp={() => setArmed(null)} className="cursor-grab active:cursor-grabbing text-ink-faint hover:text-ink-3 inline-flex" aria-label="Drag to reorder">
      <GripVertical className="h-4 w-4" />
    </span>
  );
  const rowCls = (i) => `${drag === i ? "opacity-40" : ""} ${over === i && drag !== i ? (drag < i ? "shadow-[inset_0_-2px_0_#B4436C]" : "shadow-[inset_0_2px_0_#B4436C]") : ""}`;
  return { rowProps, grip, rowCls };
}

const STAGE_COLORS = ["#A8A29E", "#14B8A6", "#3B82F6", "#0EA5E9", "#F59E0B", "#10B981", "#065F46", "#B4436C", "#EF4444"];

/* ---------- Pages ---------- */

function StageSettings({ s, upd, patch, remove }) {
  const { rowProps, grip, rowCls } = useReorder((a, b) => upd("stages", (st) => moveItem(st, a, b)));
  const [colorFor, setColorFor] = useState(null);
  const close = useCallback(() => setColorFor(null), []);
  return (
    <>
      <SHeader title="Pipeline stages" desc="The stages are fixed. Set a colour, and how long a lead can sit in a stage before it's flagged as stuck." />
      <div className="border-t border-line">
        {s.stages.map((st, i) => {
          const terminal = ["Won", "Lost", "Deferred"].includes(st.name);
          return (
            <div key={st.id} {...rowProps(i)} className={`group flex items-center gap-3 h-12 border-b border-line-subtle hover:bg-surface-subtle ${rowCls(i)}`}>
              {grip(i)}
              <button onClick={(e) => setColorFor({ id: st.id, anchor: e.currentTarget })} className="h-5 w-5 rounded-md flex items-center justify-center hover:bg-surface-active" aria-label="Stage colour">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: st.color }} />
              </button>
              <span className="w-56 font-medium text-body">{st.name}</span>
              <div className="ml-auto flex items-center gap-2 text-body text-ink-3">
                {terminal ? (
                  <span className="text-ink-4 text-small leading-4">{st.name === "Won" ? "Closed stage" : "Off-pipeline"}</span>
                ) : st.stuck == null ? (
                  <button onClick={() => patch("stages", st.id, { stuck: 3 })} className="text-small leading-4 text-ink-4 hover:text-ink">+ Stuck limit</button>
                ) : (
                  <>
                    <span>Stuck after</span>
                    <InlineInput type="number" min={1} value={st.stuck} onChange={(v) => patch("stages", st.id, { stuck: Math.max(1, +v || 1) })} aria-label={`Days in ${st.name} before it's stuck`} className="w-12 text-right tabular-nums" />
                    <span>{st.stuck === 1 ? "day" : "days"}</span>
                    <button onClick={() => patch("stages", st.id, { stuck: null })} className="h-6 w-6 rounded flex items-center justify-center text-ink-4 hover:text-ink" aria-label="Remove limit"><X className="h-3.5 w-3.5" /></button>
                  </>
                )}
              </div>
              <div className="w-8" />
            </div>
          );
        })}
      </div>
      <div className="mt-4 text-small leading-4 text-ink-4">For Consult booked, the limit counts days after the consult time. Stuck limits update the Pipeline board right away.</div>
      {colorFor && (
        <FixedMenu anchor={colorFor.anchor} onClose={close} width={196}>
          <div className="p-2 grid grid-cols-9 gap-1">
            {STAGE_COLORS.map((c) => (
              <button key={c} onClick={() => { patch("stages", colorFor.id, { color: c }); close(); }} className="h-4 w-4 rounded-full ring-offset-2 hover:ring-2 hover:ring-line-strong" style={{ background: c }} aria-label={c} />
            ))}
          </div>
        </FixedMenu>
      )}
    </>
  );
}

function ReasonList({ title, keyName, list, upd, patch, remove }) {
  const { rowProps, grip, rowCls } = useReorder((a, b) => upd(keyName, (l) => moveItem(l, a, b)));
  return (
    <section>
      <div className="flex items-center mb-2">
        <h2 className="text-body font-medium">{title}</h2>
        <button onClick={() => upd(keyName, (l) => [...l, { id: sid(), name: "" }])} className="ml-auto text-small text-ink-3 hover:text-ink inline-flex items-center gap-1"><Plus className="h-3.5 w-3.5" /> Add</button>
      </div>
      <div className="border-t border-line">
        {list.map((r, i) => (
          <div key={r.id} {...rowProps(i)} className={`group flex items-center gap-3 h-11 border-b border-line-subtle hover:bg-surface-subtle ${rowCls(i)}`}>
            {grip(i)}
            <InlineInput autoFocus={!r.name} placeholder="Reason name" aria-label="Reason name" value={r.name} onChange={(v) => patch(keyName, r.id, { name: v })} className="flex-1" />
            <RowDelete onClick={() => remove(keyName, r.id, "Reason removed")} />
          </div>
        ))}
      </div>
    </section>
  );
}
function ReasonSettings(props) {
  const { s, upd } = props;
  return (
    <>
      <SHeader title="Lost reasons" desc="The choices shown when someone marks a lead lost. Order here is the order in the picker." action={<NewButton onClick={() => upd("lostReasons", (l) => [...l, { id: sid(), name: "" }])} />} />
      <div className="max-w-[480px]">
        <ReasonList title="Lost reasons" keyName="lostReasons" list={s.lostReasons} {...props} />
      </div>
    </>
  );
}

/* ----- Quick replies ----- */

const QUICK_REPLY_SAMPLE = { name: "Priya Sharma", package: "Together", quoted: 120000, services: ["Night care", "Lactation support"], shiftType: "Night", shiftHours: 12, careStart: new Date(2026, 11, 15) };

// An image as a data: URL scaled to fit max px, small enough to keep in the team's settings.
// PNG keeps a QR code sharp; a big photo falls back to JPEG.
const shrinkImage = (file, max = 800) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const png = c.toDataURL("image/png");
      resolve(png.length < 400000 ? png : c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Couldn't read that image.")); };
    img.src = url;
  });

function QuickReplySettings({ s, upd, patch, remove }) {
  const list = s.quickReplies || [];
  const [imgError, setImgError] = useState(null); // { id, message }
  const addImage = async (id, file) => {
    setImgError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setImgError({ id, message: "Choose an image file (PNG or JPEG)." });
    try {
      patch("quickReplies", id, { image: await shrinkImage(file) });
    } catch (e) {
      setImgError({ id, message: e.message });
    }
  };
  const add = () => upd("quickReplies", (l) => [...(l || []), { id: sid(), name: "", text: "" }]);
  const names = list.map((r) => r.name.trim().toLowerCase()).filter(Boolean);
  return (
    <>
      <SHeader
        title="Quick replies"
        desc={'Ready-made WhatsApp messages. Type "/" in a WhatsApp reply box (Inbox or a lead\'s record) and pick one by name. Changes are saved for the whole team.'}
        action={<NewButton onClick={add} />}
      />
      <div className="max-w-[720px] space-y-3">
        {list.length === 0 && <div className="rounded-lg border border-line px-4 py-6 text-center text-body text-ink-3">No quick replies yet. Click New to add one.</div>}
        {list.map((r) => {
          const dup = r.name.trim() && names.filter((n) => n === r.name.trim().toLowerCase()).length > 1;
          return (
            <div key={r.id} className="group rounded-lg border border-line bg-white p-3">
              <div className="flex items-center gap-2">
                <Slash className="h-3.5 w-3.5 text-ink-4 shrink-0" />
                <InlineInput autoFocus={!r.name} placeholder="Name, e.g. Welcome" aria-label="Quick reply name" value={r.name} onChange={(v) => patch("quickReplies", r.id, { name: v })} className="flex-1 font-medium" />
                <RowDelete onClick={() => remove("quickReplies", r.id, "Quick reply removed")} />
              </div>
              {dup && <div className="mt-1 text-small text-amber-700">Another quick reply has this name. Give each a different name so the right one is picked.</div>}
              <textarea
                value={r.text}
                onChange={(e) => patch("quickReplies", r.id, { text: e.target.value })}
                placeholder="Message text. Use {name} for the customer's first name."
                aria-label={`Message for ${r.name || "this quick reply"}`}
                rows={3}
                className="mt-2 w-full resize-y rounded-md border border-line-control px-2.5 py-2 text-body text-ink outline-none focus:border-line-heavy"
              />
              <div className="mt-2 flex items-center gap-2">
                {r.image ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- saved data: image */}
                    <img src={r.image} alt={`Image sent with ${r.name || "this quick reply"}`} className="h-14 w-14 rounded-md object-contain border border-line bg-white" />
                    <span className="text-small text-ink-3">Sent as a photo, with the message below it as the caption.</span>
                    <button onClick={() => patch("quickReplies", r.id, { image: null })} className="ml-auto h-7 rounded-md px-2 text-small text-ink-3 hover:bg-surface-hover hover:text-ink">Remove image</button>
                  </>
                ) : (
                  <label className="inline-flex items-center gap-1.5 h-7 rounded-md px-2 text-small text-ink-3 hover:bg-surface-hover hover:text-ink cursor-pointer">
                    <ImageIcon className="h-3.5 w-3.5" /> Add image (e.g. payment QR code)
                    <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => { addImage(r.id, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                )}
              </div>
              {imgError?.id === r.id && <div role="alert" className="mt-1 text-small text-red-700">{imgError.message}</div>}
              {r.text.trim() && (
                <div className="mt-1.5 text-small text-ink-4">
                  <span className="font-medium text-ink-3">Example: </span>
                  {fillQuickReply(r.text, QUICK_REPLY_SAMPLE)}
                </div>
              )}
              {!r.name.trim() || !r.text.trim() ? <div className="mt-1 text-small text-ink-4">Needs a name and a message before it shows after &quot;/&quot;.</div> : null}
            </div>
          );
        })}
      </div>
      <div className="mt-6 max-w-[720px] rounded-lg border border-line bg-surface-subtle px-4 py-3">
        <div className="text-body font-medium mb-1.5">Placeholders</div>
        <div className="text-small text-ink-3 mb-2">Filled in from the lead when you pick the reply. When the lead doesn&apos;t have that detail, the wording in brackets is used.</div>
        <ul className="grid gap-1 sm:grid-cols-2 text-small">
          {QUICK_REPLY_TOKENS.map(([tok, what]) => (
            <li key={tok}><code className="rounded bg-white px-1 py-0.5 text-ink">{tok}</code> <span className="text-ink-3">{what}</span></li>
          ))}
        </ul>
        <div className="mt-2 text-small text-ink-4">The example under each reply uses a sample lead, Priya Sharma.</div>
      </div>
    </>
  );
}

/* ----- Auto follow-ups ----- */

/* ---------- Shell ---------- */

function SettingsPage({ settings, setSettings, showToast, leads, pageRequest }) {
  const [page, setPage] = useState(pageRequest?.page || "stages");
  useEffect(() => { if (pageRequest?.page) setPage(pageRequest.page); }, [pageRequest]);
  const upd = useCallback((key, fn) => setSettings((s) => ({ ...s, [key]: typeof fn === "function" ? fn(s[key]) : fn })), [setSettings]);
  const patch = useCallback((key, id, p) => upd(key, (list) => list.map((x) => (x.id === id ? { ...x, ...p } : x))), [upd]);
  const remove = (key, id, msg) => {
    let snapshot;
    setSettings((s) => {
      snapshot = s[key];
      return { ...s, [key]: s[key].filter((x) => x.id !== id) };
    });
    showToast(msg, () => setSettings((s) => ({ ...s, [key]: snapshot })));
  };
  const props = { s: settings, upd, patch, remove, showToast, leads };
  return (
    <div className="h-[calc(100dvh-48px)] md:h-[100dvh] flex">
      <nav aria-label="Settings" className="hidden md:block w-[200px] shrink-0 bg-surface-sidebar border-r border-line overflow-y-auto px-1.5 py-6">
        <div className="px-2 mb-4 text-title-sm font-semibold">Settings</div>
        {SETTINGS_MENU.map((g) => (
          <div key={g.group} className="mb-4">
            <div className="px-2 mb-1 text-caption font-medium text-ink-4">{g.group}</div>
            {g.items.map(([id, label, Icon]) => (
              <button key={id} onClick={() => setPage(id)} className={`w-full h-8 rounded-md px-2 flex items-center gap-1.5 text-body transition-colors duration-150 ${page === id ? "bg-white text-ink font-medium shadow-ring-line" : "text-ink-2 hover:bg-surface-active hover:text-ink"}`}>
                <Icon className="h-3.5 w-3.5 shrink-0 text-ink-4" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="flex-1 min-w-0 overflow-y-auto">
        <div className="md:hidden px-5 pt-5">
          <select value={page} onChange={(e) => setPage(e.target.value)} className={inputCls}>
            {SETTINGS_MENU.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</optgroup>)}
          </select>
        </div>
        <div className="px-5 md:px-10 pt-8 md:pt-10 pb-16 max-w-[980px]" key={page}>
          {page === "stages" && <StageSettings {...props} />}
          {page === "reasons" && <ReasonSettings {...props} />}
          {page === "quick-replies" && <QuickReplySettings {...props} />}
          {page === "targets" && <TargetSettings {...props} />}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Saved views (sidebar) — built-ins use live rules, custom views store Leads filters
   ========================================================================== */

const PRICE_RE = /price|cost|how much|₹|rate|charges|fees?\b/i;
function savedViewCtx(leads, chats, now) {
  const priceAsk = new Set();
  const noReply = new Set();
  const withChat = new Set();
  chats.forEach((c) => {
    if (!c.leadId) return;
    withChat.add(c.leadId);
    const talk = c.messages.filter((m) => m.from !== "event");
    if (talk.some((m) => m.from === "lead" && now - m.at < DAY && PRICE_RE.test(m.text || ""))) priceAsk.add(c.leadId);
    const last = talk[talk.length - 1];
    if (last && last.from !== "lead" && now - last.at > 2 * DAY) noReply.add(c.leadId);
  });
  leads.forEach((l) => {
    const la = l.lastActivity;
    if (l.tag === "Price concern" && !la.none && now - la.at < DAY) priceAsk.add(l.id);
    // No chat thread loaded: last activity was our WhatsApp and nothing since
    if (!withChat.has(l.id) && !la.none && la.type === "WhatsApp" && now - la.at > 2 * DAY) noReply.add(l.id);
  });
  return { priceAsk, noReply, now };
}

const BUILTIN_VIEWS = [
  {
    id: "hot", label: "Hot leads", icon: Flame, note: "score ≥ 70, born ≤ 3 days or price ask in 24h",
    desc: "Lead score 70 or more, OR baby born in the last 3 days, OR asked about price in the last 24 hours. Won and lost leads are left out.",
    match: (l, x) => !["Won", "Lost"].includes(l.stage) && (l.score >= 70 || (l.careKind === "B" && l.babyDob && x.now - l.babyDob.getTime() <= 3 * DAY) || x.priceAsk.has(l.id)),
  },
  {
    id: "noreply", label: "No reply 48h", icon: Clock, note: "our last WhatsApp > 48h, no reply",
    desc: "Our last WhatsApp went out more than 48 hours ago and the lead hasn't replied. Won and lost leads are left out.",
    match: (l, x) => !["Won", "Lost"].includes(l.stage) && x.noReply.has(l.id),
  },
  {
    id: "due30", label: "Due in 30 days", icon: Calendar, note: "pregnancy, due date ≤ 30 days",
    desc: "Care stage is Pregnancy and the due date is within the next 30 days.",
    match: (l, x) => l.careKind === "P" && l.dueDate && l.dueDate.getTime() >= startOfDay(new Date(x.now)).getTime() && l.dueDate.getTime() - x.now <= 30 * DAY,
  },
  { id: "payment", label: "Payment pending", icon: IndianRupee, note: "stage is Payment pending", desc: "Sales stage is Payment pending.", match: (l) => l.stage === "Payment pending" },
  {
    id: "deferred", label: "Deferred", icon: PauseCircle, note: "sorted by deferred-until date", desc: "Sales stage is Deferred, soonest deferred-until date first.",
    match: (l) => l.stage === "Deferred", sort: { field: "deferred", dir: "asc" },
  },
];
const BUILTIN_VIEW = Object.fromEntries(BUILTIN_VIEWS.map((v) => [v.id, v]));
// Full match (sidebar counts). Custom views = tab + filters + optional built-in base.
const describeFilters = (tab, filters, base) =>
  [
    base && BUILTIN_VIEW[base]?.label,
    tab !== "all" && `${LEAD_TABS.find((t) => t.id === tab).label} tab`,
    ...Object.entries(filters).filter(([, v]) => v.length).map(([f, v]) => `${FIELD[f].label} ${v.length > 1 ? "is any of" : "is"} ${v.join(", ")}`),
  ].filter(Boolean);

function NewViewModal({ state, customViews, onClose, onSave }) {
  const [name, setName] = useState("");
  const base = state.viewId ? (BUILTIN_VIEW[state.viewId] ? state.viewId : customViews.find((v) => v.id === state.viewId)?.base || null) : null;
  const parts = describeFilters(state.tab, state.filters, base);
  const clash = [...BUILTIN_VIEWS, ...customViews].some((v) => v.label.toLowerCase() === name.trim().toLowerCase());
  const ok = name.trim() && parts.length && !clash;
  return (
    <Modal title="New view" onClose={onClose}>
      <div className="p-5 space-y-4">
        <Field label="View name" required>
          <input autoFocus className={inputCls} value={name} placeholder="e.g. Cloudnine pregnancies" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ok && onSave(name.trim(), base)} />
        </Field>
        {clash && <div className="-mt-2 text-small leading-4 text-red-700">A view with this name already exists.</div>}
        <div>
          <div className="text-small leading-4 text-ink-3 mb-1.5">Saves the current Leads filters</div>
          {parts.length ? (
            <div className="flex flex-wrap gap-1.5">
              {parts.map((p) => <span key={p} className="h-6 inline-flex items-center rounded-md border border-line-strong bg-surface-hover px-2 text-small">{p}</span>)}
            </div>
          ) : (
            <div className="text-body text-ink-4">No filters on the Leads page yet. Add a filter or a tab there first, then save it as a view.</div>
          )}
        </div>
      </div>
      <div className="flex justify-end gap-2 px-5 pb-5">
        <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton disabled={!ok} onClick={() => onSave(name.trim(), base)}>Save view</PrimaryButton>
      </div>
    </Modal>
  );
}

/* ==========================================================================
   PAID CUSTOMERS — Won leads become customers (same record, full history)
   ========================================================================== */

const EXPERTS = [
  { id: "L", name: "Lactation consultant", short: "Lactation", person: "Kavya Menon, IBCLC" },
  { id: "Y", name: "Yoga", short: "Yoga", person: "Shruti Rao" },
  { id: "N", name: "Nutrition", short: "Nutrition", person: "Dr. Pooja Hegde" },
  { id: "M", name: "Mental health therapist", short: "Mental health", person: "Dr. Rhea Kapoor" },
  { id: "P", name: "Paediatrician", short: "Paediatrician", person: "Dr. Arjun Rao" },
];
const EXPERT = Object.fromEntries(EXPERTS.map((e) => [e.id, e]));
// Live pricing and inclusions — seeded here, kept in sync from Settings → Packages and services (draft prices)
const EXPERT_CFG = {
  L: { single: 2500, pack4: 9000, pack8: 16000, home: true, video: true, included: ["Together", "Complete"] },
  Y: { single: 1500, pack4: 5500, pack8: 10000, home: true, video: true, included: [] },
  N: { single: 1800, pack4: 6500, pack8: 12000, home: false, video: true, included: ["Complete"] },
  M: { single: 2500, pack4: 9000, pack8: 17000, home: false, video: true, included: [] },
  P: { single: 2000, pack4: 7000, pack8: 13000, home: true, video: true, included: ["Complete"] },
};
const expertPrice = (id, pack) => (pack === 1 ? EXPERT_CFG[id].single : EXPERT_CFG[id][`pack${pack}`]);
const expertModes = (id) => [EXPERT_CFG[id].home && "Home visit", EXPERT_CFG[id].video && "Video"].filter(Boolean);

/* ---------- Customer helpers ---------- */
const ageDays = (l, now) => (l.babyDob ? Math.floor((now - l.babyDob) / DAY) : null);
function carePlan(l, now) {
  if (!l.careStart || !l.careEnd) return null;
  const total = serviceDays(l);
  const today = startOfDay(new Date(now));
  const day = dayDiff(today, l.careStart) + 1;
  const left = dayDiff(l.careEnd, today);
  const status = left < 0 ? "completed" : day < 1 ? "upcoming" : "active";
  return { total, day: Math.max(0, Math.min(day, total)), left, status, pct: status === "completed" ? 1 : Math.max(0, Math.min(1, (day - 0.5) / total)) };
}
const liveSessions = (l) => (l.sessions || []).filter((s) => s.status !== "Cancelled");
const isIncluded = (l, id) => !!l.package && EXPERT_CFG[id].included.includes(l.package);
const paidTotal = (l) => (l.payments || []).reduce((s, p) => s + p.amount, 0);
const nextSession = (l, now) => (l.sessions || []).filter((s) => s.status === "Booked" && s.at > now).sort((a, b) => a.at - b.at)[0] || null;
const fmtSessionWhen = (d, now) => `${dayDiff(d, now) === 0 ? "Today" : dayDiff(d, now) === 1 ? "Tomorrow" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}, ${fmtTime(d)}`;

// "Suggested next": simple rules by baby age (days). First rule that isn't used or included wins.
const SUGGEST_RULES = [
  { expert: "L", label: "Lactation consult", test: (a) => a >= 2 && a <= 7 },
  { expert: "P", label: "Paediatrician home check", test: (a) => a > 7 && a <= 14 },
  { expert: "N", label: "Postpartum nutrition", test: (a) => a > 14 && a <= 21 },
  { expert: "M", label: "Mental health check-in", test: (a) => a > 14 && a <= 42 },
  { expert: "Y", label: "Postnatal yoga", test: (a) => a > 42 },
  { expert: "P", label: "Monthly paediatrician check", test: (a) => a >= 30, monthly: true },
];
function suggestFor(l, now) {
  const plan = carePlan(l, now);
  if (plan && plan.status === "active" && plan.left <= 7) return { kind: "renew", label: SELL_EXPERTS ? "Renew + expert bundle" : "Renew care plan", expert: null };
  if (!SELL_EXPERTS) return null;
  const a = ageDays(l, now);
  if (a == null) return null;
  let included = null;
  for (const r of SUGGEST_RULES) {
    if (!r.test(a)) continue;
    const used = r.monthly
      ? liveSessions(l).some((s) => s.expert === "P" && (s.status === "Booked" || now - s.at < 30 * DAY))
      : liveSessions(l).some((s) => s.expert === r.expert);
    if (used) continue;
    if (isIncluded(l, r.expert)) {
      included = included || { kind: "included", label: `Included in ${l.package}`, expert: r.expert };
      continue;
    }
    return { kind: "expert", label: r.label, expert: r.expert };
  }
  return included;
}

// Make a Won lead a customer (keeps every existing field and its history)
function asCustomer(l, since) {
  const total = l.dealValue || 0;
  const amount = l.amountPaid || 0;
  return {
    ...l,
    customerSince: l.customerSince || since || new Date(),
    paymentStatus: amount > 0 && (!total || amount >= total) ? "Paid" : amount > 0 ? "Partial" : "Not sent",
    bookingStatus: "Confirmed",
    amountPaid: amount,
    nextFollowUp: null,
    needsReply: false,
    sessions: l.sessions || [],
    payments: l.payments || (amount ? [{ id: uid(), label: [l.package, l.shiftType].filter(Boolean).join(" · ") || "Care plan", amount, at: since || new Date(), method: l.paymentMethod || "Not recorded" }] : []),
    caregiver: l.caregiver || null,
    caregiverNote: l.caregiverNote || "",
  };
}

/* ---------- Mock customers: 64 total = 41 active (6 ending ≤ 7 days) + 23 completed ---------- */

/* ---------- Small pieces ---------- */

function ExpertDot({ expertId, lead, size = 18 }) {
  const e = EXPERT[expertId];
  const ss = liveSessions(lead).filter((s) => s.expert === expertId);
  const booked = ss.filter((s) => s.status === "Booked").length;
  const done = ss.filter((s) => s.status === "Done").length;
  const used = ss.length > 0;
  const inc = isIncluded(lead, expertId);
  return (
    <span className="relative group/x inline-flex">
      <span
        style={{ width: size, height: size }}
        className={`rounded-full text-micro font-semibold flex items-center justify-center transition-colors ${used ? "bg-teal-600 text-white" : "border border-line-strong text-ink-4"}`}
      >
        {expertId}
      </span>
      <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-20 hidden group-hover/x:block whitespace-nowrap rounded-md bg-ink px-2 py-1.5 text-caption leading-snug text-white shadow-lg">
        <span className="block font-medium">{e.name}</span>
        <span className="block text-white/60">{e.person}</span>
        <span className="block text-white/80">
          {used ? [done && `${done} done`, booked && `${booked} booked`].filter(Boolean).join(" · ") : "Not used yet"}
          {inc ? ` · included in ${lead.package}` : ""}
        </span>
      </span>
    </span>
  );
}

function PlanProgress({ plan, compact }) {
  if (!plan) return <span className="text-small text-ink-4">Care plan not set</span>;
  const ending = plan.status === "active" && plan.left <= 7;
  return (
    <div className={compact ? "w-[150px]" : ""}>
      <div className="h-[3px] rounded-full bg-surface-active overflow-hidden">
        <div className={`h-full rounded-full ${plan.status === "completed" ? "bg-line-heavy" : "bg-ink-2"}`} style={{ width: `${Math.round(plan.pct * 100)}%` }} />
      </div>
      <div className={`mt-1 text-small tabular-nums ${ending ? "text-amber-700" : "text-ink-4"}`}>
        {plan.status === "completed" ? "Completed" : plan.status === "upcoming" ? `Starts in ${-plan.day + 1 || 1} days` : ending ? (plan.left === 0 ? "Ends today" : `Ends in ${plan.left} day${plan.left > 1 ? "s" : ""}`) : `Day ${plan.day} of ${plan.total}`}
      </div>
    </div>
  );
}

// quiet: the same suggestion as the row above. It stays clickable but drops back so a run of repeats doesn't read as noise.
function SuggestionChip({ s, onClick, quiet }) {
  if (!s) return <span className="text-ink-faint">—</span>;
  if (s.kind === "included") return <span className="text-small text-ink-4">{s.label}</span>;
  return (
    <button onClick={onClick} className={`h-7 -mx-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 text-small ${quiet ? "text-ink-4" : "text-ink-2"} hover:bg-surface-hover hover:text-ink transition-colors duration-150 max-w-full`}>
      <Plus className="h-3.5 w-3.5 shrink-0 text-ink-placeholder" strokeWidth={1.5} /> <span className="truncate">{s.label}</span>
    </button>
  );
}

const SESSION_STATUS = { Booked: "bg-blue-50 text-blue-700", Done: "bg-emerald-50 text-emerald-700", Cancelled: "bg-surface-hover text-ink-4" };

/* ---------- Record: highlights + Services tab ---------- */

function CustomerServices({ lead, now, onUpdate, onEvent, onSell, showToast }) {
  const plan = carePlan(lead, now);
  const sessions = [...(lead.sessions || [])].sort((a, b) => b.at - a.at);
  const [editNote, setEditNote] = useState(false);
  const markPaid = (s) => {
    const sessionsNext = lead.sessions.map((x) => (x.id === s.id ? { ...x, paid: true } : x));
    const pay = { id: uid(), label: `${EXPERT[s.expert].name}${s.pack ? ` · pack of ${s.pack}` : " · 1 session"}`, amount: s.price, at: new Date(), method: "Razorpay" };
    onUpdate(lead.id, { sessions: sessionsNext, payments: [...(lead.payments || []), pay] });
    onEvent(lead.id, { id: uid(), type: "payment", status: "paid", amount: s.price, by: ME, at: new Date() });
    showToast(`Marked ${fmtINR(s.price)} as paid`);
  };
  const setStatus = (s, status) => onUpdate(lead.id, { sessions: lead.sessions.map((x) => (x.id === s.id ? { ...x, status } : x)) });
  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-line p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-small leading-4 text-ink-4">Care plan</div>
            <div className="mt-0.5 text-title-sm font-medium">{[lead.package, lead.shiftType && (lead.shiftType === "24 hrs" ? "24 hrs" : `${lead.shiftType} ${lead.shiftHours}h`)].filter(Boolean).join(" · ") || "Not set"}</div>
            <div className="mt-0.5 text-small text-ink-4 tabular-nums">{lead.careStart && lead.careEnd ? `${fmtShortDate(lead.careStart)} – ${fmtShortDate(lead.careEnd)} · ${serviceDays(lead)} days` : "Dates not set"}</div>
          </div>
          <div className="text-right">
            <div className="text-small leading-4 text-ink-4">Plan value</div>
            <div className="text-title-sm tabular-nums">{fmtINR(lead.amountPaid || packageValue(lead))}</div>
          </div>
        </div>
        <div className="mt-3"><PlanProgress plan={plan} /></div>
        <div className="mt-3 pt-3 border-t border-line-subtle text-body flex items-start gap-2">
          <HandHeart className="h-3.5 w-3.5 mt-0.5 text-ink-4 shrink-0" />
          {editNote ? (
            <input autoFocus defaultValue={lead.caregiverNote} onBlur={(e) => { onUpdate(lead.id, { caregiverNote: e.target.value }); setEditNote(false); }} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className={`${inputCls} h-7`} />
          ) : (
            <button onClick={() => setEditNote(true)} className="text-left text-ink-2 hover:text-ink">
              <span className="text-ink-4">Caregiver {lead.caregiver ? <span className="text-ink-2">{lead.caregiver}</span> : "not assigned"} · </span>
              {lead.caregiverNote || <span className="text-ink-4">Add a note</span>}
            </button>
          )}
        </div>
      </section>

      {SELL_EXPERTS && (<>
      <section>
        <div className="flex items-center mb-2">
          <h3 className="text-body font-medium">Expert sessions <span className="text-ink-4 font-normal tabular-nums">{liveSessions(lead).length}</span></h3>
          <button onClick={() => onSell(null)} className="ml-auto text-small text-ink-3 hover:text-ink inline-flex items-center gap-1"><Plus className="h-3.5 w-3.5" /> Sell a service</button>
        </div>
        {sessions.length ? (
          <table className="w-full text-body border-separate border-spacing-0">
            <thead>
              <tr className="text-small leading-4 text-ink-4">
                {["Expert", "Date", "Status", "Mode", "Price", "Paid"].map((h, i) => <th key={h} className={`h-8 font-medium border-b border-line ${i >= 4 ? "text-right" : "text-left"}`}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className="hover:bg-surface-subtle">
                  <td className="h-10 border-b border-line-subtle"><span className="inline-flex items-center gap-2"><ExpertDot expertId={s.expert} lead={{ ...lead, sessions: [s] }} size={16} />{EXPERT[s.expert].name}{s.pack && <span className="text-caption text-ink-4">· pack of {s.pack}</span>}</span></td>
                  <td className="border-b border-line-subtle tabular-nums text-ink-3">{fmtSessionWhen(s.at, now)}</td>
                  <td className="border-b border-line-subtle">
                    <select value={s.status} onChange={(e) => setStatus(s, e.target.value)} className={`h-6 rounded-full px-2 text-small appearance-none cursor-pointer outline-none ${SESSION_STATUS[s.status]}`}>
                      {Object.keys(SESSION_STATUS).map((x) => <option key={x}>{x}</option>)}
                    </select>
                  </td>
                  <td className="border-b border-line-subtle text-ink-3">{s.mode}</td>
                  <td className="border-b border-line-subtle text-right tabular-nums">{s.price ? fmtINR(s.price) : <span className="text-ink-4">Included</span>}</td>
                  <td className="border-b border-line-subtle text-right">
                    {s.price === 0 ? <span className="text-ink-faint">—</span> : s.paid ? <span className="text-emerald-700 text-small">Paid</span> : s.status === "Cancelled" ? <span className="text-ink-faint">—</span> : (
                      <button onClick={() => markPaid(s)} className="h-6 rounded-md border border-amber-200 bg-amber-50 px-2 text-small text-amber-800 hover:bg-amber-100">Unpaid · mark paid</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="rounded-lg border border-dashed border-line-control px-4 py-6 text-center text-body text-ink-4">No expert sessions yet</div>
        )}
      </section>

      <section>
        <h3 className="text-body font-medium mb-2">Payments</h3>
        <table className="w-full text-body border-separate border-spacing-0">
          <tbody>
            {[...(lead.payments || [])].sort((a, b) => b.at - a.at).map((p) => (
              <tr key={p.id} className="hover:bg-surface-subtle">
                <td className="h-10 border-b border-line-subtle">{p.label}</td>
                <td className="border-b border-line-subtle text-ink-4 tabular-nums">{fmtShortDate(p.at)}</td>
                <td className="border-b border-line-subtle text-ink-4">{p.method}</td>
                <td className="border-b border-line-subtle text-right tabular-nums">{fmtINR(p.amount)}</td>
              </tr>
            ))}
            <tr>
              <td className="h-10 font-medium" colSpan={3}>Total paid</td>
              <td className="text-right font-medium tabular-nums">{fmtINR(paidTotal(lead))}</td>
            </tr>
          </tbody>
        </table>
      </section>
      </>)}
    </div>
  );
}

/* ---------- Sell a service ---------- */

function SellServiceModal({ customers, initial, onClose, onSave, now }) {
  const [leadId, setLeadId] = useState(initial.leadId || null);
  const lead = customers.find((c) => c.id === leadId) || null;
  const [expert, setExpert] = useState(() => initial.expert || (initial.leadId ? suggestFor(customers.find((c) => c.id === initial.leadId), now)?.expert : null) || "L");
  const [pack, setPack] = useState(1);
  const [mode, setMode] = useState(() => expertModes(expert)[0]);
  const [price, setPrice] = useState(() => expertPrice(expert, 1));
  const [when, setWhen] = useState(() => toLocalInput(atTen(1)).slice(0, 16));
  const [sendLink, setSendLink] = useState(true);
  const pickPricing = (e, p) => {
    setPrice(expertPrice(e, p));
    if (!expertModes(e).includes(mode)) setMode(expertModes(e)[0]);
  };
  const names = customers.map((c) => c.name);
  const inc = lead && isIncluded(lead, expert);
  const seg = (on) => `h-8 flex-1 rounded-md text-body transition-colors duration-150 ${on ? "bg-white text-ink font-medium shadow-ring-line" : "text-ink-3 hover:text-ink"}`;
  return (
    <Modal title="Sell a service" onClose={onClose} width={480}>
      <div className="p-5 space-y-4">
        <Field label="Customer" required>
          <SearchSelect value={lead?.name || ""} onChange={(n) => setLeadId(customers.find((c) => c.name === n)?.id)} options={names} placeholder="Search customers" />
          {lead && <div className="mt-1 text-small text-ink-4">{[lead.package, babyAge(lead, now) && `baby ${babyAge(lead, now) || "—"}`, suggestFor(lead, now)?.kind === "expert" && `suggested: ${suggestFor(lead, now).label.toLowerCase()}`].filter(Boolean).join(" · ")}</div>}
        </Field>
        <Field label="Expert type">
          <select className={inputCls} value={expert} onChange={(e) => { setExpert(e.target.value); pickPricing(e.target.value, pack); }}>
            {EXPERTS.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          {inc && (
            <div className="mt-1 text-small text-ink-4">
              Included in {lead.package}.{" "}
              {price !== 0 && <button onClick={() => setPrice(0)} className="text-brand hover:underline">Use ₹0</button>}
            </div>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Sessions">
            <div className="flex rounded-lg border border-line-control bg-surface-subtle p-0.5">
              {[1, 4, 8].map((p) => <button key={p} onClick={() => { setPack(p); pickPricing(expert, p); }} className={seg(pack === p)}>{p === 1 ? "Single" : `Pack ${p}`}</button>)}
            </div>
          </Field>
          <Field label="Mode">
            <div className="flex rounded-lg border border-line-control bg-surface-subtle p-0.5">
              {expertModes(expert).map((m) => <button key={m} onClick={() => setMode(m)} className={seg(mode === m)}>{m}</button>)}
            </div>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price (₹)">
            <input type="number" min={0} step={100} className={`${inputCls} tabular-nums`} value={price} onChange={(e) => setPrice(Math.max(0, +e.target.value || 0))} />
            <div className="mt-1 text-small text-ink-4 tabular-nums">{pack > 1 ? `${fmtINR(Math.round(price / pack))} per session · ` : ""}from Settings</div>
          </Field>
          <Field label={pack > 1 ? "First session" : "Preferred date and time"}>
            <input type="datetime-local" className={`${inputCls} tabular-nums`} value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center gap-2.5 text-body cursor-pointer">
          <SToggle on={sendLink && price > 0} onChange={(v) => setSendLink(v)} label="Send payment link on WhatsApp" />
          <span className={price > 0 ? "" : "text-ink-4"}>Send payment link on WhatsApp</span>
        </label>
      </div>
      <div className="flex items-center gap-2 px-5 pb-5">
        <SecondaryButton className="ml-auto" onClick={onClose}>Cancel</SecondaryButton>
        <PrimaryButton className="whitespace-nowrap" disabled={!lead || !when} onClick={() => onSave({ leadId: lead.id, expert, pack, mode, price, when: new Date(when), sendLink: sendLink && price > 0 })}>
          Sell {fmtINR(price)}
        </PrimaryButton>
      </div>
    </Modal>
  );
}

/* ---------- Page ---------- */

const CUSTOMER_TABS = [
  { id: "active", label: "Active care" },
  ...(SELL_EXPERTS ? [{ id: "ready", label: "Ready for experts" }] : []),
  { id: "ending", label: "Ending in 7 days" },
  { id: "completed", label: "Completed" },
];

function CustomersPage({ leads, setLeads, now, showToast, dismissToast, timelines, setTimelines, onSell, recordRequest, expertsKey, tabRequest, consults = [], followups = [], setFollowups }) {
  const [tab, setTab] = useState(tabRequest?.tab || "active");
  useEffect(() => {
    if (tabRequest) setTab(tabRequest.tab);
  }, [tabRequest]);
  const [recordId, setRecordId] = useState(null);
  const [recordView, setRecordView] = useState("simple");
  const [recordTab, setRecordTab] = useState(null);
  const [pendingStage, setPendingStage] = useState(null);
  const minute = Math.floor(now / 60000);

  useEffect(() => {
    if (recordRequest) {
      setRecordTab(recordRequest.tab || null);
      setRecordId(recordRequest.id);
    }
  }, [recordRequest]);

  const customers = useMemo(() => leads.filter((l) => l.stage === "Won"), [leads]);
  const info = useMemo(() => {
    const m = {};
    customers.forEach((l) => {
      const plan = carePlan(l, now);
      m[l.id] = { plan, done: plan?.status === "completed", sugg: suggestFor(l, now), next: nextSession(l, now), paid: paidTotal(l), age: ageDays(l, now) };
    });
    return m;
  }, [customers, minute, expertsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const inTab = {
    active: (l) => !info[l.id].done,
    ready: (l) => ["expert", "renew"].includes(info[l.id].sugg?.kind),
    ending: (l) => !info[l.id].done && info[l.id].plan && info[l.id].plan.left <= 7,
    completed: (l) => info[l.id].done,
  };
  const counts = Object.fromEntries(CUSTOMER_TABS.map((t) => [t.id, customers.filter(inTab[t.id]).length]));
  const rows = customers.filter(inTab[tab]).sort((a, b) => {
    const A = info[a.id], B = info[b.id];
    if (tab === "completed") return b.careEnd - a.careEnd;
    if (tab === "ready") return (A.age ?? 999) - (B.age ?? 999);
    return (A.plan?.left ?? 999) - (B.plan?.left ?? 999);
  });

  // KPIs across all customers
  const allSessions = customers.flatMap((l) => (l.sessions || []).filter((s) => s.status !== "Cancelled"));
  const soldSessions = allSessions.filter((s) => s.price > 0);
  const expertRevenue = soldSessions.reduce((s, x) => s + x.price, 0);
  const revenue = customers.reduce((s, l) => s + info[l.id].paid, 0);
  const renewedN = customers.filter((l) => l.renewed).length;
  const endedN = customers.filter((l) => info[l.id].done).length;
  const renewalRate = renewedN + endedN ? (renewedN / (renewedN + endedN)) * 100 : 0;

  const updateLead = (id, patch) => setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const logEvent = (id, ev, transform) =>
    setTimelines((t) => {
      const lead = leads.find((l) => l.id === id);
      const cur = t[id] || (lead ? buildTimeline(lead) : []);
      return { ...t, [id]: transform ? transform(cur) : [ev, ...cur] };
    });

  const recordLead = recordId ? leads.find((l) => l.id === recordId) : null;
  if (recordLead)
    return (
      <>
        <LeadRecord
          key={recordLead.id + (recordTab || "")}
          lead={recordLead}
          leads={leads}
          now={now}
          crumbRoot="Paid customers"
          tabLabel={CUSTOMER_TABS.find((t) => t.id === tab).label}
          initialTab={recordTab}
          timeline={timelines[recordLead.id] || buildTimeline(recordLead)}
          onBack={() => { setRecordId(null); setRecordTab(null); }}
          onUpdate={updateLead}
          onEvent={logEvent}
          showToast={showToast}
          dismissToast={dismissToast}
          onRequestStage={(id, stage) => setPendingStage({ ids: [id], stage })}
          onSell={(expert) => onSell(recordLead.id, expert)}
          consults={consults}
          followups={followups}
          setFollowups={setFollowups}
          onDelete={(id) => {
            const at = leads.findIndex((x) => x.id === id);
            const l = leads[at];
            setRecordId(null);
            setLeads((prev) => prev.filter((x) => x.id !== id));
            showToast(`Deleted ${recordLead.name}`, () => { setLeads((prev) => restoreLead(prev, l, at)); dismissToast(); });
          }}
          view={recordView}
          setView={setRecordView}
        />
        {pendingStage && (
          <StageExtraModal
            pending={pendingStage}
            count={1}
            onCancel={() => setPendingStage(null)}
            onConfirm={(extra) => {
              updateLead(pendingStage.ids[0], { stage: pendingStage.stage, prevStage: "Won", ...extra });
              showToast(`${recordLead.name} moved to ${pendingStage.stage}`);
              setPendingStage(null);
              setRecordId(null);
            }}
          />
        )}
      </>
    );

  const kpi = (label, value, sub, first) => (
    <div className={first ? "" : "md:border-l border-line md:pl-5"}>
      <div className="text-small leading-4 text-ink-4">{label}</div>
      <div className="mt-1.5 text-h1 leading-none font-medium tracking-[-0.02em] tabular-nums">{value}</div>
      <div className="mt-2 text-small leading-4 text-ink-4 tabular-nums">{sub}</div>
    </div>
  );

  return (
    <div className="h-[calc(100dvh-48px)] md:h-[100dvh] overflow-y-auto">
      <div className="px-5 md:px-8 pt-8 md:pt-10 pb-16">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-h1 font-medium tracking-[-0.01em]">
            Paid customers <span className="text-title-sm font-normal text-ink-4 tabular-nums">{customers.length}</span>
          </h1>
          {SELL_EXPERTS && <PrimaryButton onClick={() => onSell(null, null)} className="inline-flex items-center gap-1.5"><Plus className="h-3.5 w-3.5" /> Sell a service</PrimaryButton>}
        </div>

        <div className="mt-6 flex items-center gap-5 border-b border-line overflow-x-auto">
          {CUSTOMER_TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`relative h-9 shrink-0 flex items-center gap-1.5 text-body transition-colors duration-150 ${tab === t.id ? "text-ink font-medium" : "text-ink-4 hover:text-ink"}`}>
              {t.label}
              <span className="text-caption text-ink-4 font-normal tabular-nums">{counts[t.id]}</span>
              {tab === t.id && <span className="absolute -bottom-px left-0 right-0 h-[1.5px] bg-ink rounded-full" />}
            </button>
          ))}
        </div>

        <div className={`mt-7 grid grid-cols-2 ${SELL_EXPERTS ? "md:grid-cols-4" : "md:grid-cols-3"} gap-y-5`}>
          {kpi("Customer revenue", fmtMoneyShort(revenue), `${customers.length} customers, all time`, true)}
          {SELL_EXPERTS && kpi("Expert sessions sold", soldSessions.length, `${allSessions.length - soldSessions.length} more included in packages`)}
          {SELL_EXPERTS && kpi("Expert revenue", fmtMoneyShort(expertRevenue), `${revenue ? ((expertRevenue / revenue) * 100).toFixed(1) : 0}% of customer revenue`)}
          {!SELL_EXPERTS && kpi("Average per customer", fmtMoneyShort(customers.length ? revenue / customers.length : 0), "all deals added up")}
          {SELL_EXPERTS
            ? kpi("Renewal rate", `${Math.round(renewalRate)}%`, `${renewedN} of ${renewedN + endedN} plans that reached the end`)
            : kpi("Repeat customers", `${customers.length ? Math.round((customers.filter((c) => c.deals > 1).length / customers.length) * 100) : 0}%`, `${customers.filter((c) => c.deals > 1).length} of ${customers.length} booked again or extended`)}
        </div>

        {SELL_EXPERTS && <div className="mt-9 flex items-center gap-x-4 gap-y-2 flex-wrap text-small text-ink-4">
          {EXPERTS.map((e) => (
            <span key={e.id} className="inline-flex items-center gap-1.5"><span className="h-4 w-4 rounded-full border border-line-strong text-micro font-semibold flex items-center justify-center text-ink-4">{e.id}</span>{e.short}</span>
          ))}
          <span className="inline-flex items-center gap-1.5 ml-2"><span className="h-2.5 w-2.5 rounded-full bg-teal-600" /> used or booked</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border border-line-strong" /> not yet</span>
        </div>}
        {/* Phones: one card per customer */}
        {!rows.length && <div className="lg:hidden py-16 text-center text-body text-ink-4">No customers match these filters</div>}
        <ul className="lg:hidden mt-3 divide-y divide-line-subtle border-y border-line-subtle" aria-label="Paid customers">
          {rows.map((l) => {
            const I = info[l.id];
            return (
              <li key={l.id}>
                <button onClick={() => { setRecordTab(null); setRecordId(l.id); }} className="w-full py-3 flex items-start gap-3 text-left">
                  <Avatar name={l.name} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-3">
                      <span className="font-medium text-ink truncate">{l.name}</span>
                      <span className="ml-auto shrink-0 text-body tabular-nums text-ink">{fmtINR(I.paid)}</span>
                    </span>
                    <span className="block text-small text-ink-4 truncate">{babyAge(l, now) ? `Baby ${babyAge(l, now)}` : "Baby born"} · {[l.package, l.shiftType].filter(Boolean).join(" · ") || "No plan"}</span>
                    <span className="mt-1.5 block"><PlanProgress plan={I.plan} compact /></span>
                    {I.next && <span className="mt-1 block text-small text-ink-3 truncate">Next: {EXPERT[I.next.expert].short} · {fmtSessionWhen(I.next.at, now)}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="hidden lg:block mt-3 overflow-x-auto">
          <table className={`w-full ${SELL_EXPERTS ? "min-w-[1080px]" : "min-w-[868px]"} text-body border-separate border-spacing-0`}>
            <thead>
              <tr className="text-small leading-4 text-ink-4">
                {[["Customer", "w-[220px]"], ["Care plan", "w-[210px]"], ...(SELL_EXPERTS ? [["Experts", "w-[150px]"], ["Next session", "w-[190px]"]] : []), ["Suggested next", "w-[210px]"], ["Paid", "text-right w-[110px]"], ["", "w-[118px]"]].map(([h, c]) => (
                  <th key={h || "actions"} className={`h-9 font-medium text-left border-b border-line ${c}`}>{h || <span className="sr-only">Actions</span>}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((l, ri) => {
                const I = info[l.id];
                const sameAsAbove = ri > 0 && I.sugg && info[rows[ri - 1].id]?.sugg?.label === I.sugg.label;
                return (
                  <tr key={l.id} tabIndex={0} onClick={() => { setRecordTab(null); setRecordId(l.id); }} onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") { setRecordTab(null); setRecordId(l.id); } }} className="group cursor-pointer hover:bg-surface-subtle transition-colors duration-150">
                    <td className="h-[62px] border-b border-line-subtle pr-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={l.name} />
                        <div className="min-w-0">
                          <div className="font-medium truncate">{l.name}</div>
                          <div className="text-small text-ink-4 tabular-nums truncate">{babyAge(l, now) ? `Baby ${babyAge(l, now)}` : "Baby born"}{l.babies > 1 ? " · twins" : ""}</div>
                        </div>
                      </div>
                    </td>
                    <td className="border-b border-line-subtle pr-4">
                      <div className="text-body truncate">{[l.package, l.shiftType].filter(Boolean).join(" · ") || "—"}</div>
                      <div className="mt-1"><PlanProgress plan={I.plan} compact /></div>
                    </td>
                    {SELL_EXPERTS && (
                      <>
                        <td className="border-b border-line-subtle">
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            {EXPERTS.map((e) => <ExpertDot key={e.id} expertId={e.id} lead={l} />)}
                          </div>
                        </td>
                        <td className="border-b border-line-subtle pr-3">
                          {I.next ? (
                            <>
                              <div className="truncate">{EXPERT[I.next.expert].short}</div>
                              <div className="text-small text-ink-4 tabular-nums">{fmtSessionWhen(I.next.at, now)}</div>
                            </>
                          ) : <span className="text-ink-faint">—</span>}
                        </td>
                      </>
                    )}
                    <td className="border-b border-line-subtle pr-3" onClick={(e) => e.stopPropagation()}>
                      <SuggestionChip s={I.sugg} quiet={sameAsAbove} onClick={() => (SELL_EXPERTS ? onSell(l.id, I.sugg?.expert) : (setRecordTab(null), setRecordId(l.id)))} />
                    </td>
                    <td className="border-b border-line-subtle text-right tabular-nums">{fmtINR(I.paid)}</td>
                    <td className="border-b border-line-subtle" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-0.5 opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                        <button title="WhatsApp" aria-label={`WhatsApp ${l.name}`} onClick={() => { setRecordTab("whatsapp"); setRecordId(l.id); }} className="h-7 w-7 rounded-md flex items-center justify-center text-ink-3 hover:bg-white hover:text-emerald-700 hover:shadow-ring-line"><WhatsAppIcon className="h-3.5 w-3.5" /></button>
                        {SELL_EXPERTS && <button onClick={() => onSell(l.id, I.sugg?.expert)} className="h-7 rounded-md px-2 text-small text-ink-2 hover:bg-white hover:shadow-ring-line">Sell</button>}
                        <button title="Open record" aria-label={`Open ${l.name}`} onClick={() => { setRecordTab(null); setRecordId(l.id); }} className="h-7 w-7 rounded-md flex items-center justify-center text-ink-3 hover:bg-white hover:text-ink hover:shadow-ring-line"><ArrowRight className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <div className="py-16 text-center text-body text-ink-4">No customers match these filters</div>}
        </div>

      </div>
    </div>
  );
}

/* ==========================================================================
   App
   ========================================================================== */

export default function CradlewellCRM() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [unsaved, setUnsaved] = useState(0);
  const load = useCallback(() => {
    setError(null);
    // Changes a previous visit couldn't save (offline, or the session ran out)
    // are sent first, so the data loaded afterwards already includes them.
    restoreStash();
    retryStash()
      .catch(() => {})
      .then(() => loadCRM())
      .then((d) => {
        Object.assign(SEED_TIMELINES, d.seededTimelines);
        setData(d);
      })
      .catch((e) => setError(e.message || "Could not load the CRM"));
  }, []);
  useEffect(load, [load]);
  // Kept changes are retried when the connection returns and every 30 s
  useEffect(() => {
    setSaveStatusHandler(setUnsaved);
    const retry = () => retryStash().catch(() => {});
    window.addEventListener("online", retry);
    const t = setInterval(() => navigator.onLine && retry(), 30000);
    return () => {
      window.removeEventListener("online", retry);
      clearInterval(t);
      setSaveStatusHandler(null);
    };
  }, []);
  // Don't lose queued writes when the tab closes
  useEffect(() => {
    const warn = (e) => {
      if (!hasPending()) return;
      flush();
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  if (error)
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-ink" style={{ fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }}>
        <div className="text-center">
          <div className="text-body-lg font-medium">Couldn&apos;t load the CRM</div>
          <div className="mt-1 text-body text-ink-4">{error}</div>
          <button onClick={load} className={`mt-4 ${btn("primary", "md")}`}>Try again</button>
        </div>
      </div>
    );
  if (!data)
    return (
      <div className="min-h-screen flex items-center justify-center bg-white" style={{ fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }}>
        <div className="flex items-center gap-2 text-body text-ink-4">
          <span className="h-6 w-6 rounded-md text-white text-small font-semibold flex items-center justify-center" style={{ backgroundColor: ACCENT }}>C</span>
          Loading your leads…
        </div>
      </div>
    );
  return (
    <>
      <CRMApp initial={data} />
      {unsaved > 0 && (
        <div role="status" className="fixed bottom-4 left-4 z-[80] flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-body text-amber-900 shadow-sm">
          <span>
            {unsaved} change{unsaved > 1 ? "s" : ""} not saved yet · kept on this device
          </span>
          <button onClick={() => retryStash().catch(() => {})} className="font-medium underline underline-offset-2">
            Try now
          </button>
        </div>
      )}
    </>
  );
}

const telHref = (phone) => `tel:${String(phone || "").replace(/[^\d+]/g, "")}`;
const waHref = (phone, text) => {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};
const openCall = (phone) => { if (phone) window.location.href = telHref(phone); };
const openWhatsApp = (phone, text) => { if (phone) window.open(waHref(phone, text), "_blank", "noopener"); };

// Keep in step with SECTIONS in src/app/crm/[section]/page.tsx
const CRM_SECTIONS = ["my-day", "leads", "customers", "pipeline", "consultations", "follow-ups", "reports", "inbox", "settings"];
// Sections whose address differs from their id (Paid customers -> /paid-customers)
const SECTION_SLUG = { customers: "paid-customers" };
const sectionPath = (id) => (id === "my-day" ? "/crm" : `/crm/${SECTION_SLUG[id] || id}`);
// The section in the address: /leads or /crm/leads, or an old #leads link.
// Older addresses (/customers) still open their section.
const sectionFromUrl = () => {
  const toId = (s) => Object.keys(SECTION_SLUG).find((id) => SECTION_SLUG[id] === s) || s;
  const hash = toId(decodeURIComponent(window.location.hash.slice(1)));
  const seg = toId(window.location.pathname.replace(/\/+$/, "").split("/").pop());
  const id = CRM_SECTIONS.includes(hash) ? hash : seg;
  return CRM_SECTIONS.includes(id) ? id : "my-day";
};

function CRMApp({ initial }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // 30s clock: enough for "waiting 4m" / "starts in 10 min", and keeps hundreds of
    // real leads from re-rendering every second.
    const t = setInterval(() => setNow(new Date()), 30000);
    const onFocus = () => setNow(new Date());
    window.addEventListener("focus", onFocus);
    return () => { clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, []);

  // The open section lives in the address (crm.cradlewell.com/follow-ups, or
  // /crm/follow-ups elsewhere), so a refresh or a shared link opens the same
  // section instead of going back to My day. Old #follow-ups links still work.
  const [activeNav, setActiveNav] = useState(() => (typeof window === "undefined" ? "my-day" : sectionFromUrl()));
  useEffect(() => {
    const path = crmPath(sectionPath(activeNav));
    if (window.location.pathname !== path || window.location.hash) window.history.replaceState(window.history.state, "", `${path}${window.location.search}`);
  }, [activeNav]);
  useEffect(() => {
    const onNav = () => setActiveNav(sectionFromUrl());
    window.addEventListener("hashchange", onNav);
    window.addEventListener("popstate", onNav);
    return () => { window.removeEventListener("hashchange", onNav); window.removeEventListener("popstate", onNav); };
  }, []);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerLead, setDrawerLead] = useState(null);
  const [rowMenu, setRowMenu] = useState(null); // { id, kind: "snooze" | "done" }
  // Close an open row menu (Snooze, Done, outcome) on any press outside it or its own button
  useEffect(() => {
    if (!rowMenu) return;
    const down = (e) => {
      if (e.target.closest?.("[data-row-menu]")) return;
      const row = document.querySelector(`[data-row="${CSS.escape(String(rowMenu.id))}"]`);
      if (row && row.contains(e.target) && e.target.closest("button")) return; // the row's own buttons toggle or act themselves
      setRowMenu(null);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [rowMenu]);
  const [toast, setToast] = useState(null);
  const [toastRaised, setToastRaised] = useState(false);
  const toastTimer = useRef(null);
  const [leads, setLeads] = useState(() => initial.leads.map((l) => (l.stage === "Won" && !l.customerSince ? asCustomer(l, l.stageSince || l.createdAt) : l)));
  // Rule: the moment a lead is Won (paid) it becomes a customer — same record, history kept
  useEffect(() => {
    if (leads.some((l) => l.stage === "Won" && !l.customerSince)) setLeads((ls) => ls.map((l) => (l.stage === "Won" && !l.customerSince ? asCustomer(l) : l)));
  }, [leads]);
  // Every shown ID uses the one format (CW-C-0001), whatever the care stage
  useEffect(() => {
    const wrong = (l) => l.customerNo && l.customerId !== customerId(l.customerNo);
    if (leads.some(wrong)) setLeads((ls) => ls.map((l) => (wrong(l) ? { ...l, customerId: customerId(l.customerNo) } : l)));
  }, [leads]);
  const [timelines, setTimelines] = useState(() => initial.timelines || {});
  LIVE.timelines = timelines;
  const prevStages = useRef(null);
  useEffect(() => {
    const prev = prevStages.current;
    prevStages.current = Object.fromEntries(leads.map((l) => [l.id, l.stage]));
    if (!prev) return;
    const changed = leads.filter((l) => prev[l.id] && prev[l.id] !== l.stage && !isRemote(l) && (!l.stageSince || Date.now() - l.stageSince > 2000));
    if (changed.length) {
      const ids = new Set(changed.map((l) => l.id));
      setLeads((ls) => ls.map((l) => (ids.has(l.id) ? { ...l, stageSince: new Date() } : l)));
    }
  }, [leads]);
  // WhatsApp inbox: stored messages from /api/crm/whatsapp, loaded once and then
  // topped up with only what's new (every 3 s on the Inbox, every 15 s
  // elsewhere for the menu count and sound). Paused while the tab is hidden.
  const [wa, setWa] = useState(EMPTY_WA);
  const waCursor = useRef(null);
  const waLoading = useRef(false);
  const waSeen = useRef(new Set());
  const lastWaPoll = useRef(0);
  const loadWa = useCallback(async () => {
    if (waLoading.current) return;
    waLoading.current = true;
    lastWaPoll.current = Date.now();
    try {
      const since = waCursor.current ? `?since=${encodeURIComponent(waCursor.current)}` : "";
      const res = await fetch(`/api/crm/whatsapp${since}`, { cache: "no-store" });
      if (res.status === 401) return void (window.location.href = crmPath("/crm/login"));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      // A customer message we haven't seen yet (not on the first load) plays the receive sound
      const fresh = (j.messages || []).filter((m) => m.direction === "inbound" && !waSeen.current.has(m.id));
      for (const m of j.messages || []) waSeen.current.add(m.id);
      if (waCursor.current && fresh.length) playChatSound("received");
      waCursor.current = j.cursor || waCursor.current;
      setWa((s) => mergeWa(s, j));
    } catch {
      setWa((s) => ({ ...s, error: true }));
    } finally {
      waLoading.current = false;
    }
  }, []);
  useEffect(() => {
    loadWa();
    // Keeps checking while the tab is in the background (every 15 s; browsers may slow a hidden
    // tab to about once a minute), so new messages still chime and show in the tab title
    const t = setInterval(() => { if (!document.hidden || Date.now() - lastWaPoll.current >= 15000) loadWa(); }, activeNav === "inbox" ? 3000 : 15000);
    const onVisible = () => { if (!document.hidden) loadWa(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [activeNav, loadWa]);
  // Drops a deleted chat's messages here too (they're already gone from the database)
  const deleteWaChat = useCallback((phone) => setWa((s) => ({ ...s, messages: new Map([...s.messages].filter(([, m]) => waKey(m.wa_phone) !== waKey(phone))) })), []);
  const addWaMessage = useCallback((row) => row && setWa((s) => mergeWa(s, { messages: [row], canSend: s.canSend, sendBlockedReason: s.sendBlockedReason })), []);
  // Read times for chats from numbers with no lead (saved for the team like settings)
  const [inboxReads, setInboxReads] = useState(() => initial.inboxReads || {});
  const markContactRead = useCallback((phone) => {
    setInboxReads((cur) => {
      const cutoff = Date.now() - RECENT_MS; // older chats never count as unread, so their times can go
      const next = Object.fromEntries(Object.entries(cur).filter(([, at]) => Date.parse(at) > cutoff));
      next[phone] = new Date().toISOString();
      return next;
    });
  }, []);
  const chats = useMemo(() => buildChats({ wa, leads, now, contactReads: inboxReads }), [wa, leads, now, inboxReads]);
  const [recordRequest, setRecordRequest] = useState(null);
  const [leadsFilterRequest, setLeadsFilterRequest] = useState(null);
  const [leadsViewRequest, setLeadsViewRequest] = useState(null);
  const [activeViewId, setActiveViewId] = useState(null);
  const [customViews, setCustomViews] = useState(() => (initial.views || []).map((v) => ({ ...v, icon: ListFilter })));
  const [newViewOpen, setNewViewOpen] = useState(false);
  const [inboxResetKey, setInboxResetKey] = useState(0);
  const [inboxOpenRequest, setInboxOpenRequest] = useState(null); // { id: chat id, key }
  const [newLeadRequest, setNewLeadRequest] = useState(null);
  const leadsStateRef = useRef({ tab: "all", filters: {}, viewId: null });
  const [settingsPageRequest, setSettingsPageRequest] = useState(null);
  const [settings, setSettings] = useState(() => {
    const def = buildSettings();
    const saved = initial.settings;
    if (!saved) return def;
    // Saved settings lose their icon components when stored; take them back from the defaults
    const iconOf = Object.fromEntries(def.fields.map((f) => [f.id, f.icon]));
    return { ...def, ...saved, fields: (saved.fields || def.fields).map((f) => ({ ...f, icon: iconOf[f.id] || Hash })) };
  });
  // Settings that other pages read live: stuck limits (Pipeline) and lost reasons (lost picker)
  useEffect(() => {
    Object.keys(STUCK_LIMITS).forEach((k) => delete STUCK_LIMITS[k]);
    settings.stages.forEach((st) => { if (st.stuck != null && st.name) STUCK_LIMITS[st.name] = st.stuck; });
    const names = settings.lostReasons.map((r) => r.name.trim()).filter(Boolean);
    if (names.length) LOST_REASONS.splice(0, LOST_REASONS.length, ...names);
  }, [settings.stages, settings.lostReasons]);
  // Quick replies ("/" in WhatsApp boxes) follow Settings → Quick replies
  useEffect(() => {
    if (Array.isArray(settings.quickReplies)) QUICK_REPLIES.splice(0, QUICK_REPLIES.length, ...settings.quickReplies.map((r) => ({ ...r })));
  }, [settings.quickReplies]);
  // Expert prices, modes and package inclusions (Settings → Packages and services)
  settings.experts.forEach(({ id, single, pack4, pack8, home, video, included }) => Object.assign(EXPERT_CFG[id], { single, pack4, pack8, home, video, included }));
  const expertsKey = JSON.stringify(settings.experts);
  const [sell, setSell] = useState(null); // { leadId, expert }
  const openSell = (leadId, expert) => setSell({ leadId: leadId || null, expert: expert || null });
  const sellService = ({ leadId, expert, pack, mode, price, when, sendLink }) => {
    const lead = leads.find((l) => l.id === leadId);
    const per = Math.round(price / pack);
    const sessions = Array.from({ length: pack }, (_, i) => ({ id: uid(), expert, at: new Date(when.getTime() + i * 7 * DAY), status: "Booked", mode, price: per, paid: price === 0, pack: pack > 1 ? pack : null }));
    setLeads((ls) => ls.map((l) => (l.id === leadId ? { ...l, sessions: [...(l.sessions || []), ...sessions] } : l)));
    const evs = [{ id: uid(), type: "service", by: ME, at: new Date(), expert, pack, mode, price, when, sendLink }];
    if (sendLink) evs.unshift({ id: uid(), type: "payment", status: "sent", amount: price, by: ME, at: new Date(Date.now() + 1000), note: `${EXPERT[expert].name}${pack > 1 ? ` · pack of ${pack}` : ""}` });
    setTimelines((t) => ({ ...t, [leadId]: [...evs, ...(t[leadId] || buildTimeline(lead))] }));
    if (price > 0)
      setFollowups((fs) => [
        { id: `fu-s${Date.now()}`, leadId, type: "Payment", action: `Collect payment · ${EXPERT[expert].name}${pack > 1 ? ` pack of ${pack}` : ""} · ${fmtINR(price)}`, due: workHours(roundQuarter(new Date(Date.now() + (sendLink ? 24 : 2) * 3600000))), owner: lead.owner || ME, status: "open", auto: "Service sold", sakhiStatus: null, summary: null, createdAt: new Date() },
        ...fs,
      ]);
    setSell(null);
    showToast(`Sold ${EXPERT[expert].name.toLowerCase()}${pack > 1 ? ` pack of ${pack}` : ""} to ${lead.name}${sendLink ? " · payment link sent" : ""}`);
  };
  const unreadChats = chats.filter((c) => c.unread).length; // the Inbox badge, same as its Unread filter
  // "(2) Cradlewell CRM" in the browser tab, so unread chats show while working in other tabs
  const baseTitle = useRef(null);
  useEffect(() => {
    baseTitle.current ??= document.title.replace(/^(d+) /, "");
    document.title = unreadChats ? `(${unreadChats}) ${baseTitle.current}` : baseTitle.current;
  }, [unreadChats]);
  const [followups, setFollowups] = useState(() => initial.followups);
  // Won, Lost and Deferred settle the lead's open tasks wherever the stage was
  // changed from (record, list, pipeline, bulk edit), so it's watched here.
  const stageSeen = useRef(null);
  useEffect(() => {
    const before = stageSeen.current;
    stageSeen.current = new Map(leads.map((l) => [l.id, { key: stageKey(l), stage: l.stage }]));
    if (!before) return;
    const moved = leads.filter((l) => before.has(l.id) && before.get(l.id).key !== stageKey(l) && !isRemote(l));
    if (moved.length) setFollowups((fs) => settleTasks(fs, moved, new Map([...before].map(([id, v]) => [id, v.stage]))));
  }, [leads]);
  const [consults, setConsults] = useState(() => initial.consults);
  // Follow-up dates set on a lead (Snooze / Set follow-up on Leads and the lead
  // record) become real tasks, so they show in Follow-ups and My day.
  const fuDateSeen = useRef(null);
  const fuDatePending = useRef(new Set());
  useEffect(() => {
    const before = fuDateSeen.current;
    fuDateSeen.current = new Map(leads.map((l) => [l.id, l.nextFollowUp instanceof Date ? l.nextFollowUp.getTime() : null]));
    if (!before) return;
    leads.forEach((l) => {
      const t = l.nextFollowUp instanceof Date ? l.nextFollowUp.getTime() : null;
      if (t && before.has(l.id) && before.get(l.id) !== t && !isRemote(l)) fuDatePending.current.add(l.id);
    });
  }, [leads]);
  // Bookings close booking tasks, full payment closes payment tasks, a part
  // payment keeps one payment follow-up. Runs after changes settle; idempotent.
  useEffect(() => {
    const t = setTimeout(() => {
      const ids = new Set(fuDatePending.current);
      fuDatePending.current.clear();
      const now2 = new Date();
      setFollowups((fs) => {
        let out = reconcileTasks(fs, leads, consults, now2);
        if (ids.size) out = followUpDatesToTasks(out, leads.filter((l) => ids.has(l.id)), consults, now2);
        return out;
      });
    }, 600);
    return () => clearTimeout(t);
  }, [leads, followups, consults]);
  // Booking from a stage change (Leads, Pipeline, lead record) — same shape as the Consultations page
  const bookConsult = (b) => setConsults((cs) => [...cs, { id: uid(), duration: 30, status: "scheduled", bookedAt: new Date(), ...b }]);

  /* ---------- Saving: every change to leads / follow-ups / consults / timelines / settings is diffed and queued ---------- */
  const saved = useRef({ leads, followups, consults, timelines, settings, customViews, inboxReads });
  const deletedLeads = useRef(new Map()); // id → the lead object as it was when deleted
  const remoteGone = useRef(new Set()); // "coll:id" a refresh removed because it was deleted elsewhere
  useEffect(() => {
    const prev = saved.current;
    const ops = [];
    if (prev.leads !== leads) ops.push(...diffById(prev.leads, leads, "leads", (l) => uiLeadToDb(l, { packageValue, serviceDays }), { patch: leadPatch }));
    if (prev.followups !== followups) ops.push(...diffById(prev.followups, followups, "followups", (f) => (f.leadId ? uiFollowupToDb(f) : null)));
    if (prev.consults !== consults)
      ops.push(...diffById(prev.consults, consults, "consults", (c) => (c.leadId ? { lead_id: c.leadId, data: pack(c) } : null)));
    if (prev.timelines !== timelines) ops.push(...diffTimelines(prev.timelines, timelines, new Set(leads.map((l) => l.id))));
    if (prev.settings !== settings) ops.push({ coll: "settings", op: "upsert", id: "settings", row: { data: pack(settings) } });
    if (prev.customViews !== customViews) ops.push({ coll: "settings", op: "upsert", id: "views", row: { data: pack(customViews) } });
    if (prev.inboxReads !== inboxReads) ops.push({ coll: "settings", op: "upsert", id: "inbox-reads", row: { data: inboxReads } });
    saved.current = { leads, followups, consults, timelines, settings, customViews, inboxReads };
    // Leads must exist before rows that point at them; deletes go last
    const order = { leads: 0, followups: 1, consults: 1, timelines: 1, settings: 2 };
    ops.sort((a, b) => (a.op === "delete") - (b.op === "delete") || order[a.coll] - order[b.coll]);
    // A lead delete is held until the Undo toast has gone, because the server
    // cascades it to the lead's follow-ups, consultations, history and payments.
    // Undo cancels it, and a lead put back unchanged needs no write at all.
    const out = [];
    for (const o of ops) {
      if (o.op === "delete" && remoteGone.current.delete(`${o.coll}:${o.id}`)) continue; // removed by a refresh, not by this tab
      if (o.coll === "leads" && o.op === "delete") {
        deletedLeads.current.set(o.id, prev.leads.find((l) => l.id === o.id));
        enqueueLater(o, LEAD_DELETE_DELAY);
        continue;
      }
      if (o.coll === "leads" && o.op === "upsert" && deletedLeads.current.has(o.id)) {
        const was = deletedLeads.current.get(o.id);
        deletedLeads.current.delete(o.id);
        if (cancelLater("leads", o.id) && leads.find((l) => l.id === o.id) === was) continue;
      }
      out.push(o);
    }
    if (out.length) enqueue(out);
  }, [leads, followups, consults, timelines, settings, customViews, inboxReads]);

  // Pick up new website/WhatsApp leads and other people's edits without a
  // reload: when the tab is opened again after a minute away, and every 3
  // minutes while it's visible. Anything this tab is still saving keeps its
  // local version; the rest takes the server's.
  const lastRefresh = useRef(Date.now());
  const [refreshState, setRefreshState] = useState(() => ({ updatedAt: new Date(), error: false }));
  const refreshNow = useRef(null);
  useEffect(() => {
    let busy = false;
    const refresh = async (force = false) => {
      if (busy || (document.hidden && !force)) return;
      busy = true;
      const since = Date.now();
      try {
        const d = await loadCRM({ quiet: true });
        lastRefresh.current = Date.now();
        Object.assign(SEED_TIMELINES, d.seededTimelines);
        const take = (coll) => (id) => !isBusy(coll, id, since);
        const gone = (coll) => (id) => remoteGone.current.add(`${coll}:${id}`);
        const fresh = d.leads.map((l) => (l.stage === "Won" && !l.customerSince ? asCustomer(l, l.stageSince || l.createdAt) : l));
        setLeads((cur) => mergeRemote(cur, fresh, take("leads"), gone("leads")));
        setFollowups((cur) => mergeRemote(cur, d.followups, take("followups"), gone("followups")));
        setConsults((cur) => mergeRemote(cur, d.consults, take("consults"), gone("consults")));
        setTimelines((cur) => mergeRemoteMap(cur, d.timelines, take("timelines")));
        setRefreshState({ updatedAt: new Date(), error: false });
      } catch {
        // offline or signed out: the next attempt picks it up. My day says it's showing older data.
        setRefreshState((st) => ({ ...st, error: true }));
      } finally {
        busy = false;
      }
    };
    refreshNow.current = refresh;
    const onFocus = () => {
      if (Date.now() - lastRefresh.current > 60000) refresh();
    };
    const onVisible = () => {
      if (!document.hidden) onFocus();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    const t = setInterval(refresh, 3 * 60000);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(t);
    };
  }, []);

  // My day inputs: this month's revenue, and the stale-stage limits from Settings → Pipeline stages
  const minuteKey = Math.floor(now / 60000);
  const revenue = useMemo(() => {
    const p = istParts(now);
    const monthStart = istAt(p.y, p.mo, 1).getTime();
    let amount = 0;
    leads.forEach((l) => {
      // Money received on deals closed this month (a customer can have several: trial, month, extension)
      (l.wonDeals || []).forEach((d) => { if (d.at && d.at.getTime() >= monthStart) amount += d.paid || 0; });
      if (l.lastWin && new Date(l.lastWin.at).getTime() >= monthStart) amount += l.lastWin.paid || 0;
    });
    return { amount, target: Number(settings.revenueTarget) || 500000, month: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "short" }).format(now) };
  }, [leads, settings.revenueTarget, minuteKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const mydayRules = useMemo(
    () => ({ stuckDays: Object.fromEntries(settings.stages.filter((st) => st.stuck != null && st.name).map((st) => [st.name, Number(st.stuck)])) }),
    [settings.stages],
  );
  if (REPORT_INPUT.leads !== leads || REPORT_INPUT.consults !== consults || REPORT_INPUT.timelines !== timelines)
    Object.assign(REPORT_INPUT, { leads, consults, timelines, version: REPORT_INPUT.version + 1 });
  const consultsToday = consults.filter((c) => dayDiff(c.start, now) === 0).length;
  const leadIndex = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);
  const fuOverdue = followups.filter((f) => taskVisible(f, leadIndex.get(f.leadId)) && f.due < now).length;

  const showToast = useCallback((message, undo) => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, undo });
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  const dismissToast = () => {
    clearTimeout(toastTimer.current);
    setToast(null);
  };
  useEffect(() => { setSaveErrorHandler((msg) => showToast(msg)); }, [showToast]);
  // Adopt the customer number the database gave a new lead (it can differ if a website lead arrived meanwhile)
  useEffect(() => {
    setAssignedHandler((assigned) =>
      setLeads((ls) => (ls.some((l) => assigned[l.id] && assigned[l.id] !== l.customerNo)
        ? ls.map((l) => (assigned[l.id] && assigned[l.id] !== l.customerNo ? { ...l, customerNo: assigned[l.id], customerId: customerId(assigned[l.id]) } : l))
        : ls)));
    return () => setAssignedHandler(null);
  }, []);

  // My day: customer opportunities backed by data only (a care plan ending soon)
  const [customersTabRequest] = useState(null);
  const opportunities = useMemo(() => {
    const t = Date.now();
    return leads
      .filter((l) => l.stage === "Won")
      .map((lead) => ({ lead, plan: carePlan(lead, t), sugg: suggestFor(lead, t) }))
      .filter((o) => o.plan && o.plan.status !== "completed" && o.sugg?.kind === "renew")
      .sort((a, b) => a.plan.left - b.plan.left)
      .slice(0, 6);
  }, [leads, minuteKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const openLeadRecord = (id) => {
    setRecordRequest({ id, key: Date.now() });
    setActiveNav("leads");
  };
  // Stage changes My day hands to the existing forms: lost reason, booking, payment (Won)
  const [pendingStage, setPendingStage] = useState(null); // { id, stage }
  const applyStage = (id, stage, extra = {}) => {
    const l = leads.find((x) => x.id === id);
    if (!l) return;
    if (stage === "Won" && extra.dealValue) recordWin(id, extra);
    if (stage === "Consult booked" && extra.consult) bookConsult(extra.consult);
    if (l.stage !== stage)
      setTimelines((t) => ({ ...t, [id]: [{ id: uid(), type: "stage", from: l.stage, to: stage, by: ME, at: new Date(), extra: stageEventExtra(stage, extra) }, ...(t[id] || buildTimeline(l))] }));
    setLeads((ls) => ls.map((x) => (x.id === id ? { ...x, ...stagePatch(x, stage, extra) } : x)));
    showToast(stage === "Won" ? `${l.name} is now in Paid customers` : extra.consult ? `Consult booked for ${l.name} · ${fmtDay(extra.consult.start)}, ${fmtTime(extra.consult.start)}` : `Moved ${l.name} to ${stage}`);
  };
  const [consultRequest, setConsultRequest] = useState(null);
  const openConsult = (id, mode) => {
    setConsultRequest({ id, mode, key: Date.now() });
    setActiveNav("consultations");
  };

  // Keyboard: Ctrl/Cmd+K palette, Esc closes (My day handles its own queue keys)
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if (e.key === "Escape") {
        if (rowMenu) return setRowMenu(null);
        setPaletteOpen(false);
        setDrawerLead(null);
        setSidebarOpen(false);
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Saved views: live counts (recomputed each minute or when leads/chats change)
  const minuteTick = Math.floor(now / 60000);
  const viewCtx = useMemo(() => savedViewCtx(leads, chats, Date.now()), [leads, chats, minuteTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const allViews = [...BUILTIN_VIEWS, ...customViews];
  const viewRowMatch = useCallback(
    // Custom views put their filters into the Leads filter chips, so the row check only adds the built-in base
    (v, l) => (v.custom ? !v.base || BUILTIN_VIEW[v.base].match(l, viewCtx) : v.match(l, viewCtx)),
    [viewCtx]
  );
  const openView = (v) => {
    setActiveViewId(v ? v.id : null);
    setLeadsViewRequest({ view: v, key: Date.now() });
    setActiveNav("leads");
  };
  // Leads keep 10 digits even for a foreign number; its chat has the full one
  const chatIdFor = (phone) => chats.find((c) => digits(c.id) === digits(phone))?.id;
  // My day's WhatsApp button: open the customer's chat in the inbox to reply there.
  // No chat with them yet (they never wrote in): WhatsApp opens as before.
  const openChat = (phone) => {
    const id = chatIdFor(phone);
    if (!id) return openWhatsApp(phone);
    setInboxOpenRequest({ id, key: Date.now() });
    setActiveNav("inbox");
  };
  const navigate = (id) => {
    if (id === "inbox") { setInboxResetKey(Date.now()); setInboxOpenRequest(null); }
    if (id === "leads") openView(null);
    else setActiveNav(id);
  };
  const deleteView = (v) => {
    setCustomViews((vs) => vs.filter((x) => x.id !== v.id));
    if (activeViewId === v.id) openView(null);
    showToast(`Deleted view "${v.label}"`, () => {
      setCustomViews((vs) => [...vs, v]);
      dismissToast();
    });
  };

  const navSections = [
    {
      title: "Workspace",
      items: [
        { id: "my-day", label: "My day", icon: Home },
        { id: "inbox", label: "Inbox", icon: MessageSquare, badge: { text: unreadChats ? String(unreadChats) : "", tone: "red" } },
        { id: "leads", label: "Leads", icon: Users, badge: { text: String(openLeadsTotal(leads)), tone: "muted" } },
        { id: "customers", label: "Paid customers", icon: HeartHandshake, badge: { text: String(leads.filter((l) => l.stage === "Won").length), tone: "muted" } },
        { id: "pipeline", label: "Pipeline", icon: Kanban },
        { id: "consultations", label: "Consultations", icon: CalendarDays, badge: { text: consultsToday ? `${consultsToday} today` : "", tone: "muted" } },
        { id: "follow-ups", label: "Follow-ups", icon: ListChecks, badge: { text: fuOverdue ? `${fuOverdue} overdue` : "", tone: "red" } },
        { id: "reports", label: "Reports", icon: BarChart3 },
      ],
    },
  ];

  const allNavItems = [...navSections.flatMap((s) => s.items), { id: "settings", label: "Settings", icon: Settings }];
  const activeItem = allNavItems.find((i) => i.id === activeNav);

  const paletteLeads = leads;

  return (
    <div
      className="min-h-screen bg-white text-ink text-body-lg leading-5 antialiased"
      style={{ fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif", fontFeatureSettings: '"cv11", "ss01"' }}
    >
      <style>{`
        /* Browser surfaces themed from the palette */
        ::selection { background: #F2D9E3; color: #1F1F1F; }
        :focus-visible { outline: 2px solid #B4436C; outline-offset: 2px; }
        input:focus-visible, textarea:focus-visible, select:focus-visible { outline-offset: 0; }
        /* Phones: 16px fields so iOS Safari does not zoom in on focus */
        @media (max-width: 767px) { input:not([type="checkbox"]):not([type="radio"]), textarea, select { font-size: 16px; } }
        input[type="checkbox"] { accent-color: #1F1F1F; width: 14px; height: 14px; cursor: pointer; }
        * { scrollbar-width: thin; scrollbar-color: #D6D3CD transparent; }
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap');
        :root {
          /* Colour tokens: R G B channels, used through Tailwind (text-ink, border-line, bg-surface-hover…) */
          --cw-ink: 31 31 31; --cw-ink-2: 58 58 58; --cw-ink-3: 92 92 92; --cw-ink-4: 112 112 112; --cw-ink-placeholder: 138 134 128; --cw-ink-faint: 201 198 192;
          --cw-line-subtle: 243 242 239; --cw-line: 238 237 234; --cw-line-control: 230 228 223; --cw-line-strong: 217 214 208; --cw-line-heavy: 201 198 192;
          --cw-surface-subtle: 250 250 248; --cw-surface-hover: 244 243 240; --cw-surface-active: 241 239 234; --cw-surface-sidebar: 247 246 243;
          --cw-brand: 180 67 108; --cw-brand-strong: 138 46 82; --cw-brand-tint: 251 244 247; --cw-brand-line: 235 201 215;
        }
        :root { --duration-stagger: 40ms; --duration-micro: 80ms; --duration-quick: 150ms; --duration-fast: 250ms; --duration-medium: 350ms; --duration-slow: 400ms; --duration-very-slow: 500ms; --ease-smooth-out: cubic-bezier(0.22, 1, 0.36, 1); --ease-in-out: ease-in-out; --ease-out: ease-out; --ease-bounce: cubic-bezier(0.34, 1.36, 0.64, 1); --distance-micro: 4px; --distance-base: 8px; --scale-large: 0.96; --blur-small: 2px; --blur-medium: 3px; }
        @keyframes cwToastIn { from { opacity: 0; transform: translateY(var(--distance-base)); } to { opacity: 1; transform: translateY(0); } }
        .cw-toast { animation: cwToastIn var(--duration-fast) var(--ease-smooth-out); }
        @keyframes cwModalIn { from { opacity: 0; transform: scale(var(--scale-large)); } to { opacity: 1; transform: none; } }
        .cw-modal { animation: cwModalIn var(--duration-fast) var(--ease-smooth-out); }
        @keyframes cwCardIn { from { opacity: 0; transform: translateY(var(--distance-base)); } to { opacity: 1; transform: none; } }
        .cw-card-in { animation: cwCardIn var(--duration-slow) var(--ease-smooth-out) backwards; }
        @keyframes cwPhIn { from { opacity: 0; transform: scaleY(0.6); } to { opacity: 1; transform: none; } }
        .cw-ph { animation: cwPhIn var(--duration-fast) var(--ease-smooth-out); transform-origin: top; }
        @keyframes cwRowIn { from { opacity: 0; transform: translateY(var(--distance-base)); } to { opacity: 1; transform: none; } }
        .cw-row-in { animation: cwRowIn var(--duration-fast) var(--ease-smooth-out) backwards; }
        @keyframes cwFadeDown { from { opacity: 0; transform: translateY(var(--distance-base)); filter: blur(var(--blur-medium)); } to { opacity: 1; transform: none; filter: none; } }
        @keyframes cwRise { from { opacity: 0; transform: translateY(var(--distance-base)); filter: blur(var(--blur-small)); } to { opacity: 1; transform: none; filter: none; } }
        .cw-rise { animation: cwRise var(--duration-slow) var(--ease-smooth-out) backwards; }
        @keyframes cwAvatarIn { from { opacity: 0; transform: scale(var(--scale-large)); } to { opacity: 1; transform: none; } }
        .cw-avatar-in { animation: cwAvatarIn var(--duration-slow) var(--ease-smooth-out) backwards; }
        @keyframes cwFieldIn { from { opacity: 0; transform: translateY(var(--distance-micro)); } to { opacity: 1; transform: none; } }
        .cw-field-in { animation: cwFieldIn var(--duration-fast) var(--ease-in-out) backwards; }
        .cw-fade-in { animation: cwFadeDown var(--duration-fast) var(--ease-smooth-out) backwards; }
        @keyframes cwPing { 0% { transform: scale(1); opacity: 0.55; } 80%, 100% { transform: scale(2.6); opacity: 0; } }
        .cw-ping { animation: cwPing 1.8s cubic-bezier(0, 0, 0.2, 1) infinite; }
        @keyframes cwRollUpIn { from { transform: translateY(var(--distance-micro)); opacity: 0; filter: blur(var(--blur-small)); } to { transform: none; opacity: 1; filter: none; } }
        @keyframes cwRollUpOut { from { transform: none; opacity: 1; filter: none; } to { transform: translateY(calc(-1 * var(--distance-micro))); opacity: 0; filter: blur(var(--blur-small)); } }
        @keyframes cwRollDownIn { from { transform: translateY(calc(-1 * var(--distance-micro))); opacity: 0; filter: blur(var(--blur-small)); } to { transform: none; opacity: 1; filter: none; } }
        @keyframes cwRollDownOut { from { transform: none; opacity: 1; filter: none; } to { transform: translateY(var(--distance-micro)); opacity: 0; filter: blur(var(--blur-small)); } }
        .cw-roll-up-in { animation: cwRollUpIn var(--duration-quick) var(--ease-in-out) both; }
        .cw-roll-up-out { animation: cwRollUpOut var(--duration-quick) var(--ease-in-out) both; }
        .cw-roll-down-in { animation: cwRollDownIn var(--duration-quick) var(--ease-in-out) both; }
        .cw-roll-down-out { animation: cwRollDownOut var(--duration-quick) var(--ease-in-out) both; }
        @keyframes cwPop { from { opacity: 0; transform: scale(0.3); } to { opacity: 1; transform: none; } }
        .cw-pop { animation: cwPop var(--duration-very-slow) var(--ease-bounce) both; transform-box: fill-box; transform-origin: center; }
        @keyframes cwFade { from { opacity: 0; } to { opacity: 1; } }
        .cw-fade { animation: cwFade var(--duration-very-slow) var(--ease-out) both; }
        @keyframes cwDraw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
        .cw-draw { stroke-dasharray: 1; animation: cwDraw var(--duration-very-slow) var(--ease-smooth-out) both; }
        @keyframes cwGrow { from { transform: scaleY(0); } to { transform: none; } }
        .cw-grow { animation: cwGrow var(--duration-very-slow) var(--ease-smooth-out) both; transform-box: fill-box; transform-origin: bottom; }
        @keyframes cwBarGrow { from { transform: scaleX(0); } to { transform: none; } }
        .cw-bar-grow { animation: cwBarGrow var(--duration-very-slow) var(--ease-smooth-out) both; }
        @keyframes cwTick { from { opacity: 0; transform: scaleY(0.4); } to { opacity: 1; transform: none; } }
        .cw-tick { animation: cwTick var(--duration-fast) var(--ease-smooth-out) both; }
        @keyframes cwSheet { from { opacity: 0; transform: translateY(var(--distance-base)) scale(var(--scale-large)); } to { opacity: 1; transform: none; } }
        .cw-sheet { animation: cwSheet var(--duration-slow) var(--ease-smooth-out) both; }
        .cw-backdrop { animation: cwFade var(--duration-fast) var(--ease-smooth-out) both; }
        @media (prefers-reduced-motion: reduce) { .cw-rise, .cw-avatar-in, .cw-field-in, .cw-row-in, .cw-fade-in, .cw-card-in, .cw-ph, .cw-pop, .cw-fade, .cw-draw, .cw-grow, .cw-bar-grow, .cw-tick, .cw-sheet, .cw-backdrop, .cw-ping, .cw-toast, .cw-modal, .cw-roll-up-in, .cw-roll-up-out, .cw-roll-down-in, .cw-roll-down-out { animation: none; } }
      `}</style>

      <Sidebar
        sections={navSections}
        activeNav={activeNav === "leads" && activeViewId ? `view:${activeViewId}` : activeNav}
        setActiveNav={navigate}
        onSearch={() => setPaletteOpen(true)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="md:pl-[260px]">
        {/* Mobile top bar */}
        <div className="md:hidden sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-white/90 backdrop-blur px-3 h-12">
          <button onClick={() => setSidebarOpen(true)} className="h-9 w-9 rounded-md flex items-center justify-center hover:bg-surface-hover" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-body font-medium">{activeItem?.label}</span>
          <button onClick={() => setPaletteOpen(true)} className="ml-auto h-9 w-9 rounded-md flex items-center justify-center hover:bg-surface-hover" aria-label="Search">
            <Search className="h-4 w-4" />
          </button>
        </div>

        <main id="main" tabIndex={-1} className="outline-none">
          {activeNav === "my-day" ? (
            <MyDay
              now={now}
              leads={leads}
              followups={followups}
              consults={consults}
              timelines={timelines}
              rules={mydayRules}
              revenue={revenue}
              dataStatus={{ ...refreshState, onRetry: () => refreshNow.current?.(true) }}
              opportunities={opportunities}
              setFollowups={setFollowups}
              setLeads={setLeads}
              setTimelines={setTimelines}
              showToast={showToast}
              onOpenLead={openLeadRecord}
              onOpenConsult={openConsult}
              onOpenChat={openChat}
              onOpenNewLeads={() => { setLeadsFilterRequest({ filters: { received: ["Today"] }, key: Date.now() }); setActiveNav("leads"); }}
              onRequestStage={(id, stage) => setPendingStage({ id, stage })}
              onEditTarget={() => { setSettingsPageRequest({ page: "targets", key: Date.now() }); setActiveNav("settings"); }}
            />
          ) : activeNav === "customers" ? (
            <CustomersPage
              leads={leads}
              setLeads={setLeads}
              now={now}
              showToast={showToast}
              dismissToast={dismissToast}
              timelines={timelines}
              setTimelines={setTimelines}
              onSell={openSell}
              expertsKey={expertsKey}
              tabRequest={customersTabRequest}
              consults={consults}
              followups={followups}
              setFollowups={setFollowups}
            />
          ) : activeNav === "settings" ? (
            <SettingsPage settings={settings} setSettings={setSettings} showToast={showToast} leads={leads} pageRequest={settingsPageRequest} />
          ) : activeNav === "reports" ? (
            <ReportsPage
              followups={followups}
              onOpenLeads={(stage) => {
                if (stage === "Won") return setActiveNav("customers");
                setLeadsFilterRequest({ filters: { stage: [stage] }, key: Date.now() });
                setActiveNav("leads");
              }}
            />
          ) : activeNav === "pipeline" ? (
            <PipelinePage
              leads={leads}
              setLeads={setLeads}
              consults={consults}
              now={now}
              showToast={showToast}
              dismissToast={dismissToast}
              setTimelines={setTimelines}
              onOpenRecord={(id) => {
                setRecordRequest({ id, key: Date.now() });
                setActiveNav("leads");
              }}
              onAddLead={() => { setNewLeadRequest(Date.now()); setActiveNav("leads"); }}
              onOpenTable={() => navigate("leads")}
              onBookConsult={bookConsult}
            />
          ) : activeNav === "consultations" ? (
            <ConsultationsPage
              consults={consults}
              setConsults={setConsults}
              leads={leads}
              setLeads={setLeads}
              now={now}
              showToast={showToast}
              dismissToast={dismissToast}
              timelines={timelines}
              setTimelines={setTimelines}
              setFollowups={setFollowups}
              request={consultRequest}
              onOpenRecord={(id) => {
                setRecordRequest({ id, key: Date.now() });
                setActiveNav("leads");
              }}
            />
          ) : activeNav === "follow-ups" ? (
            <FollowUpsPage
              followups={followups}
              setFollowups={setFollowups}
              leads={leads}
              setLeads={setLeads}
              now={now}
              showToast={showToast}
              dismissToast={dismissToast}
              setTimelines={setTimelines}
              setToastRaised={setToastRaised}
              onOpenRecord={(id) => {
                setRecordRequest({ id, key: Date.now() });
                setActiveNav("leads");
              }}
            />
          ) : activeNav === "inbox" ? (
            <InboxPage
              chats={chats}
              wa={wa}
              onContactRead={markContactRead}
              onSent={addWaMessage}
              onReload={loadWa}
              onChatDeleted={deleteWaChat}
              leads={leads}
              setLeads={setLeads}
              setFollowups={setFollowups}
              now={now}
              showToast={showToast}
              dismissToast={dismissToast}
              timelines={timelines}
              setTimelines={setTimelines}
              resetKey={inboxResetKey}
              openRequest={inboxOpenRequest}
              onOpenRecord={(id) => {
                setRecordRequest({ id, key: Date.now(), back: { nav: "inbox", label: "Inbox" } });
                setActiveNav("leads");
              }}
            />
          ) : activeNav === "leads" ? (
            <LeadsPage
              onBookConsult={bookConsult}
              onReturn={(nav, lead) => {
                if (nav === "inbox") setInboxOpenRequest({ id: chatIdFor(lead.phone) || digits(lead.phone), key: Date.now() });
                setActiveNav(nav);
              }}
              leads={leads}
              setLeads={setLeads}
              now={now}
              showToast={showToast}
              dismissToast={dismissToast}
              setToastRaised={setToastRaised}
              timelines={timelines}
              setTimelines={setTimelines}
              recordRequest={recordRequest}
              filterRequest={leadsFilterRequest}
              viewRequest={leadsViewRequest}
              viewRowMatch={viewRowMatch}
              onViewChange={setActiveViewId}
              onStateChange={(st) => (leadsStateRef.current = st)}
              onSell={openSell}
              newLeadRequest={newLeadRequest}
              consults={consults}
              followups={followups}
              setFollowups={setFollowups}
            />
          ) : (
            <PlaceholderPage item={activeItem} />
          )}
        </main>
      </div>

      {sell && (
        <SellServiceModal
          customers={leads.filter((l) => l.stage === "Won")}
          initial={sell}
          now={now}
          onClose={() => setSell(null)}
          onSave={sellService}
        />
      )}
      {newViewOpen && (
        <NewViewModal
          state={leadsStateRef.current}
          customViews={customViews}
          onClose={() => setNewViewOpen(false)}
          onSave={(label, base) => {
            const st = leadsStateRef.current;
            const v = { id: `cv-${Date.now()}`, label, custom: true, tab: st.tab, filters: st.filters, base, icon: ListFilter };
            setCustomViews((vs) => [...vs, v]);
            setNewViewOpen(false);
            openView(v);
            showToast(`Saved view "${label}"`);
          }}
        />
      )}
      <LeadDrawer lead={drawerLead} onClose={() => setDrawerLead(null)} onToast={showToast} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        leads={paletteLeads}
        onSelect={(l) => {
          setPaletteOpen(false);
          openLeadRecord(l.id);
        }}
      />
      {pendingStage && (
        <StageExtraModal
          pending={{ ids: [pendingStage.id], stage: pendingStage.stage }}
          count={1}
          lead={leads.find((l) => l.id === pendingStage.id)}
          consults={consults}
          onCancel={() => setPendingStage(null)}
          onConfirm={(extra) => {
            applyStage(pendingStage.id, pendingStage.stage, extra);
            setPendingStage(null);
          }}
        />
      )}
      <Toast toast={toast} onClose={dismissToast} raised={toastRaised} />
    </div>
  );
}
