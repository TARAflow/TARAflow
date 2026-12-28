// R-17 (0.22): reasons per tab in the audit commit message — build, read, check.
import { describe, it, expect } from "vitest";
import {
  REASON_TABS,
  REASON_TAB_LABELS,
  isKnownReasonCategory,
  reasonLineTabs,
  oneLine,
  parseChangedTabs,
  parseReasonTrailer,
  reasonBodyLines,
  reasonTrailerLines,
  reasonTrailerProblems,
  tabIdOfLabel,
  type TabReason,
} from "features/audit/models/commit-reasons";
import { parseCommitMessage } from "features/audit/services/verify/message";

const threats: TabReason = { tab: "threats", count: 12, text: "Review finding RF-12: T-007 rated too low", categories: ["review"] };
const risks: TabReason = { tab: "risks", count: 2, text: "Review finding RF-12:\n residual risks  re-rated", categories: ["review", "customer-feedback"] };
const trees: TabReason = { tab: "attack-trees", count: 1, text: "Workshop", categories: ["workshop"] };

/** Trailers and body of a message with these body lines and trailer lines, as the parser reads them. */
const parsed = (trailerLines: string[], body: string[] = ["- Threats: Review", "- Risks: Review", "- Attack Trees: Workshop", "- Safety Case: Assessor"]) =>
  parseCommitMessage(["[TARA] X", "", ...body, "", ...trailerLines].join("\n"));
const problemsOf = (trailerLines: string[], body?: string[]) => {
  const p = parsed(trailerLines, body);
  return reasonTrailerProblems(p.trailers, p.body);
};

describe("tab ids and labels", () => {
  it("every tab has a label whose id is the tab", () => {
    for (const tab of REASON_TABS) expect(tabIdOfLabel(REASON_TAB_LABELS[tab])).toBe(tab);
  });
  it("known categories (the dialog): the fixed set and x-…", () => {
    for (const c of ["workshop", "review", "customer-feedback", "correction", "regeneration", "migration", "derived", "other", "x-supplier-audit", "x-2026"]) {
      expect(isKnownReasonCategory(c)).toBe(true);
    }
    for (const c of ["", "Review", "x-", "x-Foo", "reviewed", "x-a--b", "review "]) expect(isKnownReasonCategory(c)).toBe(false);
  });
});

describe("building the reason lines", () => {
  it("one body line per tab in tab-bar order, text on one line", () => {
    expect(reasonBodyLines([risks, threats, trees])).toEqual([
      "- Threats: Review finding RF-12: T-007 rated too low",
      "- Attack Trees: Workshop",
      "- Risks: Review finding RF-12: residual risks re-rated",
    ]);
  });
  it("a tab without text has no body line (the obligation switched off)", () => {
    expect(reasonBodyLines([{ ...threats, text: "  \n " }])).toEqual([]);
  });
  it("Changed-Tabs with counts, then one Reason per tab", () => {
    expect(reasonTrailerLines([risks, threats])).toEqual([
      "Changed-Tabs: Threats (12), Risks (2)",
      "Reason: threats=review",
      "Reason: risks=review,customer-feedback",
    ]);
  });
  it("obligation off: Reasons: not-required after Changed-Tabs", () => {
    expect(reasonTrailerLines([threats], { notRequired: true })).toEqual(["Changed-Tabs: Threats (12)", "Reasons: not-required", "Reason: threats=review"]);
  });
  it("a tab without a category gets other; no reasons, no trailers", () => {
    expect(reasonTrailerLines([{ ...threats, categories: [] }])).toEqual(["Changed-Tabs: Threats (12)", "Reason: threats=other"]);
    expect(reasonTrailerLines([])).toEqual([]);
  });
  it("oneLine collapses white space", () => {
    expect(oneLine(" a\r\n\tb  c ")).toBe("a b c");
  });
});

describe("reading", () => {
  it("parseChangedTabs", () => {
    expect(parseChangedTabs("Threats (12), Attack Trees (3)")).toEqual([
      { label: "Threats", id: "threats", count: 12 },
      { label: "Attack Trees", id: "attack-trees", count: 3 },
    ]);
    expect(parseChangedTabs("Threats")).toBeNull();
    expect(parseChangedTabs("Threats (x)")).toBeNull();
    expect(parseChangedTabs("")).toBeNull();
  });
  it("reasonLineTabs: the tabs with a non-blank reason line", () => {
    expect([...reasonLineTabs(["- Threats: x", "- Attack  Trees: y", "- Risks:  ", "- Risks:", "Threats: z", "-Assets: a", "- DFD: ok: more"])]).toEqual(["threats", "attack-trees", "dfd"]);
  });
  it("parseReasonTrailer", () => {
    expect(parseReasonTrailer("risks=review, customer-feedback")).toEqual({ tab: "risks", categories: ["review", "customer-feedback"] });
    expect(parseReasonTrailer("risks review")).toBeNull();
  });
});

describe("reasonTrailerProblems", () => {
  it("what the builder writes has no problem", () => {
    const all = [threats, risks, trees];
    expect(problemsOf(reasonTrailerLines(all), reasonBodyLines(all))).toEqual([]);
    expect(problemsOf(reasonTrailerLines(all, { notRequired: true }), [])).toEqual([]);
  });
  it("the old format (none of the trailers) passes", () => {
    expect(problemsOf(["Affected-Phases: Threats", "Author: X"], ["- Changes:"])).toEqual([]);
  });
  it.each([
    [["Reason: threats=review"], "Reason trailers without a Changed-Tabs trailer"],
    [["Reasons: not-required"], "Reason trailers without a Changed-Tabs trailer"],
    [["Changed-Tabs: Threats (1)"], "no Reason for the changed tab threats"],
    [["Changed-Tabs: Threats (1)", "Reason: threats=review", "Reason: risks=review"], "Reason for a tab not in Changed-Tabs: risks"],
    [["Changed-Tabs: Threats (1)", "Reason: threats=review", "Reason: threats=workshop"], "more than one Reason for threats"],
    [["Changed-Tabs: Threats (1)", "Reason: threats=Reviewed"], "malformed reason category for threats: Reviewed"],
    [["Changed-Tabs: Threats (1)", "Reason: threats="], "malformed reason category for threats: (empty)"],
    [["Changed-Tabs: Threats (1)", "Reason: threats=review,"], "malformed reason category for threats: (empty)"],
    [["Changed-Tabs: Threats (1),", "Reason: threats=review"], "Changed-Tabs is not a list of '<Tab> (<count>)': Threats (1),"],
    [["Changed-Tabs: Threats (1)", "Reason: threats=review", "Reason: "], "Reason is not '<tab>=<category>[,<category>]': "],
    [["Changed-Tabs: Threats (1)", "Reasons: optional", "Reason: threats=review"], "Reasons is not 'not-required'"],
    [["Changed-Tabs: Threats (1)", "Reasons: not-required", "Reasons: not-required", "Reason: threats=review"], "more than one Reasons trailer"],
    [["Changed-Tabs: Threats (1)", "Reason: threats review"], "Reason is not '<tab>=<category>[,<category>]': threats review"],
    [["Changed-Tabs: Threats", "Reason: threats=review"], "Changed-Tabs is not a list of '<Tab> (<count>)': Threats"],
    [["Changed-Tabs: Threats (1), Threats (2)", "Reason: threats=review"], "a tab is named twice in Changed-Tabs"],
    [["Changed-Tabs: Threats (1)", "Changed-Tabs: Risks (1)", "Reason: threats=review"], "more than one Changed-Tabs trailer"],
  ])("%j → %s", (lines, problem) => {
    expect(problemsOf(lines)).toContain(problem);
  });
  it("a changed tab without a reason line: a problem, unless Reasons: not-required", () => {
    const lines = ["Changed-Tabs: Threats (1), Assets (2)", "Reason: threats=review", "Reason: assets=other"];
    expect(problemsOf(lines)).toEqual(["no reason line for the changed tab assets"]);
    expect(problemsOf(lines, ["- Threats: x", "- Assets:   "])).toEqual(["no reason line for the changed tab assets"]);
    expect(problemsOf(["Changed-Tabs: Threats (1), Assets (2)", "Reasons: not-required", "Reason: threats=other", "Reason: assets=other"], [])).toEqual([]);
  });
  it("a tab or category of a later release (well-formed) passes — the rule checks the form and the pairing", () => {
    expect(problemsOf(["Changed-Tabs: Safety Case (1)", "Reason: safety-case=assessor-visit"])).toEqual([]);
  });
});
