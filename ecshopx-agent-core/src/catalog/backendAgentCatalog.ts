import { z } from "zod";
import { EcshopxUserError } from "../runtime/userError.js";
import type { CatalogTool } from "../types.js";

export const CatalogToolSchema = z.object({
  key: z.string(),
  title: z.string(),
  titleZh: z.string().optional(),
  description: z.string(),
  descriptionZh: z.string().optional(),
  cliCommand: z.string().optional(),
  domain: z.string(),
  risk: z.enum(["read", "write", "sensitive_write"]),
  readOnly: z.boolean(),
  cacheScope: z.enum(["none", "session", "workspace"]),
  endpoint: z.object({
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
    path: z.string(),
    auth: z.enum(["none", "operator_jwt", "token_header"]),
    timeoutMs: z.number().optional()
  }),
  params: z.array(z.object({
    name: z.string(),
    location: z.enum(["path", "query", "body"]),
    required: z.boolean(),
    description: z.string()
  })),
  outputSummaryFields: z.array(z.string()),
  defaultPageSize: z.number().optional(),
  maxPageSize: z.number().optional(),
  defaultQuery: z
    .record(z.union([z.string(), z.number(), z.boolean()]))
    .optional(),
  defaultBody: z
    .record(z.union([z.string(), z.number(), z.boolean()]))
    .optional(),
  examples: z.array(z.string()),
  requiresConfirmation: z.boolean().optional()
});

export const backendAgentCatalog: CatalogTool[] = [
  {
    key: "ecshopx_auth_login",
    title: "ECShopX Auth Login",
    description: "Login with operator credentials and return the operator JWT envelope.",
    domain: "auth",
    risk: "read",
    readOnly: true,
    cacheScope: "none",
    endpoint: { method: "POST", path: "/operator/login", auth: "none", timeoutMs: 15000 },
    params: [
      { name: "loginAccount", location: "body", required: true, description: "Operator login account." },
      { name: "password", location: "body", required: true, description: "Operator password." }
    ],
    outputSummaryFields: ["token"],
    examples: ["Log into the store operator account."]
  },
  {
    key: "ecshopx_auth_refresh",
    title: "ECShopX Auth Refresh",
    description: "Refresh the current JWT-backed session.",
    domain: "auth",
    risk: "read",
    readOnly: true,
    cacheScope: "none",
    endpoint: { method: "GET", path: "/token/refresh", auth: "operator_jwt", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["result"],
    examples: ["Refresh the current operator token."]
  },
  {
    key: "ecshopx_operator_get_info",
    title: "ECShopX Operator Get Info",
    description: "Fetch the current operator context.",
    domain: "auth",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: { method: "GET", path: "/operator/getinfo", auth: "operator_jwt", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["operator_id", "name", "shop_id"],
    examples: ["Show the currently logged-in operator."]
  },
  {
    key: "ecshopx_operator_get_basic",
    title: "ECShopX Operator Get Basic",
    description: "Fetch the current operator basic profile fields.",
    domain: "auth",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: { method: "GET", path: "/operator/basic", auth: "token_header", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["operator_id", "username", "mobile"],
    examples: ["Read the operator profile basics."]
  },
  {
    key: "ecshopx_goods_search",
    title: "ECShopX Goods Search",
    description: "Search goods with compact list output.",
    domain: "goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/goods/items", auth: "operator_jwt", timeoutMs: 15000 },
    params: [
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "page_size",
        location: "query",
        required: false,
        description: "Page size. Omitted defaults from catalog per tool; SDK clamps to maxPageSize."
      },
      { name: "keyword", location: "query", required: false, description: "Search keyword." }
    ],
    outputSummaryFields: ["item_id", "title", "price", "store", "status"],
    defaultPageSize: 10,
    maxPageSize: 20,
    examples: ["Find goods matching a keyword."]
  },
  {
    key: "ecshopx_goods_get_detail",
    title: "ECShopX Goods Get Detail",
    description: "Fetch one goods detail record by item id.",
    domain: "goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/goods/items/{item_id}", auth: "operator_jwt", timeoutMs: 15000 },
    params: [
      { name: "item_id", location: "path", required: true, description: "Item id." }
    ],
    outputSummaryFields: ["item_id", "title", "bn", "price", "store", "status"],
    examples: ["Inspect one product in detail."]
  },
  {
    key: "ecshopx_goods_list_categories",
    title: "ECShopX Goods List Categories",
    description: "Read the category list or category tree.",
    domain: "goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/goods/category", auth: "operator_jwt", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["category_id", "category_name", "parent_id"],
    examples: ["List product categories."]
  },
  {
    key: "ecshopx_goods_get_category",
    title: "ECShopX Goods Get Category",
    description: "Fetch one category by category id.",
    domain: "goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/goods/category/{category_id}", auth: "operator_jwt", timeoutMs: 10000 },
    params: [
      { name: "category_id", location: "path", required: true, description: "Category id." }
    ],
    outputSummaryFields: ["category_id", "category_name", "parent_id"],
    examples: ["Inspect one category."]
  },
  {
    key: "ecshopx_goods_list_tags",
    title: "ECShopX Goods List Tags",
    description: "List goods tags with compact rows.",
    domain: "goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/goods/tag", auth: "operator_jwt", timeoutMs: 10000 },
    params: [
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "page_size",
        location: "query",
        required: false,
        description: "Page size. Omitted defaults from catalog per tool; SDK clamps to maxPageSize."
      }
    ],
    outputSummaryFields: ["tag_id", "tag_name"],
    defaultPageSize: 10,
    maxPageSize: 20,
    examples: ["List available goods tags."]
  },
  {
    key: "ecshopx_goods_search_sku",
    title: "ECShopX Goods Search SKU",
    description: "Search SKU records for goods.",
    domain: "goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/goods/sku", auth: "operator_jwt", timeoutMs: 15000 },
    params: [
      { name: "keyword", location: "query", required: false, description: "SKU search keyword." },
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "page_size",
        location: "query",
        required: false,
        description: "Page size. Omitted defaults from catalog per tool; SDK clamps to maxPageSize."
      }
    ],
    outputSummaryFields: ["sku_id", "sku_bn", "item_id", "store"],
    defaultPageSize: 10,
    maxPageSize: 20,
    examples: ["Search for SKU information."]
  },
  {
    key: "ecshopx_order_get_message_new",
    title: "ECShopX Order Get Message New",
    description: "Read unread order message counts.",
    domain: "orders",
    risk: "read",
    readOnly: true,
    cacheScope: "none",
    endpoint: { method: "GET", path: "/order/message/new", auth: "operator_jwt", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["count", "new"],
    examples: ["Check unread order messages."]
  },
  {
    key: "ecshopx_order_get_message_list",
    title: "ECShopX Order Get Message List",
    description: "List order messages.",
    domain: "orders",
    risk: "read",
    readOnly: true,
    cacheScope: "none",
    endpoint: { method: "GET", path: "/order/message/list", auth: "operator_jwt", timeoutMs: 15000 },
    params: [
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "page_size",
        location: "query",
        required: false,
        description: "Page size. Omitted defaults from catalog per tool; SDK clamps to maxPageSize."
      }
    ],
    outputSummaryFields: ["message_id", "title", "create_time", "read_status"],
    defaultPageSize: 10,
    maxPageSize: 20,
    examples: ["Read recent order messages."]
  },
  {
    key: "ecshopx_order_get_offline_payment_list",
    title: "ECShopX Order Get Offline Payment List",
    description: "List offline payment records.",
    domain: "orders",
    risk: "read",
    readOnly: true,
    cacheScope: "none",
    endpoint: { method: "GET", path: "/order/offline_payment/get_list", auth: "operator_jwt", timeoutMs: 15000 },
    params: [
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "page_size",
        location: "query",
        required: false,
        description: "Page size. Omitted defaults from catalog per tool; SDK clamps to maxPageSize."
      }
    ],
    outputSummaryFields: ["payment_id", "order_id", "status", "amount"],
    defaultPageSize: 10,
    maxPageSize: 20,
    examples: ["List offline transfer payment checks."]
  },
  {
    key: "ecshopx_order_get_offline_payment_info",
    title: "ECShopX Order Get Offline Payment Info",
    description: "Read one offline payment detail record.",
    domain: "orders",
    risk: "read",
    readOnly: true,
    cacheScope: "none",
    endpoint: { method: "GET", path: "/order/offline_payment/get_info", auth: "operator_jwt", timeoutMs: 15000 },
    params: [
      { name: "payment_id", location: "query", required: false, description: "Payment id if supported by upstream." },
      { name: "id", location: "query", required: false, description: "Generic detail id if upstream expects id." }
    ],
    outputSummaryFields: ["payment_id", "order_id", "status", "amount"],
    examples: ["Inspect one offline payment check record."]
  },
  {
    key: "ecshopx_shipping_templates_list",
    title: "ECShopX Shipping Templates List",
    description: "List shipping templates.",
    domain: "orders",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/shipping/templates/list", auth: "operator_jwt", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["id", "name", "status"],
    examples: ["Read shipping templates."]
  },
  {
    key: "ecshopx_shipping_templates_info",
    title: "ECShopX Shipping Templates Info",
    description: "Read one shipping template.",
    domain: "orders",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/shipping/templates/info/{id}", auth: "operator_jwt", timeoutMs: 10000 },
    params: [
      { name: "id", location: "path", required: true, description: "Shipping template id." }
    ],
    outputSummaryFields: ["id", "name", "valuation_type"],
    examples: ["Inspect one shipping template."]
  },
  {
    key: "ecshopx_company_get_resources",
    title: "ECShopX Company Get Resources",
    description: "Read currently enabled resource packages.",
    domain: "company",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/company/resources", auth: "operator_jwt", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["resource_code", "resource_name", "status"],
    examples: ["Show current company resources."]
  },
  {
    key: "ecshopx_company_get_setting",
    title: "ECShopX Company Get Setting",
    description: "Read current company base setting.",
    domain: "company",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/company/setting", auth: "operator_jwt", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["company_name", "shop_name", "default_lang"],
    examples: ["Read company base settings."]
  },
  {
    key: "ecshopx_company_get_settings",
    title: "ECShopX Company Get Settings",
    description: "Read the full settings bundle for the current company.",
    domain: "company",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/settings", auth: "operator_jwt", timeoutMs: 15000 },
    params: [],
    outputSummaryFields: ["company", "share", "privacy"],
    examples: ["Read all company settings."]
  },
  {
    key: "ecshopx_roles_list",
    title: "ECShopX Roles List",
    description: "List company roles.",
    domain: "company",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/roles/management", auth: "operator_jwt", timeoutMs: 10000 },
    params: [
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "page_size",
        location: "query",
        required: false,
        description: "Page size. Omitted defaults from catalog per tool; SDK clamps to maxPageSize."
      }
    ],
    outputSummaryFields: ["role_id", "name", "status"],
    defaultPageSize: 20,
    maxPageSize: 50,
    examples: ["List company roles."]
  },
  {
    key: "ecshopx_auth_invalidate",
    title: "ECShopX Auth Invalidate Token",
    description:
      "Invalidate the current operator JWT (logout). Without confirm/confirm_token/dry_run, defaults to dry_run preview with guard.confirm_token; pass confirm=true or confirm_token to execute.",
    domain: "auth",
    risk: "sensitive_write",
    readOnly: false,
    requiresConfirmation: true,
    cacheScope: "none",
    endpoint: { method: "GET", path: "/token/invalidate", auth: "operator_jwt", timeoutMs: 10000 },
    params: [],
    outputSummaryFields: ["result"],
    examples: ["Invalidate the current session token."]
  }
];

for (const tool of backendAgentCatalog) {
  CatalogToolSchema.parse(tool);
}

export function getCatalogTool(key: string): CatalogTool {
  const tool = backendAgentCatalog.find((entry) => entry.key === key);
  if (!tool) {
    throw new EcshopxUserError(
      `Unknown catalog tool: ${key}. Next: shopex catalog list | shopex catalog inspect <tool_key>`
    );
  }
  return tool;
}

/** Monotonic string for tooling / diff; bump when first-wave entries change. */
export const FIRST_WAVE_CATALOG_VERSION = "1.2.0";

/** Full catalog snapshot as JSON (see docs/ecshopx-api-mcp-cli-plan.md Catalog Schema). */
export function exportFirstWaveCatalogJson(): string {
  return JSON.stringify(
    {
      catalog_version: FIRST_WAVE_CATALOG_VERSION,
      exported_at: new Date().toISOString(),
      tool_count: backendAgentCatalog.length,
      tools: backendAgentCatalog
    },
    null,
    2
  );
}

// 向后兼容：保留 firstWaveCatalog 导出别名，避免外部已有引用报错
export const firstWaveCatalog = backendAgentCatalog;

