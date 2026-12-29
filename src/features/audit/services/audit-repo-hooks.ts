// ==================== AUDIT REPO — GIT HOOKS GUARD ====================
// Installs a TARAflow-managed git hook that gives a LOCAL pre-check at commit
// time — for BOTH the app's commits AND console/CLI commits (that's the point
// of a real hook vs an in-app gate). Checked on audit-tab open like the
// .gitattributes guard, and installed the same way.
//
// ZERO INSTALL: the hook is self-contained POSIX sh (git + sh only — present
// everywhere, incl. Git-for-Windows). No Node helper, no separate tool. It can
// therefore enforce the COMMIT-MESSAGE SCHEMA (subject + required trailers,
// generated from REQUIRED_TARA_TRAILERS so it can't drift from the engine).
// The TCS canonicalisation check is NOT here (it needs the real serializer) —
// that stays with the engine (the authority) + TARAflow's own canonical writes.
//
// SECRET SCAN (HOOKS_VERSION 3, 2026-10-29): a managed pre-commit hook blocks a
// commit that stages a *.tara.json carrying a secret — an issue-tracker token
// in integration.connection.credentials reached project files until 0.15.2
// (prepareForDisk now strips them; the hook also guards console commits of
// files written before the fix). It names file and line, never the value.
//
// Mirrors audit-repo-attributes.ts: pure logic + injected side effects.

import type { GitRunner, FileIO } from "./audit-repo-attributes";
import { REQUIRED_TARA_TRAILERS } from "./verify/message";
import { CHANGED_TAB_PATTERN, REASON_LINE_PATTERN, REASONS_NOT_REQUIRED, SLUG_PATTERN } from "../models/commit-reasons";

// HOOKS_VERSION 4 (0.22 development, R-17 — the released 0.21.1 hotfix also
// carries 4, with the quotePath fix below alone): the commit-msg hook reads the trailer block
// and the body like parseCommitMessage (until 3 it searched the whole
// message — review of the other instance 2026-12-28: hook and engine judged
// differently) and checks the reasons per tab: when the block has
// `Changed-Tabs`, `Reason` or `Reasons`, every changed tab has exactly one
// `Reason: <tab>=<category>[,…]` and — unless `Reasons: not-required` — a
// reason line in the body; no reason names another tab; tab ids and
// categories are checked by their form (the rule of reasonTrailerProblems).
//
// HOOKS_VERSION 5 (0.22): both hooks read the staged paths unquoted (`git -c
// core.quotePath=false diff --cached --name-only`). git quotes a non-ASCII
// path ("T\303\274r.tara.json" with the quotes), so it no longer ended in
// .tara.json: for such a file the secret scan and the message schema did not
// run at all (review of the other instance, 2026-12-28 — shipped since the
// hooks of 0.15/0.19). 0.21.1 shipped this fix alone as version 4, so a
// repository with it is offered the 0.22 hooks again.
export const HOOKS_VERSION = 5;
export const MANAGED_HOOKS = ["commit-msg", "pre-commit"] as const;

/**
 * Secret patterns as POSIX ERE — understood by `grep -E` in the hook and by
 * JavaScript RegExp (scripts/secret-scan.mjs keeps the same list; a test pins
 * that). No [[:space:]] / \d: neither dialect would read both.
 *   KEY    a secret-named field with a value (project files only)
 *   VALUE  well-known token formats (any file)
 */
export const SECRET_KEY_PATTERN =
  '"(apiToken|personalAccessToken|accessToken|refreshToken|clientSecret|password)"[ \t]*:[ \t]*"[^"]+"';
export const SECRET_VALUE_PATTERNS: readonly string[] = [
  "ATATT[A-Za-z0-9_=-]{20,}", // Atlassian API token
  "gh[pousr]_[A-Za-z0-9]{30,}", // GitHub tokens
  "github_pat_[A-Za-z0-9_]{30,}", // GitHub fine-grained PAT
  "glpat-[A-Za-z0-9_-]{20,}", // GitLab PAT
  "AKIA[0-9A-Z]{16}", // AWS access key id
  "xox[baprs]-[A-Za-z0-9-]{10,}", // Slack token
  "-----BEGIN [A-Z ]*PRIVATE KEY-----", // private key
];
export type HookName = (typeof MANAGED_HOOKS)[number];
export const HOOKS_PATH_REL = ".tara/hooks";
export const MANAGED_MARKER = "taraflow-managed hook";
export type MakeExecutable = (path: string) => Promise<void>;

function joinRepo(repoRoot: string, ...parts: string[]): string {
  const sep = repoRoot.includes("\\") ? "\\" : "/";
  const clean = repoRoot.replace(/[/\\]+$/, "");
  return clean + sep + parts.join("/").replace(/\//g, sep);
}
export function hooksDirOf(repoRoot: string): string { return joinRepo(repoRoot, ".tara", "hooks"); }
export function hookPathOf(repoRoot: string, name: HookName): string { return joinRepo(repoRoot, ".tara", "hooks", name); }

/** The managed commit-msg hook: self-contained POSIX sh, generated from the
 *  shared required-trailer set so it always matches the engine's schema. */
export function hookScript(name: HookName): string {
  if (name === "pre-commit") return preCommitScript();
  if (name !== "commit-msg") throw new Error(`no template for hook: ${name}`);
  const keys = REQUIRED_TARA_TRAILERS.join(" ");
  return [
    "#!/bin/sh",
    `# ${MANAGED_MARKER} — HOOKS_VERSION=${HOOKS_VERSION}`,
    "# Managed by TARAflow — do not edit; regenerated on update.",
    "# Local pre-check; the audit CLI/CI with a pinned anchor is authoritative.",
    "# Blocks a commit whose message is neither 'audit: …' nor a",
    "# '[TARA] <round>' carrying the required trailers. Self-contained POSIX sh.",
    "# SCOPE: core.hooksPath is repo-wide, so this fires for EVERY commit. Only",
    "# commits touching an audit path (*.tara.json or .tara/) must follow the",
    "# schema — ordinary source commits in the same repo stay free-form.",
    'msg_file="$1"',
    "",
    "# Exempt commits that touch no audit-scoped path (a *.tara.json project",
    "# file or anything under .tara/). git diff --cached honours the temporary",
    "# index of a path-scoped commit and works on an unborn HEAD.",
    "# unquoted: git quotes a non-ASCII path, which then no longer ends in .tara.json",
    "changed=$(git -c core.quotePath=false diff --cached --name-only 2>/dev/null)",
    "if ! printf '%s\\n' \"$changed\" | grep -qE '\\.tara\\.json$|(^|/)\\.tara/'; then",
    "  exit 0",
    "fi",
    "",
    'subject=$(head -n1 "$msg_file")',
    "",
    "# audit: infra commits are exempt from the round schema",
    'case "$subject" in',
    '  "audit: "*) exit 0 ;;',
    "esac",
    "",
    "# otherwise the subject must be a [TARA] <round> header",
    'case "$subject" in',
    '  "[TARA] "*) ;;',
    "  *)",
    `    echo "taraflow: commit subject must be 'audit: …' or '[TARA] <round>'." >&2`,
    "    exit 1 ;;",
    "esac",
    "",
    "# the round name must be non-empty",
    'rest=${subject#"[TARA] "}',
    'if [ -z "$(printf %s "$rest" | tr -d "[:space:]")" ]; then',
    `  echo "taraflow: '[TARA]' subject is missing the round name." >&2`,
    "  exit 1",
    "fi",
    "",
    "# the trailer block and the body, read like parseCommitMessage",
    "# (verify/message.ts) — the hook judges what the engine judges",
    ...messagePartsLines(),
    "",
    "# the required trailers must all be present in the trailer block",
    'missing=""',
    `for key in ${keys}; do`,
    '  printf \'%s\\n\' "$trailers" | grep -qE "^${key}:[[:space:]]" || missing="${missing} ${key}"',
    "done",
    'if [ -n "$missing" ]; then',
    '  echo "taraflow: [TARA] commit is missing required trailer(s):${missing}." >&2',
    "  exit 1",
    "fi",
    "",
    ...reasonCheckLines(),
    "exit 0",
    "",
  ].join("\n");
}

/**
 * The message split like parseCommitMessage: from the end, blank lines are
 * skipped up to the first trailer, then trailers up to a blank or another
 * line; the body is what lies between subject and trailer block. Sets
 * `$msg`, `$trailers`, `$body`. POSIX awk (no character classes — mawk).
 * First the message as git will commit it: commit-msg runs before git's
 * cleanup, so a message written in the editor still ends in git's comment
 * lines (and, with -v, the diff after the scissors line) — read from the end,
 * the trailer block was not found and every editor commit was refused.
 * `git stripspace --strip-comments` honours core.commentChar.
 */
function messagePartsLines(): string[] {
  return String.raw`# what git commits: without the comment lines git adds in the editor (the
# message is not cleaned yet when commit-msg runs) and without the diff after
# the scissors line of commit -v (review of the other instance, 2026-12-28)
msg=$(tr -d '\r' < "$msg_file" | sed '/^. -* >8 -*$/,$d' | git stripspace --strip-comments)
split_msg() {
  printf '%s\n' "$msg" | awk -v want="$1" '
    { line[NR] = $0 }
    END {
      start = NR + 1; n = 0
      for (i = NR; i >= 1; i--) {
        if (line[i] ~ /^[ \t]*$/) { if (n > 0) break; continue }
        if (line[i] ~ /^[A-Za-z][A-Za-z0-9-]*:[ \t]/) { n++; start = i } else break
      }
      if (want == "trailers") { for (i = start; i < start + n; i++) print line[i] }
      else { for (i = 2; i < start; i++) print line[i] }
    }'
}
trailers=$(split_msg trailers)
body=$(split_msg body)
# the value of a trailer, trimmed: values KEY
values() { printf '%s\n' "$trailers" | grep -E "^$1:[[:blank:]]" | sed -e "s/^$1:[[:space:]]*//" -e 's/[[:space:]]*$//'; }
count() { printf '%s\n' "$trailers" | grep -cE "^$1:[[:blank:]]"; }`.split("\n");
}

/**
 * The reason check of the commit-msg hook (R-17) — reasonTrailerProblems in
 * POSIX sh, from the same patterns: only when the trailer block has
 * `Changed-Tabs`, `Reason` or `Reasons`. No shell `${…}` here — the template
 * literal would take it. A value list is checked for empty entries before it
 * is split: `$(…)` drops trailing empty lines, the engine does not.
 */
function reasonCheckLines(): string[] {
  return String.raw`# reasons per tab (R-17): only when the message gives them
fail() { echo "taraflow: [TARA] commit: $1." >&2; exit 1; }
ct_count=$(count Changed-Tabs)
r_count=$(count Reason)
o_count=$(count Reasons)
if [ "$ct_count" -gt 0 ] || [ "$r_count" -gt 0 ] || [ "$o_count" -gt 0 ]; then
  [ "$ct_count" -gt 0 ] || fail "Reason trailers without a Changed-Tabs trailer"
  [ "$ct_count" -eq 1 ] || fail "more than one Changed-Tabs trailer"
  [ "$o_count" -le 1 ] || fail "more than one Reasons trailer"
  not_required=0
  if [ "$o_count" -eq 1 ]; then
    [ "$(values Reasons)" = "${REASONS_NOT_REQUIRED}" ] || fail "Reasons is not '${REASONS_NOT_REQUIRED}'"
    not_required=1
  fi
  ct=$(values Changed-Tabs)
  if printf '%s\n' "$ct" | grep -qE '(^|,)[[:space:]]*(,|$)'; then
    fail "Changed-Tabs is not a list of '<Tab> (<count>)': $ct"
  fi
  tabs=""
  while IFS= read -r entry; do
    entry=$(printf '%s' "$entry" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')
    printf '%s\n' "$entry" | grep -qE '${CHANGED_TAB_PATTERN}' || fail "Changed-Tabs is not a list of '<Tab> (<count>)': $ct"
    tab=$(printf '%s' "$entry" | sed 's/ ([0-9]*)$//' | tr '[:upper:]' '[:lower:]' | tr -s ' ' '-')
    tabs="$tabs$tab
"
  done <<TARAFLOW_TABS
$(printf '%s\n' "$ct" | tr ',' '\n')
TARAFLOW_TABS
  dup=$(printf '%s' "$tabs" | sort | uniq -d | head -n 1)
  [ -z "$dup" ] || fail "a tab is named twice in Changed-Tabs"
  seen=""
  if [ "$r_count" -gt 0 ]; then
    n=0
    while IFS= read -r r; do
      n=$((n + 1))
      case "$r" in
        *=*) ;;
        *) fail "Reason is not '<tab>=<category>[,<category>]': $r" ;;
      esac
      tab=$(printf '%s' "$r" | sed -e 's/=.*$//' -e 's/[[:space:]]*$//')
      cats=$(printf '%s' "$r" | sed 's/^[^=]*=//')
      printf '%s\n' "$tab" | grep -qxE '${SLUG_PATTERN}' || fail "Reason is not '<tab>=<category>[,<category>]': $r"
      printf '%s' "$tabs" | grep -qx "$tab" || fail "Reason for a tab not in Changed-Tabs: $tab"
      if printf '%s\n' "$cats" | grep -qE '(^|,)[[:space:]]*(,|$)'; then
        fail "malformed reason category for $tab: (empty)"
      fi
      if printf '%s\n' "$cats" | tr ',' '\n' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | grep -qvxE '${SLUG_PATTERN}'; then
        fail "malformed reason category for $tab: $cats"
      fi
      seen="$seen$tab
"
    done <<TARAFLOW_REASONS
$(values Reason)
TARAFLOW_REASONS
    # $(…) drops a trailing empty value — the engine counts it as malformed
    [ "$n" -eq "$r_count" ] || fail "Reason is not '<tab>=<category>[,<category>]': (empty)"
  fi
  dup=$(printf '%s' "$seen" | sort | uniq -d | head -n 1)
  [ -z "$dup" ] || fail "more than one Reason for $dup"
  lines=$(printf '%s\n' "$body" | grep -E '${REASON_LINE_PATTERN}' | sed 's/^- \([^:]*\): .*$/\1/' | tr '[:upper:]' '[:lower:]' | tr -s ' ' '-')
  while IFS= read -r tab; do
    [ -n "$tab" ] || continue
    printf '%s' "$seen" | grep -qx "$tab" || fail "no Reason for the changed tab $tab"
    if [ "$not_required" -eq 0 ]; then
      printf '%s\n' "$lines" | grep -qx "$tab" || fail "no reason line for the changed tab $tab"
    fi
  done <<TARAFLOW_TABS
$tabs
TARAFLOW_TABS
fi`.split("\n");
}

/** The managed pre-commit hook: no secret in a staged *.tara.json. */
function preCommitScript(): string {
  const pattern = [SECRET_KEY_PATTERN, ...SECRET_VALUE_PATTERNS].join("|");
  return [
    "#!/bin/sh",
    `# ${MANAGED_MARKER} — HOOKS_VERSION=${HOOKS_VERSION}`,
    "# Managed by TARAflow — do not edit; regenerated on update.",
    "# Blocks a commit that stages a *.tara.json containing a secret (an",
    "# issue-tracker token, a password, a private key). Prints file and line,",
    "# never the value. Self-contained POSIX sh.",
    `pattern='${pattern}'`,
    "found=0",
    "set -f",
    "IFS='",
    "'",
    "# unquoted: git quotes a non-ASCII path, which then no longer ends in .tara.json",
    "for f in $(git -c core.quotePath=false diff --cached --name-only --diff-filter=ACM 2>/dev/null | grep -E '\\.tara\\.json$'); do",
    '  lines=$(git show ":$f" 2>/dev/null | grep -nE -- "$pattern" | cut -d: -f1 | tr "\\n" " " | sed "s/ $//")',
    '  if [ -n "$lines" ]; then',
    '    echo "taraflow: possible secret in $f (line $lines)" >&2',
    "    found=1",
    "  fi",
    "done",
    'if [ "$found" -eq 1 ]; then',
    '  echo "taraflow: commit blocked — tokens belong in the OS keychain, not in the project file." >&2',
    '  echo "taraflow: open and save the project in TARAflow 0.15.2 or later to remove them." >&2',
    "  exit 1",
    "fi",
    "exit 0",
    "",
  ].join("\n");
}

export function parseHookVersion(content: string | null): number | null {
  if (!content || !content.includes(MANAGED_MARKER)) return null;
  const m = content.match(/HOOKS_VERSION=(\d+)/);
  return m ? Number(m[1]) : null;
}
export function isManagedHook(content: string | null): boolean {
  return !!content && content.includes(MANAGED_MARKER);
}
export function normalizeHooksPath(value: string | null): string | null {
  if (value == null) return null;
  return value.trim().replace(/\\/g, "/").replace(/\/+$/, "");
}

export interface HookFileStatus { name: HookName; present: boolean; managed: boolean; version: number | null; current: boolean; }
export interface HooksStatus { ok: boolean; hooksPathConfigured: boolean; hooksPathValue: string | null; hooks: HookFileStatus[]; toWrite: HookName[]; }

async function readHooksPath(run: GitRunner, repoPath: string): Promise<string | null> {
  // `git config --get core.hooksPath` prints the value ONLY when it is set, so
  // stdout presence is the reliable signal. Do NOT gate on the exit code — some
  // IPC git runners don't propagate a 0 on success, which would make a correctly
  // configured repo look unconfigured and the "install hooks" warning stick.
  const res = await run(["config", "--get", "core.hooksPath"], repoPath);
  const v = (res.stdout ?? "").trim();
  return v.length ? v : null;
}

export async function inspectAuditRepoHooks(run: GitRunner, io: FileIO, repoPath: string): Promise<HooksStatus> {
  const hooksPathValue = await readHooksPath(run, repoPath);
  const hooksPathConfigured = normalizeHooksPath(hooksPathValue) === HOOKS_PATH_REL;
  const hooks: HookFileStatus[] = [];
  const toWrite: HookName[] = [];
  for (const name of MANAGED_HOOKS) {
    const content = await io.read(hookPathOf(repoPath, name));
    const managed = isManagedHook(content);
    const version = parseHookVersion(content);
    const present = content !== null;
    const current = present && managed && version === HOOKS_VERSION;
    hooks.push({ name, present, managed, version, current });
    if (!current) toWrite.push(name);
  }
  return { ok: hooksPathConfigured && toWrite.length === 0, hooksPathConfigured, hooksPathValue, hooks, toWrite };
}

export async function applyAuditRepoHooks(run: GitRunner, io: FileIO, makeExecutable: MakeExecutable, repoPath: string): Promise<HooksStatus> {
  // Set core.hooksPath and FAIL LOUDLY if it doesn't take. (simple-git blocks
  // this by default — the main-process git:rawInDir must opt in via
  // `{ unsafe: { allowUnsafeHooksPath: true } }` — and a silent failure here
  // used to leave the hook written but unconfigured, so the warning stuck.)
  const cfg = await run(["config", "core.hooksPath", HOOKS_PATH_REL], repoPath);
  if (cfg.code !== 0) {
    throw new Error(
      cfg.stderr?.trim() ||
        `git config core.hooksPath failed (exit ${cfg.code})`,
    );
  }
  for (const name of MANAGED_HOOKS) {
    const path = hookPathOf(repoPath, name);
    await io.write(path, hookScript(name));
    await makeExecutable(path);
  }
  return inspectAuditRepoHooks(run, io, repoPath);
}