// ==================== STATEFUL GIT CALLS — ARGUMENTS FROM THE RENDERER ====================
// 0.22 item 35a (main-process-path-scope.md §2.2): stage, commit, branch,
// remote and push take names and paths from the renderer. Real git: a path
// is taken literally, an option or a path outside the repository is refused,
// and `checkoutBranch` with the name of a file does not reset that file
// (review of the other instance, 2026-12-29: `git checkout f` did).
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { simpleGit } from "simple-git";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/credential-service-main", () => ({ credentialService: {} }));

import { GitService } from "../services/git-service-main";
import {
  branchNameRefusal,
  confirmedRemoteUrlRefusal,
  literalPaths,
  relPathRefusal,
  remoteNameRefusal,
  remoteUrlRefusal,
} from "../ipc/git-arg-checks";
import { readFileSync, readdirSync, statSync } from "node:fs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const config: any = { author: { name: "Test Author", email: "author@example.com" }, signing: { enabled: false } };

describe("argument checks", () => {
  it("paths: relative, inside, no option, no pathspec magic — then literal", () => {
    expect(relPathRefusal("a.tara.json")).toBeNull();
    expect(relPathRefusal("sub/Tür m.tara.json")).toBeNull();
    for (const bad of ["", "-x", "--output=/tmp/x", ":(glob)*", "/etc/passwd", "C:\\x", "../x", "a/../../x", "a\nb"])
      expect(relPathRefusal(bad), bad).not.toBeNull();
    expect(literalPaths(["a.tara.json", ".gitignore"])).toEqual({ paths: [":(literal)a.tara.json", ":(literal).gitignore"] });
    expect(literalPaths([])).toEqual({ refused: "no paths" });
    expect(literalPaths("a")).toEqual({ refused: "no paths" });
  });
  it("branch names: the form git allows, never an option", () => {
    for (const ok of ["main", "feature/0.22-en18031", "audit/round-2"]) expect(branchNameRefusal(ok), ok).toBeNull();
    for (const bad of ["", "-b", "--orphan", "HEAD", "@", "a..b", "a b", "a~1", "a^", "a:b", "a?", "a*", "a[", "a\\b", "/a", "a/", "a.", "a.lock", ".a", "a/.b", "a@{1}", "a//b"])
      expect(branchNameRefusal(bad), bad).not.toBeNull();
  });
  it("remotes: a name, and https / http / ssh / scp URLs only", () => {
    expect(remoteNameRefusal("origin")).toBeNull();
    for (const bad of ["", "-o", ".x", "a b", "--upload-pack=x"]) expect(remoteNameRefusal(bad), bad).not.toBeNull();
    for (const ok of ["https://example.com/org/repo.git", "http://host/x", "ssh://git@host:22/x.git", "git@github.com:org/repo.git", "host.example:repo"])
      expect(remoteUrlRefusal(ok), ok).toBeNull();
    for (const bad of ["", "ext::sh -c touch% /tmp/x", "fd::3", "file:///tmp/x", "file:x", "--upload-pack=x", "/srv/repo.git", "C:\\repo", "\\\\server\\share\\repo", "./repo", "https://a\nb"])
      expect(remoteUrlRefusal(bad), bad).not.toBeNull();
  });
});

describe("origin only after confirmation (step 2b)", () => {
  it("a confirmed URL may also be an absolute local or network path — still no helper, option or file: URL", () => {
    for (const ok of ["https://example.com/x.git", "git@host:x.git", "/srv/audit.git", "C:\\audit\\repo.git", "D:/audit.git", "\\\\server\\share\\audit.git"])
      expect(confirmedRemoteUrlRefusal(ok), ok).toBeNull();
    for (const bad of ["", "ext::sh -c x", "file:///srv/x", "-u", "./relative", "relative/path", "/srv/a\nb"])
      expect(confirmedRemoteUrlRefusal(bad), bad).not.toBeNull();
  });

  it("no channel adds a remote on the renderer's word, and the renderer calls none (guard)", () => {
    // vitest runs from the repository root
    const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
    expect(read("electron/ipc/git-handlers.ts")).not.toMatch(/"git:addRemote"/);
    expect(read("electron/preload.ts")).not.toMatch(/git:addRemote|addRemote:/);
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) return name === "tests" ? [] : walk(p);
        return /\.(ts|tsx)$/.test(name) ? [p] : [];
      });
    const callers = walk(join(process.cwd(), "src")).filter((f) => /\.addRemote\(/.test(readFileSync(f, "utf8")));
    expect(callers).toEqual([]);
  });
});

describe("GitService with arguments from the renderer (real git)", () => {
  let repo: string;
  let git: ReturnType<typeof simpleGit>;
  beforeEach(async () => {
    repo = await mkdtemp(join(tmpdir(), "taraflow-scope-test-"));
    git = simpleGit(repo);
    await git.init();
    await git.addConfig("commit.gpgsign", "false");
    await writeFile(join(repo, "a.tara.json"), "{}\n");
    await writeFile(join(repo, "f"), "committed\n");
    await git.add(["a.tara.json", "f"]);
    await git.addConfig("user.name", "T");
    await git.addConfig("user.email", "t@example.com");
    await git.commit("init");
  });
  afterEach(async () => {
    await rm(repo, { recursive: true, force: true });
  });

  // "[a].tara.json": a glob that would match a.tara.json, and a valid file
  // name on Windows too ("*" is not — CI 19fd6027).
  it("stage and commit take the path literally; a glob is a name, not a pattern", async () => {
    await writeFile(join(repo, "a.tara.json"), '{"v":2}\n');
    await writeFile(join(repo, "[a].tara.json"), "{}\n");
    const s = new GitService(repo);
    expect((await s.stage(["a.tara.json"])).success).toBe(true);
    const c = await s.commit("[TARA] R\n", config, false, ["a.tara.json"]);
    expect(c.error).toBeUndefined();
    expect((await git.raw(["show", "--name-only", "--format=", "HEAD"])).trim()).toBe("a.tara.json");
    // "[a].tara.json" names exactly that file — not a.tara.json, changed again
    await writeFile(join(repo, "a.tara.json"), '{"v":3}\n');
    expect((await s.stage(["[a].tara.json"])).success).toBe(true);
    expect((await git.raw(["diff", "--cached", "--name-only"])).trim()).toBe("[a].tara.json");
  });

  it("stage and commit refuse an option and a path outside the repository", async () => {
    const s = new GitService(repo);
    expect((await s.stage(["--all"])).error).toMatch(/^refused:/);
    expect((await s.stage(["../x"])).error).toMatch(/^refused:/);
    expect((await s.commit("m", config, false, ["--amend"])).error).toMatch(/^refused:/);
  });

  it("checkoutBranch with the name of a file changes nothing (review 2026-12-29)", async () => {
    await writeFile(join(repo, "f"), "unsaved change\n");
    const r = await new GitService(repo).checkoutBranch("f");
    expect(r.success).toBe(false);
    expect(await readFile(join(repo, "f"), "utf8")).toBe("unsaved change\n");
  });

  it("checkoutBranch switches to an existing branch; createBranch refuses an option", async () => {
    const s = new GitService(repo);
    expect((await s.createBranch("-f", false)).error).toMatch(/^refused:/);
    expect((await s.createBranch("audit/round-2", false)).success).toBe(true);
    expect((await s.checkoutBranch("audit/round-2")).success).toBe(true);
    expect((await git.raw(["branch", "--show-current"])).trim()).toBe("audit/round-2");
  });

  it("addRemote refuses a remote helper and — unconfirmed — a local path; push refuses an option as remote or branch", async () => {
    const s = new GitService(repo);
    expect((await s.addRemote("origin", "ext::sh -c touch% /tmp/pwned")).error).toMatch(/^refused:/);
    expect((await s.addRemote("origin", "/srv/other.git")).error).toMatch(/^refused:/);
    expect((await git.getRemotes()).length).toBe(0);
    expect((await s.addRemote("backup", "/srv/other.git", { confirmed: true })).success).toBe(true);
    expect((await s.addRemote("x", "ext::sh -c touch% /tmp/pwned", { confirmed: true })).error).toMatch(/^refused:/);
    expect((await s.addRemote("origin", "https://example.com/org/repo.git")).success).toBe(true);
    expect((await s.push("--upload-pack=touch /tmp/pwned", "main")).error).toMatch(/^refused:/);
    expect((await s.push("origin", "--force")).error).toMatch(/^refused:/);
  });
});
