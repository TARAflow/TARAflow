// Manual test F11 (2026-12-23): the asset chips in the threat and risk
// dialogs showed the name only. A tooltip names group, description, impact,
// safety severity and the security goals with their level. And the shared
// Button looked enabled while disabled ("Open" in the open dialog).
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetTooltipContent } from "shared/components/asset-tooltip-content";
import { Button } from "shared/components/button";
import { ThreatEvalDialog } from "features/threats/components/shared/threat-dialog";
import { RiskDialog } from "features/risks/components/risk-dialog";
import { createEmptyThreat, type Threat } from "features/threats/models/threat-types";
import { DEFAULT_CONFIGURATION } from "features/risks/models/risk-config-types";
import type { Risk } from "features/risks/models/risk-assessment-types";
import type { AssetDataReference, AssetReference } from "shared";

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

const ASSET: AssetReference = {
  id: "a1",
  displayId: "DA-001",
  name: "Smoke density measurement",
  description: "Raw optical density from the sensor chamber",
  assetGroup: "data",
  aggregatedImpact: "HIGH",
  physicalImpact: "irreversible_major",
  securityGoals: [
    { type: "I", level: "high" },
    { type: "A", level: "medium" },
    { type: "C", level: "none" },
  ],
};
const REF: AssetDataReference = { assets: [ASSET], hasSafetyAssets: true };

describe("asset tooltip content", () => {
  it("id and name, group, description, impact, safety, the goals that apply", () => {
    render(<AssetTooltipContent asset={ASSET} />);
    expect(screen.getByText("DA-001: Smoke density measurement")).toBeTruthy();
    expect(screen.getByTestId("asset-tooltip-group").textContent).toBe("Group: Data");
    expect(screen.getByTestId("asset-tooltip-description").textContent).toBe("Raw optical density from the sensor chamber");
    expect(screen.getByTestId("asset-tooltip-impact").textContent).toBe("Impact: HIGH");
    expect(screen.getByTestId("asset-tooltip-safety").textContent).toBe("Safety: irreversible_major");
    expect(screen.getByTestId("asset-tooltip-goals").textContent).toBe("Security goals: I (high), A (medium)");
  });

  it("leaves out what the asset does not have", () => {
    render(<AssetTooltipContent asset={{ id: "a2", name: "Config", assetGroup: "data" }} />);
    expect(screen.queryByTestId("asset-tooltip-description")).toBeNull();
    expect(screen.queryByTestId("asset-tooltip-impact")).toBeNull();
    expect(screen.queryByTestId("asset-tooltip-safety")).toBeNull();
    expect(screen.queryByTestId("asset-tooltip-goals")).toBeNull();
  });
});

describe("asset chips in the dialogs show the tooltip", () => {
  it("threat dialog", async () => {
    const threat: Threat = { ...createEmptyThreat("t1", "T", null, "Zone", "Z"), displayId: "P1-T-1", threatDescription: "x", linkedAssetIds: ["a1"] };
    render(<ThreatEvalDialog open threats={[threat]} initialIndex={0} configuration={{} as never} assetDataRef={REF} onSave={vi.fn()} onClose={vi.fn()} />);
    fireEvent.mouseOver(screen.getByTestId("threat-asset-chip"));
    expect(await screen.findByTestId("asset-tooltip")).toBeTruthy();
    expect(screen.getByTestId("asset-tooltip-goals").textContent).toContain("I (high)");
  });

  it("risk dialog", async () => {
    const risk = {
      id: "r1",
      threatId: "t-1",
      threatDisplayId: "P1-T-1",
      sourceStrideMethod: "per-element",
      threatDescription: "x",
      strideCategory: "T",
      linkedAssetIds: ["a1"],
      treatment: "reduce",
      moscowPriority: "must",
      proposedMitigations: [],
      proposedVerifications: [],
      selectedMitigations: [],
      selectedVerifications: [],
      factorRatings: [],
      mitigatedFactorRatings: [],
      calculatedRiskBeforeMitigation: 4,
      calculatedRiskAfterMitigation: 0,
      wontJustification: "",
    } as unknown as Risk;
    render(<RiskDialog open risks={[risk]} initialIndex={0} configuration={DEFAULT_CONFIGURATION} assetDataRef={REF} onSave={vi.fn()} onClose={() => {}} />);
    fireEvent.mouseOver(screen.getByTestId("risk-asset-chip"));
    expect(await screen.findByTestId("asset-tooltip")).toBeTruthy();
    expect(screen.getByTestId("asset-tooltip-description").textContent).toContain("optical density");
  });
});

describe("shared Button", () => {
  it("looks disabled when disabled, not in the variant's colour", () => {
    render(
      <>
        <Button disabled>Open</Button>
        <Button>Go</Button>
      </>,
    );
    const open = screen.getByText("Open");
    expect(open.className).not.toContain("bg-blue-600");
    expect(open.className).toContain("cursor-not-allowed");
    expect(screen.getByText("Go").className).toContain("bg-blue-600");
  });
});
