import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from "../constants.js";

/** 供 `GET /` 返回，不含密钥；`mcp_requires_bearer` 与是否配置 `ECX_MCP_HTTP_TOKEN` 一致。 */
export function buildRootDiscoveryPayload(mcpRequiresBearer: boolean): Record<string, unknown> {
  return {
    service: MCP_SERVER_NAME,
    version: MCP_SERVER_VERSION,
    transport: "streamable-http",
    endpoints: {
      health: "/health",
      healthz: "/healthz",
      mcp: "/mcp"
    },
    mcp_requires_bearer: mcpRequiresBearer
  };
}
