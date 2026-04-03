import { createHash, randomBytes } from "node:crypto";

/**
 * 危险操作二次确认票据（内存、进程内），对齐 digios guard.confirmToken 思路。
 * 首次 dry_run 签发 token；真实执行时携带同一组业务参数 + confirm_token，一次性消费。
 */
export class ConfirmTokenStore {
  private readonly entries = new Map<string, { token: string; expiresAt: number }>();

  private defaultTtlMs(): number {
    const raw = process.env.ECX_CONFIRM_TOKEN_TTL_MS;
    if (raw === undefined || raw === "") {
      return 15 * 60 * 1000;
    }
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 15 * 60 * 1000;
  }

  private stableKey(toolKey: string, input: Record<string, unknown>): string {
    const sorted = Object.keys(input)
      .sort()
      .map((k) => [k, input[k]] as const);
    return createHash("sha256").update(JSON.stringify([toolKey, sorted])).digest("hex");
  }

  issue(toolKey: string, input: Record<string, unknown>): { token: string; expiresAtMs: number } {
    const key = this.stableKey(toolKey, input);
    const token = randomBytes(24).toString("hex");
    const expiresAt = Date.now() + this.defaultTtlMs();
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
    if (found.token !== token) {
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
