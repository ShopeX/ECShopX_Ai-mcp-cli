import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCatalogTool } from "../src/catalog/allCatalog.js";
import { EcshopxApiClient, toolRequiresWriteGuard } from "../src/client/ecshopxClient.js";
import { confirmTokenStore } from "../src/runtime/confirmTokenStore.js";
import type { CatalogTool } from "../src/types.js";

const syntheticPostTool: CatalogTool = {
  key: "test_synthetic_post",
  title: "Synthetic POST",
  description: "Test only",
  domain: "test",
  risk: "write",
  readOnly: false,
  cacheScope: "none",
  endpoint: { method: "POST", path: "/test/synthetic", auth: "operator_jwt", timeoutMs: 10000 },
  params: [{ name: "payload", location: "body", required: true, description: "body" }],
  outputSummaryFields: [],
  examples: []
};

describe("toolRequiresWriteGuard", () => {
  it("requiresConfirmation always true regardless of env", () => {
    const inv = getCatalogTool("ecshopx_auth_invalidate");
    expect(toolRequiresWriteGuard(inv, {})).toBe(true);
    expect(toolRequiresWriteGuard(inv, { ECX_GUARD_ALL_WRITES: "0" })).toBe(true);
  });

  it("ECX_GUARD_ALL_WRITES=1 enables guard for POST without requiresConfirmation", () => {
    expect(toolRequiresWriteGuard(syntheticPostTool, {})).toBe(false);
    expect(toolRequiresWriteGuard(syntheticPostTool, { ECX_GUARD_ALL_WRITES: "1" })).toBe(true);
  });

  it("ecshopx_auth_login never uses ECX_GUARD_ALL_WRITES guard", () => {
    const login = getCatalogTool("ecshopx_auth_login");
    expect(toolRequiresWriteGuard(login, { ECX_GUARD_ALL_WRITES: "1" })).toBe(false);
  });

  it("ecshopx_member_auth_login never uses ECX_GUARD_ALL_WRITES guard", () => {
    const login = getCatalogTool("ecshopx_member_auth_login");
    expect(toolRequiresWriteGuard(login, { ECX_GUARD_ALL_WRITES: "1" })).toBe(false);
  });
});

describe("EcshopxApiClient ECX_GUARD_ALL_WRITES", () => {
  const session = { baseUrl: "http://127.0.0.1:9", token: "jwt-abc" };

  beforeEach(() => {
    confirmTokenStore.resetForTests();
    process.env.ECX_GUARD_ALL_WRITES = "1";
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("unexpected fetch"))));
  });

  afterEach(() => {
    delete process.env.ECX_GUARD_ALL_WRITES;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("defaults to implicit dry_run with guard for synthetic POST", async () => {
    const client = new EcshopxApiClient();
    const r = await client.invoke(syntheticPostTool, { payload: "x" }, { session });
    expect(r.dryRun).toBe(true);
    expect(r.implicitDryRun).toBe(true);
    const data = r.data as Record<string, unknown>;
    const guard = data.guard as Record<string, unknown>;
    expect(typeof guard.confirm_token).toBe("string");
  });
});
