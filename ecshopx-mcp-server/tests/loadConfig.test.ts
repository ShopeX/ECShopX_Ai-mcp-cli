import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadEcshopxMcpConfig } from "../src/config/loadConfig.js";

describe("loadEcshopxMcpConfig", () => {
  let prevPath: string | undefined;
  let tmpDir: string;

  beforeEach(() => {
    prevPath = process.env.ECX_MCP_CONFIG_PATH;
    tmpDir = mkdtempSync(join(tmpdir(), "ecx-mcp-cfg-"));
  });

  afterEach(() => {
    if (prevPath === undefined) {
      delete process.env.ECX_MCP_CONFIG_PATH;
    } else {
      process.env.ECX_MCP_CONFIG_PATH = prevPath;
    }
    try {
      rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  it("reads staticToolKeys from ECX_MCP_CONFIG_PATH", () => {
    const p = join(tmpDir, "cfg.json");
    writeFileSync(p, JSON.stringify({ staticToolKeys: ["ecshopx_auth_login", "ecshopx_server_info"] }), "utf8");
    process.env.ECX_MCP_CONFIG_PATH = p;
    expect(loadEcshopxMcpConfig()).toEqual({
      staticToolKeys: ["ecshopx_auth_login", "ecshopx_server_info"]
    });
  });

  it("returns null whitelist when staticToolKeys is null in file", () => {
    const p = join(tmpDir, "null.json");
    writeFileSync(p, JSON.stringify({ staticToolKeys: null }), "utf8");
    process.env.ECX_MCP_CONFIG_PATH = p;
    expect(loadEcshopxMcpConfig()).toEqual({ staticToolKeys: null });
  });
});
