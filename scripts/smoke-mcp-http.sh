#!/usr/bin/env bash
# 本机 HTTP MCP 存活探测（需已启动：npm run mcp:http 或 docker compose up）。
# 用法：npm run mcp:smoke:http
#
# 可选环境变量：
#   ECX_MCP_PUBLISH_PORT=3031
#   ECX_MCP_HEALTH_URL=http://127.0.0.1:3031/health   （完整 URL；未设则 http://127.0.0.1:${PORT}/health）
#   ECX_MCP_MCP_URL=http://127.0.0.1:3031/mcp       （未设则 http://127.0.0.1:${PORT}/mcp）
#   ECX_MCP_ROOT_URL=http://127.0.0.1:3031/         （未设则 http://127.0.0.1:${PORT}/ ，GET / 服务发现）
# 若已设置 ECX_MCP_HTTP_TOKEN（与运行中的服务一致），会额外校验：
#   GET /mcp 无 Authorization → 401；带 Bearer → 非 401
set -euo pipefail
PORT="${ECX_MCP_PUBLISH_PORT:-3030}"
DEFAULT_BASE="http://127.0.0.1:${PORT}"
URL="${ECX_MCP_HEALTH_URL:-${DEFAULT_BASE}/health}"
MCP_URL="${ECX_MCP_MCP_URL:-${DEFAULT_BASE}/mcp}"
ROOT_URL="${ECX_MCP_ROOT_URL:-${DEFAULT_BASE}/}"

curl -sfS "$URL" >/dev/null
echo "smoke-mcp-http: OK $URL"

code_root="$(curl -s -o /dev/null -w "%{http_code}" "${ROOT_URL}")"
if [[ "$code_root" != "200" ]]; then
  echo "smoke-mcp-http: expected GET ${ROOT_URL} to return 200, got ${code_root}" >&2
  exit 1
fi
echo "smoke-mcp-http: OK discovery ${ROOT_URL}"

if [[ -n "${ECX_MCP_HTTP_TOKEN:-}" ]]; then
  code_no_auth="$(curl -s -o /dev/null -w "%{http_code}" "$MCP_URL")"
  if [[ "$code_no_auth" != "401" ]]; then
    echo "smoke-mcp-http: expected GET $MCP_URL without Bearer to return 401, got ${code_no_auth}" >&2
    exit 1
  fi
  code_auth="$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer ${ECX_MCP_HTTP_TOKEN}" "$MCP_URL")"
  if [[ "$code_auth" == "401" ]]; then
    echo "smoke-mcp-http: expected GET $MCP_URL with Bearer to not return 401, got ${code_auth}" >&2
    exit 1
  fi
  echo "smoke-mcp-http: OK bearer checks $MCP_URL"
fi
