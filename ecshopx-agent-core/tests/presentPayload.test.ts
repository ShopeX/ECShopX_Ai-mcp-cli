import { describe, expect, it } from "vitest";
import { getCatalogTool } from "../src/catalog/allCatalog.js";
import { presentPayloadForAgent } from "../src/runtime/present.js";
import { SessionCache } from "../src/runtime/sessionCache.js";

describe("presentPayloadForAgent", () => {
  it("compacts array payloads into a short preview", () => {
    const tool = getCatalogTool("ecshopx_h5_goods_list");
    const result = presentPayloadForAgent(tool, {
      data: [
        { item_id: 1, item_name: "A", price: 100, sales: 9, store: 8, long_text: "x".repeat(300) },
        { item_id: 2, item_name: "B", price: 90, sales: 8, store: 10 }
      ]
    });

    expect(result.mode).toBe("compact");
    expect(result.truncated).toBe(true);
    const data = result.data as Record<string, unknown>;
    const rows = data.data as Array<Record<string, unknown>>;
    expect(rows[0]?.item_id).toBe(1);
    expect(rows[0]?.item_name).toBe("A");
    expect(typeof rows[0]?.long_text).toBe("string");
    expect(String(rows[0]?.long_text)).toContain("...");
  });
});

describe("SessionCache stale fallback", () => {
  it("can read stale payload after ttl expiry but before stale grace expiry", async () => {
    const tool = getCatalogTool("ecshopx_member_profile_get");
    const cache = new SessionCache();
    const payload = { status: 200 as const, data: { data: { user_id: 1 } }, summary: "ok" };

    const oldGrace = process.env.ECX_MCP_STALE_GRACE_MS;
    process.env.ECX_MCP_STALE_GRACE_MS = "1000";

    cache.set(tool, {}, payload);
    const store = (cache as unknown as { store: Map<string, { expiresAt: number; staleUntil: number }> }).store;
    const firstEntry = [...store.values()][0];
    firstEntry.expiresAt = Date.now() - 1;
    firstEntry.staleUntil = Date.now() + 500;

    const stale = cache.getStale(tool, {});
    expect(stale?.summary).toBe("ok");

    if (oldGrace === undefined) {
      delete process.env.ECX_MCP_STALE_GRACE_MS;
    } else {
      process.env.ECX_MCP_STALE_GRACE_MS = oldGrace;
    }
  });

  it("preserves dry_run guard.confirm_token even with tight compact limits", () => {
    const tool = getCatalogTool("ecshopx_auth_invalidate");
    const token = "a".repeat(48);
    const result = presentPayloadForAgent(
      tool,
      {
        dry_run: true,
        implicit_dry_run: true,
        method: "GET",
        url: "https://shop.example.com/api/token/invalidate",
        query: {},
        headers: {},
        body: undefined,
        guard: { confirm_token: token, expires_at: "2026-12-04T00:00:00.000Z" }
      },
      { mode: "compact", maxObjectFields: 2, maxStringLength: 10 }
    );
    const data = result.data as { guard?: { confirm_token?: string } };
    expect(data.guard?.confirm_token).toBe(token);
  });

  it("handles maxStringLength <= 3 without negative slicing", () => {
    const tool = getCatalogTool("ecshopx_h5_goods_list");
    const result = presentPayloadForAgent(tool, { title: "abcdef" }, { mode: "compact", maxStringLength: 2 });
    expect((result.data as { title: string }).title).toBe("ab");
  });
});
