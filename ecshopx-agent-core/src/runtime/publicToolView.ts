import type { CatalogTool } from "../types.js";

/**
 * Catalog slice for CLI/MCP default JSON: keeps key, titles, descriptions, params, etc.,
 * but omits `endpoint` (no method/path/auth/timeout dump).
 * Bilingual + CLI fields are emitted as `title_zh` / `description_zh` / `cli_command` in JSON.
 *
 * Field order: `key`, `title`, `title_zh`, `description`, `description_zh`, `cli_command`, then the rest
 * so bilingual strings are not buried after `params` / `examples`.
 */
export function catalogToolForPublicView(tool: CatalogTool): Record<string, unknown> {
  const { endpoint: _omit, titleZh, descriptionZh, cliCommand, ...rest } = tool;

  const out: Record<string, unknown> = {
    key: rest.key,
    title: rest.title
  };
  if (titleZh !== undefined) {
    out.title_zh = titleZh;
  }
  out.description = rest.description;
  if (descriptionZh !== undefined) {
    out.description_zh = descriptionZh;
  }
  if (cliCommand !== undefined) {
    out.cli_command = cliCommand;
  }

  for (const [k, v] of Object.entries(rest)) {
    if (k === "key" || k === "title" || k === "description") {
      continue;
    }
    out[k] = v;
  }
  return out;
}
