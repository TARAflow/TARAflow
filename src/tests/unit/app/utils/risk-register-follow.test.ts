// src/tests/unit/app/utils/risk-register-follow.test.ts
//
// 0.21 item 40 (0.20 manual test): the risk register follows a threat change
// in the same save — the follow runs the Risks tab's sync and saves its result
// like a tab change (validation, Risk phase status).

import { describe, expect, it } from "vitest";
import { followRiskRegister, riskSourcesChanged, type RiskFollowInput } from "app/utils/risk-register-follow";
import { syncRisksFromThreats } from "features/risks/services/risk-sync-service";
import { createDefaultRiskData } from "features/risks/models/risk-assessment-types";
import { PHASE_STATUS_KEY, type ThreatReference } from "shared";

const threat = (id: string, relevance: ThreatReference["relevance"] = "relevant"): ThreatReference => ({
  id,
  displayId: `P1-${id}`,
  strideCategory: "T",
  threatDescription: "Tampering",
  attackDescription: "",
  sourceStrideMethod: "per-element",
  relevance,
  proposedMitigations: [],
  proposedVerifications: [],
  trustBoundaryId: null,
  trustBoundaryName: null,
  linkedAssetIds: [],
});

const input = (perElementThreats: ThreatReference[], patch: Partial<RiskFollowInput> = {}): RiskFollowInput => ({
  perElementThreats,
  perInteractionThreats: [],
  perAttackPathThreats: [],
  attackTreeLikelihoods: [],
  isoMode: false,
  phaseStatus: { [PHASE_STATUS_KEY.threats]: "complete", [PHASE_STATUS_KEY.risk]: "complete" } as never,
  ...patch,
});

/** A register in step with the threats, like after the tab's sync. */
const registerFor = (threats: ThreatReference[]) =>
  syncRisksFromThreats(createDefaultRiskData(), threats).riskData;

describe("followRiskRegister", () => {
  const threats = [threat("T-1"), threat("T-2")];
  const register = registerFor(threats);

  it("writes nothing while the register is in step", () => {
    expect(register.risks).toHaveLength(2);
    expect(followRiskRegister(register, input(threats))).toBeNull();
  });

  it("removes the risk of a threat set to not relevant", () => {
    const result = followRiskRegister(register, input([threat("T-1"), threat("T-2", "not_relevant")]));
    expect(result?.risks.risks.map((r) => r.threatId)).toEqual(["T-1"]);
  });

  it("adds the risk of a new relevant threat", () => {
    const result = followRiskRegister(register, input([...threats, threat("T-3")]));
    expect(result?.risks.risks.map((r) => r.threatId).sort()).toEqual(["T-1", "T-2", "T-3"]);
  });

  it("saves like a Risks tab change: validation and the Risk phase status", () => {
    const result = followRiskRegister(register, input([threat("T-1")]));
    expect(result?.risks.validation).toBeDefined();
    // unrated risks: the Risk phase is no longer complete; the other phases are kept
    expect(result?.phaseStatus[PHASE_STATUS_KEY.risk]).not.toBe("complete");
    expect(result?.phaseStatus[PHASE_STATUS_KEY.threats]).toBe("complete");
    expect(result?.lastModified).toBe(result?.risks.lastModified);
  });

  it("runs the attack-tree pass too", () => {
    const result = followRiskRegister(
      register,
      input(threats, {
        attackTreeLikelihoods: [{ riskId: "T-1", treeId: "at-1", pathKey: "ROOT>leaf", strideCategory: "T", likelihoodComponent: 0.6, mappedValue: 3 }],
      }),
    );
    expect(result).not.toBeNull();
  });

  it("does not create a register: none, or an empty one (the Risks tab creates it)", () => {
    expect(followRiskRegister(null, input(threats))).toBeNull();
    expect(followRiskRegister(undefined, input(threats))).toBeNull();
    expect(followRiskRegister(createDefaultRiskData(), input(threats))).toBeNull();
  });
});

describe("riskSourcesChanged", () => {
  const base = { threats: {}, dfd: {}, assets: {}, hazards: {}, attackTrees: {}, components: {}, tags: [] };

  it("is false for the same parts", () => {
    expect(riskSourcesChanged(base, { ...base })).toBe(false);
  });

  it.each(Object.keys(base))("is true when %s changed", (key) => {
    expect(riskSourcesChanged(base, { ...base, [key]: {} })).toBe(true);
  });
});
