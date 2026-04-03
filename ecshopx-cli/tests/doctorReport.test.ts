import { describe, expect, it } from "vitest";
import { buildDoctorReport } from "../src/doctorReport.js";

describe("buildDoctorReport", () => {
  it("merges versions, env, and catalog count", () => {
    const r = buildDoctorReport(null) as {
      versions: { cli: { version: string } };
      env: { ECX_BASE_URL: string };
      catalog: {
        backend_operator_tool_count: number;
        front_h5_tool_count: number;
        total_tool_count: number;
        first_wave_tool_count: number;
      };
    };
    expect(r.versions.cli.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(r.env.ECX_BASE_URL).toBeDefined();
    expect(r.catalog.backend_operator_tool_count).toBeGreaterThan(0);
    expect(r.catalog.front_h5_tool_count).toBeGreaterThan(0);
    expect(r.catalog.total_tool_count).toBe(
      r.catalog.backend_operator_tool_count + r.catalog.front_h5_tool_count
    );
    expect(r.catalog.first_wave_tool_count).toBe(r.catalog.backend_operator_tool_count);
  });
});
