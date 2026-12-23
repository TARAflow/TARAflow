// src/tests/component/asset-graph-barrier.test.tsx
//
// Safety-function barrier design step 2 (0.21, FR-S5, §4): the asset graph
// draws `mitigates` in its own colour with a bar end (⊣) instead of an arrow,
// the legend names it, the card shows it. In edit mode an asset dragged onto
// a hazard offers "mitigates" — only for the barrier groups (function,
// physical, infrastructure) and not twice — and the edge is written through
// the app layer (hazardLinking); Delete and the card remove it. Without
// hazardLinking the hazards stay read-only.

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetGraphView, type AssetGraphSource } from "features/dfd/asset-graph";
import { A2AOpsProvider } from "features/dfd/contexts/a2a-ops-context";
import type { HazardItem, HazardRelation } from "shared";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

afterEach(cleanup);

const hazard = (id: string, ref: string, label: string) =>
  ({ id, externalRef: ref, label, combinationType: "ANY", source: "manual", systemRelevance: "in_scope" }) as HazardItem;

const source = (relations: HazardRelation[]): AssetGraphSource => ({
  assets: [
    { id: "sf", displayId: "FU-001", name: "Light curtain stop", assetGroup: "function" },
    { id: "pl", displayId: "FU-002", name: "Robot motion", assetGroup: "function" },
    { id: "da", displayId: "DA-001", name: "Muting parameters", assetGroup: "data" },
    { id: "op", displayId: "HU-001", name: "Operator", assetGroup: "human" },
  ],
  relations: [],
  elements: [],
  hazards: {
    items: [hazard("H1", "HZ-01", "Crushing by the arm"), hazard("H2", "HZ-02", "Trapped in the cell")],
    relations: [
      { type: "contributes_to", from: "pl", to: "H1", relevance: "direct" } as unknown as HazardRelation,
      { type: "endangers", from: "H1", to: "op", impact: { target: "human", severity: "fatal" } } as HazardRelation,
      ...relations,
    ],
  },
});
const MITIGATES = { type: "mitigates", from: "sf", to: "H1", role: "preventive" } as unknown as HazardRelation;

function renderEditable(src: AssetGraphSource, hazardLinking = { addMitigates: vi.fn(), removeMitigates: vi.fn() }) {
  render(
    <A2AOpsProvider commit={vi.fn()}>
      <AssetGraphView source={src} selectedAssetId={null} onSelectAsset={() => {}} hazardLinking={hazardLinking} />
    </A2AOpsProvider>,
  );
  fireEvent.click(screen.getByTestId("asset-graph-mode-edit"));
  return hazardLinking;
}
const drop = (from: string, onto: string) => {
  fireEvent.pointerDown(screen.getByTestId(`asset-graph-handle-${from}`));
  fireEvent.pointerUp(screen.getByTestId(`asset-graph-node-${onto}`));
};

describe("AssetGraphView — mitigates (barrier design step 2)", () => {
  it("draws the barrier green with a bar end; the cause keeps its orange arrow; legend and card name it", () => {
    render(<AssetGraphView source={source([MITIGATES])} selectedAssetId={null} onSelectAsset={() => {}} />);
    const line = (id: string) => screen.getByTestId(`asset-graph-edge-${id}`).querySelectorAll("path")[1]!;
    const bar = line("sf-|hz:H1");
    expect(bar.getAttribute("marker-end")).toBe("url(#ag-bar-barrier)");
    expect(bar.getAttribute("data-marker")).toBe("bar");
    expect(bar.getAttribute("stroke")).toBe("#2e7d32");
    expect(bar.getAttribute("stroke-dasharray")).toBeNull();
    const cause = line("pl->hz:H1");
    expect(cause.getAttribute("marker-end")).toBe("url(#ag-arrow-hazard)");
    expect(cause.getAttribute("stroke")).toBe("#ed6c02");
    expect(document.getElementById("ag-bar-barrier")).not.toBeNull();
    // The barrier is named on the line like an asset link; the cause is not.
    const text = (id: string) => screen.getByTestId(`asset-graph-edge-${id}`).querySelector("text")!.textContent;
    expect(text("sf-|hz:H1")).toBe("mitigates");
    expect(text("pl->hz:H1")).toBe("");

    fireEvent.click(screen.getByTestId("asset-graph-legend-toggle"));
    expect(screen.getByTestId("asset-graph-legend-hazards").textContent).toContain("green with a bar (⊣): asset mitigates hazard");

    fireEvent.click(screen.getByTestId("asset-graph-edge-sf-|hz:H1"));
    const card = screen.getByTestId("asset-graph-inspector-hazard-edge");
    expect(card.textContent).toContain("Asset mitigates hazard (barrier)");
    expect(card.textContent).toContain("preventive");
    // view mode: nothing to remove
    expect(screen.queryByTestId("asset-graph-remove-barrier")).toBeNull();
  });

  it("edit mode: a safety function dropped on a hazard → \"mitigates\" → written through hazardLinking", () => {
    const linking = renderEditable(source([]));
    drop("sf", "hz:H2");
    expect(screen.getByTestId("asset-graph-barrier-choose").textContent).toContain("FU-001 mitigates HZ-02");
    fireEvent.click(screen.getByTestId("asset-graph-barrier-choose"));
    expect(linking.addMitigates).toHaveBeenCalledWith("sf", "H2");
  });

  it("edit mode: a data asset cannot be a barrier; an existing barrier is not offered twice", () => {
    const linking = renderEditable(source([MITIGATES]));
    drop("da", "hz:H2");
    expect(screen.getByTestId("asset-graph-connect-notice")).toHaveTextContent("Only a function (safety function), physical or infrastructure asset");
    expect(screen.queryByTestId("asset-graph-barrier-choose")).toBeNull();
    drop("sf", "hz:H1");
    expect(screen.getByTestId("asset-graph-connect-notice")).toHaveTextContent("FU-001 already mitigates HZ-01.");
    expect(screen.queryByTestId("asset-graph-barrier-choose")).toBeNull();
    expect(linking.addMitigates).not.toHaveBeenCalled();
  });

  it("edit mode: Delete on the barrier and the card's button remove it; a cause is not removed here", () => {
    const linking = renderEditable(source([MITIGATES]));
    const edge = screen.getByTestId("asset-graph-edge-sf-|hz:H1");
    fireEvent.click(edge);
    fireEvent.click(screen.getByTestId("asset-graph-remove-barrier"));
    expect(linking.removeMitigates).toHaveBeenCalledWith("sf", "H1");

    fireEvent.click(edge);
    fireEvent.keyDown(edge, { key: "Delete" });
    expect(linking.removeMitigates).toHaveBeenCalledTimes(2);

    const cause = screen.getByTestId("asset-graph-edge-pl->hz:H1");
    fireEvent.click(cause);
    fireEvent.keyDown(cause, { key: "Delete" });
    expect(linking.removeMitigates).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId("asset-graph-remove-barrier")).toBeNull();
  });

  it("a component's asset may be a barrier of this project's hazard and its barrier can be removed (step 9, FR-S7)", () => {
    const linking = { addMitigates: vi.fn(), removeMitigates: vi.fn() };
    render(
      <A2AOpsProvider commit={vi.fn()}>
        <AssetGraphView
          source={source([MITIGATES])}
          selectedAssetId={null}
          onSelectAsset={() => {}}
          hazardLinking={linking}
          lockedBy={(id) => (id === "sf" ? "SD1 · Smoke Detector" : undefined)}
        />
      </A2AOpsProvider>,
    );
    fireEvent.click(screen.getByTestId("asset-graph-mode-edit"));
    drop("sf", "hz:H2");
    expect(screen.queryByTestId("asset-graph-connect-notice")).toBeNull();
    fireEvent.click(screen.getByTestId("asset-graph-barrier-choose"));
    expect(linking.addMitigates).toHaveBeenCalledWith("sf", "H2");
    fireEvent.click(screen.getByTestId("asset-graph-edge-sf-|hz:H1"));
    fireEvent.click(screen.getByTestId("asset-graph-remove-barrier"));
    expect(linking.removeMitigates).toHaveBeenCalledWith("sf", "H1");
  });

  it("without hazardLinking the hazards stay read-only: a drop does nothing", () => {
    render(
      <A2AOpsProvider commit={vi.fn()}>
        <AssetGraphView source={source([])} selectedAssetId={null} onSelectAsset={() => {}} />
      </A2AOpsProvider>,
    );
    fireEvent.click(screen.getByTestId("asset-graph-mode-edit"));
    drop("sf", "hz:H2");
    expect(screen.queryByTestId("asset-graph-barrier-choose")).toBeNull();
  });
});
