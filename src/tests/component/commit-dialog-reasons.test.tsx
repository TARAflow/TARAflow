// R-17 step 3a (0.22): the commit dialog asks a reason per changed tab and
// builds the message from them — a read-only preview; the commit stays
// disabled while a reason, a placeholder or a category is missing.

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommitDialog } from "features/audit/components/commit-dialog";
import { DEFAULT_AUDIT_CONFIG, type CommitMessageData, type PhaseChanges } from "features/audit/models/audit-types";
import { parseCommitMessage, validateAuditMessage } from "features/audit/services/verify/message";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

const item = (type: "added" | "modified" | "deleted", id: string, tab?: string) => ({ type, id, name: id, description: "", ...(tab ? { tab } : {}) });

const changes = [
  { phase: "threats", phaseLabel: "Threats", changeCount: 3, changes: [item("added", "T-1"), item("modified", "T-2"), item("deleted", "T-3")] },
  { phase: "unlisted", phaseLabel: "Changes the audit diff does not list", changeCount: 1, changes: [item("modified", "risks.risks[R-1].note", "risks")] },
] as PhaseChanges[];

const data: CommitMessageData = {
  round: "Detail Review",
  projectFile: "m.tara.json",
  batchSize: 4,
  affectedPhases: ["Threats", "Changes the audit diff does not list"],
  changes,
  author: "Ann Example",
};

const config = { ...DEFAULT_AUDIT_CONFIG, author: { name: "Ann Example", email: "ann@example.com" } };

const open = () => {
  const onCommit = vi.fn().mockResolvedValue(undefined);
  render(
    <CommitDialog open config={config} branches={[]} currentBranch="main" commitMessageData={data} onCommit={onCommit} onClose={() => {}} />,
  );
  return onCommit;
};
const commitButton = () => screen.getByRole("button", { name: /^commit$/i });
const preview = () => (screen.getByTestId("commit-message-preview") as HTMLTextAreaElement).value;
const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });

afterEach(cleanup);

describe("commit dialog — reasons per tab", () => {
  it("one reason per changed tab, with its count line; the uncovered field goes to its own tab", () => {
    open();
    expect(screen.getByTestId("commit-reason-count-threats").textContent).toBe("Threats: 3 changed — 1 new, 1 changed, 1 deleted");
    expect(screen.getByTestId("commit-reason-count-risks").textContent).toBe("Risks: 1 changed — 0 new, 1 changed, 0 deleted");
    expect(screen.queryByTestId("commit-reason-dfd")).toBeNull();
  });

  it("the commit stays disabled until every tab has a text and a category; the message is built from them", async () => {
    const onCommit = open();
    expect(commitButton()).toBeDisabled();
    type("commit-reason-text-threats", "Review finding RF-12");
    fireEvent.click(screen.getByTestId("commit-reason-category-threats-review"));
    expect(commitButton()).toBeDisabled(); // risks still open
    type("commit-reason-text-risks", "Note corrected");
    expect(commitButton()).toBeDisabled(); // no category
    fireEvent.click(screen.getByTestId("commit-reason-category-risks-correction"));
    expect(commitButton()).toBeEnabled();

    const msg = preview();
    expect(msg).toContain("- Threats: Review finding RF-12\n- Risks: Note corrected");
    expect(parseCommitMessage(msg).trailers).toMatchObject({
      "Changed-Tabs": ["Threats (3), Risks (1)"],
      Reason: ["threats=review", "risks=correction"],
    });
    expect(msg).not.toContain("- Changes:");
    expect(validateAuditMessage(msg)).toEqual([]);

    fireEvent.click(commitButton());
    await vi.waitFor(() => expect(onCommit).toHaveBeenCalledTimes(1));
    const sent = onCommit.mock.calls[0][0].message as string;
    expect(validateAuditMessage(sent)).toEqual([]);
    expect(sent).toContain("- Risks: Note corrected");
  });

  it("the preview is read-only", () => {
    open();
    expect(screen.getByTestId("commit-message-preview")).toHaveAttribute("readonly");
  });

  it("a catalogue template: text and category set, its placeholders must be filled", () => {
    open();
    fireEvent.click(screen.getByTestId("commit-reason-catalogue-threats"));
    fireEvent.click(screen.getByTestId("commit-reason-template-workshop"));
    expect((screen.getByTestId("commit-reason-text-threats") as HTMLTextAreaElement).value).toBe("Workshop with {participants} on {date}");
    expect(screen.getByTestId("commit-reason-category-threats-workshop")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Fill in: participants, date")).toBeInTheDocument();
    type("commit-reason-placeholder-threats-participants", "A. and B.");
    type("commit-reason-placeholder-threats-date", "2026-12-28");
    expect((screen.getByTestId("commit-reason-text-threats") as HTMLTextAreaElement).value).toBe("Workshop with A. and B. on 2026-12-28");
    type("commit-reason-text-risks", "Same workshop");
    fireEvent.click(screen.getByTestId("commit-reason-category-risks-workshop"));
    expect(commitButton()).toBeEnabled();
    expect(preview()).toContain("- Threats: Workshop with A. and B. on 2026-12-28");
  });

  it("same reason for all tabs: one editor, one line per tab in the message", () => {
    open();
    fireEvent.click(within(screen.getByTestId("commit-reasons-same-for-all")).getByRole("checkbox"));
    expect(screen.queryByTestId("commit-reason-threats")).toBeNull();
    type("commit-reason-text-all", "Customer feedback of 2026-12-20");
    fireEvent.click(screen.getByTestId("commit-reason-category-all-customer-feedback"));
    expect(commitButton()).toBeEnabled();
    const msg = preview();
    expect(msg).toContain("- Threats: Customer feedback of 2026-12-20\n- Risks: Customer feedback of 2026-12-20");
    expect(parseCommitMessage(msg).trailers.Reason).toEqual(["threats=customer-feedback", "risks=customer-feedback"]);
    expect(validateAuditMessage(msg)).toEqual([]);
  });

  it("the changes of a tab can be expanded — shown, not committed", () => {
    open();
    fireEvent.click(screen.getByTestId("commit-reason-details-threats"));
    expect(screen.getAllByText(/T-1/).length).toBeGreaterThan(0);
    expect(preview()).not.toContain("T-1");
  });
});
