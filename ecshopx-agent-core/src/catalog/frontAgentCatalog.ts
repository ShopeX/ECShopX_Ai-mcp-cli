import { z } from "zod";
import type { CatalogTool } from "../types.js";

/** H5 / member list tools: default page size when `page`/`pageSize` omitted (`buildRequest` also sets `page=1`). */
const H5_LIST_DEFAULT_PAGE_SIZE = 10;
/** Upper bound for `pageSize` on generic H5 lists (goods list uses a smaller cap in-catalog). */
const H5_LIST_MAX_PAGE_SIZE = 50;

const CatalogToolSchema = z.object({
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
    auth: z.enum(["none", "operator_jwt", "token_header", "member_jwt"]),
    refreshPath: z.string().optional(),
    timeoutMs: z.number().optional()
  }),
  params: z.array(z.object({
    name: z.string(),
    location: z.enum(["path", "query", "body", "header"]),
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

export const frontAgentCatalog: CatalogTool[] = [
  {
    key: "ecshopx_member_auth_login",
    title: "Member login (H5)",
    titleZh: "会员登录（H5）",
    description:
      "Sign in a storefront member via the H5 / miniapp login API (password, mobile, or SMS depending on store settings).",
    descriptionZh: "通过 H5 / 小程序登录接口完成会员登录（密码、手机号或短信等，依店铺配置）。",
    cliCommand: "shopex member login",
    domain: "front_auth",
    risk: "read",
    readOnly: true,
    cacheScope: "none",
    endpoint: { method: "POST", path: "/h5app/wxapp/new_login", auth: "none", timeoutMs: 15000 },
    params: [
      {
        name: "username",
        location: "body",
        required: false,
        description:
          "Member login account (mobile or account). Required for local password login; `shopex member login` requires this with password."
      },
      {
        name: "password",
        location: "body",
        required: false,
        description: "Member password. Required for local password login; `shopex member login` requires this with username."
      },
      { name: "mobile", location: "body", required: false, description: "Member mobile number when SMS login is enabled." },
      { name: "vcode", location: "body", required: false, description: "SMS or image verification code, depending on store setup." },
      { name: "company_id", location: "body", required: false, description: "Store company id for front-end routing." },
      {
        name: "auth_type",
        location: "body",
        required: false,
        description: "Upstream switch: local (account/password), wxapp, etc. SDK defaults to local."
      },
      {
        name: "check_type",
        location: "body",
        required: false,
        description: "For local login: password or mobile. SDK defaults to password."
      },
      { name: "silent", location: "body", required: false, description: "1 = return errors in payload instead of throwing." },
      { name: "auto_register", location: "body", required: false, description: "0 = do not auto-register; 1 = register if missing." },
      { name: "trustlogin_tag", location: "body", required: false, description: "e.g. weixin." },
      { name: "version_tag", location: "body", required: false, description: "e.g. touch for H5." },
      { name: "country_code", location: "body", required: false, description: "Locale, e.g. zh-CN." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." }
    ],
    outputSummaryFields: ["token"],
    defaultBody: {
      auth_type: "local",
      check_type: "password",
      silent: 1,
      auto_register: 0,
      trustlogin_tag: "weixin",
      version_tag: "touch",
      country_code: "zh-CN"
    },
    examples: ["Log into a member account for personalized recommendation reads."]
  },
  {
    key: "ecshopx_member_auth_refresh",
    title: "Member token refresh",
    titleZh: "会员令牌刷新",
    description: "Refresh the current member JWT using the storefront token refresh endpoint.",
    descriptionZh: "通过门店前台的 token 刷新接口续期当前会员 JWT。",
    cliCommand: "shopex member refresh",
    domain: "front_auth",
    risk: "read",
    readOnly: true,
    cacheScope: "none",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/token/refresh",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [],
    outputSummaryFields: ["result", "token"],
    examples: ["Refresh the current member token before more front-end calls."]
  },
  {
    key: "ecshopx_h5_goods_list",
    title: "Goods list (H5)",
    titleZh: "商品列表（H5）",
    description: "List storefront goods for search, ranking, hot-sale, or category browsing (anonymous or contextual).",
    descriptionZh: "分页列出 H5 商品，用于搜索、榜单、热卖或分类浏览（可匿名）。",
    cliCommand: "shopex goods list",
    domain: "front_goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/goods/items", auth: "none", timeoutMs: 15000 },
    params: [
      {
        name: "company_id",
        location: "query",
        required: false,
        description: "Store company id. SDK defaults to 1 when omitted (matches typical single-mall setups)."
      },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." },
      { name: "page", location: "query", required: false, description: "Page number, starting from 1. Omitted values default to 1 when the tool defines default pagination." },
      { name: "pageSize", location: "query", required: false, description: "Page size. SDK defaults to 3 and caps at 10 for this tool (upstream may allow higher)." },
      { name: "keywords", location: "query", required: false, description: "Keyword search string." },
      { name: "category_id", location: "query", required: false, description: "Category id filter." },
      { name: "main_category", location: "query", required: false, description: "Top-level category id filter." },
      { name: "goodsSort", location: "query", required: false, description: "Sort mode: 1 sales desc, 2 price desc, 3 price asc, 4 newest, 5 stock desc." },
      { name: "distributor_id", location: "query", required: false, description: "Store / distributor context when browsing a shop." },
      { name: "brand_id", location: "query", required: false, description: "Brand filter." },
      { name: "tag_id", location: "query", required: false, description: "Goods tag filter." },
      {
        name: "item_type",
        location: "query",
        required: false,
        description:
          "Goods type: e.g. normal (physical), services. Upstream defaults to services when omitted; SDK defaults to normal when omitted."
      }
    ],
    outputSummaryFields: ["item_id", "item_name", "price", "sales", "store"],
    defaultPageSize: 3,
    maxPageSize: 10,
    defaultQuery: {
      company_id: 1,
      item_type: "normal"
    },
    examples: ["List top-selling goods for anonymous users by passing goodsSort=1."]
  },
  {
    key: "ecshopx_h5_goods_detail",
    title: "Goods detail (H5)",
    titleZh: "商品详情（H5）",
    description: "Fetch one H5 goods detail by item id for recommendation or product explanation.",
    descriptionZh: "按商品 ID 获取 H5 商品详情，用于推荐话术或商品说明。",
    cliCommand: "shopex goods detail",
    domain: "front_goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/goods/items/{item_id}", auth: "none", timeoutMs: 15000 },
    params: [
      { name: "item_id", location: "path", required: true, description: "Goods item id." },
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." },
      { name: "distributor_id", location: "query", required: false, description: "Store / distributor context when reading the goods detail." }
    ],
    outputSummaryFields: ["item_id", "item_name", "price", "store", "sales"],
    examples: ["Inspect a recommended product before explaining why it matches the user."]
  },
  {
    key: "ecshopx_h5_category_list",
    title: "Category list (H5)",
    titleZh: "商品分类列表（H5）",
    description: "Read the storefront goods category tree (top-level or flat list per upstream).",
    descriptionZh: "读取 H5 商品分类列表（结构依上游接口）。",
    cliCommand: "shopex category list",
    domain: "front_goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/goods/category", auth: "none", timeoutMs: 10000 },
    params: [
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." }
    ],
    outputSummaryFields: ["cat_id", "cat_name", "parent_id"],
    examples: ["List storefront categories for navigation or recommendation facets."]
  },
  {
    key: "ecshopx_h5_category_children",
    title: "Category children (H5)",
    titleZh: "子分类（H5）",
    description: "Fetch child categories under one category id for drill-down navigation.",
    descriptionZh: "按父分类 ID 拉取子分类，用于导航层级展开。",
    cliCommand: "shopex category children",
    domain: "front_goods",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/goods/category/{cat_id}", auth: "none", timeoutMs: 10000 },
    params: [
      { name: "cat_id", location: "path", required: true, description: "Category id." },
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." }
    ],
    outputSummaryFields: ["cat_id", "cat_name", "parent_id"],
    examples: ["Expand one category tree for storefront recommendation context."]
  },
  {
    key: "ecshopx_h5_template_widget_items",
    title: "Template widget items (H5)",
    titleZh: "装修组件商品（H5）",
    description: "Fetch goods for a page template widget (hot-sale, seckill, group-buy, curated blocks, etc.).",
    descriptionZh: "按装修组件类型拉取商品（热卖、秒杀、拼团、人工选品等）。",
    cliCommand: "shopex template widget",
    domain: "front_recommendation",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/pagestemplate/widget/items", auth: "none", timeoutMs: 15000 },
    params: [
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." },
      { name: "regionauth_id", location: "query", required: false, description: "Region auth id." },
      { name: "distributor_id", location: "query", required: false, description: "Store / distributor context." },
      { name: "data_type", location: "query", required: true, description: "Widget source: main_category, category, seckill, group, sales, items, pointsmall_items, distributor." },
      { name: "data_value", location: "query", required: true, description: "Widget source value. For pointsmall_items, pass item ids joined by commas." },
      { name: "num", location: "query", required: true, description: "Desired result size." },
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "pageSize",
        location: "query",
        required: false,
        description: "Page size. SDK defaults to 10 and caps at 50 for this tool."
      },
      { name: "sort_gte", location: "query", required: false, description: "Optional minimum sort value for widget filtering." }
    ],
    outputSummaryFields: ["item_id", "item_name", "price", "sales"],
    defaultPageSize: H5_LIST_DEFAULT_PAGE_SIZE,
    maxPageSize: H5_LIST_MAX_PAGE_SIZE,
    examples: ["Fetch the storefront hot-sale block by passing data_type=sales."]
  },
  {
    key: "ecshopx_h5_promo_seckill_list",
    title: "Seckill campaigns list (H5)",
    titleZh: "秒杀活动列表（H5）",
    description: "List storefront seckill campaigns available for discovery.",
    descriptionZh: "列出当前可参与的秒杀活动。",
    cliCommand: "shopex promo seckill-list",
    domain: "front_promotions",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/promotion/seckillactivity/getlist", auth: "none", timeoutMs: 10000 },
    params: [
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." }
    ],
    outputSummaryFields: ["activity_id", "activity_name", "start_time", "end_time"],
    examples: ["List current seckill campaigns for anonymous promotion recommendation."]
  },
  {
    key: "ecshopx_h5_promo_seckill_info",
    title: "Seckill campaign detail (H5)",
    titleZh: "秒杀活动详情（H5）",
    description: "Fetch one seckill campaign detail including goods list.",
    descriptionZh: "获取单个秒杀活动详情（含活动商品列表）。",
    cliCommand: "shopex promo seckill-info",
    domain: "front_promotions",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/promotion/seckillactivity/getinfo", auth: "none", timeoutMs: 10000 },
    params: [
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." },
      { name: "activity_id", location: "query", required: false, description: "Seckill activity id when upstream expects explicit selection." }
    ],
    outputSummaryFields: ["activity_id", "activity_name", "items", "item_list"],
    examples: ["Inspect a seckill campaign before recommending it to the user."]
  },
  {
    key: "ecshopx_h5_promo_groups_list",
    title: "Group-buy list (H5)",
    titleZh: "拼团活动列表（H5）",
    description: "List storefront group-buy campaigns.",
    descriptionZh: "列出拼团活动。",
    cliCommand: "shopex promo groups-list",
    domain: "front_promotions",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/promotions/groups", auth: "none", timeoutMs: 10000 },
    params: [
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." }
    ],
    outputSummaryFields: ["groups_activity_id", "activity_name", "start_time", "end_time"],
    examples: ["List group-buy activities for event recommendation."]
  },
  {
    key: "ecshopx_h5_recommend_like_list",
    title: "Guess-you-like list (H5)",
    titleZh: "猜你喜欢（H5）",
    description: "Read the storefront guess-you-like recommendation list.",
    descriptionZh: "读取门店「猜你喜欢」推荐列表。",
    cliCommand: "shopex recommend like",
    domain: "front_recommendation",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/promotions/recommendlike", auth: "none", timeoutMs: 10000 },
    params: [
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." },
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "pageSize",
        location: "query",
        required: false,
        description: "Page size. SDK defaults to 10 and caps at 50 for this tool."
      }
    ],
    outputSummaryFields: ["item_id", "item_name", "price", "sales"],
    defaultPageSize: H5_LIST_DEFAULT_PAGE_SIZE,
    maxPageSize: H5_LIST_MAX_PAGE_SIZE,
    examples: ["Use the built-in storefront recommendation list as one ranking signal."]
  },
  {
    key: "ecshopx_h5_coupon_public_list",
    title: "Public coupons list (H5)",
    titleZh: "公开领券列表（H5）",
    description: "List publicly visible coupons or card campaigns for anonymous users.",
    descriptionZh: "列出对匿名访客可见的优惠券/卡券活动。",
    cliCommand: "shopex coupon public-list",
    domain: "front_promotions",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/getCardList", auth: "none", timeoutMs: 10000 },
    params: [
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." }
    ],
    outputSummaryFields: ["card_id", "card_name", "card_type"],
    examples: ["List visible coupons to enrich anonymous activity recommendations."]
  },
  {
    key: "ecshopx_member_profile_get",
    title: "Member profile",
    titleZh: "会员资料",
    description: "Fetch the logged-in member profile (nickname, mobile, grade, etc.).",
    descriptionZh: "获取当前登录会员资料（昵称、手机、等级等）。",
    cliCommand: "shopex member profile",
    domain: "member_profile",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/member",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [],
    outputSummaryFields: ["user_id", "nickname", "mobile", "grade_name"],
    examples: ["Read the current member profile before personalizing recommendations."]
  },
  {
    key: "ecshopx_member_statistical_get",
    title: "Member stats summary",
    titleZh: "会员资产统计",
    description: "Read member counters (coupons, points, favorites) for recommendation logic.",
    descriptionZh: "读取会员侧优惠券、积分、收藏等计数，用于推荐与运营判断。",
    cliCommand: "shopex member statistical",
    domain: "member_profile",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/member/statistical",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [],
    outputSummaryFields: ["coupon_num", "point_num", "collect_num"],
    examples: ["Inspect member asset counters before offering an activity."]
  },
  {
    key: "ecshopx_member_browse_history_list",
    title: "Browse history",
    titleZh: "浏览记录",
    description: "List the member’s goods browse history for personalized ranking.",
    descriptionZh: "分页读取会员商品浏览记录，用于个性化推荐。",
    cliCommand: "shopex member browse-history",
    domain: "member_behavior",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/member/browse/history/list",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "pageSize",
        location: "query",
        required: false,
        description: "Page size. SDK defaults to 10 and caps at 50 for this tool."
      }
    ],
    outputSummaryFields: ["item_id", "item_name", "browse_time"],
    defaultPageSize: H5_LIST_DEFAULT_PAGE_SIZE,
    maxPageSize: H5_LIST_MAX_PAGE_SIZE,
    examples: ["Use browse history as a high-signal feature for member recommendations."]
  },
  {
    key: "ecshopx_member_orders_list",
    title: "Member orders",
    titleZh: "会员订单",
    description: "List the member’s orders with optional status filter.",
    descriptionZh: "分页查询会员订单，支持按状态筛选。",
    cliCommand: "shopex member orders",
    domain: "member_behavior",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/orders",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 15000
    },
    params: [
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "pageSize",
        location: "query",
        required: false,
        description: "Page size. SDK defaults to 10 and caps at 50 for this tool."
      },
      { name: "status", location: "query", required: false, description: "Optional order status filter." }
    ],
    outputSummaryFields: ["order_id", "status", "payment", "created"],
    defaultPageSize: H5_LIST_DEFAULT_PAGE_SIZE,
    maxPageSize: H5_LIST_MAX_PAGE_SIZE,
    examples: ["Inspect member order history before recommending a campaign or a repurchase item."]
  },
  {
    key: "ecshopx_member_cart_get",
    title: "Shopping cart",
    titleZh: "购物车",
    description: "Read the member shopping cart lines for upsell and checkout context.",
    descriptionZh: "读取会员购物车明细，用于凑单与结算场景。",
    cliCommand: "shopex member cart",
    domain: "member_behavior",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/cart",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [
      { name: "distributor_id", location: "query", required: false, description: "Optional store / distributor context." }
    ],
    outputSummaryFields: ["cart_id", "item_id", "item_name", "num"],
    examples: ["Use current cart contents to avoid redundant recommendations and suggest matching activities."]
  },
  {
    key: "ecshopx_member_cart_count",
    title: "Cart item count",
    titleZh: "购物车件数",
    description: "Read the member cart SKU/line count.",
    descriptionZh: "读取会员购物车商品件数。",
    cliCommand: "shopex member cart-count",
    domain: "member_behavior",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/cartcount",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [],
    outputSummaryFields: ["count", "num"],
    examples: ["Check whether the member already has cart intent before pushing a promotion."]
  },
  {
    key: "ecshopx_member_cart_item_add",
    title: "Add to cart",
    titleZh: "加入购物车",
    description:
      "Add one SKU to the member cart. Sensitive write: use dry-run preview then confirm when required.",
    descriptionZh: "向购物车加购；为敏感写操作，需先 dry-run 再按规则确认。",
    cliCommand: "shopex member cart-add",
    domain: "member_behavior",
    risk: "sensitive_write",
    readOnly: false,
    cacheScope: "none",
    endpoint: {
      method: "POST",
      path: "/h5app/wxapp/cart",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [
      {
        name: "item_id",
        location: "body",
        required: true,
        description: "Goods item id to add to the cart."
      },
      {
        name: "num",
        location: "body",
        required: false,
        description: "Quantity to add, defaults to 1 when omitted."
      },
      {
        name: "distributor_id",
        location: "body",
        required: false,
        description: "Optional store / distributor context when adding the cart item."
      }
    ],
    outputSummaryFields: ["cart_id", "item_id", "item_name", "num"],
    requiresConfirmation: true,
    examples: [
      "Preview adding one item to the member cart with dry_run=true, then confirm with the returned guard.confirm_token to actually add it."
    ]
  },
  {
    key: "ecshopx_member_coupons_list",
    title: "My coupons",
    titleZh: "我的优惠券",
    description: "List coupons already held by the member.",
    descriptionZh: "分页查询会员已领取的优惠券。",
    cliCommand: "shopex member coupons",
    domain: "member_assets",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/user/getUserCardList",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [
      {
        name: "page",
        location: "query",
        required: false,
        description: "Page number from 1. Omitted defaults to 1 when catalog defines pagination defaults."
      },
      {
        name: "pageSize",
        location: "query",
        required: false,
        description: "Page size. SDK defaults to 10 and caps at 50 for this tool."
      }
    ],
    outputSummaryFields: ["card_id", "card_name", "status", "end_time"],
    defaultPageSize: H5_LIST_DEFAULT_PAGE_SIZE,
    maxPageSize: H5_LIST_MAX_PAGE_SIZE,
    examples: ["Read member coupons before recommending an activity the user can actually redeem."]
  },
  {
    key: "ecshopx_member_vip_get",
    title: "Member VIP grade",
    titleZh: "会员等级 / VIP",
    description: "Read the member VIP grade and paid membership info.",
    descriptionZh: "读取会员等级与付费会员信息。",
    cliCommand: "shopex member vip",
    domain: "member_assets",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/vipgrades/uservip",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [],
    outputSummaryFields: ["grade_id", "grade_name", "discount"],
    examples: ["Check the user's VIP grade before computing member-only recommendations."]
  },
  {
    key: "ecshopx_member_points_info",
    title: "Points balance",
    titleZh: "积分余额",
    description: "Read the member points balance for campaigns and checkout.",
    descriptionZh: "读取会员积分余额，用于活动与结算说明。",
    cliCommand: "shopex member points",
    domain: "member_assets",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/point/member/info",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [],
    outputSummaryFields: ["point", "usable_point", "total_point"],
    examples: ["Check points before recommending a points-heavy promotion."]
  },
  {
    key: "ecshopx_member_points_rule_get",
    title: "Points rules (public)",
    titleZh: "积分规则（公开）",
    description: "Read public points rules from the storefront (no member JWT required).",
    descriptionZh: "读取门店公开的积分规则说明（无需会员登录）。",
    cliCommand: "shopex points rule",
    domain: "front_promotions",
    risk: "read",
    readOnly: true,
    cacheScope: "workspace",
    endpoint: { method: "GET", path: "/h5app/wxapp/point/rule", auth: "none", timeoutMs: 10000 },
    params: [
      { name: "company_id", location: "query", required: false, description: "Store company id for anonymous routing." },
      { name: "origin", location: "header", required: false, description: "Optional Origin header for SaaS tenant resolution." }
    ],
    outputSummaryFields: ["rule", "point", "remark"],
    examples: ["Read public points rules before explaining a promotion."]
  },
  {
    key: "ecshopx_member_addresses_list",
    title: "Shipping addresses",
    titleZh: "收货地址",
    description: "List the member’s shipping addresses.",
    descriptionZh: "列出会员收货地址。",
    cliCommand: "shopex member addresses",
    domain: "member_checkout",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/member/addresslist",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [],
    outputSummaryFields: ["address_id", "name", "mobile", "is_default"],
    examples: ["Read address options before preparing a checkout recommendation."]
  },
  {
    key: "ecshopx_member_invoices_list",
    title: "Invoice titles",
    titleZh: "发票抬头",
    description: "List the member’s invoice title profiles.",
    descriptionZh: "列出会员发票抬头信息。",
    cliCommand: "shopex member invoices",
    domain: "member_checkout",
    risk: "read",
    readOnly: true,
    cacheScope: "session",
    endpoint: {
      method: "GET",
      path: "/h5app/wxapp/member/invoicelist",
      auth: "member_jwt",
      refreshPath: "/h5app/wxapp/token/refresh",
      timeoutMs: 10000
    },
    params: [],
    outputSummaryFields: ["invoice_id", "invoice_type", "title", "is_default"],
    examples: ["Read invoice presets before assisting with checkout."]
  }
];

for (const tool of frontAgentCatalog) {
  CatalogToolSchema.parse(tool);
}

export const FRONT_AGENT_CATALOG_VERSION = "0.1.0";
