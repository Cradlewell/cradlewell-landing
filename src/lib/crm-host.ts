// The CRM is served on its own domain (crm.cradlewell.com), where its pages have
// no "/crm" prefix: "/" is the CRM and "/login" its sign-in page. Elsewhere (Vercel
// previews, local development) it stays at /crm. Shared by the middleware and the
// CRM's own pages, so both agree on the addresses.

export const CRM_ORIGIN = "https://crm.cradlewell.com";
// The public website: its /crm addresses move to CRM_ORIGIN
export const SITE_HOSTS = ["www.cradlewell.com", "cradlewell.com"];

// Any host starting with "crm." (crm.cradlewell.com, or crm.localhost when testing)
export const isCrmHost = (host: string | null | undefined) => /^crm\./i.test(String(host || ""));

// "/crm/login" -> "/login" on the CRM domain; unchanged anywhere else
export function crmPath(path: string): string {
  if (typeof window === "undefined" || !isCrmHost(window.location.hostname)) return path;
  return path.replace(/^\/crm(?=\/|\?|#|$)/, "") || "/";
}
