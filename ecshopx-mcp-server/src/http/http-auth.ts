import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

/**
 * 非空时，Streamable HTTP 的 /mcp 路由需携带匹配的 Bearer；/health、/healthz 不校验。
 * 未设置或空字符串表示不启用（兼容本机开发）。
 */
export function expectedMcpHttpToken(): string | null {
  const raw = process.env.ECX_MCP_HTTP_TOKEN;
  if (raw === undefined || raw === "") {
    return null;
  }
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

export function mcpRouteRequiresBearerAuth(): boolean {
  return expectedMcpHttpToken() !== null;
}

export function parseBearerToken(req: IncomingMessage): string | null {
  const auth = req.headers.authorization;
  if (auth === undefined || typeof auth !== "string") {
    return null;
  }
  const m = /^Bearer\s+(\S+)$/i.exec(auth.trim());
  return m ? m[1] ?? null : null;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function isAuthorizedMcpBearer(req: IncomingMessage): boolean {
  const expected = expectedMcpHttpToken();
  if (expected === null) {
    return true;
  }
  const got = parseBearerToken(req);
  if (got === null) {
    return false;
  }
  return timingSafeStringEqual(got, expected);
}
