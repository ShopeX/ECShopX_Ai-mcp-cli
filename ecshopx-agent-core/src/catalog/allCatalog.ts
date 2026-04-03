import { EcshopxUserError } from "../runtime/userError.js";
import type { CatalogTool } from "../types.js";
import { backendAgentCatalog } from "./backendAgentCatalog.js";
import { frontAgentCatalog } from "./frontAgentCatalog.js";

export const allCatalog: CatalogTool[] = [...backendAgentCatalog, ...frontAgentCatalog];

export function getCatalogTool(key: string): CatalogTool {
  const tool = allCatalog.find((entry) => entry.key === key);
  if (!tool) {
    throw new EcshopxUserError(
      `Unknown catalog tool: ${key}. Next: shopex catalog list | shopex catalog inspect <tool_key>`
    );
  }
  return tool;
}
