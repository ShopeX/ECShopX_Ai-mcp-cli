import { describe, expect, it } from "vitest";
import { maxBodyBytes, safeJsonParse } from "../src/http/http-utils.js";

describe("http-utils", () => {
  it("maxBodyBytes falls back to default", () => {
    const prev = process.env.ECX_MCP_MAX_BODY_BYTES;
    delete process.env.ECX_MCP_MAX_BODY_BYTES;
    expect(maxBodyBytes()).toBe(2 * 1024 * 1024);
    process.env.ECX_MCP_MAX_BODY_BYTES = prev;
  });

  it("safeJsonParse parses object", () => {
    expect(safeJsonParse('{"a":1}')).toEqual({ a: 1 });
  });

  it("safeJsonParse throws on invalid json", () => {
    expect(() => safeJsonParse("{")).toThrow("invalid_json_body");
  });
});
