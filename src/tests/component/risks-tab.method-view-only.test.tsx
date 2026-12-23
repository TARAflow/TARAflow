// src/tests/component/risks-tab.method-view-only.test.tsx
//
// Manual test F4 (2026-12-23): switching per-element ↔ per-interaction in the
// Risks tab is a view choice and must not change the project (the audit listed
// "risks.configuration.activeStrideMethod"). The switch is remembered per
// project in the browser storage and survives a remount.

import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RISKS_TAB_STRIDE_METHOD_KEY, RisksTab } from "features/risks/components/risks-tab";
import { DEFAULT_CONFIGURATION } from "features/risks/models/risk-config-types";
import type { RiskData, RiskProjectData } from "features/risks/models/risk-assessment-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
    i18n: { language: "en" },
  }),
}));
vi.mock("features/risks/components/risk-table-view", () => ({ RiskTableView: () => null }));
vi.mock("features/risks/components/risk-matrix", () => ({ RiskMatrix: () => null }));
vi.mock("features/risks/components/wont-risk-table", () => ({ WontRiskTable: () => null }));
vi.mock("features/risks/components/risk-dialog", () => ({ RiskDialog: () => null }));
vi.mock("features/risks/components/risk-config-dialog", () => ({ RiskConfigDialog: () => null }));
vi.mock("features/risks/components/risk-mitigation-status-dialog", () => ({ RiskMitigationStatusDialog: () => null }));
vi.mock("features/risks/components/goals-claims-dialog", () => ({ GoalsClaimsDialog: () => null }));

const threat = (id: string) => ({ id, displayId: id, strideCategory: "S", relevance: "relevant", proposedMitigations: [] });
const PROJECT = {
  id: "proj-f4",
  name: "P",
  risks: {
    configuration: { ...DEFAULT_CONFIGURATION, impactWeightSource: "risk", activeStrideMethod: "per-element" },
    risks: [],
    lastModified: "2026-11-01T00:00:00.000Z",
  } as unknown as RiskData,
  phaseStatus: {},
  perElementThreats: [threat("e1")],
  perInteractionThreats: [threat("i1")],
  lastModified: "2026-11-01T00:00:00.000Z",
  assetDataRef: { assets: [], criterionWeights: {} },
} as unknown as RiskProjectData;

const methodButton = (name: RegExp) =>
  screen.getAllByRole("button").find((b) => b.getAttribute("value") === (String(name).includes("Inter") ? "per-interaction" : "per-element"))!;

describe("RisksTab — the method switch is a view choice", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
  });

  it("does not update the project, remembers the choice per project", () => {
    const onUpdate = vi.fn();
    render(<RisksTab project={PROJECT} onUpdate={onUpdate} />);
    act(() => { vi.advanceTimersByTime(1500); });
    onUpdate.mockClear();
    expect(methodButton(/Element/).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(methodButton(/Inter/));
    act(() => { vi.advanceTimersByTime(1500); });
    expect(methodButton(/Inter/).getAttribute("aria-pressed")).toBe("true");
    expect(onUpdate).not.toHaveBeenCalled();
    expect(localStorage.getItem(`${RISKS_TAB_STRIDE_METHOD_KEY}:proj-f4`)).toBe("per-interaction");

    cleanup();
    render(<RisksTab project={PROJECT} onUpdate={onUpdate} />);
    expect(methodButton(/Inter/).getAttribute("aria-pressed")).toBe("true");
  });
});
