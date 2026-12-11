import { notFound } from "next/navigation";
import Demo from "./Demo";

export const metadata = { title: "MorphButton demo", robots: { index: false } };

// Local development only: the live site has no demo page.
export default function MorphButtonDemoPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Demo />;
}
