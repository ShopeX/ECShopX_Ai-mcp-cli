import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { SessionState } from "../types.js";

const DEFAULT_SESSION_PATH = ".openclaw/ecshopx/session.json";

function nonEmpty(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export class TokenManager {
  constructor(private readonly sessionPath = DEFAULT_SESSION_PATH) {}

  async load(): Promise<SessionState | null> {
    try {
      const raw = await readFile(this.sessionPath, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return null;
      }
      return parsed as SessionState;
    } catch {
      return null;
    }
  }

  /** File session merged with `ECX_BASE_URL`, `ECX_ACCESS_TOKEN`, `ECX_MEMBER_ACCESS_TOKEN`, `ECX_WORKSPACE_ID` (non-empty env overrides file). */
  async loadMerged(env: NodeJS.ProcessEnv = process.env): Promise<SessionState | null> {
    const file = await this.load();
    return mergeSessionFromEnv(file, env);
  }

  async save(session: SessionState): Promise<void> {
    const dir = dirname(this.sessionPath);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await writeFile(this.sessionPath, JSON.stringify(session, null, 2), { encoding: "utf8", mode: 0o600 });
    // Enforce restrictive permissions even when overwriting an existing session file (best-effort on non-POSIX).
    await chmod(this.sessionPath, 0o600).catch(() => undefined);
  }

  authHeader(session: SessionState | null): Record<string, string> {
    if (!session?.token) {
      return {};
    }
    return { Authorization: session.token.startsWith("Bearer ") ? session.token : `Bearer ${session.token}` };
  }
}

export { DEFAULT_SESSION_PATH };

/**
 * Merge session file with process env. Non-empty env values win over file values.
 * @see docs/ecshopx-api-mcp-cli-plan.md Token Strategy
 */
export function mergeSessionFromEnv(
  session: SessionState | null,
  env: NodeJS.ProcessEnv = process.env
): SessionState | null {
  const baseUrl = nonEmpty(env.ECX_BASE_URL) ?? session?.baseUrl;
  const token = nonEmpty(env.ECX_ACCESS_TOKEN) ?? session?.token;
  const memberToken = nonEmpty(env.ECX_MEMBER_ACCESS_TOKEN) ?? session?.memberToken;
  const workspaceId = nonEmpty(env.ECX_WORKSPACE_ID) ?? session?.workspaceId;

  if (!baseUrl) {
    return session;
  }

  return {
    baseUrl,
    loginAccount: session?.loginAccount,
    token,
    memberToken,
    refreshedAt: session?.refreshedAt,
    workspaceId
  };
}

/** For CLI display: mask token material. */
export function maskSessionForDisplay(session: SessionState | null): Record<string, unknown> | null {
  if (!session) {
    return null;
  }
  const token = session.token;
  const masked = !token || token.length < 12 ? "[empty]" : `${token.slice(0, 6)}…${token.slice(-4)}`;
  const memberToken = session.memberToken;
  const maskedMember =
    !memberToken || memberToken.length < 12 ? "[empty]" : `${memberToken.slice(0, 6)}…${memberToken.slice(-4)}`;
  return {
    baseUrl: session.baseUrl,
    loginAccount: session.loginAccount,
    token: masked,
    memberToken: maskedMember,
    refreshedAt: session.refreshedAt,
    workspaceId: session.workspaceId
  };
}
