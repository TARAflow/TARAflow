// src/tests/component/risk-mitigation-status-dialog.browse.test.tsx
//
// 0.21 item 30 (user 2026-11-27): the open-work findings open the
// implementation dialog on their risks — previous / next in the finding's
// order, each risk on its first open mitigation (status field) or its first
// done without evidence (evidence field). Browsing saves a changed risk first
// and changes only the risk shown; a risk without a change is not saved.
import React, { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RiskMitigationStatusDialog, type ImplementationFocus } from "features/risks/components/risk-mitigation-status-dialog";
import type { Risk } from "features/risks/models/risk-assessment-types";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (k: string, o?: { defaultValue?: string } & Record<string, unknown>) =>
      (o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(o?.[n] ?? "")),
    i18n: { language: "en" },
  }),
}));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const risk = (id: string, selectedMitigations: Any[]): Risk =>
  ({
    id,
    threatId: `${id}-t`,
    threatDisplayId: id.toUpperCase(),
    threatDescription: `threat of ${id}`,
    attackDescription: "",
    selectedMitigations,
    proposedMitigations: selectedMitigations.map((m: Any) => ({ id: m.id, text: `text ${m.id}` })),
  }) as Any;

const RISKS = [
  risk("r1", [
    { id: "M-1", status: "implemented", evidenceNote: "test 1" },
    { id: "M-2", status: "open" },
  ]),
  risk("r2", [
    { id: "M-3", status: "verified" },
    { id: "M-4", status: "implemented" },
  ]),
  risk("r3", [{ id: "M-5", status: "in_review" }]),
];

/** The tab's part: the risks as they are now, updated by a save. */
function Harness({ focus, onSave }: { focus?: ImplementationFocus; onSave: (id: string, u: Partial<Risk>) => void }) {
  const [risks, setRisks] = useState(RISKS);
  return (
    <RiskMitigationStatusDialog
      open
      risks={risks}
      initialIndex={0}
      focus={focus}
      onSave={(id, u) => {
        onSave(id, u);
        setRisks((prev) => prev.map((r) => (r.id === id ? { ...r, ...u } : r)));
      }}
      onClose={() => {}}
    />
  );
}

const flush = () => act(() => new Promise((r) => setTimeout(r, 10)));
const target = () => document.querySelector<HTMLElement>('[data-focus-target="true"]');

describe("implementation dialog — browsing a finding's risks (0.21 item 30)", () => {
  it("opens on the first risk, the first open mitigation marked and its status focused", async () => {
    render(<Harness focus="firstOpen" onSave={vi.fn()} />);
    expect(screen.getByTestId("implementation-position").textContent).toBe("1/3");
    expect(screen.getByText("R1", { exact: false })).toBeTruthy();
    await flush();
    expect(target()?.textContent).toContain("M-2");
    expect(document.activeElement).toBe(within(target()!).getByRole("combobox"));
  });

  it("next / previous change only the risk; an unchanged risk is not saved", async () => {
    const onSave = vi.fn();
    render(<Harness focus="firstOpen" onSave={onSave} />);
    fireEvent.click(screen.getByTestId("implementation-next"));
    expect(screen.getByTestId("implementation-position").textContent).toBe("2/3");
    expect(screen.getByText("R2", { exact: false })).toBeTruthy();
    expect(screen.getByTestId("implementation-next")).not.toBeDisabled();
    fireEvent.click(screen.getByTestId("implementation-next"));
    expect(screen.getByTestId("implementation-position").textContent).toBe("3/3");
    expect(screen.getByTestId("implementation-next")).toBeDisabled();
    fireEvent.click(screen.getByTestId("implementation-prev"));
    expect(screen.getByTestId("implementation-position").textContent).toBe("2/3");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("a change is saved before browsing on, and is there when browsing back", async () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    const evidence = screen.getAllByTestId("status-evidence")[1]!;
    fireEvent.change(evidence, { target: { value: "commit abc" } });
    fireEvent.click(screen.getByTestId("implementation-next"));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]![0]).toBe("r1");
    expect(onSave.mock.calls[0]![1].selectedMitigations[1]).toMatchObject({ id: "M-2", evidenceNote: "commit abc" });
    // r2 shows its own values
    expect((screen.getAllByTestId("status-evidence")[1] as HTMLTextAreaElement).value).toBe("");
    fireEvent.click(screen.getByTestId("implementation-prev"));
    expect((screen.getAllByTestId("status-evidence")[1] as HTMLTextAreaElement).value).toBe("commit abc");
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("without evidence: each risk on its first mitigation done without ticket, evidence or reference", async () => {
    render(<Harness focus="firstWithoutEvidence" onSave={vi.fn()} />);
    await flush();
    // r1: M-1 has evidence — no target on it (M-2 is open, not done)
    expect(target()).toBeNull();
    fireEvent.click(screen.getByTestId("implementation-next"));
    await waitFor(() => expect(target()?.textContent).toContain("M-3"));
    await flush();
    expect(document.activeElement).toBe(within(target()!).getByTestId("status-evidence"));
    fireEvent.click(screen.getByTestId("implementation-next"));
    // in review counts as done for the evidence rule
    await waitFor(() => expect(target()?.textContent).toContain("M-5"));
  });

  it("one risk (the table's chip): no browsing", () => {
    render(<RiskMitigationStatusDialog open risk={RISKS[0]!} onSave={vi.fn()} onClose={() => {}} />);
    expect(screen.queryByTestId("implementation-position")).toBeNull();
    expect(target()).toBeNull();
  });
});
