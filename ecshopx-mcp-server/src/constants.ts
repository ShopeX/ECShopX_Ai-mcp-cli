import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { name: string; version: string };

/** MCP 协议中的 name / version，与 package.json 保持同步。 */
export const MCP_SERVER_NAME = pkg.name;
export const MCP_SERVER_VERSION = pkg.version;

/** HTTP 模式默认监听（可被 ECX_MCP_HTTP_HOST / ECX_MCP_HTTP_PORT 覆盖）。 */
export const DEFAULT_HTTP_HOST = "127.0.0.1";
export const DEFAULT_HTTP_PORT = 3030;
