// Manual test 0.21, B4 (user decision 2026-12-20): in the threat dialog a
// measure the DFD already implements — here by a chip's certified
// side-channel protection — cannot be marked "Not applicable"; the tooltip
// says why. The "Already implemented" badge is shown in the risk dialog only:
// whether a threat applies does not depend on it.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  source: "generated:properties",
  displayId: "STM-I-1",
  threatDescription: "side channel",
  linkedElement: { elementId: "stm", displayId: "STM", elementName: "STM32F4", elementType: "ChipBoundary" },
  proposedMitigations: [
    { id: "M-CB-SCA-001", alreadyImplemented: true, implementedByProperty: "sideChannelProtection", implementedByValue: "certified" },
    { id: "M-CB-SCA-004" },
  ],
};

describe("threat dialog: measures the DFD implements", () => {
  it("no badge; Not applicable is disabled with the setting in the tooltip, the other measure stays open", async () => {
    render(<ThreatEvalDialog open threats={[threat]} initialIndex={0} configuration={{} as never} onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByTestId("mitigation-implemented-by-setting")).toBeNull();
    expect(screen.queryByText("Already implemented")).toBeNull();
    const blocked = screen.getByTestId("dismiss-M-CB-SCA-001") as HTMLButtonElement;
    expect(blocked.disabled).toBe(true);
    fireEvent.mouseOver(blocked.parentElement!);
    expect(await screen.findByText(/already implemented \(sideChannelProtection = certified\)/)).toBeTruthy();
    expect((screen.getByTestId("dismiss-M-CB-SCA-004") as HTMLButtonElement).disabled).toBe(false);
  });
});
