import { describe, expect, it } from "vitest";
import { buildRootDiscoveryPayload } from "../src/http/http-discovery.js";

describe("buildRootDiscoveryPayload", () => {
  it("includes endpoints and mcp_requires_bearer flag", () => {
    const withAuth = buildRootDiscoveryPayload(true);
    expect(withAuth.mcp_requires_bearer).toBe(true);
    expect(withAuth.transport).toBe("streamable-http");
    expect((withAuth.endpoints as Record<string, string>).mcp).toBe("/mcp");

    const open = buildRootDiscoveryPayload(false);
    expect(open.mcp_requires_bearer).toBe(false);
  });
});
