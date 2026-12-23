// src/tests/component/dfd-notification-panel.closed-loop.test.tsx
//
// Closed-loop review CL-2 (decision 1): an unmet SHOULD of a mitigation that is
// only planned is information, not a warning, and offers no Apply (CL-6); marked done and the DFD
// disagrees → warning (missing) or error (other value); applied then reverted
// → drift. One row per SHOULD (the security + conflict duplicate is gone).
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "i18n/services/i18n";
import { DFDNotificationsPanel } from "features/dfd/components/dfd-notification-panel";
import { deriveControlInstances } from "app/hooks/use-control-instance-derivation";
import { computeSecurityDrifts } from "app/hooks/use-security-drift";
import { getAllMitigations } from "features/threats/services/threat-catalog-service";
import { applyControlSuggestionUpdate } from "features/dfd/services/apply-control-suggestion";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, o?: { defaultValue?: string } & Record<string, unknown>) =>
      (o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(o?.[n] ?? "")),
    i18n: { language: "en" },
  }),
}));

afterEach(cleanup);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

// M-T-FSAFE-001: Process failSafeOutputState = fixed_value
const element = (id: string, failSafeOutputState: string, extra: Any = {}) => ({
  id,
  displayId: id.toUpperCase(),
  name: `Process ${id}`,
  description: `Process ${id} of the test model`,
  type: "Process",
  properties: { failSafeOutputState, ...extra },
});
const elements: Any[] = [
  element("p1", "not_defined"), // planned
  element("p2", "not_defined"), // marked implemented, missing
  element("p3", "dynamic"), // marked implemented, other value
  element("p4", "dynamic", {
    // applied, then reverted
    securityControlOwnership: [{ property: "failSafeOutputState", value: "fixed_value", setBy: "apply_suggestion", setAt: "x" }],
  }),
];
const threats: Any = {
  perElementTables: [{ threats: elements.map((e) => ({ id: `t-${e.id}`, linkedElement: { elementId: e.id, elementType: "Process" } })) }],
  perInteractionTables: [],
};
const status = { p1: "open", p2: "implemented", p3: "verified", p4: "in_progress" } as Record<string, string>;
const risks: Any = {
  risks: elements.map((e) => ({
    id: `r-${e.id}`,
    threatId: `t-${e.id}`,
    treatment: "reduce",
    selectedMitigations: [{ id: "M-T-FSAFE-001", status: status[e.id] }],
  })),
};
const dfd: Any = { elements, connections: [] };

const renderPanel = () => {
  const instances = deriveControlInstances(threats, risks, dfd, getAllMitigations());
  render(
    <DFDNotificationsPanel
      controlInstances={instances}
      securityDrifts={computeSecurityDrifts(instances, dfd)}
      elements={elements}
      connections={[]}
      onApply={() => {}}
    />,
  );
  return instances;
};

describe("DFD notification panel — closed loop by mitigation status", () => {
  it("planned is not a warning but listed: All shows planned, done-but-missing, conflict and drift, one row each", () => {
    const instances = renderPanel();
    expect(instances.map((i) => [i.elementId, i.planned])).toEqual([
      ["p1", true],
      ["p2", false],
      ["p3", false],
      ["p4", true],
    ]);
    // the count is what All lists (user 2026-12-23: "All (0)" with 40 rows)
    expect(screen.getByText("4 notification(s)")).toBeTruthy();
    // planned listed under All too (user 2026-12-23)
    for (const id of ["P1", "P2", "P3", "P4"]) expect(screen.getAllByText(id)).toHaveLength(1);
    expect(screen.getByText("1 planned")).toBeTruthy();
  });

  it("the planned chip shows the planned SHOULD, without Apply (the DFD shows the system as it is — user 2026-10-30)", () => {
    renderPanel();
    fireEvent.click(screen.getByTestId("dfd-notification-planned-toggle"));
    expect(screen.getAllByText("P1")).toHaveLength(1);
    expect(screen.getByText("planned")).toBeTruthy();
    expect(screen.queryByText("P2")).toBeNull();
    expect(screen.queryByText("Apply")).toBeNull();
  });

  it("planned stays out of Notes and Apply: Notes are the validation's infos, the planned chip shows planned only (user 2026-12-23)", () => {
    const instances = deriveControlInstances(threats, risks, dfd, getAllMitigations());
    const undescribed = { ...elements[1], id: "p9", displayId: "P9", description: undefined };
    render(
      <DFDNotificationsPanel
        controlInstances={instances}
        securityDrifts={computeSecurityDrifts(instances, dfd)}
        elements={[...elements, undescribed]}
        connections={[]}
        onApply={() => {}}
      />,
    );
    // All lists the note too, and counts it (user 2026-12-24: "All 40" next to a note)
    expect(screen.getByText("5 notification(s)")).toBeTruthy();
    expect(screen.getByText("P9")).toBeTruthy();
    fireEvent.click(screen.getByTestId("dfd-notification-info-toggle"));
    expect(screen.getByText("P9")).toBeTruthy();
    expect(screen.queryByText("P1")).toBeNull(); // planned, not a note
    fireEvent.click(screen.getByTestId("dfd-notification-planned-toggle"));
    expect(screen.getAllByText("P1")).toHaveLength(1);
    expect(screen.queryByText("P9")).toBeNull();
    expect(screen.queryByText("P2")).toBeNull();
  });

  it("only planned rows: the filter names Planned when the chip is on, an empty Apply is not offered (user 2026-12-24)", () => {
    const allOpen: Any = { risks: risks.risks.map((r: Any) => ({ ...r, selectedMitigations: [{ id: "M-T-FSAFE-001", status: "open" }] })) };
    const instances = deriveControlInstances(threats, allOpen, dfd, getAllMitigations());
    render(
      <DFDNotificationsPanel
        controlInstances={instances}
        securityDrifts={computeSecurityDrifts(instances, dfd)}
        elements={elements}
        connections={[]}
        onApply={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId("dfd-notification-planned-toggle"));
    const select = screen.getByRole("combobox");
    expect(select.textContent).toMatch(/Planned \(\d+\)/);
    fireEvent.mouseDown(select);
    expect(screen.queryByRole("option", { name: /Apply/ })).toBeNull();
    expect(screen.getByRole("option", { name: /Planned \(\d+\)/ })).toBeTruthy();
  });

  it("a mitigation marked done but missing in the DFD offers Apply", () => {
    renderPanel();
    expect(screen.getAllByText("Apply").length).toBeGreaterThan(0);
  });

  it("applied, then reverted (drift): Apply restores the value for a done mitigation, not for a planned one (test plan C4)", () => {
    const owned = { securityControlOwnership: [{ property: "failSafeOutputState", value: "fixed_value", setBy: "apply_suggestion", setAt: "x" }] };
    const els: Any[] = [element("d1", "not_defined", owned), element("d2", "not_defined", owned)];
    const thr: Any = { perElementTables: [{ threats: els.map((e) => ({ id: `t-${e.id}`, linkedElement: { elementId: e.id, elementType: "Process" } })) }], perInteractionTables: [] };
    const rsk: Any = {
      risks: [
        { id: "r-d1", threatId: "t-d1", treatment: "reduce", selectedMitigations: [{ id: "M-T-FSAFE-001", status: "implemented" }] },
        { id: "r-d2", threatId: "t-d2", treatment: "reduce", selectedMitigations: [{ id: "M-T-FSAFE-001", status: "open" }] },
      ],
    };
    const d: Any = { elements: els, connections: [] };
    const instances = deriveControlInstances(thr, rsk, d, getAllMitigations());
    const drifts = computeSecurityDrifts(instances, d);
    expect(drifts.map((x) => x.status)).toEqual(["drift", "drift"]);
    const onApply = vi.fn();
    const onSelectCell = vi.fn();
    render(
      <DFDNotificationsPanel controlInstances={instances} securityDrifts={drifts} elements={els} connections={[]} onApply={onApply} onSelectCell={onSelectCell} />,
    );
    expect(screen.getAllByText("Drift")).toHaveLength(2);
    const buttons = screen.queryAllByTestId("dfd-drift-apply");
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(onApply).toHaveBeenCalledWith("d1", "failSafeOutputState", "fixed_value", false, "M-T-FSAFE-001", "r-d1");
    // Apply does not also select; a click on the row selects the element (user 2026-10-30)
    expect(onSelectCell).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByTestId("dfd-drift-row")[1]);
    expect(onSelectCell).toHaveBeenCalledWith("d2");
  });

  it("Apply on the drift restores the value: aligned again", () => {
    const el: Any = element("d1", "not_defined", {
      securityControlOwnership: [{ property: "failSafeOutputState", value: "fixed_value", setBy: "apply_suggestion", setAt: "x" }],
    });
    const thr: Any = { perElementTables: [{ threats: [{ id: "t-d1", linkedElement: { elementId: "d1", elementType: "Process" } }] }], perInteractionTables: [] };
    const rsk: Any = { risks: [{ id: "r-d1", threatId: "t-d1", treatment: "reduce", selectedMitigations: [{ id: "M-T-FSAFE-001", status: "implemented" }] }] };
    const applied = { ...el, properties: applyControlSuggestionUpdate(el.properties, "failSafeOutputState", "fixed_value", { mitigationId: "M-T-FSAFE-001", riskId: "r-d1", at: "y" }).properties };
    const d: Any = { elements: [applied], connections: [] };
    const instances = deriveControlInstances(thr, rsk, d, getAllMitigations());
    expect(computeSecurityDrifts(instances, d).map((x) => x.status)).toEqual(["aligned"]);
  });
});
