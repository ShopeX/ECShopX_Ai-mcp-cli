import { describe, expect, it, beforeEach } from "vitest";
import { confirmTokenStore } from "../src/runtime/confirmTokenStore.js";

describe("ConfirmTokenStore", () => {
  beforeEach(() => {
    confirmTokenStore.resetForTests();
  });

  it("issues and consumes a token for the same tool + input", () => {
    const { token } = confirmTokenStore.issue("t1", { a: 1 });
    expect(confirmTokenStore.verifyAndConsume("t1", { a: 1 }, token)).toBe(true);
    expect(confirmTokenStore.verifyAndConsume("t1", { a: 1 }, token)).toBe(false);
  });

  it("rejects wrong token", () => {
    confirmTokenStore.issue("t1", { a: 1 });
    expect(confirmTokenStore.verifyAndConsume("t1", { a: 1 }, "wrong")).toBe(false);
  });

  it("rejects different input shape", () => {
    const { token } = confirmTokenStore.issue("t1", { a: 1, b: 2 });
    expect(confirmTokenStore.verifyAndConsume("t1", { a: 1 }, token)).toBe(false);
  });
});
