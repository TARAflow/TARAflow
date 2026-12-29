// ==================== RESOLVE A REMOTE REF — TESTS ====================
// Manual test 2026-11-17: "Resolve" on a source reference said "Could not
// reach <host>" for every failure. git's message is classified now, git
// never waits on a prompt, and the message carries no credentials.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classifyRemoteError, resolveRemoteRef } from "../ipc/remote-ref";

let dir = "";
let head = "";
const git = (...args: string[]) => execFileSync("git", args, { cwd: dir }).toString().trim();

// The tests must not depend on the machine's git configuration in the
// environment (review 2026-11-20: a container's GIT_CONFIG_KEY_n with
// url.<base>.insteadOf made four of them fail). Set aside here, restored after.
const saved: Record<string, string | undefined> = {};
const isGitConfigVar = (k: string) => /^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+|PARAMETERS|GLOBAL|SYSTEM|NOSYSTEM)$/.test(k);

beforeAll(() => {
  for (const k of Object.keys(process.env).filter(isGitConfigVar)) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  dir = mkdtempSync(join(tmpdir(), "remote-ref-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("config", "commit.gpgsign", "false");
  writeFileSync(join(dir, "a.txt"), "1");
  git("add", "a.txt");
  git("commit", "-q", "-m", "first");
  head = git("rev-parse", "HEAD");
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  for (const k of Object.keys(process.env).filter(isGitConfigVar)) delete process.env[k];
  Object.assign(process.env, Object.fromEntries(Object.entries(saved).filter(([, v]) => v !== undefined)));
});

describe("classifyRemoteError", () => {
  it.each([
    ["remote: Repository not found.\nfatal: repository 'https://github.com/o/x.git/' not found", "not_found"],
    ["fatal: '/tmp/nope' does not appear to be a git repository", "not_found"],
    ["fatal: could not read Username for 'https://github.com': terminal prompts disabled", "no_access"],
    ["git@github.com: Permission denied (publickey).", "no_access"],
    ["fatal: unable to access 'https://h/x.git/': The requested URL returned error: 403", "no_access"],
    ["fatal: unable to access 'https://h/x.git/': Could not resolve host: h", "offline"],
    ["ssh: connect to host h port 22: Connection timed out", "offline"],
    ["fatal: unable to access 'https://127.0.0.1:1/x.git/': Failed to connect to 127.0.0.1 port 1: Connection refused", "offline"],
    ["block timeout reached", "timeout"],
    ["something else", "unknown"],
  ])("%s → %s", (message, failure) => {
    expect(classifyRemoteError(message)).toBe(failure);
  });
});

describe("resolveRemoteRef", () => {
  it("a reachable repository: the ref's commit", async () => {
    const r = await resolveRemoteRef(dir, "main");
    expect(r).toMatchObject({ success: true, data: { reachable: true, sha: head } });
  });

  it("reached, but no such ref: sha null", async () => {
    const r = await resolveRemoteRef(dir, "no-such-tag");
    expect(r).toMatchObject({ success: true, data: { reachable: true, sha: null } });
  });

  it("no repository there: not_found", async () => {
    const r = await resolveRemoteRef(join(dir, "missing"), "main");
    expect(r).toMatchObject({ success: false, data: { reachable: false, failure: "not_found" } });
  });

  // git configuration from the environment (company / CI setups): a URL
  // rewrite does not stop the Resolve
  it("git configuration in the environment (url.insteadOf): still resolved", async () => {
    process.env.GIT_CONFIG_COUNT = "1";
    process.env.GIT_CONFIG_KEY_0 = "url.https://mirror.example/.insteadOf";
    process.env.GIT_CONFIG_VALUE_0 = "https://github.invalid/";
    try {
      const r = await resolveRemoteRef(dir, "main");
      expect(r).toMatchObject({ success: true, data: { reachable: true, sha: head } });
    } finally {
      delete process.env.GIT_CONFIG_COUNT;
      delete process.env.GIT_CONFIG_KEY_0;
      delete process.env.GIT_CONFIG_VALUE_0;
    }
  });

  it("the message carries no credentials of the URL", async () => {
    const r = await resolveRemoteRef("https://user:s3cret@127.0.0.1:1/x.git", "main", 5000);
    expect(r.success).toBe(false);
    expect(r.error ?? "").not.toContain("s3cret");
    expect(r.data.failure).toBe("offline");
  });
});

// 0.22 item 35b: the URL and the ref of the renderer are checked before git runs.
import { remoteRefRefusal } from "../ipc/remote-ref";
describe("remoteRefRefusal", () => {
  it("refuses options, remote helpers and file: URLs; a ref that is an option", () => {
    expect(remoteRefRefusal("--upload-pack=touch /tmp/x", "main")).toMatch(/may not start with -/);
    expect(remoteRefRefusal("ext::sh -c touch% /tmp/x", "main")).toMatch(/remote helpers/);
    expect(remoteRefRefusal("file:///etc", "main")).not.toBeNull();
    expect(remoteRefRefusal("https://example.com/r.git", "--exec=x")).toMatch(/may not start with -/);
    expect(remoteRefRefusal("https://example.com/r.git", "")).toBe("no ref");
  });
  it("allows https / ssh URLs and an absolute local path", () => {
    expect(remoteRefRefusal("https://example.com/r.git", "v1.0")).toBeNull();
    expect(remoteRefRefusal("git@example.com:team/r.git", "refs/tags/v1")).toBeNull();
    expect(remoteRefRefusal("/srv/git/r.git", "main")).toBeNull();
  });
  it("resolveRemoteRef answers a refusal without running git", async () => {
    const r = await resolveRemoteRef("--upload-pack=x", "main");
    expect(r.success).toBe(false);
    expect(r.error).toMatch(/^refused: /);
  });
});
