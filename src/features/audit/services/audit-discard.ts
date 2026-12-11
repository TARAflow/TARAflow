// ==================== AUDIT DISCARD ====================
// 0.21 item 43 (0.20 manual test): discard the changes of the project file —
// restore its committed state. For changes one does not want to keep, also
// when only timestamps differ from the commit (a value set and set back).
//
// `git checkout HEAD -- <file>` restores the file in the index and the
// working tree to HEAD — this file only, nothing else in the repository.
// The app then reloads the project from the restored file.

import type { ChangeItem, PhaseChanges } from "../models/audit-types";
import { changeLineLabel } from "../models/audit-types";
import { repoRelativePath, type RawGit } from "./audit-prev-state";

export type DiscardResult = { ok: true } | { ok: false; error: string };

/** Restore the project file to its state at HEAD (index and working tree). */
export async function restoreProjectFile(raw: RawGit, repoRoot: string, filePath: string): Promise<DiscardResult> {
  const rel = repoRelativePath(repoRoot, filePath);
  if (!rel) return { ok: false, error: "The project file is not in the audit repository" };
  try {
    const res = await raw(["checkout", "HEAD", "--", rel]);
    return res.success ? { ok: true } : { ok: false, error: res.error || "git checkout failed" };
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
