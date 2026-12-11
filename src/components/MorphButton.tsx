"use client";

import { useEffect, useRef, useState, type MouseEventHandler } from "react";
import { KICKS, settled, springStep, squash } from "./morph-spring";
import s from "./MorphButton.module.css";

type Phase = "idle" | "releasing" | "collapsing" | "wobbling" | "expanding";
// Timed phases → next phase. 150 ms lets the press colour release; 500 ms matches the CSS transitions.
const NEXT = { releasing: ["collapsing", 150], collapsing: ["wobbling", 500], expanding: ["idle", 500] } as const;

// A full-width button that collapses into a wobbling square while `loading`, then expands back.
export default function MorphButton({ label, loading, onClick, type = "button" }: {
  label: string;
  loading: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  type?: "button" | "submit";
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const shape = useRef<HTMLSpanElement>(null);
  const loadingNow = useRef(loading);
  useEffect(() => { loadingNow.current = loading; }, [loading]);

  if (loading && (phase === "idle" || phase === "expanding")) setPhase("releasing");

  useEffect(() => {
    if (phase === "releasing" || phase === "collapsing" || phase === "expanding") {
      const [next, ms] = NEXT[phase];
      const t = setTimeout(() => setPhase(next), ms);
      return () => clearTimeout(t);
    }
    if (phase !== "wobbling" || !shape.current) return;
    const el = shape.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches; // CSS pulses instead
    let st = { x: 0, v: 0 }, i = 0, restUntil = 0, last = performance.now(), raf = 0;
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const done = !loadingNow.current;
      const target = done || still ? 0 : KICKS[i];
      if (done || now >= restUntil) {
        st = springStep(st, target, dt);
        if (settled(st, target)) {
          if (done) { el.style.transform = ""; setPhase("expanding"); return; }
          if (target === 0) restUntil = now + 150 + Math.random() * 100;
          i = (i + 1) % KICKS.length;
        }
      }
      el.style.transform = `rotate(${st.x}deg) scale(${squash(st.x)})`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.style.transform = ""; };
  }, [phase]);

  const square = phase === "collapsing" || phase === "wobbling";
  const busy = loading || square || phase === "releasing";
  const cls = `${s.shape} ${square ? s.square : phase === "expanding" ? s.expanding : ""}`;
  return (
    // aria-label: the role="status" inside would otherwise leave the button without a name
    <button type={type} className={s.button} onClick={onClick} disabled={busy} aria-busy={busy} aria-label={busy ? "Logging in…" : label}>
      <span ref={shape} role="status" className={cls}>
        <span className={s.label} aria-hidden={busy}>{label}</span>
        {busy && <span className={s.srOnly}>Logging in…</span>}
      </span>
    </button>
  );
}
