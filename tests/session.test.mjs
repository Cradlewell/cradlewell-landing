// CRM sign-in checks: who gets past the middleware and the CRM API routes.
// Run with: npm test. Tokens are made here; nothing calls Supabase.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const SECRET = "test-jwt-secret";
process.env.SUPABASE_URL = "https://example.invalid";
process.env.SUPABASE_ANON_KEY = "anon";
process.env.SUPABASE_JWT_SECRET = SECRET;
// The last-resort network check must say "no", as Supabase would for a forged token
globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
const { tokenValid, hasCrmRole, crossSiteWrite } = await import("../src/lib/session.ts");

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(payload, secret = SECRET) {
  const head = b64({ alg: "HS256", typ: "JWT" });
  const body = b64(payload);
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
}
const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;

test("a correctly signed, unexpired CRM token is let in", async () => {
  const t = token({ exp: inAnHour(), app_metadata: { portal_role: "crm" } });
  assert.equal(await tokenValid(t), true);
  assert.equal(hasCrmRole(t), true);
});

test("a token signed with the wrong secret is refused", async () => {
  assert.equal(await tokenValid(token({ exp: inAnHour(), app_metadata: { portal_role: "admin" } }, "guessed")), false);
});

test("an expired or malformed token is refused", async () => {
  assert.equal(await tokenValid(token({ exp: Math.floor(Date.now() / 1000) - 60 })), false);
  assert.equal(await tokenValid("not-a-token"), false);
});

test("the role counts only from app_metadata: users can edit user_metadata themselves", () => {
  assert.equal(hasCrmRole(token({ exp: inAnHour(), user_metadata: { portal_role: "crm" } })), false);
  assert.equal(hasCrmRole(token({ exp: inAnHour(), app_metadata: { portal_role: "customer" } })), false);
});

test("writes from another site are refused", () => {
  const req = (method, headers) => new Request("https://crm.cradlewell.com/api/crm/v2", { method, headers: { "x-forwarded-host": "crm.cradlewell.com", ...headers } });
  const json = { "content-type": "application/json" };
  assert.equal(crossSiteWrite(req("POST", { origin: "https://crm.cradlewell.com", ...json })), false);
  assert.equal(crossSiteWrite(req("POST", { origin: "https://evil.example", ...json })), true);
  assert.equal(crossSiteWrite(req("POST", { origin: "https://blog.cradlewell.com", ...json })), true);
  // A plain form post can be sent cross-site without a preflight, so only JSON is accepted
  assert.equal(crossSiteWrite(req("POST", { origin: "https://crm.cradlewell.com", "content-type": "text/plain" })), true);
  assert.equal(crossSiteWrite(req("GET", { origin: "https://evil.example" })), false);
});

test("an old /crm address redirects on the same host, never to another site", async () => {
  const { withoutCrmPrefix } = await import("../src/lib/crm-host.ts");
  const go = (p) => withoutCrmPrefix(new URL("https://crm.cradlewell.com" + p)).href;
  assert.equal(go("/crm"), "https://crm.cradlewell.com/");
  assert.equal(go("/crm/login?next=1"), "https://crm.cradlewell.com/login?next=1");
  assert.equal(go("/crm//evil.example/login"), "https://crm.cradlewell.com/evil.example/login");
  assert.equal(go("/crm/%5C%5Cevil.example"), "https://crm.cradlewell.com/%5C%5Cevil.example");
});
