// tests/unit/app/utils/phase-indicators.test.ts
//
// Review 2026-10-30 (SmokeDetector): the Overview showed the DFD's error
// under Hazard — it indexed its validation info by hand with the pre-v2
// phase number — and DFD "incomplete" from a validation stored in the file.
// The indicators are keyed by PhaseId; the DFD part comes from the current
// validation; the details say what is behind a status (tooltips).

import { describe, it, expect } from "vitest";
import { MAX_DETAILS, phaseIndicators } from "app/utils/phase-indicators";
import { PhaseId } from "app/models/phase-types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const t = (key: string, o?: Record<string, unknown>) =>
  String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(o?.[n] ?? ""));
const info = {
  name: "Smoke Detector",
  description: "d",
  version: "1",
  responsible: "r",
  tags: { domain: [], platform: [], regulation: ["ISO 21434"], custom: [] } as Any,
};
const stored: Any = { [PhaseId.General]: "complete", [PhaseId.Hazard]: "complete", [PhaseId.DFD]: "incomplete" };
const finding = (key: string) => ({ key });

describe("phase indicators", () => {
  it("DFD findings count on the DFD phase, never on Hazard; their text is the detail", () => {
    const { counts, details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: { errors: [finding("E1")], warnings: [finding("W1"), finding("W2")] },
      t,
    });
    expect(counts[PhaseId.DFD]).toEqual({ errors: 1, warnings: 2 });
    expect(counts[PhaseId.Hazard]).toBeUndefined();
    expect(details[PhaseId.DFD]).toEqual(["E1", "W1", "W2"]);
    expect(details[PhaseId.Hazard]).toBeUndefined();
  });

  it("the DFD status follows the current validation; the other phases keep theirs", () => {
    const { status, counts, details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: { errors: [], warnings: [] },
      dfdStatus: "complete",
      t,
    });
    expect(status[PhaseId.DFD]).toBe("complete");
    expect(status[PhaseId.Hazard]).toBe("complete");
    expect(counts[PhaseId.DFD]).toEqual({ errors: 0, warnings: 0 });
    expect(details[PhaseId.DFD]).toBeUndefined();
  });

  it("no diagram: the stored DFD status stays; General names the missing fields; threats name the drift", () => {
    const { status, counts, details } = phaseIndicators({
      phaseStatus: stored,
      info: { ...info, version: "", responsible: "" },
      dfdValidation: null,
      threatDrift: { obsolete: 2, added: 1 },
      t,
    });
    expect(status[PhaseId.DFD]).toBe("incomplete");
    expect(counts[PhaseId.DFD]).toBeUndefined();
    expect(counts[PhaseId.General]).toEqual({ errors: 0, warnings: 2 });
    expect(details[PhaseId.General]).toEqual(["Missing: Version, Responsible"]);
    expect(counts[PhaseId.Threats]).toEqual({ errors: 0, warnings: 3 });
    expect(details[PhaseId.Threats]).toEqual([
      "2 stored threats would no longer be generated",
      "1 threats would be added",
    ]);
  });

  it("threats a regeneration would update count in the badge and are named (manual test 0.21, B2)", () => {
    const { counts, details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: null,
      threatDrift: { obsolete: 0, added: 0, changed: 2 },
      t,
    });
    expect(counts[PhaseId.Threats]).toEqual({ errors: 0, warnings: 2 });
    expect(details[PhaseId.Threats]).toEqual(["2 threats would be updated"]);
  });

  it("Hazard: the Hazard tab's messages; long lists are capped", () => {
    const errors = Array.from({ length: MAX_DETAILS + 2 }, (_, i) => `Hazard "H${i}" endangers no protection target.`);
    const { counts, details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: null,
      hazardValidation: { errors, warnings: [] },
      t,
    });
    expect(counts[PhaseId.Hazard]).toEqual({ errors: MAX_DETAILS + 2, warnings: 0 });
    expect(details[PhaseId.Hazard]).toHaveLength(MAX_DETAILS + 1);
    expect(details[PhaseId.Hazard].at(-1)).toBe("… 2 more");
  });

  it("Hazard: the status follows the current validation, not the stored one (manual test 0.21: \"incomplete\" with no finding)", () => {
    const base = { phaseStatus: { ...stored, [PhaseId.Hazard]: "incomplete" as const }, info, dfdValidation: null, t };
    const clean = phaseIndicators({ ...base, hazardValidation: { errors: [], warnings: [] }, hazardStatus: "complete" });
    expect(clean.status[PhaseId.Hazard]).toBe("complete");
    expect(clean.details[PhaseId.Hazard]).toBeUndefined();
    const open = phaseIndicators({ ...base, hazardValidation: { errors: ["no protection target"], warnings: [] }, hazardStatus: "in-progress" });
    expect(open.status[PhaseId.Hazard]).toBe("in-progress");
    expect(open.details[PhaseId.Hazard]).toEqual(["no protection target"]);
    // without a validation (phase not shown, no hazards) the stored status stays
    expect(phaseIndicators({ ...base, hazardStatus: "complete" }).status[PhaseId.Hazard]).toBe("incomplete");
  });

  it("Threats: the status follows the current threats, not the stored one (0.21 examples: \"in progress\" with every threat rated)", () => {
    const base = { phaseStatus: { ...stored, [PhaseId.Threats]: "in-progress" as const }, info, dfdValidation: null, t };
    const done = phaseIndicators({ ...base, threatStatus: "complete" });
    expect(done.status[PhaseId.Threats]).toBe("complete");
    expect(done.details[PhaseId.Threats]).toBeUndefined();
    // open threats: in progress, and the details name them
    const open = phaseIndicators({ ...base, phaseStatus: { ...stored, [PhaseId.Threats]: "complete" as const }, threatStatus: "in-progress", unratedThreats: ["P1-S-1"] });
    expect(open.status[PhaseId.Threats]).toBe("in-progress");
    expect(open.details[PhaseId.Threats]?.join(" ")).toContain("P1-S-1");
    // without threats the stored status stays
    expect(phaseIndicators(base).status[PhaseId.Threats]).toBe("in-progress");
  });

  it("Assets: warnings count, the status follows the validation, the tooltip names them (Headlamp: green next to 4 warnings, user 2026-12-24)", () => {
    const base = { phaseStatus: { ...stored, [PhaseId.Assets]: "complete" as const }, info, dfdValidation: null, t };
    const open = phaseIndicators({
      ...base,
      assetValidation: { errors: [], warnings: ["Asset FU-001: goal C decided manually without a rationale"] },
      assetStatus: "in-progress",
    });
    expect(open.status[PhaseId.Assets]).toBe("in-progress");
    expect(open.counts[PhaseId.Assets]).toEqual({ errors: 0, warnings: 1 });
    expect(open.details[PhaseId.Assets]).toEqual(["Asset FU-001: goal C decided manually without a rationale"]);
    const clean = phaseIndicators({ ...base, assetValidation: { errors: [], warnings: [] }, assetStatus: "complete" });
    expect(clean.status[PhaseId.Assets]).toBe("complete");
    expect(clean.details[PhaseId.Assets]).toBeUndefined();
    // without assets the stored status stays
    expect(phaseIndicators(base).status[PhaseId.Assets]).toBe("complete");
  });

  it("ISO/SAE 21434: the TARA verification counts on the General phase — open a warning, failed an error, verified nothing (user 2026-10-30)", () => {
    const base = { phaseStatus: stored, info, dfdValidation: null, t };
    const open = phaseIndicators({ ...base, verification: { kind: "none", text: "Not verified yet — record the verification in the Audit tab." } });
    expect(open.counts[PhaseId.General]).toEqual({ errors: 0, warnings: 1 });
    expect(open.details[PhaseId.General]).toEqual(["Not verified yet — record the verification in the Audit tab."]);
    expect(open.status[PhaseId.General]).toBe("complete"); // the phase status stays the project information's
    expect(phaseIndicators({ ...base, verification: { kind: "failed", text: "did not pass" } }).counts[PhaseId.General]).toEqual({ errors: 1, warnings: 0 });
    const ok = phaseIndicators({ ...base, verification: { kind: "verified", text: "Verified" } });
    expect(ok.counts[PhaseId.General]).toEqual({ errors: 0, warnings: 0 });
    expect(ok.details[PhaseId.General]).toBeUndefined();
  });

  it("Risk: the Risk tab's validation, counted and listed (user 2026-10-30)", () => {
    const { counts, details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: null,
      riskValidation: { errors: [], warnings: ["1 risk(s) to reduce have no mitigation (SHE-T-1)"] },
      t,
    });
    expect(counts[PhaseId.Risk]).toEqual({ errors: 0, warnings: 1 });
    expect(details[PhaseId.Risk]).toEqual(["1 risk(s) to reduce have no mitigation (SHE-T-1)"]);
  });

  it("the imported components' findings count on the DFD phase and keep it from complete (6c)", () => {
    const base = { phaseStatus: stored, info, dfdValidation: { errors: [], warnings: [] }, dfdStatus: "complete" as const, t };
    const warn = phaseIndicators({ ...base, componentFindings: { errors: [], warnings: [finding("components.findings.CMP_AOU_OPEN")] } });
    expect(warn.counts[PhaseId.DFD]).toEqual({ errors: 0, warnings: 1 });
    expect(warn.status[PhaseId.DFD]).toBe("in-progress");
    expect(warn.details[PhaseId.DFD]).toEqual(["components.findings.CMP_AOU_OPEN"]);
    const err = phaseIndicators({ ...base, componentFindings: { errors: [finding("components.findings.CMP_AOU_VIOLATED")], warnings: [] } });
    expect(err.status[PhaseId.DFD]).toBe("incomplete");
    expect(phaseIndicators(base).status[PhaseId.DFD]).toBe("complete");
  });

  it("a source reference with credentials is a warning on General, the URL shown without them (6c)", () => {
    const { counts, details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: null,
      sourceBindings: [{ repoUrl: "https://me:ghp_token@github.com/org/fw.git" }, { repoUrl: "https://github.com/org/ok.git" }],
      t,
    });
    expect(counts[PhaseId.General]).toEqual({ errors: 0, warnings: 1 });
    expect(details[PhaseId.General]).toEqual([
      "Source reference https://github.com/org/fw.git carries credentials in its URL — clean it (Overview → Sources) and revoke the token at the provider",
    ]);
    expect(JSON.stringify(details)).not.toContain("ghp_token");
  });

  // Manual test 2026-11-17: DFD and Threats "in progress" with a tooltip that
  // gave no reason — MP-1 had no description, 18 threats were not rated.
  it("an in-progress phase names why: the records without a description, the threats not rated", () => {
    const ids = ["MP-1", "DF-2", "A-1", "B", "C", "D", "E"];
    const { details, counts } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: { errors: [], warnings: [] },
      dfdStatus: "in-progress",
      undescribed: ids,
      unratedThreats: ["FP-DF4-S-IN-1", "SB-DF2-T-OUT-1"],
      t,
    });
    expect(details[PhaseId.DFD]).toEqual([`Without a description (7): ${ids.slice(0, MAX_DETAILS).join(", ")} …`]);
    expect(details[PhaseId.Threats]).toEqual(["Not decided yet — unrated or uncertain (2): FP-DF4-S-IN-1, SB-DF2-T-OUT-1"]);
    // reasons, not findings: the counts stay
    expect(counts[PhaseId.DFD]).toEqual({ errors: 0, warnings: 0 });
    expect(counts[PhaseId.Threats]).toEqual({ errors: 0, warnings: 0 });
  });

  it("a complete DFD lists nothing undescribed", () => {
    const { details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: { errors: [], warnings: [] },
      dfdStatus: "complete",
      undescribed: ["X"],
      t,
    });
    expect(details[PhaseId.DFD]).toBeUndefined();
  });

  it("threats generated with an older catalogue: one warning naming the versions", () => {
    const { counts, details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: null,
      threatDrift: { obsolete: 0, added: 0 },
      threatCatalog: { stored: 1, current: 2, methods: ["per-interaction"] },
      t,
    });
    expect(counts[PhaseId.Threats]).toEqual({ errors: 0, warnings: 1 });
    // names the method: regenerating renews the active one only (Headlamp, 2026-12-24)
    expect(details[PhaseId.Threats]).toEqual([
      "STRIDE per Interaction: generated with threat catalogue v1, current is v2 — in the Threats tab choose this method and regenerate to re-evaluate the threats",
    ]);
  });
});

describe("Risk phase — why risks are open (0.20 item 14)", () => {
  it("the reasons follow the findings in the details; they do not count as warnings", () => {
    const { counts, details } = phaseIndicators({
      phaseStatus: stored,
      info,
      dfdValidation: null,
      riskValidation: { errors: [], warnings: ["W1"] },
      openRisks: ["mitigations not implemented yet (2): T-1, T-2"],
      t,
    });
    expect(counts[PhaseId.Risk]).toEqual({ errors: 0, warnings: 1 });
    expect(details[PhaseId.Risk]).toEqual(["W1", "mitigations not implemented yet (2): T-1, T-2"]);
  });

  it("no findings, only open risks: the reasons alone (the tooltip said nothing before)", () => {
    const { details } = phaseIndicators({ phaseStatus: stored, info, dfdValidation: null, openRisks: ["SRSL controls missing (EN 50742) (1): T-4"], t });
    expect(details[PhaseId.Risk]).toEqual(["SRSL controls missing (EN 50742) (1): T-4"]);
  });
});
