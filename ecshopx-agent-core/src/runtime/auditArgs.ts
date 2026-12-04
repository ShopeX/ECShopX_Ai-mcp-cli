const SECRET_KEYS = new Set([
  "password",
  "passwd",
  "token",
  "access_token",
  "accesstoken",
  "refresh_token",
  "refreshtoken",
  "member_token",
  "membertoken",
  "member_access_token",
  "memberaccesstoken",
  "authorization",
  "secret",
  "api_key",
  "apikey",
  "confirm_token",
  "confirmtoken"
]);

function isSecretKey(key: string): boolean {
  return SECRET_KEYS.has(key.toLowerCase());
}

function redactForAudit(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined || typeof value !== "object") {
    return value;
  }
  if (depth >= 4) {
    return "[max-depth]";
  }
  if (seen.has(value)) {
    return "[circular]";
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.slice(0, 16).map((item) => redactForAudit(item, depth + 1, seen));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = isSecretKey(k) ? "[redacted]" : redactForAudit(v, depth + 1, seen);
  }
  return out;
}

/** One-line redacted summary of catalog input for AuditEvent.argsSummary (Phase 3). */
export function summarizeArgsForAudit(input: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(input)) {
    if (isSecretKey(k)) {
      parts.push(`${k}=[redacted]`);
      continue;
    }
    let s: string;
    if (v === null || v === undefined) {
      s = String(v);
    } else if (typeof v === "object") {
      try {
        s = JSON.stringify(redactForAudit(v, 0, new WeakSet()));
      } catch {
        s = "[unserializable]";
      }
      if (s.length > 160) {
        s = `${s.slice(0, 157)}...`;
      }
    } else {
      s = String(v);
      if (s.length > 160) {
        s = `${s.slice(0, 157)}...`;
      }
    }
    parts.push(`${k}=${s}`);
  }
  return parts.slice(0, 24).join("; ");
}
