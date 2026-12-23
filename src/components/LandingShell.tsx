"use client";
import LayoutClient from "@/components/LayoutClient";
import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// The click effect (GSAP) isn't needed to show the page, so its code loads in its
// own file after the page is up instead of delaying it. It waits for the first
// mouse move, touch, scroll or key press.
const FIRST_USE = ["pointermove", "touchstart", "scroll", "keydown"] as const;
const MouseEffects = dynamic(() => import("@/components/MouseEffects"), { ssr: false });

// The public site's shell (header, footer, WhatsApp button). Used only by
// the (site) layout, so the CRM never renders it.
export default function LandingShell({ children }: { children: React.ReactNode }) {
  const [used, setUsed] = useState(false);

  useEffect(() => {
    const done = new AbortController();
    const start = () => { setUsed(true); done.abort(); };
    FIRST_USE.forEach((e) => window.addEventListener(e, start, { passive: true, signal: done.signal }));
    return () => done.abort();
  }, []);

  return (
    <>
      <LayoutClient />
      <main>{children}</main>
      <Footer />
      <WhatsAppButton />
      {/* Site-wide click effect — fixed, click-through overlay */}
      <div style={{ position: "fixed", inset: 0, zIndex: 9999, pointerEvents: "none", overflow: "hidden" }}>
        {used && <MouseEffects interactionMode="sniper" color="#5F47FF" showLabel={false} />}
      </div>
    </>
  );
}
