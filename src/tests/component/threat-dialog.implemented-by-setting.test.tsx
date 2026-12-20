// Manual test 0.21, B4: the threat dialog shows "Already implemented" on a
// measure the generator marked as implemented by an element setting (here a
// chip's certified side-channel protection), not on the others.
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThreatEvalDialog } from "features/threats/components/shared/threat-dialog";
import { createEmptyThreat, type Threat } from "features/threats/models/threat-types";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string } & Record<string, unknown>) =>
      (options?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(options?.[n] ?? "")),
    i18n: { language: "en" },
  }),
}));
Element.prototype.scrollIntoView = vi.fn();
afterEach(cleanup);

const threat: Threat = {
  ...createEmptyThreat("cb", "I", null, "STM32F4", "STM"),
  displayId: "STM-I-1",
  threatDescription: "side channel",
  linkedElement: { elementId: "stm", displayId: "STM", elementName: "STM32F4", elementType: "ChipBoundary" },
  proposedMitigations: [
    { id: "M-CB-SCA-001", alreadyImplemented: true, implementedByProperty: "sideChannelProtection", implementedByValue: "certified" },
    { id: "M-CB-SCA-004" },
  ],
};

describe("threat dialog: measures implemented by an element setting", () => {
  it("badges the implemented measure only", () => {
    render(<ThreatEvalDialog open threats={[threat]} initialIndex={0} configuration={{} as never} onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getAllByTestId("mitigation-implemented-by-setting")).toHaveLength(1);
  });
});
