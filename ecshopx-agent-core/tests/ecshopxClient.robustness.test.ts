import { afterEach, describe, expect, it, vi } from "vitest";
import { getCatalogTool } from "../src/catalog/allCatalog.js";
import { buildApiUrl, EcshopxApiClient } from "../src/client/ecshopxClient.js";

describe("EcshopxApiClient robustness", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("preserves baseUrl path prefixes when joining /api paths", () => {
    expect(buildApiUrl("https://shop.example.com/ecshopx///", "/goods").toString()).toBe(
      "https://shop.example.com/ecshopx/api/goods"
    );
    expect(buildApiUrl("https://shop.example.com/", "/goods").toString()).toBe(
      "https://shop.example.com/api/goods"
    );
  });

  it("handles 204 No Content and malformed JSON bodies without crashing", async () => {
    const client = new EcshopxApiClient();
    const tool = getCatalogTool("ecshopx_operator_get_info");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 204,
        headers: new Headers({ "content-type": "application/json" }),
        text: async () => ""
      })
    );
    const r204 = await client.invoke(tool, {}, { baseUrl: "https://shop.example.com", token: "jwt" });
    expect(r204.status).toBe(204);
    expect(r204.data).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 502,
        headers: new Headers({ "content-type": "application/json" }),
        text: async () => "<html>Bad Gateway</html>"
      })
    );
    const rBadJson = await client.invoke(tool, {}, { baseUrl: "https://shop.example.com", token: "jwt" });
    expect(rBadJson.status).toBe(502);
    expect(rBadJson.data).toBe("<html>Bad Gateway</html>");
  });

  it("returns original 401 when JWT refresh network call fails", async () => {
    const client = new EcshopxApiClient();
    const tool = getCatalogTool("ecshopx_operator_get_info");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        headers: new Headers({ "content-type": "application/json" }),
        text: async () => JSON.stringify({ message: "unauthorized" })
      })
      .mockRejectedValueOnce(new Error("ECONNRESET"));
    vi.stubGlobal("fetch", fetchMock);

    const res = await client.invoke(tool, {}, { baseUrl: "https://shop.example.com", token: "expired-jwt" });
    expect(res.status).toBe(401);
    expect(res.refreshedToken).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("extracts refreshedToken when explicitly invoking ecshopx_auth_refresh", async () => {
    const client = new EcshopxApiClient();
    const tool = getCatalogTool("ecshopx_auth_refresh");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({
          "content-type": "application/json",
          Authorization: "Bearer new-refreshed-jwt-token"
        }),
        text: async () => JSON.stringify({ data: {} })
      })
    );

    const res = await client.invoke(
      tool,
      {},
      { baseUrl: "https://shop.example.com", token: "old-jwt", refreshOnUnauthorized: false }
    );
    expect(res.status).toBe(200);
    expect(res.refreshedToken).toBe("new-refreshed-jwt-token");
  });
});
