import type { CatalogTool } from "ecshopx-agent-core";

export interface GovernorMetrics {
  inFlight: number;
  rejectedConcurrency: number;
  rejectedRate: number;
}

export class ExecutionGovernor {
  private inFlight = 0;
  private rejectedConcurrency = 0;
  private rejectedRate = 0;
  private readonly buckets = new Map<string, WindowBucket>();

  tryAcquire(tool: CatalogTool): { ok: true; release: () => void } | { ok: false; reason: "busy" | "rate_limited" } {
    const limits = currentGovernorLimits();

    if (this.inFlight >= limits.maxConcurrency) {
      this.rejectedConcurrency++;
      return { ok: false, reason: "busy" };
    }

    const now = Date.now();
    this.pruneExpiredBuckets(now);

    // Check both global and per-tool windows before mutating counts so a per-tool rejection
    // does not unfairly consume global quota.
    if (
      !this.canConsumeWindow("global", now, limits.maxRequestsPerWindow) ||
      !this.canConsumeWindow(tool.key, now, limits.maxRequestsPerToolWindow)
    ) {
      this.rejectedRate++;
      return { ok: false, reason: "rate_limited" };
    }

    this.incrementWindow("global", now, limits.windowMs, limits.maxRequestsPerWindow);
    this.incrementWindow(tool.key, now, limits.windowMs, limits.maxRequestsPerToolWindow);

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

  private canConsumeWindow(key: string, now: number, limit: number): boolean {
    if (limit <= 0) {
      return true;
    }
    const current = this.buckets.get(key);
    if (!current || current.resetAt <= now) {
      return true;
    }
    return current.count < limit;
  }

  private incrementWindow(key: string, now: number, windowMs: number, limit: number): void {
    if (limit <= 0) {
      return;
    }
    const current = this.buckets.get(key);
    if (!current || current.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return;
    }
    current.count++;
  }

  private pruneExpiredBuckets(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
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
