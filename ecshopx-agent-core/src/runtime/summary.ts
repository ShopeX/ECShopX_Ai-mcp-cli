export function summarizePayload(payload: unknown, summaryFields: string[]): string {
  if (payload === null || payload === undefined) {
    return "No payload returned.";
  }

  if (Array.isArray(payload)) {
    const n = payload.length;
    if (n === 0) {
      return "Empty list.";
    }
    const first = payload[0];
    if (first && typeof first === "object" && !Array.isArray(first)) {
      const row = first as Record<string, unknown>;
      const parts = summaryFields
        .filter((field) => field in row)
        .slice(0, 4)
        .map((field) => `${field}=${stringifyCompact(row[field])}`);
      const preview = parts.length > 0 ? parts.join(", ") : Object.keys(row).slice(0, 4).join(", ");
      return `${n} rows; first: ${preview}`;
    }
    return `List with ${n} items.`;
  }

  if (typeof payload !== "object") {
    return `Received scalar payload: ${String(payload)}`;
  }

  const record = payload as Record<string, unknown>;
  const parts = summaryFields
    .filter((field) => field in record)
    .slice(0, 5)
    .map((field) => `${field}=${stringifyCompact(record[field])}`);

  if (parts.length > 0) {
    return parts.join(", ");
  }

  const topKeys = Object.keys(record).slice(0, 5);
  return topKeys.length > 0 ? `Top-level fields: ${topKeys.join(", ")}` : "Received empty object payload.";
}

function stringifyCompact(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "string") {
    return value.length > 48 ? `${value.slice(0, 45)}...` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.length} items]`;
  }
  return "{...}";
}
