// R-17 (0.22): reasons per tab in the audit commit message — build, read, check.
import { describe, it, expect } from "vitest";
import {
  REASON_TABS,
  REASON_TAB_LABELS,
  isReasonCategory,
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

/** The trailers of a block of trailer lines, as the parser reads them. */
const trailersOf = (lines: string[]) => parseCommitMessage(["[TARA] X", "", ...lines].join("\n")).trailers;

describe("tab ids and labels", () => {
  it("every tab has a label whose id is the tab", () => {
    for (const tab of REASON_TABS) expect(tabIdOfLabel(REASON_TAB_LABELS[tab])).toBe(tab);
  });
  it("categories: the fixed set and x-… only", () => {
    for (const c of ["workshop", "review", "customer-feedback", "correction", "regeneration", "migration", "derived", "other", "x-supplier-audit", "x-2026"]) {
      expect(isReasonCategory(c)).toBe(true);
    }
    for (const c of ["", "Review", "x-", "x-Foo", "reviewed", "x-a--b", "review "]) expect(isReasonCategory(c)).toBe(false);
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
  it("parseReasonTrailer", () => {
    expect(parseReasonTrailer("risks=review, customer-feedback")).toEqual({ tab: "risks", categories: ["review", "customer-feedback"] });
    expect(parseReasonTrailer("risks review")).toBeNull();
  });
});

describe("reasonTrailerProblems", () => {
  it("what the builder writes has no problem", () => {
    expect(reasonTrailerProblems(trailersOf(reasonTrailerLines([threats, risks, trees])))).toEqual([]);
  });
  it("the old format (neither trailer) passes", () => {
    expect(reasonTrailerProblems(trailersOf(["Affected-Phases: Threats", "Author: X"]))).toEqual([]);
  });
  it.each([
    [["Reason: threats=review"], "Reason trailers without a Changed-Tabs trailer"],
    [["Changed-Tabs: Threats (1)"], "no Reason for the changed tab Threats"],
    [["Changed-Tabs: Threats (1)", "Reason: threats=review", "Reason: risks=review"], "Reason for a tab not in Changed-Tabs: risks"],
    [["Changed-Tabs: Threats (1)", "Reason: threats=review", "Reason: threats=workshop"], "more than one Reason for Threats"],
    [["Changed-Tabs: Threats (1)", "Reason: threats=reviewed"], "unknown reason category for threats: reviewed"],
    [["Changed-Tabs: Threats (1)", "Reason: threats="], "unknown reason category for threats: (empty)"],
    [["Changed-Tabs: Threats (1)", "Reason: threats review"], "Reason is not '<tab>=<category>[,<category>]': threats review"],
    [["Changed-Tabs: Threats", "Reason: threats=review"], "Changed-Tabs is not a list of '<Tab> (<count>)': Threats"],
    [["Changed-Tabs: Threats (1), Threats (2)", "Reason: threats=review"], "a tab is named twice in Changed-Tabs"],
    [["Changed-Tabs: Threats (1)", "Changed-Tabs: Risks (1)", "Reason: threats=review"], "more than one Changed-Tabs trailer"],
  ])("%j → %s", (lines, problem) => {
    expect(reasonTrailerProblems(trailersOf(lines))).toContain(problem);
  });
  it("a tab of a later release (unknown id, well-formed) passes — the rule checks the pairing, not the tab list", () => {
    expect(reasonTrailerProblems(trailersOf(["Changed-Tabs: Safety Case (1)", "Reason: safety-case=x-assessor"]))).toEqual([]);
  });
});
