// R-17 step 3b: the recently used reasons — read from git log of the project
// file, never stored; each text once, newest first, with the categories of
// the tab's Reason trailer.

import { describe, expect, it, vi } from "vitest";
import { generateCommitMessage, type CommitMessageData } from "features/audit/models/audit-types";
import { loadRecentReasons, recentReasonsFromLog, RECENT_COMMITS } from "features/audit/services/recent-reasons";

const base: CommitMessageData = { round: "Detail Review", batchSize: 1, affectedPhases: ["Threats"], changes: [], author: "Ann" };
const msg = (reasons: CommitMessageData["reasons"], extra: Partial<CommitMessageData> = {}) =>
  generateCommitMessage({ ...base, reasons, ...extra });
const log = (...messages: string[]) => messages.map((m) => `\u001e${m}\n`).join("\n");

describe("recentReasonsFromLog", () => {
  it("the reason lines with their tab's categories, newest first, each text once", () => {
    const newest = msg([
      { tab: "threats", count: 2, text: "Workshop with QA on 2026-12-01", categories: ["workshop", "review"] },
      { tab: "attack-trees", count: 1, text: "Review finding RF-3", categories: ["review"] },
    ]);
    const older = msg([{ tab: "risks", count: 1, text: "Workshop with QA on 2026-12-01", categories: ["workshop"] }]);
    expect(recentReasonsFromLog(log(newest, older))).toEqual([
      { text: "Workshop with QA on 2026-12-01", categories: ["workshop", "review"] },
      { text: "Review finding RF-3", categories: ["review"] },
    ]);
  });

  it("old-format messages and not-required commits without text give nothing", () => {
    const old = generateCommitMessage({
      ...base,
      changes: [{ phase: "threats", phaseLabel: "Threats", changeCount: 1, changes: [{ type: "added", id: "T-1", name: "T-1", description: "" }] }],
    });
    const off = msg([{ tab: "threats", count: 1, text: "", categories: [] }], { reasonsNotRequired: true });
    expect(recentReasonsFromLog(log(old, off))).toEqual([]);
  });

  it("at most `max`, malformed categories dropped", () => {
    const m = [
      "[TARA] Detail Review",
      "",
      "- Threats: one",
      "- Risks: two",
      "",
      "Changed-Tabs: Threats (1), Risks (1)",
      "Reason: threats=review,Bad Cat",
      "Reason: risks=other",
      "Affected-Phases: Threats",
      "Batch-Size: 2",
      "Author: Ann",
      "Date: 2026-12-28T00:00:00Z",
    ].join("\n");
    expect(recentReasonsFromLog(log(m), 1)).toEqual([{ text: "one", categories: ["review"] }]);
  });
});

describe("loadRecentReasons", () => {
  it("asks git log for the project file only, read-only", async () => {
    const raw = vi.fn().mockResolvedValue({ success: true, data: log(msg([{ tab: "dfd", count: 1, text: "New sensor", categories: ["other"] }])) });
    expect(await loadRecentReasons(raw, "/repo", "/repo/sub/m.tara.json")).toEqual([{ text: "New sensor", categories: ["other"] }]);
    expect(raw).toHaveBeenCalledWith(["log", `--max-count=${RECENT_COMMITS}`, "--format=%x1e%B", "--", "sub/m.tara.json"]);
  });

  it("[] on a git error", async () => {
    expect(await loadRecentReasons(vi.fn().mockRejectedValue(new Error("x")), "/repo", "/repo/m.tara.json")).toEqual([]);
    expect(await loadRecentReasons(vi.fn().mockResolvedValue({ success: false }), "/repo", "/repo/m.tara.json")).toEqual([]);
  });
});
