import { summarizeArgsForAudit } from "../runtime/auditArgs.js";
import { confirmTokenStore } from "../runtime/confirmTokenStore.js";
import { applyFieldsProjection } from "../runtime/project.js";
import { summarizePayload } from "../runtime/summary.js";
import { EcshopxUserError } from "../runtime/userError.js";
import type { CatalogTool, InvokeOptions, ToolInvokeResult } from "../types.js";

/**
 * `requiresConfirmation` 或 `ECX_GUARD_ALL_WRITES=1` 时对 POST/PUT/PATCH/DELETE 走 digios 式首次 dry_run + guard.confirm_token。
 */
export function toolRequiresWriteGuard(tool: CatalogTool, env: NodeJS.ProcessEnv = process.env): boolean {
  if (tool.requiresConfirmation) {
    return true;
  }
  if (env.ECX_GUARD_ALL_WRITES !== "1") {
    return false;
  }
  const m = tool.endpoint.method;
  if (!(m === "POST" || m === "PUT" || m === "PATCH" || m === "DELETE")) {
    return false;
  }
  /** 登录不能走「首次 dry_run + confirm_token」否则会阻断正常登录。 */
  if (tool.key === "ecshopx_auth_login" || tool.key === "ecshopx_member_auth_login") {
    return false;
  }
  return true;
}

/**
 * Joins `baseUrl` with `/api${apiPath}` while preserving any path prefix configured on `baseUrl`
 * (e.g. `https://example.com/ecshopx/` + `/h5app/wxapp/goods/items` -> `https://example.com/ecshopx/api/h5app/wxapp/goods/items`).
 */
export function buildApiUrl(baseUrl: string, apiPath: string): URL {
  const normalizedBase = ensureTrailingSlashRemoved(baseUrl.trim());
  const normalizedPath = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  const parsed = new URL(normalizedBase);
  const basePath = parsed.pathname.replace(/\/+$/, "");
  parsed.pathname = `${basePath}/api${normalizedPath}`;
  parsed.search = "";
  parsed.hash = "";
  return parsed;
}

async function parseResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) {
    return null;
  }
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  const isJson = contentType.includes("application/json") || contentType.includes("+json");
  if (typeof response.text === "function") {
    const text = await response.text();
    if (text.length === 0) {
      return null;
    }
    if (isJson) {
      try {
        return JSON.parse(text) as unknown;
      } catch {
        return text;
      }
    }
    return text;
  }
  if (isJson && typeof response.json === "function") {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  return null;
}

function extractTokenFromResponse(response: Response, data: unknown): string | null {
  const headerAuth = response.headers.get("authorization") ?? response.headers.get("Authorization");
  if (headerAuth?.toLowerCase().startsWith("bearer ")) {
    const trimmed = headerAuth.slice(7).trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return extractTokenFromEnvelope(data);
}

export class EcshopxApiClient {
  async invoke(tool: CatalogTool, input: Record<string, unknown>, options: InvokeOptions = {}): Promise<ToolInvokeResult> {
    const started = Date.now();
    const baseUrl = options.baseUrl ?? options.session?.baseUrl;
    if (!baseUrl) {
      throw new EcshopxUserError(
        "Missing baseUrl. Pass it explicitly, set ECX_BASE_URL, or load session state (e.g. shopex auth login)."
      );
    }

    const fields = options.fields ?? extractFieldsFromInput(input);
    const rawDry = options.dryRun ?? input.dry_run ?? input._dry_run;
    let dryRun = rawDry === true;
    let implicitDryRun = false;
    const confirm = Boolean(options.confirm ?? input.confirm ?? input._confirm);
    const confirmTokenRaw =
      options.confirmToken ??
      (typeof input.confirm_token === "string" ? input.confirm_token : undefined);
    const requestInput = stripMetaInputKeys(input);

    const tokenOk =
      typeof confirmTokenRaw === "string" &&
      confirmTokenRaw.length > 0 &&
      confirmTokenStore.verifyAndConsume(tool.key, requestInput, confirmTokenRaw);

    const guardRequired = toolRequiresWriteGuard(tool);

    if (guardRequired && !dryRun && !confirm && !tokenOk) {
      if (rawDry === false) {
        throw new EcshopxUserError(
          `Tool "${tool.key}" requires confirm=true, or dry_run=true for a no-network preview, or confirm_token from that preview.`
        );
      }
      dryRun = true;
      implicitDryRun = true;
    }

    const { path, query, headers: requestHeaders, body } = buildRequest(tool, requestInput);
    const url = buildApiUrl(baseUrl, path);

    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }

    const argsSummary = summarizeArgsForAudit(requestInput);

    if (dryRun) {
      options.onAudit?.({
        toolKey: tool.key,
        method: tool.endpoint.method,
        path: tool.endpoint.path,
        status: 0,
        ok: true,
        durationMs: Date.now() - started,
        at: new Date().toISOString(),
        dryRun: true,
        argsSummary
      });
      const baseData: Record<string, unknown> = {
        dry_run: true,
        method: tool.endpoint.method,
        url: url.toString(),
        query,
        headers: requestHeaders,
        body
      };
      if (implicitDryRun) {
        baseData.implicit_dry_run = true;
      }
      if (guardRequired) {
        const issued = confirmTokenStore.issue(tool.key, requestInput);
        baseData.guard = {
          confirm_token: issued.token,
          expires_at: new Date(issued.expiresAtMs).toISOString()
        };
      }
      return {
        tool,
        request: {
          method: tool.endpoint.method,
          url: url.toString(),
          query,
          headers: requestHeaders,
          body
        },
        status: 200,
        data: baseData,
        summary: implicitDryRun
          ? "dry-run: request not sent (default preview for confirmation-required tool)"
          : "dry-run: request not sent",
        dryRun: true,
        implicitDryRun: implicitDryRun || undefined
      };
    }

    const sessionToken = tool.endpoint.auth === "member_jwt" ? options.session?.memberToken : options.session?.token;
    let token = options.token ?? sessionToken;
    const refreshOn401 = options.refreshOnUnauthorized !== false;
    const timeoutMs = effectiveTimeoutMs(tool);

    const attempt = async (bearer: string | undefined): Promise<{
      response: Response;
      data: unknown;
    }> => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort("upstream_timeout"), timeoutMs);
      timeout.unref?.();
      const headers: Record<string, string> = {
        Accept: "application/json"
      };

      for (const [key, value] of Object.entries(requestHeaders)) {
        if (value !== undefined && value !== null && value !== "") {
          headers[key] = String(value);
        }
      }

      if (bearer && tool.endpoint.auth !== "none") {
        headers.Authorization = bearer.startsWith("Bearer ") ? bearer : `Bearer ${bearer}`;
      }
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      try {
        const response = await fetch(url.toString(), {
          method: tool.endpoint.method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal
        });

        const data = await parseResponseBody(response);
        return { response, data };
      } catch (error) {
        if (isAbortError(error)) {
          throw new Error("upstream_timeout");
        }
        throw error;
      } finally {
        clearTimeout(timeout);
      }
    };

    let { response, data } = await attempt(token);

    let refreshedToken: string | undefined;

    if (tool.endpoint.path === "/token/refresh" && response.status >= 200 && response.status < 300) {
      const explicitRefreshed = extractTokenFromResponse(response, data);
      if (explicitRefreshed) {
        refreshedToken = explicitRefreshed;
      }
    }

    if (
      response.status === 401 &&
      refreshOn401 &&
      tool.endpoint.auth !== "none" &&
      token &&
      tool.endpoint.path !== "/token/refresh"
    ) {
      const newToken = await tryRefreshJwt(baseUrl, token, tool.endpoint.refreshPath ?? "/token/refresh", timeoutMs);
      if (newToken) {
        refreshedToken = newToken;
        token = newToken;
        const retry = await attempt(token);
        response = retry.response;
        data = retry.data;
      }
    }

    const projected =
      fields?.length && response.status >= 200 && response.status < 300
        ? applyFieldsProjection(data, fields)
        : data;

    const summary = summarizePayload(extractDataNode(projected), tool.outputSummaryFields);

    options.onAudit?.({
      toolKey: tool.key,
      method: tool.endpoint.method,
      path: tool.endpoint.path,
      status: response.status,
      ok: response.status >= 200 && response.status < 300,
      durationMs: Date.now() - started,
      at: new Date().toISOString(),
      dryRun: false,
      argsSummary
    });

    return {
      tool,
      request: {
        method: tool.endpoint.method,
        url: url.toString(),
        query,
        headers: requestHeaders,
        body
      },
      status: response.status,
      data: projected,
      summary,
      refreshedToken
    };
  }
}

/** Reserved keys removed from upstream request; `fields` drives projection only. */
const META_INPUT_KEYS = new Set([
  "fields",
  "_fields",
  "dry_run",
  "_dry_run",
  "confirm",
  "_confirm",
  "confirm_token"
]);

function extractFieldsFromInput(input: Record<string, unknown>): string[] | undefined {
  const raw = input.fields ?? input._fields;
  if (raw === undefined || raw === null) {
    return undefined;
  }
  if (Array.isArray(raw) && raw.every((x) => typeof x === "string")) {
    return raw as string[];
  }
  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return undefined;
}

/** Strips `fields` / `_fields` so they are not sent upstream (projection only). */
export function stripMetaInputKeys(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (!META_INPUT_KEYS.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

async function tryRefreshJwt(
  baseUrl: string,
  currentToken: string,
  refreshPath: string,
  timeoutMs: number
): Promise<string | null> {
  const url = buildApiUrl(baseUrl, refreshPath);
  const auth = currentToken.startsWith("Bearer ") ? currentToken : `Bearer ${currentToken}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort("upstream_timeout"), timeoutMs);
  timeout.unref?.();

  try {
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json", Authorization: auth },
      signal: controller.signal
    });

    if (!response.ok) {
      return null;
    }

    const data = await parseResponseBody(response);
    return extractTokenFromResponse(response, data);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function extractTokenFromEnvelope(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  const inner = record.data;
  if (inner && typeof inner === "object") {
    const token = (inner as Record<string, unknown>).token;
    if (typeof token === "string" && token.length > 0) {
      return token;
    }
  }
  const direct = record.token;
  return typeof direct === "string" && direct.length > 0 ? direct : null;
}

/** Coerce list page size to an integer in [1, max] (upstream may send strings). */
function clampPageSizeValue(value: unknown, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    return 1;
  }
  const f = Math.floor(n);
  if (f < 1) {
    return 1;
  }
  return Math.min(f, max);
}

export function buildRequest(tool: CatalogTool, input: Record<string, unknown>): {
  path: string;
  query: Record<string, unknown>;
  headers: Record<string, unknown>;
  body?: Record<string, unknown>;
} {
  let path = tool.endpoint.path;
  const query: Record<string, unknown> = {};
  const headers: Record<string, unknown> = {};
  const body: Record<string, unknown> = {};

  for (const param of tool.params) {
    const value = input[param.name];
    if (value === undefined || value === null || value === "") {
      if (param.required) {
        throw new EcshopxUserError(`Missing required parameter: ${param.name}`);
      }
      continue;
    }

    if (param.location === "path") {
      path = path.replace(`{${param.name}}`, encodeURIComponent(String(value)));
      continue;
    }

    if (param.location === "query") {
      query[param.name] = value;
      continue;
    }

    if (param.location === "header") {
      headers[param.name] = value;
      continue;
    }

    body[param.name] = value;
  }

  if (tool.defaultBody) {
    for (const [key, value] of Object.entries(tool.defaultBody)) {
      if (body[key] === undefined) {
        body[key] = value;
      }
    }
  }

  if (tool.defaultQuery) {
    for (const [key, value] of Object.entries(tool.defaultQuery)) {
      if (query[key] === undefined) {
        query[key] = value;
      }
    }
  }

  const hasPaginationDefaults =
    tool.defaultPageSize != null && typeof tool.defaultPageSize === "number" && tool.defaultPageSize > 0;
  if (hasPaginationDefaults && query.page_size === undefined && query.pageSize === undefined) {
    if (tool.params.some((param) => param.location === "query" && param.name === "pageSize")) {
      query.pageSize = tool.defaultPageSize;
    } else {
      query.page_size = tool.defaultPageSize;
    }
  }

  const hasPageQuery = tool.params.some((p) => p.location === "query" && p.name === "page");
  if (hasPaginationDefaults && hasPageQuery && query.page === undefined) {
    query.page = 1;
  }

  if (tool.maxPageSize != null && typeof tool.maxPageSize === "number" && tool.maxPageSize > 0) {
    if (query.pageSize !== undefined) {
      query.pageSize = clampPageSizeValue(query.pageSize, tool.maxPageSize);
    }
    if (query.page_size !== undefined) {
      query.page_size = clampPageSizeValue(query.page_size, tool.maxPageSize);
    }
  }

  return {
    path,
    query,
    headers,
    body: Object.keys(body).length > 0 ? body : undefined
  };
}

function extractDataNode(payload: unknown): unknown {
  if (!payload || typeof payload !== "object") {
    return payload;
  }

  const record = payload as Record<string, unknown>;
  return record.data ?? payload;
}

function ensureTrailingSlashRemoved(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function effectiveTimeoutMs(tool: CatalogTool): number {
  const configured = tool.endpoint.timeoutMs ?? 15000;
  const rawClamp = process.env.ECX_MCP_MAX_UPSTREAM_TIMEOUT_MS;
  const clamp = rawClamp ? Number(rawClamp) : NaN;
  if (Number.isFinite(clamp) && clamp > 0) {
    return Math.min(configured, clamp);
  }
  return configured;
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const maybe = error as { name?: string; message?: string };
  return maybe.name === "AbortError" || maybe.message === "upstream_timeout";
}
