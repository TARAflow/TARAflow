// R-17 step 4b: "Changes of this commit" exported for an auditor without
// TARAflow — Markdown, CSV and HTML with header, reasons per tab, changes per
// tab (old → new, whole values) and the note naming the TARAflow version and
// the git diff that is the truth.

import { describe, expect, it } from "vitest";
import { generateCommitMessage, type CommitMessageData } from "features/audit/models/audit-types";
import { historyFromLog, type CommitChanges } from "features/audit/services/audit-history";
import {
  commitExportCsv,
  commitExportFile,
  commitExportHtml,
  commitExportMarkdown,
  csvCell,
  exportValue,
  gitDiffCommand,
  type CommitExport,
} from "features/audit/services/history-export";

const H = "1234567890abcdef1234567890abcdef12345678";
const base: CommitMessageData = { round: "Detail Review", batchSize: 3, affectedPhases: ["Threats"], changes: [], author: "Ann" };
const rec = (message: string, sig = "G") => `\u001e${H}\u001fAnn Exämple\u001f2026-12-28T10:00:00+01:00\u001f${sig}\u001f${message}\n`;

const [entry] = historyFromLog(
  rec(
    generateCommitMessage({
      ...base,
      reasons: [
        { tab: "threats", count: 2, text: "Workshop with QA | <b>board</b>", categories: ["workshop", "x-safety-board"] },
        { tab: "risks", count: 1, text: "", categories: [] },
      ],
      reasonsNotRequired: true,
    }),
  ),
);
const [oldEntry] = historyFromLog(
  rec(
    generateCommitMessage({
      ...base,
      changes: [{ phase: "threats", phaseLabel: "Threats", changeCount: 1, changes: [{ type: "added", id: "T-1", name: "T-1", description: "" }] }],
    }),
    "N",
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
      phases: [
        {
          phase: "threats",
          phaseLabel: "Threats",
          changeCount: 2,
          changes: [
            { type: "added", id: "T-9", name: "Spoofing of the sensor", description: "new threat" },
            {
              type: "modified",
              id: "uuid-1",
              internalId: true,
              name: "T-2 Tampering",
              description: "",
              details: [
                { field: "impact", fieldLabel: "Impact", oldValue: "=HYPERLINK(\"x\")", newValue: "High, \"severe\"", valueType: "string" },
                { field: "tags", fieldLabel: "Tags", oldValue: ["a", "b", "c"], newValue: ["a`b"], valueType: "array" },
                { field: "done", fieldLabel: "Done", oldValue: false, newValue: true, valueType: "boolean" },
              ],
            },
          ],
        },
      ],
    },
  ],
};

const x: CommitExport = { entry, changes, file: "sub/Tür m.tara.json", toolVersion: "0.22.0-test" };

describe("history export — git diff command", () => {
  it("names the commit and the file, a renamed file with both paths; a path with a space is quoted", () => {
    expect(gitDiffCommand("abc", { kind: "same" }, "sub/m.tara.json")).toBe("git diff abc^ abc -- sub/m.tara.json");
    expect(gitDiffCommand("abc", { kind: "renamed", from: "old.tara.json" }, "new.tara.json")).toBe(
      "git diff -M abc^ abc -- old.tara.json new.tara.json",
    );
    expect(gitDiffCommand("abc", undefined, "Tür m.tara.json")).toBe("git diff abc^ abc -- 'Tür m.tara.json'");
    expect(gitDiffCommand("abc", undefined, "it's.tara.json")).toBe("git diff abc^ abc -- 'it'\\''s.tara.json'");
  });
});

describe("history export — values", () => {
  it("whole values: arrays and objects as JSON (the UI shortens them), booleans yes / no, nothing empty", () => {
    expect(exportValue(["a", "b", "c"])).toBe('["a","b","c"]');
    expect(exportValue({ k: 1 })).toBe('{"k":1}');
    expect(exportValue(true)).toBe("yes");
    expect(exportValue(null)).toBe("");
    expect(exportValue(0)).toBe("0");
  });
  it("CSV cells: quoted when needed, a formula is neutralised", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-2")).toBe("'-2");
  });
});

describe("history export — Markdown", () => {
  const out = commitExportMarkdown(x);
  it("header, reasons per tab with count and categories, a tab without reason line", () => {
    expect(out).toContain(`- **Commit:** \`${H}\``);
    expect(out).toContain("- **Author:** Ann Exämple");
    expect(out).toContain("- **Signature:** signed (good)");
    expect(out).toContain("- **Threats (2):** Workshop with QA \\| \\<b\\>board\\</b\\> _(workshop, safety board)_");
    expect(out).toContain("- **Risks (1):** no reason (not required) _(other)_");
  });
  it("changes per tab with old → new, the analyst's id, the note with version and git diff", () => {
    expect(out).toContain("### Threats — 2 changed — 1 new, 1 changed, 0 deleted");
    expect(out).toContain("- **added** T-9 Spoofing of the sensor — new threat");
    expect(out).toContain("- **modified** T-2 Tampering");
    expect(out).not.toContain("uuid-1");
    expect(out).toContain('  - Impact: `=HYPERLINK("x")` → `High, "severe"`');
    expect(out).toContain('  - Tags: `["a","b","c"]` → ``["a`b"]``');
    expect(out).toContain("Rebuilt by TARAflow 0.22.0-test");
    expect(out).toContain("the git diff is the truth:_ `git diff 1234567890abcdef1234567890abcdef12345678^ 1234567890abcdef1234567890abcdef12345678 -- 'sub/Tür m.tara.json'`");
  });
  it("a commit before R-17: its message in a fence; an unreadable file and a new file say so", () => {
    const old = commitExportMarkdown({ ...x, entry: oldEntry, changes: null });
    expect(old).toContain("Commit before reasons per tab — its message:");
    expect(old).toContain("```text\n[TARA] Detail Review");
    expect(old).toContain("The file could not be read at this commit.");
    expect(old).toContain("- **Signature:** not signed");
    const added = commitExportMarkdown({ ...x, changes: { ...changes, previous: { kind: "new" } } });
    expect(added).toContain("File added in this commit — every value is new.");
    const unreadable = commitExportMarkdown({ ...x, changes: { tabs: [], previous: { kind: "unreadable" } } });
    expect(unreadable).toContain("could not be read — the changes were not rebuilt");
    expect(unreadable).not.toContain("No change of the analysis found.");
  });
});

describe("history export — CSV", () => {
  const out = commitExportCsv(x);
  const lines = out.replace(/^\uFEFF/, "").trimEnd().split("\r\n");
  it("UTF-8 with BOM, a header, one row per field change, a change without details one row", () => {
    expect(out.startsWith("\uFEFF")).toBe(true);
    expect(lines[0]).toBe(
      "Commit,Date,Author,Signature,Tab,Reason,Categories,Phase,Change,Record,Description,Field,Old value,New value,Rebuilt by,Git diff",
    );
    // T-9 (no details) + 3 fields of T-2 + the risks reason without a rebuilt change
    expect(lines).toHaveLength(1 + 1 + 3 + 1);
    expect(lines[1]).toContain(",Threats,Workshop with QA | <b>board</b>,workshop; safety board,Threats,added,T-9 Spoofing of the sensor,new threat,,,,");
  });
  it("values quoted and formulas neutralised; version and git diff in every row", () => {
    expect(lines[2]).toContain(`,Impact,"'=HYPERLINK(""x"")","High, ""severe""",`);
    expect(lines[3]).toContain(`,Tags,"[""a"",""b"",""c""]","[""a\`b""]",`);
    expect(lines[4]).toContain(",Done,no,yes,");
    for (const l of lines.slice(1)) expect(l).toContain("TARAflow 0.22.0-test,git diff ");
    expect(lines[5]).toContain(",Risks,no reason (not required),");
  });
  it("a commit before R-17 without a readable file: one row with the message", () => {
    const old = commitExportCsv({ ...x, entry: oldEntry, changes: null }).replace(/^\uFEFF/, "");
    expect(old.trimEnd().split("\r\n").length).toBeGreaterThanOrEqual(2);
    expect(old).toContain('"[TARA] Detail Review');
  });
});

describe("history export — HTML", () => {
  const out = commitExportHtml(x);
  it("a standalone page, every value escaped, no script", () => {
    expect(out.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(out).toContain('<meta charset="utf-8">');
    expect(out).toContain("Workshop with QA | &lt;b&gt;board&lt;/b&gt;");
    expect(out).not.toContain("<b>board</b>");
    expect(out).not.toMatch(/<script/i);
    expect(out).toContain("<td>modified</td><td>T-2 Tampering</td><td></td><td>Impact</td><td class=\"v\">=HYPERLINK(&quot;x&quot;)</td>");
    expect(out).toContain("Rebuilt by TARAflow 0.22.0-test");
    expect(out).toContain("&#39;sub/Tür m.tara.json&#39;");
  });
});

describe("history export — file", () => {
  it("name from the file and the short hash; content and type per format", () => {
    const md = commitExportFile(x, "md");
    expect(md.name).toBe("Tür_m-12345678-changes.md");
    expect(md.mime).toBe("text/markdown;charset=utf-8");
    expect(commitExportFile(x, "csv").content).toBe(commitExportCsv(x));
    expect(commitExportFile(x, "html").name).toBe("Tür_m-12345678-changes.html");
  });
});
