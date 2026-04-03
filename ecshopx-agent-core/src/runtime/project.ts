/**
 * Client-side projection of API payloads to reduce token use (Phase 2 of ecshopx-api-mcp-cli-plan).
 * Preserves top-level envelope when the upstream returns `{ data: ... }`.
 */
export function applyFieldsProjection(rawPayload: unknown, fields: string[]): unknown {
  if (!fields.length) {
    return rawPayload;
  }

  if (rawPayload === null || typeof rawPayload !== "object") {
    return rawPayload;
  }

  const top = rawPayload as Record<string, unknown>;
  if ("data" in top) {
    const inner = top.data;
    return {
      ...top,
      data: projectInner(inner, fields)
    };
  }

  return projectInner(rawPayload, fields);
}

function projectInner(node: unknown, fields: string[]): unknown {
  if (node === null || node === undefined) {
    return node;
  }
  if (Array.isArray(node)) {
    return node.map((row) => projectRow(row, fields));
  }
  return projectRow(node, fields);
}

function projectRow(row: unknown, fields: string[]): unknown {
  if (row === null || typeof row !== "object" || Array.isArray(row)) {
    return row;
  }
  const r = row as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (Object.prototype.hasOwnProperty.call(r, f)) {
      out[f] = r[f];
    }
  }
  return out;
}
