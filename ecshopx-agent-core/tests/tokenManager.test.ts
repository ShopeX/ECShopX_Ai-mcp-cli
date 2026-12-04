import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mergeSessionFromEnv, TokenManager } from "../src/auth/tokenManager.js";

describe("TokenManager & mergeSessionFromEnv", () => {
  it("does not overwrite valid session fields when env vars are empty strings", () => {
    const merged = mergeSessionFromEnv(
      {
        baseUrl: "https://shop.example.com",
        token: "op-token-123456",
        memberToken: "mem-token-123456",
        workspaceId: "ws-1"
      },
      {
        ECX_BASE_URL: "  ",
        ECX_ACCESS_TOKEN: "",
        ECX_MEMBER_ACCESS_TOKEN: "",
        ECX_WORKSPACE_ID: ""
      }
    );
    expect(merged).toEqual({
      baseUrl: "https://shop.example.com",
      loginAccount: undefined,
      token: "op-token-123456",
      memberToken: "mem-token-123456",
      refreshedAt: undefined,
      workspaceId: "ws-1"
    });
  });

  it("saves session file with restrictive 0600 permissions on POSIX", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ecshopx-tm-"));
    try {
      const sessionPath = join(dir, "nested", "session.json");
      const tm = new TokenManager(sessionPath);
      await tm.save({ baseUrl: "https://shop.example.com", token: "secret-jwt" });
      const loaded = await tm.load();
      expect(loaded?.token).toBe("secret-jwt");
      if (process.platform !== "win32") {
        const info = await stat(sessionPath);
        expect(info.mode & 0o777).toBe(0o600);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
