import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const DEFAULT_MAX_ENTRIES = 2048;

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

function timingSafeTokenEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/**
 * 危险操作二次确认票据（内存、进程内），对齐 digios guard.confirmToken 思路。
 * 首次 dry_run 签发 token；真实执行时携带同一组业务参数 + confirm_token，一次性消费。
 */
export class ConfirmTokenStore {
  private readonly entries = new Map<string, { token: string; expiresAt: number }>();

  constructor(private readonly maxEntries = DEFAULT_MAX_ENTRIES) {}

  private defaultTtlMs(): number {
    const raw = process.env.ECX_CONFIRM_TOKEN_TTL_MS;
    if (raw === undefined || raw === "") {
      return 15 * 60 * 1000;
    }
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 15 * 60 * 1000;
  }

  private stableKey(toolKey: string, input: Record<string, unknown>): string {
    return createHash("sha256")
      .update(JSON.stringify([toolKey, canonicalize(input)]))
      .digest("hex");
  }

  private pruneExpired(now: number): void {
    for (const [k, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.entries.delete(k);
      }
    }
  }

  issue(toolKey: string, input: Record<string, unknown>): { token: string; expiresAtMs: number } {
    const now = Date.now();
    this.pruneExpired(now);

    const key = this.stableKey(toolKey, input);
    const token = randomBytes(24).toString("hex");
    const expiresAt = now + this.defaultTtlMs();

    // Refresh insertion order for FIFO/oldest eviction if cap is reached.
    this.entries.delete(key);
    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.entries.delete(oldestKey);
    }

    this.entries.set(key, { token, expiresAt });
    return { token, expiresAtMs: expiresAt };
  }

  verifyAndConsume(toolKey: string, input: Record<string, unknown>, token: string): boolean {
    const key = this.stableKey(toolKey, input);
    const found = this.entries.get(key);
    if (!found) {
      return false;
    }
    if (found.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return false;
    }
    if (!timingSafeTokenEqual(found.token, token)) {
      return false;
    }
    this.entries.delete(key);
    return true;
  }

  /** 测试隔离用。 */
  resetForTests(): void {
    this.entries.clear();
  }
}

export const confirmTokenStore = new ConfirmTokenStore();
