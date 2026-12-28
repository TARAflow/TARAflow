// ==================== generateCommitMessage — TESTS ====================
// If you use Jest with globals, delete the next import line.
import { describe, it, expect } from "vitest";
import {
  generateCommitMessage,
  changeLineLabel,
  type CommitMessageData,
} from "features/audit/models/audit-types";
import { parseCommitMessage, taraRound, validateAuditMessage } from "features/audit/services/verify/message";

function baseData(over: Partial<CommitMessageData> = {}): CommitMessageData {
  return {
    round: "Detail Review",
    batchSize: 3,
    affectedPhases: ["Assets", "Threats"],
    changes: [
      {
        phase: "assets",
        phaseLabel: "Assets",
        changeCount: 2,
        changes: [
          { type: "added", id: "A-1", name: "Battery ctrl", description: "" },
          { type: "modified", id: "A-2", name: "HMI", description: "" },
        ],
      },
      {
        phase: "threats",
        phaseLabel: "Threats",
        changeCount: 1,
        changes: [
          { type: "deleted", id: "T-9", name: "Old spoof", description: "" },
        ],
      },
    ],
    author: "Juergen",
    ...over,
  };
}

// Mirror of the commit-msg hook's required-trailer check.
function hasTrailer(msg: string, key: string): boolean {
  return new RegExp(`^\\s*-?\\s*${key}:\\s*.+`, "m").test(msg);
}

describe("generateCommitMessage", () => {
  it("emits a [TARA] <round> subject line", () => {
    const msg = generateCommitMessage(baseData());
    expect(msg.split("\n")[0]).toBe("[TARA] Detail Review");
  });

  it("satisfies the commit-msg hook's required hyphenated trailers", () => {
    const msg = generateCommitMessage(baseData());
    expect(hasTrailer(msg, "Affected-Phases")).toBe(true);
    expect(hasTrailer(msg, "Batch-Size")).toBe(true);
    expect(hasTrailer(msg, "Author")).toBe(true);
  });

  it("no longer emits the spaced legacy keys the hook would reject", () => {
    const msg = generateCommitMessage(baseData());
    expect(/^\s*-?\s*Affected Phases:/m.test(msg)).toBe(false);
    expect(/^\s*-?\s*Batch Size:/m.test(msg)).toBe(false);
  });

  it("names the TARA file in the subject and a Project-File trailer — several TARA files in one repository", () => {
    const msg = generateCommitMessage(baseData({ projectFile: "machines/panel.tara.json" }));
    expect(msg.split("\n")[0]).toBe("[TARA] Detail Review — machines/panel.tara.json");
    expect(parseCommitMessage(msg).trailers["Project-File"]).toEqual(["machines/panel.tara.json"]);
    // still a valid audit message for the schema check and the hook
    expect(validateAuditMessage(msg)).toEqual([]);
  });

  it("the round is the same with and without the file in the subject (the file stays in Project-File)", () => {
    const withFile = generateCommitMessage(baseData({ projectFile: "doc/maschine.tara.json" })).split("\n")[0];
    const without = generateCommitMessage(baseData()).split("\n")[0];
    expect(taraRound(withFile)).toBe("Detail Review");
    expect(taraRound(without)).toBe("Detail Review");
    expect(taraRound("[TARA] Detail Review — sub dir/Maschine A.tara.json")).toBe("Detail Review");
    // a custom round with a dash keeps its name; not a [TARA] subject → null
    expect(taraRound("[TARA] Review — Phase 2")).toBe("Review — Phase 2");
    expect(taraRound("audit: bootstrap")).toBeNull();
  });

  it("without a file the subject stays [TARA] <round> and there is no Project-File trailer", () => {
    const msg = generateCommitMessage(baseData());
    expect(msg.split("\n")[0]).toBe("[TARA] Detail Review");
    expect(/^Project-File:/m.test(msg)).toBe(false);
  });

  it("includes a Project trailer with id when a project is given", () => {
    const msg = generateCommitMessage(
      baseData({ projectName: "Example CRA", projectId: "proj_1730" }),
    );
    expect(/^Project: Example CRA \[proj_1730\]$/m.test(msg)).toBe(true);
  });

  it("omits the id bracket when only a name is given", () => {
    const msg = generateCommitMessage(baseData({ projectName: "Example CRA" }));
    expect(/^Project: Example CRA$/m.test(msg)).toBe(true);
  });

  it("omits the Project trailer entirely when no project is given", () => {
    const msg = generateCommitMessage(baseData());
    expect(/^Project:/m.test(msg)).toBe(false);
  });

  it("uses Reviewed-by (not the legacy Reviewer:) and only when present", () => {
    const without = generateCommitMessage(baseData());
    expect(/^Reviewed-by:/m.test(without)).toBe(false);
    expect(/^Reviewer:/m.test(without)).toBe(false);

    const withRev = generateCommitMessage(baseData({ reviewer: "Reviewer R" }));
    expect(/^Reviewed-by: Reviewer R$/m.test(withRev)).toBe(true);
    expect(/^Reviewer:/m.test(withRev)).toBe(false);
  });

  it("keeps the trailer block contiguous as the final paragraph", () => {
    const msg = generateCommitMessage(
      baseData({ projectName: "P", reviewer: "R" }),
    );
    const lines = msg.split("\n");
    const start = lines.findIndex((l) => /^Project:/.test(l));
    // every line from the first trailer to the end is a `Key: value` trailer
    for (const l of lines.slice(start)) {
      expect(/^[A-Za-z-]+: .+/.test(l)).toBe(true);
    }
  });

  it("renders the change breakdown in the body", () => {
    const msg = generateCommitMessage(baseData());
    expect(msg).toContain("- Changes:");
    expect(msg).toContain("+ A-1: Battery ctrl");
    expect(msg).toContain("~ A-2: HMI");
    expect(msg).toContain("- T-9: Old spoof");
  });

  // 0.21 item 39 (manual test 0.20): a line names the record as the analyst
  // knows it — "R-P1-T-1 (T)", not "R-fded5d2a-…: R-P1-T-1 (T)". The audit
  // verification reads the message, so it is checked here too.
  it("an internal id is left out of the line; the verification still reads the message", () => {
    const msg = generateCommitMessage(
      baseData({
        changes: [
          {
            phase: "risks",
            phaseLabel: "Risks",
            changeCount: 2,
            changes: [
              { type: "modified", id: "R-fded5d2a-1b2c-4d5e-8f90-123456789abc", internalId: true, name: "R-P1-T-1 (T)", description: "" },
              // a name that looks like a trailer stays in the body (indented)
              { type: "added", id: "0431f167-5c83-4589-8085-0f37c05f98f9", internalId: true, name: "Author: Mallory", description: "" },
            ],
          },
        ],
      }),
    );
    expect(msg).toContain("    ~ R-P1-T-1 (T)\n");
    expect(msg).not.toContain("fded5d2a");
    expect(msg).not.toContain("0431f167");
    expect(validateAuditMessage(msg)).toEqual([]);
    const { subject, trailers } = parseCommitMessage(msg);
    expect(taraRound(subject)).toBe("Detail Review");
    expect(trailers.Author).toEqual(["Juergen"]);
  });

  it("changeLineLabel: the analyst's id stays in front; an internal one goes; nothing empty", () => {
    expect(changeLineLabel({ id: "DF-9", name: "pull debug commands" })).toBe("DF-9: pull debug commands");
    expect(changeLineLabel({ id: "uuid-1", internalId: true, name: "DA-001 Sensor firmware" })).toBe("DA-001 Sensor firmware");
    expect(changeLineLabel({ id: "uuid-1", internalId: true, name: "" })).toBe("uuid-1");
    expect(changeLineLabel({ id: "DFD", name: "" })).toBe("DFD");
  });
});

// R-17 (0.22): with reasons per tab the message carries the why, not the list
describe("generateCommitMessage — reasons per tab", () => {
  const reasons = [
    { tab: "threats" as const, count: 1, text: "Review finding RF-12", categories: ["review"] },
    { tab: "assets" as const, count: 2, text: "Workshop with A. and B.", categories: ["workshop", "customer-feedback"] },
  ];

  it("a reason line per tab instead of the change list; Changed-Tabs and Reason lead the trailers", () => {
    const msg = generateCommitMessage(baseData({ projectFile: "m.tara.json", reasons }));
    const lines = msg.split("\n");
    expect(lines.slice(0, 5)).toEqual([
      "[TARA] Detail Review — m.tara.json",
      "",
      "- Assets: Workshop with A. and B.",
      "- Threats: Review finding RF-12",
      "",
    ]);
    expect(msg).not.toContain("- Changes:");
    expect(msg).not.toContain("Battery ctrl");
    expect(lines.slice(5, 8)).toEqual([
      "Changed-Tabs: Assets (2), Threats (1)",
      "Reason: assets=workshop,customer-feedback",
      "Reason: threats=review",
    ]);
  });

  it("keeps every trailer of the old format and passes the shared schema predicate", () => {
    const msg = generateCommitMessage(baseData({ reasons, reviewer: "Anna", projectName: "Panel", projectId: "p1" }));
    const { trailers } = parseCommitMessage(msg);
    for (const key of ["Project", "Affected-Phases", "Batch-Size", "Author", "Reviewed-by", "Date", "Changed-Tabs", "Reason"]) {
      expect(trailers[key]).toBeDefined();
    }
    expect(trailers["Reason"]).toHaveLength(2);
    expect(validateAuditMessage(msg)).toEqual([]);
  });

  it("obligation off: subject and trailers, Reasons: not-required says so", () => {
    const off = reasons.map((r) => ({ ...r, text: "", categories: ["other"] }));
    const msg = generateCommitMessage(baseData({ reasons: off, reasonsNotRequired: true }));
    const lines = msg.split("\n");
    expect(lines[1]).toBe("");
    expect(lines.slice(2, 4)).toEqual(["Changed-Tabs: Assets (2), Threats (1)", "Reasons: not-required"]);
    expect(validateAuditMessage(msg)).toEqual([]);
    // the same without the trailer: a forgotten reason, not a switched-off one
    expect(validateAuditMessage(generateCommitMessage(baseData({ reasons: off }))).map((p) => p.kind)).toEqual(["reason-mismatch"]);
  });

  it("without reasons the old format is unchanged", () => {
    expect(generateCommitMessage(baseData({ reasons: [] })).replace(/^Date: .*$/m, "")).toBe(
      generateCommitMessage(baseData()).replace(/^Date: .*$/m, ""),
    );
    expect(generateCommitMessage(baseData())).toContain("- Changes:");
  });
});
