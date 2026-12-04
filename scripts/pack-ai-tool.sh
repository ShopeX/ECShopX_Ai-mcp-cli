#!/usr/bin/env bash
# 一键打包独立 workspace 归档（对应 package.json 的 pack:archive 与 README §6）。
# 排除 node_modules / dist / .git / .openclaw / ecshopx-mcp-server/.env，保留 .env.example 模板。
# 用法：
#   npm run pack:archive
#   npm run pack:archive -- /tmp/out.tgz
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
bash "$ROOT/scripts/verify-standalone-package.sh"

TS="$(date +%Y%m%d-%H%M%S)"
if [[ $# -ge 1 && -n "${1:-}" ]]; then
  OUT_PATH="$1"
else
  OUT_PATH="${ROOT}/../ai-tool-standalone-${TS}.tar.gz"
fi

mkdir -p "$(dirname "$OUT_PATH")"

STAGING_PARENT="$(mktemp -d)"
cleanup() {
  rm -rf "$STAGING_PARENT"
}
trap cleanup EXIT

STAGING_DIR="${STAGING_PARENT}/ai-tool"
mkdir -p "$STAGING_DIR"

COPYFILE_DISABLE=1 tar -C "$ROOT" \
  --exclude=".git" \
  --exclude="node_modules" \
  --exclude="*/node_modules" \
  --exclude="dist" \
  --exclude="*/dist" \
  --exclude=".openclaw" \
  --exclude="*/.openclaw" \
  --exclude=".env" \
  --exclude="ecshopx-mcp-server/.env" \
  --exclude="*.tsbuildinfo" \
  --exclude=".DS_Store" \
  -cf - . | tar -C "$STAGING_DIR" -xf -

# Belt-and-suspenders: ensure local secret files never slip into the archive.
rm -f "$STAGING_DIR/.env" "$STAGING_DIR/ecshopx-mcp-server/.env"
rm -rf "$STAGING_DIR/.openclaw"

COPYFILE_DISABLE=1 tar -C "$STAGING_PARENT" -czf "$OUT_PATH" ai-tool

if tar -tzf "$OUT_PATH" | grep -Eq '(^|/)(\.env$|node_modules/|dist/|\.git/|\.openclaw/)'; then
  echo "ERROR: archive contains excluded secret or build paths!" >&2
  rm -f "$OUT_PATH"
  exit 1
fi

echo "pack-ai-tool: OK -> $OUT_PATH"
