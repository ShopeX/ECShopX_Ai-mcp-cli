import type { SessionState } from "ecshopx-agent-core";
import { allCatalog, backendAgentCatalog, frontAgentCatalog } from "ecshopx-agent-core";
import { buildEnvSnapshot } from "./envSnapshot.js";
import { getVersionReport } from "./versionInfo.js";

/**
 * 一站式诊断：`shopex version` + `shopex env` + catalog 数量（排障 / CI 摘要）。
 * 与产品策略一致：C 端 front catalog 与后台 operator catalog 分列；总数为合并后 allCatalog。
 */
export function buildDoctorReport(session: SessionState | null): Record<string, unknown> {
  return {
    versions: getVersionReport(),
    env: buildEnvSnapshot(session),
    catalog: {
      backend_operator_tool_count: backendAgentCatalog.length,
      front_h5_tool_count: frontAgentCatalog.length,
      total_tool_count: allCatalog.length,
      /** @deprecated 与历史字段兼容，等同于 backend_operator_tool_count */
      first_wave_tool_count: backendAgentCatalog.length
    }
  };
}
