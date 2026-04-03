import { describe, expect, it, afterEach } from "vitest";
import {
  expectedMcpHttpToken,
  isAuthorizedMcpBearer,
  mcpRouteRequiresBearerAuth,
  parseBearerToken
} from "../src/http/http-auth.js";

function reqWithAuth(value: string | undefined): { headers: { authorization?: string } } {
  const headers: { authorization?: string } = {};
  if (value !== undefined) {
    headers.authorization = value;
  }
  return { headers };
}

describe("http-auth", () => {
  afterEach(() => {
    delete process.env.ECX_MCP_HTTP_TOKEN;
  });

  it("expectedMcpHttpToken null when unset", () => {
    delete process.env.ECX_MCP_HTTP_TOKEN;
    expect(expectedMcpHttpToken()).toBeNull();
    expect(mcpRouteRequiresBearerAuth()).toBe(false);
  });

  it("expectedMcpHttpToken null when empty or whitespace-only", () => {
    process.env.ECX_MCP_HTTP_TOKEN = "";
    expect(expectedMcpHttpToken()).toBeNull();
    process.env.ECX_MCP_HTTP_TOKEN = "   ";
    expect(expectedMcpHttpToken()).toBeNull();
  });

  it("mcpRouteRequiresBearerAuth when token non-empty", () => {
    process.env.ECX_MCP_HTTP_TOKEN = "secret-token";
    expect(expectedMcpHttpToken()).toBe("secret-token");
    expect(mcpRouteRequiresBearerAuth()).toBe(true);
  });

  it("parseBearerToken extracts token", () => {
    expect(parseBearerToken(reqWithAuth("Bearer abc123") as never)).toBe("abc123");
    expect(parseBearerToken(reqWithAuth("bearer x-y_z") as never)).toBe("x-y_z");
    expect(parseBearerToken(reqWithAuth(undefined) as never)).toBeNull();
    expect(parseBearerToken(reqWithAuth("Basic xxx") as never)).toBeNull();
  });

  it("isAuthorizedMcpBearer when token unset allows any", () => {
    delete process.env.ECX_MCP_HTTP_TOKEN;
    expect(isAuthorizedMcpBearer(reqWithAuth(undefined) as never)).toBe(true);
    expect(isAuthorizedMcpBearer(reqWithAuth("Bearer x") as never)).toBe(true);
  });

  it("isAuthorizedMcpBearer requires matching Bearer", () => {
    process.env.ECX_MCP_HTTP_TOKEN = "expected";
    expect(isAuthorizedMcpBearer(reqWithAuth(undefined) as never)).toBe(false);
    expect(isAuthorizedMcpBearer(reqWithAuth("Bearer wrong") as never)).toBe(false);
    expect(isAuthorizedMcpBearer(reqWithAuth("Bearer expected") as never)).toBe(true);
  });
});
