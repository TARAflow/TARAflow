// ==================== AUDIT COMMIT — MESSAGE SIZE ====================
// 0.21 examples (2026-12-24): the audit commit of SmokeDetector failed with
// "spawn E2BIG" — the message went through `git commit -m`, and one argument
// is limited to 128 KB on Linux. The message goes through a file now.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { simpleGit } from "simple-git";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/credential-service-main", () => ({ credentialService: {} }));

import { GitService } from "../services/git-service-main";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const config: any = { author: { name: "Test Author", email: "author@example.com" }, signing: { enabled: false } };

let repo: string;
beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "taraflow-commit-test-"));
  const git = simpleGit(repo);
  await git.init();
  await git.addConfig("commit.gpgsign", "false");
  await writeFile(join(repo, "a.tara.json"), "{}\n");
  await writeFile(join(repo, "other.txt"), "x\n");
  await git.add(["a.tara.json", "other.txt"]);
});
afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("GitService.commit", () => {
  it("commits a message larger than one command-line argument may be, path-scoped", async () => {
    const line = "- Data flow DF-1: description: (none) → Sends the measured smoke density to the main controller\n";
    const message = "audit: SmokeDetector converted\n\n" + line.repeat(4000); // ~400 KB
    expect(message.length).toBeGreaterThan(300_000);

    const result = await new GitService(repo).commit(message, config, false, ["a.tara.json"]);
    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
    expect(result.data?.commit).toBeTruthy();

    const git = simpleGit(repo);
    const stored = await git.raw(["log", "-1", "--format=%B"]);
    expect(stored.trimEnd()).toBe(message.trimEnd());
    const files = await git.raw(["show", "--name-only", "--format=", "HEAD"]);
    expect(files.trim()).toBe("a.tara.json");
  });
});
