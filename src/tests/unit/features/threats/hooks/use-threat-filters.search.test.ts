// The threat search finds a threat by the readable ID the table shows
// (e.g. "SHE-R-1"), as the risk search does — not only by the internal id.
import { describe, it, expect } from "vitest";
import { act, renderHook } from "@testing-library/react";
import React from "react";
import { useThreatFilters } from "features/threats/hooks/shared/use-threat-filters";
import { ThreatTextDisplayContext, type ShowThreatText } from "shared/hooks/threat-text-display";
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

// 0.22 item 5b: the search matches the text shown (a catalogue text in the UI
// language), not the stored one
describe("useThreatFilters — search on the text shown", () => {
  const stored = { ...threat("a", "P1-T-1"), threatDescription: "Process input tampering", attackDescription: "Forged inputs" } as Threat;
  const show: ShowThreatText = (id, field, text) => (id === "a" ? (field === "threatDescription" ? "Manipulation der Prozesseingaben" : "Gefälschte Eingaben") : (text ?? ""));
  const wrapper = ({ children }: { children: React.ReactNode }) => React.createElement(ThreatTextDisplayContext.Provider, { value: show }, children);
  it("finds the shown German text, not the stored English one", () => {
    const { result } = renderHook(() => useThreatFilters(), { wrapper });
    act(() => result.current.setSearchText("manipulation"));
    expect(result.current.filterThreats([stored]).map((t) => t.id)).toEqual(["a"]);
    act(() => result.current.setSearchText("gefälschte"));
    expect(result.current.filterThreats([stored]).map((t) => t.id)).toEqual(["a"]);
    act(() => result.current.setSearchText("tampering"));
    expect(result.current.filterThreats([stored])).toEqual([]);
  });
});

