/**
 * 解析 `argv` 中的 `--flag value` 或 `--flag=value`。
 */
export function readFlag(argv: string[], flag: string): string | undefined {
  const eq = argv.find((a) => a.startsWith(`${flag}=`));
  if (eq) {
    return eq.slice(flag.length + 1);
  }
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

/**
 * 同 {@link readFlag}，但若主 flag 未出现，会再尝试 **snake_case** 别名：
 * 例如 `--item-id` 与 `--item_id`、`--company-id` 与 `--company_id` 等价。
 * 仍只认 `--kebab` 形式的主名（便于文档与 help 统一）。
 */
export function readFlagFlexible(argv: string[], flag: string): string | undefined {
  const v = readFlag(argv, flag);
  if (v !== undefined) {
    return v;
  }
  const tail = flag.startsWith("--") ? flag.slice(2) : flag;
  if (!tail.includes("-")) {
    return undefined;
  }
  const snakeFlag = `--${tail.replace(/-/g, "_")}`;
  return readFlag(argv, snakeFlag);
}
