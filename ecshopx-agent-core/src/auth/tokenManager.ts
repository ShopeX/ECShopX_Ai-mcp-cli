import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { SessionState } from "../types.js";

const DEFAULT_SESSION_PATH = ".openclaw/ecshopx/session.json";

export class TokenManager {
  constructor(private readonly sessionPath = DEFAULT_SESSION_PATH) {}

  async load(): Promise<SessionState | null> {
    try {
      const raw = await readFile(this.sessionPath, "utf8");
      return JSON.parse(raw) as SessionState;
    } catch {
      return null;
    }
  }

  /** File session merged with `ECX_BASE_URL`, `ECX_ACCESS_TOKEN`, `ECX_WORKSPACE_ID` (env overrides file). */
  async loadMerged(env: NodeJS.ProcessEnv = process.env): Promise<SessionState | null> {
    const file = await this.load();
    return mergeSessionFromEnv(file, env);
  }

  async save(session: SessionState): Promise<void> {
    await mkdir(dirname(this.sessionPath), { recursive: true });
    await writeFile(this.sessionPath, JSON.stringify(session, null, 2));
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
 * Merge session file with process env. Env wins for baseUrl/token when set.
 * @see docs/ecshopx-api-mcp-cli-plan.md Token Strategy
 */
export function mergeSessionFromEnv(
  session: SessionState | null,
  env: NodeJS.ProcessEnv = process.env
): SessionState | null {
  const baseUrl = env.ECX_BASE_URL ?? session?.baseUrl;
  const token = env.ECX_ACCESS_TOKEN ?? session?.token;
  const memberToken = env.ECX_MEMBER_ACCESS_TOKEN ?? session?.memberToken;
  const workspaceId = env.ECX_WORKSPACE_ID ?? session?.workspaceId;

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
