# TARAflow — Safety functions as barriers (`mitigates`)

**Status:** draft v0.1 · 2026-12-03 · planned for 0.21 · idea and model Juergen (2026-12-03):
`contributes_to` is the cause side, a safety function prevents the hazard; a safety PLC
holds safety functions that relate to hazard items · the open decisions in §5 must be
settled before any code.

---

## 1. Goal

EN 50742 protects **safety functions** against corruption. The chain an auditor expects is

> hazard → safety function (SF-ID, PLr) → assets implementing it → interfaces → threats → SRSL

TARAflow cannot show this chain today: a safety function is no object of the model, it is
inferred from a value. This plan makes the safety function a **barrier** against a hazard
item, so the EN 50742 scope is taken from the safety analysis instead of being guessed.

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

## 4. Graph view

- Every edge already has an arrowhead (`ag-arrow` / `ag-arrow-hazard`,
  `asset-graph-view.tsx`). The direction of `contributes_to` and `endangers` is drawn.
- **`mitigates` gets its own end marker: a bar (⊣, "inhibits")** instead of an arrowhead,
  and its own colour, so cause (dashed arrow) and barrier (bar) differ at a glance. The
  legend names all three hazard edges.
- The asset graph connect dialog offers `mitigates` for function → hazard (and the
  groups of S5); the reverse-direction hint (FR-E12) works as for the other edges.

## 5. Open decisions

| ID | Question | Options | Recommendation |
|---|---|---|---|
| S1 | Representation | (a) hazard edge `mitigates` (M1); (b) a `HazardBarrier` object (Phase 6); (c) keep the flag `isSafetyFunction` and make it work | (a) — an edge carries the relation to the hazard, which the flag cannot; (b) is the same with an extra object and a second id space. |
| S2 | `isSafetyFunction` | (a) retire in the 0.21 batch; (b) keep as a derived, read-only display of M2 | (a) — roadmap rule 4: after 0.21 no snapshot field is retired before 1.0. Drop step: a `true` value without a `mitigates` edge is kept as text in the notes ("Retired in 0.21: marked as safety function — link the hazard it mitigates"), as R-5 decides for D2. No edge is created automatically: which hazard it mitigates is not known. |
| S3 | SF-ID (`externalRefs`) | (a) stays on the asset (documentation → report); (b) moves onto the `mitigates` edge | (a) — the ID belongs to the safety function, not to one of its hazards. |
| S4 | Attributes of `mitigates` in 0.21 | (a) `role` (preventive / mitigative), `rationale`, `provenance`; (b) also `achievedPL` / `requiredPL` | (a). PL fields are additive (rule 5, until 0.25) and come with Phase 6; `requiredPL` stays on `endangers` as Phase 6 plans. |
| S5 | Source groups of `mitigates` | (a) function only; (b) function and physical (guard, fence — `isPhysicalBarrier`); (c) also process (administrative measure) | (b). Only function assets are safety functions for EN 50742 (M2); a physical guard is a barrier but no safety function to protect against cyber attacks. |
| S6 | Existing projects with safety functions modelled as `contributes_to` | (a) clean switch of M5, release note; (b) fallback: a project without any `mitigates` edge keeps today's rule, with a warning "safety functions derived from physical impact — link the hazards they mitigate", fallback removed before the RC; (c) automatic conversion | (b) — (a) makes the SRSL of every existing EN 50742 project disappear on the next regeneration; (c) guesses. A quick action "Convert to `mitigates`" on the M6 warning (SHOULD). |
| S7 | Hazard importer | (a) unchanged; (b) imports safety functions (SF-ID, mitigated hazards) from the safety analysis sheet | (a) in 0.21; (b) with the safety profiles (R-7). |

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
| NFR-S1 | `mitigates` is optional and additive (rule 5): a file without it has the same content hash. | MUST |
| NFR-S2 | i18n en/de for all text; no feature-to-feature import (hazards ↔ compliance via `app` / `shared`). | MUST |

## 7. Steps (one commit each, each works on its own)

1. `MitigatesRelation`, guard, service, validator rule M6 — with unit tests. No result change.
2. Graph: marker, legend, connect dialog — component tests. No result change.
3. Resolver source `"barrier"` (M4) — results change only where `mitigates` edges exist.
4. EN 50742 scope from M2 with the S6 fallback — golden test on a model built for the test
   (safety function as cause vs. as barrier); release note.
5. `isSafetyFunction` retirement — inside the one retirement commit of 0.21 (FR-S6).
6. Component import (FR-S7), report (FR-S8).
7. SmokeDetector / a TARAflow_Examples machine: one safety function with `mitigates` and
   `implemented_by` as reference; results dump before / after.

## 8. Relation to other plans

- **Asset tab grouped by system** (`doc/design/Open/Assets/asset-tab-system-grouping-design.md`):
  a safety function implemented by light curtain, safety PLC and contactor is in several
  systems (R2) → shown as *shared* (G3 (a)). `mitigates` is no grouping input.
- **Phase 6 independence analysis:** builds on the `mitigates` edge (M7) instead of a
  separate `HazardBarrier`; its §4 is updated when Phase 6 is planned.
- **Safety–feasibility coupling** (`safety-feasibility-coupling-design.md`): unchanged —
  the barrier is the evidence option C points to.
