// The threat search finds a threat by the readable ID the table shows
// (e.g. "SHE-R-1"), as the risk search does — not only by the internal id.
import { describe, it, expect } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useThreatFilters } from "features/threats/hooks/shared/use-threat-filters";
import type { Threat } from "features/threats/models/threat-types";

const threat = (id: string, displayId: string) =>
  ({
    id,
    displayId,
    strideCategory: "R",
    relevance: "unrated",
    proposedMitigations: [],
    linkedElement: { elementId: "e1", elementName: "Sensor" },
    dataFlow: null,
  }) as unknown as Threat;

const THREATS = [
  threat("012b5256-3803-4e0b-850d-a46251b170e9", "SHE-R-1"),
  threat("7a1c0f3e-0000-4000-8000-000000000001", "SHE-S-1"),
];

describe("useThreatFilters — search by readable ID", () => {
  it("finds the threat by its displayId, case-insensitive", () => {
    const { result } = renderHook(() => useThreatFilters());
    act(() => result.current.setSearchText("she-r-1"));
    expect(result.current.filterThreats(THREATS).map((t) => t.displayId)).toEqual(["SHE-R-1"]);
  });

  it("still finds the threat by its internal id", () => {
    const { result } = renderHook(() => useThreatFilters());
    act(() => result.current.setSearchText("7a1c0f3e"));
    expect(result.current.filterThreats(THREATS).map((t) => t.displayId)).toEqual(["SHE-S-1"]);
  });
});
