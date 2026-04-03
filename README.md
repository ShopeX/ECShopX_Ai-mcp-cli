## ecshopx-agent-workspace（ai-tool）

**位置**：项目根目录下的 `ai-tool/` 目录  
**包含包**：

- `ecshopx-agent-core`：封装 ecshopx API 的 TypeScript SDK（catalog、Token 管理、缓存、审计等）
- `ecshopx-mcp-server`：基于 agent-core 的 MCP Server（stdio + HTTP）
- `ecshopx-cli`：命令行工具 `shopex`，与 MCP 共用一套实现

整个目录可以单独提交到 Git / 上传到其它环境，作为独立的 Node workspace 使用。

---

### 1. 安装依赖

```bash
cd ai-tool
npm ci
```

要求 Node.js **>= 20**。

---

### 2. 构建与测试

```bash
# 构建三个包（agent-core / mcp-server / cli）
npm run build

# 运行全部单元测试（Vitest）
npm test

# 持续监听测试
npm run test:watch
```

---

### 3. 启动 MCP Server

#### 3.1 stdio 模式（本地 Cursor / Agent 使用）

```bash
npm run build
npm run mcp:stdio
# 等价：node ecshopx-mcp-server/dist/index.js
```

在支持 MCP 的客户端中配置：

- `command`: `node`
- `args`: 绝对路径 `.../ai-tool/ecshopx-mcp-server/dist/index.js`
- `cwd`: `.../ai-tool`（保持与 CLI 一致）

可按需设置：

- `ECX_BASE_URL`：后端网关地址，例如 `http://ecxjava.test`
- `ECX_ACCESS_TOKEN`：后台 JWT
- `ECX_MCP_CONFIG_PATH`：MCP 白名单配置路径，例如 `ecshopx-mcp-server/config.json`

#### 3.2 HTTP 模式（Dify / 远程 MCP 客户端）

```bash
npm run build
npm run mcp:http
# 等价：node ecshopx-mcp-server/dist/transport/http.js
```

默认监听：`http://127.0.0.1:3030`

- 健康检查：`GET /health`
- 服务发现：`GET /`
- MCP 调用：`POST /mcp`

可选开启 Bearer 鉴权：

```bash
export ECX_MCP_HTTP_TOKEN="your-secret"
npm run mcp:http
```

客户端访问 `/mcp` 时需带 `Authorization: Bearer your-secret`，`/health` 不校验。

---

### 4. Docker 相关

> 以下命令均在 `ai-tool` 根目录执行。

```bash
# 构建 MCP 镜像
npm run docker:build-mcp

# docker compose 启动/停止 MCP 服务
npm run docker:up-mcp
npm run docker:down-mcp

# 查看状态与日志
npm run docker:ps-mcp
npm run docker:logs-mcp

# 校验 compose 配置
npm run docker:config-mcp
npm run docker:config-mcp:print
npm run docker:validate-all

# 针对前台匿名 / 会员只读的 profile
npm run docker:up-mcp:front-public
npm run docker:up-mcp:front-member-readonly
```

---

### 5. CLI（`shopex`）使用

**修改过 `ecshopx-cli` 源码后，必须在 `ai-tool` 下重新编译**，否则 `npx shopex help` 仍是旧的 `dist/`：

```bash
cd ai-tool
npm run build -w ecshopx-cli
```

构建完成后，在 **`ai-tool` 目录** 执行（保证用到本仓库的 `ecshopx-cli/dist`）：

```bash
npx shopex help
# 或
node ecshopx-cli/dist/index.js help
```

**与 `shopex help` 一致的核心用法**：

- **C 端（推荐）**：`npx shopex goods list`、`npx shopex category list`、`npx shopex member login …`（见 `npx shopex help` 中「C-end / H5」一节）。**`ecshopx_h5_goods_list`** 在未传时还会由 catalog **`defaultQuery`** 补 **`company_id=1`**、**`item_type=normal`**（与现网常见实物商品列表一致）；分页默认 **`page=1`、`pageSize=3`** 及封顶见 catalog。其它带 **`page` / `pageSize`** 的 H5/会员工具默认 **`pageSize=10`** 等，后台 **`page` / `page_size`** 见各工具 `defaultPageSize` / `maxPageSize`。
- **默认输出（非 `--verbose`）**：**会员登录**仍为 `{ "ok", "token" }` 或 `{ "ok", "status", "message" }`。**其它工具**为 `{ "tool", "status", "data", "summary", … }`，其中 **`tool`** 为 catalog 元数据但**去掉 `endpoint`**（不暴露 method/path/auth/timeout）；**不**打印顶层 HTTP **`request`**。`tool` 内含 **`key`、`title`、`title_zh`、`description`、`description_zh`、`cli_command`**（与 `shopex goods detail` 等命令对齐；JSON 为 **snake_case** `description_zh`，不是 `descriptionZH`）。上述字段紧挨在 `title`/`description` 之后输出，避免被 `params` 挤到末尾。调试请加 **`--verbose`**，输出完整 `ToolInvokeResult`（含 `tool.endpoint` 与 `request`）。
- **会员登录**：`shopex member login` **必须**带 **`--username`** 与 **`--password`**；catalog 会合并 **`defaultBody`**（**`auth_type=local`**、**`check_type=password`** 等）。`shopex tool invoke ecshopx_member_auth_login --json '...'` 与上条默认/verbose 规则一致。
- **错误输出**：`ecshopx-agent-core` 的 **`EcshopxUserError`** 表示用法/校验类问题；**CLI** 默认只打印 `message`（无堆栈），**MCP** `formatMcpToolError` 对同类错误同样只返回原文案，与 CLI 对齐；未预期异常仍会带堆栈便于排查。
- **后台（operator）**：`npx shopex admin_goods search …`、`npx shopex admin_orders messages:new` 等（`admin_` 前缀与 C 端区分）
- 只列 C 端 catalog：`npx shopex catalog list front`
- 直接按 **catalog key** 调用（与 MCP 一致）：`npx shopex ecshopx_h5_goods_list`（默认 `--json '{}'`）
- 简写：`npx shopex invoke ecshopx_h5_goods_list --json '{"page":1,"pageSize":10}'`
- 完整：`npx shopex tool invoke ecshopx_h5_goods_list --json '...'`

若 `help` 第一行没有 `# If this text looks outdated...`，说明跑的不是刚编出来的 `dist`，请检查是否在 `ai-tool` 下执行、是否已 `npm run build -w ecshopx-cli`。

常用命令：

```bash
# 版本信息（cli / agent-core / mcp-server / node）
npx shopex version

# 环境快照（ECX_* 等）
npx shopex env

# 综合体检（版本 + 环境 + catalog 数量）
npx shopex doctor

# 检查 HTTP MCP 连通性（需要先 npm run mcp:http 或 docker 启好服务）
npx shopex mcp ping
npx shopex mcp ping --soft
```

---

### 6. 作为独立模块迁移 / 上传时需包含的文件

若要单独提交 / 上传 `ai-tool`，建议至少包含：

- `package.json`
- `package-lock.json`
- `tsconfig.base.json`
- `vitest.config.ts`
- `scripts/` 目录（所有脚本）
- `ecshopx-agent-core/`（含 `src/`、`tests/`、`package.json` 等）
- `ecshopx-mcp-server/`
- `ecshopx-cli/`

在目标环境中执行：

```bash
cd <解压后的 ai-tool 路径>
npm ci
npm run build
npm test
npm run mcp:stdio   # 或 npm run mcp:http
```

即可获得与当前环境一致的 MCP + CLI 能力。 

