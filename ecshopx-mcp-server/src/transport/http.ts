/**
 * Streamable HTTP MCP transport（与 digios HTTP 模式对齐）。
 * 启动：ECX_MCP_HTTP_PORT=3030 node dist/transport/http.js
 * - GET / — 服务发现（JSON，无鉴权）
 * - GET /health | /healthz — liveness
 * - POST|DELETE|GET /mcp — MCP streamable HTTP
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { DEFAULT_HTTP_HOST, DEFAULT_HTTP_PORT, MCP_SERVER_NAME, MCP_SERVER_VERSION } from "../constants.js";
import {
  isAuthorizedMcpBearer,
  mcpRouteRequiresBearerAuth
} from "../http/http-auth.js";
import { buildRootDiscoveryPayload } from "../http/http-discovery.js";
import { isMcpEndpointPath, maxBodyBytes, readBodyLimited, safeJsonParse } from "../http/http-utils.js";
import { registerEcshopxTools } from "../server/registerTools.js";

function resolveHttpPort(): number {
  const raw = process.env.ECX_MCP_HTTP_PORT;
  if (raw === undefined || raw.trim() === "") {
    return DEFAULT_HTTP_PORT;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    console.error(`[ecshopx-mcp] Invalid ECX_MCP_HTTP_PORT="${raw}", falling back to ${DEFAULT_HTTP_PORT}`);
    return DEFAULT_HTTP_PORT;
  }
  return parsed;
}

const PORT = resolveHttpPort();
const HOST = process.env.ECX_MCP_HTTP_HOST?.trim() || DEFAULT_HTTP_HOST;

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff"
} as const;

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, JSON_HEADERS);
  res.end(JSON.stringify(body));
}

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  const url = req.url?.split("?")[0] ?? "/";

  if (url === "/" && (req.method === "GET" || req.method === "HEAD")) {
    if (req.method === "HEAD") {
      res.writeHead(200, JSON_HEADERS);
      res.end();
      return;
    }
    json(res, 200, buildRootDiscoveryPayload(mcpRouteRequiresBearerAuth()));
    return;
  }

  if (url === "/health" || url === "/healthz") {
    json(res, 200, {
      status: "ok",
      service: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
      transport: "streamable-http"
    });
    return;
  }

  if (!isMcpEndpointPath(url)) {
    json(res, 404, {
      error: "not_found",
      hint: "GET / for discovery, POST /mcp for MCP, GET /health for liveness"
    });
    return;
  }

  if (mcpRouteRequiresBearerAuth() && !isAuthorizedMcpBearer(req)) {
    json(res, 401, {
      error: "unauthorized",
      hint: "Set Authorization: Bearer <token> when ECX_MCP_HTTP_TOKEN is configured"
    });
    return;
  }

  let mcp: McpServer | undefined;
  let transport: StreamableHTTPServerTransport | undefined;
  let closed = false;
  const closeResources = () => {
    if (closed) {
      return;
    }
    closed = true;
    void transport?.close();
    void mcp?.close();
  };

  try {
    let parsedBody: unknown;
    if (req.method === "POST" || req.method === "DELETE") {
      const buf = await readBodyLimited(req);
      if (buf.length > 0) {
        try {
          parsedBody = safeJsonParse(buf.toString("utf8"));
        } catch {
          json(res, 400, {
            jsonrpc: "2.0",
            error: { code: -32700, message: "Parse error: invalid JSON body" },
            id: null
          });
          return;
        }
      }
    }

    mcp = new McpServer(
      {
        name: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION
      },
      {}
    );
    registerEcshopxTools(mcp);

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });
    res.once("close", closeResources);
    await mcp.connect(transport);
    await transport.handleRequest(req, res, parsedBody);
  } catch (e) {
    closeResources();
    if (e instanceof Error && e.message === "payload_too_large") {
      if (!res.headersSent) {
        json(res, 413, {
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message: `Request body too large (max ${maxBodyBytes()} bytes)`
          },
          id: null
        });
      }
      return;
    }
    if (!res.headersSent) {
      res.writeHead(500, JSON_HEADERS);
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: e instanceof Error ? e.message : String(e)
          },
          id: null
        })
      );
    }
  }
});

server.headersTimeout = 30_000;
server.requestTimeout = 60_000;

server.listen(PORT, HOST, () => {
  console.error(
    `ecshopx-mcp-server (streamable HTTP) listening on http://${HOST}:${PORT} (GET /, /health, /mcp)`
  );
  if (mcpRouteRequiresBearerAuth()) {
    console.error("ecshopx-mcp-server: ECX_MCP_HTTP_TOKEN is set — /mcp requires Authorization: Bearer");
  }
});

function shutdownHttp(signal: string): void {
  console.error(`ecshopx-mcp-server: received ${signal}, closing`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdownHttp("SIGTERM"));
process.on("SIGINT", () => shutdownHttp("SIGINT"));
