import { describe, expect, it, vi } from "vitest";
import { getCatalogTool } from "../src/catalog/allCatalog.js";
import { buildRequest, EcshopxApiClient } from "../src/client/ecshopxClient.js";

describe("frontAgentCatalog request shaping", () => {
  it("keeps company_id in query and origin in headers for anonymous storefront tools", () => {
    const tool = getCatalogTool("ecshopx_h5_goods_list");
    const request = buildRequest(tool, {
      company_id: 99,
      origin: "https://tenant.example.com",
      goodsSort: 1
    });

    expect(request.query).toEqual({
      company_id: 99,
      goodsSort: 1,
      item_type: "normal",
      page: 1,
      pageSize: 3
    });
    expect(request.headers).toEqual({
      origin: "https://tenant.example.com"
    });
  });

  it("defaults page and pageSize when omitted for H5 goods list", () => {
    const tool = getCatalogTool("ecshopx_h5_goods_list");
    const request = buildRequest(tool, {});
    expect(request.query).toEqual({
      company_id: 1,
      item_type: "normal",
      page: 1,
      pageSize: 3
    });
  });

  it("clamps pageSize to catalog max for H5 goods list", () => {
    const tool = getCatalogTool("ecshopx_h5_goods_list");
    const request = buildRequest(tool, { page: 1, pageSize: 999 });
    expect(request.query).toEqual({
      company_id: 1,
      item_type: "normal",
      page: 1,
      pageSize: 10
    });
  });

  it("does not override explicit item_type when provided for H5 goods list", () => {
    const tool = getCatalogTool("ecshopx_h5_goods_list");
    const request = buildRequest(tool, { item_type: "services" });
    expect(request.query.item_type).toBe("services");
    expect(request.query.company_id).toBe(1);
    expect(request.query.page).toBe(1);
    expect(request.query.pageSize).toBe(3);
  });

  it("defaults page and pageSize for H5 recommend like when omitted", () => {
    const tool = getCatalogTool("ecshopx_h5_recommend_like_list");
    const request = buildRequest(tool, {});
    expect(request.query).toEqual({ page: 1, pageSize: 10 });
  });

  it("defaults page and page_size for backend goods search when omitted", () => {
    const tool = getCatalogTool("ecshopx_goods_search");
    const request = buildRequest(tool, {});
    expect(request.query).toEqual({ page: 1, page_size: 10 });
  });
});

describe("ecshopx_member_auth_login body defaults", () => {
  it("merges defaultBody so PHP auth_type switch receives local + password", () => {
    const tool = getCatalogTool("ecshopx_member_auth_login");
    const request = buildRequest(tool, {
      username: "13555555555",
      password: "a111111",
      company_id: 1
    });
    expect(request.body).toEqual({
      username: "13555555555",
      password: "a111111",
      company_id: 1,
      auth_type: "local",
      check_type: "password",
      silent: 1,
      auto_register: 0,
      trustlogin_tag: "weixin",
      version_tag: "touch",
      country_code: "zh-CN"
    });
  });

  it("does not override explicit auth_type", () => {
    const tool = getCatalogTool("ecshopx_member_auth_login");
    const request = buildRequest(tool, {
      username: "x",
      password: "y",
      company_id: 1,
      auth_type: "wxapp"
    });
    expect(request.body?.auth_type).toBe("wxapp");
  });
});

describe("frontAgentCatalog member refresh flow", () => {
  it("uses the member refresh path when a member_jwt tool returns 401", async () => {
    const tool = getCatalogTool("ecshopx_member_profile_get");
    const client = new EcshopxApiClient();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        status: 401,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ error: "expired" })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({
          "content-type": "application/json",
          Authorization: "Bearer member-new"
        }),
        json: async () => ({ data: { token: "member-new" } })
      })
      .mockResolvedValueOnce({
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ data: { user_id: 10, nickname: "front-user" } })
      });

    vi.stubGlobal("fetch", fetchMock);

    const result = await client.invoke(tool, {}, {
      session: {
        baseUrl: "https://shop.example.com",
        memberToken: "member-old"
      }
    });

    expect(result.status).toBe(200);
    expect(result.refreshedToken).toBe("member-new");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://shop.example.com/api/h5app/wxapp/member");
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe("https://shop.example.com/api/h5app/wxapp/token/refresh");
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe("https://shop.example.com/api/h5app/wxapp/member");

    const firstHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    const refreshHeaders = fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>;
    const retryHeaders = fetchMock.mock.calls[2]?.[1]?.headers as Record<string, string>;

    expect(firstHeaders.Authorization).toBe("Bearer member-old");
    expect(refreshHeaders.Authorization).toBe("Bearer member-old");
    expect(retryHeaders.Authorization).toBe("Bearer member-new");

    vi.unstubAllGlobals();
  });
});

describe("frontAgentCatalog upstream timeout", () => {
  it("maps aborted fetches to upstream_timeout", async () => {
    const tool = getCatalogTool("ecshopx_h5_goods_list");
    const client = new EcshopxApiClient();
    const abortError = new Error("The operation was aborted");
    abortError.name = "AbortError";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortError));

    await expect(
      client.invoke(tool, {}, {
        session: {
          baseUrl: "https://shop.example.com"
        }
      })
    ).rejects.toThrow("upstream_timeout");

    vi.unstubAllGlobals();
  });
});
