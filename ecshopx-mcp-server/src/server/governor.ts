import type { CatalogTool } from "ecshopx-agent-core";

export interface GovernorMetrics {
  inFlight: number;
  rejectedConcurrency: number;
  rejectedRate: number;
}

export class ExecutionGovernor {
  private inFlight = 0;
  private readonly buckets = new Map<string, WindowBucket>();
  private rejectedConcurrency = 0;
  private rejectedRate = 0;

  tryAcquire(tool: CatalogTool): { ok: true; release: () => void } | { ok: false; reason: "busy" | "rate_limited" } {
    const limits = currentGovernorLimits();

    if (this.inFlight >= limits.maxConcurrency) {
      this.rejectedConcurrency++;
      return { ok: false, reason: "busy" };
    }

    if (!this.consumeWindow("global", limits.windowMs, limits.maxRequestsPerWindow)) {
      this.rejectedRate++;
      return { ok: false, reason: "rate_limited" };
    }

    if (!this.consumeWindow(tool.key, limits.windowMs, limits.maxRequestsPerToolWindow)) {
      this.rejectedRate++;
      return { ok: false, reason: "rate_limited" };
    }

    this.inFlight++;
    let released = false;
    return {
      ok: true,
      release: () => {
        if (released) {
          return;
        }
        released = true;
        this.inFlight = Math.max(0, this.inFlight - 1);
      }
    };
  }

  getMetrics(): GovernorMetrics {
    return {
      inFlight: this.inFlight,
      rejectedConcurrency: this.rejectedConcurrency,
      rejectedRate: this.rejectedRate
    };
  }

  resetForTests(): void {
    this.inFlight = 0;
    this.buckets.clear();
    this.rejectedConcurrency = 0;
    this.rejectedRate = 0;
  }

  private consumeWindow(key: string, windowMs: number, limit: number): boolean {
    if (limit <= 0) {
      return true;
    }
    const now = Date.now();
    const current = this.buckets.get(key);
    if (!current || current.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (current.count >= limit) {
      return false;
    }
    current.count++;
    return true;
  }
}

interface WindowBucket {
  count: number;
  resetAt: number;
}

export interface GovernorLimits {
  maxConcurrency: number;
  windowMs: number;
  maxRequestsPerWindow: number;
  maxRequestsPerToolWindow: number;
}

export function currentGovernorLimits(env: NodeJS.ProcessEnv = process.env): GovernorLimits {
  return {
    maxConcurrency: parsePositiveInt(env.ECX_MCP_MAX_CONCURRENCY, 8),
    windowMs: parsePositiveInt(env.ECX_MCP_RATE_LIMIT_WINDOW_MS, 1000),
    maxRequestsPerWindow: parsePositiveInt(env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS, 30),
    maxRequestsPerToolWindow: parsePositiveInt(env.ECX_MCP_RATE_LIMIT_MAX_REQUESTS_PER_TOOL, 10)
  };
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.floor(parsed);
}
