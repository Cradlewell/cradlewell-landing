// Plain constants and click helpers, so both server content and client buttons can import them.
// The number and opening message every enquiry button on the website uses. Change them here only.
export const WHATSAPP_NUMBER = "919363893639";
export const WHATSAPP_MESSAGE = "Hi";
// wa.me opens the WhatsApp app on phones and WhatsApp Web or the desktop app on computers
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;

type Tracker = (...args: unknown[]) => void;

// Records the click for GTM (a "whatsapp_click" custom event) and Meta. A click is not a lead: Meta gets
// "Contact", never "Lead", because the lead only exists once the customer's message reaches the CRM.
export function trackWhatsAppClick(location: string) {
  const w = window as unknown as { dataLayer?: object[]; fbq?: Tracker };
  const page = window.location.pathname;
  (w.dataLayer ??= []).push({ event: "whatsapp_click", cta_location: location, page_path: page });
  w.fbq?.("track", "Contact", { content_name: location, content_category: page });
}

// For buttons. Links use href={WHATSAPP_URL} with data-wa-location, tracked by WhatsAppButton.
export function openWhatsApp(location: string) {
  trackWhatsAppClick(location);
  const tab = window.open(WHATSAPP_URL, "_blank");
  if (tab) tab.opener = null;
  else window.location.href = WHATSAPP_URL; // popup blocked (some in-app browsers): open it here instead
}
