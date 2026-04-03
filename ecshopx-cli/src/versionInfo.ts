import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** `dist/` 目录（本文件编译位置）。 */
const distDir = dirname(fileURLToPath(import.meta.url));

function readJsonPkg(path: string): { name: string; version: string } | null {
  if (!existsSync(path)) {
    return null;
  }
  try {
    const raw = readFileSync(path, "utf8");
    const j = JSON.parse(raw) as { name?: string; version?: string };
    return {
      name: typeof j.name === "string" ? j.name : "unknown",
      version: typeof j.version === "string" ? j.version : "unknown"
    };
  } catch {
    return null;
  }
}

/**
 * 解析 ecshopx-cli、ecshopx-agent-core、ecshopx-mcp-server 的 package.json（相对 workspace 根）。
 */
export function getVersionReport(): {
  cli: { name: string; version: string };
  agent_core: { name: string; version: string };
  mcp_server: { name: string; version: string };
  node: string;
} {
  const cliPkg = readJsonPkg(join(distDir, "..", "package.json"));
  const corePkg = readJsonPkg(join(distDir, "..", "..", "ecshopx-agent-core", "package.json"));
  const mcpPkg = readJsonPkg(join(distDir, "..", "..", "ecshopx-mcp-server", "package.json"));

  return {
    cli: cliPkg ?? { name: "ecshopx-cli", version: "unknown" },
    agent_core: corePkg ?? { name: "ecshopx-agent-core", version: "unknown" },
    mcp_server: mcpPkg ?? { name: "ecshopx-mcp-server", version: "unknown" },
    node: process.version
  };
}

export function getCliVersionLine(): string {
  const cli = readJsonPkg(join(distDir, "..", "package.json"));
  const v = cli?.version ?? "unknown";
  return `shopex ${v}`;
}
