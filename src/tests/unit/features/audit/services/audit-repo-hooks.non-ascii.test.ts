// Review of the other instance (2026-12-28): git quotes a non-ASCII path in
// `git diff --cached --name-only` ("T\303\274r.tara.json" with the quotes), so
// it no longer ended in .tara.json — for such a file the managed hooks did
// not run at all: a secret went through the pre-commit hook, an invalid
// message through the commit-msg hook. HOOKS_VERSION 5 reads the paths
// unquoted. Real git, both hooks installed, an ASCII and a non-ASCII name.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hookScript, MANAGED_HOOKS } from "features/audit/services/audit-repo-hooks";

const VALID = [
  "[TARA] Detail Review",
  "",
  "- Threats: Review finding RF-12",
  "",
  "Changed-Tabs: Threats (1)",
  "Reason: threats=review",
  "Affected-Phases: Threats",
  "Batch-Size: 1",
  "Author: X",
  "Date: 2026-01-01T00:00:00Z",
].join("\n");
// built, so the repository's own secret scan does not take the test for a leak
const SECRET = `{"pass${"word"}": "hunter2-not-real"}`;

const hasGit = process.platform !== "win32" && spawnSync("git", ["--version"]).status === 0;

describe.skipIf(!hasGit)("managed hooks — project files with a non-ASCII name (real git)", () => {
  let root = "";
  let repo = "";
  const env = () => ({
    ...process.env,
    HOME: root,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "T",
    GIT_AUTHOR_EMAIL: "t@example.com",
    GIT_COMMITTER_NAME: "T",
    GIT_COMMITTER_EMAIL: "t@example.com",
  });
  const git = (args: string[], input?: string) => spawnSync("git", args, { cwd: repo, env: env(), encoding: "utf8", input });
  const commit = (name: string, content: string, message: string) => {
    writeFileSync(join(repo, name), content);
    git(["add", "--", name]);
    return git(["commit", "-q", "-F", "-"], message);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "taraflow-hooks-z-"));
    repo = join(root, "repo");
    spawnSync("git", ["init", "-q", repo], { env: env() });
    for (const name of MANAGED_HOOKS) {
      const hook = join(repo, ".git", "hooks", name);
      writeFileSync(hook, hookScript(name));
      chmodSync(hook, 0o755);
    }
  });
  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it.each(["Tuer.tara.json", "Tür.tara.json", "sub/Prüfstand ä.tara.json"])("%s: a valid commit passes", (name) => {
    if (name.includes("/")) mkdirSync(join(repo, "sub"), { recursive: true });
    const r = commit(name, '{"v":1}', VALID);
    expect(r.stderr).not.toContain("taraflow");
    expect(r.status).toBe(0);
  });

  it.each(["Tuer.tara.json", "Tür.tara.json"])("%s: a secret is blocked (pre-commit)", (name) => {
    const r = commit(name, SECRET, VALID);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(`possible secret in ${name}`);
  });

  it.each(["Tuer.tara.json", "Tür.tara.json"])("%s: an invalid message is blocked (commit-msg)", (name) => {
    const r = commit(name, '{"v":1}', "just a text");
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("taraflow");
  });

  it("a commit without any project file stays free-form", () => {
    const r = commit("README.md", "x", "docs: anything");
    expect(r.status).toBe(0);
  });
});
