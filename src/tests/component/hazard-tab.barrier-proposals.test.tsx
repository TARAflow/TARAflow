// src/tests/component/hazard-tab.barrier-proposals.test.tsx
//
// Safety-function barrier design S7 (b), FR-S12: the Hazard tab offers the
// mitigates proposals of the imported "Safety function" column as a notice;
// the edges are created only after the analyst confirms them in the dialog.

import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HazardsTab, type HazardUpdateResult } from "features/hazards";
import type { HazardItem } from "shared";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

const hz = (id: string, label: string, safetyFunction: string): HazardItem =>
  ({ id, label, combinationType: "ANY", source: "imported", importMeta: { safetyFunction } }) as unknown as HazardItem;

const project = (relations: unknown[] = []) =>
  ({
    id: "p1",
    name: "Robot cell",
    hazards: {
      hazards: [hz("H1", "Crushing", "SF-01"), hz("H2", "Ejected part", "SF-01, Stop"), hz("H3", "Laser", "SF-77")],
      relations,
      configuration: { defaultCombinationType: "ANY", maxHops: 1, requireHazardType: false },
      lastModified: "2026-12-10T00:00:00.000Z",
    },
    phaseStatus: {},
    lastModified: "2026-12-10T00:00:00.000Z",
    barrierCandidates: [
      { id: "f-door", name: "Door interlock", displayId: "FUN-1", sfIds: ["SF-01"] },
      { id: "f-stop1", name: "Stop", sfIds: [] },
      { id: "f-stop2", name: "stop", sfIds: [] },
    ],
  }) as unknown as React.ComponentProps<typeof HazardsTab>["project"];

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("HazardsTab — barrier proposals from the import (S7 b)", () => {
  it("creates the checked proposals only after confirmation", () => {
    const updates: HazardUpdateResult[] = [];
    render(<HazardsTab project={project()} onUpdate={(u) => updates.push(u)} />);
    expect(screen.getByTestId("barrier-proposal-notice").textContent).toContain("4 barrier proposal(s)");
    fireEvent.click(screen.getByTestId("barrier-proposal-review"));

    // unambiguous preselected, ambiguous offered unchecked, unmatched listed
    const box = (key: string) => screen.getByTestId(`barrier-proposal-${key}`).querySelector("input") as HTMLInputElement;
    expect(box("f-door|H1").checked).toBe(true);
    expect(box("f-door|H2").checked).toBe(true);
    expect(box("f-stop1|H2").checked).toBe(false);
    expect(box("f-stop2|H2").checked).toBe(false);
    expect(screen.getByTestId("barrier-proposal-unmatched").textContent).toContain("Laser: “SF-77”");
    expect(screen.getAllByText(/fits several assets/)).toHaveLength(2);

    fireEvent.click(box("f-door|H2")); // the analyst declines one
    fireEvent.click(box("f-stop1|H2")); // and picks one of the ambiguous
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(updates).toHaveLength(0); // nothing written before confirmation

    fireEvent.click(screen.getByTestId("barrier-proposal-confirm"));
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(updates).toHaveLength(1);
    expect(updates[0].hazards.relations).toEqual([
      { type: "mitigates", from: "f-door", to: "H1", provenance: "derived" },
      { type: "mitigates", from: "f-stop1", to: "H2", provenance: "derived" },
    ]);
    // the declined proposal stays on the notice
    expect(screen.getByTestId("barrier-proposal-notice").textContent).toContain("2 barrier proposal(s)");
  });

  it("an existing edge is not proposed; 'Not now' hides the notice until the proposals change", () => {
    const { rerender } = render(
      <HazardsTab
        project={project([
          { type: "mitigates", from: "f-door", to: "H1" },
          { type: "mitigates", from: "f-door", to: "H2" },
        ])}
        onUpdate={() => {}}
      />,
    );
    expect(screen.getByTestId("barrier-proposal-notice").textContent).toContain("2 barrier proposal(s)");
    fireEvent.click(screen.getByText("Not now"));
    expect(screen.queryByTestId("barrier-proposal-notice")).toBeNull();

    const p = project([
      { type: "mitigates", from: "f-door", to: "H1" },
      { type: "mitigates", from: "f-door", to: "H2" },
    ]) as unknown as { barrierCandidates: unknown[] };
    p.barrierCandidates = [...p.barrierCandidates, { id: "f-laser", name: "Laser shutter", sfIds: ["SF-77"] }];
    rerender(<HazardsTab project={p as never} onUpdate={() => {}} />);
    expect(screen.getByTestId("barrier-proposal-notice").textContent).toContain("3 barrier proposal(s)");
  });

  it("only unmatched names: the notice says so, nothing to confirm", () => {
    const p = project() as unknown as { barrierCandidates: unknown[] };
    p.barrierCandidates = [];
    render(<HazardsTab project={p as never} onUpdate={() => {}} />);
    expect(screen.getByTestId("barrier-proposal-notice").textContent).toContain("have no function asset yet");
    fireEvent.click(screen.getByTestId("barrier-proposal-review"));
    expect((screen.getByTestId("barrier-proposal-confirm") as HTMLButtonElement).disabled).toBe(true);
  });

  it("no imported safety function: no notice", () => {
    const p = project() as unknown as { hazards: { hazards: HazardItem[] } };
    p.hazards.hazards = [{ id: "H1", label: "Crushing", combinationType: "ANY", source: "manual" } as HazardItem];
    render(<HazardsTab project={p as never} onUpdate={() => {}} />);
    expect(screen.queryByTestId("barrier-proposal-notice")).toBeNull();
  });
});
