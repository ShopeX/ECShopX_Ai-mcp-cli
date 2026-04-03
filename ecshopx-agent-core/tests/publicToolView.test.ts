import { describe, expect, it } from "vitest";
import { getCatalogTool } from "../src/catalog/allCatalog.js";
import { catalogToolForPublicView } from "../src/runtime/publicToolView.js";

describe("catalogToolForPublicView", () => {
  it("drops endpoint but keeps key, cliCommand, and bilingual labels", () => {
    const tool = getCatalogTool("ecshopx_h5_goods_detail");
    const view = catalogToolForPublicView(tool);
    expect(view.endpoint).toBeUndefined();
    expect(view.key).toBe("ecshopx_h5_goods_detail");
    expect(view.cli_command).toBe("shopex goods detail");
    expect(view.title_zh).toBeDefined();
    expect(view.description_zh).toBeDefined();
  });
});
