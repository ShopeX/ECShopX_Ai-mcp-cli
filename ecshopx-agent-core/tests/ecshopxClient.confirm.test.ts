import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCatalogTool } from "../src/catalog/backendAgentCatalog.js";
import { EcshopxApiClient } from "../src/client/ecshopxClient.js";
import { confirmTokenStore } from "../src/runtime/confirmTokenStore.js";

const invalidateTool = getCatalogTool("ecshopx_auth_invalidate");

const session = { baseUrl: "http://127.0.0.1:9", token: "jwt-abc" };

function rejectIfFetch(): ReturnType<typeof fetch> {
  return Promise.reject(new Error("unexpected fetch in test")) as ReturnType<typeof fetch>;
}

describe("EcshopxApiClient requiresConfirmation + confirm_token", () => {
  beforeEach(() => {
    confirmTokenStore.resetForTests();
    vi.stubGlobal("fetch", vi.fn(rejectIfFetch));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("dry_run returns guard.confirm_token without calling fetch", async () => {
    const fetchMock = vi.mocked(globalThis.fetch);
    const client = new EcshopxApiClient();
    const r = await client.invoke(invalidateTool, { dry_run: true }, { session });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(r.dryRun).toBe(true);
    const data = r.data as Record<string, unknown>;
    expect(data.dry_run).toBe(true);
    const guard = data.guard as Record<string, unknown>;
    expect(typeof guard.confirm_token).toBe("string");
    expect(String(guard.confirm_token)).toHaveLength(48);
  });

  it("executes HTTP when confirm_token matches prior dry_run", async () => {
    const client = new EcshopxApiClient();
    const dry = await client.invoke(invalidateTool, { dry_run: true }, { session });
    const confirmToken = String((dry.data as Record<string, unknown>).guard.confirm_token);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ data: { result: "ok" } })
    });
    vi.stubGlobal("fetch", fetchMock);

    const r = await client.invoke(invalidateTool, {}, { session, confirmToken });
    expect(r.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/api/token/invalidate");
  });

  it("defaults to dry_run when no confirm / dry_run / confirm_token (digios-style preview)", async () => {
    const client = new EcshopxApiClient();
    const fetchMock = vi.mocked(globalThis.fetch);
    const r = await client.invoke(invalidateTool, {}, { session });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(r.dryRun).toBe(true);
    expect(r.implicitDryRun).toBe(true);
    const data = r.data as Record<string, unknown>;
    expect(data.implicit_dry_run).toBe(true);
    const guard = data.guard as Record<string, unknown>;
    expect(typeof guard.confirm_token).toBe("string");
  });

  it("throws when dry_run is explicitly false without confirm or valid confirm_token", async () => {
    const client = new EcshopxApiClient();
    const fetchMock = vi.mocked(globalThis.fetch);
    await expect(client.invoke(invalidateTool, { dry_run: false }, { session })).rejects.toThrow(/confirm/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("confirm=true skips token and calls fetch", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ ok: true })
    });
    vi.stubGlobal("fetch", fetchMock);
    const client = new EcshopxApiClient();
    const r = await client.invoke(invalidateTool, {}, { session, confirm: true });
    expect(r.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
