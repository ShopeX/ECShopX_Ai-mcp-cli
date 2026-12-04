import { describe, expect, it, beforeEach } from "vitest";
import { ConfirmTokenStore, confirmTokenStore } from "../src/runtime/confirmTokenStore.js";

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

  it("matches deeply nested objects regardless of key insertion order", () => {
    const { token } = confirmTokenStore.issue("t1", { filter: { b: 2, a: 1 } });
    expect(confirmTokenStore.verifyAndConsume("t1", { filter: { a: 1, b: 2 } }, token)).toBe(true);
  });

  it("evicts oldest entries when maxEntries cap is exceeded", () => {
    const store = new ConfirmTokenStore(2);
    const first = store.issue("t1", { id: 1 });
    const second = store.issue("t1", { id: 2 });
    const third = store.issue("t1", { id: 3 });

    expect(store.verifyAndConsume("t1", { id: 1 }, first.token)).toBe(false);
    expect(store.verifyAndConsume("t1", { id: 2 }, second.token)).toBe(true);
    expect(store.verifyAndConsume("t1", { id: 3 }, third.token)).toBe(true);
  });
});
