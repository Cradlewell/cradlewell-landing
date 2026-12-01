import CradlewellCRM from "@/components/crm-v2/CradlewellCRM";

// Each CRM tab has its own address (/crm/leads, or crm.cradlewell.com/leads), so a
// refresh or a shared link opens that tab. It is the same CRM page; it reads the
// tab from the address. Keep in step with CRM_SECTIONS in CradlewellCRM.jsx.
const SECTIONS = ["leads", "customers", "pipeline", "consultations", "follow-ups", "reports", "inbox", "settings"];

export const dynamicParams = false; // any other address is "not found"
export function generateStaticParams() {
  return SECTIONS.map((section) => ({ section }));
}

export default function CRMSectionPage() {
  return <CradlewellCRM />;
}
