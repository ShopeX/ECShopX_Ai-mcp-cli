import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EcshopxApiClient } from "../src/client/ecshopxClient.js";
import { invokeWithSessionCache } from "../src/runtime/invoke.js";
import { confirmTokenStore } from "../src/runtime/confirmTokenStore.js";
import { SessionCache } from "../src/runtime/sessionCache.js";

const session = { baseUrl: "http://127.0.0.1:9", token: "jwt-x" };

describe("invokeWithSessionCache", () => {
  beforeEach(() => {
    confirmTokenStore.resetForTests();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("unexpected fetch")) as ReturnType<typeof fetch>)
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("bypasses GET session cache for requiresConfirmation tools (implicit dry-run)", async () => {
    const client = new EcshopxApiClient();
    const cache = new SessionCache();
    const before = cache.getMetrics();
    const r = await invokeWithSessionCache(client, cache, "ecshopx_auth_invalidate", {}, { session });
    expect(r.dryRun).toBe(true);
    expect(r.implicitDryRun).toBe(true);
    expect(r.fromCache).toBeUndefined();
    expect(vi.mocked(globalThis.fetch)).not.toHaveBeenCalled();
    const after = cache.getMetrics();
    expect(after.hits).toBe(before.hits);
    expect(after.misses).toBe(before.misses);
  });

  it("uses session cache for read-only GET tools when second call matches", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ data: { operator_id: 1, name: "a" } })
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new EcshopxApiClient();
    const cache = new SessionCache();

    const first = await invokeWithSessionCache(client, cache, "ecshopx_operator_get_info", {}, { session });
    expect(first.fromCache).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await invokeWithSessionCache(client, cache, "ecshopx_operator_get_info", {}, { session });
    expect(second.fromCache).toBe(true);
    expect(second.request.url).toBe("(session-cache)");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
