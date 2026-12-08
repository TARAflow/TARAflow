// src/tests/component/threat-dialog.proposal-dismissal.test.tsx
//
// proposed-mitigation-dismissal-design.md §4, step 3 (FR-D4): in the threat
// dialog a catalogue proposal is marked "Not applicable" with a reason
// (✓ / ✗ as for the threat texts), moves to a collapsed group with its
// reason, can be restored and its reason edited in place (D3); a proposal
// the DFD reports as implemented gets a hint; custom entries, project
// mitigations and the entries of a manual threat cannot be dismissed (D-M3).
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThreatEvalDialog } from "features/threats/components/shared/threat-dialog";
import { createEmptyThreat, type Threat } from "features/threats/models/threat-types";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string } & Record<string, unknown>) =>
      (options?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(options?.[n] ?? "")),
    i18n: { language: "en" },
  }),
}));
Element.prototype.scrollIntoView = vi.fn();
afterEach(cleanup);

const base: Threat = {
  ...createEmptyThreat("t1", "T", null, "Zone", "Z"),
  source: "generated:properties",
  displayId: "P1-T-1",
  threatDescription: "Threat",
  attackDescription: "Attack",
  linkedElement: { elementId: "p1", displayId: "P-1", elementName: "MyProcess", elementType: "Process" },
  proposedMitigations: [
    { id: "M-T-001" },
    { id: "M-C-001" }, // project mitigation
    { notes: "my own mitigation" }, // custom
    { id: "M-I-006", alreadyImplemented: true, implementedByProperty: "x", implementedByValue: "y" },
  ],
  proposedVerifications: [{ id: "V-T-001" }],
};

function open(threat: Threat = base, extra: Record<string, unknown> = {}) {
  const onSave = vi.fn();
  render(
    <ThreatEvalDialog
      open
      threats={[threat]}
      initialIndex={0}
      configuration={{} as never}
      onSave={onSave}
      onClose={vi.fn()}
      {...extra}
    />,
  );
  return onSave;
}

const saved = (onSave: ReturnType<typeof vi.fn>) => {
  fireEvent.click(screen.getByTestId("threat-dialog-ok"));
  expect(onSave).toHaveBeenCalledTimes(1);
  return onSave.mock.calls[0][1] as Partial<Threat>;
};

function dismiss(id: string, reason: string) {
  fireEvent.click(screen.getByTestId(`dismiss-${id}`));
  fireEvent.change(screen.getByTestId(`dismiss-reason-${id}`), { target: { value: reason } });
  fireEvent.click(screen.getByTestId(`dismiss-apply-${id}`));
}

describe("threat dialog — Not applicable (FR-D4)", () => {
  it("offered on catalogue proposals only, not on project mitigations or custom entries", () => {
    open();
    expect(screen.getByTestId("dismiss-M-T-001")).toBeTruthy();
    expect(screen.getByTestId("dismiss-M-I-006")).toBeTruthy();
    expect(screen.getByTestId("dismiss-V-T-001")).toBeTruthy();
    expect(screen.queryByTestId("dismiss-M-C-001")).toBeNull();
    expect(screen.getAllByTestId(/^dismiss-[MV]-/)).toHaveLength(3);
  });

  it("✓ needs a reason; ✗ leaves the proposal as it was", () => {
    const onSave = open();
    fireEvent.click(screen.getByTestId("dismiss-M-T-001"));
    const apply = screen.getByTestId("dismiss-apply-M-T-001");
    expect(apply).toBeDisabled();
    fireEvent.change(screen.getByTestId("dismiss-reason-M-T-001"), { target: { value: "   " } });
    expect(apply).toBeDisabled();
    fireEvent.click(screen.getByTestId("dismiss-cancel-M-T-001"));
    expect(screen.queryByTestId("dismiss-editor-M-T-001")).toBeNull();
    expect(screen.getByTestId("dismiss-M-T-001")).toBeTruthy();
    expect(saved(onSave).proposedMitigations).toEqual(base.proposedMitigations);
  });

  it("dismissed: leaves the list for a collapsed group with its reason; saved with reason and time", () => {
    const onSave = open();
    dismiss("M-T-001", "  OAuth only, no local password  ");
    expect(screen.queryByTestId("dismiss-M-T-001")).toBeNull();
    const toggle = screen.getByTestId("dismissed-mitigations-toggle");
    expect(toggle).toHaveTextContent("Not applicable (1)");
    expect(screen.queryByTestId("dismissed-M-T-001")).toBeNull(); // collapsed
    fireEvent.click(toggle);
    expect(screen.getByTestId("dismissed-reason-M-T-001")).toHaveTextContent("OAuth only, no local password");
    const updates = saved(onSave);
    const m = updates.proposedMitigations!;
    expect(m[0].dismissed?.reason).toBe("OAuth only, no local password");
    expect(Number.isNaN(Date.parse(m[0].dismissed!.at))).toBe(false);
    expect(m.slice(1).every((d) => !("dismissed" in d))).toBe(true);
    expect(updates.proposedVerifications).toEqual(base.proposedVerifications);
  });

  it("restore removes the marker and nothing else (D-M6)", () => {
    const threat: Threat = {
      ...base,
      proposedMitigations: [{ id: "M-T-001", notes: "kept", dismissed: { reason: "old", at: "2026-12-01T00:00:00.000Z" } }],
    };
    const onSave = open(threat);
    fireEvent.click(screen.getByTestId("dismissed-mitigations-toggle"));
    fireEvent.click(screen.getByTestId("restore-M-T-001"));
    expect(screen.queryByTestId("dismissed-mitigations")).toBeNull();
    expect(screen.getByTestId("dismiss-M-T-001")).toBeTruthy();
    expect(saved(onSave).proposedMitigations).toEqual([{ id: "M-T-001", notes: "kept" }]);
  });

  it("the reason is edited in place: new reason, new time (D3)", () => {
    const threat: Threat = {
      ...base,
      proposedMitigations: [{ id: "M-T-001", dismissed: { reason: "old", at: "2026-12-01T00:00:00.000Z" } }],
    };
    const onSave = open(threat);
    fireEvent.click(screen.getByTestId("dismissed-mitigations-toggle"));
    fireEvent.click(screen.getByTestId("dismissed-edit-M-T-001"));
    const input = screen.getByTestId("dismiss-reason-M-T-001") as HTMLTextAreaElement;
    expect(input.value).toBe("old");
    fireEvent.change(input, { target: { value: "new reason" } });
    fireEvent.click(screen.getByTestId("dismiss-apply-M-T-001"));
    const d = saved(onSave).proposedMitigations![0].dismissed!;
    expect(d.reason).toBe("new reason");
    expect(d.at).not.toBe("2026-12-01T00:00:00.000Z");
  });

  it("a proposal the DFD reports as implemented gets a hint, and can still be dismissed", () => {
    const onSave = open();
    fireEvent.click(screen.getByTestId("dismiss-M-I-006"));
    expect(screen.getByTestId("dismiss-implemented-M-I-006")).toBeTruthy();
    fireEvent.change(screen.getByTestId("dismiss-reason-M-I-006"), { target: { value: "tokens only" } });
    fireEvent.click(screen.getByTestId("dismiss-apply-M-I-006"));
    const m = saved(onSave).proposedMitigations![3];
    expect(m).toMatchObject({ id: "M-I-006", alreadyImplemented: true, dismissed: { reason: "tokens only" } });
    // no hint where the DFD says nothing
    cleanup();
    open();
    fireEvent.click(screen.getByTestId("dismiss-M-T-001"));
    expect(screen.queryByTestId("dismiss-implemented-M-T-001")).toBeNull();
  });

  it("verifications as well", () => {
    const onSave = open();
    dismiss("V-T-001", "covered by the supplier's test report");
    expect(screen.getByTestId("dismissed-verifications-toggle")).toHaveTextContent("Not applicable (1)");
    expect(saved(onSave).proposedVerifications![0].dismissed?.reason).toBe("covered by the supplier's test report");
  });

  it("the footer is locked while a reason is open; one reason field at a time", () => {
    open();
    const ok = screen.getByTestId("threat-dialog-ok");
    fireEvent.click(screen.getByTestId("dismiss-M-T-001"));
    expect(ok).toBeDisabled();
    expect(screen.getByTestId("dismiss-V-T-001")).toBeDisabled();
    fireEvent.click(screen.getByTestId("dismiss-cancel-M-T-001"));
    expect(ok).not.toBeDisabled();
  });

  it("a manual threat's catalogue entries are removed, not dismissed", () => {
    open({ ...base, source: "manual" });
    expect(screen.queryAllByTestId(/^dismiss-[MV]-/)).toHaveLength(0);
  });

  it("read-only (imported threat): the group shows the reason, no restore or edit", () => {
    const threat: Threat = {
      ...base,
      proposedMitigations: [{ id: "M-T-001", dismissed: { reason: "component says no", at: "2026-12-01T00:00:00.000Z" } }],
    };
    open(threat, { readOnly: true });
    expect(screen.queryAllByTestId(/^dismiss-[MV]-/)).toHaveLength(0);
    fireEvent.click(screen.getByTestId("dismissed-mitigations-toggle"));
    const entry = screen.getByTestId("dismissed-M-T-001");
    expect(within(entry).getByText(/component says no/)).toBeTruthy();
    expect(screen.queryByTestId("restore-M-T-001")).toBeNull();
    expect(screen.queryByTestId("dismissed-edit-M-T-001")).toBeNull();
  });
});
