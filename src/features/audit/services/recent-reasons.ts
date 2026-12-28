// ==================== AUDIT COMMIT — RECENTLY USED REASONS (R-17 step 3b) ====================
// The commit dialog offers the reasons the last commits of this project file
// gave (audit-commit-reasons-design.md §5) — read from git log, never stored.
// A reason is a body line `- <Tab>: <text>` with the categories of its
// `Reason: <tab>=…` trailer; each text once, newest first.

import { parseCommitMessage } from "./verify/message";
import { REASON_LINE_RE, SLUG_RE, parseReasonTrailer, tabIdOfLabel } from "../models/commit-reasons";
import type { RecentReason } from "../models/reason-templates";
import { repoRelativePath, type RawGit } from "./audit-prev-state";

/** How many commits are read, and how many reasons are offered. */
export const RECENT_COMMITS = 30;
export const RECENT_REASONS = 8;

const RECORD = "\u001e";

/** The reasons of a `git log --format=%x1e%B` output, newest first, each text once. */
export function recentReasonsFromLog(log: string, max = RECENT_REASONS): RecentReason[] {
  const out: RecentReason[] = [];
  const seen = new Set<string>();
  for (const message of log.split(RECORD)) {
    if (!message.trim()) continue;
    const { body, trailers } = parseCommitMessage(message.trim());
    const categoriesOf = new Map<string, string[]>();
    for (const value of trailers["Reason"] ?? []) {
      const r = parseReasonTrailer(value);
      if (r) categoriesOf.set(r.tab, r.categories.filter((c) => SLUG_RE.test(c)));
    }
    for (const line of body) {
      const m = REASON_LINE_RE.exec(line);
      if (!m) continue;
      const tab = tabIdOfLabel(m[1]);
      const text = line.slice(m[1].length + 4).trim();
      if (seen.has(text)) continue;
      seen.add(text);
      out.push({ text, categories: categoriesOf.get(tab) ?? [] });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** The reasons recently given for this project file; [] without git or history. */
export async function loadRecentReasons(raw: RawGit, repoRoot: string, filePath: string): Promise<RecentReason[]> {
  const rel = repoRelativePath(repoRoot, filePath);
  if (!rel) return [];
  try {
    const res = await raw(["log", `--max-count=${RECENT_COMMITS}`, "--format=%x1e%B", "--", rel]);
    return res.success && res.data ? recentReasonsFromLog(res.data) : [];
  } catch {
    return [];
  }
}
