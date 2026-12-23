# TARAflow — Dismiss unsuitable proposed mitigations / verifications

**Status:** v0.4 · 2026-12-05 · in work for 0.21 (roadmap §3.2, cut line: the data model
in row 1, UI in row 3; R-11 decided) · v0.10 · 2026-12-23: FR-D7 changed — the report leaves dismissed proposals out (user, manual test 0.21 D4) · v0.9: step 6 (report) done — all steps done; moves to Done with the 0.21 release · v0.8: step 5 (audit lines) done — §11 · v0.7: step 4 (risk dialog, guard finding) done — §11 · v0.6: step 3 (threat dialog) done — §11 · v0.5: step 7 (R-11) done — §11 · v0.4: step 1 (catalogue fix) done — §11 · v0.3: step 2
(data model) done — §10, §11 · v0.2:
D1 – D5 decided, each with its check (§8) · v0.1: draft
**Code baseline:** `main` / `feature/0.21-threat-results` at `d7bd40d9`

---

## 1. Problem

A threat proposes the mitigations and verifications of its template. Some of them do not
fit the product, and the analyst cannot say so:

- a proposal that does not apply stays selectable in the risk dialog;
- deleting it does not help — the next threat regeneration proposes it again;
- the report cannot say *why* a catalogue measure does not apply, which a reviewer of an
  IEC 62443-4-1 / CRA TARA asks for.

The case that started it (a customer project, user 2026-11-27): a mobile-app process that
authenticates with OAuth got a chip side-channel countermeasure proposed (`M-CB-I-001`) —
a catalogue leak (§5) — and a hardware key store (`M-I-006`) that covers tokens at rest
only. The first is a catalogue defect, the second a proposal the analyst must be able to
dismiss with a reason.

## 2. Starting point (verified at `d7bd40d9`)

- **Drafts** (`features/threats/models/threat-types.ts`): `MitigationDraft` — `id?`
  (catalogue id; absent = custom entry), `notes?`, the closed-loop fields
  `alreadyImplemented?`, `implementedByProperty?`, `implementedByValue?`;
  `VerificationDraft` — `id?`, `notes?`.
- **Regeneration** (`features/threats/services/threat-identity.ts`):
  `mergeProposedMitigations` / `mergeProposedVerifications` take the fresh template list,
  carry `notes` over per catalogue id, and append custom entries. Project mitigations
  (`M-C-nnn`) are kept like custom entries — the analyst's choice, never the template's.
  Nothing else survives a regeneration.
- **Bridge to risks** (`app/utils/extract-threat-references.ts`): the shared
  `MitigationDraftRef` (`shared/models/threat-reference-types.ts`: `id`, `text`, `notes`,
  `isCustom`) — **one type for both** `proposedMitigations` and `proposedVerifications`.
- **Risk copy** (`features/risks/services/risk-sync-service.ts`): `Risk.proposedMitigations`
  is a copy of the reference; `sameDrafts` decides whether a risk needs an update and
  compares id, notes and the custom marker only.
- **Risk dialog** (`risk-dialog/use-mitigation-selection.ts`): selectable list from the
  proposals plus coverage (`computeAllMitigationCoverage`).
- **Audit** (`features/audit/models/audit-field-register.ts`): the threat lists are
  `covered` ("Mitigations" / "Verifications"), the risk copies `derived`. The diff
  (`diff-service.ts`) shows a changed list as the **whole JSON** in one line.
- **Report** (`documentation/utils/generators/base-generator.ts`, `pdfmake-converter.ts`;
  the CLI uses the same generators): the proposals per threat via
  `resolveMitigationDrafts` / `resolveVerificationDrafts`.
- **Schema** (`app/services/schema-version.ts`): 14; fence rule (decision 15): a new number
  only when an older release would drop or misread new fields.
- **An older release and a new field on a draft:** nothing normalises drafts on load or
  save, so a plain open and save keeps it — but the next regeneration drops it
  (`merge…` carries notes only), and the older release shows the proposal as selectable
  again. That is "drop and misread" → a fence.

## 3. Model

| ID | Rule |
|---|---|
| D-M1 | `MitigationDraft` and `VerificationDraft` get `dismissed?: { reason: string; at: string }`. `reason` is required and not empty (trimmed); `at` is an ISO timestamp. |
| D-M2 | `MitigationDraftRef` (shared) gets the same field — the risks feature reads it without importing from threats. The app-layer bridge copies it. |
| D-M3 | Only **catalogue proposals** can be dismissed: an entry with a catalogue `id` that is no project mitigation (`M-C-nnn`). Custom entries and project mitigations are the analyst's own — they are removed, as today. |
| D-M4 | The generator **never** sets `dismissed`. |
| D-M5 | Regeneration carries `dismissed` per catalogue id, like `notes`. If the fresh template no longer proposes the id, the marker goes with it — the decision was about this proposal on this threat, not about the id in general. |
| D-M6 | *Restore* removes the field; nothing else changes. |
| D-M7 | Optional and additive (roadmap rule 5): absent = not dismissed, never written as `false` / `null` — a file without dismissals keeps its snapshot content hash. |

## 4. Behaviour

**Threat dialog** (`threat-dialog.tsx`, proposals list)

- Per catalogue proposal an action *Not applicable…*: a reason field (required), ✓ / ✗ as
  for the threat texts (0.20). Dismissed entries move to a collapsed group below, each
  with its reason and *Restore*.
- An entry the DFD reports as implemented (`alreadyImplemented: true` from the closed loop,
  or all its `affectsProperties` set) cannot be dismissed: *Not applicable…* is disabled and
  its tooltip names the setting — if it does not apply, the DFD is wrong (user decision
  2026-12-20, manual test 0.21 B4; before: a hint, then dismissed anyway). The "Already
  implemented" badge is shown in the risk dialog only, not in the threat dialog.
- An entry selected on the threat's risk — whatever its status, ticket or not — is being
  worked on and cannot be dismissed either: the tooltip names the risk, the status and the
  ticket; deselect it in the risk first (user decision 2026-12-20). The app layer passes
  the selection (`ThreatRiskAttachment.selectedMitigations`, `buildRiskAttachments`).
- In the risk dialog a measure the DFD implements is shown ticked and locked (tooltip: the
  setting) — only measures still to be done are picked there. Display only: it is not added
  to the risk's selection; taking it into the treatment is roadmap R-16 (0.22). A measure the
  analyst selected before stays editable (user decision 2026-12-20).

**Risk dialog** (`use-mitigation-selection.ts` and the list it feeds)

- Dismissed proposals are **not selectable** and hidden; a toggle *Show dismissed (n)* shows
  them read-only with their reason.
- **Guard:** a dismissed id that is already in `selectedMitigations` is not hidden
  silently — the risk gets a finding "selected, but marked not applicable on the threat"
  (risks feature, from the flag in the reference). It stays selected until the analyst
  removes it or restores the proposal.
- `sameDrafts` compares `dismissed` too, so a dismissal reaches the risk copy with the next
  sync (and the sync banner shows it).

**Audit** — the register entries already cover the field (`proposedMitigations/**`). The
diff gets a readable line per changed entry instead of the whole list:
`M-CB-I-001 dismissed: <reason>` / `M-CB-I-001 restored`.

**Report** — a dismissed proposal is left out of the threat's proposals; the report names
neither the measure nor the reason. The report is about the threats — a line per unsuitable
catalogue measure would make it much longer (user 2026-12-23, manual test 0.21 D4). Why a
catalogue measure is not part of the treatment stays traceable (IEC 62443-4-1) in the project
file, the threat dialog ("Not applicable (n)" with reason and date) and the audit trail.

## 5. Catalogue fix (Part A)

- **Leak:** the gap template `I-001` (`catalog/threats/shared/threats-gap.json`, Process /
  Multiprocess, context `authenticatorStorage: software_only`) proposes `M-CB-I-001`
  (chip side channels; `affectsProperties` ChipBoundary `tamperProtection`,
  `platform: Embedded`) and its verification `V-CB-I-001`. Shared gap templates apply in
  every domain — a mobile or cloud process gets a chip countermeasure. Fix: drop both
  from `I-001`.
- **Consistency rule** (a catalogue test): a mitigation is **hardware-only** when all its
  `affectsProperties` target `ChipBoundary` / `PhysicalBoundary`, or its `context.platform`
  is `["Embedded"]` only. A template may list a hardware-only mitigation (or a verification
  paired with one) only when the template is **hardware-gated**: it lives in an
  `embedded/` domain folder, or its `elementTypes` contain `ChipBoundary` /
  `PhysicalBoundary`, or its context requires a chip property (`chipType`,
  `tamperProtection`, `sideChannelProtection`).
- **Calibrated on today's catalogue:** 109 templates, exactly **one** violation —
  `shared/threats-gap.json` `I-001` → `M-CB-I-001`. The cruder rule "the mitigation's
  target type must be one of the template's element types" gives 15 hits, most of them
  correct (an embedded process protected by the chip's secure boot; a physical boundary
  protected by chip tamper protection — defence in depth). The test must fail on today's
  `I-001`.

## 6. R-11 — `authenticatorStorage: none` (decided 2026-12-04, own commit)

- Today `weakLogin` (`threat-catalog-service.ts`) reads an unset `authenticatorStorage`
  as `software_only` whenever the element authenticates (`authenticationRequired` set and
  not `no`, or a boundary authentication). A process that authenticates users but holds
  no authenticator (it validates a token issued elsewhere) still matches the gap
  template.
- New value **`none`** ("stores no authenticator") for `Process.authenticatorStorage`
  (`control-property-options.ts`; the ChipBoundary list stays as it is; Multiprocess too,
  D5). `none` is not weak; unset keeps today's rule. Field register, i18n en / de, form
  help text.
- Additive enum value: an older release shows it as an unknown value and keeps it; no
  fence of its own. Results change only where an analyst sets it.
- **Multiprocess** (verified at `40ec1097`): `I-001` covers Process **and** Multiprocess,
  but `MultiprocessProperties.authenticatorStorage` has no `software_only` — its weak value
  is `system_software`. `weakLogin` compares with `software_only`, so a multiprocess that
  *declares* weak storage never matches `I-001`, while an unset one does. Same code, same
  commit question → D5.

## 7. Schema

`dismissed` is the reason for a fence (§2) — it shares the **one fence of 0.21** (14 → 15,
roadmap cut line row 1) with the field retirements; no data change. The data model (D-M1 …
D-M7) is therefore in the first commits of 0.21; the dialogs and the report follow on top.

## 8. Decisions (decided 2026-12-04, user; reviewed by the second instance)

| ID | Question | Decided | How to verify |
|---|---|---|---|
| D1 | Guard finding level | (a) **warning** — a selected measure the threat calls "not applicable" is a contradiction in the analysis. | A risk with a selected, dismissed id has exactly one finding of severity `warning`; it disappears when the measure is deselected or the proposal restored (FR-D5 test). |
| D2 | Dismiss in bulk | (a) **no, per threat** in 0.21 — every dismissal has its own reason. A later "apply to all threats of this element" is a UI function only (the marker stays per threat), possible even after 1.0 without a format change. | No bulk action in the dialogs; the marker exists only on `MitigationDraft` / `VerificationDraft` of one threat (type test). |
| D3 | Editing the reason | (b) **edit in place**; `at` becomes the time of the edit, the audit history keeps the first one. | Editing the reason changes `reason` and `at`, nothing else; the audit diff shows one line "reason changed: old → new" (FR-D6 test). |
| D4 | Coverage view for a dismissed proposal | (a) **skipped** — it is not offered, so its coverage is noise; gaps stay visible instead of hidden. | `computeAllMitigationCoverage` gets no dismissed ids (unit test on `use-mitigation-selection`). |
| D5 | Multiprocess in R-11 | (b) **`none` for Multiprocess too, and `I-001` matches the multiprocess weak value `system_software`** — in the R-11 commit; after 1.0 the fix would change results. | Golden test (FR-D8): Process unset + authenticates → `I-001`; Process `none` → no `I-001`; Multiprocess `system_software` → `I-001`; Multiprocess `none` → no `I-001`; Multiprocess unset + authenticates → `I-001` as today. |

## 9. Requirements

| ID | Requirement | Level |
|---|---|---|
| FR-D1 | Catalogue fix of `I-001` (§5) and the consistency test (fails on today's catalogue). | MUST |
| FR-D2 | `dismissed` on both drafts and on `MitigationDraftRef`; bridge copies it; merge carries it (D-M5); guard against custom / project entries (D-M3). | MUST |
| FR-D3 | Risk sync: `sameDrafts` compares `dismissed`. | MUST |
| FR-D4 | Threat dialog: dismiss with reason, collapsed group, restore, closed-loop hint. | MUST |
| FR-D5 | Risk dialog: hidden and not selectable, *Show dismissed (n)*, guard finding (D1). | MUST |
| FR-D6 | Audit diff line per entry (dismissed / restored / reason changed). | MUST |
| FR-D7 | Report: dismissed proposals left out of the threat's proposals, also in the CLI report (changed 2026-12-23: no "Not applicable" lines). | SHOULD |
| FR-D8 | R-11: `authenticatorStorage: none` for Process **and** Multiprocess; `I-001` matches the multiprocess weak value `system_software` (§6, D5). | MUST |
| NFR-D1 | i18n en / de for every text (action, reason field, toggle, finding, report line, diff label). | MUST |
| NFR-D2 | No feature-to-feature import: risks read the flag from `shared`. | MUST |
| NFR-D3 | Rule 5: absent stays absent; snapshot hash of a file without dismissals unchanged. | MUST |

**Tests (minimum):** merge — survives a regeneration, goes when the id is no longer
proposed, notes and marker together, custom / project entries cannot carry it; risk sync —
the flag reaches the copy, the selection hides it, the guard finding fires for a selected
dismissed id; catalogue — the consistency test fails on today's `I-001`; schema — the fence
runs without changing data; report — a dismissed proposal with its reason in the output;
rule 5 — a file without dismissals has the same snapshot hash.

## 10. Steps (one commit each, each builds and tests on its own)

| # | Commit | Cut line row |
|---|---|---|
| 1 | `fix(catalog)`: drop `M-CB-I-001` / `V-CB-I-001` from gap `I-001` + consistency test | 2 — **done** (0.21 patch 18) |
| 2 | `feat(threats)`: `dismissed` on drafts and shared reference, merge, bridge, risk-sync compare, audit register check — no UI; lands with or before the 0.21 fence | **1** — **done** (0.21 patch 03) |
| 3 | `feat(threats)`: dismiss / restore in the threat dialog | 3 — **done** (0.21 patch 49) |
| 4 | `feat(risks)`: hidden in the selection, *Show dismissed*, guard finding | 3 — **done** (0.21 patch 50) |
| 5 | `feat(audit)`: readable diff lines | 3 — **done** (0.21 patch 51) |
| 6 | `feat(report)`: "Not applicable" per threat | 3 — **done** (0.21 patch 52) |
| 7 | `feat(dfd)`: `authenticatorStorage: none` for Process and Multiprocess, `I-001` and `system_software` (R-11, D5) | 2 — **done** (0.21 patch 19) |

Acceptance with a model built for the test (never a customer file): dismiss a proposal
with a reason, regenerate, sync — it stays dismissed, is not selectable in the risk dialog,
the audit commit shows one readable line, the report names the reason.

## 11. Implementation status

**Step 6 — report (0.21 patch 52):** `documentation/utils/proposal-lines.ts` — the threat's
mitigation and verification cells list the remaining proposals as before; a dismissed proposal is
left out (changed 2026-12-23, user, manual test D4: first a "Not applicable: <measure> — <reason>"
line per dismissal, `tabs.doc.notApplicable` — removed with the key). Used by the template generators (Markdown, AsciiDoc, HTML, StrictDoc — also the CLI
report, which runs the same generators) for own and imported threats, and by the PDF converter.
A project without dismissals gives the same report as before (results dump SAME). Test:
`taraflow-reporter/tests/component/not-applicable-report.test.ts` on SmokeDetector, every
format; mutation-checked.

**Step 5 — audit lines (0.21 patch 51):** `proposalDetails` in `diff-service.ts`, used for both
lists of a threat: per catalogue id one line "Mitigation M-T-001: proposed → not applicable:
<reason>", "not applicable: <reason> → proposed (restored)" or, after an edit, "not applicable:
<old> → not applicable: <new>" (D3; a new time with the same reason shows the same text on both
sides). Any other change of the list (an entry added or removed, a note) keeps its JSON line of
before, written without the markers; a new entry that arrives with a marker gets its line as
well ("(new) → not applicable: …"). The labels stay English like every audit detail (the diff
records the file, not the UI). The risk copy is `derived` and gets no lines of its own. Test:
`diff-service.dismissal-lines.test.ts`, also on SmokeDetector; mutation-checked.

**Step 4 — risk dialog (0.21 patch 50):** a proposal whose risk copy carries the marker is hidden
from the mitigation and verification lists; "Show not applicable (n)" lists the hidden ones
without a checkbox, with the reason. One already selected stays in the list with the chip
"not applicable on the threat" and its checkbox, so the analyst can deselect it — it hides then.
Selecting a mitigation no longer auto-selects a linked verification the threat marks not
applicable. Coverage is computed for the active proposals only (D4). Guard finding
`selectedDismissed` (warning, D1) in `risk-findings.ts`, one per risk, named, opens the dialog on
*Mitigations*; read from the risk's copy, so it follows the next risk sync, like the lists.
**Attack-path threats:** the concern of step 2 does not arise — their references are generated
from the tree on every render (DSL refs plus the category top-up), not stored drafts, so no
dismissal can be set on them; dismissing on attack-path threats would need a marker on the tree's
path assessment (not planned for 0.21). Tests: `risk-findings.selected-dismissed.test.ts`,
`use-mitigation-selection.dismissed.test.ts`, `risk-dialog.dismissed-proposals.test.tsx`;
mutation-checked.

**Step 3 — threat dialog (0.21 patch 49):** `proposal-dismissal-controls.tsx` — "Not applicable…"
on each catalogue proposal (mitigations and verifications) of a **generated** threat; a manual
threat's catalogue entries are the analyst's pick and keep their delete button (no regeneration
brings them back). The reason field has ✓ (disabled without a reason) / ✗ and locks the footer
like the threat texts; one reason field at a time. Dismissed proposals leave the list for a
collapsed group "Not applicable (n)" below it — reason and date, a pen to edit the reason in
place (D3, new `at`), "Restore" (D-M6); read-only for an imported threat. A proposal with
`alreadyImplemented` showed the hint "the DFD says this control is implemented — dismiss it
anyway?" (since 0.21 patch 91: not dismissable, see §4). Test: `threat-dialog.proposal-dismissal.test.tsx`, mutation-checked.

**Step 2 — data model (0.21 patch 03, after the schema fence 14 → 15 of patch 02):**

- `DismissedMarker` (`shared/models/threat-reference-types.ts`) on `MitigationDraftRef`
  (D-M2), `MitigationDraft` / `VerificationDraft` (D-M1) and the resolved drafts of the
  catalogue service, copied only when set.
- `features/threats/services/proposal-dismissal.ts`: `canDismiss` (D-M3),
  `dismissProposal` (reason trimmed and required, `at` given by the caller; editing = a new
  dismissal, D3), `restoreProposal` (D-M6) — exported from the threats barrel for the
  dialogs of steps 3 and 4.
- Regeneration (`threat-identity.ts`): notes and marker carried per catalogue id; gone with
  the id; a marker on a custom entry or a project mitigation is dropped (D-M3); no key
  added when absent (D-M7).
- Bridge (`extract-threat-references.ts`) copies the marker; the risk copy takes the list
  as it is; `sameDrafts` compares reason and time (FR-D3), so the sync banner shows a
  dismissal.
- Audit: `threats/*/*/proposedMitigations/**` already `covered`, the risk copy `derived` —
  checked by the test. The diff lists the change (whole list for now; readable lines in
  step 5).
- Found while building: the threat dialog, `refreshImplementedFlags` and the attack-path
  references copy drafts with a spread, so they keep the marker already; the attack-path
  top-up (`build-attack-path-threat-references.ts`) may propose a category control that is
  dismissed on the threat — to handle in step 4 (selection), not in the data model.
- Tests: `proposal-dismissal.test.ts` — who may carry it, dismiss / restore / edit,
  regeneration (merge and a real regeneration on a test model), bridge, risk sync,
  `sameDrafts`, audit register and diff, no field without a dismissal, no generator source
  names the field (D-M4); mutation-checked (merge, bridge, compare, custom entries).

**Step 1 — catalogue fix (0.21 patch 18):** gap template `I-001` proposes `M-I-006` / `V-I-001`
only. `catalog-hardware-consistency.test.ts` implements the rule of §5 over all element **and**
interaction templates (151; the rule as calibrated: 109 element templates, one leak) — one
refinement: a *hardware-only verification* is one listed **only** by hardware-only mitigations
(`V-T-001` is listed by `M-T-012` and by software mitigations; counting it flagged 15 correct
templates). The test fails on the old `I-001`. Results dump of the examples: 11 per-element
threats in 7 projects lose the chip proposal, nothing else. The threat catalogue version goes
to 2 with this commit — it also stamps transducer phase 0, which had changed the generation
without moving a hash of the version guard (its fixtures have no transducers).

**Step 7 — R-11 / D5 (0.21 patch 19):** `authenticatorStorage: "none"` for Process and
Multiprocess (type, option list, texts en + de; not for the chip boundary); `I-001` matches
`["software_only", "system_software"]`. Unset keeps the rule of before. Compliance: CR 1.5 RE(1)
(and the rows sharing its targets, CR 1.9 RE(1), CR 1.14 RE(1)) count `none` as met — an element
that stores no authenticator has nothing to protect in hardware; CR 3.12 (roots of trust) is not
changed — "none" proves nothing there. An `appliesIf` exclusion was not taken: it would turn
every element with the field unset into "unknown applicability" and change existing results.
Examples: no project uses `system_software` — results unchanged. Tests:
`authenticator-storage-none.test.ts` (the five FR-D8 cases and more).
