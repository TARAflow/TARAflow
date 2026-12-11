# TARAflow — Safety functions as barriers (`mitigates`)

**Status:** draft v0.3 · 2026-12-04 · planned for 0.21 · idea and model Juergen (2026-12-03):
`contributes_to` is the cause side, a safety function prevents the hazard; a safety PLC
holds safety functions that relate to hazard items · v0.2 (review 2026-12-04): the chain of
the ESE 2026 talk "When Cybersecurity Affects Safety" (§1), configuration data in the scope
(M3), the safety goal on the hazard item (S9), a graph marker for safety functions (M8)
and their effect on threat generation (M9), `implemented_by` to physical devices (S8),
compatibility of older releases (§9) · v0.3 (verification of v0.2 against the code,
2026-12-04): M9 has no STRIDE effect — the sensor / actuator rule it relied on is a no-op
and is removed by transducer F1 in the same release (§4a, S10); hand-set marks completed
(§2, S11); S5 names a field retired in 0.21; §9 sharpened · **§5 decided 2026-12-04
(R-13): the recommended option of each of S1 – S11**, before any code as planned · v0.4
(2026-12-04): step 1 done (0.21 patch 04, §10); step 5 done in the retirement commit (patch 02).

---

## 1. Goal

EN 50742 protects **safety functions** against corruption. The chain an auditor expects is

> hazard → safety function (SF-ID, PLr) → assets implementing it → interfaces → threats → SRSL

TARAflow cannot show this chain today: a safety function is no object of the model, it is
inferred from a value. This plan makes the safety function a **barrier** against a hazard
item, so the EN 50742 scope is taken from the safety analysis instead of being guessed.

The same chain is the core of the talk "When Cybersecurity Affects Safety — CRA-compliant
risk analysis for embedded systems" (J. and T. Liedtke, ESE 2026): functional safety →
potential hazard → safety goal → safety function → cybersecurity asset → cybersecurity
requirements. Its central points, in TARAflow terms: safety functions *are* cybersecurity
assets; the starting point is the existing machinery risk assessment; the attack may not
hit the sensor or actuator at all but the **safety-related configuration data** or an
interface the safety function depends on; not every vulnerability has a safety effect, so
the impact is judged against the hazard. "Safety goal" is the ISO 26262 term; in machinery
its counterpart is the risk reduction per hazard (ISO 12100) and, for a control measure,
the safety function with its required performance level (ISO 13849-1) — see S9.

## 2. Starting point (0.20, `main` f54f79e)

- **Hazard edges** (`shared/models/hazard-types.ts`): `contributes_to` (asset → hazard,
  `relevance`, `hazardDistance`) and `endangers` (hazard → protection target, `impact`).
  `contributes_to` is the **cause** side: the asset produces or triggers the hazard.
- **Safety function = derived.** `app/utils/build-en50742-view.ts` takes every asset with
  `physicalImpact` as a safety function. `physicalImpact` is resolved in
  `app/utils/resolve-asset-physical-impact.ts` from the cause side (`contributes_to` →
  `endangers` severity), the SafetyAnnotations, or a manual override.
- **Consequence:** to get a safety function into EN 50742, the analyst must model it as a
  **cause** of the hazard. That is backwards — the safety function is the barrier, its
  corruption removes the barrier. The motor contributes to the hazard whether a safety
  function exists or not.
- **`isSafetyFunction`** (`AssetProperties`, function group): a checkbox in the asset form,
  read by nothing. Field register: `pending("retire — the derived safety chain replaces
  it")`; model field purpose design §5: retire.
- **`externalRefs`** (`ExternalSafetyRef`, SF-ID / standard / document): form field, read
  by nothing; field register: documentation → report.
- **Hazard import** (`safety-hazard-importer.ts`, `Iso12100MetaField`): per hazard row the
  ISO 12100 / ISO 13849-1 columns `protectiveMeasures`, `protectiveMeasureType`,
  `riskGraphS/F/P`, `plRequired`, `plAchieved` and **`safetyFunction`** — kept as text in
  the hazard item's `importMeta`; hand-made hazard items have none of them.
- **Safety marks on DFD elements, set by hand:** `safetyFunction` on a data flow (enum:
  emergency stop, safety gate, …; the catalogue context reads it), `safetyRelevant` on
  multiprocess, interface (e.g. the USB port of a safety PLC), chip boundary and physical
  boundary, `safetyRelevant` + `safetyClassification` on sensor / actuator
  (`transducer-properties.ts`). Nothing derives them from the hazard chain.
- **Threat generation and safety today:** the app layer fills `AssetReference`
  (`shared/models/asset-reference-types.ts`) with `physicalImpact`, `isHazardTarget`,
  `hazardSeverity`; `getThreatPriority` raises threats on assets with an irreversible or
  worse physical impact. The STRIDE modifiers of sensor and actuator keep T + D on a
  "safety signal" (`hasSafetySignal`, `stride-modifier.ts`), but
  `applyElementProperties` (`unified-strategy.ts`) passes them the **element** properties
  only — `isHazardTarget` / `physicalImpact` are asset fields and never arrive there. And
  the rule has **no effect at all**: the base set of sensor and actuator is already
  `[S, T, D]`, `add(T, D)` changes nothing (transducer design F1). Transducer phase 0
  (0.21) rewrites the modifiers and removes `physicalImpact` / `isHazardTarget` from their
  props (transducer design §6.1, P7: controls never remove scope).
- **A2A rules** (`asset-a2a-rules.ts`): `implemented_by` from a function goes to `process`
  and `system` only, not to `physical`; data → function: `required_by`, `configures`.
- **Phase 6 concept** (`IMPLEMENTATION-hazard-item-safety-independence.md`, not planned):
  a stored `HazardBarrier` (`role` preventive / mitigative, `realizedByAssetIds`,
  `dependencyAssetIds`) and `requiredPL` on the `endangers` edge. The same idea, as a
  separate object.

## 3. Model (proposal)

```
physical / control asset --contributes_to--> HazardItem --endangers--> human
                                                  ^
safety function (function asset) ---mitigates-----┘
        ^ implemented_by (A2A, existing)
        light curtain · safety PLC · contactor   (input → logic → output, ISO 13849)
```

| ID | Rule |
|---|---|
| M1 | New hazard edge **`mitigates`**: asset → `HazardItem`. The barrier side of the bowtie, next to `contributes_to` (cause) and `endangers` (consequence). |
| M2 | A **safety function** is a function asset with at least one `mitigates` edge. Nothing else makes an asset a safety function (no flag, no derived value). |
| M3 | A safety function is **implemented by several assets** — the existing A2A `implemented_by` / `implements` (function ↔ system). The whole chain input → logic → output belongs to it, not only the safety PLC; each link brings its own interfaces and EL. |
| M4 | **Physical impact of a safety function** = worst `endangers` severity of the hazards it mitigates (corruption = barrier lost). A new source `"barrier"` in the resolver; worst-of with the cause side and the annotations, manual override wins as today. |
| M5 | **EN 50742 scope** = the safety functions of M2 (instead of "every asset with `physicalImpact`"). Path search and SRSL per (safety function × interface) stay as they are. |
| M6 | `contributes_to` stays open to function / data / system assets: a non-safety control function can cause a hazard (manipulated standard PLC starts the motor). Only the **same** asset with `contributes_to` **and** `mitigates` on the same hazard is a modelling error (validator warning). |
| M7 | The Phase 6 `HazardBarrier` becomes the `mitigates` edge: `role` and later `dependencyAssetIds` / PL are attributes of the edge, `realizedByAssetIds` is read from `implemented_by`. One concept, not two. |
| M3b | The **data a safety function depends on** belongs to it as well: data assets with `configures` or `required_by` to the safety function (safety-related configuration, parameters, calibration) — with their stores, flows and interfaces in the EN 50742 scope. The talk's example attack goes exactly there (tampered configuration, not the guard sensor). |
| M8 | A safety function is **marked wherever function assets are shown** — first in the asset graph of the DFD tab (§4), then in the asset table and the DFD asset panel. Derived from M2, never stored. |
| M9 | The safety-function context **reaches threat generation** through the app layer (§4a): the safety function itself, the assets implementing it (M3) and the data it depends on (M3b) carry it in `AssetReference`; elements linked to them get a derived safety context (no change of the STRIDE set, S10) and their threats a higher priority. |

## 4. Graph view

- Every edge already has an arrowhead (`ag-arrow` / `ag-arrow-hazard`,
  `asset-graph-view.tsx`). The direction of `contributes_to` and `endangers` is drawn.
- **`mitigates` gets its own end marker: a bar (⊣, "inhibits")** instead of an arrowhead,
  and its own colour, so cause (dashed arrow) and barrier (bar) differ at a glance. The
  legend names all three hazard edges.
- The asset graph connect dialog offers `mitigates` for function → hazard (and the
  groups of S5); the reverse-direction hint (FR-E12) works as for the other edges.
- **Safety function node marker (M8):** a function asset with at least one `mitigates`
  edge gets a marker of its own on its node (e.g. a shield badge, the safety colour of the
  hazard nodes), a tooltip naming the mitigated hazards and the SF-ID, and a legend entry.
  The graph derives it from `AssetGraphSource.hazards.relations`, which the app layer
  already passes — no new input. A filter "safety functions only" (SHOULD) shows them with
  their implementing assets, their data (M3b) and their hazards.
- Assets implementing a safety function or holding its data get no marker of their own —
  the edges to the marked node show the chain; the focus view on a safety function shows
  it in one step.

## 4a. Threat generation (M9)

- **App layer** (`build-asset-data-reference.ts`): `AssetReference` gets
  `safetyFunction?: { mitigatedHazardIds, severity }` on the safety function itself and
  `servesSafetyFunctionIds?: string[]` on the assets of M3 / M3b. Severity = worst
  `endangers` of the mitigated hazards (M4). Threats keep reading `shared` only — no import
  of hazards or assets into threats.
- **Safety context for elements, not for STRIDE scope:** an element linked to such an asset
  gets a derived safety context — passed next to the element properties, never written into
  them (roadmap 0.21: DFD graph builder without side effects). It does **not** change the
  STRIDE set: the safety rule of sensor / actuator is a no-op and goes with transducer F1
  (§2). The context is read by the catalogue context match (as `safetyFunction` on flows is
  today) and by the priority. Hand-set marks stay; S11 decides how they meet the derived one.
- **Priority:** the safety function itself already reaches the safety tier through M4
  (`AssetReference.physicalImpact` is the resolved level, `build-asset-data-reference.ts`),
  so the new part is the serving assets: `getThreatPriority` treats an asset serving one like an irreversible physical impact — the safety-direct tier.
  **Changed in the implementation (0.21 patch 42, agreed in review):** not always
  "irreversible" but the severity of the served safety function — a serving asset never
  ranks above the function it serves. Consequence, accepted: when the mitigated hazard has
  no `endangers` severity, the serving asset does not reach the safety tier.
- **Which flows get the context (patch 42, agreed in review):** a flow linked to a safety
  function or a serving asset, or delivering to an element linked to one — the direction of
  the EN 50742 path search. Not the source side: otherwise every diagnostic flow from the
  safety PLC to the HMI would get the safety templates. Consequence: the **output** of a
  safety function (the stop command from the safety PLC to the drive) gets the context only
  when the drive (or its contactor) is modelled as a serving asset (`implemented_by`, M3 —
  physical devices with S8 / step 8).
- **Traceability:** a threat on such an element names the safety function(s) it can
  defeat — for the EN 50742 view, the risk dialog and the report chain of FR-S8
  (hazard → safety function → asset → interface → threat → requirement).
- Changes threat results (priorities; threats from templates matching the safety context) —
  part of "threat results correct" in 0.21; catalogue version stamp and sync banner as for
  every generator change; results dump before / after.

## 5. Open decisions

| ID | Question | Options | Recommendation |
|---|---|---|---|
| S1 | Representation | (a) hazard edge `mitigates` (M1); (b) a `HazardBarrier` object (Phase 6); (c) keep the flag `isSafetyFunction` and make it work | (a) — an edge carries the relation to the hazard, which the flag cannot; (b) is the same with an extra object and a second id space. |
| S2 | `isSafetyFunction` | (a) retire in the 0.21 batch; (b) keep as a derived, read-only display of M2 | (a) — roadmap rule 4: after 0.21 no snapshot field is retired before 1.0. Drop step: a `true` value is kept as a task line in the notes ("Retired in 0.21: marked as safety function — link the hazard it mitigates (mitigates edge)"), as R-5 decides for D2 — always: a file that still holds the flag is older than `mitigates` and has no such edge (retirement plan RC-2). No edge is created automatically: which hazard it mitigates is not known. |
| S3 | SF-ID (`externalRefs`) | (a) stays on the asset (documentation → report); (b) moves onto the `mitigates` edge | (a) — the ID belongs to the safety function, not to one of its hazards. |
| S4 | Attributes of `mitigates` in 0.21 | (a) `role` (preventive / mitigative), `rationale`, `provenance`; (b) also `achievedPL` / `requiredPL` | (a). PL fields are additive (rule 5, until 0.25) and come with Phase 6; `requiredPL` stays on `endangers` as Phase 6 plans. |
| S5 | Source groups of `mitigates` | (a) function only; (b) function and the asset group of physical guards (fence, enclosure); (c) also process (administrative measure) | (b). Only function assets are safety functions for EN 50742 (M2); a physical guard is a barrier but no safety function to protect against cyber attacks. To settle: whether guards are `physical` or `infrastructure` assets — `isPhysicalBarrier` exists only on the `SafetyAnnotation` of DFD elements ("specific to infrastructure assets"); on the asset it was replaced by `physicalAccessControl: "barrier"`, a D2 field **retired in the same 0.21 batch** — so the guard is recognised by its `mitigates` edge, not by that field. |
| S6 | Existing projects with safety functions modelled as `contributes_to` | (a) clean switch of M5, release note; (b) fallback: a project without any `mitigates` edge keeps today's rule, with a warning "safety functions derived from physical impact — link the hazards they mitigate", fallback removed before the RC; (c) automatic conversion | (b) — (a) makes the SRSL of every existing EN 50742 project disappear on the next regeneration; (c) guesses. A quick action "Convert to `mitigates`" on the M6 warning (SHOULD). |
| S7 | Hazard importer | (a) unchanged; (b) **proposes** `mitigates` edges from the column `safetyFunction` it already reads (match against the SF-ID / name of function assets), created only after confirmation; (c) creates function assets and edges automatically | (b) in 0.21 — the data is already in `importMeta`; it also serves S6 (existing projects). (c) guesses. |
| S8 | `implemented_by` to physical devices | (a) model light curtain / contactor as `system` assets; (b) allow `function → physical: implemented_by` in the A2A rules | (b) — input and output devices of a safety function are physical devices; without (b) the chain input → logic → output (M3) cannot be drawn and FR-S4's "implemented by no asset" fires wrongly. Additive rule. |
| S9 | Safety goal (talk: hazard → safety goal → safety function) | (a) no new field: the hazard item's risk reduction from the import (`protectiveMeasures`, `plRequired`, risk graph) is the goal, `mitigates` links the function that fulfils it; (b) a text attribute on `mitigates`; (c) typed fields on the hazard item | (a) in 0.21 — one place per hazard, no double entry; typed PL / protective-measure fields (c) with Phase 6. |
| S10 | Effect of a safety function on threat generation (M9) | (a) no STRIDE change — priority, context match and trace only; (b) a STRIDE rule of its own (e.g. keep T + D on any element serving a safety function) | (a) — base sets already hold T / D where they matter, and P7 of the transducer design forbids scope driven by controls; (b) only after a golden test shows a missing category. Also correct the claim in `taraflow-asset-relations.md` that T, D, S are prioritised for function assets. |
| S11 | Hand-set marks (`safetyFunction` on flows, `safetyRelevant` on multiprocess / interface / chip boundary / physical boundary / transducer) vs. the derived context | (a) derived adds, hand-set stays as an override in both directions; (b) derived replaces them | (a) for 0.21, with a finding where they disagree ("linked to a safety function, but marked not safety-relevant"). Retiring them is not possible after 0.21 (rule 4) — decide with the retirement batch. |

## 6. Requirements

| ID | Requirement | Level |
|---|---|---|
| FR-S1 | `MitigatesRelation` in `HazardRelation` (`type: "mitigates"`, `from` asset, `to` hazard, S4 attributes), type guard `isMitigates`, CRUD + idempotence in `hazard-relation-service.ts`. | MUST |
| FR-S2 | Resolver: source `"barrier"` (M4), worst-of, provenance shown in the asset form. | MUST |
| FR-S3 | `build-en50742-view.ts` and `en50742-relevance.ts` take the safety functions from M2, with the S6 fallback and its warning. | MUST |
| FR-S4 | Validator: M6 warning (same asset causes and mitigates one hazard); info "function asset mitigates a hazard but is implemented by no asset" (M3). | MUST |
| FR-S5 | Graph: `mitigates` edge with bar marker and legend (§4); connect dialog. | MUST |
| FR-S6 | `isSafetyFunction` retired with the drop pattern (S2) in the one retirement commit of 0.21; form checkbox removed; field register entry removed; claim in `taraflow-asset-relations.md` corrected. | MUST |
| FR-S7 | Component import: `mitigates` edges carried like the other hazard edges (`component-update.ts`, `update-inventory.ts`). | MUST |
| FR-S8 | Report: per safety function the mitigated hazards, SF-ID, implementing assets, interfaces and SRSL. | SHOULD |
| FR-S9 | Asset graph: safety function marker, tooltip and legend (M8, §4); filter "safety functions only" (SHOULD). | MUST |
| FR-S10 | `AssetReference.safetyFunction` / `servesSafetyFunctionIds` filled by the app layer (M3, M3b, §4a). | MUST |
| FR-S11 | Threat generation: derived safety context for linked elements (catalogue context match), priority tier, threat → safety function trace (§4a); golden test on a model with a safety function, its devices and its configuration data — the STRIDE sets stay unchanged. | MUST |
| FR-S12 | Hazard import: `mitigates` proposals from the `safetyFunction` column (S7 (b)). | SHOULD |
| FR-S13 | A2A rule `function → physical: implemented_by` (S8). | MUST |
| NFR-S1 | `mitigates` is optional and additive (rule 5): a file without it has the same content hash. | MUST |
| NFR-S2 | i18n en/de for all text; no feature-to-feature import (hazards ↔ compliance via `app` / `shared`). | MUST |

## 7. Steps (one commit each, each works on its own)

1. `MitigatesRelation`, guard, service, validator rule M6 — with unit tests. No result change.
2. Graph: marker, legend, connect dialog — component tests. No result change.
3. Resolver source `"barrier"` (M4) — results change only where `mitigates` edges exist.
4. EN 50742 scope from M2 with the S6 fallback — golden test on a model built for the test
   (safety function as cause vs. as barrier); release note.
5. `isSafetyFunction` retirement — inside the one retirement commit of 0.21 (FR-S6).
6. Graph marker and filter (FR-S9) — no result change.
7. `AssetReference` context (FR-S10) and threat generation (FR-S11) — results change;
   golden test, results dump before / after, release note.
8. A2A rule (FR-S13) and import proposals (FR-S12).
9. Component import (FR-S7), report (FR-S8).
10. SmokeDetector / a TARAflow_Examples machine: one safety function with `mitigates`,
    `implemented_by` and its configuration data (`configures`) as reference; results dump
    before / after.

## 8. Relation to other plans

- **Asset tab grouped by system** (`doc/design/Open/Assets/asset-tab-system-grouping-design.md`):
  a safety function implemented by light curtain, safety PLC and contactor is in several
  systems (R2) → shown as *shared* (G3 (a)). `mitigates` is no grouping input.
- **Shared system of cause and barrier** (open point 5 of `doc/reference/taraflow-safety-model.md`):
  the first independence check that needs no new data — the `mitigates` edge and the
  existing `implemented_by` / `controlled_by` edges suffice. Not in 0.21.
- **Phase 6 independence analysis:** builds on the `mitigates` edge (M7) instead of a
  separate `HazardBarrier`; its §4 is updated when Phase 6 is planned.
- **Safety–feasibility coupling** (`safety-feasibility-coupling-design.md`): unchanged —
  the barrier is the evidence option C points to.

## 9. Compatibility with older releases

Checked in 0.20.3 (2026-12-04): an older release keeps an unknown hazard edge type in the
file (`repair-hazard-asset-refs.ts` passes it through), but misreads it elsewhere —
`update-inventory.ts` takes `r.to` of every edge that is not `contributes_to` as an asset
(for `mitigates` that is the hazard id, which matches no asset — the safety function's
hazard link is silently missing from the component update), and `asset-deletion.ts` removes only
`contributes_to` / `endangers` edges, so a `mitigates` edge of a deleted asset stays behind
dangling. Therefore `mitigates` shares the **schema fence** of the 0.21 retirements: an
older release refuses a 0.21 file instead of mishandling it.

## 10. Implementation status

**Step 1 — the edge (0.21 patch 04, cut line row 1, after the fence of patch 02):**

- `MitigatesRelation` (`shared/models/hazard-types.ts`: `from` asset, `to` hazard, optional
  `role` preventive / mitigative, `rationale`, `provenance` — S4 (a)), guard `isMitigates`,
  and the endpoint helpers `hazardRelationAssetId` / `hazardRelationHazardId` — the one way
  to read the ends of any hazard edge.
- `hazard-relation-service.ts`: `addMitigates` (idempotent, optional attributes only when
  given — rule 5), `updateMitigates`, `removeMitigates`, `mitigatesFindings`;
  `referencedAssetIds` takes the barrier. Barrier groups (`eligible-assets-service.ts`
  `HAZARD_BARRIER_GROUPS`): function, physical and infrastructure — S5 leaves open whether
  a guard is a physical or an infrastructure asset, so both are accepted until settled.
- Validator: `barrierGroup` (error), `causeAndBarrier` (M6, warning, names the asset),
  `danglingMitigates` (error); texts en + de.
- The places of §9 that would misread the edge in 0.21 itself, now read through the
  endpoint helpers: asset deletion (count and cascade), hazard deletion (cascade and the
  warning list), component update (orphaned hazard links, inventory), the asset graph of
  some pages and its "has hazard edges" check; `build-asset-graph.ts` skips `mitigates`
  until step 2 draws it. Places that only look at causes or targets (hazard table, dialog,
  bridge, re-import, EN 50742 view, safety links) ignore the new type on purpose — steps 3
  and 4 give it its effect.
- Tests: `mitigates-relation.test.ts` — guards and ends, CRUD, validation, the cascades,
  the page graph, and a source scan that fails on the misreading "not contributes_to, so
  `to`" anywhere in `src/` (it found `asset-graph-view.tsx` as a third place);
  mutation-checked.

**Step 2 — the graph (0.21 patch 54, progress item 31, FR-S5):**

- `build-asset-graph.ts`: edge kind `mitigates` (asset → hazard, id `<asset>-|hz:<hazard>`,
  the role when given); the focus walk crosses it. The same asset as cause and barrier of
  one hazard gives two edges (M6 warns). A barrier alone does not make a hazard "linked"
  (FR-V11e: a cause or a protection target).
- Hazard filters read every edge through the endpoint helpers: `onlyRelevantHazards` keeps
  the barrier of an in-scope hazard, the relation filter counts it as a hazard relation.
- View: its own colour (green) and a bar end marker `ag-bar-barrier` (⊣) instead of an
  arrowhead; the legend names it; the card ("Asset mitigates hazard (barrier)", role,
  rationale).
- Connect: the hazard diamond is a drop target in edit mode. An asset dropped on it offers
  *mitigates (barrier ⊣)* — only for `HAZARD_BARRIER_GROUPS` (now in `shared`, the
  validator's rule), not twice, not for a DFD element anchor (with a notice). *(Patch 54 also
  refused a component's asset; corrected in step 9 — a hazard edge is always the machine's.)* No reverse-direction hint: a hazard has no handle, so the edge cannot be
  dragged the wrong way. Delete on the edge or *Remove barrier* in the card removes it.
  Causes and protection targets stay edited in the Hazard tab.
- Write path: `AssetGraphHazardLinking` (DFD feature) — the app layer
  (`graphHazardLinking`, `use-pinned-tab-handlers.ts`) writes through
  `hazardRelationService.addMitigates` / `removeMitigates` and the Hazard tab's update
  path; only in a safety-relevant project. Not in the asset graph's undo history (that one
  holds asset links only) — noted for the manual test.
- The Hazard tab has no `mitigates` editor yet; the asset graph is the first place to draw
  one. A Bowtie barrier column → 0.22 unless it fits with step 8 (import proposals).
- Results dump: no change (no example has a `mitigates` edge).
- Tests: `build-asset-graph.mitigates.test.ts`, `asset-graph-barrier.test.tsx`,
  `graph-hazard-linking.test.ts`; mutation-checked.

**Step 6 — the safety-function marker and filter (0.21 patch 56, progress item 32, FR-S9, M8):**

- `safetyFunctionMarks` (`asset-graph-query.ts`): function assets with a `mitigates` edge to a
  hazard of the project — the rule of `selectSafetyFunctions`, read from the whole source
  (an out-of-scope hazard still makes its barrier a safety function, as for EN 50742), with
  the mitigated hazards and the SF-IDs (`externalRefs`, S3). Derived, never stored. The app
  layer passes `externalRefs` of registry assets to the graph source.
- Node: a green shield (the colour of the barrier edge) at the lower left, its tooltip
  "Safety function SF-01 — mitigates: HZ-01 Crushing"; a legend line when one exists.
- Filter "Safety functions only" (offered only with a safety function): `onlySafetyFunctions`
  keeps the safety functions, the assets implementing them (M3), the data they depend on
  (M3b), the hazards they mitigate and — so the bowtie stays readable — those hazards'
  protection targets; one hop, as the threat context. Applied after the page filter,
  before the relation filter; in both views.
- Not here (→ 0.22 unless it fits with steps 8 / 9, roadmap §3.3): the marker in the asset
  table and the DFD asset panel (M8), the S11 finding.
- Results dump: no change (no example has a `mitigates` edge).
- Tests: `safety-function-marks.test.ts`, `asset-graph-safety-function.test.tsx`;
  mutation-checked.

**Step 3 — the resolver source "barrier" (0.21 patch 38, progress item 20, FR-S2):**

- `buildAssetHazardLinks` projects `mitigates` as a third role (`AssetHazardSummary.mitigates`,
  role `"barrier"`, the mitigated hazard's worst `endangers` severity) and
  `barrierSeverity`; `worstSeverity` includes it.
- `resolveAssetPhysicalImpact`: source `"barrier"` — only for a **function** asset (M2; a
  physical or infrastructure guard is a barrier but takes no rating, S5); worst-of with
  cause and annotation, ties cause → barrier → annotation; `conflict` when an annotation
  meets either hazard side; manual wins.
- `commitHazardSafety` stores it as `physicalImpactSource: "hazard"` — no new stored value —
  with the barrier in the rationale. **Decision (for review):** a barrier alone is
  *indirect* — its loss harms only when the cause acts too — so the Safety Override (→
  CRITICAL) is reached only through a direct cause at the same level; a safety function
  rated `fatal` gets HIGH+. Removing the edge reverts the asset to the annotation pipeline.
- Double-modelling warning counts the barrier role; asset table: source "derived from the
  hazard it mitigates", hazard column lists the mitigated hazards (⊣ chip); asset dialog
  shows the rationale of a hazard-chain value (FR-S2 provenance).
- Effect: EN 50742 still takes every asset with a physical impact (step 4 narrows it to
  M2) — a safety function with a `mitigates` edge now has one, so it enters the view
  without being modelled as a cause. Results dump: no example has a `mitigates` edge yet
  (step 10) — no change.
- Test: `safety-function-barrier-source.test.ts` on the robot arm of the safety model
  reference §5 (projection, resolver, commit, revert), mutation-checked.

**Step 4 — the EN 50742 scope from the safety functions (0.21 patch 39, progress item 21, FR-S3):**

- `selectSafetyFunctions` (`src/app/utils/safety-functions.ts`) is the one place:
  function assets with a `mitigates` edge to a hazard of the project (M2); an edge to an
  unknown hazard and a guard of another asset group count for nothing. Used by
  `build-en50742-view.ts` (safety functions, path anchors, the risks' safety-function ids)
  and `compliance-report.ts` (path relevance, isolation / SRSL0) — path search and SRSL
  unchanged (M5).
- S6 fallback, per project: without a safety function of M2 the assets with a physical
  impact, as before; `En50742View.safetyFunctionSource` / `SrslSummary.safetyFunctionSource`
  = `"physicalImpact"`, and the compliance tab shows the warning above the SRSL table
  (`compliance-srsl-fallback`). One function asset mitigating a hazard of the project
  switches it: a cause with a physical impact then drops out. A `mitigates` edge that makes
  no safety function — dangling, or from a physical guard only — does **not** switch
  (patch 41, review of patch 39: patch 39 switched on any edge and left the scope silently
  empty); the fallback stays, `ignoredMitigates` is set and the tab shows a warning of its
  own. Edges are read with `isMitigates`. Removing the fallback: R-15 (0.22, before the RC).
- `hazards.unlinked` (row "hazards linked") still asks for a `contributes_to` input: a
  hazard needs a cause; a barrier does not replace it — unchanged.
- Texts: "no safety function" names the `mitigates` edge (row reason, empty SRSL table,
  scope unknown).
- Not yet: the quick action "Convert to `mitigates`" (S6, SHOULD) → 0.22. The report notice
  of the fallback came with step 9 (patch 58).
- Results dump: no change — no example has a `mitigates` edge, every example is in the
  fallback (step 10 adds the reference machine).
- Test: `en50742-safety-function-scope.golden.test.ts` — a model built for the test
  (barrier vs. cause vs. guard only vs. dangling only) and the compliance-report path relevance on a
  fixture; mutation-checked (fallback always, group check, hazard check).

**Step 7 — the safety-function context in threat generation (0.21 patch 42, progress item 22, FR-S10 / FR-S11):**

- FR-S10, app layer: `buildAssetDataReference` takes the asset relations and marks
  `AssetReference.safetyFunction` (`mitigatedHazardIds`, `severity` = barrier severity, M4)
  on a function asset that mitigates a hazard of the project, and `servesSafetyFunctionIds`
  on the assets serving one — M3: the target of `implemented_by` / the source of
  `implements`; M3b: data that `configures` it or is `required_by` it. One hop, no closure;
  no S6 fallback (that one is the EN 50742 scope's). Derived, never stored. A dangling
  `mitigates` edge is dropped in `buildAssetHazardLinks` (no barrier, no raw id in the
  hazard column).
- S10 — no STRIDE change: the generators' category sets are untouched; the golden test
  compares them with and without the barrier, per element and per interaction.
- Context match (FR-S11): `MatchScope.safetyContext`. A template asking for
  `safetyFunction` matches a flow without its own value as an **assumption** (FX-7, ranked
  below a fact): per element T-010 / D-005, per interaction (receiver) T-007 / D-004. S11
  (a): a value set on the flow wins in both directions, `none` included. **Decision (for
  review):** a flow has the context when the flow itself **or the element it delivers to**
  is linked to a safety function or an asset serving one — in both methods
  (`safetyFunctionsOfFlow`); commands and parameters into a safety function's element can
  defeat it, the direction of the EN 50742 path search. The assumed kind is "any" — the
  model does not say which kind of safety function it is, so every `safetyFunction`
  template may match (worst case).
- Priority: `getThreatPriority` puts a threat on an asset serving a safety function in the
  safety tier when the served function's severity is irreversible or worse. **Decision
  (for review):** the served function's severity, not always "irreversible" as §4a says —
  an asset serving a minor-severity safety function would otherwise rank above the safety
  function itself.
- Trace: `threatSafetyFunctionIds` (derived from the threat's linked assets); the threat
  dialog shows "Can defeat safety function: …" (`threat-safety-functions`). The report
  chain (FR-S8) follows with step 9.
- Not in this step: the S11 finding "linked to a safety function, but marked not
  safety-relevant" (hand-set `none` vs. derived context) → with step 6 (graph marker) or
  0.22; the element marks `safetyRelevant` on interfaces / boundaries are not read by the
  context yet.
- Found: T-010 / T-007 list `overspeed_protection` and `fire_suppression`, which the flow's
  `safetyFunction` enum does not have; `limit_switch`, `fire_gas` and `motor_protection`
  match no template → progress item 50.
- Results dump: no change — no example has a `mitigates` edge (step 10).
- Test: `safety-function-context.golden.test.ts` — a machine with a safety function, its
  implementing process and its configuration data; mutation-checked (assumption, `none`,
  priority, `implemented_by`, `configures`, the flow's target, dangling edge).

**Step 7 follow-up — the undecided slot (0.21 patch 43, review of patch 42):** the most
important flow of a machine — the cable from the light curtain into the safety PLC — has
both assumptions: it leaves an enclosure with its location unset (R-4, field cable) and
delivers to a safety function's element (safety context). Two sibling templates then tie on
facts, each matched only through an assumption: T-009 (cable) / T-010 (safety signal), D-004
/ D-005 (per interaction T-006 / T-007, D-003 / D-004). Before: D went to the cable template
(more assumptions), T to the cable template (catalogue order) — the safety integrity measure
M-T-011 (cr-3.1) and V-T-007 were lost on exactly that flow. Now `slotWinner`
(`threat-catalog-service.ts`): among templates that tie with the first on facts and each
needed an assumption — the model leaves them undecided — a `safetyFunction` template wins
(the weightier consequence) and the winner proposes the measures of the other undecided
templates too. Ties on facts alone stay as before (catalogue order, siblings not merged,
item 49); a fact still beats an assumption (a location set to `field_cable` makes T-009 win
alone). Results dump: no change (no example has such a slot). Test: two more cases in
`safety-function-context.golden.test.ts` (both methods), mutation-checked.

**Step 7 follow-up 2 — safety measures never lost to a sibling (0.21 patch 44, review of
patch 43):** patch 43 tied the safety rule to "undecided" (both templates matched only
through assumptions), so who modelled more precisely lost the safety measure: with the
location set, T-009 won on a fact and M-T-011 was gone; with location and
`safetyFunction: emergency_stop` both set, the tie on facts went to T-009 by catalogue order.
The reasoning ("suppressing or forging a safety signal is the weightier consequence") holds
whether the value is set or assumed. Now `slotWinner` has one rule: when a
`safetyFunction` template (T-010 / D-005, per interaction T-007 / D-004) matches — fact or
assumption — the slot's winner proposes its measures; when it ties with the first on facts,
it wins and proposes the measures of the templates it ties with. The general "undecided"
merge of patch 43 is dropped: with this rule it had no case left in the catalogue (and no
test could tell it apart). Every other tie stays as before; a fact still ranks above an
assumption for the choice of the template. Results dump: no change — the examples' safety
flows say `fire_gas`, which no `safetyFunction` template lists (item 50); the guard fixture
SmokeDetector (`emergency_stop` and `field_cable` on DF-27 / DF-19) changes as intended —
T-010 / T-007 with the cable or bus measures — pinned hash updated, version stays 2. Test: the two
assertions of patch 43 reversed (location set: T-009 with M-T-011; both set: T-010 with the
cable measures) and a non-safety tie that merges nothing; mutation-checked.

**Step 8 — `implemented_by` to physical devices and the import proposals (0.21 patch 57,
progress item 33, FR-S13 / FR-S12):**

- A2A rule (S8 (b), `shared/models/asset-a2a-rules.ts`): `function → physical:
  implemented_by` — the input and output devices of a safety function (light curtain, door
  switch, contactor, e-stop button). One direction only: a physical asset executes nothing,
  so there is no `implements` from Physical and no mirror pair; `enables` / `triggers`
  (Physical → Function) stay for a passive precondition. Not KERN. The safety context of
  step 7 already follows `implemented_by` to a target of any group
  (`buildAssetDataReference`), so a device linked this way serves the safety function from
  now on; `systemGroupsOf` is unaffected (its target must be a system). Results change only
  where the new edge is drawn — no example has one (step 10).
- Import proposals (S7 (b)): `proposeBarriersFromImport` (`features/hazards`) reads the
  imported cell `importMeta.safetyFunction` of every hazard and matches it — the whole cell
  first (a name may contain a separator), then its parts split on `, ; / newline` — against
  the function assets: SF-ID (externalRefs, S3) before display id before name, case and
  spaces ignored. A part written as "ID: name", "ID – name" or "ID - name" (a common format
  of safety analyses — review of patch 57, patch 61) is tried with the part before the
  separator as SF-ID / display id, else the rest as a name; the id wins when both match
  different assets. A hyphen splits only with spaces around it ("SF-01", "Not-Halt"), and
  only parts are read this way — on the whole cell "SF-01: A; SF-02: B" would lose B. An existing `mitigates` edge is not proposed again; a token fitting several
  assets is offered unchecked ("fits several assets"); a name no function asset carries is
  listed, never created (S7 (c) rejected). The app layer builds the candidates
  (`app/utils/barrier-candidates.ts`) from the asset registry and hands them to the Hazard
  tab — the hazards feature reads no assets.
- Hazard tab: a notice above the table while there is something to decide ("4 barrier
  proposals from the imported column “Safety function”", or only the unmatched count);
  *Review* opens the dialog with one check box per proposal, *Create n barriers* writes the
  checked ones through `hazardRelationService.addMitigates` with `provenance: "derived"`
  (proposed by the tool, confirmed by the analyst). *Not now* hides the notice for this set
  until it changes (a new import, a new function asset, a declined proposal stays) — for the
  session, nothing is stored. It serves existing projects as well (S6): every project whose
  hazards came with the column gets the notice, not only a fresh import.
- Not in this step: a `mitigates` editor in the Hazard tab / a Bowtie barrier column (stays
  0.22 — it is an editor, not an import); FR-S4's info "safety function implemented by no
  asset" (0.22 — needs an info severity in the hazard findings and the distinction implementer
  vs. data; with this step's rule it would no longer fire wrongly for devices).
- Results dump: no change.
- Tests: `asset-a2a-rules.test.ts` (the pair, one direction, not KERN, no mirror),
  `barrier-import-proposals.test.ts` (match order, split, ambiguous, existing edge, cause is
  no barrier, unmatched), `barrier-candidates.test.ts`, `hazard-tab.barrier-proposals.test.tsx`
  (notice, preselection, nothing before confirmation, provenance, *Not now* until the set
  changes, unmatched only); mutation-checked.

**Step 9 — component import and report (0.21 patch 58, progress item 34, FR-S7 / FR-S8):**

- Component import (FR-S7): already carried since step 1 — the update inventory
  (`hazardLink`), the purge of a removed asset and the commit lines read every hazard edge
  through `hazardRelationAssetId` / `hazardRelationHazardId`. Hazards never cross into a
  component (snapshot rule), so a `mitigates` edge from a component's asset is the machine's
  decision, like `endangers`: kept while the asset stays, dropped with it ("unlink"). New: the
  commit line says *"hazard … loses its barrier …"* for a `mitigates` edge instead of the
  generic link. Tests pin both cases.
- Correction of step 2: the asset graph refused a component's asset as a barrier and locked
  its barrier edge ("belongs to the component"). That contradicted the rule above — the hazard
  is the machine's, the component's TARA has no hazards — and the Hazard tab's import
  proposals (step 8) could create exactly that edge. Now a component's function / physical
  asset can be dropped on a hazard and its barrier removed; its A2A links stay locked.
- Report (FR-S8): the table "SRSL per safety function" of the EN 50742 A part gets the
  columns *Safety function (SF-IDs) · Mitigates · Implemented by · Highest SRSL · Interfaces
  on the path*. `buildEn50742View` derives per safety function its SF-IDs (externalRefs), the
  hazards of the project it mitigates (external id + label) and its implementers (target of
  `implemented_by`, source of `implements` — physical devices since step 8; data that
  `configures` it is not an implementer); `srslSummary` and the report's `DocSrslSummary`
  carry them; every format (also the CLI report) renders the table.
- Fallback notice (step 4 follow-up): in the S6 fallback the report says "No function asset
  of this model mitigates a hazard yet — the safety functions are derived from the physical
  impact of the assets (transitional rule)…"; the table's intro no longer calls a safety
  function "an asset with a physical impact".
- Not in this step: the Compliance tab's SRSL header keeps its columns (the report is the
  deliverable); the quick action "Convert to `mitigates`" and FR-S4 → 0.22.
- Results dump: one intended, additive change — ESE `SmokeDetector-LaserCell-EN50742A`
  (fallback, its two function assets implemented by the system `SY-001`): the SRSL summary
  of `compliance.en-50742-a` now carries `implementedBy` for them; SRSL, interfaces and
  every other result unchanged. The other 17 examples SAME. In the fallback the implementers
  are still named — they are modelled facts; mitigated hazards are not (there are none).
- Tests: `en50742-safety-function-scope.golden.test.ts` (chain: SF-IDs, mitigated hazards of
  the project only, implementers in both directions, not data, not another function's; the
  fallback names no mitigated hazard), `compliance-report.test.ts` (SmokeDetector with a safety
  function, a siren and the system; fallback flag), `compliance-matrix-chapter.test.ts`
  (columns, fallback paragraph), `component-update.test.ts` (barrier dropped / kept),
  `asset-graph-barrier.test.tsx` (component's asset); mutation-checked.

**Step 10 — the reference example (0.21 patch 60, progress item 35):**

- `TARAflow_Examples/en50742/EN50742-A-SafetyZone.tara.json` (user decision 2026-12-11, its own
  patch in the examples repository): the function asset FU-001 E-Stop becomes the reference
  safety function — SF-ID `SF-01` (ISO 13850), `mitigates` the new hazard HZ-01 "Crushing by
  the moving axis" (mechanical, in scope; cause: the system SY-001 `contributes_to`; it
  `endangers` the new human asset HU-001 Operator, irreversible major), `implemented_by` the
  system SY-001 and the new physical asset PH-001 E-stop button (S8; anchored
  `controlled_by` SY-001), configured by DA-001 Config Data (`configures`, M3b), executed by
  the process P-1 (element link). The stored physical impacts were stamped through the app's
  commit chain (`commitProjectSafety`), as a save would.
- The file was tagged `EN 50742 B` (left from a manual test, its name and description say
  Approach A) — corrected to `EN 50742 A`. Two other leftovers are reported, not changed: the
  won't-justification "zzzzzzzzzzzzzz" of one risk and the rationale "fffffff" of DA-001's
  safety annotation on DF-3.
- Results dump before / after (this file only, the other examples unchanged): the scope
  leaves the S6 fallback (`safetyFunctionSource: mitigates`); the SRSL summary names E-Stop
  with SF-01, HZ-01, both implementers and the interface USB; the compliance part is
  `en-50742-a` instead of `-b` (tag); threat generation: the flow "write config data"
  (DF-13, configuration data of the safety function) gets the safety-function templates
  T-010 / D-005 with M-T-011 / M-D-007 / M-D-008, the threats of P-1 and its flows link the
  safety function, one more threat (P-1 information disclosure, the function asset's
  confidentiality goal). SRSL stays "not rated" until the stored threats are regenerated and
  the risks synced — done with the release's "examples saved again" (item 45).
- README of the examples: the `en50742/` folder in the overview and its own section.

