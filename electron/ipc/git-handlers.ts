// electron/ipc/git-handlers.ts
// ==================== GIT SERVICE ====================

import { BrowserWindow, dialog, ipcMain } from "electron";
import { simpleGit } from "simple-git";
import { GitService } from "../services/git-service-main";
import { rawGitInDir } from "./git-raw-in-dir";
import { refuseGitArgs } from "./git-arg-policy";
import { isFixedGitOp, runFixedGitOp, runInstallHooks, runRestoreFile } from "./git-fixed-ops";
import { resolveRemoteRef } from "./remote-ref";
import { confirmedRemoteUrlRefusal } from "./git-arg-checks";
import { pathGrants } from "../services/path-grants-main";
import { OUTSIDE_GRANTS as OUTSIDE } from "../services/path-grants";

// The repository the stateful calls work on — bound only by git:bindProject,
// to the repository the main process derived from a granted project file
// (0.22 item 35a, main-process-path-scope.md). No implicit binding to the
// app's working directory.
let gitService: GitService | undefined;

/** Shown in the Audit tab: the project was not opened through a dialog of the main process. */
export const NOT_GRANTED =
  "TARAflow may use the repository of a project you opened through Open or Save as. Open this project once with Open project.";
const NOT_BOUND = "no project repository — open a project in a git repository first";
/** The bound service, or a failure answer. */
function bound<T, U>(fn: (s: GitService) => Promise<T>, unbound: U): Promise<T | U> {
  return gitService ? fn(gitService) : Promise.resolve(unbound);
}
const unboundResult = { success: false as const, error: NOT_BOUND };
const refusedRaw = (reason: string) => ({ stdout: "", stderr: `refused: ${reason}`, code: 128 });

/** Exposed so audit:verify (main.ts, for now) can fall back to the bound repo. */
export function getGitService(): GitService | undefined {
  return gitService;
}

export function registerGitHandlers() {
  // Repository
  ipcMain.handle("git:isRepository", () => bound((s) => s.isRepository(), false));

  ipcMain.handle("git:initRepository", () => bound((s) => s.initRepository(), unboundResult));

  // Status
  ipcMain.handle("git:getStatus", () => bound((s) => s.getStatus(), unboundResult));

  ipcMain.handle("git:isClean", () => bound((s) => s.isClean(), false));

  // Commit — paths checked in the service (git-arg-checks.ts)
  ipcMain.handle("git:stage", (_e, relPaths) => bound((s) => s.stage(relPaths), unboundResult));

  ipcMain.handle("git:commit", (_e, m, cfg, sign, relPaths) =>
    bound((s) => s.commit(m, cfg, sign, relPaths), unboundResult),
  );

  // Branches — names checked in the service
  ipcMain.handle("git:getBranches", () => bound((s) => s.getBranches(), unboundResult));

  ipcMain.handle("git:getCurrentBranch", () => bound((s) => s.getCurrentBranch(), null));

  ipcMain.handle("git:createBranch", (_, name, checkout) => bound((s) => s.createBranch(name, checkout), unboundResult));

  ipcMain.handle("git:checkoutBranch", (_, name) => bound((s) => s.checkoutBranch(name), unboundResult));

  ipcMain.handle("git:branchExists", (_, name) => bound((s) => s.branchExists(name), false));

  // Remote. There is no channel that adds a remote on the renderer's word
  // (0.22 item 35a step 2b): a project file names its remoteUrl, and the
  // Audit tab used to add it as origin without asking — a project from
  // someone else chose where the branch and its history were pushed (review
  // 2026-12-29). git:confirmRemote shows the URL in a dialog of the main
  // process; only a confirmed URL becomes origin.
  ipcMain.handle("git:confirmRemote", (event, url: unknown) =>
    bound(async (s) => {
      if (await s.remoteExists("origin")) return { success: false, error: "the repository already has an origin" };
      const refused = confirmedRemoteUrlRefusal(url);
      if (refused) return { success: false, error: `refused: ${refused}` };
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options = {
        type: "question" as const,
        buttons: ["Add as origin", "Cancel"],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
        title: "Add a remote",
        message: "Add this address as origin of the audit repository?",
        detail:
          `Address: ${url as string}\nRepository: ${s.getRepoPath()}\n\n` +
          "TARAflow pushes the audit branches and their history there when you choose Push. " +
          "The address comes from the project file — add it only if you know it.",
      };
      const answer = parent ? await dialog.showMessageBox(parent, options) : await dialog.showMessageBox(options);
      if (answer.response !== 0) return { success: false, error: "canceled" };
      return s.addRemote("origin", url as string, { confirmed: true });
    }, unboundResult),
  );

  ipcMain.handle("git:getRemotes", () => bound((s) => s.getRemotes(), unboundResult));

  ipcMain.handle("git:remoteExists", (_, name) => bound((s) => s.remoteExists(name), false));

  // Push
  ipcMain.handle("git:push", (_, remote, branch, config) => bound((s) => s.push(remote, branch, config), unboundResult));

  // Log
  ipcMain.handle("git:getLog", (_, maxCount) => bound((s) => s.getLog(maxCount), unboundResult));

  ipcMain.handle("git:getLatestCommit", () => bound((s) => s.getLatestCommit(), unboundResult));

  // git:getDiff is gone (0.22 item 35a): its argument reached `git diff`, and
  // `--output=<path>` wrote a file anywhere. The history reads through git:raw.

  // Raw
  // Read-only git calls on the bound repo (git-arg-policy.ts, roadmap 0.20):
  // the arguments come from the renderer.
  ipcMain.handle("git:raw", async (_, command) => {
    const refused = refuseGitArgs(command);
    if (refused) return { success: false, error: `refused: ${refused}` };
    return bound((s) => s.raw(command), unboundResult);
  });

  // Raw git in a directory the renderer names — repository discovery,
  // .gitattributes check, a component's repository. Read-only
  // (git-arg-policy.ts), and only in a granted file's directory or inside the
  // repository of one (path-grants.ts, 0.22 item 35a). Never throws to the
  // renderer: a refused call comes back as a git failure (code 128).
  ipcMain.handle("git:rawInDir", async (_, dir: string, args: string[]) => {
    const refused = await pathGrants().dirRefusal(dir);
    if (refused) return { success: true, data: refusedRaw(refused) };
    return { success: true, data: await rawGitInDir(dir, args) };
  });

  // What changes a repository (init, hooks path, untrack the hook file, the
  // component fetch): an operation name and a directory, the arguments are
  // fixed in the main process (git-fixed-ops.ts, roadmap 0.20). The directory
  // in scope like git:rawInDir; `git init` only in a granted file's directory.
  ipcMain.handle("git:fixedOp", async (_, op: unknown, dir: string) => {
    if (!isFixedGitOp(op)) return { success: false, error: `unknown git operation ${String(op)}` };
    const grants = pathGrants();
    const refused = op === "initRepo" ? await grants.initRefusal(dir) : await grants.dirRefusal(dir);
    if (refused) return { success: true, data: refusedRaw(refused) };
    const result = await runFixedGitOp(op, dir);
    if (op === "initRepo") grants.forgetRoots();
    return { success: true, data: result };
  });

  // The managed hooks, written by the main process into the repository it
  // derived for `dir` (0.22 item 35b) — the renderer writes no hook file and
  // makes nothing executable.
  ipcMain.handle("git:installHooks", async (_, dir: unknown) => {
    const root = await pathGrants().rootInScope(dir);
    if (!root) return { success: true, data: refusedRaw(OUTSIDE) };
    return { success: true, data: await runInstallHooks(root) };
  });

  // Audit "Discard changes" (0.21 item 43): one project file back to HEAD.
  // The path is checked and taken literally in the main process
  // (git-fixed-ops.ts restoreFileRefusal) — git:raw stays read-only. The
  // directory in scope like git:rawInDir.
  ipcMain.handle("git:restoreFile", async (_, dir: string, relPath: unknown) => {
    const refused = await pathGrants().dirRefusal(dir);
    if (refused) return { success: true, data: refusedRaw(refused) };
    return { success: true, data: await runRestoreFile(dir, relPath) };
  });

  // Bind the GitService to the repository of a project file (0.22 item 35a,
  // replaces git:setRepoPath): the file must be granted, the root is derived
  // here — the renderer names the file, never the repository. A file in no
  // repository unbinds (the Audit tab offers git init).
  ipcMain.handle("git:bindProject", async (_, filePath: unknown) => {
    try {
      const repo = await pathGrants().repositoryOf(filePath);
      if (!repo) {
        gitService = undefined;
        return { success: false, error: NOT_GRANTED };
      }
      gitService = repo.root ? new GitService(repo.root) : undefined;
      return { success: true, data: { repoRoot: repo.root } };
    } catch (err) {
      gitService = undefined;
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