import type { IncomingMessage } from "node:http";

const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

export function maxBodyBytes(): number {
  const raw = process.env.ECX_MCP_MAX_BODY_BYTES;
  if (raw === undefined || raw === "") {
    return DEFAULT_MAX_BYTES;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_MAX_BYTES;
}

/** Reads POST body with size cap; rejects with Error('payload_too_large'). */
export function readBodyLimited(req: IncomingMessage): Promise<Buffer> {
  const max = maxBodyBytes();
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (c: Buffer) => {
      total += c.length;
      if (total > max) {
        reject(new Error("payload_too_large"));
        return;
      }
      chunks.push(Buffer.from(c));
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error("invalid_json_body");
  }
}
