# TARAflow — roadmap to 1.0.0

**Status:** v0.34 · 2027-01-01 · v0.34: 0.22 item 9 — five manual alternatives with a field of their own to after 1.0 (several threats per slot); embedded T-006 done by D11; items 9a (OT flows any access mode) and 9b (OT protocol lists) added to 0.22 (user 2027-01-01) · v0.33: TID-312 deferred to after 1.0 (no field; D9 of update-key-credential-coverage.md) · v0.32 · 2026-12-29 · v0.32: R-14, R-15, R-16 decided (user 2026-12-29) · v0.31 · 2026-12-28 · v0.31: 0.22 split (user 2026-12-28, review of the other instance) — 0.22 = R-17, the result-changing items and maintenance; the standards (EN 18031, EN 40000-1-4, EN 40000-1-2) become 0.23; ISO risk model 0.24, EN 303 645 0.25, ISO compliance module 0.26; rule 6 boundaries follow; progress weighted S / M / L · v0.30 · 2026-12-27 · v0.30: 0.22 progress checklist (`release-0-22-progress.md`); EN 40000-1-2 text available, EN 40000-1-4 as a preview profile from its Annex A; R-17 reason catalogue · v0.29 · 2026-12-27 · v0.29: R-17 decided (reason per tab with fill-in, category trailer, export for the auditor) · v0.28 · 2026-12-27 · v0.28: 0.22 items carried over from the 0.21 release (§3.3) · v0.27 · 2026-12-24 · v0.27: R-17 (audit commit message: a reason per changed tab instead of the change list; the list rebuilt from the commits — 0.22, user 2026-12-23 and review of the other instance) · v0.26 · 2026-12-21 · v0.26: create the missing function asset from the barrier proposal dialog (0.22, manual test 0.21 C5) · v0.25 · 2026-12-20 · v0.25: R-16 (measures the DFD implements: shown ticked and locked in the risk dialog since 0.21 — count them in the risk's treatment?, without lowering the residual risk twice; manual test 0.21 B4); 0.22: format check when a project file is loaded · v0.24 · 2026-12-08 · v0.24: R-15 (removing the S6 fallback of the EN 50742 scope, 0.22 — review of patch 39); R-4 refined by the protocol (patch 40) · v0.23 · 2026-12-05 · v0.23: R-14 (per-interaction scope of processes / data stores outside every boundary, review of patch 11) · v0.22 · 2026-12-04 · v0.22: plan of the retirement commit, the fence and the one re-base of the snapshot hash test (`field-retirement-0-21-plan.md`); element fields keep text values as notes (user 2026-12-04) · v0.21: 0.21 cut line — all of 0.21 in one release with one schema fence; what depends on the fence comes first (user 2026-12-04) · v0.20 · 2026-12-04 · v0.20: 0.21 decisions R-3, R-4, R-5, R-11, R-13 and the list of retired fields (user 2026-12-04) · v0.19 · 2026-12-04 · v0.19: the safety context changes priority, not the STRIDE set (verification 2026-12-04) · v0.18 · 2026-12-04 · v0.18: safety functions — marker in the asset graph, effect on threat generation, configuration data in the scope, schema fence (review 2026-12-04) · v0.17 · 2026-12-03 · v0.17: safety functions as barriers (`mitigates`) in 0.21, `isSafetyFunction` retired in the 0.21 batch (user 2026-12-03) · v0.16 · 2026-12-02 · v0.16: EN 40000-1-2 profile in 0.22 next to EN 40000-1-4 — same series (user 2026-12-02) · v0.15: EMB-2b wording — TID-210 / TID-217 vs. the unsigned-update gap T-004 (review 2026-12-02); EN 40000-1-2 profile after 1.0 (user 2026-12-02) · v0.14: EmbedRisk input — catalogue fixes F-1 – F-3 and the EMB3D hardware templates in 0.21, the EMB3D update / credential templates in 0.22, EMB3D references and the SL-T check after 1.0 (user 2026-12-02) · v0.13 · 2026-11-27 · v0.13: SSH key handling — the key path checked, no hanging ssh prompts, where Resolve takes its credentials from, in 0.21 (user 2026-11-27) · v0.12: open-work findings that click through to the implementation dialog, and an implementation status filter in the risks tab, in 0.21 (user 2026-11-27) · v0.11: dismiss unsuitable proposed mitigations / verifications per threat, and the catalogue leak of gap template I-001, in 0.21 (user 2026-11-27) · v0.10 · 2026-11-21 · v0.10: EN 50742 B done (0.20 patches 09 – 19), tag rules (one base method, A as an overlay — user 2026-11-21) · v0.9: results dump of 0.19 done (0.20 patch 01); four small
items from the 0.19 manual test and review in 0.20; EN 40000-1-4 with EN 18031 in 0.22 (user
2026-11-20) · v0.8: the Audit SSH key field without effect (review 2026-11-20) · v0.7: 0.20 also hardens git:rawInDir and shows a component's boundary interfaces (review / user 2026-11-19/20) · v0.6: acknowledged audit findings in 0.20 (user 2026-11-17) · v0.5: snapshot hash test from 0.20 (reference 0.19, re-based in 0.21); where R-6 / R-7 go if decided for 1.0; the deliberate exception of 0.23 to rule 2 (review of cb0eabe5, second instance) · v0.4: review of the order against the design documents and
the code (second instance, user 2026-11-14) — guard rails first in 0.20 (results dump,
catalogue stamp, field register + guard test, `no-feature-to-feature` with a baseline);
the ISO/SAE 21434 risk model as a release of its own (0.23), two releases before the RC;
R-10 (one risk per threat scenario, impact = MAX over its damage scenarios) with three
conditions; snapshot rule for additive fields; rating suggestions (model field purpose
phase 3) to 1.x; format boundary split into structural (until 0.23) and additive (until
0.25); fallback if 0.20 grows too large · v0.3: EN 50742 B coverage done, R-9 · v0.2:
physical / sensor-actuator threats and the field retirements together in 0.21, EN 18031
after them (user 2026-11-14) · v0.1: first cut · sources: gap analysis of all documents in
`doc/Open` and `doc/InProgress` (2026-11-14, spot-checked in code at `ad55a71d`), the 0.19
work, the user's decisions below.

This document says **which release brings what** on the way to 1.0.0. The detailed
work steps of one release stay in its release plan (`doc/design/Done/Release/release-0.NN-plan.md`
once released); the design of each item stays in its own design document.

---

## 1. What 1.0 promises (user 2026-11-14)

- **Stability is what customers need.** 1.0 promises stable files, stable threat results
  and stable workflows.
- **The standards are in 1.0:** EN 50742 Approach B and EN 18031 first, then EN 303 645 and
  the ISO/SAE 21434 compliance module. The licensed texts are in `Standards/` (not
  versioned); IEC 62443-3-3 is not there (R-9).
- **No further big feature after the component import (0.19.0-beta, released
  2026-11-14).** From there on: correctness, consistency, usability, performance.
- **Issue trackers:** Polarion, Redmine and Gitee come some time — not a 1.0 topic.
- **Not everything has to go into 0.20 / 0.21** — more, smaller releases are fine.

## 2. Rules for the order

1. **Anything that changes files or threat results on purpose comes before the release
   candidate.** 1.0 must not start with a breaking change.
2. **One big block per release:** one standard, or one block that changes threat results,
   or one change of the data model. A release that changes threat results says so in its
   release note (regeneration shows what changed; reconciliation keeps the analyst's data).
3. **Guard rails first (0.20).** Before anything changes results or adds fields:
   1. a dump of the threat and risk results of 0.19 on the example projects as the
      starting point (before any 0.20 change);
   2. the threat catalogue version stamp — committed **before** the first change of
      results in 0.20 (the SRSL0 guard), so the stamp does not already measure a changed
      state;
   3. the field purpose register and its guard test (model field purpose phase 1) — no
      new field without a purpose; 0.20 already adds one (the retention field of
      EN 50742 B);
   4. the depcruise rule `no-feature-to-feature` in CI with today's violations as a
      generated baseline list — no new ones from then on, the old ones are removed in the
      following releases (`utils/depcruise-doc.cjs` has rules for the generation path
      only today).
4. **Field retirements in one batch (0.21).** Each retirement of a model field carried in
   component snapshots makes users "Refresh stored state" once. The retirements of the model
   field purpose design (D2) all go into 0.21, together with the physical / sensor-actuator
   threats — the D2 fields are the asset's copies of the attack-surface context (exposure,
   physical access control, location, …) that 0.21 takes from the elements instead (user
   2026-11-14). **After 0.21 no field carried in snapshots is retired before 1.0**; a field
   found unused later stays (documented as such) until 2.0.
5. **Additive fields leave the snapshot alone** (until the RC; review 2026-11-14). The
   snapshot of a component is built after its file was migrated and repaired
   (`component-source.ts`) and contains its elements, threats, assets and goals — so a new
   field can change the content hash of every imported component, and "Refresh stored
   state" would come back with every release:
   - new fields are **optional**; "not present" means the default, and a default is
     **never written** on save;
   - **no migration or repair step writes defaults** into the parts of a component that
     go into the snapshot; a migration that adds a new object (e.g. damage scenarios in
     0.24) adds it next to the existing data and leaves that data unchanged;
   - a test proves it: a component TARA saved with the reference release gives the same
     content hash with the current version **when loaded** and **after saving it again**.
     The test starts in **0.20** with a component saved with 0.19 as the reference — 0.20
     already adds a field (retention, EN 50742 B) and a repair on load (raw i18n keys). In
     0.21 the reference is re-based on a component saved with 0.21, because the
     retirements change the content there on purpose. It complements the hash test of 0.24
     (damage scenarios not in the snapshot).
6. **Format boundary.** Structural changes of the file (new objects, changed keys or
   granularity) end with **0.24** (the ISO risk model). Additive optional fields under
   rule 5 are possible until **0.26** (both one release later since the split of 0.22,
   2026-12-28). Until the RC the version rule stays as it is:
   **a schema bump raises the minor version** (README); the 1.x rule (R-8) applies from
   1.0.
7. **Feature independence and the regression net** (characterization test first,
   before/after dump, mutation check) apply to every step, as since 0.18.
8. **Customer projects never enter the repository.** Regression runs on real customer
   projects run locally, outside the repository, comparing results — no fixtures, no
   golden files, no test protocols with customer content, not even anonymised.

## 3. Releases

| Release | Main block | Also in it | Changes files / threat results? |
|---|---|---|---|
| **0.19.0-beta** | Component import — **released 2026-11-14** | Polarion listed "planned" | file: yes (schema 14, retired asset fields) |
| **0.20** | **Guard rails** (rule 3) and **EN 50742 Approach B** | EN 50742 A SRSL0 guard (after the stamp); repair of raw i18n keys saved as threat / risk text | results: yes (SRSL0 guard); file: additive (retention field), repair |
| **0.21** | **Threat results correct** — physical attacks and sensors / actuators | **the one batch of field retirements** (D2, old values kept as text — R-5); DFD graph builder without side effects; typed `linkedElement` / `dataFlow`; ChipBoundary catalogue fixes F-1 – F-3 and three EMB3D hardware templates; safety functions as barriers (`mitigates`, EN 50742 scope) | results: yes (on regeneration); file: yes (snapshot hash — "Refresh stored state" once) |
| **0.22** | **Audit reasons per tab (R-17)** and the **result-changing follow-ups** of 0.21 | model coverage stage 2 (threats and matrix react to `updateEncryption`, `keyRenewal`; F-7 certificate management); EMB3D update / credential templates; catalogue pass (T-006, D-009, R-4 follow-ups); R-14 – R-16; threat texts independent of the UI language; maintenance (git binding in the main process, guards, dependencies); time source | results: yes (stage 2 threats, catalogue pass, R-14 – R-16); file: additive; commits: reasons per tab (hook version 4) |
| **0.23** | **EN 18031-1 / -2 / -3** and **EN 40000-1-4** (shared mechanism catalogue); **EN 40000-1-2** profile | | no (profiles are additive) |
| **0.24** | **ISO/SAE 21434 risk model** — alone | phase 2 (damage scenarios as objects) and 3b under R-10; ISO safety impact (Se4); methodology sentences; manual ISO test with a component import | file: yes (schema — last structural change); ISO results: where several damage scenarios exist |
| **0.25** | **EN 303 645** | rating context display (model field purpose phase 2); `DataFlow.frequency: once`; rest of phase 4; audit round model | file: additive (`frequency: once`); config / commits: yes (round field) |
| **0.26** | **ISO/SAE 21434 compliance module** | ISO phase 5 (cybersecurity requirements, additive) | file: additive |
| **1.0.0-rc** | **Feature freeze**, hardening only | see §3.9 | no |
| **1.0.0** | the RC code base when the RC phase finds nothing serious | | no |

**Why this order.** EN 50742 B and EN 18031 follow the user's priority. The physical /
sensor-actuator threats come right after EN 50742 B: they change threat results and carry
the field retirements, so both are behind us before the remaining standards build on the
model. The ISO risk model changes the structure of ISO risks — and what 0.19 built on them
(`creditedResidual` and the assumption-of-use effectiveness, references to imported
threats and risks, the audit diffs, the risk sync); it gets a release of its own (as its
plan demands: "release it alone") with two releases between it and the RC. It concerns
ISO projects only (ISO plan decision 10: the 1–5 risk values are `iso-21434` only), so
EN 18031 and EN 303 645 need not wait for it. EN 303 645 after EN 18031, because both ask
for the same security properties and EN 303 645 reuses the fields EN 18031 brings.

**Split of 0.22** (user 2026-12-28, review of the other instance): 0.22 as planned had 40
items — R-17, a dozen result-changing items and three standards; that is more than one
block (rule 2). The result-changing items stay in 0.22: they must come before the RC
(rule 1), and the standards build on the corrected threats. The standards become 0.23, and
every later release moves up by one number (ISO risk model 0.24, two releases before the RC
as before). Model coverage stage 2 and the EMB3D update / credential templates stay in 0.22
although EN 18031 asks for the same properties — they change threat results.

**Fallback if 0.20 grows too large:** the guard rails ship as 0.20 on their own, Approach B
follows as 0.21, and every later release moves up by one number. The depcruise baseline
alone is no reason — it is generated, not worked off in 0.20.

### 3.1 0.20 — guard rails and EN 50742 Approach B

Order inside the release: results dump → catalogue stamp → register + guard test →
depcruise rule → snapshot hash test (rule 5, reference: a component saved with 0.19) →
everything else.

**Snapshot hash test done** (0.20 patch 06): `src/tests/regression/component-snapshot-hash-0-19.test.ts`
— the example component `SmokeDetectorCase` as committed in TARAflow_Examples (e68d84da)
loads, and saved again loads, with the content hash 0.19 recorded at its import
(`ac3ab72ad377`); a failure names the changed snapshot places. Re-based in 0.21.

- **Results dump of 0.19** (rule 3.1) on the shipped example projects — the reference the
  stamp and every later release is compared with. Customer projects only locally (rule 8).
  **Done** (0.20 patch 01): `npm run dump:results`, reference in
  `doc/Testing/results-dump/0.19/`, what it holds and what it showed in its README.
- **Threat catalogue version stamp** (catalogue divergence design, phase A).
  **Done** (0.20 patches 02 + 03): stamp per method, guard test, audit diff, banner,
  phase tooltip, methodology. Every later catalogue change bumps `THREAT_CATALOG_VERSION`.
- **Field purpose register + guard test** (`model-field-purpose-and-rating-context-design.md`
  phase 1) — infrastructure, no effect on files or results.
  **Done** (0.20 patch 04): 246 fields — 155 calculation, 45 documentation, 46 pending
  (frozen, may only shrink).
- **`no-feature-to-feature`** depcruise rule in CI with a baseline list (rule 3.4).
  **Done** (0.20 patch 05): `utils/depcruise-features.cjs`, `npm run depcruise:features` in
  CI, baseline `utils/depcruise-features-baseline.json` with the 80 edges of 0.20 (type-only
  imports included) — documentation 66 (→ dfd 24, risks 21, assets 10, attack tree 6,
  threats 4, overview 1), audit 6, risks → threats 4, attack tree 2, dfd ↔ threats 2. A test
  pins its size; it only shrinks.
- **EN 50742 Approach B** — coverage done (`en-50742-rq-coverage.md` §6, patch 112,
  decisions O13 – O16): component role (Table 4, fixed SL-T, 26 counted rows + 12
  recommended by analogy), system role (8.2) as a statement row (R-9), scope = the
  elements on a path to a safety function, preset `en-50742-b` without `motive`, one
  retention field for 8.5 and 7.3.4 (O8; optional, rule 5). Text: prEN 50742:2025 enquiry
  draft in `Standards/`; on publication of the final EN remap the IDs first (O1).
- **EN 50742 relevance** (O17 / O18, user 2026-11-20): a trust boundary marked as the
  safety zone (`safetyZone`, revised 2026-11-21 — before: a boundary type) marks the yellow area; the flows crossing it and their interfaces are what A and B
  assess (fallback: the path to the safety functions). Approach A rates EL / AC / WoO /
  SRSL only for those risks — changes A results (release note; no customer uses EN 50742
  yet).
- **Done (0.20 patches 09 – 19):**
  - Patches 09 – 14: data, evaluation, retention field, preset, tag (brings "IEC 62443"
    along), sub-tab and report.
  - Patch 15: the safety zone as a mark with crossing warning.
  - Patch 16: EL badges and the zone in the diagram.
  - Patch 17: tag combinations (user 2026-11-21). One base method (standard, ETSI TVRA,
    ISO 21434). A and B exclude each other; ISO 21434 excludes EN 50742 and TVRA.
  - Patch 18: Approach A as an overlay on the base method (TVRA + A); results unchanged.
  - Patch 19: docs and the manual test `doc/Testing/manual/en-50742.md`. Its last section
    makes the two example projects with a safety zone for the examples repository.
- **EN 50742 A:** SRSL 0 only when every interface is EL0. **Done.** Patch 21 applies it
  per interface; patch 22 per safety function — every interface on its paths EL0, the
  stricter reading, user 2026-11-21. This can change results, but no example changes (no
  rated AP0 there; results dump SAME).
- **Raw i18n keys** can end up as saved threat / risk text — repair on load
  (`persisted-threat-text-fix.md`; its schema numbers are stale: 6 → 7 there, 14 now).
  **Done (0.20 patch 30):** resolver guard, repair on load without a schema bump.
- **Acknowledged audit findings** (user 2026-11-17, manual test of 0.19): old findings
  — unsigned commits before signing was set up, files a script wrote — show on every
  verification. An acknowledgement takes exactly one (code, commit, path) with a
  rationale, who and when; it lives in `.taraflow/audit-acknowledged.json`, committed
  with a signed `audit:` commit, so acknowledging leaves a trace the verification checks.
  Acknowledged findings stay visible (collapsed, `acknowledged: true` in the CLI) and do
  not fail the result, except with `--strict`. New findings are never acknowledged
  automatically. Not acknowledgeable: a broken trust chain, CMP_SNAPSHOT_HASH_MISMATCH,
  an invalid signature — those are to fix.
  **0.21 patch 62 (engine, CLI, display):** AVE v3, the file is
  `.tara/audit-acknowledged.json` (next to the signer manifest), trusted only when
  every commit that changed it is a signed, authorized `audit:` commit
  (`AVE-v1.md` "Acknowledged findings"). **Patch 63:** "Acknowledge…" in the Verify
  panel writes the entries of a row and makes the signed `audit:` commit.
- **Hardening `git:rawInDir`** (review 2026-11-20): it runs any git arguments the renderer
  sends, with `allowUnsafeHooksPath`. Since the component import the renderer shows
  content from other people's files — an XSS there would become code execution through
  `-c core.hooksPath=…` and similar. Guard rails: an allowlist of the subcommands the app
  uses (rev-parse, merge-base, cat-file, show, ls-files, status, tag, log, rev-list,
  symbolic-ref); `-c` and `--config-env` refused; `core.hooksPath` set only through its
  own IPC channel without free arguments.
  **Done** (0.20 patch 07, user 2026-11-20: `git:raw` — the bound audit repository, also
  free arguments from the renderer — gets the same rule): `electron/ipc/git-arg-policy.ts`
  allows read-only subcommands only (the list above plus check-attr, check-ignore,
  `config [--get] <key>`, `remote get-url`, `tag` listing only), refuses global options
  before the subcommand and options that run a program or write a file; init, the hooks
  path, untracking the hook file and the component fetch run through `git:fixedOp` with
  arguments fixed in the main process (`git-fixed-ops.ts`); `allowUnsafeHooksPath` only for
  the fixed `.tara/hooks`.
- **The user's git environment** (review 2026-11-20): simple-git 4 removes every `GIT_*`
  variable (and editor / pager) from the environment of the app's git calls unless named
  in `allowEnvironment` — GIT_SSH_COMMAND, GIT_SSL_CAINFO, GIT_ASKPASS, GIT_CONFIG_* do
  not reach commit, push, fetch (GitService) or the drift check (rawInDir); only Resolve
  passes them since 0.19. Decide with the rawInDir hardening: a fixed list for the main
  process's calls with fixed arguments (GitService, Resolve); none for rawInDir, whose
  arguments come from the renderer.
  **Done** (0.20 patch 07): `electron/services/git-environment.ts` — GitService (commit,
  push), Resolve and the component fetch inherit GIT_SSH_COMMAND, GIT_SSH(_VARIANT),
  GIT_ASKPASS, SSH_ASKPASS, GIT_SSL_CAINFO/CAPATH/CERT/KEY, GIT_CONFIG_GLOBAL/SYSTEM/NOSYSTEM,
  GIT_CONFIG_COUNT with its KEY/VALUE pairs, and GIT_TERMINAL_PROMPT=0; nothing else of the
  guarded set (exec path, proxy command, template dir, external diff, editor, pager). Resolve
  allowed every variable before. The read-only channels get none.
- **The PAT is written into the remote URL** (found 2026-11-20 with patch 07): `push` with a
  personal access token sets `remote set-url origin https://<token>@…` and never restores
  it — the token stays in `.git/config` of the audit repository. To fix with the SSH key
  field (pass the credential per call, e.g. an askpass helper or `http.extraHeader` via
  `-c`, never in the stored URL).
  **Fixed** (0.20 patch 08): the token goes into the one push as
  `-c http.extraHeader="Authorization: Basic …"` (the same credentials the URL carried);
  a remote URL that still carries a token from an earlier push is cleaned before the
  push. A token that was stored is still in `.git/config` backups and must be revoked —
  release note.
- **The SSH key field of the Audit settings** (`auth.sshKeyPath`, review 2026-11-20) never
  reaches git: it is shown, stored and remembered per project, but no code in the main
  process reads it — push and fetch use the default key, ssh-agent and `~/.ssh/config`,
  while the help text says the opposite (unlike the signing key, which is used through
  `user.signingkey`). An input without effect, like the retired asset fields. Decide with
  the git environment: bind it (`-c core.sshCommand="ssh -i <path> -o IdentitiesOnly=yes"`
  per call in the main process; simple-git 4 needs allowUnsafeSshCommand) or remove it and
  point to `~/.ssh/config`.
  **Bound** (0.20 patch 08, user 2026-11-20): a push with auth method "ssh" and a key path
  runs with `-c core.sshCommand="ssh -i '<path>' -o IdentitiesOnly=yes"` for that call
  (`electron/services/git-push-auth.ts`); GIT_SSH_COMMAND / GIT_SSH of the environment win;
  help texts say so.
- **Interfaces of an imported component on its physical boundary** (user 2026-11-19) appear
  on the machine's top page as attached reference copies on the border of the case copy,
  where the boundary flows cross them, set again on an update.
  **0.21 patch 64:** done — drawing only, the analysis keeps taking the interfaces from the
  component's page (multi-project design §6.2 "Interfaces on the case").
- **Small items** (user / review 2026-11-19/20, manual test of 0.19):
  - the status chip of the Risks tab says "In Progress" without a reason: a tooltip naming
    the risks to reduce whose mitigations are not implemented yet (capped list, en / de),
    like the phase tooltips (0.19); the Risk phase tooltip checked for the same gap;
  - `project-mitigation-usage` and `copy-ratings` compare with `JSON.stringify`, so an
    object rebuilt with another key order counts as changed — the canonical compare
    instead, as the DiffService does since 0.19 (characterization test first);
  - audit diff gaps: each field named by a "Changes the audit diff does not list" commit
    (`unlisted-changes.ts`) and seen in practice is covered in the DiffService —
    done differently (0.20 patch 38): every field the DiffService does not compare is
    named in every commit, a register (`audit-field-register.ts`) names the fields left
    out on purpose, a coverage test checks every field of the fixtures;
  - smaller notes: a label for the rationale of a "not fulfilled" AoU; boundary prefix
    variant A; the window title shows the project file; the signing key from the git
    config shown in its field.
    **Signing key: 0.21 patch 65** — the field stayed empty when the project's format
    differed from git's (project GPG, git SSH, or signing required with the project on SSH
    and git on OpenPGP), and an unset `gpg.format` made every key an SSH path. Without any
    key the project takes git's format and key; unset `gpg.format` is OpenPGP unless the key
    is plainly an SSH key; the field says "From the repository's git config".

### 3.2 0.21 — physical attacks, sensors and actuators, field retirements

**Cut line** (user 2026-12-04): the goal is **all of 0.21 in this release**, so 0.21 needs
only **one schema fence (14 → 15)** — no second one in a 0.21.x or 0.22; the next and last
structural fence is the ISO risk model (rule 6; 0.24 since the split of 0.22). 0.21 is the largest release up to
1.0, so the work is ordered by what depends on the fence:

| Order | Part | Why |
|---|---|---|
| 1 — fence-bound, cannot move | the one retirement commit (R-5) and the schema fence 14 → 15; `mitigates` as a hazard edge type (an older release misreads it); the data model of dismissed proposals (`dismissed` on the drafts — an older release drops it on save); transducer phase 0 F1 (carries the `physicalImpact` register change, plan RC-8; F2 – F5 are generator fixes and could move, but stay with F1); everything else that changes the **content of a component snapshot** — the DFD graph builder without side effects, typed `linkedElement` / `dataFlow` if it normalises stored threats — so the snapshot hash test is re-based **once** (rule 5) | moving any of it means a second fence, or a field kept until 2.0 (rule 4) |
| 2 — result-changing, additive | transducer phases 3 + 4 (together); the generator source for flows crossing a physical boundary (R-4); EMB3D hardware templates (EMB-2a); ChipBoundary fixes F-1 – F-3; the safety-function context in threat generation; R-11 `authenticatorStorage: none`; `held_by` (asset grouping, additive A2A type — an older release reports it as unknown, the validator keeps it) | additive — if 0.21 has to be cut, they move to 0.22 (still before the RC, where results may change), never after 1.0 |
| 3 — UI / workflow | dismiss / restore in the threat and risk dialogs and the report (on top of the data model of row 1); open-work findings with click-through; the safety-function marker in the asset graph; the items moved from 0.20 | no format or result change of their own |

Progress: `doc/design/InProgress/Release/release-0-21-progress.md` (one checklist, ticked per patch).
Rows 1 – 3 are the order of work, not of value: row 1 first, so a cut never leaves the
format half done. A cut is decided explicitly and written here; it never moves a row-1 part.

Designs: `doc/design/Open/Threat/transducer-threat-catalogue-design.md` (phase 0) and
`doc/design/Open/Threat/taraflow-physicalboundary-threat-spec.md`.

- **First:** the concrete wrong cases Juergen saw → a golden test on such a model (a model
  built for the test, never a customer file), then the generator changes.
- Transducer phase 0 — F1 no-op STRIDE modifiers; F2 endpoint properties shadow the flow's
  (`T-006` / `D-003` never match — not only for transducers); F3 physical couplings get
  cyber threats; F4 the "physical world" external entity gets S/R threats; F5 sensors
  outside every trust boundary get no per-interaction threats.
- Flows crossing a physical boundary: `crossesPhysicalBoundary` is computed and read by
  nothing — **the generator source is built in 0.21** (R-4, user 2026-12-04); adding it
  after 1.0 would change results. Built in patch 36: a crossing flow with its `location`
  unset counts as a field cable (an assumption, FX-7), so the existing cable templates
  match — per element T-009 / D-004, per interaction T-006 / D-003 (receiver); a set location
  wins. Refined in patch 40 (review of patch 36): the assumed medium follows the protocol —
  none for `human_input` / `in_process_call` (no transport medium), `wireless_local` for a
  radio protocol (group wireless), a field cable otherwise and when the protocol is unset. The PHY-INT01 – 04 templates of `taraflow-physicalboundary-threat-spec.md` §3 are
  not built: they would take the same slots as the cable templates (siblings, one threat per
  slot).
- Sensor / actuator templates: today generic `__generic-<STRIDE>` threats — **authored
  templates in 0.21**: transducer phases 0 – 4, phases 3 and 4 in the same release
  (R-3, user 2026-12-04).
- DFD graph builder without side effects (writes derived values into properties in place —
  root of the snapshot corruption fixed in patch 82 by copies).
- **The one batch of field retirements** (R-5, user 2026-12-04), retired in **one** commit
  with the existing pattern (`retired-asset-fields.ts`, drop step before every load step,
  verifications re-keyed, one diff entry per drop) — everything read by nothing that is
  still in the model; after 0.21 a field in snapshots stays until 2.0 (rule 4):
  - asset, D2 of `model-field-purpose-and-rating-context-design.md`: `exposure`,
    `physicalAccessControl`, `location`, `portability`, `serviceType`, `role`;
  - asset, `isSafetyFunction` (safety functions as barriers, S2);
  - asset, marked "retire" in the field register without a release so far: `domain`,
    `environmentalHazard`, `securityRelevant`, `isProtectionTarget`, `isUnique`,
    `uniquenessRationale` (the HVA factors `replacementLeadTime`, `vendorDependency`,
    `spareAvailability` already cover uniqueness; the rationale has no input field);
  - elements: `ExternalEntity.threatProfile` (never built, not in the form) and
    `Interface.implementedControls.mechanismDetail` (not in the register — the
    recommendation is §5.2 of the design; no form sets it).

  Old values: a **text or enum value** is kept as text in the asset's notes before it is
  dropped ("Retired in 0.21: exposure = internet"); a **plain boolean** is dropped without a
  note (noise) — except `isSafetyFunction = true`, whose note is a task ("marked as safety
  function — link the hazard it mitigates", S2). The field register entry of
  `physicalImpact` drops `stride-modifier.ts` as a reader in the transducer F1 commit that
  removes that read (the asset field's reader is `getThreatPriority`,
  `threat-asset-utils.ts`), so the guard test stays true in every commit (plan RC-8). The
  two **element fields** keep a text value as a line in the element's notes too (user
  2026-12-04, plan RC-3 — a test file of schema 2 holds `threatProfile` with the
  analyst's rationale, so "never set" did not hold). Upgrade notes: "Refresh stored state"
  once for component imports.
- Plan of the commit, the fence and the re-base:
  `doc/design/InProgress/Release/field-retirement-0-21-plan.md` (RC-1 – RC-12).
- The snapshot hash test of rule 5 is re-based **once** (done 2026-12-05, patch 17: reference
  `component-0.21/`, only the retirement commit changed snapshot content), after the row-1 parts that change
  snapshot content (plan §5 A: the retirement commit, the DFD graph builder without side
  effects, typed `linkedElement` / `dataFlow` if it writes); until then the 0.19 test
  names the expected changes (plan RC-9). Keeping old values as notes (R-5) changes asset
  content in the snapshot too — therefore in the **same commit** as the retirements, so it
  falls into the one planned refresh.
- Release note: threats on physical edges and on "physical world" entities disappear on
  regeneration.
- Release note (catalogue version 2, patch 18): projects generated with an older catalogue
  show "re-evaluate"; the gap template I-001 no longer proposes the chip side-channel
  countermeasure `M-CB-I-001` (and `V-CB-I-001`) for processes — on regeneration the proposal
  disappears (11 threats in 7 example projects); a selected one stays selected.
- Release note (ChipBoundary F-1, patch 22): a chip boundary of type secure element (`se`)
  now gets the side-channel threats I-013 / I-016 (and their countermeasures) on
  regeneration — before, the templates tested a value the model does not have.
- Release note (ChipBoundary F-2, patch 23): a chip boundary has a new optional field
  *Side-channel protection* (none / basic / certified). It never removes a threat: the
  side-channel threats stay, their countermeasures are shown as already implemented (residual
  risk with the certification as evidence). Projects without the field are unchanged.
- Release note (transducer phase 2, patch 27): new sensor / actuator mitigations and
  verifications (`M-TD-…`, `V-TD-…`); strong sensor / actuator settings (e.g. cryptographic
  signal authentication, diverse redundancy, an independent hardware interlock, a defined safe
  state) show the matching mitigations as already implemented on regeneration.
- Release note (chip side channel per chip type, patch 29): a chip boundary of type MCU,
  FPGA or secure element gets one side-channel threat that lists every countermeasure that
  fits its type — MCU: power, EM and timing analysis and board-level anti-probing; FPGA:
  without timing; secure element: power analysis and anti-probing (before: power analysis
  only). The MCU threat moves from template I-013 to I-015, the FPGA threat to I-014.
  *Side-channel protection* certified no longer marks the board-level potting as
  implemented, basic no longer marks constant-time cryptography.
- Release note (measures of templates that never won, patch 30): some threats propose more
  mitigations / verifications on regeneration — chip boundaries (secure boot on the elevation
  threat; debug lock and readback protection on the generic side-channel threat), embedded
  processes (digital signatures, read-only protocol access, tamper inspection on firmware
  tampering), embedded shared-memory stores (hardware access control), multiprocess / process
  repudiation (signature verification). Nothing is removed. *Side-channel protection*: the
  tooltips say what basic and certified cover.
- Release note (transducer phase 4, patch 34): per interaction, the physical stimulus into a
  sensor (world → sensor, medium physical) gets threats at the sensor — manipulation and denial
  of the measured quantity by stimulus domain, a false echo for an active sensor; readout,
  command and feedback flows of sensors and actuators get sensor / actuator specific threats
  that mirror the per-element ones. On a field-cable flow to or from a transducer the
  transducer threat now takes the tampering row instead of the cable threat.
- Release note (transducer phase 4, patch 35): per interaction, a sensor without a modelled
  physical stimulus gets its manipulation and denial threats at the sensor itself — sync offers
  to add them to existing projects. A threat on an actuator, or on a command flow into one,
  now also links the assets of what the actuator moves (assets on its physical output and on
  the world element it reaches), in both methods.
- Release note (all safety functions reach the safety threats, patch 45): the catalogue's
  safety-signal threats now cover every safety function a data flow can name — fire & gas
  detection, limit switches, motor protection and "custom" were left out before (two values
  the catalogue tested did not exist). On regeneration such flows get the safety-signal
  integrity threat, and fire & gas / custom flows the disruption threat (the SmokeDetector,
  SmokeDetector-leveled, ESE laser cell and Headlamp examples: 49 threats).
- Release note (relation `held_by`, patch 46): a data asset can name the system asset that
  holds it and is in charge of protecting it (data → system `held_by`, read from the
  system as *holds*). No threat or risk changes; the Asset tab grouping by system will use
  it. A file with this relation opened in an older version keeps the edge and shows it as
  a relation not allowed for data → system — no schema version.
- Release note (Asset tab grouped by system, patch 48): the asset table toolbar has a switch
  *By diagram / By system*. *By system* shows one section per system asset with its
  functions (`implements`), processes (`runs_on`) and data (`held_by`) indented under it,
  assets in several systems marked *shared* and listed once more under *Shared*, imported
  assets without a system under their component, the rest under *Not assigned*. A view
  only: nothing in the file changes, no threat or risk result.
- Release note (not applicable proposals, patch 49): in the threat dialog a catalogue
  mitigation or verification of a generated threat can be marked *Not applicable* with a
  reason; it moves to a collapsed group with its reason, can be restored, and stays marked
  when the threats are regenerated.
- Release note (not applicable proposals in the risk dialog, patch 50): after a risk sync
  such proposals are hidden in the risk dialog and cannot be selected; *Show not applicable
  (n)* lists them with their reason. A measure that was already selected stays selected and
  is flagged, and the Risks findings warn about it until it is deselected or the proposal
  restored.
- Release note (audit lines for not applicable proposals, patch 51): the audit diff shows a
  dismissal, a restore and an edited reason as one line per measure ("Mitigation M-…:
  proposed → not applicable: <reason>") instead of the whole list.
- Release note (not applicable proposals in the report, patch 52): the report (every format,
  also the CLI report) lists a threat's remaining proposals and below them "Not applicable:
  <measure> — <reason>" for each dismissed one.
- Release note (audit commit lines, patch 66): the audit commit names a threat, risk, asset
  or other record as you know it ("~ R-P1-T-1 (T)", "+ DA-007 Pump") instead of its internal
  id in front ("~ R-fded5d2a-…: R-P1-T-1 (T)"); the change list in the Audit tab likewise.
- Release note (signing key from git config, patch 65): the audit settings show the signing
  key git signs with (`user.signingkey`) also when the project named the other format, and
  say that it comes from the git config. A key you entered is never replaced.
- Release note (interfaces on the case, patch 64): an imported component with a case shows
  the interfaces its boundary flows pass on the border of the case on the machine's page,
  where the flows cross it, as references to the component's interfaces. The analysis is
  unchanged. Components imported before get them with their next update.
- Release note (acknowledged audit findings, patch 62): an old audit finding — an
  unsigned commit from before signing was set up, a file a script wrote — can be
  acknowledged in `.tara/audit-acknowledged.json` with a rationale, who and when,
  committed with a signed `audit:` commit. It stays visible ("Acknowledged" in the
  Verify panel, `[acknowledged …]` in the CLI) and no longer fails the verification —
  except with Strict / `--strict`. Broken trust chains, changed component snapshots and
  invalid signatures cannot be acknowledged. Audit verification engine version 3.
  "Acknowledge…" on a finding in the Verify panel asks for the rationale and makes the
  signed commit itself (patch 63).
- Release note (reference safety function, patch 60): the example
  `en50742/EN50742-A-SafetyZone` models its E-Stop as a safety function — SF-01, barrier of
  the hazard "Crushing by the moving axis", implemented by the controller and the E-stop
  button, configured by the config data; the example is tagged EN 50742 A again.
- Release note (safety functions in the report, patch 58): the EN 50742 A table "SRSL per
  safety function" names per safety function its SF-ID, the hazards it mitigates and the
  assets implementing it; a model still in the transitional rule (safety functions from the
  physical impact) is told so in the report. A component's asset can now be the barrier of a
  hazard of the machine (asset graph); a component update that removes it says "hazard …
  loses its barrier …".
- Release note (safety-function devices and barriers from the hazard import, patch 57): a
  function asset may now be `implemented_by` a physical asset — the light curtain, door
  switch or contactor of a safety function — and that device gets the safety function's
  context in threat generation. Hazards imported with the column "Safety function" offer
  `mitigates` proposals in the Hazard tab (matched by SF-ID, ID or name of the function
  assets); nothing is created before *Create n barriers*, names without a function asset are
  listed.
- Release note (safety functions marked in the asset graph, patch 56): a function asset that
  mitigates a hazard carries a green shield in the asset graph, its tooltip names the SF-ID
  and the hazards; "Safety functions only" shows them with the assets implementing them,
  their data, their hazards and those hazards' protection targets.
- Release note (German UI and the Asset tab grouping, patch 55): texts of the Threats
  toolbar, the strategy indicator and the attack tree table that showed in English in the
  German UI are translated; the grouping *By diagram / By system* of the Asset tab is
  remembered per viewer across projects and sessions (never in the file).
- Release note (barriers in the asset graph, patch 54): the asset graph draws a
  `mitigates` edge (safety function or guard → hazard) green with a bar end (⊣), and in edit
  mode an asset dragged onto a hazard can be set as its barrier; Delete removes it.
- Release note (open work in the findings, patch 53): the Risks findings list open work as
  info (behind the panel's info chip) — risks with mitigations not implemented yet, and,
  without a tracker, risks with a mitigation done without ticket, evidence or reference. A
  click opens the implementation dialog on those risks (MoSCoW first, then threat id) with
  previous / next, on each the first open mitigation or the one lacking evidence; browsing
  saves a changed risk. With a tracker, the warning "done without ticket or evidence" opens
  there too. The status chip's tooltip gives the numbers only ("23/59 done, 36 open").
- Release note (safety-signal measures, patches 43 / 44): a data flow carrying or feeding a
  safety function keeps the measures for the safety signal's integrity whatever else its
  threat is about — for example a light-curtain cable out of an enclosure proposes both the
  cable protection and the safety-signal integrity; when the flow's safety function is set
  (or assumed) and the model gives no stronger fact, the threat is the safety-signal threat.
- Release note (safety functions in threat generation, patch 42): the assets serving a
  safety function — the ones implementing it and the data configuring it — now rank
  threats like the safety function itself, and data flows linked to them or delivering to them get the threats
  for safety-function signals (tampering with / suppressing the safety signal) while the
  flow's own safety function is not set; setting it (or "none") on the flow decides. The
  threat dialog names the safety functions a threat can defeat. No STRIDE category is added
  or removed.
- Release note (EN 50742 scope from the safety functions, patch 39): EN 50742 now looks at
  the safety functions — function assets linked to the hazard they mitigate (*mitigates*) —
  and the interfaces on a path to them, no longer at every asset with a safety impact. A
  cause of a hazard (e.g. the robot arm's controller) keeps its safety impact but is no
  safety function. Projects in which no function asset mitigates a hazard keep the previous
  rule; the compliance tab then shows the warning "safety functions derived from physical
  impact — link the hazards they mitigate" — with a warning of its own when *mitigates*
  links exist but make no safety function (they point to a deleted hazard, or only a fence
  or another physical guard mitigates). This fallback is removed before the release
  candidate (R-15).
- Release note (safety function rated from the hazard it mitigates, patch 38): a function
  asset linked to a hazard with *mitigates* (a safety function) takes the hazard's worst
  harm as its safety impact — corrupting it removes the barrier. It is not raised to the
  critical override by this alone (the cause has to act too). The asset table shows the
  source and the mitigated hazards, the asset dialog the derivation.
- Release note (EMB3D hardware threats, patch 37): three new hardware threats with their
  countermeasures — a microarchitectural side channel (cache timing, speculative execution)
  on a system-on-module, fault injection (voltage / clock / EM glitching) on a chip whose
  debug port is locked, and electrical damage through a USB port ("USB killer"). On
  regeneration a USB interface gets the overstress threat instead of the generic interface
  denial of service; active tamper protection on a chip marks the glitch detection as
  implemented.
- Release note (flows out of an enclosure, patch 36): a data flow between a physical
  boundary and the outside (or between two boundaries) whose location is not set is now
  treated as a field cable — on regeneration it gets the cable tampering and cable
  disconnection threats with their measures (tap / splice protection, plug locking,
  redundant paths) instead of the generic ones. Setting the flow's location replaces the
  assumption. Also fixed: a flow threat added by the per-element DFD sync ignored the flow's
  properties (location, protocol, …) and could get a different threat than a full generation.
- Release note (the assumed medium follows the protocol, patch 40): the field-cable
  assumption of patch 36 no longer applies to operator input (`human_input`) and in-process
  calls — they have no medium — and a radio link (Bluetooth, ZigBee, WirelessHART, ISA100)
  is assumed local wireless, not a cable: the cable tampering / plug-pulling threats leave
  those flows on regeneration. Note: a flow between nested enclosures (a sensor in its own
  housing to the controller in the cabinet) also counts as crossing and gets the cable
  assumption, although it stays inside the cabinet — set its location (`in_enclosure`) to
  remove the plug-pulling threat. Limit: an application protocol (MQTT, HTTPS, OPC UA, …)
  says nothing about the medium — such a flow out of an enclosure with its location unset
  still counts as a field cable, also when it runs over WLAN; set its location
  (`wireless_local`) and the fact wins.
- Release note (a specific threat keeps the general measures, patch 31): on regeneration
  many threats propose more mitigations / verifications — every project changes, nothing is
  removed. A specific threat (a gap finding such as "no update mechanism" or "crypto
  standard not assessed", an embedded, cloud, mobile, interface or physical template, a
  sensor / actuator template) now also lists the measures of the general threat it takes the
  place of — e.g. a chip boundary whose crypto standard is not assessed gets debug lock,
  readback protection, bitstream encryption and supply-chain checks again. Unfitting
  proposals can be dismissed per threat.
- Release note (transducer phase 3, patch 28): sensors and actuators get specific threats on
  regeneration once their facts are set — by stimulus domain (acoustic, optical, RF, magnetic,
  thermal / mechanical, chemical), by actuator class (motion, flow, power switching, thermal,
  dispensing, signaling), a false-echo threat for active sensors, undetected blinding for a
  sensor without loss detection, the missing or dangerous safe state of an actuator, and an
  information-disclosure threat for a transducer with a diagnostics, health or configuration
  channel (a new I row). An actuator without a safe state now gets D-010 instead of the generic
  D-008. Threats carrying analyst data surface through the reconciliation.
- Release note (graph builder without side effects, patch 14): a DFD save that changes only
  properties (no element or flow moved, added or removed) now updates the analysis graph at
  once — before, the graph kept the previous values until the next topology change or reload,
  so a threat regeneration in the same session could run on old properties (e.g. a changed
  `authenticatorStorage`). Regenerate threats once after upgrading if such edits were made
  without a reload.
- Release note (patch 20): an interface whose exposure level comes only from its physical
  boundary (PEL → EL) keeps it on every DFD save — before it appeared only after a
  property-only save and was removed at the next topology change. Risks and EN 50742 values
  of such interfaces follow it.
- **Moved from 0.20** (scope freeze 2026-11-22): the acknowledged audit findings
  (`.taraflow/audit-acknowledged.json`, §3.1); a component's interfaces on its physical
  boundary as attached reference copies on the machine's top page; the signing key from
  the git configuration shown in its field.
- **From the 0.20 manual test** (2026-11-25):
  - audit commit: a change item names the record as the analyst knows it
    (`R-P1-T-1 (T)`), not with its internal id in front (`R-fded5d2a-…: R-P1-T-1 (T)`)
    — the audit verification reads the message, so with a test of it;
    **0.21 patch 66:** done — a change item with an internal id (threat, risk, asset with
    a display id, asset link, attack tree, component import / instance, goals, claims and
    the other records compared by id) is named by its name alone; the name of an asset
    carries its display id; ids the analyst knows (DF-9, an asset from before display ids)
    stay in front; the Audit tab's change list leaves the ID column empty for them;
  - the risk register follows a threat or DFD change in the same save: today a risk
    removed for a threat set to *not relevant*, or an EL dropped because a flow left the
    safety zone, reaches the file only with the next risk sync — and the commit of a
    later, unrelated change;
    **0.21 patch 67:** done — after a change of the threats, the DFD, the assets, the
    hazards, the attack trees, the imported components or the tags, the app runs the
    Risks tab's sync (threats, then attack-tree likelihoods) and saves its result like a
    tab change (validation, Risk phase status), so both reach the file in one save. Not
    at opening or switching a project (the first values are the baseline, a stale
    register stays until a real change); only with a register (an empty one is still
    filled by the Risks tab when opened); deferred while the Risks tab is open (its own
    working copy and sync button) and run on the register its flush saved when it is
    left; nothing is written when the register is already in step. As with the button,
    the risk of a threat set to *not relevant* goes with its ratings — the audit commit
    lists it;
  - a DFD image missing in the file (the report shows no diagram) is rendered once the
    DFD tab is shown, without the 10 s limit at opening, and the Doc tab says why it is
    missing — unless done in 0.20.
    **0.21 patch 68:** done — the editor waits for the DFD tab to be shown for as long as
    it is mounted (no 10 s limit; it stops when the project is closed), renders the
    image then and saves it, unless an edit's autosave made it meanwhile; the save goes
    through the current persistence, not the one of the first render. The Doc tab's
    warning chip names a DFD without an image in the file (a classic DFD, or the pages
    of a leveled DFD without one) and says to open the DFD tab once. Leveled pages
    already retried until shown (usePageThumbnails). The Doc tab's warnings are English
    only (all of them, also before) — their translation is noted for 0.22;
  - **Two files with the same project id** (a copied `.tara.json`): the app knows a project
    by the id in the file, so opening the copy replaced the open original in the project
    list, and the local values kept per id (tracker status, audit settings) are shared. At
    least a notice dialog when a file with the id of an open project is opened ("the same
    project id as the open project X — opening it replaces it"); whether to offer "open as a
    copy with a new id" is to decide — the project id is also the `componentId` machines
    import a component by.
    **0.21 patch 69:** done — opening a file whose project id is that of an open project
    from another file asks first ("Same project as an open one": both paths, the loss of
    unsaved changes of the open one, the shared local settings); *Cancel* keeps the open
    project, nothing is converted or registered; *Open and replace* behaves as before. The
    same file opened again asks nothing (paths compared without case and separator
    differences). "Open as a copy with a new id" is not offered — noted for 0.22;
  - Audit tab: **discard the changes** of the project file — restore its committed state
    (git checkout of the file, after a confirmation naming what is lost; the project is
    reloaded). For changes one does not want to keep, also when only timestamps differ
    from the commit (a value set and set back).
    **0.21 patch 70:** done — *Discard changes* in the Audit tab toolbar (only when the
    file has a committed state): the confirmation names the file and lists the changes like
    the commit body, and that unsaved changes go too; then `git checkout HEAD -- <file>`
    (index and working tree, this file only) and the project is opened again from the
    file; the Audit tab stays shown. The tabs' keys carry the project's opening time, so
    every tab — the DFD editor too, which loads its diagram once per mount — mounts on
    the reloaded project; the risk register follow (patch 67) takes the reload as an
    opening, not as a change. Known limit: a save landing between the checkout and the
    reload (milliseconds) would write the old state again — the Audit tab then lists it;
- **Dismiss unsuitable proposed mitigations / verifications** (user 2026-11-27, from a
  customer project: a mobile-app process got a chip side-channel countermeasure proposed).
  Today a proposal the analyst finds inapplicable stays selectable in the risk dialog and
  comes back with every threat regeneration. Design doc first
  (`doc/design/Open/Threat/proposed-mitigation-dismissal-design.md`, with a phase plan), then one
  commit per step:
  1. **Catalogue fix:** gap template `I-001` (`threats-gap.json`, Process / Multiprocess)
     proposes `M-CB-I-001`, a chip-boundary / embedded mitigation (check `V-CB-I-001` too);
     review the other gap / shared templates for the same leak, and a catalogue
     consistency test (a template lists only mitigations whose applicability fits its
     element types — the rule defined in the design doc; it fails on today's `I-001`).
  2. **Dismissed marker** on `MitigationDraft` / `VerificationDraft` and on the shared
     references (`threat-reference-types.ts`, so the risks feature needs no threats
     import): `dismissed?: { reason, at }`, reason mandatory, catalogue entries only (free
     text is deleted as today), never set by the generator. The merge on regeneration
     carries it by catalogue id like the notes; when the template no longer proposes the
     id, the marker goes with it. Audit register and a readable diff label
     ("dismissed: reason"). A schema fence 14 → 15 without data change (the one fence of
     0.21, cut line row 1), so an older
     release does not drop the marker on save — shared with the bump of the field
     retirements above.
  3. **Threat dialog:** "Not applicable…" with a mandatory reason; dismissed entries
     collapsed below with their reason and "Restore"; a hint when the entry is already
     implemented (closed loop).
  4. **Risk dialog:** dismissed proposals not selectable, hidden behind "Show dismissed
     (n)" (read-only, with the reason); a dismissed id that is already selected is not
     hidden silently but gives a finding ("selected, but marked not applicable on the
     threat") — evaluated in the risks feature from the reference.
  5. **Report** (also the CLI): dismissed proposals per threat with the reason ("Not
     applicable: …") — traceability for IEC 62443-4-1.
  All texts en + de. Tests: merge (survives regeneration, goes with the id, notes and
  marker together), risk sync and selection, guard finding, consistency test, schema
  fence without data change, report output. Acceptance with a test fixture (never the
  customer file): dismiss, regenerate, sync — stays dismissed, not selectable, one
  readable audit change, the reason in the report. Open: R-11.
- **Open-work findings that click through to the right place** (user 2026-11-27; independent
  of the dismissal above). **Done in 0.21 (patch 53)**, one commit; decisions taken there:
  the tracker warning `doneWithoutEvidence` opens the implementation dialog too (the risk
  dialog has no evidence field); the dialog browses in the finding's order (MoSCoW, then
  threat id), the risk-dialog findings keep the table order; browsing waits, as Save does,
  while a done status lacks its evidence (tracker only); `mitigationsOpen` follows the
  progress rule, so an accepted or "won't" risk with open mitigations is not open work —
  the 0.20.1 filter value "Mitigations not done" still lists it (left as it is: it filters by
  status, not by progress; to be aligned if the manual test finds it confusing). The toolbar tooltip "23 of 59 risks done. Open: …"
  (`openRiskReasonLines`, `risk-progress.ts`) lists at most 8 ids and cannot be clicked; the
  findings panel opens the risk dialog — right for choosing mitigations, but status and
  evidence are set in `RiskMitigationStatusDialog`. And "done without evidence" is only a
  finding with a connected tracker (`needsStatusEvidence(m, trackerConnected)`), so offline
  a status set from an assumption stays invisible.
  - New findings in `risk-findings.ts`, each with its risk ids: `mitigationsOpen` (info —
    selected, not rejected mitigations not done; the rule of `openRiskReasons`, reused, not
    copied) and `doneWithoutEvidenceOffline` (info — done without ticket, evidence note or
    reference, without a tracker; with a tracker it stays the warning of today).
    `reduceUnmitigated` stays as it is and replaces the tooltip's "no mitigation" line.
  - A click target per finding: `RISK_FINDING_TAB` becomes a target type —
    `{ kind: "riskDialog", tab }` for the findings of today,
    `{ kind: "implementation", focus: "firstOpen" | "firstWithoutEvidence" }` for the two
    new ones.
  - `RiskMitigationStatusDialog` gets `risks` + `index` with previous / next over the
    finding's risks in table order (`sortRisksByThreatId`), as the risk dialog has, and a
    focus target: scrolled to the first open mitigation or the first without evidence, the
    focus on its status or evidence field. Saving stays per risk; a change is saved before
    browsing on (or asked, as in the risk dialog).
  - The toolbar tooltip shows numbers only ("23/59 done, 36 open") — the lists live in the
    panel alone, not in two places; the phase indicator may keep its short form.
  - Inside a finding: MoSCoW first (must → should → could), then threat id.
  - **Filter by implementation status in the risks tab** (user 2026-11-27; **done in
    0.20.1** — the findings above reuse its rules), next to the
    priority, treatment and risk level filters (`use-risk-filters.ts`, `risk-filters.tsx`).
    A risk has several selected mitigations, each with a status — a status value matches
    the risk's status as the *Implementation* column shows it (user 2026-11-27: "at least
    one mitigation" listed an *in review* risk under *open*). In addition: "no mitigation selected",
    "all done" and "done without evidence" — the rules of the findings above, reused, so
    filter and panel always count the same risks. The filter applies to the attack-path
    risks too, as the other filters do; the counts in the toolbar stay unfiltered.
  - All texts en + de (findings, dialog navigation). Tests: codes, severities and risk ids
    offline and with a tracker; the panel click opens the implementation dialog with the
    right risks, index 0 and focus; browsing changes only the risk and keeps a change.
    The filter: each value on a risk with mixed statuses, the extra values equal to the
    findings' risk lists. One commit, or findings, dialog and filter as three.
- **SSH key handling** (user 2026-11-27, from a real case: the public key `….pub` entered as
  the audit's SSH key path was accepted; *Resolve* of a source binding to Azure DevOps hung
  on an ssh password prompt in the terminal that started TARAflow until the 20 s timeout).
  Design note `doc/design/Open/Audit/ssh-key-handling-design.md`, one commit
  per step; all texts en + de.
  1. **No hanging ssh prompts** (R2): `GIT_TERMINAL_PROMPT=0` stops git's prompts only — ssh
     reads from the controlling terminal. Every git call of the main process with fixed
     arguments (Resolve `remote-ref.ts`, push, component / drift fetch) gets
     `-o BatchMode=yes`: `GIT_SSH_COMMAND="ssh -o BatchMode=yes"` without a user's own
     `GIT_SSH_COMMAND` / `GIT_SSH` (which still wins, untouched), the audit key's
     `core.sshCommand` extended by it. A call then fails at once with *Permission denied
     (publickey)* (`no_access`); *Host key verification failed* gets a hint of its own
     (confirm the host key once in a terminal), a key with a passphrase and no agent the
     hint "load the key into the ssh-agent".
  2. **Check the audit key path** (R1): in the main process (`file:inspectSshKey`) — the
     renderer gets a classification only, never key content: `ok`, `missing`,
     `public_key` (first line `ssh-…` / `ecdsa-sha2-…` / `sk-…`, or `.pub`),
     `not_a_private_key` (no `BEGIN … PRIVATE KEY` header), `permissions_too_open` (POSIX:
     group / other readable). First bytes only, never `ssh-keygen` (it may ask for a
     passphrase). A `.pub` with its private key beside it: "Use `…` instead?" with one
     click; the browse dialog checks the same. At push time an unusable key is not applied
     and the reason reaches the UI (`public_key` / `missing`, like `invalid` today) — no
     silent fallback to the default key. Help text "path to the **private** key (not
     .pub)", a neutral placeholder. **Not for the signing key** — git allows a public key in
     `user.signingkey` (the private one in the agent); at most the hint "the private key
     must be in the ssh-agent".
  3. **Where Resolve takes its credentials from** (R3): `CredentialRef.sshKeyPath`
     (`source-binding-types.ts`) exists but nothing uses it, and the audit key does not
     apply to Resolve. Decision R-12: (b) in 0.21 — the source binding dialog and a
     `no_access` say "Resolve uses your SSH setup (`~/.ssh/config`, ssh-agent); the audit
     key is not used here" — and (a) a per-host key, machine-local (like the audit's
     `auth.sshKeyPath`, never in the project file), with the checks of 1 and 2, once
     several hosts / keys come up in practice. With it (R4, small): `no_access` on
     `ssh.dev.azure.com` / `vs-ssh.visualstudio.com` hints that Azure DevOps takes RSA keys
     only, that they expire after a year and are uploaded per organisation — naming the
     key type when step 2 knows it ("the selected key is Ed25519").
  Tests: the classification of `inspectSshKey` (OpenSSH / RSA / EC / PKCS8 private keys,
  `.pub` with and without its private key, missing, too open — POSIX only, any text file);
  `pushAuthConfig` (`.pub` → not applied, reason `public_key`; BatchMode in the command; a
  user's `GIT_SSH_COMMAND` untouched); `resolveRemoteRef` (BatchMode without a user's
  `GIT_SSH_COMMAND`, not with it); `classifyRemoteError` (publickey → `no_access`, host
  key → `no_access` with its hint); the BatchMode argument at the simple-git interface in
  an integration test (as `git-reader-exec.int.test.ts`). **Steps 1, 2 and 3 (b) go into 0.20.1**
  (user 2026-11-27) — design note `doc/design/Open/Audit/ssh-key-handling-design.md`; only the
  per-host key (3 (a)) is left, on demand.
- **Asset tab grouped by system asset** (idea 2026-11-26): in a machine TARA with
  components, show the assets as *system → functions → data*, derived from the existing
  asset-to-asset relations. A view only — no new field, no change of threat or risk
  results, except one additive relation type `held_by` (data → system, decided
  2026-11-26). Design and open decisions G1, G3–G7 (first: is it more than the D20
  grouping by multiprocess?): `doc/design/Open/Assets/asset-tab-system-grouping-design.md`.
- **Safety functions as barriers** (user 2026-12-03): `contributes_to` is the cause side;
  a safety function prevents the hazard. Today EN 50742 takes every asset with
  `physicalImpact` as a safety function, so a safety function must be modelled as a
  *cause* to be assessed. New hazard edge `mitigates` (function asset → hazard item); a
  safety function is a function asset with such an edge, implemented by several assets
  (input → logic → output, `implemented_by`); its physical impact comes from the hazards
  it mitigates; the graph draws `mitigates` with a bar end marker (⊣). Changes EN 50742
  results — part of "threat results correct", with a fallback for projects without
  `mitigates` edges until the RC (S6). `isSafetyFunction` (unused) is retired **in the one
  retirement commit** — after 0.21 it would have to stay until 2.0 (rule 4). The edge is
  additive (rule 5), but an older release misreads an unknown hazard edge type (checked
  2026-12-04, design §9) — so it shares the **schema fence** of the retirements. A safety
  function is **marked in the asset graph** of the DFD tab, and the context reaches
  **threat generation** through `AssetReference` (app layer): elements linked to a safety
  function, to the devices implementing it or to the **configuration data** it depends on
  get a safety context and a higher threat priority — no STRIDE change (the sensor /
  actuator safety rule is a no-op and goes with transducer F1). The hazard import proposes
  `mitigates` edges from its `safetyFunction` column. Design and open decisions S1–S11:
  `doc/design/Open/Hazard/safety-function-barrier-design.md`.
- **ChipBoundary catalogue fixes** (user 2026-12-02; found in the EMB3D mapping,
  `doc/design/Open/Threat/embedrisk-input-emb3d-slc-design.md` §5) — three separate
  commits, each with a golden test on a ChipBoundary model:
  - F-1: I-013 / I-016 (`shared/threats-physical.json`) test `chipType: "secure_element"`,
    the model value is `"se"` — the condition never matches;
  - F-2: `sideChannelProtection` is read by the catalogue context, `threat-catalog-service.ts`
    and `threat-elimination-filter.ts`, but `ChipBoundaryProperties` has no such field —
    either add it (optional, register entry, rule 5) or drop the context key and the rule;
  - F-3: embedded I-001 and shared I-013 both create a side-channel threat for an MCU chip
    boundary — confirm with a generation run, then narrow or merge.
  - F-3 follow-up (item 47, patch 29): I-014 – I-016 could never win against I-013 — now one
    side-channel template per chip type. The new guard `catalog-unreachable-templates.test.ts`
    found 33 more element templates that can never win (general templates with an empty
    context behind the first of their category, four embedded chip-boundary templates),
    frozen as known.
  - Item 48 (patch 30, decided 2026-12-05 after a review: in 0.21 because it is small): the
    33 are not dead — the "create threat" dialog offers every applicable template as an
    alternative — so none is retired; they are **manual alternatives, not generated**. Sorted
    by script: 26 lose nothing (the winner proposes all their measures); 7 lose measures
    (embedded T-002 / T-003 / I-002 / E-004 on chip boundaries, embedded T-006, embedded
    T-013, general R-006 one verification). Those measures are merged into the winners (T-001,
    I-001, E-003, T-004, T-012, R-002) — results change only by added proposals. The guard
    now also fails when an unreachable template names a measure its winner lacks.
  - Correction (review of patch 30): the merge of patch 30 reached further than embedded
    T-006 — T-006 has two of the seven `technology` values of T-004 (protocol_stack, driver),
    so a bootloader process now also gets M-T-002 / M-T-010 / V-IF-T-001; R-006 was
    Multiprocess only, V-R-002 now reaches Process too. Harmless (proposals, dismissible) but
    not a fit — see the 0.22 item below.
  - Item 49 (patch 31, review of patch 30): **a template that wins a slot proposes at least
    the measures of every more general template it displaces there** (one that matches
    wherever the winner matches) — a more specific template is a specialisation, so modelling
    more precisely (or the worst-case assumption for an unset control, FX-7) never loses
    proposals. Started with the gap template T-005 on chip boundaries (crypto standard not
    assessed, assumed when unset: secure boot was there, but debug lock, readback
    protection, bitstream encryption and supply chain were lost); every gap template and many
    specific templates did the same. Guard `catalog-displacement.test.ts` with the real
    matcher (every pair of templates of a slot, every context that could meet both); 83
    templates gained measures, nothing removed. Not item 24's solution (that one was a leak,
    not a displacement). Seven measures are **not inherited** on purpose, each with its
    reason in the guard (e.g. wireless interface D-009 without ESD protection, a blinded
    sensor without flood rate limiting, an axis whose de-energized state is the hazard
    without "enter safe state", on-board bus / debug port / shared memory without TLS).
    Sibling templates (two specialisations matching one context, neither more general) are
    not merged — that would give every template of a category the measures of all.
  - Item 50 (found in patch 42, in 0.21 because it is small): the safety-function templates
    T-010 / T-007 list `overspeed_protection` and `fire_suppression`, values the flow's
    `safetyFunction` enum does not have; `limit_switch`, `fire_gas` and `motor_protection`
    match no template. Align the lists with the enum (results change only for flows with
    those values). Done in patch 45: integrity (T-010 / T-007) for every safety function,
    disruption (D-005 / D-004) for emergency stop, safety gate, fire & gas (as the flow's
    documentation says) and `custom` (worst case); guard `catalog-safety-function-values.test.ts`.
    Not done: a spoofing template for fire & gas (false alarm — the flow's documentation names
    S + D) → 0.22 with the other catalogue additions.
- **EMB3D hardware templates** (EMB-2a, same doc §4.5): TID-103 microarchitectural side
  channels (`chipType: som`), TID-105 fault injection (ChipBoundary, `tamperProtection`),
  TID-118 electrical damage through a peripheral port (Interface `usb`). Physical attacks —
  the theme of this release. Own wording; the TID is recorded in the design doc, not yet in
  the template (references come with EMB-1 after 1.0).
- Release note: the fixes and the new templates change ChipBoundary / Interface threats on
  regeneration.

### 3.3 0.22 — audit reasons per tab and the result-changing follow-ups

Progress: `release-0-22-progress.md` (weighted S = 1, M = 2, L = 4 since 2026-12-28; 40 items
of equal weight before the split). Split off on 2026-12-28: the standards → 0.23 (§3.4).

- **Model coverage stage 2** — the matrix and the threats react to `updateEncryption` and
  `keyRenewal` (fields since 0.18, so far DFD warnings only); then F-7 certificate
  management (CR 1.8). EN 18031 asks for the same properties (secure update, cryptographic
  keys).
- ~~**Embedded T-006 with a context of its own**~~ — **done differently** (0.22 item 9, D11 of
  `catalogue-pass-0-22.md`): T-006 stays a manual alternative — the OT data flow carries the
  threat (embedded T-011 / T-014, per interaction T-001 / T-002 / T-008), and as the
  process's slot winner it would replace the firmware threat T-004. T-004 dropped M-T-010;
  M-T-002 stays (displacement rule). The other manual alternatives checked — five to §5.
- ~~**Element template for OT flows whatever the access mode**~~ — **done** (D13: embedded T-031) (0.22 item 9a, S; D11 §1.4 —
  before the RC, results change, rule 1): a Modbus / fieldbus flow with `accessMode:
  write_only` (or `read_only`) gets only general T-003 per element, because embedded T-011
  asks for read-write; a template like interaction T-001 (OT protocol, any access mode,
  without M-T-010, whose effect is `accessMode: read_only`). No example has such a flow.
- ~~**OT protocol lists**~~ — **done** (D13: 17 protocols in all seven OT templates, without OPC DA) of element T-011 and interaction T-001 / T-008 (0.22 item 9b, S; D11
  §1.4 — rule 1): eight protocols; of the DFD's fieldbus group EtherNet/IP, BACnet,
  BACnet/IP, HART-IP, DeviceNet, ControlNet, Foundation Fieldbus, HART, LonTalk and OPC DA
  are missing — decided per protocol (HART rides on a 4 – 20 mA loop, OPC DA on DCOM).
- ~~**Touchscreen out of interface D-009, or ESD split from M-IF-D-001**~~ — **done** (0.22 item 10, D12 of `catalogue-pass-0-22.md`: touchscreen out of D-009; M-D-015 split, new M-D-016) (review of patch 31;
  before the RC — it changes results, rule 1): D-009 covers wifi, bluetooth, nfc and
  touchscreen and does not inherit M-IF-D-001 (patch 31, not-inherited list). Right for radio;
  a touchscreen, though, is touched by people and must pass ESD testing (IEC 61000-4-2) —
  only overcurrent protection and fuses are meaningless there. M-IF-D-001 bundles ESD,
  overcurrent and fuses: either a D template of its own for the touchscreen with the ESD
  measure, or the ESD part split into its own mitigation. Same catalogue pass as T-006.
  Catalogue polish in the same pass, not a defect: M-D-015 bundles command timing
  monitoring (fits every actuator) with "enter safe state on violation" (not inherited by
  embedded D-011, where the de-energized state is the hazard) — splitting it lets D-011
  keep the monitoring.
- **Follow-ups of R-4** (0.21 patch 36; before the RC — results change, rule 1): (a) a
  validator finding when a flow that crosses a physical boundary says `location: on_board`,
  `in_enclosure` or `on_chip` — the model contradicts itself, the generator takes the analyst's
  value; (b) `crossesChipBoundary`, `terminatesAtChipBoundary` (read only for the table of a
  flow into a chip) and `terminatesAtPhysicalBoundary` are computed and read by no template,
  as `crossesPhysicalBoundary` was — decide the same way (a flow between chips is on a board,
  `on_board` assumed, which is where I-017 / T-009 apply) or drop the flags. A wireless flow out
  of an enclosure with its location unset is assumed `wireless_local` since patch 40 (the
  protocol is a fact, the medium follows from it — FX-7 asks for the worst case of the right
  medium, not a wrong one). (c) No flow template matches `wireless_local` yet — jamming /
  deauthentication of a radio link exists only on the Interface (D-009 by `interfaceType`);
  a flow-level radio template (D, with a displacement check against D-009) belongs here.
  (d) Nested physical boundaries: a flow from an inner boundary to the enclosing one counts
  as crossing (field cable assumed, D-004 plug pulling) although it stays inside the outer
  one — decide whether "crosses" should mean "leaves the outermost common boundary".
- **Follow-ups of barrier step 4** (0.21 patch 39; S6 of the barrier design): the quick action
  "Convert to `mitigates`" on the fallback warning (SHOULD — needs the hazard a safety function
  mitigates, so it proposes, never creates). The fallback notice in the report came with
  step 9 (0.21 patch 58). The fallback itself is removed
  before the RC (R-15).
- **Follow-ups of barrier steps 2 and 6** (0.21 patches 54, 56): a `mitigates` editor in the
  Hazard tab (a barrier column in the Bowtie — today only the asset graph draws the edge),
  the safety-function marker in the asset table and the DFD asset panel (M8 names them after
  the graph), and the S11 finding "linked to a safety function, but marked not
  safety-relevant" (hand-set `none` / `safetyRelevant: false` against the derived context) —
  here. Steps 8 and 9 (patches 57, 58) took none of them: the import proposals need no
  editor, the Bowtie barrier column stays an editor task; the Compliance tab's SRSL header
  could show the step-9 columns (SF-ID, mitigates, implemented by) too.
- **Create the missing function asset from the barrier proposal** (user 2026-12-21, manual test
  0.21 C5): a "Safety function" cell no function asset matches (e.g. "SF-99") is listed in the
  proposal dialog with the hint to create the asset in the Assets tab. A button next to the
  line creates the function asset in place (name and SF-ID from the cell, the analyst renames
  it later); the proposal then appears in the same dialog. Through an app-layer callback, no
  jump to the Assets tab (feature independence). Additive, results do not change.
- **FR-S4 info "safety function implemented by no asset"** (barrier design §6, noted with
  0.21 patch 57): a hazard finding of severity info — needs an info severity in the hazard
  findings and the distinction implementer (`implemented_by` / `implements`) vs. data
  (`configures`, `required_by`); since patch 57 a physical device counts as implementer, so
  the finding no longer fires wrongly for light curtains and contactors.
- **EMB3D update / credential templates** (EMB-2b, user 2026-12-02,
  `embedrisk-input-emb3d-slc-design.md` §4.5): threats for properties that feed no template
  today, or not for this threat (TID-210, TID-217: `updateMechanism` feeds only the
  unsigned-update gap T-004 — own template or T-004 extended is decided at implementation,
  design doc §4.5) — TID-210 unpatchable device (`updateMechanism: none`), TID-215
  unencrypted update (`updateEncryption: none`), TID-217 update-induced DoS
  (`updateMechanism` / `updateDelivery`), TID-311 default credentials, TID-312 credential
  change abuse (`authenticatorChangeable`), TID-314 brute force (`loginLockout`,
  `passwordStrength`), TID-328 hard-coded credentials. Together with stage 2, so the matrix
  and the threats read the same properties; EN 18031 asks for the same mechanisms (secure
  update, authentication).
- **Time source** (F-13 `timeSource`; carried from the CRA coverage P-4).
- **Open a copied project file as a copy with a new id** (noted with 0.21 patch 69): the
  same-id notice offers only replace / cancel. A new id must not break what refers to the
  id — a machine imports a component by its `componentId` (= project id), the local
  settings and the registry are kept per id; decide whether the copy keeps a reference to
  its origin.
- **Doc tab warnings translated** (noted with 0.21 patch 68): `validateProjectForDoc` returns
  English text ("No assets defined", the missing DFD image …) shown as is in a German UI —
  codes + i18n keys, like the risk findings.
- **Format check when a project file is loaded** (review of 0.21 patch 89, manual test B3):
  a hand-built file with `"assets": []` instead of the asset object failed deep in the asset
  sync; since patch 89 the open error is shown, but as the internal message ("assetData.assets
  is not iterable"). Check the shape of the top-level sections after `parseAndRepair` and
  name the field and the expected shape ("assets: object with assets[] expected"); the app
  itself never writes such a file — files from other tools and AI-made files do.
- **Carried over from the 0.21 release** (manual test, example conversion and reviews,
  2026-12-23 / 24):
  - **Threat texts independent of the UI language** (before the RC — stored texts change):
    a regeneration stores the threat texts in the language of the UI, so a German UI writes
    German texts into an English project. The examples were relocalized with a throw-away
    script for 0.21. Store the catalogue texts in the project language (or as template
    reference + parameters) and translate on display; template ids alone are not enough —
    they are ambiguous across domains, and interface threats sit in the per-interaction
    tables but use element templates.
  - **EN 50742 example generator** `src/tests/examples/en50742-examples.test.ts` is stale:
    it writes schema 14, placeholder texts and loses the safety-function work of 0.21 in
    `EN50742-A-SafetyZone`. Update it to the converted examples (or drop it and keep the
    examples as the source); rate the EN 50742 factors of the A example (attacker capability
    is 0, so no risk has an SRSL — `results-dump/README.md`, 0.21).
  - **Stale generated documentation in project files:** `documentation.generatedContent` /
    `lastGenerated` held the text of another project in several examples (removed by hand
    for 0.21). Mark it outdated when the project changes, or do not store it.
  - **Risks tab slow** on the large examples (SmokeDetector, about 150 – 200 risks) — measure
    first (sync on open, findings, rendering), then fix.
  - **`git:restoreFile` takes the repository directory from the renderer unchecked**, like
    the other git calls in arbitrary directories (review of the other instance after the
    merge): limit them to the bound repository. `git:setRepoPath` binds any path the
    renderer sends (review 2026-12-28), so the main process must derive the binding itself
    (e.g. from the project file it opened) — otherwise "the bound repository" is no limit. The
    file channels take any path too (`file:writeText`, `file:makeExecutable` — a renderer could
    write and arm a git hook), so 0.22 splits this into items 35a (git) and 35b (files) —
    `doc/design/InProgress/Security/main-process-path-scope.md` (user 2026-12-29).
  - **Dependencies:** i18next major update (the one moderate advisory left in the shipped
    dependencies); `minimatch` via electron-builder (development only).
  - **i18n leftovers:** `dfd-formatters.ts` reads `tabs.dfd.levels.*`, which has no keys
    (the English fallbacks show); the fallback strings of `useAuditRepo` /
    `useAuditProtection`.
  - **Architecture guards** (review of the other instance): depcruise rules feature → app
    and shared → features with a baseline like `no-feature-to-feature`; a file-size guard
    (about 1500 lines, baseline of today's larger files); the dfd ↔ threats cycle; split
    `asset-graph-view.tsx` (about 2600 lines).
  - **Customer feedback: too many physical-disassembly threats** — discuss a scope lever
    (e.g. physical access per boundary / product class) before changing templates; results
    change, so before the RC.
- New fields go into the seven security tabs (mapping in `security-tabs.tsx`); fields only
  where earlier settings make them meaningful; each one in the register (guard test) and
  optional (rule 5).

### 3.4 0.23 — EN 18031, EN 40000-1-4 and EN 40000-1-2

Split off from 0.22 on 2026-12-28 (§3, "Split of 0.22"). Profiles and modules are additive —
no change of threat or risk results. Items 18 – 22 of the 0.22 checklist before the split;
the 0.23 checklist is written when 0.23 starts.

- **EN 40000-1-4** (user 2026-11-20, after a talk with TÜV Süd): its technical controls are
  the mechanisms of the EN 18031 series (ACM, AUM, SUM, SSM, SCM, LGM, DLM, UNM, RLM, NMM,
  TCM, CCK, GEC, CRY) plus own ones — the table of contents shows DTM (data minimisation),
  MON (monitoring of security activities), SPD (secure processed data) and LIM (limitation
  of negative impact on external systems); TÜV speaks of six more, to be checked against
  the text. One mechanism catalogue for both standards, the additional controls as a module
  of their own. Only a table of contents so far — no matrix from headings: the draft text
  is needed first. **Update 2026-12-27:** `Standards/` holds the table of contents of the
  latest draft (JT013091) with the security objectives per clause 5.x, Annex A and Annex C.
  Annex A is the selection chain essential requirement → Threat.X → security objective
  (SO.X) → controls (informative, n:m); Annex C maps the controls to EN 18031 (ACM-1, AUM-1,
  SSM-1, SCM-1 void — applicability moves to the risk assessment of EN 40000-1-2, which is
  why the standard is not intended for citation). That is more than headings: a **preview
  profile** is built from Annex A — lookup tables Threat.X → controls (SO as the reason) and
  control → ECR, TARAflow threats mapped to Threat.X, and a Statement of Applicability from
  the treated risks; controls by title until the requirement text is available. No new model
  entity: the 1-4 *security objective* is solution-side (after the threat), not the TARAflow
  *security goal* (a protection property of the asset, before the threat) — the doc says so.
- **EN 40000-1-2** (user 2026-12-02, `embedrisk-input-emb3d-slc-design.md` §1): its clauses
  as a compliance profile in the Compliance tab — together with EN 40000-1-4 because it is
  part of the same series. Same condition: the draft text in `Standards/` first, no matrix
  from headings; if it is not there when 0.22 starts, the profile moves to after 1.0 (§5)
  instead of being built from the table of contents. A profile is additive — no change of
  threat or risk results. Check the overlap with a possible 62443-4-1 profile (same doc
  D4). **Update 2026-12-27:** the text is in `Standards/` (EN 40000-1-2:2026) — the profile
  stays before 1.0 (with EN 40000-1-4 in 0.23 since the split).
- Licensed texts: FprEN 18031-1 / -2 / -3 (May 2024) in `Standards/`. **Before the coverage
  documents** (review of the other instance, 2026-12-28): the final EN 18031-1 / -2 / -3:2024
  are cited in the Official Journal since January 2025 with restrictions (e.g. on the
  default-password clauses) — get the final texts and the implementing decision, and write
  the restrictions into the coverage documents. Coverage document per part (requirement IDs
  exist: `[XXX-n]`), K-points first, then the modules — gate in
  `model-coverage-implementation-plan.md` §8; the modules split per part.

### 3.5 0.24 — ISO/SAE 21434 risk model

Plan: `iso-21434-conformance-implementation-plan.md` phases 2 and 3.

**Deliberate exception to rule 2:** besides the risk model, 0.24 carries the ISO safety
impact Se4, the hazard chapter skeleton, two methodology sentences and the manual ISO test.
Se4 changes the values of the same ISO risks and lands on the same *decision to review*
list — users review once instead of twice; the rest changes no values.

- **Phase 2 — damage scenarios as objects** (1:n per asset × property, structured
  consequence, threat ↔ damage scenario link). The migration creates them next to the
  security goals and leaves the goals unchanged (rule 5).
- **Phase 3b under R-10:** one risk per threat scenario (RQ-15-15), impact = MAX over its
  damage scenarios — the same rule as the impact aggregation `max` of the `iso-21434`
  preset (`regulation-preset.ts`), not a second one. Risk keys do not change; 3b adds the
  1–5 matrix and the acceptance criteria. Conditions:
  1. **one treatment per threat scenario** — a threat with a safety and a financial damage
     scenario gets one treatment (MAX is conservative); stated in the methodology
     sentence so an assessor does not read it as a gap. A risk per damage scenario
     (NOTE 1) only on customer demand;
  2. **the deciding damage scenario is shown** in the risk dialog and the report
     ("impact from DS-3 (safety S2)") — the traceability ISO asks for;
  3. **imported threats are linked on the machine side:** damage scenarios and
     `Threat.damageScenarioIds` stay out of the snapshot (impact belongs to the machine,
     as for the goals' impact and consequence today); the machine links its imported
     threats to its own damage scenarios — otherwise imported threats have no impact in
     ISO projects. Specified in the plan before coding; hash test: a component with
     damage scenarios has the same snapshot hash as without.
- ISO safety impact: Se4 "ambiguous" for irreversible_major (safety profiles design F-2);
  hazard report chapter skeleton (F-1).
- Methodology sentence "safety enters only via the impact (S)"
  (`safety-feasibility-coupling-design.md`, option C) — a silent simplification is an
  audit finding.
- **Manual test of ISO/SAE 21434 with a component import** — so far automated tests only:
  window of opportunity per step (also AND combinations), attack potential with the
  machine's window in the report, CMP_PATH_* findings, copying window ratings, and now the
  damage-scenario links of imported threats. Option: a small ISO example pair with an
  import.
- Release note: ISO risk values change only where several damage scenarios exist; the
  risks concerned are listed as *decision to review*.

### 3.6 0.25 — EN 303 645

- Licensed text: ETSI EN 303 645 V2.1.1 (2020-06) in `Standards/`; Table B.1 gives the
  status per provision (32 mandatory). Coverage document, then the module.
- **Rating context display** (model field purpose phase 2) — per factor in the risk and
  attack-path dialogs, no suggestions; usability, no effect on values. Decisions D3–D8
  first (R-5b).
- **`DataFlow.frequency: once`** — a new enum value, additive (rule 5).
- Rest of model field purpose phase 4: documentation fields into the report (the asset
  report shows only the description today); `assumedTrustedRationale` input + check.
- **Audit round model:** one language-independent round field; what happens to
  `risk-round-N` (audit tab rework phase 5) — changes what is written into config and
  commits.

### 3.7 0.26 — ISO/SAE 21434 compliance module

- Compliance-tab module for ISO/SAE 21434 on top of `iso-21434-rq-coverage.md` (27 met, 11
  partial, 8 gaps).
- ISO phase 5 (cybersecurity requirements, RQ-09-09 / 10 / 11) — additive.

### 3.8 Decided before 1.0.0-rc

- **Version rule for 1.x:** what makes a major (a file older versions cannot open? changed
  threat IDs / natural keys? removed fields?) and what a minor — written into the README.
  Until the RC "schema bump = minor" stays (rule 6).
- **Support promise:** how long a 1.x reads files of 0.x / 1.(x-1); how long older versions
  get fixes.
- **Beta wording** leaves the README and the app.

### 3.9 1.0.0-rc — hardening only

- Regression run on real customer projects — locally, outside the repository (rule 8),
  results compared with the dump of 0.19 and the catalogue stamp of 0.20.
- Doc generator phase 0: golden report snapshots of the **shipped examples** as the
  regression net of the reports.
- Error classes: autosave disk copy built from the merged state; the rest of the
  `no-feature-to-feature` baseline (should be short by then — it is worked off from 0.21 on).
- Trackers in preview (Jira Server / DC, GitHub, GitLab, OpenProject, Azure DevOps):
  confirmed against live instances, or still clearly marked "preview".
- Ticket texts in the tracker in the document language (English only today).
- PDF with internal links (all other formats have them).
- Asset graph: docs vs rule set (DOC-1 / B16) and the half-defined Downstream count.
- Mark the `etsi-tvra` preset as methodologically incomplete (ETSI §5.1.0 "shall").
- User manual, release notes, upgrade notes 0.x → 1.0.

## 4. Decisions

| # | Question | Needed for | State |
|---|---|---|---|
| R-1 | The cut of §3 | 0.20 start | **decided** — v0.4 (user 2026-11-14) |
| R-2 | EN 50742 text | 0.20 | **solved** — enquiry draft in `Standards/` (2026-11-14) |
| R-3 | Sensor / actuator: authored templates before 1.0, or generic output frozen as the 1.0 contract? | 0.21 | **decided** — authored templates in 0.21, transducer phases 0 – 4, 3 and 4 together (user 2026-12-04) |
| R-4 | Flows crossing a physical boundary: build the generator source, or drop the flag? | 0.21 | **decided** — build it in 0.21 (user 2026-12-04); built in patch 36 (crossing + location unset = field cable, assumed), refined in patch 40 (medium from the protocol: none for human_input / in_process_call, wireless_local for radio) |
| R-5 | Model field purpose D2: which fields retire; old values kept as text in the notes? | 0.21 | **decided** — the list in §3.2 (D2, `isSafetyFunction`, the register's other "retire" fields, two element fields); text / enum values as a note, plain booleans without (user 2026-12-04); the element fields keep text values as an element note too (user 2026-12-04, plan RC-3) |
| R-11 | `authenticatorStorage` unset counts as `software_only` whenever an element authenticates (FX-7, `threat-catalog-service.ts` contextMatch) — it also fires for a process that holds no authenticator. A value `none` ("stores no authenticator"), or a tighter "authenticates" for `logic_module`? The design doc proposes one; implemented as its own commit once decided | 0.21 | **decided** — a new value `none` ("stores no authenticator") for `authenticatorStorage`, so an unset value is no longer read as `software_only` for an element that holds no authenticator; own commit (user 2026-12-04); **done** in 0.21 patch 19 (Process and Multiprocess; I-001 also matches `system_software`, D5) |
| R-12 | SSH key of a source binding's *Resolve*: (b) say that it uses the user's SSH setup, or (a) a per-host key, machine-local, wired to `CredentialRef.sshKeyPath`? | 0.20.1 | **decided** — (b) in 0.20.1, (a) on demand (user 2026-11-27) |
| R-13 | Safety functions as barriers: S1–S11 of `safety-function-barrier-design.md`, first S1 (edge vs. object), S2 (`isSafetyFunction` retired in the 0.21 batch), S6 (fallback for existing EN 50742 projects), S8 (`implemented_by` to physical devices) and S11 (hand-set safety marks vs. the derived context) | 0.21 | **decided** — the recommended option of each of S1 – S11 in `safety-function-barrier-design.md` §5 (user 2026-12-04) |
| R-14 | Per interaction, flows with no trust boundary at either end: since 0.21 (transducer F5) in scope when an end is a sensor or actuator; processes, multiprocesses and data stores outside every boundary have the same asymmetry (per element "Unbounded Elements", per interaction nothing). Widen the rule to them, or keep it? Changes results of ordinary models — before the RC (rule 1); `transducer-threat-catalogue-design.md` §12 | 0.22 (before the RC) | **decided** — widen the rule (user 2026-12-29): processes, multiprocesses and data stores outside every boundary get both perspectives per interaction in "Unbounded Elements", like the transducers since F5; results dump and release note (item 13) |
| R-15 | Remove the S6 fallback of the EN 50742 scope (`selectSafetyFunctions`: a project in which no function asset mitigates a hazard takes every asset with a physical impact, with a warning — 0.21 patches 39, 41). Removing it changes results of projects that never linked their safety functions (their EN 50742 scope goes empty), so before the RC (rule 1), after one release with the warning; with it the "Convert to `mitigates`" quick action should exist | 0.22 | **decided** — remove in 0.22 (user 2026-12-29): first the quick action "Convert to `mitigates`" (item 14, proposes, never creates), then the fallback goes (item 15); a project without linked safety functions gets an empty EN 50742 scope and a finding; release note |
| R-16 | Measures the DFD implements (a strong element setting at threat generation, or all affected properties set): since 0.21 the risk dialog shows them ticked and locked, display only — they are not in the risk's selection, so no status, ticket, progress or report line. Take them into the treatment: an entry with status *implemented* and the DFD setting as evidence, added and removed by the risk sync when the DFD changes, while a measure the analyst selected keeps its status and ticket? Changes saved projects, progress and the report — before the RC (rule 1); Risk After stays the analyst's (user 2026-12-20, manual test 0.21 B4). No double counting: a strong setting such as `sideChannelProtection: certified` is usually already reflected in the analyst's attack feasibility (Before); taken into the treatment, the measure must not lower the residual risk a second time — the entry documents it, Risk After is not derived from it (review of patch 93) | 0.22 (before the RC) | **decided** — take them into the treatment (user 2026-12-29): an entry with status *implemented* and the DFD setting as evidence, added and removed by the risk sync when the DFD changes; a measure the analyst selected keeps its status and ticket; no ticket for a DFD entry; Risk After stays the analyst's, never derived from the entry (items 16a, 16b) |
| R-17 | Audit commit message: the reason instead of the change list (user 2026-12-23, after E2BIG at commit and the 0.21 stopgap, patches 139 – 141). Today `generateCommitMessage` writes every change with old → new plus the fields the DiffService does not cover (`unlisted-changes.ts`, item 16 of 0.20). The change itself is signed by the commit (the `.tara.json` of HEAD~1 against HEAD), so the list can be rebuilt at any time; what is missing is the *why*. Proposal: (1) the commit dialog shows one mandatory *reason* per changed tab (DFD, Assets, Threats, Risks, Hazards, Compliance, project), with a count line ("Threats: 12 changed, 3 new") and the detail list to expand — shown, not committed; changes the tool made (migration, regeneration after an update) get a prefilled reason; the obligation can be switched off in the audit configuration. (2) Reason templates per tab ("Workshop with {participants}", "Review finding {ticket}", "Regeneration after TARAflow {version}", "Customer feedback"), defaults via i18n, own templates in the project's audit configuration like the own round names; the resolved text is committed, in the chosen language. (3) Short message: subject, one line per tab reason, then `Changed-Tabs: Threats (12), Risks (2)`, the existing trailers and `Refs:`. (4) "Changes of this commit" in the history / Verify panel, computed from HEAD~1 against HEAD, incl. the unlisted fields, with an export for an auditor without TARAflow. Constraints: `message-schema.ts` and the git hook accept both formats (old trails stay valid, no project schema change); a field not covered by the DiffService is assigned to the tab of its path (`risks.*` → Risks, `info.tags` → project), so no change goes through without a reason; reasons per field (an overridden factor) stay in the model; the rebuilt list may differ between releases as the DiffService evolves — the git diff stays the truth (write it into the design doc). **Decided** (user 2026-12-27): (a) a mandatory reason per changed tab; "same reason for all tabs" fills them in, the message still has one line per tab; (b) templates prefill the text and set a language-independent category written as a trailer (`Reason: review`, `workshop`, `regeneration`, `customer-feedback` …, one per tab line), the text stays free; (c) no change list in the message — an auditor without TARAflow gets the export of "Changes of this commit" (4); (d) a reason catalogue in the dialog: templates per category with placeholders that must be filled, the project's own templates and recently used reasons, the text stays editable (user 2026-12-27) | 0.22 | **decided** — built in 0.22 |
| R-5b | Model field purpose D3–D8 (`model-field-purpose-and-rating-context-design.md` §9) | 0.25 | open |
| R-6 | Measure ownership (one status per measure): before 1.0, or 2.x? It changes the structure of measures — **if before 1.0, then as a release of its own before the ISO risk model (0.24)** (the later numbers move up), never inside the ISO release | before 0.24 | open |
| R-7 | Safety profiles (`hazard-safety-profiles-design.md`): before 1.0, or after? It brings a schema plan of its own — **if before 1.0, then as a release of its own before the ISO risk model (0.24)** (the later numbers move up), never inside the ISO release; else 1.x / 2.x | before 0.24 | open |
| R-8 | Version rule for 1.x and support promise (§3.8) | 1.0.0-rc | open |
| R-9 | EN 50742 Approach B for a whole machine (8.2, Table 3): an IEC 62443-3-3 SR edition (needs the licensed text) — decide when the first customer chooses B for a machinery system; until then 8.2 is a statement row (`en-50742-rq-coverage.md` O13) | on demand | open |
| R-10 | ISO risk granularity: one risk per threat scenario with impact = MAX over its damage scenarios, instead of one per threat × damage scenario (ISO plan decision 2) | 0.24 | **decided as default** (user 2026-11-14), with the three conditions of §3.5; the per-damage-scenario variant on customer demand. ISO plan decision 2 is updated when 0.24 starts |

## 5. After 1.0 (1.x)

- Issue trackers Polarion, Redmine, Gitee.
- **Several threats per element and STRIDE category** (review of patch 30): today one
  template wins each slot, so sibling templates (two specialisations that both match, e.g.
  a gap finding and the element's own threat) compete and one is only offered in the
  create-threat dialog (also: on a field-cable transducer flow the transducer template takes
  the T slot from the cable template T-006, 0.21 patch 34). Several threats per slot changes the threat identity (element +
  STRIDE) — a schema and reconciliation question, with a release note. Until then the
  displacement rule of 0.21 item 49 keeps the measures of the more general templates.
  First concrete case (review of 0.21 patch 42): the light-curtain cable into a safety PLC —
  cable tampering (T-009) and suppressing the safety signal (T-010) are two threats, not
  one. 0.21 patches 43 / 44 keep the safety measures on that flow whatever is set or assumed
  (a matching `safetyFunction` template's measures go to the winner; on a tie on facts the
  safety template wins and carries the others' measures) — one threat with both sets of
  measures, not two threats; the threat text still names one of them.
  Further candidates (0.22 item 9, `catalogue-pass-0-22.md` §1.3): the manual alternatives
  with a field that tells them apart — general S-003 session hijacking (`sessionControl`),
  D-002 crash via malformed input (`inputValidation`), I-006 backup disclosure
  (`backupEnabled`), embedded T-003 counterfeit chip (`supplyChainTrust`), embedded I-002
  firmware extraction via debug readback (`debugInterfaceLocked`).
- **Rating suggestions** (model field purpose phase 3: suggestions from a validated hint
  table, starting with the window of opportunity; report "rating basis") — additive, they
  change values only of new ratings and need the hint table (D6).
- Audit: pinned anchor, audit report generator, phase 6.
- **EMB3D references** (EMB-0 / -1 / -3 of `embedrisk-input-emb3d-slc-design.md`): local
  EMB3D data with version pin and MITRE notice, `emb3dRefs` on the templates, EMB3D
  mitigations in the mitigation catalogue — additive, no change of threat results.
- **TID-312 credential change abuse** (EMB-2b, deferred from 0.22 item 8 by D9 of
  `update-key-credential-coverage.md`): no field says whether changing an authenticator needs
  the current one — `authenticatorChangeable` says only that it can be changed. A model field
  first, then the template; additive — the new field is unset in every file, and an unset field
  matches no template (D9), so no stored result changes.
- **SL-T consistency check** (same doc §2, D1 – D3): a finding when a risk's expertise
  rating lies above the attacker the SL-T covers — after the EN IEC 62443-4-1 / -4-2
  prAA:2026 drafts are checked (§3); a validation finding only, no change of results.
- Doc generator rework (beyond the phase 0 snapshots), reporter leftovers
  (`phase-7-reporter-design.md`: cardinality statement, emission policy, mitigation effect
  per tree, tree image), DocBook export.
- Component import leftovers: read-only view of an imported attack tree, the picker for
  machine elements, the reduced profile for external suppliers
  (`doc/design/Done/multi-project-tara-design.md` §15).
- Attack-tree leaf editor; hazard tab D3 flow, import report dialog, `importMeta` in the
  report; asset graph process view.
- Catalogue divergence phases C / D; transducer phases 1–6 (if not before 1.0, R-3);
  physical boundary rest (PEL / tamper / access triggers, asset back-mapping, feasibility
  hints from the PEL).
- Source bindings phase 4 validation; safety-feasibility cross-check finding.
- Hazard import adapters ISO 14971 Risk Register XML and SISTEMA CSV (safety profiles Q-8).
- ISO risk per damage scenario (R-10 variant) and the IEC 62443-3-3 SR edition (R-9) — on
  customer demand.

## 6. Not planned for 1.x so far (new features)

BaseDFD generator; server trust validation; hazard safety independence (PL); safety
profiles P1–P8 (R-7); threat enrichment (MITRE / LLM); EMB3D remaining templates
(EMB-2c) and property extensions (EMB-4) — they change threat results or the model (R-8);
EMB3D code-level references (EMB-5) — part of the Level 2 enrichment; use-case concept; TVRA cost-benefit;
measure ownership if not before the structural boundary (R-6).
