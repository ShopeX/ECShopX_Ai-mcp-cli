import { describe, expect, it } from "vitest";
import { getCliVersionLine, getVersionReport } from "../src/versionInfo.js";

describe("versionInfo", () => {
  it("getVersionReport includes cli and node", () => {
    const r = getVersionReport();
    expect(r.cli.name).toBe("ecshopx-cli");
    expect(r.cli.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(r.agent_core.name).toBe("ecshopx-agent-core");
    expect(r.mcp_server.name).toBe("ecshopx-mcp-server");
    expect(r.node).toMatch(/^v\d+/);
  });

  it("getCliVersionLine matches shopex semver", () => {
    expect(getCliVersionLine()).toMatch(/^shopex \d+\.\d+\.\d+/);
  });
});
