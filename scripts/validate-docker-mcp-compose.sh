#!/usr/bin/env bash
# 校验 ecshopx-mcp-server 主 compose 与合并 override 示例（无需 npm；供 CI 与本地使用）。
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
docker compose -f ecshopx-mcp-server/docker-compose.yml config --quiet
docker compose -f ecshopx-mcp-server/docker-compose.yml -f ecshopx-mcp-server/compose.override.example.yml config --quiet
echo "validate-docker-mcp-compose: OK"

