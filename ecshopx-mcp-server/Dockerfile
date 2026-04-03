# 构建：在仓库根目录（Java/）执行：
#   docker build -f ecshopx-mcp-server/Dockerfile .
# 默认启动 Streamable HTTP（供 Dify / 远程 MCP 客户端），监听 ECX_MCP_HTTP_PORT（默认 3030）。
# stdio 模式请在宿主机直接运行 node dist/index.js，一般不用容器。

FROM node:20-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY ecshopx-agent-core/package.json ecshopx-agent-core/
COPY ecshopx-mcp-server/package.json ecshopx-mcp-server/
COPY ecshopx-cli/package.json ecshopx-cli/

RUN npm ci

COPY tsconfig.base.json ./
COPY ecshopx-agent-core ecshopx-agent-core
COPY ecshopx-mcp-server ecshopx-mcp-server

RUN npm run build -w ecshopx-agent-core && npm run build -w ecshopx-mcp-server
RUN npm prune --omit=dev \
  && rm -rf ecshopx-agent-core/src ecshopx-mcp-server/src \
  && find /app -name "*.tsbuildinfo" -delete

FROM node:20-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app /app

RUN chown -R node:node /app

ENV ECX_MCP_HTTP_HOST=0.0.0.0
ENV ECX_MCP_HTTP_PORT=3030
# 可选：ECX_MCP_HTTP_TOKEN — 非空则 /mcp 需 Bearer；compose 与 .env.example 已支持
# 默认使用镜像内白名单（与 digios 的 config 路径约定一致；可挂载覆盖 /app/config.json）
ENV ECX_MCP_CONFIG_PATH=/app/ecshopx-mcp-server/config.json

USER node

EXPOSE 3030

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.ECX_MCP_HTTP_PORT||3030)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "ecshopx-mcp-server/dist/transport/http.js"]
