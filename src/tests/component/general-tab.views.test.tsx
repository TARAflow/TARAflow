// src/tests/component/general-tab.views.test.tsx
//
// ISO/SAE 21434 conformance plan Phase 1 "Overview rework" (A-1, decisions 8,
// 24): the Overview has the sub-tabs Project / Definition / Methodology /
// Sources; the project description is "Purpose and functions" in Definition
// (still info.description); the last sub-tab is remembered per project.
// A-2: the sections with text, source and model links; functions with
// lifecycle phases and a function asset.

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeneralTab, type GeneralTabData } from "features/overview";
import { EMPTY_PROJECT_TAGS, PHASES } from "shared";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

const data: GeneralTabData = {
  info: {
    name: "Smoke detector",
    description: "Detects smoke and raises the alarm.",
    version: "1.0",
    responsible: "JM",
    created: "2026-10-27T10:00:00.000Z",
    lastModified: "2026-10-27T10:00:00.000Z",
    tags: { ...EMPTY_PROJECT_TAGS, custom: ["demo"] },
    team: [],
    isHighImpact: false,
  },
  settings: {},
  phaseStatus: {},
} as unknown as GeneralTabData;

const MODEL = [
  { id: "ee1", kind: "element" as const, label: "EE-1 Operator", detail: "ExternalEntity" },
  { id: "if1", kind: "element" as const, label: "IF-1 Loop interface", detail: "Interface" },
  { id: "fu1", kind: "asset" as const, label: "FU-001 Detect smoke", detail: "function" },
];

const view = (onUpdate = vi.fn(), projectId = "P1", d: GeneralTabData = data) => {
  render(
    <GeneralTab
      data={d}
      modelItems={MODEL}
      phases={PHASES}
      progressPhaseIds={[0]}
      getStatusIcon={() => ""}
      getStatusColor={() => ""}
      onUpdate={onUpdate}
      projectId={projectId}
    />,
  );
  return onUpdate;
};

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("Overview sub-tabs (A-1)", () => {
  it("four sub-tabs; Project shows the info without the description", () => {
    view();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "project",
      "definition",
      "methodology",
      "sources",
    ]);
    expect(screen.getByTestId("overview-view-project").getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("Detects smoke and raises the alarm.")).toBeNull();
    expect(screen.queryByTestId("item-definition-view")).toBeNull();
  });

  it("Definition: purpose and functions = the description, edited there", () => {
    const onUpdate = view();
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    const purpose = screen.getByTestId("item-definition-purpose");
    expect(purpose.textContent).toContain("Detects smoke and raises the alarm.");
    fireEvent.click(within(purpose).getByText("Edit"));
    fireEvent.change(within(purpose).getByLabelText("Purpose and functions"), { target: { value: "Detects smoke." } });
    fireEvent.click(within(purpose).getByText("Save"));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ info: expect.objectContaining({ description: "Detects smoke." }) }));
  });

  it("Methodology holds the settings, Sources the source reference", () => {
    view();
    fireEvent.click(screen.getByTestId("overview-view-methodology"));
    expect(screen.getByText("settings.title")).toBeTruthy();
    fireEvent.click(screen.getByTestId("overview-view-sources"));
    expect(screen.getByText("Project Source Reference")).toBeTruthy();
    expect(screen.queryByText("settings.title")).toBeNull();
  });

  it("0.22 item 5b: Methodology sets the language of the threat texts in the project info", () => {
    const onUpdate = view(vi.fn(), "P1", { ...data, info: { ...data.info, language: "de" } } as GeneralTabData);
    fireEvent.click(screen.getByTestId("overview-view-methodology"));
    const select = screen.getByLabelText("Language of the threat texts") as HTMLSelectElement;
    expect(select.value).toBe("de"); // the stored one, not the UI's (en)
    fireEvent.change(select, { target: { value: "en" } });
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ info: expect.objectContaining({ language: "en", name: "Smoke detector" }) }));
  });

  it("the last sub-tab is remembered per project", () => {
    view();
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    cleanup();
    view();
    expect(screen.getByTestId("overview-view-definition").getAttribute("aria-selected")).toBe("true");
    cleanup();
    view(vi.fn(), "P2");
    expect(screen.getByTestId("overview-view-project").getAttribute("aria-selected")).toBe("true");
  });

  it("A-2: a section gets its text, source and model links", () => {
    const onUpdate = view();
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    const card = screen.getByTestId("item-definition-boundary");
    fireEvent.click(within(card).getByText("Edit"));
    fireEvent.change(within(card).getByLabelText("Item boundary"), { target: { value: "Detector head and loop" } });
    fireEvent.change(within(card).getByLabelText("Source document (e.g. arc42)"), { target: { value: "arc42" } });
    fireEvent.change(within(card).getByLabelText("Section (e.g. §3 Context)"), { target: { value: "§3" } });
    const refs = within(card).getByTestId("item-definition-boundary-refs");
    fireEvent.mouseDown(refs);
    fireEvent.change(refs, { target: { value: "IF-1" } });
    fireEvent.click(screen.getByText("IF-1 Loop interface (Interface)"));
    fireEvent.click(within(card).getByText("Save"));
    const saved = onUpdate.mock.calls.at(-1)![0] as GeneralTabData;
    expect(saved.itemDefinition?.sections.boundary).toEqual({
      text: "Detector head and loop",
      source: { document: "arc42", section: "§3" },
      modelRefs: ["if1"],
    });
    expect(saved.info.description).toBe(data.info.description);
  });

  it("A-2: shows source and links; a link to a removed item is marked", () => {
    view(vi.fn(), "P1", {
      ...data,
      itemDefinition: {
        sections: { environment: { text: "Office buildings", source: { document: "arc42", section: "§7", version: "2.1" }, modelRefs: ["ee1", "gone"] } },
        functions: [],
        assumptions: [],
      },
    });
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    expect(screen.getByTestId("item-definition-environment-source").textContent).toContain("arc42 · §7 · v2.1");
    const chips = screen.getByTestId("item-definition-environment-refs-view").textContent;
    expect(chips).toContain("EE-1 Operator");
    expect(chips).toContain("removed (gone)");
  });

  it("A-2: functions with lifecycle phases and a function asset", () => {
    const onUpdate = view();
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    const card = screen.getByTestId("item-definition-functions");
    fireEvent.click(within(card).getByText("Edit"));
    fireEvent.click(within(card).getByTestId("item-function-add"));
    const row = within(card).getByTestId("item-function-0");
    fireEvent.change(within(row).getByLabelText("Function"), { target: { value: "Detect smoke" } });
    fireEvent.click(within(row).getByLabelText("maintenance"));
    fireEvent.mouseDown(within(row).getByLabelText("Function asset (optional)"));
    fireEvent.click(screen.getByText("FU-001 Detect smoke"));
    fireEvent.click(within(card).getByText("Save"));
    const saved = onUpdate.mock.calls.at(-1)![0] as GeneralTabData;
    expect(saved.itemDefinition?.functions).toEqual([
      expect.objectContaining({ name: "Detect smoke", lifecyclePhases: ["operation", "maintenance"], functionAssetId: "fu1" }),
    ]);
  });

  it("A-3: assumptions — add one, set status and owner", () => {
    const onUpdate = view();
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    const card = screen.getByTestId("item-definition-assumptions");
    fireEvent.click(within(card).getByText("Edit"));
    fireEvent.click(within(card).getByTestId("assumption-add"));
    const row = within(card).getByTestId("assumption-edit-ASM-01");
    fireEvent.change(within(row).getByLabelText("Assumption"), { target: { value: "Loop wiring is not accessible" } });
    fireEvent.change(within(row).getByLabelText("Status"), { target: { value: "confirmed" } });
    fireEvent.change(within(row).getByLabelText("Owner"), { target: { value: "JM" } });
    fireEvent.click(within(card).getByText("Save"));
    const saved = onUpdate.mock.calls.at(-1)![0] as GeneralTabData;
    expect(saved.itemDefinition?.assumptions).toEqual([
      expect.objectContaining({ displayId: "ASM-01", text: "Loop wiring is not accessible", status: "confirmed", owner: "JM" }),
    ]);
  });

  it("A-3: an invalid assumption shows the boundaries that rely on it", () => {
    render(
      <GeneralTab
        data={{
          ...data,
          itemDefinition: {
            sections: {},
            functions: [],
            assumptions: [{ id: "a1", displayId: "ASM-01", text: "Panel locked", status: "invalid" }],
          },
        }}
        phases={PHASES}
        progressPhaseIds={[0]}
        getStatusIcon={() => ""}
        getStatusColor={() => ""}
        onUpdate={vi.fn()}
        projectId="P9"
        assumptionUsage={{ a1: ["TB-1 Device"] }}
      />,
    );
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    const usage = screen.getByTestId("assumption-usage-ASM-01");
    expect(usage.textContent).toBe("used by TB-1 Device");
    expect(usage.className).toContain("text-red-700");
  });

  it("phase 3c: an assumption names the measures relying on it; shown read-only, unknown ones are a finding", () => {
    const onUpdate = vi.fn();
    const props = {
      phases: PHASES,
      progressPhaseIds: [0],
      getStatusIcon: () => "",
      getStatusColor: () => "",
      onUpdate,
      projectId: "P9",
      measureOptions: [{ id: "M-C-001", label: "M-C-001 Locked cabinet" }, { id: "M-T-001", label: "M-T-001 Integrity check" }],
    };
    const withAssumption = (mitigationIds?: string[]) => ({
      ...data,
      itemDefinition: { sections: {}, functions: [], assumptions: [{ id: "a1", displayId: "ASM-01", text: "Panel locked", status: "confirmed" as const, ...(mitigationIds ? { mitigationIds } : {}) }] },
    });
    const { unmount } = render(<GeneralTab data={withAssumption()} {...props} />);
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    const card = screen.getByTestId("item-definition-assumptions");
    fireEvent.click(within(card).getByText("Edit"));
    const select = within(card).getByTestId("assumption-measures-edit-ASM-01") as HTMLSelectElement;
    for (const o of Array.from(select.options)) o.selected = o.value === "M-C-001";
    fireEvent.change(select);
    fireEvent.click(within(card).getByText("Save"));
    expect((onUpdate.mock.calls.at(-1)![0] as GeneralTabData).itemDefinition?.assumptions[0].mitigationIds).toEqual(["M-C-001"]);
    unmount();
    render(<GeneralTab data={withAssumption(["M-C-001", "M-X-404"])} {...props} />);
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    expect(screen.getByTestId("assumption-measures-ASM-01").textContent).toContain("M-C-001, M-X-404");
    const codes = [...screen.getByTestId("item-definition-findings").querySelectorAll("li")].map((li) => li.getAttribute("data-code"));
    expect(codes).toContain("ITEM_ASSUMPTION_MEASURE_UNKNOWN");
  });

  it("A-4: under iso-21434 the missing sections are findings, counted on the Definition tab", () => {
    view(vi.fn(), "P1", { ...data, info: { ...data.info, tags: { ...data.info.tags, regulation: ["ISO/SAE 21434"] } } });
    expect(screen.getByTestId("overview-view-definition-badge").textContent).toBe("3");
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    const codes = [...screen.getByTestId("item-definition-findings").querySelectorAll("li")].map((li) => li.getAttribute("data-code"));
    expect(codes).toEqual(["ITEM_SECTION_MISSING", "ITEM_SECTION_MISSING", "ITEM_SECTION_MISSING"]);
  });

  it("A-4: without a preset nothing is mandatory — no badge, no findings", () => {
    view();
    expect(screen.queryByTestId("overview-view-definition-badge")).toBeNull();
    fireEvent.click(screen.getByTestId("overview-view-definition"));
    expect(screen.queryByTestId("item-definition-findings")).toBeNull();
  });

  it("A-4: Methodology shows the record read-only and leads to the Risk tab", () => {
    const onOpenRiskTab = vi.fn();
    render(
      <GeneralTab
        data={data}
        phases={PHASES}
        progressPhaseIds={[0]}
        getStatusIcon={() => ""}
        getStatusColor={() => ""}
        onUpdate={vi.fn()}
        projectId="P7"
        methodology={{
          presetNameKey: "ISO/SAE 21434",
          impactScale: "5-level",
          requiredImpactScale: "4-level",
          impactScaleConforms: false,
          impactCriteriaIds: ["safety", "financial"],
          impactAggregation: "max",
          likelihoodMethod: "iso-21434",
          feasibilityMethod: "attack-potential",
          likelihoodModel: "feasibility-only",
          treatmentOptions: ["Avoid", "Reduce", "Share", "Retain"],
          securityProperties: ["C", "I", "A"],
          riskMatrix: true,
          calcStamps: { risk: "iso-21434 · risk-1 · abc", path: "iso-21434 · feasibility-1 · def" },
          threatCatalog: { current: 2, stored: { "per-element": 1 } },
        }}
        onOpenRiskTab={onOpenRiskTab}
      />,
    );
    expect(screen.getByTestId("overview-view-methodology-badge").textContent).toBe("1");
    fireEvent.click(screen.getByTestId("overview-view-methodology"));
    const view_ = screen.getByTestId("methodology-view");
    expect(view_.textContent).toContain("Avoid · Reduce · Share · Retain");
    expect(view_.textContent).toContain("iso-21434 · risk-1 · abc");
    // catalogue divergence phase A: the version of the stored threats and the current one
    expect(view_.textContent).toContain("Per element v1 · Current v2");
    expect(screen.getByTestId("methodology-scale-warning")).toBeTruthy();
    fireEvent.click(screen.getByTestId("methodology-open-risk"));
    expect(onOpenRiskTab).toHaveBeenCalled();
    // The settings stay in this view.
    expect(screen.getByText("settings.title")).toBeTruthy();
  });

  it("Methodology names the base method and EN 50742 A when A adds AP and SRSL (0.20, rule sheet R1)", () => {
    render(
      <GeneralTab
        data={data}
        phases={PHASES}
        progressPhaseIds={[0]}
        getStatusIcon={() => ""}
        getStatusColor={() => ""}
        onUpdate={vi.fn()}
        projectId="P7"
        methodology={{
          presetNameKey: "ETSI TVRA",
          basisNameKeys: ["ETSI TVRA", "EN 50742 Approach A"],
          impactScale: "5-level",
          impactScaleConforms: true,
          impactCriteriaIds: ["safety"],
          impactAggregation: "max",
          likelihoodMethod: "etsi-tvra",
          feasibilityMethod: "attack-potential",
          likelihoodModel: "feasibility-only",
          treatmentOptions: ["Reduce"],
          securityProperties: ["C"],
          riskMatrix: false,
          threatCatalog: { current: 2, stored: {} },
        }}
        onOpenRiskTab={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("overview-view-methodology"));
    expect(screen.getByTestId("methodology-view").textContent).toContain("ETSI TVRA + EN 50742 Approach A");
  });
});
