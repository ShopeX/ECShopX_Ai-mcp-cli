import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 与 digios-mcp 的 config.json 思路一致：仅将白名单内的业务工具注册为 MCP tool。
 * `staticToolKeys: null` 表示暴露 allCatalog 中的全部工具。
 */
export interface EcshopxMcpConfig {
  staticToolKeys?: string[] | null;
}

export function loadEcshopxMcpConfig(): EcshopxMcpConfig {
  const path = process.env.ECX_MCP_CONFIG_PATH?.trim() || join(process.cwd(), "config.json");
  if (!existsSync(path)) {
    return { staticToolKeys: null };
  }
  try {
    const raw = readFileSync(path, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return { staticToolKeys: null };
    }
    const o = parsed as Record<string, unknown>;
    const keys = o.staticToolKeys;
    if (keys === null || keys === undefined) {
      return { staticToolKeys: null };
    }
    if (!Array.isArray(keys) || !keys.every((k) => typeof k === "string")) {
      return { staticToolKeys: null };
    }
    if (keys.length === 0) {
      return { staticToolKeys: null };
    }
    return { staticToolKeys: keys };
  } catch {
    console.error("[ecshopx-mcp] config.json 解析失败，将暴露完整 catalog");
    return { staticToolKeys: null };
  }
}
