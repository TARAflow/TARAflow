// src/tests/component/risk-dialog.dismissed-proposals.test.tsx
//
// proposed-mitigation-dismissal-design.md §4, step 4 (FR-D5): in the risk
// dialog a proposal the threat marks "Not applicable" is hidden and not
// selectable; "Show not applicable (n)" lists it read-only with its reason.
// One that is already selected stays, flagged, until it is deselected (D1).

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RiskDialog } from "features/risks/components/risk-dialog";
import { DEFAULT_CONFIGURATION } from "features/risks/models/risk-config-types";
import type { Risk } from "features/risks/models/risk-assessment-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

Element.prototype.scrollIntoView = () => {};
afterEach(cleanup);

const DISMISSED = { reason: "OAuth only, no local password", at: "2026-12-09T00:00:00.000Z" };
const risk = (extra: Partial<Risk> = {}): Risk =>
  ({
    id: "r1",
    threatId: "t-1",
    threatDisplayId: "P1-S-1",
    sourceStrideMethod: "per-element",
    threatDescription: "Spoof",
    strideCategory: "S",
    linkedAssetIds: [],
    treatment: "reduce",
    moscowPriority: "must",
    proposedMitigations: [{ id: "M-S-001" }, { id: "M-S-002", dismissed: DISMISSED }],
    proposedVerifications: [{ id: "V-S-001" }, { id: "V-S-002", dismissed: DISMISSED }],
    selectedMitigations: [],
    selectedVerifications: [],
    factorRatings: [],
    mitigatedFactorRatings: [],
    calculatedRiskBeforeMitigation: 4,
    calculatedRiskAfterMitigation: 0,
    wontJustification: "",
    ...extra,
  }) as unknown as Risk;

function open(r: Risk = risk()) {
  const onSave = vi.fn();
  render(
    <RiskDialog
      open
      risks={[r]}
      initialIndex={0}
      initialTab="mitigations"
      configuration={DEFAULT_CONFIGURATION}
      onSave={onSave}
      onClose={() => {}}
    />,
  );
  return onSave;
}

const checkboxOf = (text: RegExp) =>
  within(screen.getByText(text).closest(".MuiPaper-root") as HTMLElement).getByRole("checkbox") as HTMLInputElement;

describe("risk dialog — proposals not applicable on the threat (FR-D5)", () => {
  it("hidden and not selectable; the toggle lists them read-only with their reason", () => {
    open();
    expect(screen.getByText(/^M-S-001:/)).toBeTruthy();
    expect(screen.queryByText(/^M-S-002:/)).toBeNull();
    expect(screen.getByText(/^V-S-001:/)).toBeTruthy();
    expect(screen.queryByText(/^V-S-002:/)).toBeNull();

    const toggle = screen.getByTestId("risk-dismissed-mitigations-toggle");
    expect(toggle).toHaveTextContent("Show not applicable (1)");
    fireEvent.click(toggle);
    const entry = screen.getByTestId("risk-dismissed-M-S-002");
    expect(entry).toHaveTextContent("Not applicable: OAuth only, no local password");
    expect(within(entry).queryByRole("checkbox")).toBeNull();

    fireEvent.click(screen.getByTestId("risk-dismissed-verifications-toggle"));
    expect(within(screen.getByTestId("risk-dismissed-V-S-002")).queryByRole("checkbox")).toBeNull();
  });

  it("already selected: stays, flagged, and hides once deselected (D1)", () => {
    open(risk({ selectedMitigations: [{ id: "M-S-002", status: "open" }] as Risk["selectedMitigations"] }));
    expect(screen.getByText(/^M-S-002:/)).toBeTruthy();
    expect(screen.getAllByTestId("risk-selected-dismissed")).toHaveLength(1);
    const box = checkboxOf(/^M-S-002:/);
    expect(box.checked).toBe(true);
    expect(screen.queryByTestId("risk-dismissed-mitigations-toggle")).toBeNull(); // nothing hidden yet
    fireEvent.click(box);
    expect(screen.queryByText(/^M-S-002:/)).toBeNull();
    expect(screen.getByTestId("risk-dismissed-mitigations-toggle")).toHaveTextContent("(1)");
  });

  it("a selected dismissed verification is flagged the same way", () => {
    open(risk({ selectedVerifications: ["V-S-002"] }));
    expect(checkboxOf(/^V-S-002:/).checked).toBe(true);
    expect(screen.getAllByTestId("risk-selected-dismissed")).toHaveLength(1);
  });

  it("without dismissals nothing changes: no toggle, no flag", () => {
    open(risk({ proposedMitigations: [{ id: "M-S-001" }], proposedVerifications: [{ id: "V-S-001" }] } as Partial<Risk>));
    expect(screen.queryByTestId("risk-dismissed-mitigations-toggle")).toBeNull();
    expect(screen.queryByTestId("risk-dismissed-verifications-toggle")).toBeNull();
    expect(screen.queryByTestId("risk-selected-dismissed")).toBeNull();
  });
});
