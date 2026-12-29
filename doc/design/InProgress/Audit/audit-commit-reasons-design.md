# Audit commit — a reason per tab instead of the change list (R-17)

**Status:** v1.2 · 2026-12-29 · export of a commit (Markdown / CSV / HTML), manual test guide — 0.22 patch 14, step 4 done · v1.1 · 2026-12-28 · a repository without a commit shows an empty history, not an error — 0.22 patch 13 · v1.0 · 2026-12-28 · fifth review of the other instance (non-ASCII paths in hooks and
engine, history errors, root commit) fixed — 0.22 patch 12 · v0.9 · 2026-12-28 · fourth review of the other instance (non-ASCII paths, paging)
fixed — 0.22 patch 11 · v0.8 · 2026-12-28 · third review of the other instance (prefill, first commit, renames)
fixed — 0.22 patch 10 · v0.7 · 2026-12-28 · second review of the other instance (editor commits, dialog)
fixed — 0.22 patch 09 · v0.6 · 2026-12-28 · step 4a (history of the file, changes of a commit) implemented —
0.22 patch 08 · v0.5 · 2026-12-28 · step 3b (own templates, switch-off, recent reasons, prefilled
tool reasons) implemented — 0.22 patch 07 · v0.4 · 2026-12-28 · step 3a (dialog: reason per tab, catalogue with the default
templates, read-only preview) implemented — 0.22 patch 06 · v0.3 · 2026-12-28 · review of the other instance: hook reads the trailer block like
the engine, `Reasons: not-required`, reason lines mandatory, categories by form — 0.22 patch 04 ·
v0.2 · 2026-12-28 · step 2 (tab of every change, counts) implemented — 0.22 patch 03 ·
v0.1 · 2026-12-27 · design approved by the user (all recommendations, 2026-12-27); step 1
(message format, schema, hook, engine) implemented — 0.22 patch 02.
**Roadmap:** `roadmap-to-1.0.md` R-17 (decided 2026-12-27: (a) – (d)), §3.3; progress
`release-0-22-progress.md` items 1 – 4.

## 1. Why

Until 0.21 `generateCommitMessage` wrote every change with old → new into the commit
message, plus the fields the DiffService does not cover (`unlisted-changes.ts`, 0.20 item
16). On large regenerations the message grew to hundreds of KB (E2BIG at `git commit`, the
0.21 stopgap: grouped lines, message through a file). The list repeats what the commit
already signs: the `.tara.json` of the parent against the commit. What the trail does not
have is the **why**.

From 0.22 a commit says why, per changed tab; the list of changes is rebuilt from the two
files whenever someone asks ("Changes of this commit", §6).

**The git diff stays the truth.** The rebuilt list comes from the DiffService of the
TARAflow version that shows it; as the DiffService evolves, two releases may list the same
commit differently (a field newly covered, a label renamed). The export says which version
built it and gives the `git diff` command (§6).

## 2. Message format

```
[TARA] Review round 2 — machine.tara.json

- Threats: Review finding RF-12 (SEC-88): T-007 rated too low
- Risks: Review finding RF-12 (SEC-88): residual risks re-rated

Changed-Tabs: Threats (12), Risks (2)
Reason: threats=review
Reason: risks=review,customer-feedback
Project: Smoke Detector [id]
Project-File: machine.tara.json
Affected-Phases: Threats, Risks
Batch-Size: 14
Author: …
Reviewed-by: …
Date: …
```

- **Subject** unchanged: `[TARA] <round> — <file>`.
- **Body:** one line `- <Tab>: <reason>` per changed tab with a reason text, in tab-bar
  order; line breaks of the text become spaces. The leading `- ` keeps a parser from taking
  body lines for trailers. The text is free and committed as written (the language the
  analyst chose); "same reason for all tabs" still writes one line per tab.
- **`Changed-Tabs`:** the changed tabs with the number of changes, English labels
  (`REASON_TAB_LABELS`).
- **`Reason`:** one trailer per changed tab, `<tab-id>=<category>[,<category>…]`. The tab id
  is in the value, so the pairing does not depend on the order of the trailers. Several
  categories are allowed (a workshop that also closes a review finding).
- **Tab ids** (`REASON_TABS`): `project` (General), `hazards`, `dfd`, `assets`, `threats`,
  `attack-trees`, `risks`, `documentation`, `compliance`, `integration`, `audit`. The id of a
  label is the label in lower case, spaces → hyphens.
- **Categories** (`REASON_CATEGORIES`): `workshop`, `review`, `customer-feedback`,
  `correction`, `regeneration`, `migration`, `derived`, `other`; a project's own templates
  use `x-<name>`. English, language-independent — the text is what is translated. The list
  is the dialog's; the checks accept every well-formed category (§3), so a category added by
  a later release passes an older verifier and needs no new hook version.
- **The trailers of the old format stay**, all of them (`Affected-Phases`, `Batch-Size` are
  required trailers of the schema since 0.15). The change list in the body is gone.
- **Obligation switched off** (audit configuration, §5): `Changed-Tabs`, the trailer
  **`Reasons: not-required`** and `Reason: <tab>=other` per tab, no body line. Without that
  trailer every changed tab must have its reason line — an auditor tells "switched off" from
  "forgotten" (review of the other instance, 2026-12-28; user 2026-12-28).

Code: `features/audit/models/commit-reasons.ts` (pure, no imports — used by the message, the
schema predicate and the hook); `generateCommitMessage` takes `reasons` (absent → the old
format, until the commit dialog asks for reasons).

## 3. Compatibility and checks

- Messages of the old format (no `Changed-Tabs`, no `Reason`) stay valid — the required
  trailers did not change. No project schema change.
- **Consistency rule** (`reasonTrailerProblems`), only when the trailer block has
  `Changed-Tabs`, `Reason` or `Reasons`: exactly one `Changed-Tabs`, each entry `<Label> (<n>)`
  (no empty entry), no tab twice; `Reasons` at most once and only `not-required`; every tab of
  `Changed-Tabs` has exactly one `Reason`; every `Reason` names one of its tabs and has at
  least one category; tab ids and categories are checked by their **form** (lower-case words
  joined by hyphens), not against a list — a tab or category added by a later release passes
  an older engine; unless `Reasons: not-required`, every tab of `Changed-Tabs` has a reason
  line `- <Tab>: <text>` with a text that is not blank.
- **Hook and engine read the same parts.** The engine reads the last trailer block and the
  body before it (`parseCommitMessage`: from the end, blank lines skipped up to the first
  trailer, then trailers up to a blank or another line). Until hook version 3 the hook
  searched the whole message; the review of the other instance (2026-12-28) found messages the
  two judged differently — a trailing comma in `Changed-Tabs`, an empty `Reason` next to a
  valid one (hook accepted, engine rejected: the hook's mistake would have stayed in the
  signed trail), a hand-written text line starting with `Reason:` in an old-format message,
  `Reason:` without a space. Since version 4 the hook splits the message with the same rule
  (POSIX awk) and checks every value list for empty entries before splitting it (`$(…)` drops
  trailing empty lines). This also applies to the required trailers: they must be in the
  trailer block, as the engine has always required.
- **The hook judges the message git commits** (second review, 2026-12-28): `commit-msg` runs
  before git's cleanup, so a message written in the editor (`git commit`, `-v`, `--amend`)
  still ends in git's comment lines — read from the end, version 4 as built in patch 04 found
  no trailer block and refused every such commit (`-F` and the app were not affected). The
  hook now cleans the message first, as git does: the diff after the scissors line of `-v`
  goes, then `git stripspace --strip-comments` (honours `core.commentChar`; also drops trailing
  white space). The parity test compares the hook with the predicate on that cleaned message
  — what the engine reads from the history later — and a second test commits with a real git
  in the editor, with `-v`, `--amend` and another comment character. Left open: `git commit -F`
  keeps lines starting with `#` (cleanup "whitespace"); the hook ignores them, the engine
  would see them. The app never writes such lines.
- **Where:** in the shared predicate `validateAuditMessage` (problem `reason-mismatch`) →
  the engine finding **`MSG_REASON`** (warning, acknowledgeable; **AVE v4**) and the managed
  `commit-msg` hook (**HOOKS_VERSION 5** since patch 12, POSIX sh generated from the same patterns). A test
  runs the generated hook with `sh` against the predicate, message by message (39 cases,
  including the ones of the review), plus the editor commits with a real git (patch 09).
- **Not checked: `Changed-Tabs` against the change.** The trailer is what the dialog
  computed; nobody compares it with the diff of the commit. The engine could do it once the
  CLI carries the DiffService and the migrations — `change-tabs.ts` is a pure module for that
  reason. Open, not planned for 0.22.
- **Non-ASCII file names** (fifth review, 2026-12-28; patch 12): both hooks read the staged
  paths with `git diff --cached --name-only`, which quotes a non-ASCII path — it no longer
  ended in `.tara.json`, so for `Tür.tara.json` the secret scan and the message schema did not
  run at all (shipped since the hooks of 0.15 / 0.19). They now run `git -c
  core.quotePath=false diff …` (a hook runs git itself, the argument policy does not apply).
  The engine reads the changed paths with `diff-tree -z` (AVE-v1.md v4). **HOOKS_VERSION 5**;
  version 4 is left to a possible 0.21.x hotfix with this fix alone, so a repository that took
  it is offered the 0.22 hooks again.
- Every audit repository shows "Install git hooks" once after the update (version 3 → 5) —
  release note.

## 4. Tabs of a change (step 2)

Every change of a commit belongs to exactly one tab, so none goes through without a reason:

- DiffService phases (`PHASE_TAB`): `dfd`, `assets`, `threats`, `risks`, `attacktrees` → the
  tab of the same name; `item-definition`, `components` → `project`; `goals-claims` → `risks`
  (edited from the risk dialog); `verification` → `audit` (verification panel).
- Fields the DiffService does not cover (`unlisted-changes.ts`): the top-level key of the path
  — `risks.*` → risks, `hazards.*` → hazards, `compliance.*` → compliance, `documentation.*`,
  `integration.*`, `audit.*` likewise; `info`, `settings`, `methodSelected`, `strideMethod`,
  `status`, `itemDefinition`, `sourceBindings`, `components`, `schemaVersion` → project;
  `phaseStatus.<phase>` → the tab of that phase (in practice derived — the register leaves it
  out); `cybersecurityConcept.verifications` → audit, the rest of the concept → risks; an
  unknown key and the runtime keys older files still carry (`lastOpened`, `isOpen`, …) →
  project.
- Every place the DiffService does not cover is listed now, each with its tab
  (`ChangeItem.tab`); the cap of 20 places (0.20 item 16) is gone — the counts per tab must
  be exact, and the old-format message groups long lists anyway.
- Such a place counts as new when it was absent at HEAD and as deleted when it is gone (a
  hazard added, another removed) — until patch 09 every one counted as changed, so the count
  line read "0 new, 2 changed" (second review, 2026-12-28); the total was right.
- Guards: `TOP_LEVEL_TAB` has exactly the keys of `ProjectOnDisk` (checked by `tsc` in
  `change-tabs.test.ts`); every phase id the DiffService writes is in `PHASE_TAB`; the top-level
  keys of the fixtures are assigned or known legacy keys; the counts of all tabs add up to the
  changes of the commit.
- Code: `features/audit/models/change-tabs.ts` — `tabOfPath`, `tabOfChange`, `changesByTab`
  (tabs in tab-bar order with count, added / modified / deleted and the phases of the tab; a
  phase spread over several tabs is split).
- The dialog shows a count line per tab ("Threats: 12 changed — 3 new, 8 changed,
  1 deleted") with the detail list to expand (the phase diff viewer per tab).

## 5. Commit dialog and reason catalogue (step 3)

- Per changed tab a mandatory reason (text) and its categories; "Same reason for all tabs".
- **Catalogue** (R-17 (d)): templates grouped by category; a click inserts the text and sets
  the category; placeholders (`{participants}`, `{ticket}`, `{finding}`, `{version}`,
  `{customer}`, `{date}`) become input fields and must be filled before the commit is
  possible. Sources: default templates via i18n (UI language), the project's own templates
  in the audit configuration (`reasonTemplates?: {id, category, text}[]`, optional, in the
  field register), the reasons used recently in this project file (read from `git log`, not
  stored). The text stays editable.
- **Prefilled** for changes the tool made — only where the tab holds nothing else: derived
  values only → `derived` (`migration` when the schema changed). **Offered**, not prefilled,
  where the analyst may have changed the tab too: a schema change → General `migration`
  ("Migration from schema N to M"), a change of the catalogue stamp → Threats `regeneration`
  with the versions (§5 step 3d).
- The message field becomes a read-only preview — the reasons are where the analyst writes.
  The Audit tab's summary shows the changed tabs with their count line instead of a message
  preview (the message needs the reasons).
- **Built in step 3a** (patch 06): `models/reason-templates.ts` (default templates by i18n key
  with English fallback, placeholders `participants`, `date`, `finding`, `ticket`, `customer`,
  `version`; drafts: a template sets text and category, the placeholder fields fill the text,
  editing the text by hand drops the fields and an open `{name}` still blocks; a draft needs a
  text, no open placeholder and a category), `components/commit-reasons-editor.tsx` (per tab:
  count line, "Show changes" with the phase diff viewer of the tab, text, catalogue menu by
  category, placeholder fields, category chips; "Same reason for all tabs" with one editor);
  the commit dialog builds the message from round, reviewer and reasons and enables Commit
  only when every tab's draft is complete. Translated tab names follow the tab bar (the
  committed labels stay English).
- **A pick replaces the previous pick's categories** (second review, 2026-12-28): the draft
  remembers which categories the last template, recent reason or prefill set (`auto`); the
  next pick removes them, a category clicked by hand stays. Before, "Workshop" then "Review"
  committed `workshop,review` — a wrong statement in a signed trail. The dialog resets its
  drafts only when it opens (a new config object after the Audit tab's git lookups wiped what
  had been typed).
- `reasonsRequired?: boolean` in the audit configuration (absent = true); off → §2 last
  bullet. The reasons are optional then, not hidden: a tab with a text gets its line as usual,
  a tab without one gets `Reason: <tab>=other` (or the categories chosen); an open placeholder
  still blocks.
- **Built in step 3b** (patch 07):
  - `AuditConfig.reasonTemplates` (`ProjectReasonTemplate {id, category, text}`) and
    `reasonsRequired`, edited in the audit settings (tab Rounds,
    `components/reason-settings-section.tsx`): the switch on removes the field, the last template
    removed removes the list — no defaults on disk. An own category is `x-` + the name as a slug.
    Both are project policy: `prepareForDisk` keeps them, and the audit diff lists their change
    (a path of `audit/config` the register does not name is audited). `normalizeAuditConfig`
    now keeps every field but the retired ones — its list of kept fields had dropped
    `verificationMaxAgeDays` on every save of the settings dialog.
  - The catalogue: "Recently used" (`services/recent-reasons.ts`: `git log --max-count=30
    --format=%x1e%B -- <file>`, the body lines with the categories of the tab's `Reason`
    trailer, each text once, at most 8), "Templates of this project" (broken entries of a
    hand-edited file are skipped), then the defaults by category. The category chips add the
    own categories.
  - Prefill (`models/tool-reasons.ts`), only into the drafts the dialog opens with: the schema
    at HEAD (as committed) ≠ the file being committed → General and every derived-only tab
    `migration` ("Migration from schema 14 to 15"); a derived-only tab otherwise `derived`; the
    catalogue stamp of a method changed while HEAD had generated threats → Threats
    `regeneration` with the versions ("per-element 2 → 3"). A first generation is not a
    regeneration.
- **Step 3d** (patch 10, third review of the other instance, 2026-12-28): a tab is prefilled
  only when it holds tool changes only. That is certain only for derived values — the
  `derived` phase exists only when the file holds nothing else. Threats after a catalogue
  update and General after a migration may hold the analyst's changes too: a hand change went
  into the signed trail as `threats=regeneration`, and Commit was enabled without any input.
  `toolReasons` now returns `drafts` (certain) and `suggestions` (offered under the count line
  with "Use"; the tab stays open until the analyst takes it or writes their own; taking it is
  a pick — a template afterwards replaces its category).
- **First commit of a file** (step 3d): without a committed version the fields the DiffService
  does not cover were not listed, so their tabs (hazards, compliance …) asked no reason. The
  dialog now lists them as new, per record (`withFirstVersionChanges`: compared with the
  file's empty shape — structure kept, lists emptied, values left out).

## 6. Changes of this commit (step 4)

- A history section in the Audit tab: the `[TARA]` commits of the project file (subject,
  author, date, signature, reasons per tab; old-format commits with their message).
- "Show changes": the file at `<c>^` against `<c>`, DiffService + `unlistedChangesOf`,
  grouped by tab (§4). Older files are migrated first — the loader is an app-layer callback
  (feature independence).
- **Built in step 4a** (patch 08): `services/audit-history.ts` (`git log --max-count=50
  --format=%x1e%H%x1f%an%x1f%aI%x1f%G?%x1f%B -- <file>`, only `[TARA]` subjects; a page holds
  50 commits of the file — since patch 11 the next page asks for more instead of `--skip`),
  `hooks/useAuditHistory.ts` (read when the repository is bound and after each commit),
  `components/audit-history.tsx` below the summary of the Audit tab: round, date, author,
  short hash, signature (`%G?`: G/U signed, N not signed, B bad, R revoked, X/Y expired,
  E not checked), reviewer, the reasons per tab with count and categories (`no reason (not
  required)` under `Reasons: not-required`); an old-format commit shows its message on
  request. "Changes of this commit" loads on demand: `git show <c>:<file>` and
  `<c>^:<file>`, the DiffService on the pair, the uncovered fields from the committed texts,
  grouped by tab like the commit dialog, with the note "rebuilt by TARAflow — the git diff is
  the truth: `git diff <c>^ <c> -- <file>`". A file new at the commit: every value new.
- **Step 3d** (patch 10, third review): the history follows renames (`git log --follow
  --name-only`, each entry carries the file's path at that commit, shown "as <path>" when it
  differs, and its changes are loaded under that path). Step 3e (patch 11, fourth review): with
  `-z` (`git log -z --name-only`, `git show -z --name-status`) — without it git quotes a
  non-ASCII path (`"T\303\274rsteuerung.tara.json"`, core.quotePath; `-c` is refused by the
  git argument policy) and every commit of such a file was "unreadable"; and no `--skip`: with
  `--follow` git skips commits of the repository and loses the rename in the skipped part —
  commits went missing without a sign. "Load older commits" asks for the newest 100, 150 …
  commits of the file and replaces the list. Step 3f (patch 12): a failed git read keeps the
  list and shows the error (it said "No audit commit of this file yet"); a root commit is
  recognised also through simple-git, the app's runner — `rev-parse --verify --quiet` exits
  non-zero without a word there, which simple-git returns as success with no output. Step 3g (patch 13): in a repository without a commit `git log` fails ("does not have any commits yet"); when the log fails, `rev-parse --verify --quiet HEAD` decides — no output means no commit and an empty history, a hash means a real error. The message text is never compared (git translates it). What the parent held is told apart
  (`PreviousVersion`): the same path; renamed in this commit (`git show --name-status -M`,
  compared with the old name, the git command names both paths); added in this commit;
  the first commit of the repository (`rev-parse <c>^` fails); unreadable (not JSON, or git
  cannot show it — nothing rebuilt, the git diff is pointed to). Before, all but the first
  said "first version". A new file lists the uncovered fields as new too, as the dialog does.
- **The migration of the pair** (`app/services/history-migration.ts`, passed to the Audit tab
  as `migrateProjectFile`): one call for both versions. The migrations 4→5, 5→6 and 6→7 give
  records random UUIDs, so two versions before schema 7 migrated one by one would have
  different ids and every record would look new (found while building 4a). Both versions of
  schema ≥ 7 are migrated (`parseAndRepair`); a pair with a version before schema 7 is
  compared as committed. Guard: every fixture of schema ≥ 7 migrates to the same project
  twice.
- **Export** for an auditor without TARAflow: **Markdown, CSV and HTML** (user 2026-12-27) —
  header (hash, subject, author, date, signature), reasons per tab, changes per tab with old
  → new incl. the uncovered fields, and the note "rebuilt by TARAflow <version>; the git diff
  is the truth: `git diff <c>^ <c> -- <file>`".
- **Built in step 4b** (patch 14): `services/history-export.ts` — pure functions, one file per
  commit (*Export* on each commit of the history, a menu with the three formats; the changes
  are loaded once and shared with "Changes of this commit"). In English, like the commit
  message and the DiffService labels: the export is a record, not UI. Values whole (a list as
  JSON, not "[3 items]"); the record by the id the analyst knows, never an internal uuid.
  Markdown: header list, reasons, changes per tab as a list with `old` → `new`; HTML: a
  standalone page, every value escaped, no script; CSV: UTF-8 with BOM, one row per changed
  field (a change without fields one row, a reason without a rebuilt change one row), columns
  Commit, Date, Author, Signature, Tab, Reason, Categories, Phase, Change, Record, Description,
  Field, Old value, New value, Rebuilt by, Git diff — a cell a spreadsheet would run as a
  formula (`=`, `+`, `-`, `@`, tab, CR) is prefixed with `'` (the values come from a project
  file). The git command quotes a path with a space or a shell character. The version is
  package.json's, set by `vite.config.ts` (`define: __APP_VERSION__`,
  `shared/utils/app-version.ts`; "development" in tests). File name
  `<file>-<short hash>-changes.<md|csv|html>`. Manual test: `doc/Testing/manual/release-0.22.md`
  section A.

## 7. Steps

| Step | Content | Patch | Item | State |
|---|---|---|---|---|
| 1 | Message format, consistency rule, hook v4, `MSG_REASON` (AVE v4), this document | 02 | 1 | done |
| 1b | Review: hook reads the trailer block like the engine, `Reasons: not-required`, reason lines mandatory, categories by form | 04 | (1) | done |
| 2 | Tabs of a change, counts, guard test | 03 | 2 | done |
| 3a | Dialog: reason per tab, same for all, catalogue with default templates, placeholders, read-only preview | 06 | — | done |
| 3b | Own templates and switch-off in the audit configuration, recent reasons from git log, prefilled tool reasons | 07 | 3 | done |
| 4a | History and "Changes of this commit" | 08 | — | done |
| 3c | Second review: hook cleans the message like git (editor commits), dialog resets only on opening, a template replaces the previous pick's category, count line new / deleted for uncovered fields | 09 | (1, 3) | done |
| 3d | Third review: tool reasons prefilled only for tool-only tabs (else offered), first commit lists the uncovered fields, history follows renames and tells new / renamed / root / unreadable apart | 10 | (3) | done |
| 3e | Fourth review: non-ASCII paths (`-z`), paging without `--skip` across a rename | 11 | (4) | done |
| 3f | Fifth review: hooks and engine read non-ASCII paths (HOOKS_VERSION 5, `diff-tree -z`), history keeps its list on a git error, the root commit through simple-git | 12 | (1, 4) | done |
| 3g | A repository without a commit shows an empty history, not an error | 13 | 4 | done |
| 4b | Export Markdown / CSV / HTML, manual test guide | 14 | 4 | done |
