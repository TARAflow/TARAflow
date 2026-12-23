// src/tests/component/risks-tab.findings-panel.test.tsx
//
// Manual test 2026-11-15: "Component SDC1 …: 1 risk(s) override a factor
// value … without a rationale" was shown in the DFD tab. The Risks tab has a
// findings panel like the DFD, Asset and Hazard tabs now: its own findings
// and those about its risks from imported components; a click opens the
// risks concerned in the risk dialog, browsing only them. 0.21 item 30: the
// open-work findings open the implementation dialog instead, on the
// finding's risks (MoSCoW, then threat id) with a focus target.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RisksTab } from "features/risks/components/risks-tab";
import { DEFAULT_CONFIGURATION } from "features/risks/models/risk-config-types";
import type { RiskData, RiskProjectData } from "features/risks/models/risk-assessment-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown> & { defaultValue?: string }) =>
      (options?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_, n) => String(options?.[n] ?? "")),
    i18n: { language: "en" },
  }),
}));
const dialogProps: { risks?: { id: string }[]; initialIndex?: number }[] = [];
vi.mock("features/risks/components/risk-dialog", () => ({
  RiskDialog: (props: { risks: { id: string }[]; initialIndex: number }) => {
    dialogProps.push(props);
    return <div data-testid="risk-dialog" />;
  },
}));
vi.mock("features/risks/components/risk-table-view", () => ({ RiskTableView: () => null }));
vi.mock("features/risks/components/risk-matrix", () => ({ RiskMatrix: () => null }));
vi.mock("features/risks/components/wont-risk-table", () => ({ WontRiskTable: () => null }));
vi.mock("features/risks/components/risk-config-dialog", () => ({ RiskConfigDialog: () => null }));
const statusDialogProps: { risks?: { id: string }[]; initialIndex?: number; focus?: string }[] = [];
vi.mock("features/risks/components/risk-mitigation-status-dialog", () => ({
  RiskMitigationStatusDialog: (props: { risks: { id: string }[]; initialIndex: number; focus?: string }) => {
    statusDialogProps.push(props);
    return <div data-testid="implementation-dialog" />;
  },
}));
vi.mock("features/risks/components/goals-claims-dialog", () => ({ GoalsClaimsDialog: () => null }));

afterEach(() => {
  cleanup();
  dialogProps.length = 0;
  statusDialogProps.length = 0;
});

const ratings = () => DEFAULT_CONFIGURATION.activeFactors.map((af) => ({ factorId: af.factorId, value: 2, weight: af.weight }));
const risk = (id: string, threatDisplayId: string, before: number) => ({
  id,
  threatId: `${id}-threat`,
  threatDisplayId,
  threatDescription: "",
  attackDescription: "",
  threatRelevance: "relevant",
  proposedMitigations: [],
  proposedVerifications: [],
  strideCategory: "Tampering",
  sourceStrideMethod: "per-element",
  factorRatings: ratings(),
  calculatedImpact: 0,
  calculatedLikelihood: 0,
  calculatedRiskBeforeMitigation: before,
  selectedMitigations: [],
  selectedVerifications: [],
  mitigatedFactorRatings: ratings(),
  calculatedRiskAfterMitigation: 0,
  treatment: "accept",
  treatmentJustification: "ok",
  moscowPriority: "must",
  wontJustification: "",
  riskBeforeRationale: "",
  riskAfterRationale: "",
  created: "2026-11-01T00:00:00.000Z",
  lastModified: "2026-11-01T00:00:00.000Z",
});
const threat = (id: string, displayId: string) => ({
  id,
  displayId,
  strideCategory: "T",
  threatDescription: "",
  attackDescription: "",
  sourceStrideMethod: "per-element",
  relevance: "relevant",
  proposedMitigations: [],
  proposedVerifications: [],
  trustBoundaryId: null,
  trustBoundaryName: null,
});

// r-b (SDC1:DF8) and r-a (SDC1:DF7) are unrated; r-c is rated
const project = {
  id: "p",
  name: "p",
  risks: {
    configuration: DEFAULT_CONFIGURATION,
    risks: [risk("r-b", "SDC1:DF8-T-1", 0), risk("r-c", "P-1-T-1", 3), risk("r-a", "SDC1:DF7-T-1", 0)],
    lastModified: "2026-11-01T00:00:00.000Z",
  } as unknown as RiskData,
  phaseStatus: {},
  perElementThreats: [threat("r-a-threat", "SDC1:DF7-T-1"), threat("r-b-threat", "SDC1:DF8-T-1"), threat("r-c-threat", "P-1-T-1")],
  perInteractionThreats: [],
  lastModified: "2026-11-01T00:00:00.000Z",
  assetDataRef: { assets: [], criterionWeights: {} },
  externalFindings: [
    {
      id: "component-0",
      severity: "warning",
      text: "Component SDC1 (Smoke Detector Case): 1 risk(s) override a factor value taken over from the component without a rationale.",
      threatIds: ["r-b-threat"],
    },
  ],
} as unknown as RiskProjectData;

const rows = () => screen.getAllByTestId("risk-notification-row");
const row = (text: string) => rows().find((r) => r.textContent?.includes(text))!;

describe("RisksTab — findings panel", () => {
  it("lists the tab's own findings and those from imported components", () => {
    render(<RisksTab project={project} onUpdate={vi.fn()} />);
    expect(screen.getByTestId("risk-notification-panel")).toBeTruthy();
    expect(row("have not been rated")).toBeTruthy();
    expect(row("override a factor value")).toBeTruthy();
  });

  it("a component finding opens its risk in the dialog", () => {
    render(<RisksTab project={project} onUpdate={vi.fn()} />);
    fireEvent.click(row("override a factor value"));
    expect(screen.getByTestId("risk-dialog")).toBeTruthy();
    const last = dialogProps.at(-1)!;
    expect(last.risks!.map((r) => r.id)).toEqual(["r-b"]);
    expect(last.initialIndex).toBe(0);
  });

  it("an own finding opens the risks concerned, by threat id, browsing only them", () => {
    render(<RisksTab project={project} onUpdate={vi.fn()} />);
    fireEvent.click(row("have not been rated"));
    expect(dialogProps.at(-1)!.risks!.map((r) => r.id)).toEqual(["r-a", "r-b"]);
  });

  it("open work (info) opens the implementation dialog on its risks, MoSCoW first, with the focus target", () => {
    const reduce = (id: string, threatDisplayId: string, moscowPriority: string, status: string) => ({
      ...risk(id, threatDisplayId, 3),
      treatment: "reduce",
      moscowPriority,
      calculatedRiskAfterMitigation: 2,
      selectedMitigations: [{ id: "M-1", status }],
    });
    const open = {
      ...project,
      externalFindings: [],
      risks: {
        ...project.risks!,
        risks: [reduce("r-x", "P-1-T-1", "should", "open"), reduce("r-y", "P-2-T-1", "must", "in_progress"), reduce("r-z", "P-3-T-1", "must", "implemented")],
      },
    } as unknown as RiskProjectData;
    render(<RisksTab project={open} onUpdate={vi.fn()} />);
    // infos are behind the panel's info chip
    fireEvent.click(screen.getByTestId("risk-notification-info-toggle"));
    fireEvent.click(row("mitigations not implemented yet"));
    expect(screen.getByTestId("implementation-dialog")).toBeTruthy();
    expect(screen.queryByTestId("risk-dialog")).toBeNull();
    const last = statusDialogProps.at(-1)!;
    expect(last.risks!.map((r) => r.id)).toEqual(["r-y", "r-x"]);
    expect(last.initialIndex).toBe(0);
    expect(last.focus).toBe("firstOpen");
    cleanup();
    statusDialogProps.length = 0;
    render(<RisksTab project={open} onUpdate={vi.fn()} />);
    fireEvent.click(screen.getByTestId("risk-notification-info-toggle"));
    fireEvent.click(row("done without ticket, evidence or reference"));
    expect(statusDialogProps.at(-1)!.risks!.map((r) => r.id)).toEqual(["r-z"]);
    expect(statusDialogProps.at(-1)!.focus).toBe("firstWithoutEvidence");
  });

  // Manual test F6 (2026-12-23): an example names a tracker project only as a
  // placeholder ("SCRUM" on example.atlassian.net) — nothing is connected, so
  // "done without evidence" is the info, not the tracker warning.
  it("a tracker project only named in the file is not connected: info, not the warning", () => {
    const done = {
      ...project,
      externalFindings: [],
      risks: {
        ...project.risks!,
        risks: [{ ...risk("r-z", "P-3-T-1", 3), treatment: "reduce", moscowPriority: "must", calculatedRiskAfterMitigation: 2, selectedMitigations: [{ id: "M-1", status: "implemented" }] }],
      },
      perElementThreats: [threat("r-z-threat", "P-3-T-1")],
    };
    const withConnection = (connection: object) => ({ ...done, integration: { connection } }) as unknown as RiskProjectData;
    const named = { tool: "jira", projectName: "SCRUM", credentials: { baseUrl: "https://example.atlassian.net/" } };

    render(<RisksTab project={withConnection(named)} onUpdate={vi.fn()} />);
    expect(screen.queryAllByTestId("risk-notification-row").some((r) => r.textContent?.includes("done without ticket or evidence"))).toBe(false);
    fireEvent.click(screen.getByTestId("risk-notification-info-toggle"));
    expect(row("done without ticket, evidence or reference")).toBeTruthy();
    cleanup();

    render(<RisksTab project={withConnection({ ...named, status: "connected" })} onUpdate={vi.fn()} />);
    expect(row("done without ticket or evidence")).toBeTruthy();
  });

  it("nothing to report: no rows", () => {
    const quiet = {
      ...project,
      externalFindings: [],
      risks: { ...project.risks!, risks: [risk("r-c", "P-1-T-1", 3)] },
      perElementThreats: [threat("r-c-threat", "P-1-T-1")],
    } as unknown as RiskProjectData;
    render(<RisksTab project={quiet} onUpdate={vi.fn()} />);
    expect(screen.queryAllByTestId("risk-notification-row")).toHaveLength(0);
  });
});
