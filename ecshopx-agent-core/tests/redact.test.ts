import { describe, expect, it } from "vitest";
import { redactStructuredApiPayload } from "../src/runtime/redact.js";

describe("redactStructuredApiPayload", () => {
  it("redacts tokens from operator login, member login, and auth refresh responses", () => {
    for (const toolKey of ["ecshopx_auth_login", "ecshopx_member_auth_login", "ecshopx_auth_refresh"]) {
      const payload = {
        token: "top-secret-jwt",
        data: { token: "nested-secret-jwt", refresh_token: "refresh-secret", user: "alice" }
      };
      const redacted = redactStructuredApiPayload(toolKey, payload) as {
        token: string;
        data: { token: string; refresh_token: string; user: string };
      };
      expect(redacted.token).toBe("[redacted]");
      expect(redacted.data.token).toBe("[redacted]");
      expect(redacted.data.refresh_token).toBe("[redacted]");
      expect(redacted.data.user).toBe("alice");
      // Original object must not be mutated
      expect(payload.data.token).toBe("nested-secret-jwt");
    }
  });

  it("preserves guard.confirm_token even if present inside an auth payload", () => {
    const payload = {
      dry_run: true,
      guard: { confirm_token: "keep-me-123", expires_at: "2026-12-04T00:00:00Z" },
      data: { token: "strip-me" }
    };
    const redacted = redactStructuredApiPayload("ecshopx_auth_refresh", payload) as {
      guard: { confirm_token: string };
      data: { token: string };
    };
    expect(redacted.guard.confirm_token).toBe("keep-me-123");
    expect(redacted.data.token).toBe("[redacted]");
  });
});
