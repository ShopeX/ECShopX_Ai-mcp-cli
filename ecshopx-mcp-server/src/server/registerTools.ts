import { unlink } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  type AuditEvent,
  buildSessionCacheScopeKey,
  catalogToolForPublicView,
  DEFAULT_SESSION_PATH,
  EcshopxApiClient,
  TokenManager,
  allCatalog,
  invokeWithSessionCache,
  redactStructuredApiPayload,
  SessionCache
} from "ecshopx-agent-core";
import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from "../constants.js";
import { loadEcshopxMcpConfig } from "../config/loadConfig.js";
import { formatMcpToolError } from "./errors.js";
import { currentGovernorLimits, ExecutionGovernor } from "./governor.js";
import { presentStructuredData } from "./responsePolicy.js";

const client = new EcshopxApiClient();
const tokenManager = new TokenManager();
const governor = new ExecutionGovernor();

/** Shared across stdio and HTTP workers so cache metrics stay meaningful. */
const sharedSessionCache = new SessionCache();

/** 固定元工具数量：server_info、catalog_list、session_clear（与 digios 固定工具分层一致）。 */
const META_TOOL_KEYS = ["ecshopx_server_info", "ecshopx_catalog_list", "ecshopx_session_clear"] as const;
const META_TOOL_COUNT = META_TOOL_KEYS.length;

function resolveCatalog() {
  const cfg = loadEcshopxMcpConfig();
  const keys = cfg.staticToolKeys;
  if (!keys?.length) {
    return { catalog: allCatalog, config: cfg };
  }
  const set = new Set(keys);
  const filtered = allCatalog.filter((t) => set.has(t.key));
  if (filtered.length === 0 && allCatalog.length > 0) {
    console.error("[ecshopx-mcp] staticToolKeys 未匹配任何 catalog 项，回退为完整 catalog");
    return { catalog: allCatalog, config: cfg };
  }
  return { catalog: filtered, config: cfg };
}

async function persistRefreshedToken(
  refreshedToken: string | undefined,
  authMode: "none" | "operator_jwt" | "token_header" | "member_jwt"
): Promise<void> {
  if (!refreshedToken) {
    return;
  }
  const current = await tokenManager.loadMerged();
  if (!current?.baseUrl) {
    return;
  }
  await tokenManager.save({
    ...current,
    token: authMode === "member_jwt" ? current.token : refreshedToken,
    memberToken: authMode === "member_jwt" ? refreshedToken : current.memberToken,
    refreshedAt: new Date().toISOString()
  });
}

function envFlag(name: string): boolean {
  const v = process.env[name];
  return v !== undefined && v !== "" && v !== "0" && v.toLowerCase() !== "false";
}

function maskEnvSet(name: string): boolean {
  const v = process.env[name];
  return v !== undefined && v !== "";
}

/**
 * 注册 digios 风格的固定元工具 + config 白名单过滤后的业务 catalog。
 * @param sessionCache - 默认进程级共享（stdio + HTTP 共用指标）。
 */
export function registerEcshopxTools(server: McpServer, sessionCache: SessionCache = sharedSessionCache): void {
  const { catalog } = resolveCatalog();

  const commonMetaShape = {
    base_url: z.string().url().optional().describe("Optional ECShopX base URL override."),
    access_token: z.string().optional().describe("Optional operator JWT override."),
    member_access_token: z.string().optional().describe("Optional member JWT override for front-end member tools."),
    max_response_items: z
      .number()
      .int()
      .positive()
      .max(20)
      .optional()
      .describe("Optional compact-response cap. Lower values reduce token usage further."),
    fields: z
      .array(z.string())
      .optional()
      .describe("Optional snake_case keys to keep in response data (client-side projection)."),
    dry_run: z
      .boolean()
      .optional()
      .describe("If true, do not send HTTP; return the planned request only (Phase 3)."),
    confirm: z
      .boolean()
      .optional()
      .describe("Set true for destructive tools that require confirmation when not dry_run."),
    confirm_token: z
      .string()
      .optional()
      .describe("Digios-style: use guard.confirm_token from a prior dry_run on requiresConfirmation tools.")
  };

  server.registerTool(
    "ecshopx_server_info",
    {
      title: "ECShopX MCP Server Info",
      description:
        "Returns MCP server name/version, exposed tool count, cache metrics, and non-secret environment hints (digios-style meta).",
      inputSchema: z.object({}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async () => {
      const metrics = sessionCache.getMetrics();
      const structuredContent: Record<string, unknown> = {
        server: { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
        tools_registered: catalog.length + META_TOOL_COUNT,
        meta_tools: [...META_TOOL_KEYS],
        business_tools: catalog.length,
        cache_metrics: metrics,
        governor: governor.getMetrics(),
        env: {
          ECX_BASE_URL: maskEnvSet("ECX_BASE_URL"),
          ECX_ACCESS_TOKEN: maskEnvSet("ECX_ACCESS_TOKEN"),
          ECX_MEMBER_ACCESS_TOKEN: maskEnvSet("ECX_MEMBER_ACCESS_TOKEN"),
          ECX_MCP_AUDIT: envFlag("ECX_MCP_AUDIT"),
          ECX_GUARD_ALL_WRITES: envFlag("ECX_GUARD_ALL_WRITES"),
          ECX_MCP_CONFIG_PATH: Boolean(process.env.ECX_MCP_CONFIG_PATH),
          ECX_MCP_HTTP_PORT: process.env.ECX_MCP_HTTP_PORT ?? "(default)",
          ECX_MCP_MAX_UPSTREAM_TIMEOUT_MS: process.env.ECX_MCP_MAX_UPSTREAM_TIMEOUT_MS ?? "(catalog default)",
          ECX_MCP_COMPACT_MAX_ITEMS: process.env.ECX_MCP_COMPACT_MAX_ITEMS ?? "5",
          ECX_MCP_MAX_CONCURRENCY: String(currentGovernorLimits().maxConcurrency)
        }
      };
      return {
        content: [
          {
            type: "text",
            text: `ecshopx-mcp-server: ${catalog.length} business tools + ${META_TOOL_COUNT} meta tools. Cache hits=${metrics.hits} misses=${metrics.misses}.`
          }
        ],
        structuredContent
      };
    }
  );

  server.registerTool(
    "ecshopx_catalog_list",
    {
      title: "ECShopX MCP Catalog List",
      description:
        "Lists currently registered business tools (key, title, domain) from the active catalog / config whitelist — digios-style introspection without Swagger refresh.",
      inputSchema: z.object({}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async () => {
      const tools = catalog.map((t) => ({
        key: t.key,
        title: t.title,
        domain: t.domain,
        read_only: t.readOnly,
        risk: t.risk
      }));
      const structuredContent: Record<string, unknown> = {
        count: tools.length,
        tools
      };
      return {
        content: [
          {
            type: "text",
            text: `Catalog: ${tools.length} business tools (see structuredContent.tools).`
          }
        ],
        structuredContent
      };
    }
  );

  server.registerTool(
    "ecshopx_session_clear",
    {
      title: "ECShopX Session Clear",
      description:
        "Clears in-memory MCP session cache; optionally deletes on-disk session file (.openclaw/ecshopx/session.json). Similar intent to digios_auth_logout.",
      inputSchema: z.object({
        clear_disk_session: z
          .boolean()
          .optional()
          .describe("If true, delete persisted session file (DEFAULT_SESSION_PATH).")
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async (params) => {
      const clearDisk = (params as { clear_disk_session?: boolean }).clear_disk_session === true;
      sessionCache.clear();
      let disk = "unchanged";
      if (clearDisk) {
        try {
          await unlink(DEFAULT_SESSION_PATH);
          disk = "deleted";
        } catch {
          disk = "absent_or_error";
        }
      }
      const structuredContent = {
        in_memory_cache: "cleared",
        disk_session: disk,
        path: DEFAULT_SESSION_PATH
      };
      return {
        content: [
          {
            type: "text",
            text: `Session cache cleared. Disk session: ${disk}.`
          }
        ],
        structuredContent
      };
    }
  );

  for (const tool of catalog) {
    const shape: Record<string, z.ZodTypeAny> = { ...commonMetaShape };

    for (const param of tool.params) {
      let schema: z.ZodTypeAny = z.union([z.string(), z.number(), z.boolean()]).describe(param.description);
      if (!param.required) {
        schema = schema.optional();
      }
      shape[param.name] = schema;
    }

    server.registerTool(
      tool.key,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: z.object(shape),
        annotations: {
          readOnlyHint: tool.readOnly,
          destructiveHint: tool.risk !== "read",
          idempotentHint: tool.endpoint.method === "GET",
          openWorldHint: true
        }
      },
      async (params) => {
        try {
          const {
            base_url,
            access_token,
            member_access_token,
            max_response_items,
            fields,
            dry_run,
            confirm,
            confirm_token,
            ...input
          } = params as Record<
            string,
            unknown
          >;
          const session = await tokenManager.loadMerged();
          const baseUrl =
            typeof base_url === "string" ? base_url : (process.env.ECX_BASE_URL ?? session?.baseUrl);
          const operatorToken =
            typeof access_token === "string" ? access_token : (process.env.ECX_ACCESS_TOKEN ?? session?.token);
          const memberToken =
            typeof member_access_token === "string"
              ? member_access_token
              : (process.env.ECX_MEMBER_ACCESS_TOKEN ?? session?.memberToken);
          const token = tool.endpoint.auth === "member_jwt" ? memberToken : operatorToken;
          const invokeOptionsBase = {
            baseUrl,
            token,
            session: session ?? undefined
          };
          const canUseStale =
            tool.readOnly &&
            dry_run !== true &&
            !(Array.isArray(fields) && fields.length > 0);
          const staleScopeKey = buildSessionCacheScopeKey(tool, invokeOptionsBase);
          const permit = governor.tryAcquire(tool);
          if (!permit.ok) {
            const stale = canUseStale ? getStaleCache(sessionCache, tool, input, staleScopeKey) : null;
            if (stale) {
              const degraded = presentStructuredData(
                tool,
                redactStructuredApiPayload(tool.key, stale.data),
                typeof max_response_items === "number" ? max_response_items : undefined
              );
              return {
                content: [
                  {
                    type: "text",
                    text: `${tool.key} degraded to stale cache because MCP is ${permit.reason}. ${stale.summary}`
                  }
                ],
                structuredContent: {
                  tool: catalogToolForPublicView(tool),
                  status: stale.status,
                  summary: stale.summary,
                  degraded_reason: permit.reason,
                  data: degraded.data,
                  response_meta: { ...degraded.responseMeta, degraded: true, degraded_reason: permit.reason, stale: true },
                  from_cache: true,
                  dry_run: false,
                  implicit_dry_run: false,
                  cache_metrics: sessionCache.getMetrics(),
                  governor: governor.getMetrics()
                }
              };
            }
            throw new Error(permit.reason === "busy" ? "mcp_busy" : "mcp_rate_limited");
          }

          const invokeOptions = {
            baseUrl,
            token,
            session: session ?? undefined,
            fields: Array.isArray(fields) ? (fields as string[]) : undefined,
            dryRun: typeof dry_run === "boolean" ? dry_run : undefined,
            confirm: typeof confirm === "boolean" ? confirm : undefined,
            confirmToken: typeof confirm_token === "string" ? confirm_token : undefined,
            onAudit:
              process.env.ECX_MCP_AUDIT === "1"
                ? (ev: AuditEvent) => {
                    const extra = [ev.argsSummary ? `args=${ev.argsSummary}` : "", ev.dryRun ? "dry_run" : ""]
                      .filter(Boolean)
                      .join(" ");
                    console.error(
                      `[ecshopx-audit] ${ev.toolKey} ${ev.method} ${ev.path} ${ev.status} ${ev.durationMs}ms${extra ? ` ${extra}` : ""}`
                    );
                  }
                : undefined
          };

          try {
            const result = await invokeWithSessionCache(client, sessionCache, tool.key, input, invokeOptions);

            await persistRefreshedToken(result.refreshedToken, tool.endpoint.auth);

            const dataForStruct = redactStructuredApiPayload(tool.key, result.data);
            const presented = presentStructuredData(
              tool,
              dataForStruct,
              typeof max_response_items === "number" ? max_response_items : undefined
            );

            const structuredContent: Record<string, unknown> = {
              tool: catalogToolForPublicView(tool),
              status: result.status,
              summary: result.summary,
              data: presented.data,
              response_meta: presented.responseMeta,
              from_cache: result.fromCache ?? false,
              dry_run: result.dryRun ?? false,
              implicit_dry_run: result.implicitDryRun ?? false,
              cache_metrics: sessionCache.getMetrics(),
              governor: governor.getMetrics()
            };

            const cacheNote = result.fromCache ? " (cached)" : "";
            const dryNote = result.dryRun ? (result.implicitDryRun ? " (dry-run, default preview)" : " (dry-run)") : "";
            const compactNote = presented.responseMeta.truncated ? " (compact)" : "";
            const countNote =
              typeof presented.responseMeta.item_count === "number"
                ? ` Items=${presented.responseMeta.item_count}.`
                : "";

            return {
              content: [
                {
                  type: "text",
                  text: `${tool.key} completed with HTTP ${result.status}${cacheNote}${dryNote}${compactNote}.${countNote} ${result.summary}`
                }
              ],
              structuredContent
            };
          } catch (error) {
            const stale = canUseStale && isDegradeableError(error) ? getStaleCache(sessionCache, tool, input, staleScopeKey) : null;
            if (stale) {
              const degraded = presentStructuredData(
                tool,
                redactStructuredApiPayload(tool.key, stale.data),
                typeof max_response_items === "number" ? max_response_items : undefined
              );
              return {
                content: [
                  {
                    type: "text",
                    text: `${tool.key} degraded to stale cache after ${errorMessage(error)}. ${stale.summary}`
                  }
                ],
                structuredContent: {
                  tool: catalogToolForPublicView(tool),
                  status: stale.status,
                  summary: stale.summary,
                  degraded_reason: errorMessage(error),
                  data: degraded.data,
                  response_meta: { ...degraded.responseMeta, degraded: true, degraded_reason: errorMessage(error), stale: true },
                  from_cache: true,
                  dry_run: false,
                  implicit_dry_run: false,
                  cache_metrics: sessionCache.getMetrics(),
                  governor: governor.getMetrics()
                }
              };
            }
            throw error;
          } finally {
            permit.release();
          }
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: formatMcpToolError(tool.key, error)
              }
            ]
          };
        }
      }
    );
  }
}

function isDegradeableError(error: unknown): boolean {
  const message = errorMessage(error);
  return message === "upstream_timeout" || message === "mcp_busy" || message === "mcp_rate_limited";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function getStaleCache(
  cache: SessionCache,
  tool: (typeof allCatalog)[number],
  input: Record<string, unknown>,
  scopeKey: string
): { status: number; data: unknown; summary: string } | null {
  const maybe = cache as SessionCache & {
    getStale?: (
      toolArg: (typeof allCatalog)[number],
      inputArg: Record<string, unknown>,
      scopeKeyArg?: string
    ) => {
      status: number;
      data: unknown;
      summary: string;
    } | null;
  };
  return maybe.getStale ? maybe.getStale(tool, input, scopeKey) : null;
}
