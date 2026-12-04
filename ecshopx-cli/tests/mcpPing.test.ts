import { afterEach, describe, expect, it, vi } from "vitest";
import { buildMcpBaseUrl, isMcpPingOk, runMcpPing } from "../src/mcpPing.js";

describe("buildMcpBaseUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses --base-url style override", () => {
    expect(buildMcpBaseUrl({ baseUrl: "http://a:9/" })).toBe("http://a:9");
  });

  it("builds from host and port", () => {
    expect(buildMcpBaseUrl({ host: "10.0.0.1", port: "4000" })).toBe("http://10.0.0.1:4000");
  });

  it("falls back to ECX_MCP_HTTP_* env", () => {
    vi.stubEnv("ECX_MCP_HTTP_HOST", "127.0.0.1");
    vi.stubEnv("ECX_MCP_HTTP_PORT", "3030");
    expect(buildMcpBaseUrl({})).toBe("http://127.0.0.1:3030");
  });
});

describe("runMcpPing", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("aggregates GET /, /health, /mcp", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const req = new Request(input, init);
        const pathname = new URL(req.url).pathname;
        const auth = req.headers.get("Authorization");
        if (pathname === "/") {
          return new Response(JSON.stringify({ service: "ecshopx-mcp-server" }), { status: 200 });
        }
        if (pathname === "/health") {
          return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
        }
        if (pathname === "/mcp") {
          if (auth?.includes("Bearer good")) {
            return new Response(null, { status: 204 });
          }
          return new Response(null, { status: 401 });
        }
        return new Response("?", { status: 500 });
      })
    );

    const r = await runMcpPing({ baseUrl: "http://127.0.0.1:9", token: "good" });
    expect(r.base_url).toBe("http://127.0.0.1:9");
    expect((r.get_root as { status: number }).status).toBe(200);
    expect((r.get_health as { status: number }).status).toBe(200);
    expect((r.get_mcp_without_auth as { status: number }).status).toBe(401);
    expect((r.get_mcp_with_bearer as { status: number }).status).toBe(204);
    expect(isMcpPingOk(r)).toBe(true);
  });
});

describe("isMcpPingOk", () => {
  it("false when health not 200 or has error", () => {
    expect(isMcpPingOk({ get_health: { status: 503 } })).toBe(false);
    expect(isMcpPingOk({ get_health: { error: "econnrefused" } })).toBe(false);
  });

  it("true when health 200 and no bearer probe", () => {
    expect(isMcpPingOk({ get_health: { status: 200, body: {} } })).toBe(true);
  });

  it("false when bearer probe 401 or error", () => {
    expect(
      isMcpPingOk({
        get_health: { status: 200 },
        get_mcp_with_bearer: { status: 401 }
      })
    ).toBe(false);
    expect(
      isMcpPingOk({
        get_health: { status: 200 },
        get_mcp_with_bearer: { error: "fail" }
      })
    ).toBe(false);
  });

  it("reports a timeout error instead of hanging when fetch stalls", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      })
    );
    try {
      const report = await runMcpPing({ baseUrl: "http://127.0.0.1:3030", timeoutMs: 25 });
      expect((report.get_health as { error?: string }).error).toContain("timed out");
      expect(isMcpPingOk(report)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
