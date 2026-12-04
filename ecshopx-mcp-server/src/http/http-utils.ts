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
    let settled = false;

    const cleanup = () => {
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
    };

    const onData = (c: Buffer | string) => {
      if (settled) {
        return;
      }
      const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
      total += buf.length;
      if (total > max) {
        settled = true;
        chunks.length = 0;
        cleanup();
        // Drain remaining bytes without buffering so the HTTP socket can cleanly send 413.
        req.resume();
        reject(new Error("payload_too_large"));
        return;
      }
      chunks.push(buf);
    };

    const onEnd = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(Buffer.concat(chunks));
    };

    const onError = (err: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(err);
    };

    req.on("data", onData);
    req.on("end", onEnd);
    req.on("error", onError);
  });
}

export function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error("invalid_json_body");
  }
}

export function isMcpEndpointPath(pathname: string): boolean {
  return pathname === "/mcp" || pathname.startsWith("/mcp/");
}
