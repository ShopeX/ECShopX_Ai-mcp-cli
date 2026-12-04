#!/usr/bin/env bash
# 校验独立 workspace 目录布局完整性（对应 package.json 的 pack:verify 与 README §6）。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MISSING=0

require_file() {
  local rel="$1"
  if [[ ! -f "$ROOT/$rel" ]]; then
    echo "ERROR: missing required file: $rel" >&2
    MISSING=1
  fi
}

require_dir() {
  local rel="$1"
  if [[ ! -d "$ROOT/$rel" ]]; then
    echo "ERROR: missing required directory: $rel" >&2
    MISSING=1
  fi
}

require_file "package.json"
require_file "package-lock.json"
require_file "tsconfig.base.json"
require_file "vitest.config.ts"
require_file "README.md"
require_dir "scripts"

for pkg in ecshopx-agent-core ecshopx-mcp-server ecshopx-cli; do
  require_dir "$pkg"
  require_file "$pkg/package.json"
  require_file "$pkg/tsconfig.json"
  require_dir "$pkg/src"
  require_dir "$pkg/tests"
done

require_file "ecshopx-mcp-server/Dockerfile"
require_file "ecshopx-mcp-server/docker-compose.yml"
require_file "ecshopx-mcp-server/.env.example"
require_file "ecshopx-mcp-server/config.json"

if [[ "$MISSING" -ne 0 ]]; then
  echo "verify-standalone-package: FAILED (missing files/directories above)." >&2
  exit 1
fi

bash "$ROOT/scripts/check-no-src-js.sh"
echo "verify-standalone-package: OK ($ROOT)"
