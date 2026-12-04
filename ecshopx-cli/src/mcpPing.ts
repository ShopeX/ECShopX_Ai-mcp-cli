/**
 * 本机 ecshopx-mcp-server（Streamable HTTP）连通性探测，供排障与 CI 旁路检查。
 */

const DEFAULT_PING_TIMEOUT_MS = 10_000;

export type McpPingOptions = {
  /** 完整根地址，如 http://127.0.0.1:3030（优先于 host/port） */
  baseUrl?: string;
  host?: string;
  port?: string;
  /** 与 ECX_MCP_HTTP_TOKEN 一致时探测带 Bearer 的 GET /mcp */
  token?: string;
  /** 单次探测超时毫秒数，默认 10000 */
  timeoutMs?: number;
};

export function buildMcpBaseUrl(opts: McpPingOptions): string {
  if (opts.baseUrl) {
    return opts.baseUrl.replace(/\/+$/, "");
  }
  const h = opts.host ?? process.env.ECX_MCP_HTTP_HOST ?? "127.0.0.1";
  const p = opts.port ?? process.env.ECX_MCP_HTTP_PORT ?? "3030";
  return `http://${h}:${p}`;
}

async function readJsonOrText(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit | undefined, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("ping_timeout"), timeoutMs);
  timer.unref?.();
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      ((err as { name?: string }).name === "AbortError" || (err as { message?: string }).message === "ping_timeout")
    ) {
      throw new Error(`request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function runMcpPing(opts: McpPingOptions): Promise<Record<string, unknown>> {
  const base = buildMcpBaseUrl(opts);
  const token = opts.token ?? process.env.ECX_MCP_HTTP_TOKEN;
  const timeoutMs =
    typeof opts.timeoutMs === "number" && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? opts.timeoutMs
      : DEFAULT_PING_TIMEOUT_MS;

  const out: Record<string, unknown> = { base_url: base };

  try {
    const rootRes = await fetchWithTimeout(`${base}/`, undefined, timeoutMs);
    out.get_root = { status: rootRes.status, body: await readJsonOrText(rootRes) };
  } catch (e) {
    out.get_root = { error: e instanceof Error ? e.message : String(e) };
  }

  try {
    const healthRes = await fetchWithTimeout(`${base}/health`, undefined, timeoutMs);
    out.get_health = { status: healthRes.status, body: await readJsonOrText(healthRes) };
  } catch (e) {
    out.get_health = { error: e instanceof Error ? e.message : String(e) };
  }

  try {
    const mcpNoAuth = await fetchWithTimeout(`${base}/mcp`, { method: "GET" }, timeoutMs);
    out.get_mcp_without_auth = { status: mcpNoAuth.status };
  } catch (e) {
    out.get_mcp_without_auth = { error: e instanceof Error ? e.message : String(e) };
  }

  if (token) {
    try {
      const mcpAuth = await fetchWithTimeout(
        `${base}/mcp`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` }
        },
        timeoutMs
      );
      out.get_mcp_with_bearer = { status: mcpAuth.status };
    } catch (e) {
      out.get_mcp_with_bearer = { error: e instanceof Error ? e.message : String(e) };
    }
  }

  return out;
}

/**
 * 用于脚本/CI：`/health` 须 200；若存在 `get_mcp_with_bearer`（曾带 token 探测），则不得为网络错误且不得为 401。
 */
export function isMcpPingOk(report: Record<string, unknown>): boolean {
  const gh = report.get_health as { status?: number; error?: unknown } | undefined;
  if (!gh || gh.error !== undefined || gh.status !== 200) {
    return false;
  }

  if (report.get_mcp_with_bearer !== undefined) {
    const m = report.get_mcp_with_bearer as { status?: number; error?: unknown };
    if (m.error !== undefined || m.status === 401) {
      return false;
    }
  }

  return true;
}
