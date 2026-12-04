import { describe, expect, it } from "vitest";
import { summarizeArgsForAudit } from "../src/runtime/auditArgs.js";

describe("summarizeArgsForAudit", () => {
  it("redacts confirm_token and camelCase confirmToken for stderr audit lines", () => {
    const s = summarizeArgsForAudit({ page: 1, confirm_token: "abc123secret", confirmToken: "xyz789secret" });
    expect(s).toContain("confirm_token=[redacted]");
    expect(s).toContain("confirmToken=[redacted]");
    expect(s).not.toContain("abc123secret");
    expect(s).not.toContain("xyz789secret");
  });

  it("redacts password", () => {
    expect(summarizeArgsForAudit({ password: "x" })).toContain("password=[redacted]");
  });

  it("recursively redacts nested secrets and handles circular references", () => {
    const circular: Record<string, unknown> = { ok: 1, nested: { password: "secret-pw", access_token: "secret-tok" } };
    circular.self = circular;
    const s = summarizeArgsForAudit({ payload: circular });
    expect(s).not.toContain("secret-pw");
    expect(s).not.toContain("secret-tok");
    expect(s).toContain("[redacted]");
  });
});
