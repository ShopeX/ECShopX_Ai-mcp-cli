#!/usr/bin/env bash
# 防止 tsc/IDE 误将编译产物输出到各包 src/（Vitest 会优先加载 src/**/*.js，导致跑旧逻辑）。
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BAD=0
for dir in ecshopx-agent-core ecshopx-mcp-server ecshopx-cli; do
  SRC="$ROOT/$dir/src"
  if [[ -d "$SRC" ]]; then
    while IFS= read -r -d '' f; do
      echo "ERROR: stray emit artifact in $dir/src (must only live in dist/): $f"
      BAD=1
    done < <(find "$SRC" \( -name "*.js" -o -name "*.js.map" -o -name "*.d.ts" \) -print0 2>/dev/null || true)
  fi
done
if [[ "$BAD" -ne 0 ]]; then
  echo "Remove these files and fix tsconfig/IDE emit to outDir=dist only."
  exit 1
fi

