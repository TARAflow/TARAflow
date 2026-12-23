// src/tests/component/threats-tab.method-view-only.test.tsx
//
// Manual test F4 (2026-12-23): switching per-element ↔ per-interaction is a
// view choice and must not change the project (the audit listed
// "threats.configuration.activeMethod"). The switch is remembered per project
// in the browser storage and survives a remount; the file is not touched.

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (typeof o === "object" && o?.defaultValue !== undefined ? String(o.defaultValue) : k),
    i18n: { language: "en", exists: () => false },
  }),
}));
vi.mock("features/threats/services/threat-generation-drift", async (orig) => ({
  ...(await orig<object>()),
  detectGenerationDrift: () => ({ obsolete: [], addedCount: 0, changed: [] }),
}));
vi.mock("features/threats/components/per-element/element-threats-view", () => ({ ElementThreatsView: () => null }));
vi.mock("features/threats/components/per-interaction/interaction-threats-view", () => ({ InteractionThreatsView: () => null }));

import { THREATS_TAB_METHOD_KEY, ThreatsTab } from "features/threats/components/threats-tab";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const threat = (id: string) => ({
  id,
  displayId: id,
  strideCategory: "S",
  threatDescription: "x",
  relevance: "unrated",
  source: "generated",
  linkedElement: { elementId: "p1", displayId: "P-1" },
});
const GRAPH = { elementsById: new Map([["p1", { id: "p1", displayId: "P-1", type: "Process", name: "P" }]]), connectionsById: new Map(), dataFlowAnalysis: new Map(), outgoingConnections: new Map(), incomingConnections: new Map(), effectiveElementTrustBoundary: new Map() };
const table = (id: string) => [{ trustBoundaryId: null, trustBoundaryName: "TB", displayIdentifier: "[TB]", threats: [threat(id)] }];
const PROJECT = {
  id: "proj-f4",
  name: "P",
  phaseStatus: {},
  dfdGraph: GRAPH,
  dfdElements: [{ id: "p1", displayId: "P-1", type: "Process" }],
  threats: { configuration: { activeMethod: "per-element" }, perElementTables: table("e1"), perInteractionTables: table("i1") },
} as never;
const ctx = { isDummy: () => false, getDataFlows: () => [], getElements: () => [] } as never;
const pressed = (id: string) => screen.getByTestId(id).getAttribute("aria-pressed");

describe("ThreatsTab — the method switch is a view choice", () => {
  it("does not update the project, remembers the choice per project", () => {
    const onUpdate = vi.fn();
    const onDirty = vi.fn();
    render(<ThreatsTab project={PROJECT} dfdContext={ctx} onUpdate={onUpdate} onDirtyChange={onDirty} />);
    expect(pressed("threat-method-per-element")).toBe("true");

    fireEvent.click(screen.getByTestId("threat-method-per-interaction"));
    expect(pressed("threat-method-per-interaction")).toBe("true");
    expect(onUpdate).not.toHaveBeenCalled();
    expect(onDirty).not.toHaveBeenCalledWith(true);
    expect(localStorage.getItem(`${THREATS_TAB_METHOD_KEY}:proj-f4`)).toBe("per-interaction");

    // reopen: the remembered choice wins over the file value
    cleanup();
    render(<ThreatsTab project={PROJECT} dfdContext={ctx} onUpdate={onUpdate} />);
    expect(pressed("threat-method-per-interaction")).toBe("true");
  });
});
