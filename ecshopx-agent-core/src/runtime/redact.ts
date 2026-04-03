/**
 * Strip secrets from payloads before MCP structured content.
 * 注意：dry_run 返回的 `guard.confirm_token` 不在此脱敏，否则 Agent 无法执行第二步；审计侧见 `auditArgs.summarizeArgsForAudit`。
 */
export function redactStructuredApiPayload(toolKey: string, data: unknown): unknown {
  if (toolKey !== "ecshopx_auth_login" || data === null || typeof data !== "object") {
    return data;
  }

  const clone = deepClone(data) as Record<string, unknown>;
  const inner = clone.data;
  if (inner && typeof inner === "object") {
    const d = inner as Record<string, unknown>;
    if ("token" in d) {
      d.token = "[redacted]";
    }
  }
  if ("token" in clone && typeof clone.token === "string") {
    clone.token = "[redacted]";
  }
  return clone;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
