// R-17 (0.22): the generated commit-msg hook runs for real (POSIX sh) and
// agrees with the shared predicate validateAuditMessage on the reasons per tab
// — accept / reject, message by message. Skipped on Windows (no sh on PATH).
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
  ["obligation off: no body", msg(["Changed-Tabs: Threats (1)", "Reason: threats=other"], [])],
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
    const { stderr } = runHook(msg(["Changed-Tabs: Threats (1), Risks (2)", "Reason: threats=review"]));
    expect(stderr).toContain("no Reason for the changed tab risks");
  });
});
