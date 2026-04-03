import { backendAgentCatalog } from "../catalog/backendAgentCatalog.js";
import type { CatalogTool } from "../types.js";

const HTTP_OPS = new Set(["get", "post", "put", "patch", "delete"]);

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/**
 * Catalog paths are stored without the `/api` prefix; HTTP client prefixes `/api`.
 * Normalize to a single form for comparison with OpenAPI path keys.
 */
export function catalogPathToApiPrefix(catalogPath: string): string {
  const s = catalogPath.startsWith("/") ? catalogPath : `/${catalogPath}`;
  if (s === "/api" || s.startsWith("/api/")) {
    return s;
  }
  return `/api${s}`;
}

export function operationKey(method: string, apiPath: string): string {
  return `${method.toUpperCase()}:${apiPath}`;
}

/** Join Swagger 2 `basePath` with a paths key. */
export function joinBasePath(basePath: string, pathKey: string): string {
  const p = pathKey.startsWith("/") ? pathKey : `/${pathKey}`;
  const b = basePath.replace(/\/$/, "");
  if (!b) {
    return p;
  }
  if (p.startsWith(b) || p.startsWith(b + "/")) {
    return p;
  }
  return `${b}${p}`;
}

/**
 * Collect `METHOD:/api/...` keys from OpenAPI 2.x / 3.x `paths` (and Swagger 2 `basePath`).
 */
export function collectOpenApiOperationKeys(doc: unknown): Set<string> {
  const out = new Set<string>();
  if (!isRecord(doc)) {
    return out;
  }
  const basePath = typeof doc.basePath === "string" ? doc.basePath : "";
  const paths = doc.paths;
  if (!isRecord(paths)) {
    return out;
  }
  for (const [pathKey, item] of Object.entries(paths)) {
    if (!isRecord(item)) {
      continue;
    }
    const combined = basePath ? joinBasePath(basePath, pathKey) : pathKey;
    const withSlash = combined.startsWith("/") ? combined : `/${combined}`;
    const normalized = catalogPathToApiPrefix(withSlash);
    for (const method of Object.keys(item)) {
      if (!HTTP_OPS.has(method.toLowerCase())) {
        continue;
      }
      if (item[method] === undefined) {
        continue;
      }
      out.add(operationKey(method, normalized));
    }
  }
  return out;
}

export interface CatalogOpenapiDiff {
  openapi_version: string | null;
  swagger_version: string | null;
  operations_in_openapi: number;
  catalog_tools: number;
  matched: Array<{ tool_key: string; method: string; path: string; op_key: string }>;
  missing_in_openapi: Array<{ tool_key: string; method: string; path: string; op_key: string }>;
  /** Sample of OpenAPI operations not present in first-wave catalog (capped). */
  extra_in_openapi_sample: string[];
  extra_in_openapi_total: number;
}

const EXTRA_SAMPLE_CAP = 40;

export function diffBackendCatalogVsOpenApi(doc: unknown): CatalogOpenapiDiff {
  const ops = collectOpenApiOperationKeys(doc);
  let openapiVersion: string | null = null;
  let swaggerVersion: string | null = null;
  if (isRecord(doc)) {
    if (typeof doc.openapi === "string") {
      openapiVersion = doc.openapi;
    }
    if (typeof doc.swagger === "string") {
      swaggerVersion = doc.swagger;
    }
  }

  const matched: CatalogOpenapiDiff["matched"] = [];
  const missing: CatalogOpenapiDiff["missing_in_openapi"] = [];

  const catalogKeys = new Set<string>();
  for (const tool of backendAgentCatalog) {
    const apiPath = catalogPathToApiPrefix(tool.endpoint.path);
    const opKey = operationKey(tool.endpoint.method, apiPath);
    catalogKeys.add(opKey);
    if (ops.has(opKey)) {
      matched.push({
        tool_key: tool.key,
        method: tool.endpoint.method,
        path: tool.endpoint.path,
        op_key: opKey
      });
    } else {
      missing.push({
        tool_key: tool.key,
        method: tool.endpoint.method,
        path: tool.endpoint.path,
        op_key: opKey
      });
    }
  }

  const extras: string[] = [];
  for (const k of ops) {
    if (!catalogKeys.has(k)) {
      extras.push(k);
    }
  }
  extras.sort();
  const extraTotal = extras.length;

  return {
    openapi_version: openapiVersion,
    swagger_version: swaggerVersion,
    operations_in_openapi: ops.size,
    catalog_tools: backendAgentCatalog.length,
    matched,
    missing_in_openapi: missing,
    extra_in_openapi_sample: extras.slice(0, EXTRA_SAMPLE_CAP),
    extra_in_openapi_total: extraTotal
  };
}

/** Fetch JSON document (OpenAPI / Swagger). */
export async function fetchOpenApiDocument(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {})
    }
  });
  if (!res.ok) {
    throw new Error(`OpenAPI fetch failed: HTTP ${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<unknown>;
}

export function catalogToolOpKey(tool: CatalogTool): string {
  const apiPath = catalogPathToApiPrefix(tool.endpoint.path);
  return operationKey(tool.endpoint.method, apiPath);
}
