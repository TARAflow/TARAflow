// R-17 step 4a: the history section of the Audit tab — the reasons per tab
// of each [TARA] commit, the message of an old-format commit, and "Changes of
// this commit" loaded on demand, grouped by tab.

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuditHistory } from "features/audit/components/audit-history";
import { generateCommitMessage, type CommitMessageData } from "features/audit/models/audit-types";
import { historyFromLog, type CommitChanges } from "features/audit/services/audit-history";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

const base: CommitMessageData = { round: "Detail Review", batchSize: 3, affectedPhases: ["Threats"], changes: [], author: "Ann" };
const rec = (hash: string, sig: string, message: string) => `\u001e${hash}\u001fAnn Example\u001f2026-12-28T10:00:00+01:00\u001f${sig}\u001f${message}\n`;
const H1 = "1234567890abcdef1234567890abcdef12345678";
const H2 = "abcdef1234567890abcdef1234567890abcdef12";
const entries = historyFromLog(
  rec(
    H1,
    "G",
    generateCommitMessage({
      ...base,
      reasons: [
        { tab: "threats", count: 2, text: "Workshop with QA", categories: ["workshop", "x-safety-board"] },
        { tab: "risks", count: 1, text: "", categories: [] },
      ],
      reasonsNotRequired: true,
    }),
  ) +
    rec(
      H2,
      "N",
      generateCommitMessage({
        ...base,
        changes: [{ phase: "threats", phaseLabel: "Threats", changeCount: 1, changes: [{ type: "added", id: "T-1", name: "T-1", description: "" }] }],
      }),
    ),
);

const changes: CommitChanges = {
  previous: { kind: "same" },
  tabs: [
    {
      tab: "threats",
      label: "Threats",
      count: 2,
      added: 1,
      modified: 1,
      deleted: 0,
      phases: [{ phase: "threats", phaseLabel: "Threats", changeCount: 2, changes: [{ type: "added", id: "T-9", name: "T-9", description: "new" }, { type: "modified", id: "T-2", name: "T-2", description: "" }] }],
    },
  ],
};

afterEach(cleanup);

describe("audit history", () => {
  const renderHistory = (loadChanges = vi.fn().mockResolvedValue(changes), more = false, onLoadMore = vi.fn()) => {
    render(
      <AuditHistory entries={entries} loading={false} hasMore={more} onLoadMore={onLoadMore} loadChanges={loadChanges} projectFile="sub/m.tara.json" />,
    );
    return { loadChanges, onLoadMore };
  };

  it("a commit with reasons: one line per tab with count, text and categories; signature", () => {
    renderHistory();
    const threats = screen.getByTestId("audit-history-reason-12345678-threats");
    expect(threats.textContent).toContain("Threats (2):");
    expect(threats.textContent).toContain("Workshop with QA");
    expect(threats.textContent).toContain("Workshop");
    expect(threats.textContent).toContain("safety board");
    expect(screen.getByTestId("audit-history-reason-12345678-risks").textContent).toContain("no reason (not required)");
    expect(screen.getByTestId("audit-history-signature-12345678").textContent).toBe("signed");
    expect(screen.getByTestId("audit-history-signature-abcdef12").textContent).toBe("not signed");
  });

  it("an old-format commit shows its message on request", () => {
    renderHistory();
    expect(screen.queryByText(/- Threats:/)).toBeNull();
    fireEvent.click(screen.getByTestId("audit-history-message-abcdef12"));
    expect(screen.getByText(/- Threats:/)).toBeInTheDocument();
  });

  it("'Changes of this commit' loads once, shows the tabs with their count line and the git command", async () => {
    const { loadChanges } = renderHistory();
    fireEvent.click(screen.getByTestId("audit-history-changes-12345678"));
    expect(await screen.findByTestId("audit-history-tab-12345678-threats")).toHaveTextContent("Threats: 2 changed — 1 new, 1 changed, 0 deleted");
    expect(screen.getByText(/git diff 12345678\^ 12345678 -- sub\/m\.tara\.json/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("audit-history-changes-12345678"));
    fireEvent.click(screen.getByTestId("audit-history-changes-12345678"));
    expect(loadChanges).toHaveBeenCalledTimes(1);
    expect(loadChanges).toHaveBeenCalledWith(H1, undefined);
  });

  it("an unreadable commit says so", async () => {
    renderHistory(vi.fn().mockResolvedValue(null));
    fireEvent.click(screen.getByTestId("audit-history-changes-abcdef12"));
    expect(await screen.findByText("The file could not be read at this commit.")).toBeInTheDocument();
  });

  it("older commits on request", () => {
    const { onLoadMore } = renderHistory(undefined, true);
    fireEvent.click(screen.getByTestId("audit-history-more"));
    expect(onLoadMore).toHaveBeenCalled();
  });

  it("what the parent held: added, renamed, first commit, unreadable — told apart (review 2026-12-28)", async () => {
    const cases: [CommitChanges["previous"], string][] = [
      [{ kind: "new" }, "File added in this commit — every value is new."],
      [{ kind: "root" }, "First commit of the repository — every value is new."],
      [{ kind: "renamed", from: "old.tara.json" }, "Renamed in this commit from old.tara.json — compared with the file under its old name."],
    ];
    for (const [previous, text] of cases) {
      renderHistory(vi.fn().mockResolvedValue({ ...changes, previous }));
      fireEvent.click(screen.getByTestId("audit-history-changes-12345678"));
      expect(await screen.findByText(text)).toBeInTheDocument();
      cleanup();
    }
    renderHistory(vi.fn().mockResolvedValue({ tabs: [], previous: { kind: "unreadable" } }));
    fireEvent.click(screen.getByTestId("audit-history-changes-12345678"));
    expect(await screen.findByTestId("audit-history-previous-unreadable")).toBeInTheDocument();
    expect(screen.queryByText("No change of the analysis found.")).toBeNull();
  });

  it("a renamed file: the git command names both paths", async () => {
    renderHistory(vi.fn().mockResolvedValue({ ...changes, previous: { kind: "renamed", from: "old.tara.json" } }));
    fireEvent.click(screen.getByTestId("audit-history-changes-12345678"));
    expect(await screen.findByText(/git diff -M 12345678\^ 12345678 -- old\.tara\.json sub\/m\.tara\.json/)).toBeInTheDocument();
  });

  it("a commit before a rename shows the path it had and loads its changes under it", async () => {
    const loadChanges = vi.fn().mockResolvedValue(changes);
    const older = [{ ...entries[0], path: "old.tara.json" }];
    render(<AuditHistory entries={older} loading={false} hasMore={false} onLoadMore={() => {}} loadChanges={loadChanges} projectFile="sub/m.tara.json" />);
    expect(screen.getByTestId("audit-history-path-12345678").textContent).toBe("as old.tara.json");
    fireEvent.click(screen.getByTestId("audit-history-changes-12345678"));
    await vi.waitFor(() => expect(loadChanges).toHaveBeenCalledWith(H1, "old.tara.json"));
  });

  it("Export: each format downloads the commit's changes, loaded once and shared with 'Changes of this commit' (R-17 step 4b)", async () => {
    const blobs: Blob[] = [];
    const names: string[] = [];
    const create = vi.fn((b: Blob) => (blobs.push(b), "blob:x"));
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    try {
      const { loadChanges } = renderHistory();
      for (const f of ["md", "csv", "html"]) {
        fireEvent.click(screen.getByTestId("audit-history-export-12345678"));
        fireEvent.click(await screen.findByTestId(`audit-history-export-12345678-${f}`));
        await vi.waitFor(() => expect(names).toHaveLength(["md", "csv", "html"].indexOf(f) + 1));
      }
      expect(names).toEqual(["m-12345678-changes.md", "m-12345678-changes.csv", "m-12345678-changes.html"]);
      expect(loadChanges).toHaveBeenCalledTimes(1);
      const md = await blobs[0].text();
      expect(md).toContain("- **Threats (2):** Workshop with QA");
      expect(md).toContain("- **added** T-9 — new");
      expect(md).toContain("Rebuilt by TARAflow development");
      expect(md).toContain(`git diff ${H1}^ ${H1} -- sub/m.tara.json`);
      expect(blobs[2].type).toBe("text/html;charset=utf-8");
      expect(revoke).toHaveBeenCalledTimes(3);
      // the changes are not loaded again when shown
      fireEvent.click(screen.getByTestId("audit-history-changes-12345678"));
      expect(await screen.findByTestId("audit-history-tab-12345678-threats")).toBeInTheDocument();
      expect(loadChanges).toHaveBeenCalledTimes(1);
    } finally {
      click.mockRestore();
    }
  });

  it("a read error is shown, the list stays, no 'no commit yet'", () => {
    render(<AuditHistory entries={[]} loading={false} hasMore={false} error="fatal: x" onLoadMore={() => {}} loadChanges={vi.fn()} />);
    expect(screen.getByTestId("audit-history-error").textContent).toContain("fatal: x");
    expect(screen.queryByText("No audit commit of this file yet.")).toBeNull();
    cleanup();
    render(<AuditHistory entries={entries} loading={false} hasMore={false} error="fatal: x" onLoadMore={() => {}} loadChanges={vi.fn()} />);
    expect(screen.getByTestId("audit-history-reason-12345678-threats")).toBeInTheDocument();
  });
});
