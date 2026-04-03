/**
 * C 端 / H5 storefront CLI：`shopex goods list`、`shopex member login` 等。
 */
import {
  EcshopxApiClient,
  EcshopxUserError,
  getCatalogTool,
  TokenManager,
  type SessionState,
  type ToolInvokeResult
} from "ecshopx-agent-core";
import { readFlagFlexible as readFlag } from "./cliFlags.js";
import {
  cliWantsVerboseOutput,
  extractMemberTokenFromInvokeData,
  printToolInvokeResult
} from "./cliInvokeOutput.js";
/** Shown when `shopex template widget` is incomplete or `template` subcommand is wrong. */
const TEMPLATE_WIDGET_USAGE = [
  "缺少参数：装修组件需要 --data-type、--data-value 与 --num。",
  "",
  "用法:",
  "  npx -w ecshopx-cli shopex template widget --data-type <类型> --data-value <值> --num <数量> [--company-id N] [--page N] [--page-size N]",
  "",
  "示例:",
  "  npx -w ecshopx-cli shopex template widget --data-type sales --data-value 1 --num 10",
  "",
  "data-type 常见值: main_category, category, seckill, group, sales, items, pointsmall_items, distributor（详见 `shopex catalog inspect ecshopx_h5_template_widget_items`）。",
  "",
  "Usage:",
  "  shopex template widget --data-type <sales|...> --data-value <v> --num <n> [--company-id N]"
].join("\n");

function num(v: string | undefined): number | undefined {
  if (v === undefined) {
    return undefined;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export async function persistAfterMemberInvoke(
  toolKey: string,
  result: ToolInvokeResult,
  sessionBefore: SessionState | null
): Promise<void> {
  const tm = new TokenManager();
  if (!sessionBefore?.baseUrl) {
    return;
  }
  if (toolKey === "ecshopx_member_auth_login" && result.status >= 200 && result.status < 300) {
    const token = extractMemberTokenFromInvokeData(result.data);
    if (token) {
      await tm.save({
        ...sessionBefore,
        memberToken: token,
        refreshedAt: new Date().toISOString()
      });
    }
    return;
  }
  if (result.refreshedToken) {
    const tool = getCatalogTool(toolKey);
    if (tool.endpoint.auth === "member_jwt") {
      await tm.save({
        ...sessionBefore,
        memberToken: result.refreshedToken,
        refreshedAt: new Date().toISOString()
      });
    }
  }
}

function requireMemberJwt(session: SessionState | null): void {
  const has =
    (session?.memberToken && String(session.memberToken).length > 0) ||
    (typeof process.env.ECX_MEMBER_ACCESS_TOKEN === "string" && process.env.ECX_MEMBER_ACCESS_TOKEN.length > 0);
  if (!has) {
    throw new EcshopxUserError(
      "Member JWT required. Set ECX_MEMBER_ACCESS_TOKEN or run `shopex member login`."
    );
  }
}

async function invokeFront(
  toolKey: string,
  input: Record<string, unknown>,
  opts: { requireMemberJwt?: boolean; dryRun?: boolean; confirm?: boolean; confirmToken?: string } = {}
): Promise<void> {
  const tm = new TokenManager();
  const sessionBefore = await tm.loadMerged();
  if (!sessionBefore?.baseUrl) {
    throw new EcshopxUserError(
      "Missing API base URL. Set ECX_BASE_URL or run `shopex auth login` once to save baseUrl in session."
    );
  }
  if (opts.requireMemberJwt) {
    requireMemberJwt(sessionBefore);
  }
  const client = new EcshopxApiClient();
  const tool = getCatalogTool(toolKey);
  const result = await client.invoke(tool, input, {
    session: sessionBefore ?? undefined,
    ...(opts.dryRun ? { dryRun: true } : {}),
    ...(opts.confirm ? { confirm: true } : {}),
    ...(opts.confirmToken ? { confirmToken: opts.confirmToken } : {})
  });
  await persistAfterMemberInvoke(toolKey, result, sessionBefore);
  printToolInvokeResult(result, toolKey, cliWantsVerboseOutput());
}

export async function handleStorefrontGoods(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (sub === "list") {
    await invokeFront("ecshopx_h5_goods_list", {
      keywords: readFlag(argv, "--keyword"),
      page: num(readFlag(argv, "--page")),
      pageSize: num(readFlag(argv, "--page-size")),
      company_id: num(readFlag(argv, "--company-id")),
      item_type: readFlag(argv, "--item-type"),
      category_id: num(readFlag(argv, "--category-id"))
    });
    return;
  }
  if (sub === "detail") {
    const itemId = readFlag(argv, "--item-id");
    if (!itemId) {
      throw new EcshopxUserError(
        "缺少商品 id。\n" +
          "  用法: shopex goods detail --item-id <id> [--company-id N]\n" +
          "  示例: shopex goods detail --item-id 3327\n" +
          "  说明: 也支持 --item_id 3327（与 --item-id 等价）"
      );
    }
    await invokeFront("ecshopx_h5_goods_detail", {
      item_id: itemId,
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  throw new EcshopxUserError(`Unknown goods subcommand: ${sub ?? "(none)"}. Try: shopex goods list | shopex goods detail`);
}

export async function handleStorefrontCategory(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (sub === "list") {
    await invokeFront("ecshopx_h5_category_list", {
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  if (sub === "children") {
    const catId = readFlag(argv, "--cat-id");
    if (!catId) {
      throw new EcshopxUserError("Usage: shopex category children --cat-id <id> [--company-id N]");
    }
    await invokeFront("ecshopx_h5_category_children", {
      cat_id: catId,
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  throw new EcshopxUserError(`Unknown category subcommand: ${sub ?? "(none)"}. Try: shopex category list | children`);
}

export async function handleStorefrontTemplate(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (sub !== "widget") {
    const head = !sub
      ? "缺少子命令。当前仅支持: shopex template widget …\n\n"
      : `无法识别的子命令: ${sub}\n\n当前仅支持: shopex template widget …\n\n`;
    throw new EcshopxUserError(head + TEMPLATE_WIDGET_USAGE);
  }
  const dataType = readFlag(argv, "--data-type");
  const dataValue = readFlag(argv, "--data-value");
  const numRaw = readFlag(argv, "--num");
  if (!dataType || dataValue === undefined || !numRaw) {
    throw new EcshopxUserError(TEMPLATE_WIDGET_USAGE);
  }
  await invokeFront("ecshopx_h5_template_widget_items", {
    data_type: dataType,
    data_value: dataValue,
    num: num(numRaw),
    company_id: num(readFlag(argv, "--company-id")),
    page: num(readFlag(argv, "--page")),
    pageSize: num(readFlag(argv, "--page-size"))
  });
}

export async function handleStorefrontPromo(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (sub === "seckill-list") {
    await invokeFront("ecshopx_h5_promo_seckill_list", {
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  if (sub === "seckill-info") {
    await invokeFront("ecshopx_h5_promo_seckill_info", {
      activity_id: num(readFlag(argv, "--activity-id")),
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  if (sub === "groups-list") {
    await invokeFront("ecshopx_h5_promo_groups_list", {
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  throw new EcshopxUserError(
    `Unknown promo subcommand: ${sub ?? "(none)"}. Try: shopex promo seckill-list | seckill-info | groups-list`
  );
}

export async function handleStorefrontRecommend(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (sub === "like") {
    await invokeFront("ecshopx_h5_recommend_like_list", {
      page: num(readFlag(argv, "--page")),
      pageSize: num(readFlag(argv, "--page-size")),
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  throw new EcshopxUserError(`Unknown recommend subcommand: ${sub ?? "(none)"}. Try: shopex recommend like`);
}

export async function handleStorefrontCoupon(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (sub === "public-list") {
    await invokeFront("ecshopx_h5_coupon_public_list", {
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  throw new EcshopxUserError(`Unknown coupon subcommand: ${sub ?? "(none)"}. Try: shopex coupon public-list`);
}

export async function handleStorefrontPoints(argv: string[]): Promise<void> {
  const sub = argv[0];
  if (sub === "rule") {
    await invokeFront("ecshopx_member_points_rule_get", {
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  throw new EcshopxUserError(`Unknown points subcommand: ${sub ?? "(none)"}. Try: shopex points rule`);
}

export async function handleStorefrontMember(argv: string[]): Promise<void> {
  const sub = argv[0];
  const dryRun = argv.includes("--dry-run");
  const confirm = argv.includes("--confirm");
  const confirmToken = readFlag(argv, "--confirm-token");

  if (sub === "login") {
    const username = readFlag(argv, "--username");
    const password = readFlag(argv, "--password");
    if (!username || !password) {
      throw new EcshopxUserError(
        "Usage: shopex member login --username <account_or_mobile> --password <password> [--company-id N]\n" +
          "Add --verbose for full JSON (tool metadata + request + response). Default output: { ok, token } only."
      );
    }
    await invokeFront("ecshopx_member_auth_login", {
      username,
      password,
      mobile: readFlag(argv, "--mobile"),
      company_id: num(readFlag(argv, "--company-id"))
    });
    return;
  }
  if (sub === "refresh") {
    await invokeFront("ecshopx_member_auth_refresh", {}, { requireMemberJwt: true });
    return;
  }
  if (sub === "profile") {
    await invokeFront("ecshopx_member_profile_get", {}, { requireMemberJwt: true });
    return;
  }
  if (sub === "statistical") {
    await invokeFront("ecshopx_member_statistical_get", {}, { requireMemberJwt: true });
    return;
  }
  if (sub === "browse-history") {
    await invokeFront(
      "ecshopx_member_browse_history_list",
      { page: num(readFlag(argv, "--page")), pageSize: num(readFlag(argv, "--page-size")) },
      { requireMemberJwt: true }
    );
    return;
  }
  if (sub === "orders") {
    await invokeFront(
      "ecshopx_member_orders_list",
      {
        page: num(readFlag(argv, "--page")),
        pageSize: num(readFlag(argv, "--page-size")),
        status: readFlag(argv, "--status")
      },
      { requireMemberJwt: true }
    );
    return;
  }
  if (sub === "cart") {
    await invokeFront(
      "ecshopx_member_cart_get",
      { distributor_id: readFlag(argv, "--distributor-id") },
      { requireMemberJwt: true }
    );
    return;
  }
  if (sub === "cart-count") {
    await invokeFront("ecshopx_member_cart_count", {}, { requireMemberJwt: true });
    return;
  }
  if (sub === "cart-add") {
    const itemId = readFlag(argv, "--item-id");
    if (!itemId) {
      throw new EcshopxUserError("Usage: shopex member cart-add --item-id <id> [--num N] [--dry-run] [--confirm]");
    }
    await invokeFront(
      "ecshopx_member_cart_item_add",
      {
        item_id: itemId,
        num: num(readFlag(argv, "--num")),
        distributor_id: readFlag(argv, "--distributor-id")
      },
      {
        requireMemberJwt: true,
        dryRun,
        confirm,
        confirmToken
      }
    );
    return;
  }
  if (sub === "coupons") {
    await invokeFront(
      "ecshopx_member_coupons_list",
      { page: num(readFlag(argv, "--page")), pageSize: num(readFlag(argv, "--page-size")) },
      { requireMemberJwt: true }
    );
    return;
  }
  if (sub === "vip") {
    await invokeFront("ecshopx_member_vip_get", {}, { requireMemberJwt: true });
    return;
  }
  if (sub === "points") {
    await invokeFront("ecshopx_member_points_info", {}, { requireMemberJwt: true });
    return;
  }
  if (sub === "addresses") {
    await invokeFront("ecshopx_member_addresses_list", {}, { requireMemberJwt: true });
    return;
  }
  if (sub === "invoices") {
    await invokeFront("ecshopx_member_invoices_list", {}, { requireMemberJwt: true });
    return;
  }

  throw new EcshopxUserError(`Unknown member subcommand: ${sub ?? "(none)"}. See: shopex help`);
}
