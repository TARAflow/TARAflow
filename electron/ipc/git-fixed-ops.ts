// ==================== GIT CALLS WITH FIXED ARGUMENTS ====================
// Roadmap-to-1.0 0.20: what changes a repository no longer goes through the
// free-argument channel git:rawInDir. Each operation has its own IPC channel
// that takes only the directory; the arguments are fixed here, in the main
// process — the renderer cannot turn them into `config core.hooksPath
// /tmp/evil` or `fetch --upload-pack=…`.
//
//   initRepo         git init                                    (audit repo setup)
//   setHooksPath     git config core.hooksPath .tara/hooks       (audit hooks)
//   untrackHookFile  git rm --cached --ignore-unmatch .tara/hooks/commit-msg
//   fetchTags        git fetch --quiet --tags                    (component drift check)
//   restoreFile      git checkout HEAD -- :(literal)<file>       (audit: discard changes)
//   installHooks     both managed hooks into <root>/.tara/hooks, mode 755, then
//                    setHooksPath (0.22 item 35b) — the renderer writes no hook
//
// restoreFile is the one operation with an argument from the renderer: the
// project file, repo-relative. It is checked here (restoreFileRefusal) and
// passed as a literal pathspec, so it names exactly one .tara.json inside the
// repository — no glob, no pathspec magic, no option, nothing outside.
//
// fetchTags reaches a remote: it runs with the user's git environment
// (git-environment.ts) — SSH command, askpass, CA certificates — and ssh in
// BatchMode unless the user runs ssh their own way.

import { chmod, lstat, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { HOOKS_PATH_REL, MANAGED_HOOKS, hookScript } from "../../src/features/audit/services/audit-repo-hooks";
import { HOOK_REL_PATH } from "../../src/features/audit/services/audit-repo-ignore";
import { userGitEnvironment, withSshBatchMode } from "../services/git-environment";
import { runGitInDir, type RawGitResult } from "./git-raw-in-dir";

/** The fixed argument lists, by operation — the renderer adapter maps onto them. */
export const FIXED_GIT_OPS = {
  initRepo: ["init"],
  setHooksPath: ["config", "core.hooksPath", HOOKS_PATH_REL],
  untrackHookFile: ["rm", "--cached", "--ignore-unmatch", HOOK_REL_PATH],
  fetchTags: ["fetch", "--quiet", "--tags"],
} as const satisfies Record<string, readonly string[]>;

export type FixedGitOp = keyof typeof FIXED_GIT_OPS;

export function isFixedGitOp(op: unknown): op is FixedGitOp {
  return typeof op === "string" && Object.hasOwn(FIXED_GIT_OPS, op);
}

/** Runs one fixed operation in `dir`; never throws (same contract as rawInDir). */
export async function runFixedGitOp(op: FixedGitOp, dir: string): Promise<RawGitResult> {
  const args = [...FIXED_GIT_OPS[op]];
  switch (op) {
    case "fetchTags":
      // ssh never asks (BatchMode, git-environment.ts)
      return runGitInDir(dir, args, await withSshBatchMode(userGitEnvironment(), dir));
    case "setHooksPath":
      // the one call that may set core.hooksPath — to the fixed .tara/hooks
      return runGitInDir(dir, args, { env: {}, options: { unsafe: { allowUnsafeHooksPath: true } } });
    default:
      return runGitInDir(dir, args);
  }
}

/**
 * Why `relPath` may not be restored; null when it may. A repo-relative path
 * of one project file: no absolute path, no "..", no option, no pathspec
 * magic, no control character.
 */
export function restoreFileRefusal(relPath: unknown): string | null {
  if (typeof relPath !== "string" || relPath.length === 0) return "no file to restore";
  if (/[\u0000-\u001f]/.test(relPath)) return "the file name contains a control character";
  if (relPath.startsWith("-") || relPath.startsWith(":")) return "the file name may not start with - or :";
  if (/^([a-zA-Z]:)?[\\/]/.test(relPath)) return "the file must be given relative to the repository";
  if (relPath.split(/[\\/]/).includes("..")) return "the file must lie inside the repository";
  if (!/\.tara\.json$/i.test(relPath)) return "only a project file (.tara.json) can be restored";
  return null;
}

/** git checkout HEAD -- <file>: the file at HEAD, in the index and the working tree; never throws. */
export async function runRestoreFile(dir: string, relPath: unknown): Promise<RawGitResult> {
  const refused = restoreFileRefusal(relPath);
  if (refused) return { stdout: "", stderr: `refused: ${refused}`, code: 128 };
  return runGitInDir(dir, ["checkout", "HEAD", "--", `:(literal)${relPath as string}`]);
}

/** What `p` is without following a symlink; null when it does not exist. */
async function kindOf(p: string): Promise<"symlink" | "dir" | "file" | null> {
  try {
    const st = await lstat(p);
    return st.isSymbolicLink() ? "symlink" : st.isDirectory() ? "dir" : "file";
  } catch {
    return null;
  }
}

/**
 * The managed hooks, written by the main process (0.22 item 35b): the scripts
 * of audit-repo-hooks.ts into `<root>/.tara/hooks`, mode 755, then
 * core.hooksPath. `root` is the repository root the main process derived
 * (path-grants rootInScope) — never a path of the renderer. A symlink as
 * `.tara`, `.tara/hooks` or a hook file is refused: a cloned repository could
 * point the write elsewhere (review 2026-12-29). Never throws.
 */
export async function runInstallHooks(root: string): Promise<RawGitResult> {
  const refuse = (why: string): RawGitResult => ({ stdout: "", stderr: `refused: ${why}`, code: 128 });
  try {
    const tara = join(root, ".tara");
    const hooks = join(tara, "hooks");
    for (const dir of [tara, hooks]) {
      const kind = await kindOf(dir);
      if (kind === "symlink") return refuse(`${dir} is a symbolic link`);
      if (kind === "file") return refuse(`${dir} is a file`);
    }
    await mkdir(hooks, { recursive: true });
    for (const name of MANAGED_HOOKS) {
      const file = join(hooks, name);
      const kind = await kindOf(file);
      if (kind === "symlink" || kind === "dir") return refuse(`${file} is not a plain file`);
      await writeFile(file, hookScript(name), "utf8");
      await chmod(file, 0o755);
    }
  } catch (err) {
    return { stdout: "", stderr: String((err as Error)?.message ?? err), code: 1 };
  }
  return runFixedGitOp("setHooksPath", root);
}
