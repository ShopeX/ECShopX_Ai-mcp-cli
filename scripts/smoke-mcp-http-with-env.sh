#!/usr/bin/env bash
# 从指定 env 文件加载变量后，复用现有 HTTP MCP smoke 探测。
# 用法：
#   bash scripts/smoke-mcp-http-with-env.sh ecshopx-mcp-server/.env.front-public.example
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "usage: bash scripts/smoke-mcp-http-with-env.sh <env-file>" >&2
  exit 2
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE_INPUT="$1"

if [[ "$ENV_FILE_INPUT" = /* ]]; then
  ENV_FILE="$ENV_FILE_INPUT"
else
  ENV_FILE="${ROOT_DIR}/${ENV_FILE_INPUT}"
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "smoke-mcp-http-with-env: env file not found: $ENV_FILE" >&2
  exit 2
fi

set -a
source "$ENV_FILE"
set +a

bash "${ROOT_DIR}/scripts/smoke-mcp-http.sh"

