// R-17 step 4a: the history of the project file — the [TARA] commits with
// their reasons (old-format commits with their message), and "Changes of
// this commit": the file at <c>^ against <c>, both migrated by the app's
// callback, grouped by tab.

import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { generateCommitMessage, type CommitMessageData } from "features/audit/models/audit-types";
import {
  HISTORY_FORMAT,
  HISTORY_PAGE,
  historyFromLog,
  loadAuditHistory,
  loadCommitChanges,
} from "features/audit/services/audit-history";
import { migrateCommitPair } from "app/services/history-migration";

const base: CommitMessageData = {
  round: "Detail Review",
  projectFile: "sub/m.tara.json",
  batchSize: 3,
  affectedPhases: ["Threats"],
  changes: [],
  author: "Ann",
};
const record = (hash: string, sig: string, message: string, author = "Ann Example", date = "2026-12-28T10:00:00+01:00") =>
  `\u001e${hash}\u001f${author}\u001f${date}\u001f${sig}\u001f${message}\n`;

const newFormat = generateCommitMessage({
  ...base,
  reviewer: "Bob",
  reasons: [
    { tab: "threats", count: 2, text: "Workshop with QA on 2026-12-01", categories: ["workshop", "review"] },
    { tab: "attack-trees", count: 1, text: "Review finding RF-3", categories: ["review"] },
  ],
});
const oldFormat = generateCommitMessage({
  ...base,
  changes: [{ phase: "threats", phaseLabel: "Threats", changeCount: 1, changes: [{ type: "added", id: "T-1", name: "T-1", description: "" }] }],
});
const notRequired = generateCommitMessage({ ...base, reasons: [{ tab: "risks", count: 4, text: "", categories: [] }], reasonsNotRequired: true });

describe("historyFromLog", () => {
  it("a commit with reasons: round, author, date, signature, reviewer, a reason per changed tab", () => {
    const [e] = historyFromLog(record("a".repeat(40), "G", newFormat));
    expect(e).toMatchObject({
      hash: "a".repeat(40),
      round: "Detail Review",
      author: "Ann Example",
      date: "2026-12-28T10:00:00+01:00",
      signature: "G",
      reviewer: "Bob",
      oldFormat: false,
      reasonsNotRequired: false,
      changedTabs: [
        { id: "threats", label: "Threats", count: 2 },
        { id: "attack-trees", label: "Attack Trees", count: 1 },
      ],
      reasons: [
        { tab: "threats", label: "Threats", text: "Workshop with QA on 2026-12-01", categories: ["workshop", "review"] },
        { tab: "attack-trees", label: "Attack Trees", text: "Review finding RF-3", categories: ["review"] },
      ],
    });
  });

  it("a commit before R-17 keeps its message; reasons switched off give an empty text", () => {
    const [old, off] = historyFromLog(record("b".repeat(40), "N", oldFormat) + record("c".repeat(40), "U", notRequired));
    expect(old).toMatchObject({ oldFormat: true, reasons: [], signature: "N" });
    expect(old.message).toContain("- Threats:");
    expect(off).toMatchObject({ oldFormat: false, reasonsNotRequired: true, reasons: [{ tab: "risks", text: "", categories: ["other"] }] });
  });

  it("only [TARA] commits; an unknown signature code counts as not checked", () => {
    const log = record("d".repeat(40), "G", "audit: signer manifest\n\nAuthor: x") + record("e".repeat(40), "?", newFormat);
    const entries = historyFromLog(log);
    expect(entries.map((e) => e.hash)).toEqual(["e".repeat(40)]);
    expect(entries[0].signature).toBe("E");
  });
});

describe("loadAuditHistory", () => {
  it("git log of the project file, a page at a time; `read` counts every commit for --skip", async () => {
    const raw = vi.fn().mockResolvedValue({ success: true, data: record("a".repeat(40), "G", newFormat) + record("f".repeat(40), "N", "manual edit") });
    const page = await loadAuditHistory(raw, "/repo", "/repo/sub/m.tara.json", { skip: 50 });
    expect(raw).toHaveBeenCalledWith(["log", `--max-count=${HISTORY_PAGE}`, "--skip=50", HISTORY_FORMAT, "--", "sub/m.tara.json"]);
    expect(page.entries).toHaveLength(1);
    expect(page.read).toBe(2);
  });

  it("empty on a git error", async () => {
    expect(await loadAuditHistory(vi.fn().mockRejectedValue(new Error("x")), "/repo", "/repo/m.tara.json")).toEqual({ entries: [], read: 0 });
  });
});

describe("loadCommitChanges", () => {
  const read = (name: string) => readFileSync(join(__dirname, "../../../../fixtures", name), "utf8");
  const versions = (name: string) => {
    const before = JSON.parse(read(name));
    const after = JSON.parse(read(name));
    after.risks.risks.slice(0, 2).forEach((r: { note?: string }) => (r.note = "changed in the workshop"));
    return { before: JSON.stringify(before, null, 2), after: JSON.stringify(after, null, 2) };
  };
  const current = versions("component-0.21/SmokeDetectorCase.tara.json"); // schema 15
  const old = versions("SmokeDetector.tara.json"); // schema 2 — migration gives random ids
  const files: Record<string, string> = {
    "abc:m.tara.json": current.after,
    "abc^:m.tara.json": current.before,
    "old:m.tara.json": old.after,
    "old^:m.tara.json": old.before,
    "first:m.tara.json": current.after,
    "broken:m.tara.json": "{ not json",
  };
  const raw = vi.fn(async (args: string[]) =>
    args[0] === "show" && files[args[1]] ? { success: true, data: files[args[1]] } : { success: false, error: "missing" },
  );

  it("<c>^ against <c>, both through the app's pair migration, grouped by tab", async () => {
    const migrate = vi.fn(migrateCommitPair);
    const res = await loadCommitChanges(raw, "/repo", "/repo/m.tara.json", "abc", migrate);
    expect(raw).toHaveBeenCalledWith(["show", "abc:m.tara.json"]);
    expect(raw).toHaveBeenCalledWith(["show", "abc^:m.tara.json"]);
    expect(migrate).toHaveBeenCalledTimes(1);
    expect(res?.firstVersion).toBe(false);
    expect(res?.tabs.map((t) => [t.tab, t.count])).toEqual([["risks", 2]]);
  });

  it("a file before schema 7: compared as committed — no record looks new", async () => {
    const res = await loadCommitChanges(raw, "/repo", "/repo/m.tara.json", "old", migrateCommitPair);
    expect(res?.tabs.map((t) => [t.tab, t.count])).toEqual([["risks", 2]]);
  });

  it("the file new at the commit: every value is new", async () => {
    const res = await loadCommitChanges(raw, "/repo", "/repo/m.tara.json", "first", migrateCommitPair);
    expect(res?.firstVersion).toBe(true);
    expect(res!.tabs.length).toBeGreaterThan(0);
    expect(res!.tabs.reduce((n, t) => n + t.added, 0)).toBeGreaterThan(0);
  });

  it("null when the file cannot be read at the commit", async () => {
    expect(await loadCommitChanges(raw, "/repo", "/repo/m.tara.json", "nope", migrateCommitPair)).toBeNull();
    expect(await loadCommitChanges(raw, "/repo", "/repo/m.tara.json", "broken", migrateCommitPair)).toBeNull();
  });
});
