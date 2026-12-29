// R-17 step 4a: the history of the project file — the [TARA] commits with
// their reasons (old-format commits with their message), and "Changes of
// this commit": the file at <c>^ against <c>, both migrated by the app's
// callback, grouped by tab.

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { simpleGit } from "simple-git";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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
  it("git log of the project file, the newest `max` commits; `read` counts every commit of the file", async () => {
    const raw = vi.fn().mockResolvedValue({ success: true, data: record("a".repeat(40), "G", newFormat) + record("f".repeat(40), "N", "manual edit") });
    const page = await loadAuditHistory(raw, "/repo", "/repo/sub/m.tara.json", { max: 2 * HISTORY_PAGE });
    // no --skip: with --follow it counts commits of the repository (review 2026-12-28)
    expect(raw).toHaveBeenCalledWith(["log", "--follow", "--name-only", "-z", `--max-count=${2 * HISTORY_PAGE}`, HISTORY_FORMAT, "--", "sub/m.tara.json"]);
    expect(page.entries).toHaveLength(1);
    expect(page.read).toBe(2);
  });

  it("a git error is reported, not taken for an empty history", async () => {
    // a repository with commits (rev-parse HEAD answers), git log throws
    const raw = vi.fn(async (args: string[]) => {
      if (args[0] === "rev-parse") return { success: true, data: "abc\n" };
      throw new Error("x");
    });
    expect(await loadAuditHistory(raw, "/repo", "/repo/m.tara.json")).toEqual({ entries: [], read: 0, error: "x" });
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
    expect(res?.previous).toEqual({ kind: "same" });
    expect(res?.tabs.map((t) => [t.tab, t.count])).toEqual([["risks", 2]]);
  });

  it("a file before schema 7: compared as committed — no record looks new", async () => {
    const res = await loadCommitChanges(raw, "/repo", "/repo/m.tara.json", "old", migrateCommitPair);
    expect(res?.tabs.map((t) => [t.tab, t.count])).toEqual([["risks", 2]]);
  });

  it("null when the file cannot be read at the commit", async () => {
    expect(await loadCommitChanges(raw, "/repo", "/repo/m.tara.json", "nope", migrateCommitPair)).toBeNull();
    expect(await loadCommitChanges(raw, "/repo", "/repo/m.tara.json", "broken", migrateCommitPair)).toBeNull();
  });
});

// Second review of the other instance (2026-12-28): "first version" also
// stood for an unreadable or renamed predecessor, and the history lost the
// commits before a rename. Against a real git.
const hasGit = process.platform !== "win32" && spawnSync("git", ["--version"]).status === 0;
describe.skipIf(!hasGit)("history and changes against a real git: new, renamed, root, unreadable", () => {
  let root = "";
  let repo = "";
  const env = {
    ...process.env,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Ann Example",
    GIT_AUTHOR_EMAIL: "ann@example.com",
    GIT_COMMITTER_NAME: "Ann Example",
    GIT_COMMITTER_EMAIL: "ann@example.com",
  };
  const git = (args: string[], input?: string) => spawnSync("git", args, { cwd: repo, env: { ...env, HOME: root }, encoding: "utf8", input });
  const raw = async (args: string[]) => {
    const r = git(args);
    return r.status === 0 ? { success: true, data: r.stdout } : { success: false, error: r.stderr };
  };
  const project = JSON.parse(readFileSync(join(__dirname, "../../../../fixtures/component-0.21/SmokeDetectorCase.tara.json"), "utf8"));
  // hazards live outside the DiffService — the fixture has none
  project.hazards = {
    hazards: [
      { id: "H-1", title: "Burn from the housing" },
      { id: "H-2", title: "Alarm stays silent" },
    ],
    relations: [],
  };
  const commit = (round: string) => git(["commit", "-q", "-F", "-"], generateCommitMessage({ ...base, round, reasons: [{ tab: "risks", count: 1, text: round, categories: ["other"] }] }));
  const hashes: string[] = [];
  const head = () => git(["rev-parse", "HEAD"]).stdout.trim();

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "taraflow-history-"));
    repo = join(root, "repo");
    spawnSync("git", ["init", "-q", repo], { env });
    // 1: the repository's first commit holds the file
    writeFileSync(join(repo, "old.tara.json"), JSON.stringify(project, null, 2));
    git(["add", "old.tara.json"]);
    commit("Initial Assessment");
    hashes.push(head());
    // 2: a risk note changed
    project.risks.risks[0].note = "after the workshop";
    writeFileSync(join(repo, "old.tara.json"), JSON.stringify(project, null, 2));
    git(["add", "old.tara.json"]);
    commit("Detail Review");
    hashes.push(head());
    // 3: renamed, and a hazard-free change on the way
    git(["mv", "old.tara.json", "machine.tara.json"]);
    project.risks.risks[0].note = "renamed and changed";
    writeFileSync(join(repo, "machine.tara.json"), JSON.stringify(project, null, 2));
    git(["add", "machine.tara.json"]);
    commit("Refinement");
    hashes.push(head());
    // 4: a broken file committed, then 5: fixed again
    writeFileSync(join(repo, "machine.tara.json"), "{ broken");
    git(["add", "machine.tara.json"]);
    commit("Broken");
    writeFileSync(join(repo, "machine.tara.json"), JSON.stringify(project, null, 2));
    git(["add", "machine.tara.json"]);
    commit("Fixed");
    hashes.push(head());
  });
  afterAll(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it("the history follows the rename; each commit names the file's path then", async () => {
    const page = await loadAuditHistory(raw, repo, join(repo, "machine.tara.json"));
    expect(page.entries.map((e) => [e.round, e.path])).toEqual([
      ["Fixed", "machine.tara.json"],
      ["Broken", "machine.tara.json"],
      ["Refinement", "machine.tara.json"],
      ["Detail Review", "old.tara.json"],
      ["Initial Assessment", "old.tara.json"],
    ]);
    expect(page.read).toBe(5);
    expect(page.entries[0].reasons[0].text).toBe("Fixed");
  });

  it("a commit before the rename: compared under its path then", async () => {
    const res = await loadCommitChanges(raw, repo, join(repo, "machine.tara.json"), hashes[1], migrateCommitPair, "old.tara.json");
    expect(res?.previous).toEqual({ kind: "same" });
    expect(res?.tabs.map((t) => [t.tab, t.count])).toEqual([["risks", 1]]);
  });

  it("the renaming commit: compared with the old name", async () => {
    const res = await loadCommitChanges(raw, repo, join(repo, "machine.tara.json"), hashes[2], migrateCommitPair, "machine.tara.json");
    expect(res?.previous).toEqual({ kind: "renamed", from: "old.tara.json" });
    expect(res?.tabs.map((t) => [t.tab, t.count])).toEqual([["risks", 1]]);
  });

  it("the repository's first commit: every value new — the uncovered fields too, per record", async () => {
    const res = await loadCommitChanges(raw, repo, join(repo, "machine.tara.json"), hashes[0], migrateCommitPair, "old.tara.json");
    expect(res?.previous).toEqual({ kind: "root" });
    const tabs = new Map(res!.tabs.map((t) => [t.tab, t]));
    // hazards are outside the DiffService: listed, each one new
    const hazardCount = project.hazards.hazards.length;
    expect(hazardCount).toBeGreaterThan(1);
    expect(tabs.get("hazards")!.added).toBeGreaterThanOrEqual(hazardCount);
    expect(tabs.get("hazards")!.modified).toBe(0);
  });

  it("an unreadable predecessor is not a first version", async () => {
    const res = await loadCommitChanges(raw, repo, join(repo, "machine.tara.json"), hashes[3], migrateCommitPair, "machine.tara.json");
    expect(res).toEqual({ tabs: [], previous: { kind: "unreadable" } });
  });
});

// Fourth review of the other instance (2026-12-28): git quotes a non-ASCII
// path in --name-only / --name-status output (core.quotePath) — the history
// read "T\303\274rsteuerung…" and every commit was unreadable; and --skip with
// --follow counts commits of the repository, so paging lost the rename and
// commits went missing without a sign. Against a real git.
describe.skipIf(!hasGit)("history against a real git: non-ASCII names, paging across a rename", () => {
  let root = "";
  let repo = "";
  const env = {
    ...process.env,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Ann Example",
    GIT_AUTHOR_EMAIL: "ann@example.com",
    GIT_COMMITTER_NAME: "Ann Example",
    GIT_COMMITTER_EMAIL: "ann@example.com",
  };
  const git = (args: string[], input?: string) => spawnSync("git", args, { cwd: repo, env: { ...env, HOME: root }, encoding: "utf8", input });
  const raw = async (args: string[]) => {
    const r = git(args);
    return r.status === 0 ? { success: true, data: r.stdout } : { success: false, error: r.stderr };
  };
  const project = JSON.parse(readFileSync(join(__dirname, "../../../../fixtures/component-0.21/SmokeDetectorCase.tara.json"), "utf8"));
  const tara = (round: string) =>
    git(["commit", "-q", "-F", "-"], generateCommitMessage({ ...base, round, reasons: [{ tab: "risks", count: 1, text: round, categories: ["other"] }] }));
  const write = (name: string, note: string) => {
    project.risks.risks[0].note = note;
    writeFileSync(join(repo, name), JSON.stringify(project, null, 2));
    git(["add", "--", name]);
  };
  const other = (n: number) => {
    writeFileSync(join(repo, "README.md"), `other ${n}\n`);
    git(["add", "README.md"]);
    git(["commit", "-q", "-m", `docs: other ${n}`]);
  };

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "taraflow-history-z-"));
    repo = join(root, "repo");
    spawnSync("git", ["init", "-q", repo], { env });
    // five commits as Türsteuerung.tara.json, foreign commits in between
    for (let i = 1; i <= 5; i++) {
      write("Türsteuerung.tara.json", `v${i}`);
      tara(`Round ${i}`);
      other(i);
    }
    // renamed to another non-ASCII name, four more
    git(["mv", "Türsteuerung.tara.json", "Tür-Steuerung ä.tara.json"]);
    write("Tür-Steuerung ä.tara.json", "v6");
    tara("Round 6");
    for (let i = 7; i <= 9; i++) {
      other(i);
      write("Tür-Steuerung ä.tara.json", `v${i}`);
      tara(`Round ${i}`);
    }
  });
  afterAll(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  const file = () => join(repo, "Tür-Steuerung ä.tara.json");
  const rounds = (n: number) => Array.from({ length: n }, (_, i) => `Round ${n - i}`);

  it("the paths come unquoted: the current name and the old one", async () => {
    const { entries } = await loadAuditHistory(raw, repo, file());
    expect(entries.map((e) => e.round)).toEqual(rounds(9));
    expect(entries[0].path).toBe("Tür-Steuerung ä.tara.json");
    expect(entries[entries.length - 1].path).toBe("Türsteuerung.tara.json");
  });

  it("changes of a commit under a non-ASCII name, and of the renaming commit", async () => {
    const { entries } = await loadAuditHistory(raw, repo, file());
    const byRound = new Map(entries.map((e) => [e.round, e]));
    const before = await loadCommitChanges(raw, repo, file(), byRound.get("Round 3")!.hash, migrateCommitPair, byRound.get("Round 3")!.path);
    expect(before?.previous).toEqual({ kind: "same" });
    expect(before?.tabs.map((t) => [t.tab, t.count])).toEqual([["risks", 1]]);
    const renaming = await loadCommitChanges(raw, repo, file(), byRound.get("Round 6")!.hash, migrateCommitPair, byRound.get("Round 6")!.path);
    expect(renaming?.previous).toEqual({ kind: "renamed", from: "Türsteuerung.tara.json" });
    expect(renaming?.tabs.map((t) => [t.tab, t.count])).toEqual([["risks", 1]]);
  });

  it("paging across the rename with foreign commits in between: complete, in order, no duplicates", async () => {
    // what the hook does: ask for the newest 3, 6, 9 … until fewer come back
    const pageSize = 3;
    let max = pageSize;
    let page = await loadAuditHistory(raw, repo, file(), { max });
    const seen: string[][] = [page.entries.map((e) => e.round)];
    while (page.read === max) {
      max += pageSize;
      page = await loadAuditHistory(raw, repo, file(), { max });
      seen.push(page.entries.map((e) => e.round));
    }
    expect(seen[seen.length - 1]).toEqual(rounds(9));
    // every page is the newest part of the full list
    for (const s of seen) expect(s).toEqual(rounds(9).slice(0, s.length));
  });
});

// Fifth review (2026-12-28): through simple-git — the app's runner
// (GitServiceMain.raw) — `rev-parse --verify --quiet <c>^` on a root commit
// exits non-zero without a word, and simple-git counts that as success with no
// output: the first commit said "File added in this commit". And a failed git
// log is not "no commits".
describe.skipIf(!hasGit)("history through simple-git (the app's git runner)", () => {
  let root = "";
  let repo = "";
  // GitServiceMain.raw: simple-git's raw, a rejection → success: false
  const appRaw = async (args: string[]) => {
    try {
      return { success: true, data: await simpleGit(repo).raw(args) };
    } catch (error) {
      return { success: false, error: `Git command failed: ${error}` };
    }
  };

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "taraflow-history-sg-"));
    repo = join(root, "repo");
    const env = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", HOME: root, GIT_AUTHOR_NAME: "A", GIT_AUTHOR_EMAIL: "a@example.com", GIT_COMMITTER_NAME: "A", GIT_COMMITTER_EMAIL: "a@example.com" };
    spawnSync("git", ["init", "-q", repo], { env });
    const project = JSON.parse(readFileSync(join(__dirname, "../../../../fixtures/component-0.21/SmokeDetectorCase.tara.json"), "utf8"));
    writeFileSync(join(repo, "m.tara.json"), JSON.stringify(project, null, 2));
    spawnSync("git", ["add", "m.tara.json"], { cwd: repo, env });
    spawnSync("git", ["commit", "-q", "-F", "-"], { cwd: repo, env, input: generateCommitMessage({ ...base, round: "Initial Assessment" }) });
  });
  afterAll(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it("the repository's first commit is told as such", async () => {
    const { entries } = await loadAuditHistory(appRaw, repo, join(repo, "m.tara.json"));
    expect(entries).toHaveLength(1);
    const res = await loadCommitChanges(appRaw, repo, join(repo, "m.tara.json"), entries[0].hash, migrateCommitPair, entries[0].path);
    expect(res?.previous).toEqual({ kind: "root" });
  });

  it("a failed git log is an error, not an empty history", async () => {
    const failingLog = async (args: string[]) =>
      args[0] === "rev-parse" ? appRaw(args) : { success: false, error: "fatal: not a git repository" };
    const page = await loadAuditHistory(failingLog, repo, join(repo, "m.tara.json"));
    expect(page).toEqual({ entries: [], read: 0, error: "fatal: not a git repository" });
    expect(await loadAuditHistory(async () => ({ success: true, data: "" }), repo, join(repo, "m.tara.json"))).toEqual({ entries: [], read: 0 });
  });
});

// Sixth review (2026-12-28): in a fresh repository git log fails ("your current
// branch does not have any commits yet") — the history showed that as an error
// instead of "No audit commit of this file yet".
describe.skipIf(!hasGit)("history of a fresh repository (simple-git)", () => {
  let root = "";
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "taraflow-history-fresh-"));
    spawnSync("git", ["init", "-q", join(root, "repo")], { env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", HOME: root } });
    writeFileSync(join(root, "repo", "m.tara.json"), "{}");
  });
  afterAll(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it("no commit yet: an empty history, no error", async () => {
    const repo = join(root, "repo");
    const appRaw = async (args: string[]) => {
      try {
        return { success: true, data: await simpleGit(repo).raw(args) };
      } catch (error) {
        return { success: false, error: `Git command failed: ${error}` };
      }
    };
    expect(await loadAuditHistory(appRaw, repo, join(repo, "m.tara.json"))).toEqual({ entries: [], read: 0 });
  });

  it("a failing git log in a repository with commits stays an error", async () => {
    const raw = async (args: string[]) =>
      args[0] === "rev-parse" ? { success: true, data: "abc123\n" } : { success: false, error: "fatal: bad object" };
    expect((await loadAuditHistory(raw, "/repo", "/repo/m.tara.json")).error).toBe("fatal: bad object");
  });
});

