import { describe, expect, it } from "vitest";
import {
  catalogPathToApiPrefix,
  collectOpenApiOperationKeys,
  diffBackendCatalogVsOpenApi,
  joinBasePath,
  operationKey
} from "../src/openapi/catalogOpenapiCompare.js";

describe("catalogPathToApiPrefix", () => {
  it("prefixes /api for catalog-style paths", () => {
    expect(catalogPathToApiPrefix("/operator/login")).toBe("/api/operator/login");
  });

  it("leaves full /api paths unchanged", () => {
    expect(catalogPathToApiPrefix("/api/token/refresh")).toBe("/api/token/refresh");
  });
});

describe("joinBasePath", () => {
  it("merges swagger 2 basePath with path", () => {
    expect(joinBasePath("/api", "/operator/login")).toBe("/api/operator/login");
  });
});

describe("collectOpenApiOperationKeys", () => {
  it("reads OpenAPI 3 paths", () => {
    const doc = {
      openapi: "3.0.0",
      paths: {
        "/api/operator/login": { post: { summary: "x" } },
        "/api/goods/items": { get: {} }
      }
    };
    const keys = collectOpenApiOperationKeys(doc);
    expect(keys.has(operationKey("POST", "/api/operator/login"))).toBe(true);
    expect(keys.has(operationKey("GET", "/api/goods/items"))).toBe(true);
  });

  it("applies swagger 2 basePath", () => {
    const doc = {
      swagger: "2.0",
      basePath: "/api",
      paths: {
        "/operator/login": { post: {} }
      }
    };
    const keys = collectOpenApiOperationKeys(doc);
    expect(keys.has(operationKey("POST", "/api/operator/login"))).toBe(true);
  });
});

describe("diffBackendCatalogVsOpenApi", () => {
  it("reports matched tools when spec covers catalog ops", () => {
    const doc = {
      openapi: "3.0.0",
      paths: {}
    };
    const paths = doc.paths as Record<string, Record<string, unknown>>;
    for (const tool of [
      ["POST", "/api/operator/login"],
      ["GET", "/api/token/refresh"],
      ["GET", "/api/operator/getinfo"]
    ] as const) {
      const [m, p] = tool;
      paths[p] = { [m.toLowerCase()]: {} };
    }
    const diff = diffBackendCatalogVsOpenApi(doc);
    expect(diff.matched.some((x) => x.tool_key === "ecshopx_auth_login")).toBe(true);
    expect(diff.missing_in_openapi.length).toBeGreaterThan(0);
  });
});
