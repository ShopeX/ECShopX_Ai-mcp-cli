import type { CatalogTool } from "ecshopx-agent-core";
import { presentPayloadForAgent } from "ecshopx-agent-core/dist/runtime/present.js";

export function presentStructuredData(tool: CatalogTool, payload: unknown, maxItems?: number): {
  data: unknown;
  responseMeta: Record<string, unknown>;
} {
  const result = presentPayloadForAgent(tool, payload, {
    mode: "compact",
    maxItems: maxItems ?? compactMaxItems(),
    maxObjectFields: compactMaxObjectFields(),
    maxStringLength: compactMaxStringLength()
  });
  return {
    data: result.data,
    responseMeta: {
      mode: result.mode,
      truncated: result.truncated,
      item_count: result.itemCount
    }
  };
}

function compactMaxItems(): number {
  return parsePositiveInt(process.env.ECX_MCP_COMPACT_MAX_ITEMS, 5);
}

function compactMaxObjectFields(): number {
  return parsePositiveInt(process.env.ECX_MCP_COMPACT_MAX_OBJECT_FIELDS, 8);
}

function compactMaxStringLength(): number {
  return parsePositiveInt(process.env.ECX_MCP_COMPACT_MAX_STRING_LENGTH, 160);
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.floor(parsed);
}
