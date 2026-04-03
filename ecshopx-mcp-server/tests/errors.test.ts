import { describe, expect, it } from "vitest";
import { EcshopxUserError } from "ecshopx-agent-core";
import { formatMcpToolError } from "../src/server/errors.js";

describe("formatMcpToolError", () => {
  it("returns message only for EcshopxUserError (aligned with CLI)", () => {
    const text = formatMcpToolError(
      "ecshopx_h5_goods_detail",
      new EcshopxUserError("Missing required parameter: item_id")
    );
    expect(text).toBe("Missing required parameter: item_id");
    expect(text).not.toContain("ecshopx_h5_goods_detail");
  });

  it("still maps Missing baseUrl for generic Error", () => {
    const text = formatMcpToolError("ecshopx_goods_search", new Error("Missing baseUrl"));
    expect(text).toContain("No API base URL");
  });
});
