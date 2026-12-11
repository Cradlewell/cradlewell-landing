"use client";

import { useState, type CSSProperties } from "react";
import MorphButton from "@/components/MorphButton";

// The reference stage: 800×600, the button at 585×109, a fake 2.2 s request on click.
export default function Demo() {
  const [loading, setLoading] = useState(false);
  const login = () => { setLoading(true); setTimeout(() => setLoading(false), 2200); };
  return (
    <main style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#EDE4FE" }}>
      <div style={{ width: 800, height: 600, display: "grid", placeItems: "center" }}>
        <div style={{ width: 585, fontSize: 20, fontFamily: "'Plus Jakarta Sans', Manrope, Inter, system-ui, sans-serif", "--mb-h": "109px" } as CSSProperties}>
          <MorphButton label="Log in" loading={loading} onClick={login} />
        </div>
      </div>
    </main>
  );
}
