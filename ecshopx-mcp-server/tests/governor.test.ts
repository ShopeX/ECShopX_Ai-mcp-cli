import { afterEach, describe, expect, it } from "vitest";
import { getCatalogTool } from "ecshopx-agent-core";
import { currentGovernorLimits, ExecutionGovernor } from "../src/server/governor.js";

describe("currentGovernorLimits", () => {
  afterEach(() => {
    delete process.env.ECX_MCP_MAX_CONCURRENCY;
    delete process.env.ECX_MCP_RATE_LIMIT_WINDOW_MS;
    delete process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS;
    delete process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS_PER_TOOL;
  });

  it("reads env overrides with sane defaults", () => {
    process.env.ECX_MCP_MAX_CONCURRENCY = "3";
    process.env.ECX_MCP_RATE_LIMIT_WINDOW_MS = "2000";
    process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS = "7";
    process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS_PER_TOOL = "2";

    expect(currentGovernorLimits()).toEqual({
      maxConcurrency: 3,
      windowMs: 2000,
      maxRequestsPerWindow: 7,
      maxRequestsPerToolWindow: 2
    });
  });
});

describe("ExecutionGovernor", () => {
  afterEach(() => {
    delete process.env.ECX_MCP_MAX_CONCURRENCY;
    delete process.env.ECX_MCP_RATE_LIMIT_WINDOW_MS;
    delete process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS;
    delete process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS_PER_TOOL;
  });

  it("rejects when concurrency limit is reached", () => {
    process.env.ECX_MCP_MAX_CONCURRENCY = "1";
    const governor = new ExecutionGovernor();
    const tool = getCatalogTool("ecshopx_h5_goods_list");

    const first = governor.tryAcquire(tool);
    const second = governor.tryAcquire(tool);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    if (first.ok) {
      first.release();
    }
  });

  it("rejects when per-tool window limit is exceeded", () => {
    process.env.ECX_MCP_MAX_CONCURRENCY = "5";
    process.env.ECX_MCP_RATE_LIMIT_WINDOW_MS = "1000";
    process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS = "5";
    process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS_PER_TOOL = "1";

    const governor = new ExecutionGovernor();
    const tool = getCatalogTool("ecshopx_h5_goods_list");
    const first = governor.tryAcquire(tool);
    if (first.ok) {
      first.release();
    }
    const second = governor.tryAcquire(tool);
    expect(second.ok).toBe(false);
  });

  it("does not consume global rate quota when a per-tool limit rejects a request", () => {
    process.env.ECX_MCP_MAX_CONCURRENCY = "5";
    process.env.ECX_MCP_RATE_LIMIT_WINDOW_MS = "1000";
    process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS = "2";
    process.env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS_PER_TOOL = "1";

    const governor = new ExecutionGovernor();
    const toolA = getCatalogTool("ecshopx_h5_goods_list");
    const toolB = getCatalogTool("ecshopx_h5_goods_detail");

    const p1 = governor.tryAcquire(toolA);
    expect(p1.ok).toBe(true);
    if (p1.ok) p1.release();

    // Rejected by toolA per-tool cap (1); must NOT burn the remaining global slot.
    const rejected = governor.tryAcquire(toolA);
    expect(rejected.ok).toBe(false);

    // toolB should still succeed using the 2nd global slot.
    const p2 = governor.tryAcquire(toolB);
    expect(p2.ok).toBe(true);
    if (p2.ok) p2.release();
  });
});
