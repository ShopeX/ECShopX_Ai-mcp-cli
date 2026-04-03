/**
 * Compact CLI output for high-churn tools (e.g. member login) vs full ToolInvokeResult dump.
 */
import { catalogToolForPublicView, type ToolInvokeResult } from "ecshopx-agent-core";

/** True when user passed `--verbose` or `-v` anywhere on the command line. */
export function cliWantsVerboseOutput(): boolean {
  const a = process.argv;
  return a.includes("--verbose") || a.includes("-v");
}

/**
 * Default CLI/MCP-friendly view: `tool` without `endpoint`; no top-level `request` URL/query dump.
 * Human commands map via `tool.cliCommand` / `title` / `titleZh` / `description` / `descriptionZh`.
 */
export function buildSlimInvokeResult(result: ToolInvokeResult): Record<string, unknown> {
  const slim: Record<string, unknown> = {
    tool: catalogToolForPublicView(result.tool),
    status: result.status,
    data: result.data,
    summary: result.summary
  };
  if (result.fromCache) {
    slim.from_cache = true;
  }
  if (result.dryRun) {
    slim.dry_run = true;
  }
  if (result.implicitDryRun) {
    slim.implicit_dry_run = true;
  }
  return slim;
}

export function extractMemberTokenFromInvokeData(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }
  const record = payload as Record<string, unknown>;
  const data = record.data;
  if (data && typeof data === "object") {
    const token = (data as Record<string, unknown>).token;
    if (typeof token === "string") {
      return token;
    }
  }
  return undefined;
}

function extractUpstreamMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }
  const record = payload as Record<string, unknown>;
  const data = record.data;
  if (data && typeof data === "object") {
    const m = (data as Record<string, unknown>).message;
    if (typeof m === "string") {
      return m;
    }
  }
  return undefined;
}

/**
 * Member login: default compact `{ ok, token }` or `{ ok, status, message }`.
 * Other tools (default): {@link buildSlimInvokeResult}. `--verbose`: full `ToolInvokeResult` (includes `tool` + `request`).
 */
export function printToolInvokeResult(result: ToolInvokeResult, toolKey: string, verbose: boolean): void {
  if (verbose) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (toolKey === "ecshopx_member_auth_login") {
    if (result.status >= 200 && result.status < 300) {
      const token = extractMemberTokenFromInvokeData(result.data);
      console.log(JSON.stringify({ ok: true, token: token ?? null }, null, 2));
      return;
    }
    const message = extractUpstreamMessage(result.data) ?? result.summary;
    console.log(JSON.stringify({ ok: false, status: result.status, message }, null, 2));
    return;
  }

  console.log(JSON.stringify(buildSlimInvokeResult(result), null, 2));
}

/** Uses `result.tool.key`; prefer this from `index.ts` admin handlers. */
export function printCliInvokeResult(result: ToolInvokeResult, verbose: boolean): void {
  printToolInvokeResult(result, result.tool.key, verbose);
}
