import type { SessionState } from "ecshopx-agent-core";
import { maskSessionForDisplay } from "ecshopx-agent-core";

function maskSecret(value: string | undefined): string {
  if (value === undefined || value === "") {
    return "(unset)";
  }
  if (value.length < 12) {
    return "[set]";
  }
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

/**
 * 非敏感快照：用于 `shopex env` 与 MCP/Docker 排障（不落盘密钥）。
 */
export function buildEnvSnapshot(session: SessionState | null): Record<string, unknown> {
  return {
    ECX_BASE_URL: process.env.ECX_BASE_URL ?? "(unset)",
    ECX_ACCESS_TOKEN: maskSecret(process.env.ECX_ACCESS_TOKEN),
    ECX_MEMBER_ACCESS_TOKEN: maskSecret(process.env.ECX_MEMBER_ACCESS_TOKEN),
    ECX_WORKSPACE_ID: process.env.ECX_WORKSPACE_ID ?? "(unset)",
    ECX_GUARD_ALL_WRITES: process.env.ECX_GUARD_ALL_WRITES ?? "(unset)",
    ECX_MCP_AUDIT: process.env.ECX_MCP_AUDIT ?? "(unset)",
    ECX_MCP_HTTP_HOST: process.env.ECX_MCP_HTTP_HOST ?? "(unset)",
    ECX_MCP_HTTP_PORT: process.env.ECX_MCP_HTTP_PORT ?? "(unset)",
    ECX_MCP_HTTP_TOKEN: maskSecret(process.env.ECX_MCP_HTTP_TOKEN),
    ECX_MCP_CONFIG_PATH: process.env.ECX_MCP_CONFIG_PATH ?? "(unset)",
    ECX_MCP_MAX_BODY_BYTES: process.env.ECX_MCP_MAX_BODY_BYTES ?? "(unset)",
    ECX_CONFIRM_TOKEN_TTL_MS: process.env.ECX_CONFIRM_TOKEN_TTL_MS ?? "(unset)",
    ECX_OPENAPI_URL: process.env.ECX_OPENAPI_URL ?? "(unset)",
    session: maskSessionForDisplay(session)
  };
}
