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
  // commits of the file read so far — the offset of the next page (not every one is a [TARA] commit)
  const [read, setRead] = useState(0);

  useEffect(() => {
    if (!repoRoot || !filePath) {
      setEntries([]);
      setHasMore(false);
      setRead(0);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void loadAuditHistory(raw, repoRoot, filePath).then((page) => {
      if (cancelled) return;
      setEntries(page.entries);
      setRead(page.read);
      setHasMore(page.read === HISTORY_PAGE);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [raw, repoRoot, filePath, refreshKey]);

  const loadMore = useCallback(() => {
    if (!repoRoot || !filePath) return;
    setLoading(true);
    void loadAuditHistory(raw, repoRoot, filePath, { skip: read }).then((page) => {
      setEntries((prev) => [...prev, ...page.entries.filter((e) => !prev.some((p) => p.hash === e.hash))]);
      setRead((n) => n + page.read);
      setHasMore(page.read === HISTORY_PAGE);
      setLoading(false);
    });
  }, [raw, repoRoot, filePath, read]);

  const loadChanges = useCallback(
    (hash: string, path?: string) =>
      repoRoot && filePath ? loadCommitChanges(raw, repoRoot, filePath, hash, migrate, path) : Promise.resolve(null),
    [raw, repoRoot, filePath, migrate],
  );

  return { entries, loading, hasMore, loadMore, loadChanges };
}
