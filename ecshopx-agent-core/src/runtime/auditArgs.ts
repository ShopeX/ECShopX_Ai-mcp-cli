/** One-line redacted summary of catalog input for AuditEvent.argsSummary (Phase 3). */
export function summarizeArgsForAudit(input: Record<string, unknown>): string {
  const parts: string[] = [];
  const secretKeys = new Set([
    "password",
    "token",
    "access_token",
    "authorization",
    "secret",
    "confirm_token",
    "confirmToken"
  ]);
  for (const [k, v] of Object.entries(input)) {
    if (secretKeys.has(k.toLowerCase())) {
      parts.push(`${k}=[redacted]`);
      continue;
    }
    let s: string;
    if (v === null || v === undefined) {
      s = String(v);
    } else if (typeof v === "object") {
      s = JSON.stringify(v);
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
