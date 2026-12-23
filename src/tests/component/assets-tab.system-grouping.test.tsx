// src/tests/component/assets-tab.system-grouping.test.tsx
//
// Asset tab grouped by system asset (asset-tab-system-grouping-design.md,
// G1 (a), G3, G4, G6): the switch "by diagram / by system" in the table
// toolbar, the sections of systemGroupsOf, indented rows in hierarchy order,
// the shared mark, the filter cutting rows without moving them, the setting
// kept per project for the session, never written to the file.

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSET_GROUPING_STORAGE_KEY, AssetsTab, resetAssetTabViewMemory } from "features/assets/components/assets-tab";
import { DEFAULT_ASSET_CONFIGURATION } from "features/assets/models/asset-types";
import { SAFETY_CRITERION_ID } from "features/assets/models/asset-impact-types";
import type { Asset, AssetProjectData } from "features/assets/models/asset-types";
import { TOP_LEVEL_GROUP, type A2ARelation, type A2ARelationType, type DfdTableGroups } from "shared";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string } & Record<string, unknown>) => {
      const base = options?.defaultValue ?? key;
      return base.replace(/\{\{(\w+)\}\}/g, (_m, n: string) =>
        options && n in options ? String(options[n]) : `{{${n}}}`,
      );
    },
    i18n: { language: "en" },
  }),
}));

afterEach(cleanup);
beforeEach(() => resetAssetTabViewMemory());

const link = (elementId: string) => ({ elementId, elementType: "Process", elementName: elementId, displayId: elementId });
const CRITERION = DEFAULT_ASSET_CONFIGURATION.impactCriteria[0].id;
const asset = (id: string, name: string, assetGroup: string, impact = 0): Asset =>
  ({
    id,
    displayId: id.toUpperCase(),
    name,
    assetGroup,
    overallImpact: impact,
    properties: {},
    impactRatings: impact > 0 ? [{ criterionId: CRITERION, value: impact }] : [],
    linkedDFDElements: [link("p1")],
    securityGoals: [],
  }) as unknown as Asset;

const ASSETS = [
  asset("sy-001", "Controller", "system"),
  asset("sy-002", "Sensor head", "system"),
  asset("fu-001", "Alarm signalling", "function"),
  asset("da-001", "Alarm configuration", "data"),
  asset("da-002", "Calibration", "data", 4),
  asset("da-003", "Audit log", "data"),
  asset("ph-001", "Housing", "physical"),
];

let n = 0;
const rel = (s: string, relationType: A2ARelationType, t: string): A2ARelation => ({
  id: `r${++n}`,
  sourceAssetId: s,
  targetAssetId: t,
  relationType,
});
const RELATIONS = [
  rel("sy-001", "implements", "fu-001"),
  rel("da-001", "held_by", "sy-001"),
  rel("da-002", "held_by", "sy-001"),
  rel("da-002", "held_by", "sy-002"),
  rel("da-003", "required_by", "fu-001"), // use alone does not assign
];

const GROUPS: DfdTableGroups = {
  groups: [{ key: TOP_LEVEL_GROUP, label: "" }],
  elementGroup: { p1: TOP_LEVEL_GROUP },
  flowGroups: {},
};

// null = classic DFD (undefined would take the default)
const project = (id = "p-1", groups: DfdTableGroups | null = GROUPS): AssetProjectData => ({
  id,
  name: "Test",
  assets: {
    // with the safety criterion the table shows the aggregated impact
    // column and sorts by it by default
    configuration: {
      ...DEFAULT_ASSET_CONFIGURATION,
      impactCriteria: [
        ...DEFAULT_ASSET_CONFIGURATION.impactCriteria,
        { ...DEFAULT_ASSET_CONFIGURATION.impactCriteria[0], id: SAFETY_CRITERION_ID },
      ],
    },
    assets: ASSETS,
    relations: RELATIONS,
    lastModified: "",
  },
  phaseStatus: {} as AssetProjectData["phaseStatus"],
  lastModified: "",
  dfdTableGroups: groups ?? undefined,
});

function renderTab(p = project(), onUpdate = vi.fn()) {
  return render(
    <div style={{ width: 1800, height: 900 }}>
      <AssetsTab project={p} onUpdate={onUpdate} />
    </div>,
  );
}

const section = (key: string) => screen.getByTestId(`asset-group-${key}`);
const sectionKeys = () =>
  screen
    .getAllByTestId(/^asset-group-(system|shared|instance|not_assigned|group|__top)/)
    .map((el) => el.getAttribute("data-testid")!.replace("asset-group-", ""));
const toSystem = () => fireEvent.click(screen.getByTestId("asset-grouping-system"));

describe("Asset tab — grouping by system", () => {
  it("offers the switch, by diagram by default", () => {
    renderTab();
    const diagram = screen.getByTestId("asset-grouping-diagram");
    expect(diagram).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("asset-grouping-system")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId(`asset-group-${TOP_LEVEL_GROUP}`)).toBeTruthy();
    expect(
      screen
        .getByTestId(`asset-group-${TOP_LEVEL_GROUP}`)
        .querySelector("[role='columnheader'][data-field='aggregatedImpact']")
        ?.getAttribute("aria-sort"),
    ).toBe("descending");
  });

  it("by system: systems, Shared, Not assigned, the other groups", () => {
    renderTab();
    toSystem();
    expect(sectionKeys()).toEqual([
      "system:sy-001",
      "system:sy-002",
      "shared",
      "not_assigned",
      "group:physical",
    ]);
    expect(within(section("system:sy-001")).getByText("SY-001 · Controller")).toBeTruthy();
    // data a function only uses stays out of the system (no guessing)
    expect(within(section("not_assigned")).getByText("Audit log")).toBeTruthy();
    expect(within(section("system:sy-001")).queryByText("Audit log")).toBeNull();
  });

  it("rows in hierarchy order and indented; shared rows marked", () => {
    renderTab();
    toSystem();
    const sys = section("system:sy-001");
    const names = within(sys)
      .getAllByRole("row")
      .slice(1)
      .map((row) => row.querySelector("[data-field='name']")?.textContent ?? "");
    expect(names.map((x) => x.replace(/shared$/, ""))).toEqual([
      "Controller",
      "Alarm signalling",
      "Alarm configuration",
      "Calibration",
    ]);
    // no initial sort by system (by diagram: aggregated impact, descending)
    const sortOf = (el: HTMLElement) =>
      el.querySelector("[role='columnheader'][data-field='aggregatedImpact']")?.getAttribute("aria-sort");
    expect(sortOf(sys)).not.toBe("descending");
    expect(within(sys).getAllByTestId("asset-row-depth-0")).toHaveLength(1);
    expect(within(sys).getAllByTestId("asset-row-depth-1")).toHaveLength(3);
    expect(within(sys).getAllByTestId("asset-row-shared")).toHaveLength(1);
    expect(within(section("shared")).getByText("Calibration")).toBeTruthy();
  });

  it("a filter cuts rows but never moves an asset to another section", () => {
    renderTab();
    toSystem();
    fireEvent.mouseDown(screen.getByTestId("asset-type-filter-select"));
    for (const type of ["system", "function", "physical"]) fireEvent.click(screen.getByTestId(`asset-type-filter-${type}`));
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(sectionKeys()).toEqual(["system:sy-001", "system:sy-002", "shared", "not_assigned"]);
    expect(within(section("system:sy-001")).getByText("Alarm configuration")).toBeTruthy();
    expect(within(section("system:sy-001")).queryByText("Controller")).toBeNull();
  });

  it("works for a classic DFD too", () => {
    renderTab(project("p-1", null));
    expect(screen.queryByTestId(/^asset-group-(system|__top)/)).toBeNull();
    toSystem();
    expect(sectionKeys()[0]).toBe("system:sy-001");
  });

  // G6 in three tests, not one: four renders of the tab in one test ran past
  // the 5 s default timeout on the CI runners (Linux and Windows, 2026-12-10).
  it("remembered per viewer (G6): stored in the browser on change, kept on remount; never in the file", () => {
    const onUpdate = vi.fn();
    const first = renderTab(project(), onUpdate);
    toSystem();
    expect(localStorage.getItem(ASSET_GROUPING_STORAGE_KEY)).toBe("system");
    first.unmount();
    renderTab();
    expect(screen.getByTestId("asset-grouping-system")).toHaveAttribute("aria-pressed", "true");
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("remembered per viewer (G6): another project starts with the viewer's choice", () => {
    localStorage.setItem(ASSET_GROUPING_STORAGE_KEY, "system");
    renderTab(project("p-2"));
    expect(screen.getByTestId("asset-grouping-system")).toHaveAttribute("aria-pressed", "true");
  });

  it("remembered per viewer (G6): the next session — in-memory views gone, the browser storage is not", () => {
    renderTab(project());
    toSystem();
    cleanup();
    const stored = localStorage.getItem(ASSET_GROUPING_STORAGE_KEY);
    resetAssetTabViewMemory(); // also clears the key — the storage of the next session is restored below
    expect(localStorage.getItem(ASSET_GROUPING_STORAGE_KEY)).toBeNull();
    localStorage.setItem(ASSET_GROUPING_STORAGE_KEY, stored!);
    renderTab(project("p-3"));
    expect(screen.getByTestId("asset-grouping-system")).toHaveAttribute("aria-pressed", "true");
  });

  it("an unknown stored value falls back to by diagram", () => {
    localStorage.setItem(ASSET_GROUPING_STORAGE_KEY, "by-moon-phase");
    renderTab();
    expect(screen.getByTestId("asset-grouping-diagram")).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Asset tab — grouping by system, 'Show in table'", () => {
  it("opens the section of the asset the analyst closed", () => {
    const view = (highlight: { assetId: string } | null) => (
      <div style={{ width: 1800, height: 900 }}>
        <AssetsTab project={project()} onUpdate={() => {}} tableHighlightRequest={highlight} />
      </div>
    );
    const { rerender } = render(view(null));
    toSystem();
    const summary = () => within(section("system:sy-001")).getAllByRole("button")[0];
    fireEvent.click(summary());
    expect(summary()).toHaveAttribute("aria-expanded", "false");
    rerender(view({ assetId: "da-001" }));
    expect(summary()).toHaveAttribute("aria-expanded", "true");
  });
});
