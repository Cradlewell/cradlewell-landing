"use client";
import { ModalProvider } from "@/components/ModalContext";
import LayoutClient from "@/components/LayoutClient";
import Footer from "@/components/Footer";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// Chat and the click effect (GSAP) aren't needed to show the page, so their
// code loads in its own file after the page is up instead of delaying it. The
// click effect waits for the first mouse move, touch, scroll or key press.
const FIRST_USE = ["pointermove", "touchstart", "scroll", "keydown"] as const;
const AIChatWidget = dynamic(() => import("@/components/AIChatWidget"), { ssr: false });
const MouseEffects = dynamic(() => import("@/components/MouseEffects"), { ssr: false });

// The public site's shell (header, footer, chat, booking modal). Used only by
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
    <ModalProvider>
      <LayoutClient />
      <main>{children}</main>
      <Footer />
      <AIChatWidget />
      {/* Site-wide click effect — fixed, click-through overlay */}
      <div style={{ position: "fixed", inset: 0, zIndex: 9999, pointerEvents: "none", overflow: "hidden" }}>
        {used && <MouseEffects interactionMode="sniper" color="#5F47FF" showLabel={false} />}
      </div>
    </ModalProvider>
  );
}
