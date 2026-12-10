// src/tests/component/risk-toolbar.status-reasons.test.tsx
//
// 0.20 item 14 (user 2026-11-20, self-analysis): the toolbar chip said
// "In Progress" with no reason once the findings were empty. Its tooltip named
// why the risks not done are open; since 0.21 item 30 it gives the numbers
// only — the findings panel lists the risks, clickable (one place, not two).
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RisksToolbar as RiskToolbar } from "features/risks/components/risk-toolbar";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) =>
      String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(o?.[n] ?? "")),
  }),
}));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const noop = () => {};
const props = (extra: Record<string, unknown>): Any => ({
  isDirty: false, isSyncing: false, riskMethod: "complex", activeStrideMethod: "per-element",
  riskCount: 106, assessedRiskCount: 106, completedRiskCount: 73, wontCount: 0,
  perElementCount: 120, perInteractionCount: 0,
  canSwitchStrideMethod: true, hasRisks: true, hasThreatsForMethod: true, hasAnyThreats: true, needsSync: false,
  showDfdPreview: false, mainView: "table", showWontTable: false, showFilters: false,
  onToggleDfdPreview: noop, onMainViewChange: noop, onStrideMethodChange: noop, onSync: noop, onOpenConfig: noop,
  onExport: noop, onImport: noop, onToggleWontTable: noop, onToggleFilters: noop,
  ...extra,
});

describe("risk toolbar — status chip reasons", () => {
  it("In Progress: the tooltip gives the numbers only", async () => {
    render(<RiskToolbar {...props({})} />);
    fireEvent.mouseOver(screen.getByTestId("risk-status-chip"));
    const tip = await screen.findByTestId("risk-status-reasons");
    expect(tip.textContent).toBe("73/106 done, 33 open");
  });

  it("Complete: no tooltip", async () => {
    render(<RiskToolbar {...props({ completedRiskCount: 106 })} />);
    fireEvent.mouseOver(screen.getByTestId("risk-status-chip"));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("risk-status-reasons")).toBeNull();
  });
});
