// Transducer phase 2 (transducer-threat-catalogue-design.md §8.2): a sensor or
// actuator property set to a strong value marks its mitigation implemented
// (Reduce — the threat stays); each mitigation for its own STRIDE category.
import { describe, expect, it } from "vitest";
import { getImplementedMitigationHints, refreshImplementedFlags } from "features/threats/services/implemented-controls-mapper";
import type { StrideCategory } from "shared";

const ids = (type: "Sensor" | "Actuator", props: Record<string, unknown>, stride: StrideCategory) =>
  getImplementedMitigationHints(type, props, stride).map((h) => h.id);

describe("sensor properties → implemented mitigations", () => {
  it("signal authentication: cryptographic meets both, source_authenticated the weaker one", () => {
    expect(ids("Sensor", { signalAuthentication: "cryptographic" }, "S")).toEqual(["M-S-009", "M-S-010"]);
    expect(ids("Sensor", { signalAuthentication: "source_authenticated" }, "S")).toEqual(["M-S-010"]);
    expect(ids("Sensor", { signalAuthentication: "plausibility_only" }, "S")).toEqual([]);
  });

  it("plausibility, redundancy, shielding (T) and loss detection (D)", () => {
    expect(ids("Sensor", { plausibilityCheck: "model_based" }, "S")).toEqual(["M-S-011"]);
    expect(ids("Sensor", { plausibilityCheck: "model_based", redundancy: "diverse", sensingExposure: "shielded" }, "T")).toEqual(["M-TD-T-005", "M-T-016", "M-TD-T-004", "M-TD-T-002"]);
    expect(ids("Sensor", { redundancy: "homogeneous" }, "T")).toEqual(["M-T-016"]);
    expect(ids("Sensor", { lossDetection: "detected_failsafe" }, "D")).toEqual(["M-TD-D-001", "M-D-011"]);
    expect(ids("Sensor", { lossDetection: "detected_degraded" }, "D")).toEqual(["M-TD-D-001"]);
  });
});

describe("actuator properties → implemented mitigations", () => {
  it("command authentication, feedback, interlock", () => {
    expect(ids("Actuator", { commandAuthentication: "cryptographic", feedbackVerification: "closed_loop_independent" }, "S")).toEqual(["M-S-012", "M-S-015"]);
    expect(ids("Actuator", { commandAuthentication: "cryptographic", hardwareInterlock: "independent" }, "T")).toEqual(["M-T-017", "M-T-019"]);
  });

  it("any defined safe state marks M-TD-D-002; none_defined does not; fail-safe behaviour M-D-014", () => {
    expect(ids("Actuator", { safeState: "de_energize_to_safe", hardwareInterlock: "independent", failBehavior: "fail_safe" }, "D")).toEqual(["M-TD-D-003", "M-TD-D-002", "M-D-014"]);
    expect(ids("Actuator", { safeState: "none_defined" }, "D")).toEqual([]);
  });

  it("not across element types; set back, the next refresh removes the mark", () => {
    expect(ids("Sensor", { hardwareInterlock: "independent" }, "T")).toEqual([]);
    const marked = [{ id: "M-T-019", alreadyImplemented: true, implementedByProperty: "hardwareInterlock", implementedByValue: "independent" }];
    expect(refreshImplementedFlags(marked, getImplementedMitigationHints("Actuator", { hardwareInterlock: "none" }, "T"))).toEqual([{ id: "M-T-019" }]);
  });
});
