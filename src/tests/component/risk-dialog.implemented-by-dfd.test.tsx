// Manual test 0.21, B4 (user decision 2026-12-20): in the risk dialog a
// measure the DFD already implements is shown ticked and locked — only
// measures still to be done are picked there. Display only: it is not added
// to the risk's selection (counting it there is roadmap R-16, 0.22). One the
// analyst selected before stays editable.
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

const IMPLEMENTED = { alreadyImplemented: true, implementedByProperty: "sideChannelProtection", implementedByValue: "certified" };
const risk = (extra: Partial<Risk> = {}): Risk =>
  ({
    id: "r1",
    threatId: "t-1",
    threatDisplayId: "STM-I-1",
    sourceStrideMethod: "per-element",
    threatDescription: "side channel",
    strideCategory: "I",
    linkedAssetIds: [],
    treatment: "reduce",
    moscowPriority: "must",
    proposedMitigations: [{ id: "M-CB-SCA-001", ...IMPLEMENTED }, { id: "M-CB-SCA-004" }],
    proposedVerifications: [],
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

describe("risk dialog — measures the DFD implements", () => {
  it("ticked and locked, the setting in the tooltip; the other measure stays selectable", async () => {
    open();
    const locked = checkboxOf(/^M-CB-SCA-001:/);
    expect(locked.checked).toBe(true);
    expect(locked.disabled).toBe(true);
    fireEvent.mouseOver(screen.getByTestId("risk-mitigation-implemented-M-CB-SCA-001").parentElement!);
    expect(
      await screen.findByText(
        "Already implemented according to the DFD (sideChannelProtection = certified) — nothing to select. If it does not apply, change the DFD.",
      ),
    ).toBeTruthy();
    const free = checkboxOf(/^M-CB-SCA-004:/);
    expect(free.checked).toBe(false);
    expect(free.disabled).toBe(false);
  });

  it("is not stored in the risk's selection", () => {
    const onSave = open();
    fireEvent.click(checkboxOf(/^M-CB-SCA-004:/));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    const saved = onSave.mock.calls
      .map((c) => (c[1] as Partial<Risk>).selectedMitigations)
      .filter((x) => x !== undefined);
    expect(saved.length).toBeGreaterThan(0);
    expect(saved.at(-1)!.map((s) => s.id)).toEqual(["M-CB-SCA-004"]);
  });

  it("one the analyst selected before stays editable", () => {
    open(risk({ selectedMitigations: [{ id: "M-CB-SCA-001", status: "open" }] }));
    const own = checkboxOf(/^M-CB-SCA-001:/);
    expect(own.checked).toBe(true);
    expect(own.disabled).toBe(false);
    expect(screen.queryByTestId("risk-mitigation-implemented-M-CB-SCA-001")).toBeNull();
  });
});
