// src/tests/unit/features/risks/use-mitigation-selection.dismissed.test.ts
//
// proposed-mitigation-dismissal-design.md D4 / FR-D5: a proposal marked "Not
// applicable" on the threat gets no DFD coverage, and selecting a mitigation
// does not auto-select a linked verification the threat marks not applicable.

import { renderHook, act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const coverage = vi.hoisted(() => vi.fn(() => new Map()));
vi.mock("shared", async (importOriginal) => ({
  ...(await importOriginal<typeof import("shared")>()),
  computeAllMitigationCoverage: coverage,
}));

import { useMitigationSelection } from "features/risks/components/risk-dialog/use-mitigation-selection";
import { getAllMitigations } from "features/threats/services/threat-catalog-service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const DISMISSED = { reason: "not here", at: "2026-12-09T00:00:00.000Z" };

describe("useMitigationSelection — dismissed proposals", () => {
  it("coverage is computed for the active proposals only (D4)", () => {
    const currentRisk: Any = {
      threatId: "t1",
      proposedMitigations: [{ id: "M-S-001" }, { id: "M-S-002", dismissed: DISMISSED }],
    };
    renderHook(() =>
      useMitigationSelection({ threats: [{ id: "t1" }] as Any, dfdData: {} as Any, currentRisk, setLocal: vi.fn() }),
    );
    expect(coverage).toHaveBeenCalled();
    const ids = (coverage.mock.calls.at(-1) as unknown as [string[]])[0];
    expect(ids).toEqual(["M-S-001"]);
  });

  it("selecting a mitigation skips its linked verification marked not applicable", () => {
    const withTwo = getAllMitigations().find((m) => (m.verifications?.length ?? 0) >= 2)!;
    expect(withTwo).toBeTruthy();
    const [dismissedV, activeV] = withTwo.verifications!;
    const currentRisk: Any = {
      threatId: "t1",
      proposedMitigations: [{ id: withTwo.id }],
      proposedVerifications: [{ id: dismissedV, dismissed: DISMISSED }, { id: activeV }],
    };
    let state: Any = { selectedMitigations: [], selectedVerifications: [] };
    const setLocal = (fn: Any) => {
      state = fn(state);
    };
    const { result } = renderHook(() =>
      useMitigationSelection({ threats: [] as Any, dfdData: undefined, currentRisk, setLocal: setLocal as Any }),
    );
    act(() => result.current.toggleMitigation({ id: withTwo.id }));
    expect(state.selectedVerifications).toContain(activeV);
    expect(state.selectedVerifications).not.toContain(dismissedV);
  });
});
