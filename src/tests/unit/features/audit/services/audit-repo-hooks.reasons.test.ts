// R-17 (0.22): the generated commit-msg hook runs for real (POSIX sh) and
// agrees with the shared predicate validateAuditMessage on the reasons per tab
// — accept / reject, message by message, incl. the cases the review of the
// other instance found (2026-12-28). Skipped on Windows (no sh on PATH).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hookScript } from "features/audit/services/audit-repo-hooks";
import { validateAuditMessage } from "features/audit/services/verify/message";

const TRAILERS = ["Affected-Phases: Threats", "Batch-Size: 1", "Author: X", "Date: 2026-01-01T00:00:00Z"];
const msg = (reasonTrailers: string[], body = ["- Threats: Review finding RF-12"]) =>
  ["[TARA] Detail Review — m.tara.json", "", ...body, ...(body.length ? [""] : []), ...reasonTrailers, ...TRAILERS].join("\n");

const CASES: [string, string][] = [
  ["old format, no reasons", ["[TARA] Detail Review", "", "- Changes:", "  - Threats: 1 items", "", ...TRAILERS].join("\n")],
  ["one tab", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review"])],
  ["two tabs, two categories, own category", msg(["Changed-Tabs: Attack Trees (3), Risks (2)", "Reason: risks=review,customer-feedback", "Reason: attack-trees=x-supplier-audit"])],
  ["obligation off: Reasons: not-required, no body", msg(["Changed-Tabs: Threats (1)", "Reasons: not-required", "Reason: threats=other"], [])],
  ["no body without Reasons: not-required", msg(["Changed-Tabs: Threats (1)", "Reason: threats=other"], [])],
  ["CRLF line ends", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review"]).replace(/\n/g, "\r\n")],
  ["reason without Changed-Tabs", msg(["Reason: threats=review"])],
  ["changed tab without reason", msg(["Changed-Tabs: Threats (1), Risks (2)", "Reason: threats=review"])],
  ["reason for another tab", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review", "Reason: risks=review"])],
  ["two reasons for one tab", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review", "Reason: threats=workshop"])],
  ["unknown category", msg(["Changed-Tabs: Threats (1)", "Reason: threats=reviewed"])],
  ["empty category", msg(["Changed-Tabs: Threats (1)", "Reason: threats="])],
  ["no = in Reason", msg(["Changed-Tabs: Threats (1)", "Reason: threats review"])],
  ["Changed-Tabs without counts", msg(["Changed-Tabs: Threats", "Reason: threats=review"])],
  ["tab twice in Changed-Tabs", msg(["Changed-Tabs: Threats (1), Threats (2)", "Reason: threats=review"])],
  ["two Changed-Tabs trailers", msg(["Changed-Tabs: Threats (1)", "Changed-Tabs: Risks (1)", "Reason: threats=review", "Reason: risks=review"])],
  ["glob characters do not expand", msg(["Changed-Tabs: Threats (1)", "Reason: threats=*"])],
  // review of the other instance 2026-12-28: hook and engine judged these differently
  ["trailing comma in Changed-Tabs", msg(["Changed-Tabs: Threats (1),", "Reason: threats=review"])],
  ["empty Reason next to a valid one", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review", "Reason: "])],
  ["old format, a text line starting with Reason:", ["[TARA] Detail Review", "", "Reason: threats=review was hand-written", "", ...TRAILERS].join("\n")],
  ["Reason:threats=review without a space ends the trailer block", msg(["Changed-Tabs: Threats (1)", "Reason:threats=review"])],
  // the trailer block, like parseCommitMessage
  ["required trailers only in the body", ["[TARA] Detail Review", "", ...TRAILERS, "- text after them"].join("\n")],
  ["blank lines after the trailers", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review"]) + "\n\n\n"],
  ["empty Reason as the very last line", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review"]) + "\nReason: "],
  ["Reasons: optional", msg(["Changed-Tabs: Threats (1)", "Reasons: optional", "Reason: threats=review"])],
  ["two Reasons trailers", msg(["Changed-Tabs: Threats (1)", "Reasons: not-required", "Reasons: not-required", "Reason: threats=review"])],
  ["Reasons without Changed-Tabs", msg(["Reasons: not-required"])],
  ["a changed tab without a reason line", msg(["Changed-Tabs: Threats (1), Risks (2)", "Reason: threats=review", "Reason: risks=review"])],
  ["a blank reason line", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review"], ["- Threats:    "])],
  ["reason line with a colon in the text", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review"], ["- Threats: RF-12: rated too low"])],
  ["double space in a label", msg(["Changed-Tabs: Attack  Trees (1)", "Reason: attack-trees=review"], ["- Attack Trees: x"])],
  ["trailing comma in the categories", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review,"])],
  ["empty category in the middle", msg(["Changed-Tabs: Threats (1)", "Reason: threats=review,,workshop"])],
  ["empty entry in Changed-Tabs", msg(["Changed-Tabs: Threats (1), , Risks (2)", "Reason: threats=review", "Reason: risks=review"], ["- Threats: a", "- Risks: b"])],
  ["upper-case category", msg(["Changed-Tabs: Threats (1)", "Reason: threats=Review"])],
  ["category of a later release (well-formed)", msg(["Changed-Tabs: Threats (1)", "Reason: threats=assessor-visit"])],
  ["tab of a later release (well-formed)", msg(["Changed-Tabs: Safety Case (1)", "Reason: safety-case=review"], ["- Safety Case: x"])],
];

const onWindows = process.platform === "win32";
let dir = "";

beforeAll(() => {
  if (onWindows) return;
  dir = mkdtempSync(join(tmpdir(), "taraflow-hook-"));
  // a git that reports a staged project file, so the hook applies the schema
  writeFileSync(join(dir, "git"), "#!/bin/sh\necho m.tara.json\n");
  chmodSync(join(dir, "git"), 0o755);
  writeFileSync(join(dir, "commit-msg"), hookScript("commit-msg"));
});
afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

function runHook(message: string): { code: number; stderr: string } {
  const file = join(dir, "COMMIT_EDITMSG");
  writeFileSync(file, message);
  const r = spawnSync("sh", [join(dir, "commit-msg"), file], {
    cwd: dir,
    env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ""}` },
    encoding: "utf8",
  });
  return { code: r.status ?? -1, stderr: r.stderr };
}

describe.skipIf(onWindows)("commit-msg hook — reasons per tab (real sh)", () => {
  it.each(CASES)("%s: the hook and the predicate agree", (_name, message) => {
    const valid = validateAuditMessage(message).length === 0;
    const { code, stderr } = runHook(message);
    expect({ code, stderr: code === 0 ? "" : stderr.trim() !== "" }).toEqual({ code: valid ? 0 : 1, stderr: valid ? "" : true });
  });

  it("the table covers both outcomes", () => {
    const outcomes = new Set(CASES.map(([, m]) => validateAuditMessage(m).length === 0));
    expect(outcomes).toEqual(new Set([true, false]));
  });

  it("names the tab that lacks a reason", () => {
    const { stderr } = runHook(msg(["Changed-Tabs: Threats (1), Risks (2)", "Reason: threats=review"], ["- Threats: a", "- Risks: b"]));
    expect(stderr).toContain("no Reason for the changed tab risks");
  });
});
