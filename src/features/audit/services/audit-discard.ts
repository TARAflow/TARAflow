// ==================== AUDIT DISCARD ====================
// 0.21 item 43 (0.20 manual test): discard the changes of the project file —
// restore its committed state. For changes one does not want to keep, also
// when only timestamps differ from the commit (a value set and set back).
//
// `git checkout HEAD -- <file>` restores the file in the index and the
// working tree to HEAD — this file only, nothing else in the repository.
// The app then reloads the project from the restored file. It runs through
// its own main-process channel (git:restoreFile): git:raw takes read-only
// calls only since 0.20, and refused the checkout (manual test 0.21, C7).

import type { ChangeItem, PhaseChanges } from "../models/audit-types";
import { changeLineLabel } from "../models/audit-types";
import { repoRelativePath } from "./audit-prev-state";
import type { GitOperationResult } from "../models/git-types";

export type DiscardResult = { ok: true } | { ok: false; error: string };

/** The main-process restore of one repo-relative file (git:restoreFile). */
export type RestoreFile = (
  repoRoot: string,
  relPath: string,
) => Promise<GitOperationResult<{ stdout: string; stderr: string; code: number }>>;

/** Restore the project file to its state at HEAD (index and working tree). */
export async function restoreProjectFile(restore: RestoreFile, repoRoot: string, filePath: string): Promise<DiscardResult> {
  const rel = repoRelativePath(repoRoot, filePath);
  if (!rel) return { ok: false, error: "The project file is not in the audit repository" };
  try {
    const res = await restore(repoRoot, rel);
    if (!res.success) return { ok: false, error: res.error || "git checkout failed" };
    // the channel reports git's own exit code; a refusal comes back as 128
    if (res.data && res.data.code !== 0) return { ok: false, error: res.data.stderr.trim() || "git checkout failed" };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

const SIGN: Record<ChangeItem["type"], string> = { added: "+", modified: "~", deleted: "-" };

/** What is lost, one line per change like the commit body: phase, then `~ P1-S-1 (S)`. */
export function discardLines(changes: readonly PhaseChanges[]): { phase: string; lines: string[] }[] {
  return changes
    .filter((p) => p.changes.length > 0)
    .map((p) => ({
      phase: p.phaseLabel,
      lines: p.changes.map((c) => `${SIGN[c.type]} ${changeLineLabel(c)}`),
    }));
}
