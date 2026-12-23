// src/tests/unit/features/risks/services/risk-findings.open-work.test.ts
//
// 0.21 item 30 (user 2026-11-27): open work as findings that click through to
// the implementation dialog. `mitigationsOpen` (info) — selected mitigations
// not done, the rule of the status tooltip (openRiskReasons); and
// `doneWithoutEvidenceOffline` (info) — a done status without ticket,
// evidence or reference while no tracker is connected (with one it stays the
// warning `doneWithoutEvidence`). Inside a finding: MoSCoW, then threat id.
// Open work is never stored: the validation lines stay errors and warnings.

import { describe, expect, it } from "vitest";
import { riskService } from "features/risks/services/risk-service";
import { RISK_FINDING_TARGET, riskFindingLines, riskFindings } from "features/risks/services/risk-findings";
import { openRiskReasons } from "features/risks/utils/risk-progress";
import { matchesImplementationFilter } from "features/risks/utils/implementation-filter";
import { DEFAULT_CONFIGURATION } from "features/risks/models/risk-config-types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const risk = (id: string, moscowPriority: string, selectedMitigations: Any[], extra: Any = {}): Any => ({
  id: `r-${id}`,
  threatDisplayId: id,
  treatment: "reduce",
  treatmentJustification: "because",
  moscowPriority,
  wontJustification: "w",
  calculatedRiskBeforeMitigation: 8,
  calculatedRiskAfterMitigation: 4,
  selectedMitigations,
  ...extra,
});

const DATA: Any = {
  configuration: DEFAULT_CONFIGURATION,
  risks: [
    // open work, given out of order: could, must, should, must
    risk("P-10-T-1", "could", [{ id: "M-1", status: "in_progress" }]),
    risk("P-2-T-1", "must", [{ id: "M-1", status: "implemented", evidenceNote: "test 4711" }, { id: "M-2", status: "open" }]),
    risk("P-1-T-1", "should", [{ id: "M-1", status: "in_review" }]), // in review: open work and done without evidence
    risk("P-1-T-2", "must", [{ id: "M-1", status: "open" }]),
    // done: implemented with evidence / ticket, all rejected, accepted, won't
    risk("D-1", "must", [{ id: "M-1", status: "implemented", ticketId: "T-1" }]),
    risk("D-2", "must", [{ id: "M-1", status: "rejected", rejectionReason: "x" }]),
    risk("D-3", "must", [{ id: "M-1", status: "open" }], { treatment: "accept" }),
    risk("D-4", "wont", [{ id: "M-1", status: "open" }]),
    // done by status, no evidence
    risk("E-2", "should", [{ id: "M-1", status: "verified" }]),
    risk("E-1", "should", [{ id: "M-1", status: "implemented" }]),
    // no mitigation: reduceUnmitigated, not open work
    risk("N-1", "must", []),
  ],
};

const find = (code: string, trackerConnected: boolean) =>
  riskFindings(DATA, { trackerConnected }).find((f) => f.code === code);

describe("open-work findings (0.21 item 30)", () => {
  it("offline: mitigationsOpen and doneWithoutEvidenceOffline as info, MoSCoW first, then threat id", () => {
    expect(find("mitigationsOpen", false)).toEqual({
      code: "mitigationsOpen",
      severity: "info",
      count: 4,
      ids: ["P-1-T-2", "P-2-T-1", "P-1-T-1", "P-10-T-1"],
      riskIds: ["r-P-1-T-2", "r-P-2-T-1", "r-P-1-T-1", "r-P-10-T-1"],
    });
    expect(find("doneWithoutEvidenceOffline", false)).toEqual({
      code: "doneWithoutEvidenceOffline",
      severity: "info",
      count: 3,
      ids: ["E-1", "E-2", "P-1-T-1"], // all "should": by threat id
      riskIds: ["r-E-1", "r-E-2", "r-P-1-T-1"],
    });
    expect(find("doneWithoutEvidence", false)).toBeUndefined();
  });

  it("with a tracker: the warning of today, in the same order; no offline info; mitigationsOpen unchanged", () => {
    expect(find("doneWithoutEvidence", true)).toMatchObject({ severity: "warning", count: 3, riskIds: ["r-E-1", "r-E-2", "r-P-1-T-1"] });
    expect(find("doneWithoutEvidenceOffline", true)).toBeUndefined();
    expect(find("mitigationsOpen", true)).toEqual(find("mitigationsOpen", false));
  });

  it("mitigationsOpen is the tooltip's rule: the same risks as openRiskReasons' mitigationsOpen", () => {
    const fromTooltip = openRiskReasons(DATA.risks).mitigationsOpen;
    expect([...find("mitigationsOpen", false)!.ids!].sort()).toEqual([...fromTooltip].sort());
    // "no mitigation" stays reduceUnmitigated (all rejected counts as none there)
    expect(find("reduceUnmitigated", false)!.ids).toEqual(["D-2", "N-1"]);
  });

  it("the offline info lists the risks the filter 'done without evidence' shows", () => {
    const filtered = DATA.risks.filter((r: Any) => matchesImplementationFilter(r, "done_without_evidence")).map((r: Any) => r.id);
    expect([...find("doneWithoutEvidenceOffline", false)!.riskIds!].sort()).toEqual(filtered.sort());
  });

  it("both click through to the implementation dialog, the tracker warning too", () => {
    expect(RISK_FINDING_TARGET.mitigationsOpen).toEqual({ kind: "implementation", focus: "firstOpen" });
    expect(RISK_FINDING_TARGET.doneWithoutEvidenceOffline).toEqual({ kind: "implementation", focus: "firstWithoutEvidence" });
    expect(RISK_FINDING_TARGET.doneWithoutEvidence).toEqual({ kind: "implementation", focus: "firstWithoutEvidence" });
  });

  it("open work is not stored and not counted as a warning", () => {
    const lines = riskFindingLines(riskFindings(DATA, { trackerConnected: false }));
    expect([...lines.errors, ...lines.warnings].join(" ")).not.toMatch(/not implemented yet|evidence or reference/);
    const stored = riskService.validate(DATA);
    expect([...stored.errors, ...stored.warnings].join(" ")).not.toMatch(/not implemented yet|evidence or reference/);
  });
});
