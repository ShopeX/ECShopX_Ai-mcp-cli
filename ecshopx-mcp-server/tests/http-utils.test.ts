import { EventEmitter } from "node:events";
import type { IncomingMessage } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { isMcpEndpointPath, maxBodyBytes, readBodyLimited, safeJsonParse } from "../src/http/http-utils.js";

describe("http-utils", () => {
  afterEach(() => {
    delete process.env.ECX_MCP_MAX_BODY_BYTES;
  });

  it("maxBodyBytes falls back to default", () => {
    delete process.env.ECX_MCP_MAX_BODY_BYTES;
    expect(maxBodyBytes()).toBe(2 * 1024 * 1024);
  });

  it("safeJsonParse parses object", () => {
    expect(safeJsonParse('{"a":1}')).toEqual({ a: 1 });
  });

  it("safeJsonParse throws on invalid json", () => {
    expect(() => safeJsonParse("{")).toThrow("invalid_json_body");
  });

  it("readBodyLimited rejects oversized payloads and detaches listeners", async () => {
    process.env.ECX_MCP_MAX_BODY_BYTES = "8";
    const fakeReq = Object.assign(new EventEmitter(), {
      resume: () => fakeReq
    }) as unknown as IncomingMessage & EventEmitter;

    const promise = readBodyLimited(fakeReq);
    fakeReq.emit("data", Buffer.from("12345"));
    fakeReq.emit("data", Buffer.from("67890"));
    await expect(promise).rejects.toThrow("payload_too_large");
    expect(fakeReq.listenerCount("data")).toBe(0);
    expect(fakeReq.listenerCount("end")).toBe(0);
  });

  it("isMcpEndpointPath matches /mcp and /mcp/* only", () => {
    expect(isMcpEndpointPath("/mcp")).toBe(true);
    expect(isMcpEndpointPath("/mcp/")).toBe(true);
    expect(isMcpEndpointPath("/mcp/stream")).toBe(true);
    expect(isMcpEndpointPath("/mcp-other")).toBe(false);
    expect(isMcpEndpointPath("/health")).toBe(false);
  });
});
