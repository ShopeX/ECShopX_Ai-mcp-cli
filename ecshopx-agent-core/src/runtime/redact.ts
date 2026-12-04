const AUTH_PAYLOAD_TOOLS = new Set([
  "ecshopx_auth_login",
  "ecshopx_member_auth_login",
  "ecshopx_auth_refresh"
]);

const SENSITIVE_AUTH_KEYS = new Set([
  "token",
  "access_token",
  "accesstoken",
  "refresh_token",
  "refreshtoken",
  "member_token",
  "membertoken",
  "password"
]);

/**
 * Strip secrets from payloads before MCP structured content.
 * 注意：dry_run 返回的 `guard.confirm_token` 不在此脱敏，否则 Agent 无法执行第二步；审计侧见 `auditArgs.summarizeArgsForAudit`。
 */
export function redactStructuredApiPayload(toolKey: string, data: unknown): unknown {
  if (!AUTH_PAYLOAD_TOOLS.has(toolKey) || data === null || typeof data !== "object") {
    return data;
  }

  return cloneAndRedact(data, new WeakSet(), false);
}

function cloneAndRedact(value: unknown, seen: WeakSet<object>, insideGuard: boolean): unknown {
  if (value === null || value === undefined || typeof value !== "object") {
    return value;
  }
  if (seen.has(value)) {
    return "[circular]";
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => cloneAndRedact(item, seen, insideGuard));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (key === "guard" && val && typeof val === "object") {
      out[key] = cloneAndRedact(val, seen, true);
      continue;
    }
    if (!insideGuard && SENSITIVE_AUTH_KEYS.has(key.toLowerCase()) && typeof val === "string") {
      out[key] = "[redacted]";
      continue;
    }
    out[key] = cloneAndRedact(val, seen, insideGuard);
  }
  return out;
}
