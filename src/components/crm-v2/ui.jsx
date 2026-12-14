"use client";
/* Small shared pieces of the CRM (buttons, menus, modals, formatting, activity text).
   Kept apart from CradlewellCRM.jsx so the pages in other files can use them without
   importing the main CRM file back (which made import loops). */
import React, { useState, useEffect, useRef, useLayoutEffect } from "react";
import { X, PhoneCall, CalendarCheck, IndianRupee, FileText, ArrowRightLeft, UserPlus, StickyNote, CalendarClock, Paperclip, HeartHandshake } from "lucide-react";

export const initials = (name) =>
  name.split(" ").map((p) => p[0]).join("").replace(".", "").slice(0, 2).toUpperCase();

export const fmtTime = (d) => {
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${ampm}`;
};

export const fmtDay = (d) =>
  `${d.toLocaleDateString("en-GB", { weekday: "short" })}, ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;

export function Avatar({ name, size = "sm" }) {
  const dims = size === "lg" ? "h-10 w-10 text-sm" : "h-6 w-6 text-micro";
  return (
    <div className={`${dims} shrink-0 rounded-full bg-surface-active text-ink-3 flex items-center justify-center font-medium tracking-wide`}>
      {initials(name)}
    </div>
  );
}

export function Kbd({ children }) {
  return (
    <kbd className="inline-flex min-w-[16px] h-4 items-center justify-center rounded border border-line-control bg-white px-1 font-sans text-micro text-ink-4 tabular-nums">
      {children}
    </kbd>
  );
}

// Simple WhatsApp-style glyph: speech bubble with a handset inside
// `plain` takes the text colour around it instead, for use on a solid green button
export function WhatsAppIcon({ className = "h-4 w-4", plain }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className} ${plain ? "" : "!text-wa"}`} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 20.5l1.3-4.1A8.5 8.5 0 1 1 8 19.6z" />
      <path d="M9.2 8.6c-.3.9 0 2.3 1.1 3.6 1.2 1.4 2.8 2.2 3.9 2l.9-1-1.6-1.1-.8.6c-.6-.3-1.4-1-1.8-1.7l.6-.8-1-1.7z" fill="currentColor" strokeWidth="0.6" />
    </svg>
  );
}

// Shows the word "WhatsApp" in WhatsApp green wherever it appears in a label
export const waText = (t) =>
  typeof t === "string" && t.includes("WhatsApp")
    ? t.split(/(WhatsApp)/).map((p, i) => (p === "WhatsApp" ? <span key={i} className="text-wa-strong">{p}</span> : p))
    : t;

/* Buttons: one recipe for every rectangular button.
   btn(variant, size) → class string. variant: primary | secondary | ghost | danger; size: sm (28px) | md (32px) | lg (36px) */
export const BTN_BASE = "inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed";
export const BTN_SIZE = { sm: "h-7 px-2.5 text-small", md: "h-8 px-3 text-body", lg: "h-9 px-3.5 text-body" };
export const BTN_VARIANT = {
  primary: "bg-brand text-white hover:bg-brand-strong",
  secondary: "border border-line-control bg-white text-ink hover:border-line-strong hover:bg-surface-subtle",
  ghost: "text-ink-3 hover:bg-surface-hover hover:text-ink",
  danger: "bg-red-700 text-white hover:bg-red-800",
};
export const btn = (variant = "secondary", size = "md") => `${BTN_BASE} ${BTN_SIZE[size]} ${BTN_VARIANT[variant]}`;

export function MenuItem({ onClick, hint, children }) {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-2 rounded-md px-2 h-8 text-body text-left text-ink transition-colors duration-150 hover:bg-surface-hover">
      <span className="flex-1 flex items-center gap-2">{children}</span>
      {hint && <Kbd>{hint}</Kbd>}
    </button>
  );
}

export const ME = "You";

export const fmtINR = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

// Menu anchored to an element with fixed positioning, so it is never clipped by scrolling containers.
export function FixedMenu({ anchor, onClose, width = 220, align = "left", children }) {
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

export const MenuSep = () => <div className="my-1 h-px bg-surface-active" />;

export function Modal({ title, onClose, children, width = 440 }) {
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

export const SecondaryButton = ({ children, className = "", ...props }) => (
  <button
    {...props}
    className={`${btn("secondary", "md")} ${className}`}
  >
    {children}
  </button>
);

export const PAYMENT_METHODS = ["UPI", "Bank transfer", "Cash", "Card", "Razorpay link"];

export function Field({ label, required, children, className = "" }) {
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

export const inputCls =
  "w-full h-9 rounded-md border border-line-control bg-white px-3 text-body text-ink outline-none transition-colors duration-150 placeholder:text-ink-placeholder focus:border-line-heavy";

export const uid = () => `e${Date.now()}${Math.random().toString(36).slice(2, 7)}`;

export const SEED_TIMELINES = {};

export function buildTimeline(l) {
  if (!SEED_TIMELINES[l.id]) SEED_TIMELINES[l.id] = [{ id: `created-${l.id}`, type: "created", by: ME, at: l.createdAt, source: l.source }];
  return SEED_TIMELINES[l.id];
}

// Activity rows without names: neutral type icon + bold event + grey preview + short time
export const ACT_ICON = {
  whatsapp: WhatsAppIcon, call: PhoneCall, consult: CalendarCheck, payment: IndianRupee, package: FileText, stage: ArrowRightLeft,
  created: UserPlus, note: StickyNote, followup: CalendarClock, file: Paperclip, service: HeartHandshake,
};

export const shortWhen = (d) => `${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}, ${fmtTime(d).replace(":00", "")}`;
export function describeEvent(ev) {
  const q = (t) => (t ? `“${t}”` : "");
  switch (ev.type) {
    case "whatsapp": {
      const msgs = ev.messages || [];
      const pdf = msgs.find((m) => m.kind === "pdf");
      if (pdf) return ["package", "Package sent", pdf.text];
      const last = msgs[msgs.length - 1];
      return ["whatsapp", last?.from === "lead" ? "WhatsApp received" : ev.by === "Claude" ? "WhatsApp sent through Claude" : "WhatsApp sent", q(last?.text)];
    }
    case "unread": return ["whatsapp", "WhatsApp received", ev.reason];
    case "call": return [ev.label === "Consult" ? "consult" : "call", ev.label === "Consult" ? "Consult done" : `Call${ev.duration ? ` · ${ev.duration} min` : ""}`, [ev.outcome, ev.notes].filter(Boolean).join(" · ")];
    case "payment": return ["payment", ev.status === "paid" ? "Payment received" : ev.status === "opened" ? "Payment link opened" : "Payment link sent", [ev.amount ? fmtINR(ev.amount) : null, ev.note].filter(Boolean).join(" · ")];
    case "stage": return [/Consult/.test(ev.to) ? "consult" : "stage", ev.to === "Consult booked" ? "Consult booked" : ev.to === "Consult done" ? "Consult done" : "Stage changed", ev.to === "Consult booked" && ev.when ? `for ${shortWhen(ev.when)}` : `${ev.from} → ${ev.to}${ev.extra ? ` · ${ev.extra}` : ""}`];
    case "created": return ["created", "Lead created", ev.source ? `from ${ev.source}` : ""];
    case "note": return ["note", ev.by === "Claude" ? "Note by Claude" : "Note added", ev.text];
    case "followup": return ["followup", ev.done ? (ev.by === "Claude" ? "Follow-up done by Claude" : "Follow-up done") : ev.snoozed ? "Follow-up moved" : ev.by === "Claude" ? "Follow-up set by Claude" : "Follow-up set", ev.done ? [ev.outcome, ev.action, ev.kind && ev.notes].filter(Boolean).join(" · ") : ev.when ? `${fmtDay(ev.when)}, ${fmtTime(ev.when)}${ev.action ? ` · ${ev.action}` : ""}` : ""];
    case "file": return ["file", "File added", ev.name];
    case "service": return ["service", "Service sold", `${EXPERT[ev.expert]?.name || ""}${ev.pack > 1 ? ` · pack of ${ev.pack}` : ""}`];
    case "edit": return ["stage", "Details updated", ev.text || ev.field || ""];
    default: return null;
  }
}

export function SToggle({ on, onChange, label }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!on);
      }}
      className={`relative h-5 w-8 shrink-0 rounded-full transition-colors duration-150 ${on ? "bg-brand" : "bg-line-strong"}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${on ? "translate-x-3" : "translate-x-0"}`} />
    </button>
  );
}

export const EXPERTS = [
  { id: "L", name: "Lactation consultant", short: "Lactation", person: "Kavya Menon, IBCLC" },
  { id: "Y", name: "Yoga", short: "Yoga", person: "Shruti Rao" },
  { id: "N", name: "Nutrition", short: "Nutrition", person: "Dr. Pooja Hegde" },
  { id: "M", name: "Mental health therapist", short: "Mental health", person: "Dr. Rhea Kapoor" },
  { id: "P", name: "Paediatrician", short: "Paediatrician", person: "Dr. Arjun Rao" },
];
export const EXPERT = Object.fromEntries(EXPERTS.map((e) => [e.id, e]));

// How to reach a lead on WhatsApp, and what to show as their number. Someone with a username may hide it.
export const chatOf = (l) => l?.phone || l?.waUserId || "";
