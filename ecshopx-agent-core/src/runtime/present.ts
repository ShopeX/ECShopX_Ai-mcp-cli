import type { CatalogTool } from "../types.js";

export type ResponseMode = "compact" | "full";

export interface AgentPresentationOptions {
  mode?: ResponseMode;
  maxItems?: number;
  maxObjectFields?: number;
  maxStringLength?: number;
}

export interface AgentPresentationResult {
  mode: ResponseMode;
  data: unknown;
  truncated: boolean;
  itemCount?: number;
}

const DEFAULT_MAX_ITEMS = 5;
const DEFAULT_MAX_OBJECT_FIELDS = 8;
const DEFAULT_MAX_STRING_LENGTH = 160;

export function presentPayloadForAgent(
  tool: CatalogTool,
  payload: unknown,
  options: AgentPresentationOptions = {}
): AgentPresentationResult {
  const mode = options.mode ?? "compact";
  if (mode === "full") {
    return {
      mode,
      data: payload,
      truncated: false,
      itemCount: topLevelItemCount(payload)
    };
  }

  const ctx: CompactContext = {
    summaryFields: tool.outputSummaryFields,
    maxItems: normalizePositiveInt(options.maxItems, DEFAULT_MAX_ITEMS),
    maxObjectFields: normalizePositiveInt(options.maxObjectFields, DEFAULT_MAX_OBJECT_FIELDS),
    maxStringLength: normalizePositiveInt(options.maxStringLength, DEFAULT_MAX_STRING_LENGTH)
  };

  const state = { truncated: false };
  const data = compactUnknown(payload, ctx, state, 0);

  return {
    mode,
    data,
    truncated: state.truncated,
    itemCount: topLevelItemCount(payload)
  };
}

interface CompactContext {
  summaryFields: string[];
  maxItems: number;
  maxObjectFields: number;
  maxStringLength: number;
}

function truncateString(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  if (maxLength <= 3) {
    return value.slice(0, maxLength);
  }
  return `${value.slice(0, maxLength - 3)}...`;
}

function compactUnknown(value: unknown, ctx: CompactContext, state: { truncated: boolean }, depth: number): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "string") {
    if (value.length <= ctx.maxStringLength) {
      return value;
    }
    state.truncated = true;
    return truncateString(value, ctx.maxStringLength);
  }

  if (typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    const items = value.slice(0, ctx.maxItems).map((entry) => compactUnknown(entry, ctx, state, depth + 1));
    if (value.length > ctx.maxItems) {
      state.truncated = true;
      return {
        total_items: value.length,
        returned_items: items.length,
        truncated: true,
        items
      };
    }
    return items;
  }

  const record = value as Record<string, unknown>;

  // Preserve dry_run preview guard metadata intact so agents can always read confirm_token in step 2.
  if (depth === 0 && record.dry_run === true) {
    const preserved: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(record)) {
      if (key === "guard") {
        preserved[key] = val;
      } else {
        preserved[key] = compactUnknown(val, ctx, state, depth + 1);
      }
    }
    return preserved;
  }

  const listLikeKey = firstPresentKey(record, ["list", "items", "rows"]);
  if (listLikeKey) {
    const listValue = record[listLikeKey];
    const compacted: Record<string, unknown> = {};
    for (const key of preferredEnvelopeKeys(record)) {
      compacted[key] = compactUnknown(record[key], ctx, state, depth + 1);
    }
    compacted[listLikeKey] = compactUnknown(listValue, ctx, state, depth + 1);
    return compacted;
  }

  if ("data" in record && depth === 0) {
    const compacted: Record<string, unknown> = {};
    for (const key of preferredEnvelopeKeys(record)) {
      compacted[key] = compactUnknown(record[key], ctx, state, depth + 1);
    }
    return compacted;
  }

  const keys = prioritizedObjectKeys(record, ctx.summaryFields).slice(0, ctx.maxObjectFields);
  if (Object.keys(record).length > keys.length) {
    state.truncated = true;
  }

  const compacted: Record<string, unknown> = {};
  for (const key of keys) {
    compacted[key] = compactUnknown(record[key], ctx, state, depth + 1);
  }
  if (Object.keys(record).length > keys.length) {
    compacted.__truncated_fields = Object.keys(record).length - keys.length;
  }
  return compacted;
}

function prioritizedObjectKeys(record: Record<string, unknown>, summaryFields: string[]): string[] {
  const preferred = new Set<string>();
  for (const field of summaryFields) {
    if (field in record) {
      preferred.add(field);
    }
  }
  for (const key of ["id", "item_id", "order_id", "title", "name", "item_name", "status", "price", "sales"]) {
    if (key in record) {
      preferred.add(key);
    }
  }
  for (const key of Object.keys(record)) {
    preferred.add(key);
  }
  return [...preferred];
}

function preferredEnvelopeKeys(record: Record<string, unknown>): string[] {
  const ordered: string[] = [];
  for (const key of ["data", "list", "items", "rows", "total_count", "total", "count", "page", "pageSize", "has_more"]) {
    if (key in record) {
      ordered.push(key);
    }
  }
  for (const key of Object.keys(record)) {
    if (!ordered.includes(key)) {
      ordered.push(key);
    }
  }
  return ordered;
}

function firstPresentKey(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    if (Array.isArray(record[key])) {
      return key;
    }
  }
  return null;
}

function topLevelItemCount(payload: unknown): number | undefined {
  if (Array.isArray(payload)) {
    return payload.length;
  }
  if (!payload || typeof payload !== "object") {
    return undefined;
  }
  const record = payload as Record<string, unknown>;
  if (Array.isArray(record.data)) {
    return record.data.length;
  }
  if (record.data && typeof record.data === "object") {
    const nested = record.data as Record<string, unknown>;
    for (const key of ["list", "items", "rows"]) {
      if (Array.isArray(nested[key])) {
        return nested[key].length;
      }
    }
  }
  for (const key of ["list", "items", "rows"]) {
    if (Array.isArray(record[key])) {
      return record[key].length;
    }
  }
  return undefined;
}

function normalizePositiveInt(value: number | undefined, fallback: number): number {
  if (!Number.isFinite(value) || !value || value < 1) {
    return fallback;
  }
  return Math.floor(value);
}
