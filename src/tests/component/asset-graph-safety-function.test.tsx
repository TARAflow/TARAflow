// src/tests/component/asset-graph-safety-function.test.tsx
//
// Safety-function barrier design step 6 (0.21, M8 / FR-S9, §4): a function
// asset that mitigates a hazard carries a green shield on its node, with a
// tooltip naming its SF-ID and the hazards; the legend names the shield; the
// check box "Safety functions only" (offered only when there is one) shows the
// safety functions with their implementing assets, data and hazards.

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetGraphView, type AssetGraphSource } from "features/dfd/asset-graph";
import type { A2ARelation, HazardItem, HazardRelation } from "shared";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

afterEach(cleanup);

const source = (relations: HazardRelation[]): AssetGraphSource => ({
  assets: [
    { id: "sf", displayId: "FU-001", name: "Light curtain stop", assetGroup: "function", properties: { externalRefs: [{ id: "SF-01" }] } },
    { id: "motion", displayId: "FU-002", name: "Robot motion", assetGroup: "function" },
    { id: "plc", displayId: "SY-001", name: "Safety PLC", assetGroup: "system" },
    { id: "hmi", displayId: "SY-002", name: "HMI", assetGroup: "system" },
    { id: "op", displayId: "HU-001", name: "Operator", assetGroup: "human" },
  ],
  relations: [{ id: "a1", sourceAssetId: "sf", relationType: "implemented_by", targetAssetId: "plc" } as A2ARelation],
  elements: [],
  hazards: {
    items: [{ id: "H1", externalRef: "HZ-01", label: "Crushing", combinationType: "ANY", source: "manual", systemRelevance: "in_scope" } as HazardItem],
    relations: [
      { type: "contributes_to", from: "motion", to: "H1", relevance: "direct" } as unknown as HazardRelation,
      { type: "endangers", from: "H1", to: "op", impact: { target: "human", severity: "fatal" } } as HazardRelation,
      ...relations,
    ],
  },
});
const MITIGATES = { type: "mitigates", from: "sf", to: "H1" } as unknown as HazardRelation;

describe("AssetGraphView — safety functions (barrier design step 6)", () => {
  it("a green shield on the safety function, with SF-ID and hazard; none on the cause; legend", () => {
    render(<AssetGraphView source={source([MITIGATES])} selectedAssetId={null} onSelectAsset={() => {}} />);
    const shield = screen.getByTestId("asset-graph-safety-function-sf");
    expect(shield.querySelector("title")!.textContent).toBe("Safety function SF-01 — mitigates: HZ-01 Crushing");
    expect(shield.querySelector("path")!.getAttribute("stroke")).toBe("#2e7d32");
    expect(screen.queryByTestId("asset-graph-safety-function-motion")).toBeNull();
    fireEvent.click(screen.getByTestId("asset-graph-legend-toggle"));
    expect(screen.getByTestId("asset-graph-legend-safety-functions").textContent).toContain("Green shield: safety function");
  });

  it("without a mitigates edge: no shield, no filter, no legend line", () => {
    render(<AssetGraphView source={source([])} selectedAssetId={null} onSelectAsset={() => {}} />);
    expect(screen.queryByTestId("asset-graph-safety-function-sf")).toBeNull();
    expect(screen.queryByTestId("asset-graph-safety-only")).toBeNull();
    fireEvent.click(screen.getByTestId("asset-graph-legend-toggle"));
    expect(screen.queryByTestId("asset-graph-legend-safety-functions")).toBeNull();
  });

  it("'Safety functions only' keeps the function, its implementing asset, the hazard and its protection target", () => {
    render(<AssetGraphView source={source([MITIGATES])} selectedAssetId={null} onSelectAsset={() => {}} />);
    const shown = (id: string) => !!screen.queryByTestId(`asset-graph-node-${id}`);
    expect(["sf", "motion", "plc", "hmi", "op", "hz:H1"].filter(shown)).toEqual(["sf", "motion", "plc", "hmi", "op", "hz:H1"]);
    fireEvent.click(screen.getByTestId("asset-graph-safety-only").querySelector("input")!);
    expect(["sf", "motion", "plc", "hmi", "op", "hz:H1"].filter(shown)).toEqual(["sf", "plc", "op", "hz:H1"]);
    // the cause is gone with its asset, the barrier stays
    expect(screen.queryByTestId("asset-graph-edge-motion->hz:H1")).toBeNull();
    expect(screen.getByTestId("asset-graph-edge-sf-|hz:H1")).toBeTruthy();
    fireEvent.click(screen.getByTestId("asset-graph-safety-only").querySelector("input")!);
    expect(shown("hmi")).toBe(true);
  });
});
