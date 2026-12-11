// The Model Context Protocol, as much of it as a tools-only server needs: stateless JSON over
// POST, for clients on the July 2026 version and on the earlier "initialize" versions.
// Covered by tests/claude-tools.test.mjs.
import { createHash, timingSafeEqual } from "node:crypto";

const MODERN = "2026-07-28";
const LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26"];
const SERVER = { name: "cradlewell-crm", title: "Cradlewell CRM", version: "1.0.0" };

type Json = Record<string, unknown>;
export type McpReply = { status: number; body: Json | null };

export const MIN_KEY_LENGTH = 32;

// "Bearer <key>". Hashed first so both sides have one length and nothing leaks through timing.
export function keyMatches(header: string | null, key: string): boolean {
  const sha = (s: string) => createHash("sha256").update(s).digest();
  const given = /^Bearer\s+(\S+)\s*$/i.exec(header ?? "")?.[1];
  return !!given && key.length >= MIN_KEY_LENGTH && timingSafeEqual(sha(given), sha(key));
}

const isObject = (v: unknown): v is Json => !!v && typeof v === "object" && !Array.isArray(v);

export async function answer(
  msg: unknown,
  header: (name: string) => string | null,
  server: { tools: unknown[]; instructions: string; call: (name: string, args: Json) => Promise<Json> }
): Promise<McpReply> {
  const error = (status: number, code: number, message: string, data?: Json): McpReply => ({
    status,
    body: { jsonrpc: "2.0", id: isObject(msg) && (typeof msg.id === "string" || typeof msg.id === "number") ? msg.id : null, error: { code, message, ...(data ? { data } : {}) } },
  });
  if (!isObject(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return error(400, -32600, "Invalid request");
  if (msg.id === undefined) return { status: 202, body: null }; // a notification: nothing to answer

  const { method } = msg;
  const params = isObject(msg.params) ? msg.params : {};
  const meta = isObject(params._meta) ? params._meta : {};
  const asked = meta["io.modelcontextprotocol/protocolVersion"];
  const modern = asked !== undefined;
  if (modern) {
    if (asked !== MODERN) return error(400, -32022, "Unsupported protocol version", { supported: [MODERN, ...LEGACY], requested: asked });
    const name = header("mcp-name");
    if (header("mcp-protocol-version") !== MODERN || header("mcp-method") !== method || (method === "tools/call" && name !== params.name))
      return error(400, -32020, "The MCP headers don't match the request");
  }
  const ok = (result: Json): McpReply => ({
    status: 200,
    body: { jsonrpc: "2.0", id: msg.id, result: modern ? { resultType: "complete", ...result, _meta: { "io.modelcontextprotocol/serverInfo": SERVER } } : result },
  });
  const cache = modern ? { ttlMs: 300_000, cacheScope: "private" } : {};

  if (method === "initialize" && !modern) {
    const wanted = String(params.protocolVersion ?? "");
    return ok({ protocolVersion: LEGACY.includes(wanted) ? wanted : LEGACY[0], capabilities: { tools: {} }, serverInfo: SERVER, instructions: server.instructions });
  }
  if (method === "server/discover" && modern) return ok({ supportedVersions: [MODERN, ...LEGACY], capabilities: { tools: {} }, instructions: server.instructions, ...cache });
  if (method === "ping") return ok({});
  if (method === "tools/list") return ok({ tools: server.tools, ...cache });
  if (method === "tools/call") {
    if (typeof params.name !== "string" || !(server.tools as { name: string }[]).some((t) => t.name === params.name)) return error(modern ? 400 : 200, -32602, "Unknown tool");
    return ok(await server.call(params.name, isObject(params.arguments) ? params.arguments : {}));
  }
  return error(modern ? 404 : 200, -32601, "Method not found");
}
