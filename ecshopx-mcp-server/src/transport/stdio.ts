import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from "../constants.js";
import { registerEcshopxTools } from "../server/registerTools.js";

/** stdio 入口（本地 Agent / Cursor MCP），与 digios-mcp transport 分层一致。 */
export async function startStdioTransport(): Promise<void> {
  const server = new McpServer({
    name: MCP_SERVER_NAME,
    version: MCP_SERVER_VERSION
  });
  registerEcshopxTools(server);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
