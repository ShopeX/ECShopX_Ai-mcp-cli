import { isEcshopxUserError } from "ecshopx-agent-core";

/**
 * MCP tool 错误文案（可操作、不泄露堆栈），与 CLI `EcshopxUserError` / `main().catch` 行为对齐。
 */
export function formatMcpToolError(toolKey: string, error: unknown): string {
  if (isEcshopxUserError(error)) {
    return error.message;
  }

  const msg = error instanceof Error ? error.message : String(error);

  if (msg.includes("Missing baseUrl")) {
    return [
      `[${toolKey}] No API base URL configured.`,
      `Cause: ECX_BASE_URL / session / base_url missing.`,
      `Next: set env ECX_BASE_URL, or pass base_url in tool params, or run \`shopex auth login\` and keep .openclaw/ecshopx/session.json.`
    ].join(" ");
  }

  if (msg.includes("requires confirm=true") || msg.includes("dry_run=true") || msg.includes("confirm_token")) {
    return [
      `[${toolKey}] Confirmation required for this action.`,
      `Cause: requiresConfirmation tool without confirm/dry_run/valid confirm_token.`,
      `Next: pass dry_run=true to get guard.confirm_token, then repeat with confirm_token; or pass confirm=true; or dry_run=true for preview only.`
    ].join(" ");
  }

  if (msg.includes("Unknown catalog tool")) {
    return [`[${toolKey}] Unknown tool key.`, `Next: use shopex catalog list or shopex catalog export.`].join(" ");
  }

  if (msg.includes("mcp_busy")) {
    return [
      `[${toolKey}] MCP is busy right now.`,
      `Cause: concurrency protection rejected the request to keep the service healthy.`,
      `Next: retry shortly, or reduce parallel agent calls.`
    ].join(" ");
  }

  if (msg.includes("mcp_rate_limited")) {
    return [
      `[${toolKey}] MCP rate limit reached.`,
      `Cause: too many requests in the current protection window.`,
      `Next: retry shortly, or batch fewer requests at a time.`
    ].join(" ");
  }

  if (msg.includes("upstream_timeout")) {
    return [
      `[${toolKey}] Upstream API timed out.`,
      `Cause: upstream response exceeded the configured timeout budget.`,
      `Next: retry later, narrow the request scope, or rely on cached/stale reads when available.`
    ].join(" ");
  }

  return [`[${toolKey}]`, msg].join(" ");
}
