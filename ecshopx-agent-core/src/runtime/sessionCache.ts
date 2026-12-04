import { createHash } from "node:crypto";
import type { CatalogTool, InvokeOptions, ToolInvokeResult } from "../types.js";

interface CacheEntry {
  expiresAt: number;
  staleUntil: number;
  payload: Pick<ToolInvokeResult, "status" | "data" | "summary">;
}

const DEFAULT_MAX_CACHE_ENTRIES = 500;

/**
 * Builds an isolation scope key so multi-tenant / multi-user invocations
 * (different baseUrl, workspaceId, or auth token) never collide in SessionCache.
 */
export function buildSessionCacheScopeKey(tool: CatalogTool, options: InvokeOptions = {}): string {
  const baseUrl = (options.baseUrl ?? options.session?.baseUrl ?? "").trim().replace(/\/+$/, "");
  const workspaceId = options.session?.workspaceId ?? "";
  let authIdentity = "";
  if (tool.endpoint.auth !== "none") {
    const rawToken =
      options.token ??
      (tool.endpoint.auth === "member_jwt" ? options.session?.memberToken : options.session?.token) ??
      "";
    if (rawToken) {
      const normalized = rawToken.startsWith("Bearer ") ? rawToken.slice(7).trim() : rawToken.trim();
      authIdentity = createHash("sha256").update(normalized).digest("hex");
    }
  }
  return JSON.stringify([baseUrl, workspaceId, tool.endpoint.auth, authIdentity]);
}

function canonicalize(value: unknown, seen: WeakSet<object> = new WeakSet()): unknown {
  if (value === null || value === undefined || typeof value !== "object") {
    return value;
  }
  if (seen.has(value)) {
    return "[circular]";
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.map((item) => canonicalize(item, seen));
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const v = (value as Record<string, unknown>)[key];
    if (v !== undefined) {
      out[key] = canonicalize(v, seen);
    }
  }
  return out;
}

/** In-memory TTL cache for read-heavy catalog tools (session / workspace scope). */
export class SessionCache {
  private readonly store = new Map<string, CacheEntry>();
  private hits = 0;
  private misses = 0;
  private sets = 0;
  private evictions = 0;
  private staleHits = 0;

  constructor(private readonly maxEntries = DEFAULT_MAX_CACHE_ENTRIES) {}

  get(
    tool: CatalogTool,
    input: Record<string, unknown>,
    scopeKey = ""
  ): Pick<ToolInvokeResult, "status" | "data" | "summary"> | null {
    if (tool.cacheScope === "none" || tool.endpoint.method !== "GET") {
      return null;
    }
    const ttl = cacheTtlMsForTool(tool);
    if (ttl <= 0) {
      return null;
    }
    const key = cacheKey(tool.key, input, scopeKey);
    const entry = this.store.get(key);
    const now = Date.now();
    if (!entry || entry.expiresAt <= now) {
      if (entry && entry.staleUntil <= now) {
        this.store.delete(key);
        this.evictions++;
      }
      this.misses++;
      return null;
    }
    this.hits++;
    return entry.payload;
  }

  set(
    tool: CatalogTool,
    input: Record<string, unknown>,
    payload: Pick<ToolInvokeResult, "status" | "data" | "summary">,
    scopeKey = ""
  ): void {
    if (tool.cacheScope === "none" || tool.endpoint.method !== "GET") {
      return;
    }
    const ttl = cacheTtlMsForTool(tool);
    if (ttl <= 0) {
      return;
    }
    const now = Date.now();
    this.pruneFullyExpired(now);

    const staleGraceMs = staleGraceMsForTool(tool);
    const key = cacheKey(tool.key, input, scopeKey);
    this.store.delete(key);
    while (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.store.delete(oldest);
      this.evictions++;
    }
    this.store.set(key, { expiresAt: now + ttl, staleUntil: now + ttl + staleGraceMs, payload });
    this.sets++;
  }

  getStale(
    tool: CatalogTool,
    input: Record<string, unknown>,
    scopeKey = ""
  ): Pick<ToolInvokeResult, "status" | "data" | "summary"> | null {
    if (tool.cacheScope === "none" || tool.endpoint.method !== "GET") {
      return null;
    }
    const key = cacheKey(tool.key, input, scopeKey);
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (entry.staleUntil <= Date.now()) {
      this.store.delete(key);
      this.evictions++;
      this.misses++;
      return null;
    }
    this.staleHits++;
    return entry.payload;
  }

  clear(): void {
    this.store.clear();
  }

  getMetrics(): { hits: number; misses: number; sets: number; evictions: number; staleHits: number } {
    return {
      hits: this.hits,
      misses: this.misses,
      sets: this.sets,
      evictions: this.evictions,
      staleHits: this.staleHits
    };
  }

  resetMetrics(): void {
    this.hits = 0;
    this.misses = 0;
    this.sets = 0;
    this.evictions = 0;
    this.staleHits = 0;
  }

  private pruneFullyExpired(now: number): void {
    for (const [k, entry] of this.store) {
      if (entry.staleUntil <= now) {
        this.store.delete(k);
        this.evictions++;
      }
    }
  }
}

function cacheKey(toolKey: string, input: Record<string, unknown>, scopeKey: string): string {
  const raw = JSON.stringify([scopeKey, toolKey, canonicalize(input)]);
  return createHash("sha256").update(raw).digest("hex");
}

/** Aligns with docs/ecshopx-api-mcp-cli-plan.md TTL guidance. */
function cacheTtlMsForTool(tool: CatalogTool): number {
  const explicit: Record<string, number> = {
    ecshopx_operator_get_info: 5 * 60 * 1000,
    ecshopx_operator_get_basic: 5 * 60 * 1000,
    ecshopx_goods_list_categories: 10 * 60 * 1000,
    ecshopx_shipping_templates_list: 5 * 60 * 1000,
    ecshopx_shipping_templates_info: 5 * 60 * 1000,
    ecshopx_company_get_setting: 2 * 60 * 1000,
    ecshopx_company_get_settings: 2 * 60 * 1000,
    ecshopx_company_get_resources: 5 * 60 * 1000,
    ecshopx_roles_list: 5 * 60 * 1000
  };
  if (explicit[tool.key] !== undefined) {
    return explicit[tool.key]!;
  }
  if (tool.cacheScope === "workspace") {
    return 2 * 60 * 1000;
  }
  if (tool.cacheScope === "session") {
    return 5 * 60 * 1000;
  }
  return 0;
}

function staleGraceMsForTool(tool: CatalogTool): number {
  const raw = process.env.ECX_MCP_STALE_GRACE_MS;
  const configured = raw ? Number(raw) : NaN;
  if (Number.isFinite(configured) && configured >= 0) {
    return configured;
  }
  if (tool.cacheScope === "workspace") {
    return 10 * 60 * 1000;
  }
  if (tool.cacheScope === "session") {
    return 5 * 60 * 1000;
  }
  return 0;
}
