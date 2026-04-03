import { describe, expect, it } from "vitest";
import { summarizeArgsForAudit } from "../src/runtime/auditArgs.js";

describe("summarizeArgsForAudit", () => {
  it("redacts confirm_token for stderr audit lines", () => {
    const s = summarizeArgsForAudit({ page: 1, confirm_token: "abc123secret" });
    expect(s).toContain("confirm_token=[redacted]");
    expect(s).not.toContain("abc123secret");
  });

  it("redacts password", () => {
    expect(summarizeArgsForAudit({ password: "x" })).toContain("password=[redacted]");
  });
});
