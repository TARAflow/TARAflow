# TARAflow 0.21 — the retirement commit and the schema fence 14 → 15

**Status:** v0.3 · 2026-12-05 · v0.3: all of §5 A landed, the snapshot hash test re-based (patch 17, RC-10) — plan complete · v0.2 · 2026-12-04 · v0.2: the retirement commit done (patch 02, §7); RC-4 and
RC-12 checks as built · v0.1: plan for cut line row 1 (roadmap §3.2) · decisions RC-1 –
RC-12, each with its check · RC-3 changes R-5 for the element fields (user 2026-12-04)
**Code baseline:** `feature/0.21-threat-results` at `e592bcb0`

---

## 1. Purpose

Roadmap §3.2 (cut line, row 1) asks for **one** commit that retires every field read by
nothing that is still carried in a component snapshot (R-5, rule 4), and **one** schema
fence 14 → 15 for 0.21. This plan fixes how that commit is built, what it must not do,
how it is checked, and which other row-1 parts must land before the snapshot hash test is
re-based on a component saved with 0.21 (rule 5).

Scope of the commit (R-5, roadmap §3.2):

| Where | Fields | Old value |
|---|---|---|
| asset, D2 (`model-field-purpose-and-rating-context-design.md`) | `exposure`, `physicalAccessControl`, `location`, `portability`, `serviceType`, `role` | enum → note |
| asset, safety function as barrier (S2) | `isSafetyFunction` | `true` → task note, `false` → dropped |
| asset, "retire" in the field register | `domain`, `environmentalHazard` | enum → note |
| | `uniquenessRationale` | text → note |
| | `securityRelevant`, `isProtectionTarget`, `isUnique` | boolean → dropped |
| element | `ExternalEntity.threatProfile` (+ type `ExternalEntityThreatProfile`) | text → element note (RC-3) |
| | `Interface.implementedControls.mechanismDetail` | text → element note (RC-3) |

## 2. Starting point (verified at `e592bcb0`)

- **Retirement pattern of 0.19:** `shared/models/retired-asset-fields.ts` (one list),
  `app/services/drop-retired-asset-fields.ts` (step 0 of `parseAndRepairWithMetadata`,
  before the legacy migrations, for every schema version; asset store and the DFD's asset
  mirror, on the record and in `properties`), `rekeyVerifications` (a verification of the
  file as read stays valid), the diff (`diff-service.ts`, `compareAssetDetails`: one
  detail per dropped field, read raw from git), the guard G-6
  (`field-purpose-register.guard.test.ts`), the test `retired-protection-need.test.ts`.
- **Readers:** all 13 asset fields are `pending` in `field-purpose-register.ts` (read by
  nothing). Plumbing that still names them: `AssetProperties`
  (`shared/models/asset-property-types.ts`), `asset-description-form.tsx`,
  `asset-property-validator.ts` (`exposure`, `physicalAccessControl`, `serviceType`,
  `role` — "recorded, not evaluated" infos), i18n `dfd.json` en + de. Same-named
  **element** fields (`location` of Interface / DataStore, `physicalAccessControl` of the
  PhysicalBoundary, `domain` of the catalogue context) are not affected.
- **Element fields:** `threatProfile` is declared on `ExternalEntityProperties` and
  `pending` in the register; `mechanismDetail` is model only (not in the register — it is
  nested in `implementedControls`). No form sets either. But the test file
  `src/tests/fixtures/SmokeDetector.tara.json` (schema 2) carries `threatProfile` on three
  external entities, with the analyst's rationale as text — hence RC-3.
- **Notes fields:** an asset has `properties.notes` (asset form), External Entity and
  Interface have `properties.notes`.
- **Audit register** (`audit-field-register.ts`): only `protectionNeed` and `criticality`
  are registered as `covered`; the 16 other retired fields of 0.19 are not, so their drop
  is listed twice (the retired loop of the diff and `unlisted-changes.ts` by name) — RC-6.
- **Snapshot:** built from the migrated component file (`component-source.ts` →
  `snapshot-builder.ts`): DFD, threats, assets (without the impact keys), asset relations,
  assumptions, about. Hazards stay behind. The 0.19 reference
  (`src/tests/fixtures/component-0.19/`, hash `ac3ab72ad377`) holds one retired value:
  `isSafetyFunction: false` on one asset.
- **The DFD graph builder** writes the derived exposure level into the stored element
  properties in place (`dfd-graph-builder.ts`, Interfaces from trust / chip / physical
  boundaries and DataFlows: `exposureLevel`, `exposureLevelSource = "derived"`) — §5 A2.
- **Schema:** 14 (`schema-version.ts`); the conversion dialog needs a reason text per
  version (`migration-reasons.test.ts`, `common.json` `dialogs.migrateProject.reasons`).

## 3. Decisions

| ID | Decision | How to verify |
|---|---|---|
| RC-1 | **One commit, the 0.19 pattern.** The list grows (`RETIRED_ASSET_FIELDS` + a new `RETIRED_ELEMENT_FIELDS` with element type and path); the drop stays step 0 for every schema version; no field is deleted from a type without its list entry. The type, the register entries, the form controls, the validator infos and the i18n keys go in the same commit. | `git grep` of each asset field name in `src/` outside tests, the list, the diff and the drop step gives only the same-named element fields (§2); G-6 extended to the element list passes; tsc. |
| RC-2 | **Old asset values as text in `properties.notes`** (R-5): one line per field, in list order, `Retired in 0.21: <field> = <value>`, appended after a blank line to existing notes. Text and enum values are kept; empty string / null / `false` and the plain booleans (`securityRelevant`, `isProtectionTarget`, `isUnique`) are dropped without a line. `isSafetyFunction: true` gives the task line `Retired in 0.21: marked as safety function — link the hazard it mitigates (mitigates edge)` — always, because a file that still holds the flag is older than `mitigates` and cannot have the edge (barrier design S2's condition is always true then). English, like every text the app writes into the file. Values from the record level (`asset.exposure`) count like those in `properties`. | Unit test: each enum field, the text field, each boolean, `isSafetyFunction` true / false, existing notes, record level, no retired field (same object returned — pure). |
| RC-3 | **Element fields: text into the element's `properties.notes`** (user 2026-12-04, changes R-5): `Retired in 0.21: threatProfile = <category>, <baseFeasibility> — <rationale>` (parts that are set), `Retired in 0.21: mechanismDetail = <text>`; an empty `mechanismDetail` / an empty `threatProfile` is dropped silently; the drop removes the one key (an `implementedControls` left empty stays as `{}` — no second change). | Unit test on `SmokeDetector.tara.json`: three external entities get the line with their rationale, the key is gone; an Interface with `mechanismDetail` keeps its other controls. |
| RC-4 | **Where:** asset store (`assets.assets`) — drop and note; DFD asset mirror (`dfd.assets`, files before schema 6) — drop only, no note (the mirror is re-derived from the store and never saved, `prepare-for-disk.ts`); DFD elements (`dfd.elements`) — drop and note. **Embedded component snapshots** (`project.components.imports[].snapshot`) are not touched: they are hashed; the machine sees the drift when it reads the component's source again ("Refresh stored state" once — the release note says so). | Test: a machine project with an embedded snapshot holding retired fields keeps the snapshot byte for byte and its stored `contentHash`; the component rebuilt from the same commit gives another hash, so the drift check reports `builderChanged` (`CMP_SNAPSHOT_BUILDER_CHANGED` → "Refresh stored state…", `component-drift.ts`) — the upgrade test of RC-9 proves the hash change. |
| RC-5 | **Verification:** the step stays outside the analysis, as in 0.19 — `rekeyVerifications` re-keys a verification of the file as read to the state after the drop. Moving a value read by nothing into a note changes no result; the value is still in the file. | `retired-protection-need.test.ts` pattern: a verified legacy file stays `verified` after load; the re-keyed hash equals `verificationStateHash` of the loaded project. |
| RC-6 | **Audit:** one entry per dropped value (`<field> (retired)`, old → nothing) plus the changed note (one entry per asset / element). The `covered` entries of the audit register are generated from the two lists, not written by hand — that also ends the double listing of the 0.19 fields. Element drops come through the DFD diff (`dfd/elements/*/properties/**` is `covered`). | Diff test: a legacy file with all fields → first commit lists each dropped value once and the note once; `unlisted-changes` lists none of them; the next commit lists nothing about them. `audit-diff-coverage.test.ts` passes. |
| RC-7 | **Schema 15 = a version fence in the retirement commit,** `migrate_14_to_15` without data change, `analysisChanged: false`. The retirement itself does not need a fence (an older release reads a 0.21 file without the fields fine), but the fence must be in place before the first row-1 commit that writes something an older release drops or misreads (`dismissed` on drafts, `mitigates` edges) — the retirement commit is the first row-1 commit, so the bump goes there and covers all of row 1. Version history comment and reason text `v15` (en + de) name the retirements, the notes, the dismissed proposals and `mitigates`. | `migrate_14_to_15.test.ts` (as 13 → 14): only the version, analysis preserved, 16 refused; `migration-reasons.test.ts`; the 13 → 14 test asks for `CURRENT_SCHEMA_VERSION` ≥ 14 instead of = 14. |
| RC-8 | **Register:** the 13 asset entries and `threatProfile` leave `FIELD_PURPOSE_REGISTER` and the frozen `PENDING_0_20` set; G-6 also checks the element list against the element interfaces. The `physicalImpact` entry is **not** changed here, but in the transducer F1 commit that removes its reader in `stride-modifier.ts` — dropping it before would make the register lie for the commits in between (G-2 checks only the listed readers); F1 adds `threat-asset-utils.ts` (`getThreatPriority`). | Guard test green; F1 commit: G-2 green with the new reader list. |
| RC-9 | **Snapshot hash test during row 1:** the 0.19 test is not re-based in the retirement commit. It becomes the **upgrade test**: the 0.19 component, loaded with 0.21, differs from the snapshot 0.19 stored at exactly the expected paths (`/assets/<i>/properties/isSafetyFunction`), and is byte-stable on save. Each later row-1 commit that changes snapshot content on purpose adds its paths there; an unexpected path fails. The re-base (RC-10) keeps this upgrade test. | The test lists the expected paths; mutation check: a drop step that also writes a default makes it fail with the path. |
| RC-10 | **Re-base once**, after every part of §5 A has landed: a component saved with the 0.21 build (the 0.19 fixture loaded and saved — never a customer file) and the snapshot + hash the 0.21 import stores become the reference `component-0.21/`; the load / save / byte-stable tests move to it. | §5 A all committed (check the list in this doc); the new test green; the upgrade test of RC-9 still green. |
| RC-11 | **Fixtures stay old:** the test fixtures are the files "written before" — they are not rewritten; the drop runs on them. The examples (separate repository `TARAflow_Examples`) are saved again with 0.21 after the release commit, as for every release. | No fixture in the diff of the commit except the new test inputs. |
| RC-12 | **Docs:** the D2 row and §10 of the field purpose design, barrier design S2, roadmap §3.2 (R-5 element fields: notes); `doc/reference/dfd-element-properties.{en,de}.md` regenerated (`npm run gen:property-reference`); the asset reference pages (`taraflow-asset-relations.md`, `taraflow-asset-beziehungen.md`, the cheat sheet) get a "retired in 0.21" notice at the top — their many examples describe the earlier model and are not rewritten; release notes collect "Refresh stored state" once. | `property-reference.test.ts` green; the notice at the top of the three pages. |

## 4. The commit, step by step

1. `retired-asset-fields.ts`: 13 asset fields with their note kind (`text` / `boolean` /
   `task`), `RETIRED_ELEMENT_FIELDS` (`ExternalEntity` `threatProfile`, `Interface`
   `implementedControls.mechanismDetail`), the note text builder (pure, shared).
2. `drop-retired-asset-fields.ts` → drops and notes (RC-2 – RC-4); `migration-service.ts`
   unchanged apart from the import name.
3. `AssetProperties`, `ExternalEntityProperties` (+ `ExternalEntityThreatProfile`),
   `InterfaceProperties.implementedControls` without the fields.
4. Form (`asset-description-form.tsx`), validator infos, i18n keys en + de (textual
   removal, `git diff --stat` only deletions in those files).
5. Field register, guard (RC-8); audit register generated from the lists (RC-6); diff
   label.
6. Schema 15 (RC-7).
7. Tests: `retired-fields-0-21.test.ts` (load → save → diff → second commit, notes,
   elements, verification), embedded snapshot untouched (RC-4), upgrade test (RC-9),
   `migrate_14_to_15.test.ts`; existing tests that set the fields lose them.
8. Docs (RC-12), status of this plan.

## 5. What must land before the new snapshot-hash reference (RC-10)

**A — changes the content of a component saved with 0.21; before the re-base:**

| # | Part | Why it changes the snapshot | Status |
|---|---|---|---|
| A1 | the retirement commit (this plan) | assets and elements lose fields, notes grow | done (patch 02) |
| A2 | DFD graph builder without side effects | — | **moved to B** (patch 14): the builder is pure and the saved records stay byte-identical (graph builder design §7, G6) — no snapshot content change |
| A3 | typed `linkedElement` / `dataFlow` | — | **moved to B** (patch 16): type-only — the stored references of 3917 threats (examples, fixtures) already have exactly the shape of `LinkedDFDElement` / `DataFlowReference`; nothing normalises them, no file changes |
| A4 | any repair-on-load step added in row 1 that writes into DFD, threats, assets, relations, assumptions or the overview | rule 5 | none known |

**B — row 1, but does not change existing snapshot content; may land after the re-base:**

| Part | Why not |
|---|---|
| `dismissed` on drafts (dismissal design phase 2) — **done** (patch 03) | optional, written only when an analyst dismisses — absent in every existing component |
| `mitigates` hazard edge — **done** (patch 04) | hazards stay out of the snapshot (`snapshot-builder.ts`) |
| DFD graph builder without side effects — **done** (patch 14) | saved records byte-identical over 22 projects (graph builder design G6) |
| typed `linkedElement` / `dataFlow` — **done** (patch 16) | type-only, the stored shape was already the typed one |
| transducer phase 0 F1 – F5 | change threats on regeneration only; a load or save does not regenerate |

Row 2 (`held_by`, R-11 `none`, …) is additive and absent in existing files — not on the
list either. If one of B turns out to write on load or save, the upgrade test (RC-9) fails
and it moves to A.

## 6. Out of scope here

The design of A2 and A3 (each its own step with a characterization test first); the UI of
the dismissed proposals (row 3); converting `isSafetyFunction` into `mitigates` edges
(barrier design S6 / S7 — no edge is guessed).

## 7. Status

| Step | Patch | State |
|---|---|---|
| this plan | 01 | delivered |
| retirement commit + fence 14 → 15 | 02 | delivered |
| `dismissed` data model (§5 B) | 03 | delivered |
| `mitigates` hazard edge (§5 B) | 04 | delivered |
| transducer golden test (phase 0 baseline) | 07 | delivered |
| transducer F1 + `physicalImpact` register entry (RC-8) | 08 | delivered |
| transducer F3 + F4 (physical couplings / physical world out of scope) | 09 | delivered |
| transducer F2 (flow-scoped context keys) | 10 | delivered |
| transducer F5 (transducer flows outside every boundary) | 11 | delivered |
| graph builder design + v0.2 | 12, 13 | delivered |
| graph builder without side effects (§5 A2 → B) | 14 | delivered |
| property-only save keeps the graph current (test, release note) | 15 | delivered |
| typed `linkedElement` / `dataFlow` (§5 A3 → B) | 16 | delivered |
| re-base of the snapshot hash test (RC-10) | 17 | delivered |
