// ==================== GIT CALLS WITH FIXED ARGUMENTS — TESTS ====================
// Roadmap 0.20: the repository changes the renderer needs run through
// git:fixedOp with arguments fixed in the main process; the renderer's
// adapter maps exactly its old argument lists onto them.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { FIXED_GIT_OPS, isFixedGitOp, restoreFileRefusal, runFixedGitOp, runRestoreFile } from "../ipc/git-fixed-ops";
import { refuseGitArgs } from "../ipc/git-arg-policy";
import { fixedOpOf } from "../../src/features/audit/services/audit-git-adapters";

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("fixed git operations", () => {
  it("the renderer adapter maps exactly the main process's argument lists", () => {
    for (const [op, args] of Object.entries(FIXED_GIT_OPS)) expect(fixedOpOf([...args])).toBe(op);
    expect(fixedOpOf(["config", "core.hooksPath", "/tmp/evil"])).toBeUndefined();
    expect(fixedOpOf(["fetch", "--quiet", "--tags", "--upload-pack=x"])).toBeUndefined();
  });

  it("none of them passes the read-only policy — they need their own channel", () => {
    for (const args of Object.values(FIXED_GIT_OPS)) expect(refuseGitArgs([...args])).toEqual(expect.any(String));
  });

  it("only the known operation names", () => {
    expect(isFixedGitOp("setHooksPath")).toBe(true);
    expect(isFixedGitOp("raw")).toBe(false);
    expect(isFixedGitOp("toString")).toBe(false);
    expect(isFixedGitOp(undefined)).toBe(false);
  });

  it("initRepo and setHooksPath do what their name says, with the fixed value", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fixed-ops-"));
    dirs.push(dir);
    expect((await runFixedGitOp("initRepo", dir)).code).toBe(0);
    expect((await runFixedGitOp("setHooksPath", dir)).code).toBe(0);
    expect(execFileSync("git", ["config", "--get", "core.hooksPath"], { cwd: dir }).toString().trim()).toBe(FIXED_GIT_OPS.setHooksPath[2]);
    // untracking a hook file that is not tracked: --ignore-unmatch, exit 0
    expect((await runFixedGitOp("untrackHookFile", dir)).code).toBe(0);
  });
});

// 0.21 manual test C7: the audit's "Discard changes" ran `git checkout` through
// the read-only git:raw and was refused. It has its own channel now, with the
// one argument from the renderer checked and taken literally.
describe("restoreFile (audit: discard changes)", () => {
  const git = (dir: string, ...args: string[]) => execFileSync("git", args, { cwd: dir }).toString();

  it("refuses everything but one repo-relative project file", () => {
    expect(restoreFileRefusal("models/m.tara.json")).toBeNull();
    expect(restoreFileRefusal("models\\m.tara.json")).toBeNull();
    for (const bad of [
      "",
      undefined,
      42,
      "/etc/m.tara.json",
      "C:\\m.tara.json",
      "\\\\server\\m.tara.json",
      "../m.tara.json",
      "a/../../m.tara.json",
      "-f.tara.json",
      ":(glob)*.tara.json",
      "m.tara.json\n",
      "notes.txt",
    ]) {
      expect(restoreFileRefusal(bad), String(bad)).toEqual(expect.any(String));
    }
  });

  it("restores exactly that file to HEAD; a glob is taken literally and restores nothing", async () => {
    const dir = mkdtempSync(join(tmpdir(), "restore-file-"));
    dirs.push(dir);
    git(dir, "init", "-q");
    git(dir, "config", "user.email", "t@example.com");
    git(dir, "config", "user.name", "t");
    writeFileSync(join(dir, "a.tara.json"), "A0");
    writeFileSync(join(dir, "b.tara.json"), "B0");
    git(dir, "add", ".");
    git(dir, "commit", "-q", "-m", "init");
    writeFileSync(join(dir, "a.tara.json"), "A1");
    writeFileSync(join(dir, "b.tara.json"), "B1");

    const glob = await runRestoreFile(dir, "*.tara.json");
    expect(glob.code).not.toBe(0);
    expect(readFileSync(join(dir, "a.tara.json"), "utf8")).toBe("A1");

    expect((await runRestoreFile(dir, "a.tara.json")).code).toBe(0);
    expect(readFileSync(join(dir, "a.tara.json"), "utf8")).toBe("A0");
    expect(readFileSync(join(dir, "b.tara.json"), "utf8")).toBe("B1");

    const refused = await runRestoreFile(dir, "../b.tara.json");
    expect(refused.code).toBe(128);
    expect(refused.stderr).toMatch(/^refused:/);
  });
});
