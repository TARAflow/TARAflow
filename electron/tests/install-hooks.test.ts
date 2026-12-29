// ==================== INSTALL HOOKS (MAIN PROCESS) ====================
// 0.22 item 35b (main-process-path-scope.md §2.3): the managed hooks are
// written by the main process — mode 755, then core.hooksPath. A symlinked
// .tara, .tara/hooks or hook file is refused (review 2026-12-29). Real git.
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runInstallHooks } from "../ipc/git-fixed-ops";
import { HOOKS_PATH_REL, MANAGED_HOOKS, hookScript } from "../../src/features/audit/services/audit-repo-hooks";

const hasGit = spawnSync("git", ["--version"]).status === 0;
let root: string;
let repo: string;

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "taraflow-hooks-")));
  repo = join(root, "repo");
  await mkdir(repo);
  if (hasGit) spawnSync("git", ["init", "-q", repo]);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const hooksPath = () =>
  spawnSync("git", ["config", "--get", "core.hooksPath"], { cwd: repo, encoding: "utf8" }).stdout.trim();

describe.skipIf(!hasGit)("runInstallHooks", () => {
  it("writes both hooks, executable, and sets core.hooksPath", async () => {
    const res = await runInstallHooks(repo);
    expect(res.code).toBe(0);
    for (const name of MANAGED_HOOKS) {
      const file = join(repo, ".tara/hooks", name);
      expect(await readFile(file, "utf8")).toBe(hookScript(name));
      if (process.platform !== "win32") expect((await stat(file)).mode & 0o777).toBe(0o755);
    }
    expect(hooksPath()).toBe(HOOKS_PATH_REL);
  });

  it("overwrites an outdated hook", async () => {
    await mkdir(join(repo, ".tara/hooks"), { recursive: true });
    await writeFile(join(repo, ".tara/hooks/pre-commit"), "#!/bin/sh\nexit 0\n");
    expect((await runInstallHooks(repo)).code).toBe(0);
    expect(await readFile(join(repo, ".tara/hooks/pre-commit"), "utf8")).toBe(hookScript("pre-commit"));
  });

  it.each([
    ["a symlinked .tara", async () => symlink(join(root, "elsewhere"), join(repo, ".tara"))],
    ["a symlinked .tara/hooks", async () => {
      await mkdir(join(repo, ".tara"));
      await symlink(join(root, "elsewhere"), join(repo, ".tara/hooks"));
    }],
    ["a symlinked hook file", async () => {
      await mkdir(join(repo, ".tara/hooks"), { recursive: true });
      await symlink(join(root, "elsewhere/victim"), join(repo, ".tara/hooks/commit-msg"));
    }],
  ])("%s is refused and nothing is written outside", async (_label, arrange) => {
    await mkdir(join(root, "elsewhere"));
    await writeFile(join(root, "elsewhere/victim"), "keep");
    await arrange();
    const res = await runInstallHooks(repo);
    expect(res.code).toBe(128);
    expect(res.stderr).toMatch(/^refused: /);
    expect(await readFile(join(root, "elsewhere/victim"), "utf8")).toBe("keep");
    await expect(lstat(join(root, "elsewhere/commit-msg"))).rejects.toThrow();
    expect(hooksPath()).toBe("");
  });
});
