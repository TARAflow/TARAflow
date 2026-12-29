// ==================== AUDIT HISTORY — THE [TARA] COMMITS OF A FILE (R-17 step 4a) ====================
// The history section of the Audit tab (audit-commit-reasons-design.md §6):
// the `[TARA]` commits of the project file with subject, author, date,
// signature and the reasons per tab (old-format commits with their message),
// and "Changes of this commit" — the file at `<c>^` against `<c>`, rebuilt by
// the DiffService and the unlisted-field check, grouped by tab.
//
// Read from git, never stored. Both versions of the file go through
// `migrate` first, as a pair (an app-layer callback — the migrations live in
// the app, feature independence): a commit of an older file is compared in
// today's model where the migration keeps the ids (the app decides), the
// uncovered fields always from the committed text.

import type { Project } from "app";
import { parseCommitMessage, taraRound } from "./verify/message";
import { REASON_LINE_RE, parseChangedTabs, parseReasonTrailer, tabIdOfLabel } from "../models/commit-reasons";
import { changesByTab, type TabChanges } from "../models/change-tabs";
import type { MigrateCommitPair, PhaseChanges } from "../models/audit-types";
import { diffService } from "./diff-service";
import { withFirstVersionChanges, withUnlistedChanges } from "./unlisted-changes";
import { repoRelativePath, type RawGit } from "./audit-prev-state";

/** How many commits the history reads at once. */
export const HISTORY_PAGE = 50;

/** git's `%G?`: G good, U good with unknown validity, N none, others a problem (B bad, E cannot check, X/Y expired, R revoked). */
export type SignatureCode = "G" | "U" | "N" | "B" | "E" | "X" | "Y" | "R";

export interface HistoryReason {
  /** Tab id (`threats`), from the label of the reason line. */
  tab: string;
  /** English label as committed (`Threats`). */
  label: string;
  text: string;
  categories: string[];
}

export interface HistoryEntry {
  hash: string;
  subject: string;
  /** The round of the subject (`Detail Review`). */
  round: string;
  author: string;
  /** ISO date of the author. */
  date: string;
  signature: SignatureCode;
  /** The changed tabs with their counts (`Changed-Tabs`); [] in the old format. */
  changedTabs: { id: string; label: string; count: number }[];
  /** A reason per changed tab; a tab without a reason line (switched off) has text "". */
  reasons: HistoryReason[];
  /** `Reasons: not-required`. */
  reasonsNotRequired: boolean;
  /** No `Changed-Tabs` — a commit before R-17: the message is shown as it is. */
  oldFormat: boolean;
  /** The full message (old format, and for the export). */
  message: string;
  reviewer?: string;
  /**
   * The file's path at this commit, repo-relative — the history follows
   * renames (`--follow`), so an older commit may name it differently.
   * Absent when git did not print it.
   */
  path?: string;
}

const RECORD = "\u001e";
const FIELD = "\u001f";
/**
 * The git log format the history reads: hash, author, date, signature,
 * message — then `--name-only` prints the file's path at that commit.
 */
export const HISTORY_FORMAT = "--format=%x1e%H%x1f%an%x1f%aI%x1f%G?%x1f%B%x1f";
const SIGNATURE_CODES = new Set(["G", "U", "N", "B", "E", "X", "Y", "R"]);

/** The `[TARA]` commits of a `git log HISTORY_FORMAT` output, newest first. */
export function historyFromLog(log: string): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  for (const record of log.split(RECORD)) {
    if (!record.trim()) continue;
    const parts = record.split(FIELD);
    if (parts.length < 5) continue;
    const [hash, author, date, sig] = parts.map((p) => p.trim());
    // message, then (after the closing separator) the path git printed
    const closed = parts.length >= 6;
    const message = (closed ? parts.slice(4, -1) : parts.slice(4)).join(FIELD).trim();
    // -z: the path as it is (UTF-8, NUL-terminated) — without it git quotes a
    // non-ASCII name ("T\303\274rsteuerung…", core.quotePath; review 2026-12-28)
    const path = closed ? parts[parts.length - 1].split(/[\0\n]/).map((l) => l.trim()).find((l) => l !== "") : undefined;
    const { subject, body, trailers } = parseCommitMessage(message);
    const round = taraRound(subject);
    if (round === null) continue;
    const changed = trailers["Changed-Tabs"]?.[0];
    const changedTabs = (changed && parseChangedTabs(changed)) || [];
    const categoriesOf = new Map<string, string[]>();
    for (const value of trailers["Reason"] ?? []) {
      const r = parseReasonTrailer(value);
      if (r) categoriesOf.set(r.tab, r.categories);
    }
    const textOf = new Map<string, string>();
    for (const line of body) {
      const m = REASON_LINE_RE.exec(line);
      if (m) textOf.set(tabIdOfLabel(m[1]), line.slice(m[1].length + 4).trim());
    }
    out.push({
      hash,
      subject,
      round,
      author,
      date,
      signature: (SIGNATURE_CODES.has(sig) ? sig : "E") as SignatureCode,
      changedTabs,
      reasons: changedTabs.map((t) => ({
        tab: t.id,
        label: t.label,
        text: textOf.get(t.id) ?? "",
        categories: categoriesOf.get(t.id) ?? [],
      })),
      reasonsNotRequired: (trailers["Reasons"] ?? []).length > 0,
      oldFormat: changedTabs.length === 0,
      message,
      ...(trailers["Reviewed-by"]?.[0] ? { reviewer: trailers["Reviewed-by"][0] } : {}),
      ...(path ? { path } : {}),
    });
  }
  return out;
}

/** A page of the history: the `[TARA]` commits, and how many commits of the file git returned (= max: there may be older ones). */
export interface HistoryPage {
  entries: HistoryEntry[];
  read: number;
  /** git failed — not "no commits" (review of the other instance, 2026-12-28). */
  error?: string;
}

/**
 * The `[TARA]` commits of the project file, newest first: the newest `max`
 * commits of the file. The next page asks for more (`max` grows), never
 * `--skip`: with `--follow`, git skips commits of the repository, not of the
 * file, and loses the rename when it lies in the skipped part — commits went
 * missing without a sign (review of the other instance, 2026-12-28).
 * Empty without git.
 */
export async function loadAuditHistory(
  raw: RawGit,
  repoRoot: string,
  filePath: string,
  opts: { max?: number } = {},
): Promise<HistoryPage> {
  const rel = repoRelativePath(repoRoot, filePath);
  if (!rel) return { entries: [], read: 0 };
  // --follow: the commits before a rename too; -z: paths unquoted
  const args = ["log", "--follow", "--name-only", "-z", `--max-count=${opts.max ?? HISTORY_PAGE}`, HISTORY_FORMAT, "--", rel];
  let error: string;
  try {
    const res = await raw(args);
    if (res.success) {
      if (!res.data) return { entries: [], read: 0 };
      return { entries: historyFromLog(res.data), read: res.data.split(RECORD).filter((r) => r.trim()).length };
    }
    error = res.error || "git log failed";
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  // a repository without any commit: git log fails ("does not have any commits
  // yet") — that is an empty history, not an error. Asked of git, not read from
  // the message: git translates it (review of the other instance, 2026-12-28).
  if (!(await hasCommit(raw))) return { entries: [], read: 0 };
  return { entries: [], read: 0, error };
}

/** Whether HEAD names a commit; false on an unborn branch (also: empty output through simple-git). */
async function hasCommit(raw: RawGit): Promise<boolean> {
  try {
    const res = await raw(["rev-parse", "--verify", "--quiet", "HEAD"]);
    return res.success && !!res.data?.trim();
  } catch {
    return false;
  }
}

/**
 * The two versions of a commit's file → projects to compare (the app's
 * migrations). One call for both: a migration that creates ids must give
 * both versions the same ones, or every record looks new. `before` null =
 * the file is new at the commit; a null result = not a project.
 */
export type MigrateProjectFile = MigrateCommitPair<Project>;

/**
 * What the commit's parent held of the file (second review, 2026-12-28:
 * "first version" also stood for an unreadable or renamed predecessor).
 */
export type PreviousVersion =
  | { kind: "same" }
  /** Renamed in this commit — compared with the file under its old name. */
  | { kind: "renamed"; from: string }
  /** Added in this commit — every value is new. */
  | { kind: "new" }
  /** The first commit of the repository — every value is new. */
  | { kind: "root" }
  /** The parent's version could not be read (not JSON, or git could not show it) — nothing rebuilt. */
  | { kind: "unreadable" };

export interface CommitChanges {
  /** The changes, grouped by tab (the dialog's grouping); [] when the previous version is unreadable. */
  tabs: TabChanges[];
  previous: PreviousVersion;
}

async function fileAt(raw: RawGit, ref: string, rel: string): Promise<string | null> {
  try {
    const res = await raw(["show", `${ref}:${rel}`]);
    return res.success && typeof res.data === "string" && res.data !== "" ? res.data : null;
  } catch {
    return null;
  }
}

function parsed(text: string | null): unknown {
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function succeeds(raw: RawGit, args: string[]): Promise<string | null> {
  try {
    const res = await raw(args);
    return res.success ? (res.data ?? "") : null;
  } catch {
    return null;
  }
}

/**
 * How `rel` came into the commit: `["R100", old, new]`, `["A", new]`, … or
 * null. `-z`: NUL-separated and unquoted (non-ASCII names).
 */
async function statusOf(raw: RawGit, hash: string, rel: string): Promise<string[] | null> {
  const out = await succeeds(raw, ["show", "-z", "--format=", "--name-status", "-M", hash]);
  const tokens = (out ?? "").split("\0").map((t) => t.replace(/^\n+/, ""));
  for (let i = 0; i < tokens.length; ) {
    const status = tokens[i];
    if (!status) {
      i++;
      continue;
    }
    const paths = /^[RC]/.test(status) ? 2 : 1;
    const entry = [status, ...tokens.slice(i + 1, i + 1 + paths)];
    if (entry[entry.length - 1] === rel) return entry;
    i += 1 + paths;
  }
  return null;
}

/**
 * The changes of one commit: the file at `<hash>^` against `<hash>`. `path`:
 * the file's path at the commit (HistoryEntry.path), else the project file's.
 * Null when the file cannot be read at the commit itself.
 */
export async function loadCommitChanges(
  raw: RawGit,
  repoRoot: string,
  filePath: string,
  hash: string,
  migrate: MigrateProjectFile,
  path?: string,
): Promise<CommitChanges | null> {
  const rel = path ?? repoRelativePath(repoRoot, filePath);
  if (!rel) return null;
  const afterText = await fileAt(raw, hash, rel);
  const afterRaw = parsed(afterText);
  if (!afterRaw) return null;

  // what the parent held: the same path, an old name, nothing, or no parent
  let previous: PreviousVersion = { kind: "same" };
  let beforeText = await fileAt(raw, `${hash}^`, rel);
  if (beforeText === null) {
    // no parent: git fails — or, through simple-git (the app's runner), a
    // silent non-zero exit counts as success with no output (review 2026-12-28)
    const parent = await succeeds(raw, ["rev-parse", "--verify", "--quiet", `${hash}^`]);
    if (!parent?.trim()) previous = { kind: "root" };
    else {
      const status = await statusOf(raw, hash, rel);
      if (status?.[0].startsWith("R") && status.length >= 3) {
        previous = { kind: "renamed", from: status[1] };
        beforeText = await fileAt(raw, `${hash}^`, status[1]);
        if (beforeText === null) previous = { kind: "unreadable" };
      } else previous = status?.[0] === "A" ? { kind: "new" } : { kind: "unreadable" };
    }
  }
  const beforeRaw = parsed(beforeText);
  if (beforeText !== null && !beforeRaw) previous = { kind: "unreadable" };
  if (previous.kind === "unreadable") return { tabs: [], previous };

  try {
    const { before, after } = migrate(beforeRaw, afterRaw);
    if (!after) return null;
    let changes: PhaseChanges[] = diffService.detectChanges(after, before);
    // the fields the diff does not cover, as committed (old → new); a new
    // file: every value of them new
    changes = before
      ? withUnlistedChanges(changes, beforeText, afterText, beforeText !== afterText)
      : withFirstVersionChanges(changes, afterText);
    return { tabs: changesByTab(changes), previous };
  } catch {
    return null; // a version the diff cannot read
  }
}
