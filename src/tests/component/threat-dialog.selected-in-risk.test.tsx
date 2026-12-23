// Manual test 0.21, B4 (user decision 2026-12-20): a measure selected on the
// threat's risk — whatever its status — is being worked on, so it cannot be
// marked "Not applicable" in the threat dialog. The tooltip names the risk,
// the status and the ticket; deselecting it in the risk frees it again.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThreatEvalDialog } from "features/threats/components/shared/threat-dialog";
import { createEmptyThreat, type Threat, type ThreatRiskAttachment } from "features/threats/models/threat-types";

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

const threat: Threat = {
  ...createEmptyThreat("p1", "T", null, "Controller", "P-1"),
  source: "generated:properties",
  displayId: "P-1-T-1",
  threatDescription: "tampering",
  proposedMitigations: [{ id: "M-T-001" }, { id: "M-T-002" }, { id: "M-T-003" }],
};

const attachments = (selected: ThreatRiskAttachment["selectedMitigations"]): Record<string, ThreatRiskAttachment> => ({
  [threat.id]: { mitigationCount: Object.keys(selected ?? {}).length, riskLabel: "R-P-1-T-1", selectedMitigations: selected },
});

const renderDialog = (riskAttachments?: Record<string, ThreatRiskAttachment>) =>
  render(
    <ThreatEvalDialog
      open
      threats={[threat]}
      initialIndex={0}
      configuration={{} as never}
      onSave={vi.fn()}
      onClose={vi.fn()}
      {...(riskAttachments ? { riskAttachments } : {})}
    />,
  );

const dismiss = (id: string) => screen.getByTestId(`dismiss-${id}`) as HTMLButtonElement;

describe("threat dialog: measures selected in the risk", () => {
  it("blocks Not applicable for selected measures, with risk, status and ticket in the tooltip", async () => {
    renderDialog(
      attachments({
        "M-T-001": { status: "implemented", ticketId: "SCRUM-42" },
        "M-T-002": { status: "open" },
      }),
    );
    expect(dismiss("M-T-001").disabled).toBe(true);
    expect(dismiss("M-T-002").disabled).toBe(true);
    expect(dismiss("M-T-003").disabled).toBe(false);
    fireEvent.mouseOver(dismiss("M-T-001").parentElement!);
    expect(await screen.findByText("Not available: selected in risk R-P-1-T-1 (implemented, ticket SCRUM-42). Deselect it there first.")).toBeTruthy();
  });

  it("names the status without a ticket", async () => {
    renderDialog(attachments({ "M-T-002": { status: "open" } }));
    fireEvent.mouseOver(dismiss("M-T-002").parentElement!);
    expect(await screen.findByText("Not available: selected in risk R-P-1-T-1 (open). Deselect it there first.")).toBeTruthy();
  });

  it("leaves every measure free when the threat has no risk or the risk selects none", () => {
    renderDialog();
    for (const id of ["M-T-001", "M-T-002", "M-T-003"]) expect(dismiss(id).disabled).toBe(false);
    cleanup();
    renderDialog(attachments({}));
    for (const id of ["M-T-001", "M-T-002", "M-T-003"]) expect(dismiss(id).disabled).toBe(false);
  });
});
