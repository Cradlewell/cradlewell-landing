// Every main service page, in the order shown in the footer, the page sidebars
// and the sitemap. Kept apart from the page text so the footer stays small.
// public/llms.txt lists them too, so change it at the same time.
import { COST_PAGE_PATH, COST_PAGE_UPDATED } from "./pricing";

export const SERVICE_LINKS = [
  { path: COST_PAGE_PATH, label: "Newborn nurse cost", updated: COST_PAGE_UPDATED },
  { path: "/newborn-care-nurse-at-home-bangalore", label: "Newborn care nurse", updated: "2026-12-16" },
  { path: "/postnatal-care-at-home-bangalore", label: "Postnatal care", updated: "2026-12-16" },
  { path: "/night-nurse-for-newborn-bangalore", label: "Night nurse", updated: "2026-12-16" },
  { path: "/japa-maid-vs-nurse", label: "Japa maid vs nurse", updated: "2026-12-16" },
  { path: "/c-section-recovery-care-at-home-bangalore", label: "C-section recovery", updated: "2026-12-16" },
  { path: "/breastfeeding-support-at-home-bangalore", label: "Breastfeeding support", updated: "2026-12-16" },
];
