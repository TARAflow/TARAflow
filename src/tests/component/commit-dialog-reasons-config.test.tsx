// R-17 step 3b (0.22): the commit dialog with the audit configuration's
// reason settings — the obligation switched off, the project's templates —
// the recently used reasons and the prefilled reasons of tool changes; and
// the settings section that edits them.

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommitDialog } from "features/audit/components/commit-dialog";
import { ReasonSettingsSection } from "features/audit/components/reason-settings-section";
import {
  DEFAULT_AUDIT_CONFIG,
  type AuditConfig,
  type CommitMessageData,
  type PhaseChanges,
} from "features/audit/models/audit-types";
import type { ToolChangeFacts } from "features/audit/models/tool-reasons";
import type { RecentReason } from "features/audit/models/reason-templates";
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
  { phase: "threats", phaseLabel: "Threats", changeCount: 2, changes: [item("added", "T-1"), item("modified", "T-2")] },
  { phase: "derived", phaseLabel: "Derived values", changeCount: 1, changes: [item("modified", "risks.risks[R-1].calcStamp", "risks")] },
] as PhaseChanges[];

const data: CommitMessageData = {
  round: "Detail Review",
  projectFile: "m.tara.json",
  batchSize: 3,
  affectedPhases: ["Threats", "Derived values"],
  changes,
  author: "Ann Example",
};

const baseConfig: AuditConfig = { ...DEFAULT_AUDIT_CONFIG, author: { name: "Ann Example", email: "ann@example.com" } };

const open = (opts: { config?: Partial<AuditConfig>; toolChanges?: ToolChangeFacts; recentReasons?: RecentReason[] } = {}) => {
  const onCommit = vi.fn().mockResolvedValue(undefined);
  render(
    <CommitDialog
      open
      config={{ ...baseConfig, ...opts.config }}
      branches={[]}
      currentBranch="main"
      commitMessageData={data}
      onCommit={onCommit}
      onClose={() => {}}
      toolChanges={opts.toolChanges}
      recentReasons={opts.recentReasons}
    />,
  );
  return onCommit;
};
const commitButton = () => screen.getByRole("button", { name: /^commit$/i });
const preview = () => (screen.getByTestId("commit-message-preview") as HTMLTextAreaElement).value;
const text = (key: string) => (screen.getByTestId(`commit-reason-text-${key}`) as HTMLTextAreaElement).value;
const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });

afterEach(cleanup);

describe("commit dialog — reasons switched off (reasonsRequired: false)", () => {
  it("commits without a reason; the message says Reasons: not-required, a tab without a reason gets 'other'", async () => {
    const onCommit = open({ config: { reasonsRequired: false } });
    expect(commitButton()).toBeEnabled();
    const msg = preview();
    const { body, trailers } = parseCommitMessage(msg);
    // the derived-only tab keeps its prefilled reason; threats have none
    expect(trailers).toMatchObject({ "Changed-Tabs": ["Threats (2), Risks (1)"], Reasons: ["not-required"], Reason: ["threats=other", "risks=derived"] });
    expect(body.filter((l) => l.startsWith("- "))).toEqual(["- Risks: Derived values recalculated by TARAflow"]);
    expect(validateAuditMessage(msg)).toEqual([]);
    fireEvent.click(commitButton());
    await vi.waitFor(() => expect(onCommit).toHaveBeenCalledTimes(1));
  });

  it("a reason given anyway is committed; an open placeholder still blocks", () => {
    open({ config: { reasonsRequired: false } });
    type("commit-reason-text-threats", "Change request {ticket}");
    expect(commitButton()).toBeDisabled();
    type("commit-reason-text-threats", "Change request CR-7");
    fireEvent.click(screen.getByTestId("commit-reason-category-threats-correction"));
    expect(commitButton()).toBeEnabled();
    const msg = preview();
    expect(msg).toContain("- Threats: Change request CR-7");
    expect(parseCommitMessage(msg).trailers.Reason).toEqual(["threats=correction", "risks=derived"]);
    expect(validateAuditMessage(msg)).toEqual([]);
  });

  it("with the obligation on (absent) the message has no Reasons trailer", () => {
    open();
    expect(commitButton()).toBeDisabled();
    expect(parseCommitMessage(preview()).trailers.Reasons).toBeUndefined();
  });
});

describe("commit dialog — prefilled reasons of tool changes", () => {
  it("derived values only → 'derived'; the analyst's tabs stay empty", () => {
    open();
    expect(text("risks")).toBe("Derived values recalculated by TARAflow");
    expect(screen.getByTestId("commit-reason-category-risks-derived")).toHaveAttribute("aria-pressed", "true");
    expect(text("threats")).toBe("");
  });

  it("a schema migration → the derived-only tab says migration; a catalogue change is only offered to Threats", () => {
    open({
      toolChanges: {
        migration: { from: 14, to: 15 },
        regeneration: [{ method: "per-element", from: 2, to: 3 }],
      },
    });
    expect(text("risks")).toBe("Migration from schema 14 to 15");
    // Threats may hold the analyst's changes too: nothing prefilled, the commit waits (review 2026-12-28)
    expect(text("threats")).toBe("");
    expect(commitButton()).toBeDisabled();
    expect(screen.getByTestId("commit-reason-suggestion-threats").textContent).toContain(
      "Threats regenerated with the threat catalogue (per-element 2 → 3)",
    );
    fireEvent.click(screen.getByTestId("commit-reason-suggestion-use-threats"));
    expect(text("threats")).toBe("Threats regenerated with the threat catalogue (per-element 2 → 3)");
    expect(screen.queryByTestId("commit-reason-suggestion-threats")).toBeNull();
    expect(commitButton()).toBeEnabled();
    const msg = preview();
    expect(parseCommitMessage(msg).trailers.Reason).toEqual(["threats=regeneration", "risks=migration"]);
    expect(validateAuditMessage(msg)).toEqual([]);
  });

  it("the offered reason taken, then a template: the template's category replaces it", () => {
    open({ toolChanges: { regeneration: [{ method: "per-element", from: 2, to: 3 }] } });
    fireEvent.click(screen.getByTestId("commit-reason-suggestion-use-threats"));
    fireEvent.click(screen.getByTestId("commit-reason-catalogue-threats"));
    fireEvent.click(screen.getByTestId("commit-reason-template-correction"));
    expect(screen.getByTestId("commit-reason-category-threats-regeneration")).toHaveAttribute("aria-pressed", "false");
  });
});

describe("commit dialog — catalogue with recent reasons and project templates", () => {
  it("a recent reason: its text and categories", () => {
    open({ recentReasons: [{ text: "Workshop with QA on 2026-12-01", categories: ["workshop", "review"] }] });
    fireEvent.click(screen.getByTestId("commit-reason-catalogue-threats"));
    fireEvent.click(screen.getByTestId("commit-reason-recent-0"));
    expect(text("threats")).toBe("Workshop with QA on 2026-12-01");
    expect(screen.getByTestId("commit-reason-category-threats-workshop")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("commit-reason-category-threats-review")).toHaveAttribute("aria-pressed", "true");
  });

  it("a project template with an own category: the category becomes a chip, placeholders become fields", () => {
    open({ config: { reasonTemplates: [{ id: "sb", category: "x-safety-board", text: "Safety board {date}" }] } });
    fireEvent.click(screen.getByTestId("commit-reason-catalogue-threats"));
    fireEvent.click(screen.getByTestId("commit-reason-project-template-sb"));
    expect(screen.getByTestId("commit-reason-category-threats-x-safety-board")).toHaveAttribute("aria-pressed", "true");
    expect(commitButton()).toBeDisabled();
    type("commit-reason-placeholder-threats-date", "2026-12-28");
    expect(text("threats")).toBe("Safety board 2026-12-28");
    expect(commitButton()).toBeEnabled();
    const msg = preview();
    expect(parseCommitMessage(msg).trailers.Reason).toEqual(["threats=x-safety-board", "risks=derived"]);
    expect(validateAuditMessage(msg)).toEqual([]);
  });

  it("a broken template of a hand-edited file is not offered", () => {
    open({ config: { reasonTemplates: [{ id: "bad", category: "Not A Slug", text: "x" }] } });
    fireEvent.click(screen.getByTestId("commit-reason-catalogue-threats"));
    expect(screen.queryByTestId("commit-reason-project-template-bad")).toBeNull();
  });
});

describe("audit settings — commit reasons section", () => {
  const renderSection = (config: Pick<AuditConfig, "reasonTemplates" | "reasonsRequired"> = {}) => {
    const onChange = vi.fn();
    render(<ReasonSettingsSection config={config} onChange={onChange} />);
    return onChange;
  };

  it("the switch: off writes false, on removes the field (never a default)", () => {
    const onChange = renderSection();
    const sw = screen.getByTestId("audit-reasons-required");
    expect(sw).toBeChecked();
    fireEvent.click(sw);
    expect(onChange).toHaveBeenLastCalledWith({ reasonTemplates: undefined, reasonsRequired: false });
    cleanup();
    const onChange2 = renderSection({ reasonsRequired: false });
    fireEvent.click(screen.getByTestId("audit-reasons-required"));
    expect(onChange2).toHaveBeenLastCalledWith({ reasonTemplates: undefined, reasonsRequired: undefined });
  });

  it("adds a template with an own category (x-<name>); the last one removed removes the field", () => {
    const onChange = renderSection();
    expect(screen.getByTestId("audit-reason-template-add")).toBeDisabled();
    type("audit-reason-template-text", "Safety board {date}");
    fireEvent.change(screen.getByTestId("audit-reason-template-category"), { target: { value: "own" } });
    type("audit-reason-template-own", "Safety Board");
    expect(screen.getByText("committed as x-safety-board")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("audit-reason-template-add"));
    const added = onChange.mock.lastCall?.[0].reasonTemplates;
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ category: "x-safety-board", text: "Safety board {date}" });
    cleanup();

    const onChange2 = renderSection({ reasonTemplates: added });
    fireEvent.click(screen.getByTestId(`audit-reason-template-${added[0].id}`).querySelector("button")!);
    expect(onChange2).toHaveBeenLastCalledWith({ reasonsRequired: undefined, reasonTemplates: undefined });
  });
});

describe("commit dialog — review of the other instance (2026-12-28)", () => {
  it("a new config object while the dialog is open keeps what was typed (reset only on opening)", () => {
    const props = {
      open: true,
      branches: [],
      currentBranch: "main",
      commitMessageData: data,
      onCommit: vi.fn(),
      onClose: () => {},
    };
    const { rerender } = render(<CommitDialog {...props} config={{ ...baseConfig }} />);
    type("commit-reason-text-threats", "Typed before the git lookup");
    rerender(<CommitDialog {...props} config={{ ...baseConfig, remoteUrl: "https://example.com/r.git" }} />);
    expect(text("threats")).toBe("Typed before the git lookup");
    // closed and opened again: a fresh start
    rerender(<CommitDialog {...props} open={false} config={{ ...baseConfig }} />);
    rerender(<CommitDialog {...props} config={{ ...baseConfig }} />);
    expect(text("threats")).toBe("");
  });

  it("another template replaces the category of the previous one; a hand-chosen one stays", () => {
    open();
    const pick = (id: string) => {
      fireEvent.click(screen.getByTestId("commit-reason-catalogue-threats"));
      fireEvent.click(screen.getByTestId(`commit-reason-template-${id}`));
    };
    pick("workshop");
    pick("review-finding");
    const pressed = (c: string) => screen.getByTestId(`commit-reason-category-threats-${c}`).getAttribute("aria-pressed");
    expect(pressed("workshop")).toBe("false");
    expect(pressed("review")).toBe("true");
    fireEvent.click(screen.getByTestId("commit-reason-category-threats-customer-feedback"));
    pick("correction");
    expect(pressed("review")).toBe("false");
    expect(pressed("customer-feedback")).toBe("true");
    expect(pressed("correction")).toBe("true");
  });

  it("a template replaces the prefilled tool category", () => {
    open();
    fireEvent.click(screen.getByTestId("commit-reason-catalogue-risks"));
    fireEvent.click(screen.getByTestId("commit-reason-template-correction"));
    expect(screen.getByTestId("commit-reason-category-risks-derived")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("commit-reason-category-risks-correction")).toHaveAttribute("aria-pressed", "true");
  });
});
