// ==================== AUDIT HISTORY HOOK (R-17 step 4a) ====================
// The `[TARA]` commits of the project file for the Audit tab's history
// section — read from git when the repository is bound and again when
// `refreshKey` changes (the last commit date: after a commit), a page at a
// time. "Changes of this commit" is loaded on demand, per commit.

import { useCallback, useEffect, useState } from "react";
import {
  HISTORY_PAGE,
  loadAuditHistory,
  loadCommitChanges,
  type CommitChanges,
  type HistoryEntry,
  type MigrateProjectFile,
} from "../services/audit-history";
import type { RawGit } from "../services/audit-prev-state";

export interface AuditHistoryState {
  entries: HistoryEntry[];
  loading: boolean;
  /** A full page came back — there may be older commits. */
  hasMore: boolean;
  /** The last read failed: the list shown is the one before (review 2026-12-28). */
  error: string | null;
  loadMore: () => void;
  /** `path`: the file's path at that commit (HistoryEntry.path — renames). */
  loadChanges: (hash: string, path?: string) => Promise<CommitChanges | null>;
}

export function useAuditHistory(opts: {
  raw: RawGit;
  repoRoot: string | undefined;
  filePath: string | undefined;
  migrate: MigrateProjectFile;
  refreshKey?: unknown;
}): AuditHistoryState {
  const { raw, repoRoot, filePath, migrate, refreshKey } = opts;
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // how many commits of the file are asked for — grows by a page (no --skip:
  // with --follow it counts commits of the repository; review 2026-12-28)
  const [max, setMax] = useState(HISTORY_PAGE);

  useEffect(() => {
    if (!repoRoot || !filePath) {
      setEntries([]);
      setHasMore(false);
      setMax(HISTORY_PAGE);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void loadAuditHistory(raw, repoRoot, filePath).then((page) => {
      if (cancelled) return;
      setLoading(false);
      // a failed read keeps the list — "no commit yet" would be a false statement
      if (page.error) return setError(page.error);
      setError(null);
      setEntries(page.entries);
      setMax(HISTORY_PAGE);
      setHasMore(page.read === HISTORY_PAGE);
    });
    return () => {
      cancelled = true;
    };
  }, [raw, repoRoot, filePath, refreshKey]);

  const loadMore = useCallback(() => {
    if (!repoRoot || !filePath) return;
    setLoading(true);
    const next = max + HISTORY_PAGE;
    void loadAuditHistory(raw, repoRoot, filePath, { max: next }).then((page) => {
      setLoading(false);
      if (page.error) return setError(page.error);
      setError(null);
      // the whole list again, newest first — never pieced together
      setEntries(page.entries);
      setMax(next);
      setHasMore(page.read === next);
    });
  }, [raw, repoRoot, filePath, max]);

  const loadChanges = useCallback(
    (hash: string, path?: string) =>
      repoRoot && filePath ? loadCommitChanges(raw, repoRoot, filePath, hash, migrate, path) : Promise.resolve(null),
    [raw, repoRoot, filePath, migrate],
  );

  return { entries, loading, hasMore, error, loadMore, loadChanges };
}
