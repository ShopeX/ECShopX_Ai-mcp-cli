import { createHash } from "node:crypto";
import type { CatalogTool, ToolInvokeResult } from "../types.js";

interface CacheEntry {
  expiresAt: number;
  staleUntil: number;
  payload: Pick<ToolInvokeResult, "status" | "data" | "summary">;
}

/** In-memory TTL cache for read-heavy catalog tools (session / workspace scope). */
export class SessionCache {
  private readonly store = new Map<string, CacheEntry>();
  private hits = 0;
  private misses = 0;
  private sets = 0;
  private evictions = 0;
  private staleHits = 0;

  get(tool: CatalogTool, input: Record<string, unknown>): Pick<ToolInvokeResult, "status" | "data" | "summary"> | null {
    if (tool.cacheScope === "none" || tool.endpoint.method !== "GET") {
      return null;
    }
    const ttl = cacheTtlMsForTool(tool);
    if (ttl <= 0) {
      return null;
    }
    const key = cacheKey(tool.key, input);
    const entry = this.store.get(key);
    if (!entry || entry.expiresAt <= Date.now()) {
      if (entry && entry.staleUntil <= Date.now()) {
        this.store.delete(key);
        this.evictions++;
      }
      this.misses++;
      return null;
    }
    this.hits++;
    return entry.payload;
  }

  set(tool: CatalogTool, input: Record<string, unknown>, payload: Pick<ToolInvokeResult, "status" | "data" | "summary">): void {
    if (tool.cacheScope === "none" || tool.endpoint.method !== "GET") {
      return;
    }
    const ttl = cacheTtlMsForTool(tool);
    if (ttl <= 0) {
      return;
    }
    const staleGraceMs = staleGraceMsForTool(tool);
    const key = cacheKey(tool.key, input);
    this.store.set(key, { expiresAt: Date.now() + ttl, staleUntil: Date.now() + ttl + staleGraceMs, payload });
    this.sets++;
  }

  getStale(
    tool: CatalogTool,
    input: Record<string, unknown>
  ): Pick<ToolInvokeResult, "status" | "data" | "summary"> | null {
    if (tool.cacheScope === "none" || tool.endpoint.method !== "GET") {
      return null;
    }
    const key = cacheKey(tool.key, input);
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
}

function cacheKey(toolKey: string, input: Record<string, unknown>): string {
  const normalized = { ...input };
  const sorted = Object.keys(normalized)
    .sort()
    .map((k) => [k, normalized[k]] as const);
  const raw = JSON.stringify([toolKey, sorted]);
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
