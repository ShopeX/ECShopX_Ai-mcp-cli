import { describe, expect, it, vi } from "vitest";
import { getCatalogTool } from "ecshopx-agent-core";
import { printToolInvokeResult } from "../src/cliInvokeOutput.js";

describe("printToolInvokeResult", () => {
  it("prints compact JSON for member login success when not verbose", () => {
    const tool = getCatalogTool("ecshopx_member_auth_login");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const result = {
      tool,
      request: { method: "POST" as const, url: "http://x/api/h5app/wxapp/new_login", query: {}, body: {} },
      status: 200,
      data: { data: { token: "t1", status: 1 } },
      summary: "ok"
    };
    printToolInvokeResult(result, "ecshopx_member_auth_login", false);
    expect(log.mock.calls[0]?.[0]).toContain('"ok": true');
    expect(log.mock.calls[0]?.[0]).toContain("t1");
    log.mockRestore();
  });

  it("prints full result when verbose", () => {
    const tool = getCatalogTool("ecshopx_member_auth_login");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const result = {
      tool,
      request: { method: "POST" as const, url: "http://x", query: {}, body: {} },
      status: 200,
      data: { data: { token: "t1" } },
      summary: "ok"
    };
    printToolInvokeResult(result, "ecshopx_member_auth_login", true);
    expect(log.mock.calls[0]?.[0]).toContain('"tool"');
    log.mockRestore();
  });

  it("prints slim JSON for non-member tools when not verbose (no tool blob, no request)", () => {
    const tool = getCatalogTool("ecshopx_h5_goods_detail");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const result = {
      tool,
      request: { method: "GET" as const, url: "http://x/api/items/1", query: {}, headers: {} },
      status: 200,
      data: { item_id: 1 },
      summary: "ok"
    };
    printToolInvokeResult(result, "ecshopx_h5_goods_detail", false);
    const out = String(log.mock.calls[0]?.[0] ?? "");
    expect(out).toContain('"tool"');
    expect(out).toContain("ecshopx_h5_goods_detail");
    expect(out).toContain("shopex goods detail"); // cli_command
    expect(out).not.toContain('"endpoint"');
    expect(out).not.toContain('"request"');
    log.mockRestore();
  });
});
