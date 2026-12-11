// src/tests/unit/app/hooks/workspace/use-risk-register-follow.test.ts
//
// 0.21 item 40: when the register follows — after a change of a followed
// project part, never at opening or switching a project, deferred while the
// Risks tab is open and then run on the register its flush saved.

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useRiskRegisterFollow } from "app/hooks/workspace/use-risk-register-follow";
import type { RiskFollowInput, RiskFollowSources } from "app/utils/risk-register-follow";
import { syncRisksFromThreats } from "features/risks/services/risk-sync-service";
import { createDefaultRiskData } from "features/risks/models/risk-assessment-types";
import type { RiskData } from "features/risks";
import type { ThreatReference } from "shared";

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

const inputOf = (threats: ThreatReference[]): RiskFollowInput => ({
  perElementThreats: threats,
  perInteractionThreats: [],
  perAttackPathThreats: [],
  attackTreeLikelihoods: [],
  isoMode: false,
  phaseStatus: {} as never,
});

const register = (threats: ThreatReference[]) => syncRisksFromThreats(createDefaultRiskData(), threats).riskData;

interface Props {
  projectId: string | undefined;
  sources: RiskFollowSources;
  risks: RiskData | null;
  threats: ThreatReference[];
  suspended: boolean;
}

function setup(initial: Props) {
  const onFollow = vi.fn();
  const hook = renderHook(
    (p: Props) =>
      useRiskRegisterFollow({
        projectId: p.projectId,
        sources: p.sources,
        risks: p.risks,
        input: () => inputOf(p.threats),
        suspended: p.suspended,
        onFollow,
      }),
    { initialProps: initial },
  );
  return { ...hook, onFollow };
}

const both = [threat("T-1"), threat("T-2")];
const oneNotRelevant = [threat("T-1"), threat("T-2", "not_relevant")];
const reg = register(both);
const base: Props = { projectId: "p1", sources: { threats: { v: 1 } }, risks: reg, threats: both, suspended: false };

describe("useRiskRegisterFollow", () => {
  it("does not sync at opening, even when the register is out of step", () => {
    const { onFollow } = setup({ ...base, threats: oneNotRelevant });
    expect(onFollow).not.toHaveBeenCalled();
  });

  it("does not sync on a render without a change of a followed part", () => {
    const { rerender, onFollow } = setup(base);
    rerender({ ...base, threats: oneNotRelevant });
    expect(onFollow).not.toHaveBeenCalled();
  });

  it("follows a threat change: the risk of a not relevant threat is removed", () => {
    const { rerender, onFollow } = setup(base);
    rerender({ ...base, sources: { threats: { v: 2 } }, threats: oneNotRelevant });
    expect(onFollow).toHaveBeenCalledTimes(1);
    expect(onFollow.mock.calls[0]![0].risks.risks.map((r: { threatId: string }) => r.threatId)).toEqual(["T-1"]);
  });

  it("writes nothing when the change leaves the register in step", () => {
    const { rerender, onFollow } = setup(base);
    rerender({ ...base, sources: { threats: { v: 2 } } });
    expect(onFollow).not.toHaveBeenCalled();
  });

  it("takes the first values of another project as its baseline", () => {
    const { rerender, onFollow } = setup(base);
    rerender({ ...base, projectId: "p2", sources: { threats: { v: 9 } }, threats: oneNotRelevant });
    expect(onFollow).not.toHaveBeenCalled();
  });

  it("forgets a change pending for the previous project", () => {
    const { rerender, onFollow } = setup({ ...base, suspended: true });
    rerender({ ...base, suspended: true, sources: { threats: { v: 2 } }, threats: oneNotRelevant });
    rerender({ ...base, projectId: "p2", suspended: false, threats: oneNotRelevant });
    rerender({ ...base, projectId: "p2", suspended: false, threats: oneNotRelevant });
    expect(onFollow).not.toHaveBeenCalled();
  });

  it("defers while suspended and follows on the register saved when the tab was left", async () => {
    vi.useFakeTimers();
    try {
      const { rerender, onFollow } = setup({ ...base, suspended: true });
      rerender({ ...base, suspended: true, sources: { threats: { v: 2 } }, threats: oneNotRelevant });
      expect(onFollow).not.toHaveBeenCalled();
      // the tab is left: not in the same render (its flush is not rendered yet)
      rerender({ ...base, suspended: false, sources: { threats: { v: 2 } }, threats: oneNotRelevant });
      expect(onFollow).not.toHaveBeenCalled();
      // the flushed register arrives with the next render
      const flushed = { ...reg, lastModified: "flushed" };
      rerender({ ...base, suspended: false, sources: { threats: { v: 2 } }, risks: flushed, threats: oneNotRelevant });
      expect(onFollow).toHaveBeenCalledTimes(1);
      expect(onFollow.mock.calls[0]![0].risks.risks.map((r: { threatId: string }) => r.threatId)).toEqual(["T-1"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("follows after the tab was left also without a flush (re-renders itself)", async () => {
    vi.useFakeTimers();
    try {
      const { rerender, onFollow } = setup({ ...base, suspended: true });
      rerender({ ...base, suspended: true, sources: { threats: { v: 2 } }, threats: oneNotRelevant });
      rerender({ ...base, suspended: false, sources: { threats: { v: 2 } }, threats: oneNotRelevant });
      expect(onFollow).not.toHaveBeenCalled();
      await act(async () => {
        vi.runAllTimers();
      });
      expect(onFollow).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("follows once per change", () => {
    const { rerender, onFollow } = setup(base);
    const changed = { ...base, sources: { threats: { v: 2 } }, threats: oneNotRelevant };
    rerender(changed);
    rerender(changed);
    expect(onFollow).toHaveBeenCalledTimes(1);
  });

  it("does nothing without a project", () => {
    const { rerender, onFollow } = setup({ ...base, projectId: undefined });
    rerender({ ...base, projectId: undefined, sources: { threats: { v: 2 } }, threats: oneNotRelevant });
    expect(onFollow).not.toHaveBeenCalled();
  });
});
