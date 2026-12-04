#!/usr/bin/env node
import { buildDoctorReport } from "./doctorReport.js";
import { buildEnvSnapshot } from "./envSnapshot.js";
import { readFlag } from "./cliFlags.js";
import { isMcpPingOk, runMcpPing } from "./mcpPing.js";
import { getCliVersionLine, getVersionReport } from "./versionInfo.js";
import {
  EcshopxApiClient,
  EcshopxUserError,
  TokenManager,
  allCatalog,
  backendAgentCatalog,
  diffBackendCatalogVsOpenApi,
  exportFirstWaveCatalogJson,
  fetchOpenApiDocument,
  frontAgentCatalog,
  getCatalogTool,
  isEcshopxUserError,
  maskSessionForDisplay
} from "ecshopx-agent-core";
import {
  handleStorefrontCategory,
  handleStorefrontCoupon,
  handleStorefrontGoods,
  handleStorefrontMember,
  handleStorefrontPoints,
  handleStorefrontPromo,
  handleStorefrontRecommend,
  handleStorefrontTemplate,
  persistAfterMemberInvoke
} from "./frontCli.js";
import { cliWantsVerboseOutput, printCliInvokeResult } from "./cliInvokeOutput.js";

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args[0] === "--version" || args[0] === "-V") {
    console.log(getCliVersionLine());
    process.exit(0);
  }

  if (args.length === 0 || args[0] === "help" || args[0] === "--help" || args[0] === "-h") {
    printHelp();
    process.exit(0);
  }

  const command = args[0];

  if (command === "env") {
    await handleEnv();
    process.exit(0);
  }

  if (command === "doctor") {
    await handleDoctor();
    process.exit(0);
  }

  if (command === "mcp") {
    process.exit(await handleMcp(args.slice(1)));
  }

  if (command === "version") {
    console.log(JSON.stringify(getVersionReport(), null, 2));
    process.exit(0);
  }

  if (command === "catalog") {
    await handleCatalog(args.slice(1));
    process.exit(0);
  }

  if (command === "tool") {
    await handleTool(args.slice(1));
    process.exit(0);
  }

  /** Short alias: `shopex invoke KEY --json '{}'` === `shopex tool invoke KEY --json '{}'`. */
  if (command === "invoke") {
    await handleTool(["invoke", ...args.slice(1)]);
    process.exit(0);
  }

  if (command === "auth") {
    await handleAuth(args.slice(1));
    process.exit(0);
  }

  /** Operator / admin API（需 operator JWT） */
  if (command === "admin_goods") {
    await handleAdminGoods(args.slice(1));
    process.exit(0);
  }

  if (command === "admin_orders") {
    await handleAdminOrders(args.slice(1));
    process.exit(0);
  }

  if (command === "admin_shipping") {
    await handleAdminShipping(args.slice(1));
    process.exit(0);
  }

  if (command === "admin_company") {
    await handleAdminCompany(args.slice(1));
    process.exit(0);
  }

  /** C 端 / H5（匿名或会员 JWT） */
  if (command === "goods") {
    await handleStorefrontGoods(args.slice(1));
    process.exit(0);
  }

  if (command === "category") {
    await handleStorefrontCategory(args.slice(1));
    process.exit(0);
  }

  if (command === "template") {
    await handleStorefrontTemplate(args.slice(1));
    process.exit(0);
  }

  if (command === "promo") {
    await handleStorefrontPromo(args.slice(1));
    process.exit(0);
  }

  if (command === "recommend") {
    await handleStorefrontRecommend(args.slice(1));
    process.exit(0);
  }

  if (command === "coupon") {
    await handleStorefrontCoupon(args.slice(1));
    process.exit(0);
  }

  if (command === "points") {
    await handleStorefrontPoints(args.slice(1));
    process.exit(0);
  }

  if (command === "member") {
    await handleStorefrontMember(args.slice(1));
    process.exit(0);
  }

  /** `shopex <catalog_tool_key>` === `shopex invoke <key> --json '{}'` when --json omitted. */
  if (command && isCatalogToolKey(command)) {
    const rest = args.slice(1);
    const hasJson = rest.includes("--json") || rest.some((a) => a.startsWith("--json="));
    await handleTool(
      hasJson ? ["invoke", command, ...rest] : ["invoke", command, "--json", "{}", ...rest]
    );
    process.exit(0);
  }

  console.error(`Unknown command: ${args.join(" ")}`);
  printHelp();
  process.exit(1);
}

async function handleEnv(): Promise<void> {
  const tokenManager = new TokenManager();
  const session = await tokenManager.loadMerged();
  console.log(JSON.stringify(buildEnvSnapshot(session), null, 2));
}

async function handleDoctor(): Promise<void> {
  const tokenManager = new TokenManager();
  const session = await tokenManager.loadMerged();
  console.log(JSON.stringify(buildDoctorReport(session), null, 2));
}

async function handleMcp(argv: string[]): Promise<number> {
  const sub = argv[0];
  if (sub === "ping") {
    const baseUrl = readFlag(argv, "--base-url");
    const host = readFlag(argv, "--host");
    const port = readFlag(argv, "--port");
    const token = readFlag(argv, "--token") ?? process.env.ECX_MCP_HTTP_TOKEN;
    const soft = argv.includes("--soft");
    const report = await runMcpPing({ baseUrl, host, port, token });
    console.log(JSON.stringify(report, null, 2));
    if (soft) {
      return 0;
    }
    return isMcpPingOk(report) ? 0 : 1;
  }
  throw new EcshopxUserError(`Unknown mcp subcommand: ${sub ?? "(none)"}. Try: shopex mcp ping`);
}

async function handleCatalog(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (sub === "list") {
    const scope = argv[1] ?? "all";
    const catalog =
      scope === "front"
        ? frontAgentCatalog
        : scope === "backend"
          ? backendAgentCatalog
          : scope === "all"
            ? allCatalog
            : null;
    if (!catalog) {
      throw new EcshopxUserError("Usage: shopex catalog list [all|front|backend]");
    }
    for (const tool of catalog) {
      console.log(`${tool.key}\t${tool.endpoint.method}\t${tool.endpoint.path}\t${tool.endpoint.auth}`);
    }
    return;
  }
  if (sub === "inspect") {
    const key = argv[1];
    if (!key) {
    throw new EcshopxUserError("Usage: shopex catalog inspect <tool_key>");
    }
    console.log(JSON.stringify(getCatalogTool(key), null, 2));
    return;
  }
  if (sub === "export") {
    console.log(exportFirstWaveCatalogJson());
    return;
  }
  if (sub === "openapi-check") {
    const url =
      readFlag(argv, "--url") ??
      (argv[1] && !argv[1].startsWith("--") ? argv[1] : undefined) ??
      process.env.ECX_OPENAPI_URL;
    if (!url) {
      throw new EcshopxUserError(
        "Usage: shopex catalog openapi-check <openapi_json_url> [--url <url>]  (or set ECX_OPENAPI_URL)"
      );
    }
    const doc = await fetchOpenApiDocument(url);
    const diff = diffBackendCatalogVsOpenApi(doc);
    console.log(JSON.stringify(diff, null, 2));
    return;
  }
  throw new EcshopxUserError(`Unknown catalog subcommand: ${sub ?? "(none)"}`);
}

async function handleTool(argv: string[]): Promise<void> {
  if (argv[0] !== "invoke") {
    throw new EcshopxUserError(
      "Usage: shopex tool invoke <tool_key> --json '{\"page\":1}' [--dry-run] [--confirm] [--confirm-token <token>]"
    );
  }
  const key = argv[1];
  const jsonValue = readFlag(argv, "--json");
  if (!key || jsonValue === undefined) {
    throw new EcshopxUserError(
      "Usage: shopex tool invoke <tool_key> --json '{\"page\":1}' [--dry-run] [--confirm] [--confirm-token <token>]"
    );
  }
  const dryRun = argv.includes("--dry-run");
  const confirm = argv.includes("--confirm");
  const confirmToken = readFlag(argv, "--confirm-token");

  const tool = getCatalogTool(key);
  let parsedInput: unknown;
  try {
    parsedInput = JSON.parse(jsonValue);
  } catch (err) {
    throw new EcshopxUserError(
      `Invalid JSON for --json: ${err instanceof Error ? err.message : String(err)}`
    );
  }
  if (!parsedInput || typeof parsedInput !== "object" || Array.isArray(parsedInput)) {
    throw new EcshopxUserError("Invalid --json payload: expected a JSON object (e.g. '{\"page\":1}').");
  }
  const input = parsedInput as Record<string, unknown>;
  const tokenManager = new TokenManager();
  const session = await tokenManager.loadMerged();
  const client = new EcshopxApiClient();
  const result = await client.invoke(tool, input, {
    session: session ?? undefined,
    ...(dryRun ? { dryRun: true } : {}),
    ...(confirm ? { confirm: true } : {}),
    ...(confirmToken ? { confirmToken } : {})
  });
  await persistIfRefreshed(tokenManager, result.refreshedToken);
  await persistAfterMemberInvoke(key, result, session);
  printCliInvokeResult(result, cliWantsVerboseOutput());
}

async function handleAuth(argv: string[]): Promise<void> {
  const sub = argv[0];
  const tokenManager = new TokenManager();

  if (sub === "login") {
    const baseUrl = readFlag(argv, "--base-url") ?? process.env.ECX_BASE_URL;
    const loginAccount = readFlag(argv, "--login-account");
    const password = readFlag(argv, "--password");
    if (!baseUrl || !loginAccount || !password) {
      throw new EcshopxUserError(
        "Usage: shopex auth login --base-url <url> --login-account <account> --password <password>\n" +
          "(ECX_BASE_URL can replace --base-url)"
      );
    }

    const client = new EcshopxApiClient();
    const tool = getCatalogTool("ecshopx_auth_login");
    const result = await client.invoke(tool, { loginAccount, password }, { baseUrl, refreshOnUnauthorized: false });
    const token = extractToken(result.data);
    if (!token) {
      throw new EcshopxUserError("Login succeeded but no token was found in response payload.");
    }

    const existing = await tokenManager.load();
    await tokenManager.save({
      ...existing,
      baseUrl,
      loginAccount,
      token,
      refreshedAt: new Date().toISOString()
    });

    console.log(JSON.stringify({ ok: true, summary: result.summary, loginAccount, baseUrl }, null, 2));
    return;
  }

  if (sub === "refresh") {
    const session = await tokenManager.loadMerged();
    if (!session?.baseUrl || !session?.token) {
      throw new EcshopxUserError("No session found. Run `shopex auth login` first or set ECX_BASE_URL + ECX_ACCESS_TOKEN.");
    }

    const client = new EcshopxApiClient();
    const tool = getCatalogTool("ecshopx_auth_refresh");
    const result = await client.invoke(tool, {}, { session, refreshOnUnauthorized: false });
    if (result.status < 200 || result.status >= 300) {
      throw new EcshopxUserError(`Token refresh failed with HTTP ${result.status}: ${result.summary}`);
    }
    const nextToken = result.refreshedToken ?? extractToken(result.data);
    if (!nextToken) {
      throw new EcshopxUserError("Token refresh succeeded but no refreshed token was found in response.");
    }
    await persistIfRefreshed(tokenManager, nextToken);
    const after = await tokenManager.loadMerged();
    console.log(
      JSON.stringify(
        { ok: true, summary: result.summary, refreshedAt: after?.refreshedAt ?? new Date().toISOString() },
        null,
        2
      )
    );
    return;
  }

  if (sub === "whoami") {
    const session = await tokenManager.loadMerged();
    if (!session?.baseUrl || !session?.token) {
      throw new EcshopxUserError("No session. Run `shopex auth login` or set ECX_BASE_URL and ECX_ACCESS_TOKEN.");
    }
    const client = new EcshopxApiClient();
    const tool = getCatalogTool("ecshopx_operator_get_info");
    const result = await client.invoke(tool, {}, { session });
    await persistIfRefreshed(tokenManager, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "basic") {
    const session = await tokenManager.loadMerged();
    if (!session?.baseUrl || !session?.token) {
      throw new EcshopxUserError("No session. Run `shopex auth login` or set ECX_BASE_URL and ECX_ACCESS_TOKEN.");
    }
    const client = new EcshopxApiClient();
    const tool = getCatalogTool("ecshopx_operator_get_basic");
    const result = await client.invoke(tool, {}, { session });
    await persistIfRefreshed(tokenManager, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "session" || sub === "show-session") {
    const session = await tokenManager.loadMerged();
    console.log(JSON.stringify(maskSessionForDisplay(session), null, 2));
    return;
  }

  if (sub === "invalidate") {
    const dryRun = argv.includes("--dry-run");
    const confirm = argv.includes("--confirm");
    const confirmToken = readFlag(argv, "--confirm-token");
    const session = await tokenManager.loadMerged();
    if (!session?.baseUrl || !session?.token) {
      throw new EcshopxUserError("No session. Run `shopex auth login` or set ECX_BASE_URL and ECX_ACCESS_TOKEN.");
    }
    const client = new EcshopxApiClient();
    const tool = getCatalogTool("ecshopx_auth_invalidate");
    const result = await client.invoke(tool, {}, {
      session,
      ...(dryRun ? { dryRun: true } : {}),
      ...(confirm ? { confirm: true } : {}),
      ...(confirmToken ? { confirmToken } : {})
    });
    if (!result.dryRun && result.status >= 200 && result.status < 300) {
      await tokenManager.save({
        ...session,
        token: undefined,
        refreshedAt: new Date().toISOString()
      });
    }
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  throw new EcshopxUserError(`Unknown auth subcommand: ${sub ?? "(none)"}`);
}

async function handleAdminGoods(argv: string[]): Promise<void> {
  const sub = argv[0];
  const session = await new TokenManager().loadMerged();
  if (!session?.baseUrl || !session?.token) {
      throw new EcshopxUserError("No session. Run `shopex auth login` or set ECX_BASE_URL and ECX_ACCESS_TOKEN.");
  }
  const client = new EcshopxApiClient();

  if (sub === "search") {
    const result = await client.invoke(
      getCatalogTool("ecshopx_goods_search"),
      {
        keyword: readFlag(argv, "--keyword"),
        page: num(readFlag(argv, "--page")),
        page_size: num(readFlag(argv, "--page-size"))
      },
      { session }
    );
    await persistIfRefreshed(new TokenManager(), result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "get") {
    const itemId = readFlag(argv, "--item-id");
    if (!itemId) {
      throw new EcshopxUserError("Usage: shopex admin_goods get --item-id <id>");
    }
    const result = await client.invoke(getCatalogTool("ecshopx_goods_get_detail"), { item_id: itemId }, { session });
    await persistIfRefreshed(new TokenManager(), result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "categories") {
    const result = await client.invoke(getCatalogTool("ecshopx_goods_list_categories"), {}, { session });
    await persistIfRefreshed(new TokenManager(), result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "category") {
    const categoryId = readFlag(argv, "--category-id");
    if (!categoryId) {
      throw new EcshopxUserError("Usage: shopex admin_goods category --category-id <id>");
    }
    const result = await client.invoke(
      getCatalogTool("ecshopx_goods_get_category"),
      { category_id: categoryId },
      { session }
    );
    await persistIfRefreshed(new TokenManager(), result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "tags") {
    const result = await client.invoke(
      getCatalogTool("ecshopx_goods_list_tags"),
      {
        page: num(readFlag(argv, "--page")),
        page_size: num(readFlag(argv, "--page-size"))
      },
      { session }
    );
    await persistIfRefreshed(new TokenManager(), result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "sku") {
    const result = await client.invoke(
      getCatalogTool("ecshopx_goods_search_sku"),
      {
        keyword: readFlag(argv, "--keyword"),
        page: num(readFlag(argv, "--page")),
        page_size: num(readFlag(argv, "--page-size"))
      },
      { session }
    );
    await persistIfRefreshed(new TokenManager(), result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  throw new EcshopxUserError(`Unknown admin_goods subcommand: ${sub ?? "(none)"}`);
}

async function handleAdminOrders(argv: string[]): Promise<void> {
  const sub = argv[0];
  const session = await new TokenManager().loadMerged();
  if (!session?.baseUrl || !session?.token) {
    throw new EcshopxUserError("No session. Run `shopex auth login` or set ECX_BASE_URL and ECX_ACCESS_TOKEN.");
  }
  const client = new EcshopxApiClient();
  const tm = new TokenManager();

  if (sub === "messages:new") {
    const result = await client.invoke(getCatalogTool("ecshopx_order_get_message_new"), {}, { session });
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "messages:list") {
    const result = await client.invoke(
      getCatalogTool("ecshopx_order_get_message_list"),
      {
        page: num(readFlag(argv, "--page")),
        page_size: num(readFlag(argv, "--page-size"))
      },
      { session }
    );
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "offline-payments") {
    const result = await client.invoke(
      getCatalogTool("ecshopx_order_get_offline_payment_list"),
      {
        page: num(readFlag(argv, "--page")),
        page_size: num(readFlag(argv, "--page-size"))
      },
      { session }
    );
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "offline-payment") {
    const paymentId = readFlag(argv, "--payment-id");
    if (!paymentId) {
      throw new EcshopxUserError("Usage: shopex admin_orders offline-payment --payment-id <id>");
    }
    const result = await client.invoke(
      getCatalogTool("ecshopx_order_get_offline_payment_info"),
      { payment_id: paymentId },
      { session }
    );
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  throw new EcshopxUserError(`Unknown admin_orders subcommand: ${sub ?? "(none)"}`);
}

async function handleAdminShipping(argv: string[]): Promise<void> {
  const sub = argv[0];
  const tm = new TokenManager();
  const session = await tm.loadMerged();
  if (!session?.baseUrl || !session?.token) {
    throw new EcshopxUserError("No session. Run `shopex auth login` or set ECX_BASE_URL and ECX_ACCESS_TOKEN.");
  }
  const client = new EcshopxApiClient();

  if (sub === "templates") {
    const result = await client.invoke(getCatalogTool("ecshopx_shipping_templates_list"), {}, { session });
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "template") {
    const id = readFlag(argv, "--id");
    if (!id) {
      throw new EcshopxUserError("Usage: shopex admin_shipping template --id <id>");
    }
    const result = await client.invoke(getCatalogTool("ecshopx_shipping_templates_info"), { id }, { session });
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  throw new EcshopxUserError(`Unknown admin_shipping subcommand: ${sub ?? "(none)"}`);
}

async function handleAdminCompany(argv: string[]): Promise<void> {
  const sub = argv[0];
  const tm = new TokenManager();
  const session = await tm.loadMerged();
  if (!session?.baseUrl || !session?.token) {
    throw new EcshopxUserError("No session. Run `shopex auth login` or set ECX_BASE_URL and ECX_ACCESS_TOKEN.");
  }
  const client = new EcshopxApiClient();

  if (sub === "resources") {
    const result = await client.invoke(getCatalogTool("ecshopx_company_get_resources"), {}, { session });
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "setting") {
    const result = await client.invoke(getCatalogTool("ecshopx_company_get_setting"), {}, { session });
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "settings") {
    const result = await client.invoke(getCatalogTool("ecshopx_company_get_settings"), {}, { session });
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  if (sub === "roles") {
    const result = await client.invoke(
      getCatalogTool("ecshopx_roles_list"),
      {
        page: num(readFlag(argv, "--page")),
        page_size: num(readFlag(argv, "--page-size"))
      },
      { session }
    );
    await persistIfRefreshed(tm, result.refreshedToken);
    printCliInvokeResult(result, cliWantsVerboseOutput());
    return;
  }

  throw new EcshopxUserError(`Unknown admin_company subcommand: ${sub ?? "(none)"}`);
}

async function persistIfRefreshed(tokenManager: TokenManager, refreshedToken: string | undefined): Promise<void> {
  if (!refreshedToken) {
    return;
  }
  const current = await tokenManager.loadMerged();
  if (!current?.baseUrl) {
    return;
  }
  await tokenManager.save({
    ...current,
    token: refreshedToken,
    refreshedAt: new Date().toISOString()
  });
}

function num(v: string | undefined): number | undefined {
  if (v === undefined) {
    return undefined;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function extractToken(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }

  const record = payload as Record<string, unknown>;
  const data = record.data;
  if (data && typeof data === "object") {
    const token = (data as Record<string, unknown>).token;
    if (typeof token === "string" && token.length > 0) {
      return token;
    }
  }
  if (typeof record.token === "string" && record.token.length > 0) {
    return record.token;
  }

  return undefined;
}

function isCatalogToolKey(key: string): boolean {
  return allCatalog.some((t) => t.key === key);
}

function printHelp(): void {
  console.log(`# If this text looks outdated: cd ai-tool && npm run build -w ecshopx-cli  (then npx -w ecshopx-cli shopex help again)

shopex --version | -V   (print shopex semver)
shopex version   (JSON: cli / agent-core / mcp-server versions + Node)

shopex env   (print ECX_* env + masked session; for MCP/Docker troubleshooting)
shopex doctor   (JSON: versions + env + catalog counts (backend / front / total); one-shot diagnostics)

shopex mcp ping [--base-url http://127.0.0.1:3030] [--host H] [--port P] [--token T] [--soft]
  (GET /, /health, GET /mcp; --token or ECX_MCP_HTTP_TOKEN adds GET /mcp with Bearer; exit 1 if unhealthy unless --soft)

--- C-end / H5 (ECX_BASE_URL; catalog: shopex catalog list front)
  goods list [--keyword K] [--page N] [--page-size N] [--company-id N] [--item-type T] [--category-id N]
  goods detail --item-id <id> [--company-id N]
  category list [--company-id N]
  category children --cat-id <id> [--company-id N]
  template widget --data-type <sales|...> --data-value <v> --num <n> [--company-id N]
  promo seckill-list | seckill-info [--activity-id N] | groups-list  [--company-id N]
  recommend like [--page N] [--page-size N] [--company-id N]
  coupon public-list [--company-id N]
  points rule [--company-id N]
  member login --username U --password P [--company-id N] [--verbose]
    (default output: { "ok", "token" }; add --verbose for full tool + request + response JSON)
  member refresh | profile | statistical | cart | cart-count | vip | points | addresses | invoices
  member browse-history | orders | coupons  [--page N] [--page-size N]
  member cart-add --item-id <id> [--num N] [--dry-run] [--confirm] [--confirm-token <token>]

--- Operator / admin (shopex auth login or ECX_ACCESS_TOKEN; paths /api/goods, /api/order, ...)
shopex auth login [--base-url <url>] --login-account <account> --password <password>
  (--base-url optional if ECX_BASE_URL is set)

shopex auth refresh
shopex auth whoami
shopex auth basic     (GET /operator/basic)
shopex auth invalidate [--dry-run] [--confirm] [--confirm-token <token>]   (GET /token/invalidate)
shopex auth session   (masked token view; alias: show-session)

shopex admin_goods search --keyword <k> [--page N] [--page-size N]
shopex admin_goods get --item-id <id>
shopex admin_goods categories
shopex admin_goods category --category-id <id>
shopex admin_goods tags [--page N] [--page-size N]
shopex admin_goods sku --keyword <k> [--page N] [--page-size N]

shopex admin_orders messages:new
shopex admin_orders messages:list [--page N] [--page-size N]
shopex admin_orders offline-payments [--page N] [--page-size N]
shopex admin_orders offline-payment --payment-id <id>

shopex admin_shipping templates
shopex admin_shipping template --id <id>

shopex admin_company resources
shopex admin_company setting
shopex admin_company settings
shopex admin_company roles [--page N] [--page-size N]

shopex catalog list [all|front|backend]   (default all; front = C-end+H5+member catalog only)
shopex catalog inspect <tool_key>
shopex catalog export   (full first-wave backend JSON; front tools: use inspect / allCatalog)
shopex catalog openapi-check [<url>] [--url <url>]   (JSON diff vs first-wave backend; ECX_OPENAPI_URL)
shopex invoke <tool_key> --json '{"page":1,"page_size":10}' [--dry-run] [--confirm] [--confirm-token <token>]
  (alias of: shopex tool invoke <tool_key> --json ...)
shopex <tool_key> ...   (catalog key as first arg; if --json omitted, uses '{}')`);
}

void main().catch((e: unknown) => {
  if (isEcshopxUserError(e)) {
    console.error(e.message);
    process.exit(1);
  }
  console.error(e);
  process.exit(1);
});
