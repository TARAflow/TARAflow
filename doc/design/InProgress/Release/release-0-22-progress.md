# TARAflow 0.22 — progress checklist

**Purpose:** one list of the work of 0.22 (roadmap §3.3, including "Carried over from the 0.21
release", and the decision rows R-14 – R-17), so the progress after each patch is a count, not
a feeling. An item is ticked in the patch that finishes it. Changes of scope (a cut, a new item,
a new weight) are written here and in §3.3.

**Weights** (user 2026-12-28): every item has a size, set when the item is written —
**S = 1** (one patch, one place), **M = 2** (one or two patches, several files), **L = 4**
(three or more patches, new UI, or a result change across the catalogue). An item larger than
L is split into items, not weighted higher. A weight changes only with a note here (so progress
never jumps back unexplained). Progress = done weight / total weight; the report after each
patch also gives the item count. Before 2026-12-28 the items were of equal weight (40 items).

**Marks:** **(R)** changes threat, risk or stored results on purpose — before the RC (roadmap §2
rule 1) and named in the release note (rule 2). **(S?)** may change the file format (a schema
bump raises the minor version; additive fields follow rule 5).

**Order:** row 1 (R-17) first (user 2026-12-27). Then items 35a and 35b (security: the paths the
renderer may name in the main process), the decisions R-14, R-15 and R-16 (items 13, 15, 16a — they block their build,
review 2026-12-28; all three decided 2026-12-29 as recommended), item 5 (threat texts independent of the UI language — every later
regeneration writes texts, so the result diffs of the following items stay clean), items 6 – 8
together (same properties), the catalogue pass 9 – 12, then 13 – 17. Item 38 before 39, so the
split runs against the new guards.

**Split** (user 2026-12-28, review of the other instance): the standards (items 18 – 22) moved
to 0.23 (roadmap §3.4); items 5, 16 and 17 were split into a / b (larger than L). Item 35 split into 35a / 35b
(user 2026-12-29): limiting git alone closes nothing while `file:writeText` and
`file:makeExecutable` take any path — the file channels are 35b (M); total weight 74 → 76. Item 41
(Audit tab in sub-tabs, S) added after the manual test of patch 17 (user 2026-12-29); total
76 → 77. Order: 41 right after 35a (the same file as patch 18), then 35b. Item 5c (the component part of
item 5, M) split off 5a after the review of the design (2026-12-29: risks' copies and components
made 5a larger than L); total 77 → 79. Item 8b (DFD notices D10, S) added after the review of
bab1fb82 (user 2027-01-01); total 79 → 80. Item 9 re-estimated M → S after its check (2027-01-01);
total 80 → 79.

**Status:** 2027-01-01 · **34 of 79 weight done (43.0 %)** · 15 of 42 items · row 1: 11 of 11 ·
row 2: 17 of 35 · row 4: 2 of 18 · row 5: 4 of 15

## Row 1 — R-17 audit commit message (built first) — weight 11

- [x] 1. **M** R-17 design and message format: one reason line per changed tab, `Reason:` category trailer, `Changed-Tabs:`; `message-schema.ts` and the git hook accept the old and the new format (old trails stay valid) — `audit-commit-reasons-design.md`, `MSG_REASON` (AVE v4), hook v4 (02); after review: the hook reads the trailer block like the engine, `Reasons: not-required`, reason lines mandatory, categories by form (04); second review: the hook cleans the message like git — commits written in the editor, with `-v` or `--amend` were refused (09); fifth review: hooks (HOOKS_VERSION 5) and engine read non-ASCII paths — for `Tür.tara.json` the secret scan, the message schema and the TCS check did not run (12)
- [x] 2. **S** R-17 tab assignment: every change — including the fields the DiffService does not cover (`unlisted-changes.ts`) — goes to the tab of its path; a count line per tab — `change-tabs.ts`, counts shown by the dialog of item 3 (03)
- [x] 3. **L** R-17 commit dialog: a mandatory reason per changed tab, "same reason for all tabs", a reason catalogue to click from (templates per category with placeholders that must be filled, the project's own templates, recently used reasons), the switch-off in the audit configuration, prefilled reasons for changes the tool made — dialog, catalogue with default templates and placeholders, read-only preview (06); the project's own templates and the switch-off in the audit settings (`reasonTemplates`, `reasonsRequired`), recent reasons from git log, prefilled migration / derived / regeneration (07); fix on the way: the settings dialog's save dropped `verificationMaxAgeDays` (07); second review: drafts reset only on opening, a template replaces the previous pick's category, count line new / deleted for uncovered fields (09); third review: tool reasons prefilled only for tabs with tool changes only (else offered), the first commit lists the uncovered fields (10)
- [x] 4. **L** R-17 "Changes of this commit" (the commit's parent against the commit, incl. the unlisted fields) in a history of the Audit tab, with an export (Markdown, CSV, HTML) for an auditor without TARAflow — history section and "Changes of this commit" (08); history follows renames, new / renamed / root / unreadable predecessor told apart (10); non-ASCII paths and paging across a rename (11); history keeps its list on a git error, root commit through simple-git (12); a repository without a commit is an empty history (13); export Markdown / CSV / HTML per commit and manual test guide `doc/Testing/manual/release-0.22.md` section A (14)

## Row 2 — result-changing (before the RC, rule 1) — weight 35

- [x] 5a. **L** (R)(S?) Threat texts independent of the UI language — storage: the catalogue texts in the project language or as template reference + parameters, migration of stored texts — `threat-text-language.md` (decided 2026-12-29: project language + translated display, detect and rewrite once on open, outside `parseAndRepair`; design 24); characterization, mixed fixture, cause text of customised threats kept (27); `templateRef`, resolver with explicit language, writers on the project language, first generation sets it (28); the conversion as a pure function with generic threats and the several-matches rule (31, review of d78d7994); the conversion on open in both open paths and the restore, notice, tool reason `migration` for Threats and Risks (32); examples: 2318 referenced, 18 unmatched, none rewritten — results dump unchanged, examples convert when opened (manual test C); review of 3e1638a8 (33): read-only file opens unsaved, reasons per tab (Threats only rewritten texts, General the language, Risks none), `templateRef` derived in the audit, unrecognised threats in the notice
- [x] 5c. **M** (R) Threat texts independent of the UI language — imported components: `templateRef` outside the snapshot content hash, the review basis of a catalogue threat without its text (no review after a component team converted; a conversion that rewrites texts is a newer state of the component — only `templateRef` alone leaves the hash, §5.1) — `threat-text-language.md` §5.1 (review 2026-12-29, step 3b); built in patch 29 (hash without `templateRef`, catalogue threats compared by template; open `reviewBasis` entries stored with the text stay open until confirmed — release note); patch 30 after the review of 8c3d1f23 (the template id alone missed a change of domain and of the flow's ends): basis by the English catalogue text from `templateRef` or the detected source, plus source, target and trust boundary; detection as a pure module (`threat-text-source.ts`) for step 4. Ticked again with 30 — the tick of 29 was early
- [x] 5b. **M** (R) Threat texts independent of the UI language — translated on display, regeneration writes the project language — display in the UI language built (34: tables, dialogs, matrices, search); review of c130659a (35: per field, drift dialog, findings, attack-tree selection, one auto-save error); the report in its language (data built in `DocConfiguration.language`, PDF download too — the transform's labels follow it as well), the settings field *Language of the threat texts* (a change rewrites the texts nobody edited and the risks' copies; other General edits rewrite nothing), new projects in the UI language (36)
- [x] 6. **M** (R) Model coverage stage 2 — the matrix and the threats react to `updateEncryption` and `keyRenewal` — `update-key-credential-coverage.md` (design for items 6 – 8, 37; v0.2 after the review of 7ec6bf2f, 39 — D1 every matching gap template with further causes, D3/D6 explicit values only, D4 renewal and revocation apart, D5 matrix only; review flag compares the template's catalogue, 38); step 2a built (40: a slot winner carries every matching gap template — measures and `furtherCauses`, review reason for a new cause, catalogue version 3; examples: 3 Headlamp D slots); step 2b built (41: the further causes in the risk dialog and the report); step 3 built (42: gap I-008 unencrypted update, gap I-009 renewal exposes the keys, M-I-UPD-001 / M-I-KEY-001 marked implemented by protecting values; read where shown; examples unchanged); review fix (43: secure-channel renewal protects only with an offered channel, M-T-007 / M-I-006 marked where proposed); ticket text names the further causes (44); step 4 built (45: CR 1.8 type B — policy · renewal answered by `keyRenewal` · revocation; checklist answers with AND groups and through a flow's endpoints that hold keys; field register). **Release note:** the threats carry further causes (dialogs, report, ticket); a file of 0.21 is flagged for review once per threat with a new further cause; catalogue version 3 (Headlamp: 3 D threats gain M-D-004 / V-D-005); new gap threats I-008 (unencrypted update) and I-009 (key renewal exposes the keys) and measures M-I-UPD-001 / M-I-KEY-001 where the fields are set; CR 1.8 is type B and evaluates like CR 1.9 — unknown where flows leave endpoint authentication unset (SmokeDetector, its leveled and two import variants, Simple_Test_Project, EN50742-A and -B; in the four SmokeDetector files from met through M-S-002), met by the model in Pump Station and Simple_Test_Project-IEC62443; no SL vector changes
- [x] 7. **M** (R) F-7 certificate management (CR 1.8) — built in 46 as two fields `certificateIssuer` (documentation) and `certificateRevocation` (answers the revocation items of CR 1.8 and CR 1.9; "none" fails them), shown where certificates are used. **Release note:** two new fields; CR 1.9 has a third checklist item (revocation check). Review fix (47): every endpoint of a certificate flow answers; CRL / OCSP count only with a CA as issuer, self-signed with CRL / OCSP is a DFD warning
- [x] 8. **L** (R) EMB3D update / credential templates (EMB-2b: TID-210, 215, 217, 311, 312, 314, 328) — before it D7 (48: `functional_block` / `airGapped` give a slot back to a gap set as a fact, only gap facts compete for it); D9 decided (311 / 328 explicit only, 312 deferred to after 1.0, 314 on `loginLockout` or `passwordStrength` explicitly `none`, order 328 · 311 · 314 · S-001); 53: gap S-004 brute-force login on `loginLockout` or `passwordStrength` explicitly `none`, read with the flows, M-S-LOCK-001 / M-S-PWD-001 marked where the fields show them — item 8 done; 52: gap S-003 hard-coded credentials and gap S-002 credentials the same on every device, explicit only; 51: the matcher reads fields with the flows (visibility context of the analysis graph, D7 with the same scope); update part built (50: gap T-006 unpatchable device on an explicit `none` — T-004 on `manual_local` only, unset assumed so; gap D-002 update-induced outage on an explicit automatic delivery; examples unchanged). **Release note:** new gap threat S-004 (brute-force login: no lockout or no password rules, where a guessable login reaches the element); new gap threats S-003 (hard-coded credentials: the same on every device and not changeable) and S-002 (credentials the same on every device) where the fields say so; new gap threats T-006 (device without updates, explicit `none`: measures for a secure update path or compensating controls, no longer the signing measures of T-004) and D-002 (automatic installation: fallback and controlled maintenance window); a weakness set explicitly on a functional block (S, R) or an air-gapped system (S, I) now raises its gap threat instead of being dropped with the slot; results change only where such a weakness is set — the examples are unchanged; per element only
- [x] 9. **S** (R) Embedded T-006 and the other manual alternatives checked — `catalogue-pass-0-22.md` D11 (57): T-006 stays a manual alternative (the OT data flow carries the threat: embedded T-011 / T-014, per interaction T-001 / T-002 / T-008; on the process it would replace the firmware threat T-004); T-004 drops M-T-010, keeps M-T-002 (displacement rule) and V-IF-T-001; the other 30 alternatives checked — five with a field (session, input validation, backup, supply chain, debug lock) after 1.0 with several threats per slot; write-only OT flows and the OT protocol lists noted as open points. Weight M → S (user 2027-01-01, review: smaller than planned). **Release note:** 10 embedded firmware-tampering threats in 4 examples (Simple_Test_Project-IEC62443, SmokeDetector, SmokeDetector-leveled, SmokeDetectorCase) lose the proposal "restrict the data flow to read-only" — it belongs to the OT data flow; none of their risks had selected it
- [ ] 10. **S** (R) Touchscreen out of D-009 or the ESD part split from M-IF-D-001; M-D-015 split (monitoring vs. safe state)
- [ ] 11. **M** (R) R-4 follow-ups (a) validator finding for a crossing flow with an inner location, (b) chip-boundary flags decided or dropped
- [ ] 12. **M** (R) R-4 follow-ups (c) flow-level radio template (`wireless_local`, displacement check against D-009), (d) nested physical boundaries
- [ ] 13. **M** (R) R-14 per-interaction scope of processes / data stores outside every boundary — decided 2026-12-29: widen the rule (both perspectives in "Unbounded Elements", like the transducers), then built
- [ ] 14. **S** Quick action "Convert to `mitigates`" on the S6 fallback warning (proposes, never creates; prerequisite for 15)
- [ ] 15. **S** (R) R-15 S6 fallback of the EN 50742 scope removed — decided 2026-12-29: in 0.22, after item 14
- [ ] 16a. **M** (R)(S?) R-16 measures the DFD implements in the treatment — decided 2026-12-29: yes, as *implemented*; data model (status implemented, DFD setting as evidence; Risk After stays the analyst's — no double lowering)
- [ ] 16b. **L** (R) R-16 — risk sync adds and removes the entries when the DFD changes, report, progress and tickets
- [ ] 17a. **S** Customer feedback "too many physical-disassembly threats" — the scope lever decided (e.g. physical access per boundary / product class)
- [ ] 17b. **M** (R) Customer feedback — the scope lever built (weight re-estimated after 17a, with a note)

## Row 3 — standards → 0.23

Moved to 0.23 on 2026-12-28 (roadmap §3.4); no weight in 0.22. The 0.23 checklist is written
when 0.23 starts.

- ~~18. EN 18031-1 / -2 / -3 coverage documents and K-points~~ → 0.23 (final texts and the Official Journal restrictions first)
- ~~19. EN 18031 module(s) and the shared control catalogue~~ → 0.23 (split per part)
- ~~20. EN 40000-1-2 coverage document and compliance profile~~ → 0.23
- ~~21. EN 40000-1-4 preview, data (Annex A lookup tables, Threat.X mapping)~~ → 0.23
- ~~22. EN 40000-1-4 preview, view (Statement of Applicability)~~ → 0.23

## Row 4 — UI / workflow (additive) — weight 18

- [x] 8b. **S** DFD notices where a weakness is set but not analysed (D10, `update-key-credential-coverage.md`; 54): (a) a decomposed multiprocess whose own settings match a gap template — the analysis reads the processes inside; (b) a guessable login that ends at a process that does not authenticate with no authentication onward — nobody verifies it. 55: (a) quiet once a process inside shows the same gap, threat titles instead of ids; (b) also names the target as the place to correct; examples corrected. 56: each threat title in quotes of the UI language (titles hold commas); SmokeDetector examples: `loginLockout: timed_lockout` at the Maintenance Authentication Service (user decision; CR 1.11 no longer lists it as unknown). **Release note:** two new DFD warnings, results unchanged; in the examples they appear nowhere — the three places (b) found are corrected: Headlamp MP-1 boundary authentication unset (results unchanged); SmokeDetector and SmokeDetector-leveled: the internal maintenance session carries "password" (threats unchanged; IEC 62443 matrix: CR 1.7 / CR 1.7 RE(2) n/a → unknown at the Maintenance Authentication Service, CR 1.11 lists it as unknown, CR 1.8 / CR 1.9 no longer list the flow)
- [ ] 23. **M** `mitigates` editor in the Hazard tab (barrier column in the Bowtie)
- [ ] 24. **S** Safety-function marker in the asset table and the DFD asset panel; SRSL header columns SF-ID / mitigates / implemented by
- [ ] 25. **S** S11 finding "linked to a safety function, but marked not safety-relevant"
- [ ] 26. **S** FR-S4 info finding "safety function implemented by no asset" (info severity in the hazard findings)
- [ ] 27. **S** Create the missing function asset from the barrier proposal dialog (app-layer callback)
- [ ] 28. **M** Open a copied project file as a copy with a new id
- [ ] 29. **S** Format check of the top-level sections when a project file is loaded
- [ ] 30. **S** Doc tab warnings as codes + i18n keys
- [ ] 31. **S** Stale generated documentation in project files — marked outdated or not stored
- [ ] 32. **M** Time source (F-13 `timeSource`) — marked (R) if a template reads it
- [ ] 33. **M** Risks tab slow on the large examples — measured, then fixed
- [ ] 34. **S** EN 50742 example generator updated to the converted examples (or dropped); EN 50742 factors of the A example rated

- [x] 41. **S** Audit tab in sub-tabs — Changes, History, Verification (TARA), Trail check — one active at a time; the notices of the whole tab stay above; a sub-tab only when it applies (as today); counts in the titles; the last one kept for the session (user 2026-12-29) (19)

## Row 5 — maintenance, guards, release — weight 15

- [x] 35a. **M** Paths in the main process, git: the main process grants the paths the user chose in its dialogs (`path-grants.ts`, the recent list taken over once — existing `.tara.json` only, no new import after a damaged store), derives the repository itself (`git:bindProject` replaces `git:setRepoPath`, no implicit `GitService(".")`), runs `git:rawInDir`, `git:fixedOp`, `git:restoreFile` and `audit:verify` only there, removes `git:getDiff` (`--output=` writes files) and checks the arguments of stage / commit / branch / remote / push — `main-process-path-scope.md` (design 15, review 16); grants, `git:bindProject`, git channels in scope, getDiff removed, arguments checked, `checkoutBranch` a branch only (17); origin only through a main-process dialog that shows the URL, push only to a real origin (18)
- [x] 35b. **M** Paths in the main process, files: `file:writeText` by an allowlist (`.gitignore`, `.gitattributes`, `.tara/allowed_signers`, the acknowledgements file — the hooks in `.tara/hooks` only through `installHooks`), `readProject` for granted files and any `.tara.json` in their repository, `writeProject` granted only; `pickFile` split into `pickComponent` (grants), `pickPublicKey` (content of a valid `.pub`) and `pickKeyPath`; components of another repository confirmed once in a dialog; `file:makeExecutable` and `pdf:generateFile` removed, `shell:openExternal` only https / http / mailto; a guard test over every handler that takes a path or a free argument — `main-process-path-scope.md`; file channels in scope, `installHooks`, pickers split, `makeExecutable` removed (20); components of another repository confirmed with *Open*, the open dialog on a refused path, `pdf:generateFile` removed, `openExternal` https / http / mailto, `resolveRemoteRef` checked, guard over every channel (21)
- [ ] 36. **M** Dependencies: i18next major update, `minimatch` (electron-builder)
- [ ] 37. **S** i18n leftovers: `tabs.dfd.levels.*` keys, fallback strings of `useAuditRepo` / `useAuditProtection`
- [ ] 38. **M** Architecture guards: depcruise rules feature → app and shared → features with a baseline; file-size guard (about 1500 lines, baseline of today's larger files)
- [ ] 39. **L** dfd ↔ threats cycle resolved; `asset-graph-view.tsx` split (refactor with the regression net)
- [ ] 40. **M** Release: notes (incl. "install git hooks" once — hook version 5), examples saved again, results-dump reference 0.22, manual test, tag
