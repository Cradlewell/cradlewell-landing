import Link from "next/link";
import Blogbutton from "@/components/Blogbutton";
import { SERVICE_LINKS } from "@/content/service-links";
import { BASE_URL } from "@/lib/seo";

type Props = {
  path: string;
  h1: string;
  answer: string; // the direct answer under the heading, 40 to 60 words
  faqTitle: string;
  faqs: { q: string; a: string }[];
  children: React.ReactNode;
  after?: React.ReactNode; // shown below the questions
};

const card: React.CSSProperties = {
  background: "#fff",
  border: "1px solid rgba(17,17,16,0.06)",
  borderRadius: 18,
  boxShadow: "var(--cw-shadow-xs)",
};

const sideHeading: React.CSSProperties = {
  fontFamily: "var(--font-lexend), system-ui, sans-serif",
  fontWeight: 700,
  fontSize: "1.05rem",
  color: "var(--cw-text-primary)",
  marginBottom: 8,
};

// The layout and structured data shared by the cost page and the service pages.
export default function ServicePage({ path, h1, answer, faqTitle, faqs, children, after }: Props) {
  const updated = SERVICE_LINKS.find((l) => l.path === path)!.updated;
  // The questions come from the same list as the visible ones, so they always match.
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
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
        { "@type": "ListItem", position: 2, name: h1, item: `${BASE_URL}${path}` },
      ],
    },
  ];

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
            {h1}
          </h1>
          <p style={{ color: "var(--cw-text-secondary)", fontSize: "1.1rem", lineHeight: 1.65, marginBottom: 16 }}>
            {answer}
          </p>
          <p style={{ color: "var(--cw-text-muted)", fontSize: "0.92rem", margin: 0 }}>
            Last updated{" "}
            <time dateTime={updated}>
              {new Date(updated).toLocaleDateString("en-IN", {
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
              {children}

              <h2>{faqTitle}</h2>
              {faqs.map((f) => (
                <div key={f.q}>
                  <h3>{f.q}</h3>
                  <p>{f.a}</p>
                </div>
              ))}
              {after}
            </article>
          </div>

          <div className="col-lg-4">
            <div className="sticky-top" style={{ top: 100 }}>
              <div style={{ ...card, padding: "28px 26px", marginBottom: 24 }}>
                <h2 style={sideHeading}>Not sure which package fits?</h2>
                <p style={{ color: "var(--cw-text-secondary)", fontSize: "0.92rem", lineHeight: 1.55, marginBottom: 18 }}>
                  Book a free consultation. We&apos;ll help you choose and confirm the full price before you book care.
                </p>
                <Blogbutton />
              </div>
              <nav aria-labelledby="more-care" style={{ ...card, padding: "28px 26px" }}>
                <h2 id="more-care" style={sideHeading}>More about care at home</h2>
                <ul className="list-unstyled" style={{ margin: 0 }}>
                  {SERVICE_LINKS.filter((l) => l.path !== path).map((l) => (
                    <li key={l.path}>
                      <Link href={l.path} style={{ display: "block", padding: "6px 0" }}>{l.label}</Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
