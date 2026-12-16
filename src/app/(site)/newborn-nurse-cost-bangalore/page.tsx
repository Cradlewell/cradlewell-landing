import type { Metadata } from "next";
import Link from "next/link";
import Blogbutton from "@/components/Blogbutton";
import { COST_PAGE_PATH, COST_PAGE_UPDATED, DAY_MONTHLY, DAY_RATE, NIGHT_MONTHLY, NIGHT_RATE, TRIAL_PRICE } from "@/content/pricing";
import { BASE_URL, pageOpenGraph } from "@/lib/seo";

const URL = `${BASE_URL}${COST_PAGE_PATH}`;
const TITLE = "Newborn Nurse Cost in Bangalore: Monthly Prices | Cradlewell";
const DESCRIPTION = `A newborn nurse at home in Bangalore costs ${DAY_RATE} a day or ${NIGHT_RATE} a night with Cradlewell, including GST. Try 3 days for ${TRIAL_PRICE}.`;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: pageOpenGraph(COST_PAGE_PATH, { title: TITLE, description: DESCRIPTION }),
};

// Shown on the page and used for the FAQ structured data, so they always match.
const COST_FAQS = [
  {
    q: "How much does a night nurse for a newborn cost in Bangalore?",
    a: `Cradlewell's night care costs ${NIGHT_RATE} a night for a 9-hour shift. The 30-day package comes to ${NIGHT_MONTHLY}, including GST.`,
  },
  {
    q: "Can I try a nurse before booking a full month?",
    a: `Yes. A 3-day trial costs ${TRIAL_PRICE}, including GST. You choose either day or night shifts, and the price is the same.`,
  },
  {
    q: "Can I book a nurse for a single day?",
    a: "No. The shortest booking is the 3-day trial. After that, care is booked by the month.",
  },
  {
    q: "Do you offer 12-hour or 24-hour nurse care?",
    a: "No. We offer an 8-hour day shift and a 9-hour night shift only, with no extra hours.",
  },
  {
    q: "Do the prices include GST?",
    a: "Yes. The trial, day care and night care prices all include GST.",
  },
  {
    q: "Does the price cover twins?",
    a: "No. The monthly prices are for one baby. For twins, we give you a custom quote based on the staffing you need.",
  },
  {
    q: "Are there any extra charges?",
    a: "Your family provides the nurse's meals. If any charge applies for travel or festival days, we confirm it with you before you book.",
  },
];

const schema = [
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: COST_FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  },
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${BASE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Newborn nurse cost in Bangalore", item: URL },
    ],
  },
];

const card: React.CSSProperties = {
  background: "#fff",
  border: "1px solid rgba(17,17,16,0.06)",
  borderRadius: 18,
  boxShadow: "var(--cw-shadow-xs)",
};

export default function NewbornNurseCostPage() {
  return (
    <div style={{ background: "var(--cw-surface-page)" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />

      <section style={{ background: "#fff", borderBottom: "1px solid rgba(17,17,16,0.06)", padding: "64px 0 56px" }}>
        <div className="container" style={{ maxWidth: 820 }}>
          <h1 style={{
            fontFamily: "var(--font-lexend), system-ui, sans-serif",
            fontWeight: 700,
            letterSpacing: "-0.02em",
            color: "var(--cw-text-primary)",
            marginBottom: 16,
          }}>
            Newborn nurse cost in Bangalore
          </h1>
          <p style={{ color: "var(--cw-text-secondary)", fontSize: "1.1rem", lineHeight: 1.65, marginBottom: 16 }}>
            With Cradlewell, a newborn nurse at home in Bangalore costs {DAY_RATE} a day for an 8-hour shift
            or {NIGHT_RATE} a night for a 9-hour shift. A 30-day package comes to {DAY_MONTHLY} for days or{" "}
            {NIGHT_MONTHLY} for nights. You can start with a 3-day trial for {TRIAL_PRICE}, day or night. All prices
            include GST.
          </p>
          <p style={{ color: "var(--cw-text-muted)", fontSize: "0.92rem", margin: 0 }}>
            Last updated{" "}
            <time dateTime={COST_PAGE_UPDATED}>
              {new Date(COST_PAGE_UPDATED).toLocaleDateString("en-IN", {
                year: "numeric",
                month: "long",
                day: "numeric",
                timeZone: "Asia/Kolkata",
              })}
            </time>
          </p>
        </div>
      </section>

      <section className="container" style={{ paddingTop: 56, paddingBottom: 80 }}>
        <div className="row g-4">
          <div className="col-lg-8">
            <article className="blog-content" style={{ ...card, padding: "32px 28px" }}>
              <h2>Day care, night care and trial prices</h2>
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead>
                    <tr><th scope="col">Package</th><th scope="col">Shift</th><th scope="col">Price</th><th scope="col">Cost per shift</th></tr>
                  </thead>
                  <tbody>
                    <tr><th scope="row">3-day trial</th><td>Day or night</td><td>{TRIAL_PRICE}</td><td>About ₹3,333</td></tr>
                    <tr><th scope="row">Day care, 30 days</th><td>8 hours</td><td>{DAY_MONTHLY}</td><td>{DAY_RATE}</td></tr>
                    <tr><th scope="row">Night care, 30 days</th><td>9 hours</td><td>{NIGHT_MONTHLY}</td><td>{NIGHT_RATE}</td></tr>
                  </tbody>
                </table>
              </div>
              <p>All prices include GST. They are for one nurse caring for one baby and the mother.</p>

              <h2>What the price includes</h2>
              <ul>
                <li>Feeding help, burping and breastfeeding positions</li>
                <li>Nappy changes and hygiene</li>
                <li>Baby baths and massage</li>
                <li>Soothing and sleep support</li>
                <li>Bottle sterilisation</li>
                <li>Help with the mother&apos;s recovery after birth</li>
                <li>Watching over mother and baby, and telling you when a doctor is needed</li>
              </ul>

              <h2>What it doesn&apos;t include</h2>
              <ul>
                <li>Household cleaning, cooking or family laundry</li>
                <li>Looking after older children</li>
                <li>Caring for two babies on a one-baby package</li>
                <li>Paladai feeding (feeding with a small spouted cup)</li>
                <li>Prescribing medicine or diagnosing a condition</li>
              </ul>
              <p>
                Our nurses don&apos;t replace your doctor. In an emergency, call your doctor or go to the nearest
                hospital straight away.
              </p>

              <h2>Should you choose day or night care?</h2>
              <p>
                <strong>Day care</strong> suits you if you want help with baths, feeding and your own recovery.
                <br />
                <strong>Night care</strong> suits you if you most need sleep. The nurse looks after the baby
                overnight and tells you in the morning how the night went.
              </p>

              <h2>Questions about cost</h2>
              {COST_FAQS.map((f) => (
                <div key={f.q}>
                  <h3>{f.q}</h3>
                  <p>{f.a}</p>
                </div>
              ))}

              <p>
                Want to know more about the service? Read the <Link href="/#faq">common questions from parents</Link> or
                our guide to <Link href="/blog/best-postnatal-care-in-bangalore-certified-post-delivery-nurses">postnatal
                care at home in Bangalore</Link>.
              </p>
            </article>
          </div>

          <div className="col-lg-4">
            <div className="sticky-top" style={{ ...card, padding: "28px 26px", top: 100 }}>
              <h2 style={{
                fontFamily: "var(--font-lexend), system-ui, sans-serif",
                fontWeight: 700,
                fontSize: "1.05rem",
                color: "var(--cw-text-primary)",
                marginBottom: 8,
              }}>
                Not sure which package fits?
              </h2>
              <p style={{ color: "var(--cw-text-secondary)", fontSize: "0.92rem", lineHeight: 1.55, marginBottom: 18 }}>
                Book a free consultation. We&apos;ll help you choose and confirm the full price before you book care.
              </p>
              <Blogbutton />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
