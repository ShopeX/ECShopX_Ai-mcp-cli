import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEnvSnapshot } from "../src/envSnapshot.js";

describe("buildEnvSnapshot", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("masks long ECX_ACCESS_TOKEN", () => {
    vi.stubEnv("ECX_ACCESS_TOKEN", "a".repeat(40));
    const s = buildEnvSnapshot(null) as Record<string, string>;
    expect(s.ECX_ACCESS_TOKEN).toContain("…");
    expect(s.ECX_ACCESS_TOKEN.length).toBeLessThan(40);
  });

  it("masks ECX_MCP_HTTP_TOKEN when set", () => {
    vi.stubEnv("ECX_MCP_HTTP_TOKEN", "b".repeat(24));
    const s = buildEnvSnapshot(null) as Record<string, string>;
    expect(s.ECX_MCP_HTTP_TOKEN).toContain("…");
    expect(s.ECX_MCP_HTTP_TOKEN).not.toContain("bbbbbbbb");
  });

  it("uses (unset) when ECX_GUARD_ALL_WRITES not in env", () => {
    vi.stubEnv("ECX_GUARD_ALL_WRITES", undefined);
    const s = buildEnvSnapshot(null) as Record<string, string>;
    expect(s.ECX_GUARD_ALL_WRITES).toBe("(unset)");
  });

  it("session is null when no file session", () => {
    expect((buildEnvSnapshot(null) as { session: unknown }).session).toBeNull();
  });

  it("masks long ECX_MEMBER_ACCESS_TOKEN", () => {
    vi.stubEnv("ECX_MEMBER_ACCESS_TOKEN", "m".repeat(32));
    const s = buildEnvSnapshot(null) as Record<string, string>;
    expect(s.ECX_MEMBER_ACCESS_TOKEN).toContain("…");
    expect(s.ECX_MEMBER_ACCESS_TOKEN.length).toBeLessThan(32);
  });
});
