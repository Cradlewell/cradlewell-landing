import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  crossSiteWrite,
  hasCrmRole,
  refreshSession,
  tokenExpired,
  tokenValid,
  type RefreshedSession,
} from "@/lib/session";
import { CRM_ORIGIN, SITE_HOSTS, isCrmHost } from "@/lib/crm-host";

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV !== "development",
  sameSite: "strict" as const,
  maxAge: 60 * 60 * 24 * 30,
  path: "/",
};

// Header carrying a just-refreshed access token to the API route for this one
// request (the browser only gets the new cookie with the response). The route
// verifies the token itself, so a client sending this header gains nothing.
const FRESH_TOKEN_HEADER = "x-cw-token";

// `pass` builds the response for a signed-in request: carry on as normal, or (on
// the CRM domain) rewrite to the CRM page.
type Pass = (init: { request: { headers: Headers } }) => NextResponse;

async function checkAuth(request: NextRequest, isApiRoute: boolean, loginPath: string, pass: Pass): Promise<NextResponse> {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(FRESH_TOKEN_HEADER);

  const deny = () =>
    isApiRoute
      ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      : NextResponse.redirect(new URL(loginPath, request.url));

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!accessToken && !refreshToken) return deny();

  let validToken: string | null = null;
  let newSession: RefreshedSession | null = null;

  if (accessToken && (await tokenValid(accessToken))) validToken = accessToken;

  // Otherwise try to refresh. Supabase issues the new token, so it is authentic
  // by construction; still confirm it is not already expired.
  if (!validToken && refreshToken) {
    newSession = await refreshSession(refreshToken);
    if (newSession && !tokenExpired(newSession.access_token)) validToken = newSession.access_token;
  }

  if (!validToken) return deny();

  if (!hasCrmRole(validToken)) {
    return isApiRoute
      ? NextResponse.json({ error: "Forbidden" }, { status: 403 })
      : NextResponse.redirect(new URL(loginPath, request.url));
  }

  if (newSession) requestHeaders.set(FRESH_TOKEN_HEADER, newSession.access_token);
  const res = pass({ request: { headers: requestHeaders } });
  if (newSession) {
    res.cookies.set(ACCESS_COOKIE, newSession.access_token, cookieOpts);
    res.cookies.set(REFRESH_COOKIE, newSession.refresh_token, cookieOpts);
  }
  return res;
}

const hostOf = (request: NextRequest) => (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(":")[0].toLowerCase();
const NO_INDEX = "noindex, nofollow";

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const host = hostOf(request);
  const isApi = pathname.startsWith("/api/crm");
  const isCrmPage = pathname === "/crm" || pathname.startsWith("/crm/");

  // CRM writes (including sign-in and sign-out) only from this site's own pages.
  if (isApi && crossSiteWrite(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // ---- crm.cradlewell.com: only the CRM, without the /crm prefix ----
  if (isCrmHost(host)) {
    // Old /crm addresses (bookmarks, links) -> the same page without the prefix
    if (isCrmPage) return NextResponse.redirect(new URL((pathname.slice(4) || "/") + search, request.url), 308);
    if (pathname === "/robots.txt") {
      return new NextResponse("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain", "x-robots-tag": NO_INDEX } });
    }
    if (isApi) {
      if (pathname.startsWith("/api/crm/auth")) return NextResponse.next();
      return checkAuth(request, true, "/login", (init) => NextResponse.next(init));
    }
    // Site files the CRM pages load (Next.js chunks, images, icons), and CSP reports
    if (pathname.startsWith("/_next/") || pathname === "/api/csp-report" || (/\.[a-z0-9]+$/i.test(pathname) && !/^\/(sitemap.*\.xml|llms\.txt)$/.test(pathname))) {
      return NextResponse.next();
    }
    // Every other address maps onto /crm: "/" -> /crm, "/login" -> /crm/login.
    // Website pages ("/blog", "/about") become /crm/blog etc., which don't exist: not found.
    const target = new URL("/crm" + (pathname === "/" ? "" : pathname) + search, request.url);
    const noIndex = (res: NextResponse) => (res.headers.set("x-robots-tag", NO_INDEX), res);
    if (pathname === "/login" || pathname.startsWith("/login/")) return noIndex(NextResponse.rewrite(target));
    return noIndex(await checkAuth(request, false, "/login", (init) => NextResponse.rewrite(target, init)));
  }

  // ---- www.cradlewell.com: the CRM has moved to its own domain ----
  if (SITE_HOSTS.includes(host) && isCrmPage) {
    return NextResponse.redirect(CRM_ORIGIN + (pathname.slice(4) || "/") + search, 308);
  }

  // Only /crm and /api/crm need anything more (the matcher runs this on every page)
  if (!isApi && !isCrmPage) return NextResponse.next();

  // Vercel previews and local development: the CRM stays at /crm
  const isPublic = pathname.startsWith("/crm/login") || pathname.startsWith("/api/crm/auth");
  if (isPublic) return NextResponse.next();

  return checkAuth(request, isApi, "/crm/login", (init) => NextResponse.next(init));
}

export const config = {
  // Every page, so crm.cradlewell.com can map its addresses; Next.js build files are skipped.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
