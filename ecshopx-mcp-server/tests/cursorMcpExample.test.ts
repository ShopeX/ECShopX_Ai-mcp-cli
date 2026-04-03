import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));

describe("cursor-mcp-config.example.json", () => {
  it("is valid JSON with mcpServers", () => {
    const raw = readFileSync(join(__dirname, "../cursor-mcp-config.example.json"), "utf8");
    const parsed = JSON.parse(raw) as { mcpServers?: Record<string, unknown> };
    expect(parsed.mcpServers).toBeDefined();
    const ecshopx = parsed.mcpServers?.ecshopx as { cwd?: string; command?: string };
    expect(ecshopx).toBeDefined();
    expect(ecshopx?.command).toBe("node");
    expect(ecshopx?.cwd).toBeDefined();
  });
});

describe("cursor-mcp-config.http.example.json", () => {
  it("is valid JSON with url-based MCP server", () => {
    const raw = readFileSync(join(__dirname, "../cursor-mcp-config.http.example.json"), "utf8");
    const parsed = JSON.parse(raw) as { mcpServers?: Record<string, { url?: string }> };
    expect(parsed.mcpServers?.["ecshopx-http"]?.url).toContain("/mcp");
  });
});

describe("cursor-mcp-config.http.bearer.example.json", () => {
  it("is valid JSON with Authorization header", () => {
    const raw = readFileSync(join(__dirname, "../cursor-mcp-config.http.bearer.example.json"), "utf8");
    const parsed = JSON.parse(raw) as {
      mcpServers?: Record<string, { url?: string; headers?: Record<string, string> }>;
    };
    expect(parsed.mcpServers?.["ecshopx-http"]?.headers?.Authorization).toMatch(/^Bearer /);
  });
});
