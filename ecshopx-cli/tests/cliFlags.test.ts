import { describe, expect, it } from "vitest";
import { readFlag, readFlagFlexible } from "../src/cliFlags.js";

describe("readFlag", () => {
  it("reads --flag value form", () => {
    expect(readFlag(["ecx", "tool", "invoke", "x", "--json", '{"a":1}', "--dry-run"], "--json")).toBe('{"a":1}');
  });

  it("reads --flag=value form", () => {
    expect(readFlag(["--base-url=https://api.test", "rest"], "--base-url")).toBe("https://api.test");
  });

  it("returns undefined when flag missing", () => {
    expect(readFlag(["a", "b"], "--missing")).toBeUndefined();
  });
});

describe("readFlagFlexible", () => {
  it("reads --item_id when primary is --item-id", () => {
    expect(readFlagFlexible(["goods", "detail", "--item_id", "3327"], "--item-id")).toBe("3327");
  });

  it("prefers --item-id when both present (first wins)", () => {
    expect(readFlagFlexible(["--item-id", "1", "--item_id", "2"], "--item-id")).toBe("1");
  });

  it("reads --flag=value form for snake alias", () => {
    expect(readFlagFlexible(["--item_id=99"], "--item-id")).toBe("99");
  });
});
