// src/tests/unit/features/risks/services/risk-findings.selected-dismissed.test.ts
//
// proposed-mitigation-dismissal-design.md D1 (FR-D5): a risk that selects a
// measure its threat marks "Not applicable" gets exactly one warning; it goes
// when the measure is deselected or the proposal restored.

import { describe, expect, it } from "vitest";
import { riskFindings, RISK_FINDING_TARGET, selectsDismissed } from "features/risks/services/risk-findings";
import { DEFAULT_CONFIGURATION } from "features/risks/models/risk-config-types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const DISMISSED = { reason: "OAuth only", at: "2026-12-09T00:00:00.000Z" };
const risk = (extra: Any = {}): Any => ({
  id: "r1",
  threatDisplayId: "P1-S-1",
  treatment: "reduce",
  treatmentJustification: "",
  moscowPriority: "must",
  wontJustification: "",
  calculatedRiskBeforeMitigation: 8,
  calculatedRiskAfterMitigation: 4,
  proposedMitigations: [{ id: "M-T-001", dismissed: DISMISSED }, { id: "M-T-002" }],
  proposedVerifications: [{ id: "V-T-001", dismissed: DISMISSED }, { id: "V-T-002" }],
  selectedMitigations: [{ id: "M-T-002", status: "open" }],
  selectedVerifications: ["V-T-002"],
  ...extra,
});
const findings = (r: Any) =>
  riskFindings({ configuration: DEFAULT_CONFIGURATION, risks: [r] } as Any).filter((f) => f.code === "selectedDismissed");

describe("risk finding — selected, but not applicable on the threat (D1)", () => {
  it("none while only active proposals are selected", () => {
    expect(findings(risk())).toEqual([]);
  });

  it("one warning for a selected dismissed mitigation, named, opened on Mitigations", () => {
    const r = risk({ selectedMitigations: [{ id: "M-T-001", status: "open" }, { id: "M-T-002", status: "open" }] });
    expect(findings(r)).toEqual([
      { code: "selectedDismissed", severity: "warning", count: 1, ids: ["P1-S-1"], riskIds: ["r1"] },
    ]);
    expect(RISK_FINDING_TARGET.selectedDismissed).toEqual({ kind: "riskDialog", tab: "mitigations" });
  });

  it("a selected dismissed verification counts too; still one finding per risk", () => {
    const r = risk({
      selectedMitigations: [{ id: "M-T-001", status: "open" }],
      selectedVerifications: ["V-T-001"],
    });
    expect(findings(r)).toHaveLength(1);
    expect(findings(r)[0].count).toBe(1);
    expect(selectsDismissed(risk({ selectedVerifications: ["V-T-001"] }))).toBe(true);
  });

  it("goes when the measure is deselected or the proposal restored", () => {
    const selected = { selectedMitigations: [{ id: "M-T-001", status: "open" }] };
    expect(findings(risk(selected))).toHaveLength(1);
    expect(findings(risk({ selectedMitigations: [] }))).toEqual([]);
    expect(findings(risk({ ...selected, proposedMitigations: [{ id: "M-T-001" }] }))).toEqual([]);
  });

  it("a risk without proposals or selections is fine (older files)", () => {
    expect(findings(risk({ proposedMitigations: undefined, proposedVerifications: undefined, selectedVerifications: undefined }))).toEqual([]);
  });
});
