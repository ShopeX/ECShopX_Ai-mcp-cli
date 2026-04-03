export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type AuthMode = "none" | "operator_jwt" | "token_header" | "member_jwt";
export type RiskLevel = "read" | "write" | "sensitive_write";
export type ParamLocation = "path" | "query" | "body" | "header";
export type CacheScope = "none" | "session" | "workspace";

export interface CatalogParam {
  name: string;
  location: ParamLocation;
  required: boolean;
  description: string;
}

export interface CatalogEndpoint {
  method: HttpMethod;
  path: string;
  auth: AuthMode;
  refreshPath?: string;
  timeoutMs?: number;
}

export interface CatalogTool {
  key: string;
  /** English short label; align with `cliCommand` where set (e.g. goods detail). */
  title: string;
  /** Chinese short label; pairs with `title` in CLI/MCP default output. */
  titleZh?: string;
  description: string;
  /** Chinese description; pairs with `description`. */
  descriptionZh?: string;
  /**
   * Primary human CLI, e.g. `shopex goods detail` (matches C-end commands in ecshopx-cli).
   * When unset, callers may fall back to `shopex tool invoke <key>`.
   */
  cliCommand?: string;
  domain: string;
  risk: RiskLevel;
  readOnly: boolean;
  cacheScope: CacheScope;
  endpoint: CatalogEndpoint;
  params: CatalogParam[];
  outputSummaryFields: string[];
  /** When set with query `page` + `pageSize`/`page_size`, `buildRequest` fills missing page size and `page=1` if omitted. */
  defaultPageSize?: number;
  /** When set, `buildRequest` clamps `pageSize` / `page_size` to this maximum. */
  maxPageSize?: number;
  /**
   * Query keys to fill only when absent from the built request (after mapping `params` from `input`).
   * Used for storefront defaults such as `company_id` / `item_type` on H5 goods list.
   */
  defaultQuery?: Record<string, string | number | boolean>;
  /**
   * JSON body keys to fill only when absent (after mapping `params` from `input`).
   * Used for `new_login`-style POSTs that require `auth_type` / `check_type` etc.
   */
  defaultBody?: Record<string, string | number | boolean>;
  examples: string[];
  /** Phase 3: invoke must set `confirm: true` or `dryRun: true` when not a dry-run. */
  requiresConfirmation?: boolean;
}

export interface SessionState {
  baseUrl: string;
  loginAccount?: string;
  token?: string;
  memberToken?: string;
  refreshedAt?: string;
  workspaceId?: string;
}

/** Emitted after each catalog tool HTTP round-trip (Phase 2 audit hooks). */
export interface AuditEvent {
  toolKey: string;
  method: HttpMethod;
  path: string;
  status: number;
  ok: boolean;
  durationMs: number;
  at: string;
  dryRun?: boolean;
  /** Redacted argument summary (no secrets). */
  argsSummary?: string;
}

export interface InvokeOptions {
  baseUrl?: string;
  token?: string;
  session?: SessionState;
  /** When false, skip automatic GET /token/refresh on 401 (default: true). */
  refreshOnUnauthorized?: boolean;
  /**
   * Optional snake_case field names to keep in `data` (client-side projection after fetch).
   * Does not change the upstream request.
   */
  fields?: string[];
  /** Called when the invoke finishes (success or HTTP error status). */
  onAudit?: (event: AuditEvent) => void;
  /** Phase 3: skip network; return planned request in `data`. Omit when unset; `false` means explicitly skip dry-run (confirmation-required tools may throw). */
  dryRun?: boolean;
  /** Phase 3: required for `requiresConfirmation` tools when not a dry-run. */
  confirm?: boolean;
  /** Phase 3: digios-style ticket from dry_run `guard.confirm_token`; must match issued preview. */
  confirmToken?: string;
}

export interface ToolInvokeResult {
  tool: CatalogTool;
  request: {
    method: HttpMethod;
    url: string;
    query: Record<string, unknown>;
    headers?: Record<string, unknown>;
    body?: unknown;
  };
  status: number;
  data: unknown;
  summary: string;
  /** Present when a new JWT was obtained via refresh (caller should persist to session). */
  refreshedToken?: string;
  /** True when the successful response was served from session cache. */
  fromCache?: boolean;
  /** True when no HTTP request was sent (dry-run). */
  dryRun?: boolean;
  /**
   * True when dry-run was applied because the tool requires confirmation and no confirm/confirm_token/dry_run was passed
   * (digios-style default preview).
   */
  implicitDryRun?: boolean;
}
