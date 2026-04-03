import { defineConfig } from "vitest/config";

/** Vitest 3：根配置聚合各包单测（与 https://v3.vitest.dev/guide/projects 一致）。 */
export default defineConfig({
  test: {
    projects: ["ecshopx-agent-core", "ecshopx-mcp-server", "ecshopx-cli"]
  }
});

