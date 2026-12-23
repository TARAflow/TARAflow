// electron/ipc/git-handlers.ts
// ==================== GIT SERVICE ====================

import { ipcMain } from "electron";
import { simpleGit } from "simple-git";
import { GitService } from "../services/git-service-main";
import { rawGitInDir } from "./git-raw-in-dir";
import { refuseGitArgs } from "./git-arg-policy";
import { isFixedGitOp, runFixedGitOp, runRestoreFile } from "./git-fixed-ops";
import { resolveRemoteRef } from "./remote-ref";

let gitService: GitService;

/** Exposed so audit:verify (main.ts, for now) can fall back to the bound repo. */
export function getGitService(): GitService | undefined {
  return gitService;
}

export function registerGitHandlers() {
  // Repository
  ipcMain.handle("git:isRepository", async () => {
    if (!gitService) gitService = new GitService(".");
    return await gitService.isRepository();
  });

  ipcMain.handle("git:initRepository", async () => {
    if (!gitService) gitService = new GitService(".");
    return await gitService.initRepository();
  });

  // Status
  ipcMain.handle("git:getStatus", async () => {
    return await gitService.getStatus();
  });

  ipcMain.handle("git:isClean", async () => {
    return await gitService.isClean();
  });

  // Commit
  ipcMain.handle("git:stage", (_e, relPaths) => gitService.stage(relPaths));

  ipcMain.handle("git:commit", (_e, m, cfg, sign, relPaths) =>
    gitService.commit(m, cfg, sign, relPaths),
  );

  // Branches
  ipcMain.handle("git:getBranches", async () => {
    return await gitService.getBranches();
  });

  ipcMain.handle("git:getCurrentBranch", async () => {
    return await gitService.getCurrentBranch();
  });

  ipcMain.handle("git:createBranch", async (_, name, checkout) => {
    return await gitService.createBranch(name, checkout);
  });

  ipcMain.handle("git:checkoutBranch", async (_, name) => {
    return await gitService.checkoutBranch(name);
  });

  ipcMain.handle("git:branchExists", async (_, name) => {
    return await gitService.branchExists(name);
  });

  // Remote
  ipcMain.handle("git:addRemote", async (_, name, url) => {
    return await gitService.addRemote(name, url);
  });

  ipcMain.handle("git:getRemotes", async () => {
    return await gitService.getRemotes();
  });

  ipcMain.handle("git:remoteExists", async (_, name) => {
    return await gitService.remoteExists(name);
  });

  // Push
  ipcMain.handle("git:push", async (_, remote, branch, config) => {
    return await gitService.push(remote, branch, config);
  });

  // Log
  ipcMain.handle("git:getLog", async (_, maxCount) => {
    return await gitService.getLog(maxCount);
  });

  ipcMain.handle("git:getLatestCommit", async () => {
    return await gitService.getLatestCommit();
  });

  // Diff
  ipcMain.handle("git:getDiff", async (_, filePath) => {
    return await gitService.getDiff(filePath);
  });

  // Raw
  // Read-only git calls on the bound repo (git-arg-policy.ts, roadmap 0.20):
  // the arguments come from the renderer.
  ipcMain.handle("git:raw", async (_, command) => {
    const refused = refuseGitArgs(command);
    if (refused) return { success: false, error: `refused: ${refused}` };
    return await gitService.raw(command);
  });

  // Raw git in an ARBITRARY directory — for repo discovery (rev-parse) and the
  // .gitattributes check (check-attr), which must run in a dir that may not be
  // the bound repo (and before any repo is selected). Uses its own
  // simpleGit(dir), but stays in the main process, so the "one git path" rule
  // (no git in the renderer) still holds. Never throws to the renderer: a
  // non-zero exit is returned as { code }.
  // The real exit code — also for a "no" without stderr (rawGitInDir).
  // Read-only calls only (git-arg-policy.ts); a refused call comes back as a
  // git failure (code 128) and never runs.
  ipcMain.handle("git:rawInDir", async (_, dir: string, args: string[]) => {
    return { success: true, data: await rawGitInDir(dir, args) };
  });

  // What changes a repository (init, hooks path, untrack the hook file, the
  // component fetch): an operation name and a directory, the arguments are
  // fixed in the main process (git-fixed-ops.ts, roadmap 0.20).
  ipcMain.handle("git:fixedOp", async (_, op: unknown, dir: string) => {
    if (!isFixedGitOp(op)) return { success: false, error: `unknown git operation ${String(op)}` };
    return { success: true, data: await runFixedGitOp(op, dir) };
  });

  // Audit "Discard changes" (0.21 item 43): one project file back to HEAD.
  // The path is checked and taken literally in the main process
  // (git-fixed-ops.ts restoreFileRefusal) — git:raw stays read-only.
  ipcMain.handle("git:restoreFile", async (_, dir: string, relPath: unknown) => {
    return { success: true, data: await runRestoreFile(dir, relPath) };
  });

  // Rebind the bound GitService to the discovered audit repo root. Called on
  // project open (after discovery) before any stateful op (commit/branch/push).
  ipcMain.handle("git:setRepoPath", async (_, root: string) => {
    try {
      gitService = new GitService(root);
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  // ==================== SOURCE VERSION BINDING (Phase 2) ====================
  // Resolves a SourceBinding's refLabel to a commit SHA via
  // `git ls-remote <repoUrl> <refLabel>` — no local clone, no bound repo,
  // works before/independent of the audit GitService above. Consent
  // (implementation-plan.md §5) is a renderer-side concern (the renderer
  // decides whether to ask before ever calling this) — this handler just
  // executes what it's asked and never throws to the renderer.
  //
  // `reachable: false` (host/network unreachable — DNS, firewall, VPN,
  // timeout) is deliberately distinct from `reachable: true, sha: null`
  // (repo WAS reached but refLabel doesn't resolve there, e.g. a deleted
  // tag). Phase 2 (this handler) only consumes `sha`; Phase 3 drift
  // detection needs exactly this reachable/sha split to tell "unreachable"
  // apart from "ref_missing" (DriftStatus), so it's preserved here now
  // rather than retrofitted later.
  ipcMain.handle(
    "git:resolveRemoteRef",
    async (_e, repoUrl: string, refLabel: string) => resolveRemoteRef(repoUrl, refLabel),
  );
}