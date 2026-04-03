# ecshopx-mcp-server

ECShopX 的 [Model Context Protocol](https://modelcontextprotocol.io/) 服务：业务工具来自 `ecshopx-agent-core` 的 catalog，支持 **stdio**（本地 Cursor/Agent）与 **Streamable HTTP**（远程/Dify）。**服务数量、工具列表与领域说明**见仓库 [docs/mcp-services-and-capabilities.md](../docs/mcp-services-and-capabilities.md)。

## 本地开发（workspace）

在仓库根 `Java/`：

CLI 侧可用 **`shopex env`** 查看 `ECX_*`（含 **`ECX_MCP_HTTP_TOKEN` 脱敏**）与脱敏后的 session；**`shopex mcp ping`** 探测本机 **`GET /`、`/health`、`/mcp`**（可选 **`--token`**）；**`/health` 非 200 或 Bearer 探测失败时 exit 1**，**`--soft`** 始终 0。**`shopex doctor`** 一次输出版本 + 环境 + catalog 工具数；**`shopex version`** / **`shopex --version`** 查看 CLI、agent-core、mcp-server 与 Node 版本。

```bash
npm install
npm run build -w ecshopx-agent-core && npm run build -w ecshopx-mcp-server
npm run mcp:stdio
# 等价：node ecshopx-mcp-server/dist/index.js（须在仓库根执行，以便 session 路径一致）
# HTTP：npm run mcp:http  或  npm run start:http -w ecshopx-mcp-server  →  http://127.0.0.1:3030/mcp
# 服务发现：GET /（JSON：endpoints、mcp_requires_bearer 等，无鉴权）
# 启动后探测：npm run mcp:smoke:http（依赖 curl，GET /health + GET /；若当前 shell 设置了 ECX_MCP_HTTP_TOKEN 且与进程一致，会额外校验 /mcp 的 401 与带 Bearer 的非 401）
```

## Docker

在仓库根 `Java/`：

```bash
npm run docker:build-mcp
npm run docker:up-mcp
# 一键启动前端匿名推荐 profile
npm run docker:up-mcp:front-public
# 一键启动前端会员只读 profile
npm run docker:up-mcp:front-member-readonly
# 启动后自检：匿名 / 会员只读
npm run docker:smoke-mcp:front-public
npm run docker:smoke-mcp:front-member-readonly
# 停止：npm run docker:down-mcp
# 状态：npm run docker:ps-mcp
# 重启：npm run docker:restart-mcp
# 日志：npm run docker:logs-mcp
# 校验 compose：npm run docker:config-mcp（静默）；展开合并结果：npm run docker:config-mcp:print
# 主文件 + override 示例一并校验：npm run docker:validate-all
```

或在 `ecshopx-mcp-server/` 目录（构建上下文仍为上级 `Java/`）：

```bash
cp .env.example .env   # 按需填写 ECX_BASE_URL 等
docker compose up --build
```

前端 Agent 推荐直接从 profile 起步：

```bash
npm run docker:up-mcp:front-public

# 或：会员只读推荐
npm run docker:up-mcp:front-member-readonly

# 启动后探测
npm run docker:smoke-mcp:front-public
npm run docker:smoke-mcp:front-member-readonly
```

这两条命令底层都使用 `docker compose --env-file`，不会覆盖你本地已有的 `.env`。
对应的 smoke 命令会先加载同一个 profile 的 `.env`，再复用现有 `scripts/smoke-mcp-http.sh` 做 `/health`、`GET /` 以及可选 Bearer 探测。

**本地覆盖**：复制 **`compose.override.example.yml`** 为 **`compose.override.yml`**，在同一目录用 **`-f compose.override.yml`** 与主文件合并（见示例文件内注释）。`compose.override.yml` 已 **gitignore**，避免个人端口/环境提交入库。

健康检查：`GET /health`。白名单：镜像内默认 **`ECX_MCP_CONFIG_PATH=/app/ecshopx-mcp-server/config.json`**（`compose` 已用变量插值，可覆盖），挂载示例见 `docker-compose.yml` 注释。

## 排障

| 现象 | 处理 |
|------|------|
| 宿主机 **3030** 已被占用 | 设置 **`ECX_MCP_PUBLISH_PORT`**（`.env`）或 **`compose.override.yml`** 改端口映射 |
| 容器 **health** 一直失败 | `docker compose logs`；确认镜像内 **`ECX_MCP_HTTP_PORT=3030`** 与健康检查一致 |
| MCP 工具报 **Missing baseUrl** | 设置 **`ECX_BASE_URL`**（或 `shopex auth login`）；可用 **`shopex env`** / **`ecshopx_server_info`** 核对 |
| **`/mcp` 返回 401** | 已设置 **`ECX_MCP_HTTP_TOKEN`** 时，请求需带 **`Authorization: Bearer <同值>`**；**`/health` 仍无需鉴权** |
| **`docker stop` 慢或强杀** | 进程已处理 **`SIGTERM`/`SIGINT`** 并 **`server.close()`**；超时 10s 后退出 1 |
| Cursor stdio 无响应 | 确认 **`cwd`** 为 **`Java/`** 根且 **`dist/index.js`** 已 `npm run build` |

## Cursor / MCP 客户端

- **stdio（本地开发）**：将 `cursor-mcp-config.example.json` 合并进 Cursor 的 MCP 配置，把 **`REPLACE_WITH_JAVA_REPO_ROOT`** 换成本机 **`Java/` 仓库根** 的绝对路径；**`cwd`** 需指向该根目录，以便 **`.openclaw/ecshopx/session.json`** 与 CLI `ecx auth login` 共用会话。
- **HTTP（Docker 或本机 `npm run start:http`）**：参考 **`cursor-mcp-config.http.example.json`**，将 `url` 改为你的 **`http://主机:端口/mcp`**（与 `ECX_MCP_PUBLISH_PORT` 一致）。若设置了 **`ECX_MCP_HTTP_TOKEN`**，在客户端配置中增加 **`Authorization: Bearer <token>`**（参考 **`cursor-mcp-config.http.bearer.example.json`**）。客户端需支持 Streamable HTTP MCP。

## 元工具

`ecshopx_server_info`、`ecshopx_catalog_list`、`ecshopx_session_clear`；业务工具见 `ecshopx_catalog_list` 返回。

前端 Agent 优先场景已经补入一批 `frontapi` 业务工具，覆盖匿名推荐与会员只读画像。建议通过 `config.front-public.example.json`、`config.front-member-readonly.example.json` 这类 `staticToolKeys` 白名单来区分匿名前台、会员前台、后台运营三类 MCP 暴露面，而不是把所有工具直接给同一个 Agent。

当前默认还启用了面向 Agent 的保护策略：业务响应会以紧凑结构返回，优先给摘要、关键字段和有限条数；读请求支持缓存与 stale 回退；并发与速率会在 MCP 层做保护，避免短时间内把后端服务打满。

## 前端推荐默认档位

| 档位 | 适用场景 | 白名单 | 返回预算 | 超时 / stale | 并发 / 限流 |
|------|------|------|------|------|------|
| `front-public` | 未登录用户，销量榜/热卖/主推/活动推荐 | `config.front-public.example.json` | `4 items / 6 fields / 120 chars` | `3000ms / 30min` | `6` 并发，`18 req/s` 全局，`6 req/s` 单 tool |
| `front-member-readonly` | 登录用户，画像/订单/浏览/加购辅助推荐 | `config.front-member-readonly.example.json` | `6 items / 8 fields / 160 chars` | `4500ms / 10min` | `4` 并发，`12 req/s` 全局，`4 req/s` 单 tool |

这两套值都以“AI 友好”为优先：先限制默认返回量，再用超时、stale 与限流保护后端。匿名侧更偏缓存和快速退化；会员侧允许略多上下文，但把并发压得更低，避免高成本读接口被放大。

## 环境变量摘要

| 变量 | 说明 |
|------|------|
| `ECX_BASE_URL` / `ECX_ACCESS_TOKEN` | API 与后台 operator JWT |
| `ECX_MEMBER_ACCESS_TOKEN` | 前端会员 JWT；仅 `member_jwt` 工具使用 |
| `ECX_MCP_HTTP_HOST` / `ECX_MCP_HTTP_PORT` | HTTP 监听（容器内默认 `0.0.0.0:3030`） |
| `ECX_MCP_HTTP_TOKEN` | 非空时 **`/mcp`** 需 **`Authorization: Bearer`**；**`/health`** 不校验 |
| `ECX_MCP_CONFIG_PATH` | `config.json` 路径（白名单 `staticToolKeys`） |
| `ECX_GUARD_ALL_WRITES` | `1` 时对 POST/PUT/PATCH/DELETE（除登录）启用 digios 式二次确认 |
| `ECX_MCP_MAX_UPSTREAM_TIMEOUT_MS` | 上游接口超时上限；超过后走 timeout 错误，读请求可退化为 stale cache |
| `ECX_MCP_STALE_GRACE_MS` | 读缓存过期后的 stale 可用窗口，默认按缓存 scope 推导 |
| `ECX_MCP_COMPACT_MAX_ITEMS` / `ECX_MCP_COMPACT_MAX_OBJECT_FIELDS` / `ECX_MCP_COMPACT_MAX_STRING_LENGTH` | Agent 紧凑响应预算，控制列表条数、对象字段数、字符串长度 |
| `ECX_MCP_MAX_CONCURRENCY` | MCP 同时在途请求上限 |
| `ECX_MCP_RATE_LIMIT_WINDOW_MS` / `ECX_MCP_RATE_LIMIT_MAX_REQUESTS` / `ECX_MCP_RATE_LIMIT_MAX_REQUESTS_PER_TOOL` | MCP 全局与单 Tool 固定窗口限流 |

详见仓库 `docs/ecshopx-api-mcp-cli-plan.md`。
