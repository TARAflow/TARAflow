# TARAflow — DFD graph builder without side effects

**Status:** v0.5 · 2026-12-05 · implemented (patches 14, 15, 20, §7) · v0.5: the PB fallback in every build (item 46) · v0.4: the property-only save keeps the graph current (review of patch 14) · v0.3: v0.2: decided (user 2026-12-05: G4 and G7 yes; review of patch 12: C7 split) · v0.1: proposed · 0.21,
cut line row 1, progress item 8 (`release-0-21-progress.md`); retirement plan §5 A2
**Code baseline:** `feature/0.21-threat-results` at `cecf0202`

---

## 1. Problem

`DefaultDFDGraphBuilder` (`features/dfd/services/dfd-graph-builder.ts`) builds the analysis
graph and, on the way, **writes derived values into the objects it was given**:

| Step | Writes | Into |
|---|---|---|
| `deriveExposureLevels` | `exposureLevel`, `exposureLevelSource` ("derived" / removed when stale) | Interface `properties` (from TB, then chip boundary, then physical boundary); DataFlow `properties` (crossing flows; `conn.properties = {}` when absent) |
| `deriveTransducerLocations` | `location`, `locationProvenance` ("derived") | Sensor / Actuator `properties` (physical-boundary containment) |

Whether such a write reaches the file depends on who called the builder and with which
objects — nothing says so:

- **single page:** the analysis view hands over the stored records themselves → the writes
  land in the project state and are saved;
- **leveled DFD:** elements are the stored records; connections are copies
  `{ ...record, from, to }` that **share** the `properties` object — so a write reaches the
  record, except where the flow had no `properties` yet (`conn.properties = {}` lands on the
  copy and is lost);
- **component snapshots:** the root cause of the snapshot corruption the AVE found in patch 82
  (a write into a stored snapshot under its hash) — today guarded by copies
  (`insert-component.ts` `structuredClone`) and by deep-freezing snapshots in development and
  tests (`snapshot-freeze.ts`).

## 2. Callers (verified at `cecf0202`)

`buildDfdGraph` (`build-dfd-graph.ts`), `resolveDfdGraph` (`resolve-dfd-graph.ts`, builds when the graph is missing) and `deriveExposureLevels` are called from:

| # | Caller | Purpose | Writes reach the state today? | Wanted |
|---|---|---|---|---|
| C1 | `dfd-service.ts` save from XML (≈ l. 570, full rebuild) | DFD save | yes (records) | yes — the save |
| C2 | `dfd-service.ts` save from XML, property-only branch (`deriveExposureLevels` on the old graph) | DFD save | yes | yes |
| C3 | `dfd-service.ts` second save path (≈ l. 741 / 744) | DFD save | yes | yes |
| C4 | `dfd-service.ts` init (≈ l. 244) | first graph of a project | yes | yes |
| C5 | `dfd-finalize.ts` `finalizeDfd` | DFD edits outside the editor (asset purge, …) | yes | yes |
| C6 | `project-commit.ts` `ensureProjectGraph` | graph on load | yes — silently, into the loaded state | yes, explicitly (G4) |
| C7a | `dfd-update-patch.ts` `buildDfdUpdate` → `resolveDfdGraph` (when the update and the project carry no graph) | merges a DFD update into the project, which is saved | yes | yes — the result is saved (review of patch 12) |
| C7b | `use-pinned-tab-handlers.ts` asset purge → `resolveDfdGraph`, then `updateProject` | asset deletion | yes (when the purged DFD has no graph) | yes — saved (review of patch 12) |
| C7c | `use-dfd-derived-data.ts` → `resolveDfdGraph` | the graph for the UI | yes — into the React state, without a new reference | no |
| C8 | `compliance-report.ts` | report | yes — into the project it reports on | no |
| C9 | `dfd-service.ts` validate-only (≈ l. 877) | validation | yes | no |
| C10 | `insert-component.ts` `shellBoundaryIds` | geometry of a component | no (copies) | no — copies unnecessary |
| C11 | `leveled/page-geometry.ts` | per-page geometry facts | into parsed page cells (thrown away) | no |

## 3. Decisions (recommended)

| ID | Decision | How to verify |
|---|---|---|
| G1 | **The builder is pure.** `build()` and the derivations never write into their input. The derivations return a `DerivedDfdProperties` value: per element / connection id the patch of the derived keys (`exposureLevel`, `exposureLevelSource`, `location`, `locationProvenance`; `undefined` = remove the key). | Test: `build()` on deep-frozen elements and connections (single page and leveled) does not throw and returns the same graph as before. |
| G2 | **The graph carries the derived values**: `elementsById` / `connectionsById` hold copies with the patch applied — every consumer of the graph (threat generation through the reference graph, EN 50742 view, validation) sees what it sees today. | Characterization (G6): graph maps equal before / after. |
| G3 | **Applied to the records only where the DFD is saved** (C1 – C5, C7a, C7b): `applyDerivedProperties(elements, connections, derived)` — copy-on-write, a record is replaced only when a value changes, the same arrays when nothing changes. | Characterization (G6): persisted elements / connections byte-identical. |
| G4 | **On load (C6) explicitly** (user 2026-12-05: yes — stored derived values are read, e.g. by the EL badge of the DFD export; without G4 a value of an older derivation rule would stay in the file until the DFD is touched): `ensureProjectGraph` applies the patch and returns the project with the new records — as today, but visible. A derivation that changes in a release (e.g. 0.20 patch 79, chip-boundary EL) keeps reaching the file at the next save, as today. Dirty marking unchanged (the function already returns a new project). | Test: a project with a stale derived EL gets the current value from `ensureProjectGraph`; the input project object is untouched. |
| G5 | **Everywhere else no write** (C7c, C8 – C11): the graph for the UI, report, validation, component geometry, page geometry; the `structuredClone` in `insert-component.ts` goes. | Test per caller: inputs deep-frozen, no throw; `snapshot-freeze` stays as the guard. |
| G6 | **Regression net first** (characterization, before the change): save, init, finalize, load, the DFD update merge (C7a) and the asset purge (C7b) of every example project (single page and leveled) and the test fixtures; dump the persisted `dfd.elements` / `dfd.connections` and the graph maps; compare byte for byte after the change; mutation check (an applier that drops the patch must fail). | Dump identical; the one known difference is G7. |
| G7 | **Leveled flow without `properties`**: today its derived EL is lost (written onto the copy); with G3 it is applied by id and saved. A bug fix, not kept for compatibility (user 2026-12-05). The copy in the graph had the value already, so threat and risk results do not change — only the file and readers of the records (e.g. the EL badge of the DFD export, `dfd-badge-legend.ts`) get it. | Characterization lists exactly these flows (if any example has one); release note when it does. |

**UI after the change** (review of patch 12): today the builder writes into objects of the
React state without a new reference; after G3 a changed record is replaced. That suits the
memo class of bugs TARAflow met twice, but a UI place may have been current only by the
mutation. G6 checks the file, not the UI — so a manual check after step 2: an interface shows
the new derived EL after its trust boundary's EL is changed (and a crossing flow too).

## 4. Effect on the snapshot hash (retirement plan §5 A2)

The component snapshot is built from the migrated file without building the graph
(`component-source.ts` → `parseAndRepair`), and the saved records stay identical (G6) — so this
change does not alter snapshot content. Only G7 can add a derived EL to a leveled component's
flow at its next save — the same as any edit. If G6 confirms it, item A2 of the retirement plan
moves to §5 B (not hash-relevant); the re-base waits only for A3.

## 5. Steps

1. Characterization dump and tests on today's code (G6) — committed with step 2 as the net.
2. Builder pure + `DerivedDfdProperties` + `applyDerivedProperties`; callers C1 – C6 apply,
   C7 – C11 do not; `structuredClone` in C10 removed; tests G1, G4, G5; dump compared.
3. Docs: this design → status, retirement plan §5, progress checklist item 8.

## 6. Status

| Step | Patch | State |
|---|---|---|
| design | 12 | done |
| design v0.2: C7 split, G4 / G7 decided | 13 | done |
| characterization + pure builder + callers | 14 | done |
| property-only save: test + release note | 15 | delivered |

## 7. Implementation (patch 14)

- `dfd-graph-builder.ts`: `deriveExposureLevels` and `deriveTransducerLocations` return patches
  (`DerivedDfdProperties`); a small `Derivation` lets each step read what the earlier ones derived,
  as they read the records they wrote into before; `buildWithDerived` returns the graph — its
  `elementsById` / `connectionsById` hold copies with the patches — and the patches;
  `applyDerivedProperties` applies them copy-on-write.
- `build-dfd-graph.ts`: `buildDfdGraphWithRecords` (graph, records with the derived values, the
  analysis view with them, the patches) and `analysisViewWithDerived`.
- Callers: C1 – C5 save the records with the derived values (the property-only branch also
  rebuilds the graph maps from them); C6 `ensureProjectGraph` and C7a / C7b
  (`resolveDfdGraphAndRecords`) apply them; C7c `resolveDfdGraph`, C9 validate-only, C10, C11 write
  nothing; `structuredClone` in C10 removed.
- **Found on the way — validation and compliance read the derived values too.** The validator
  and the compliance evidence (exposure level, EN 50742 isolation) read the records of the analysis
  view / the project after the builder had written into them. Validation now gets the view with
  the derived values (`checkedView`); `prepareProjectCompliance` works on a local view of the
  project with the derived records — the project itself is no longer changed by a report.
- **G6 result:** a dump of 22 projects (every example in `TARAflow_Examples`, the test fixtures;
  single page and leveled) over load, init, save, property-only save, finalize, DFD update merge,
  asset purge, the validation of both saves and the compliance evaluation (IEC 62443-4-2 2019,
  EN 50742 A, isolation, relevance) is **byte-identical** before and after, except the input
  projects of the compliance report, which are no longer changed (G5). No example has a leveled
  flow without properties (G7) — the fixture test covers it. Effect on the snapshot hash: none
  (§4) — retirement plan §5 A2 moves to B.
- **Found, not changed (follow-up):** `build()` derives the interface exposure level without the
  physical boundaries (5 arguments), the property-only save path with them (6). An interface whose
  EL comes only from a physical boundary (no TB, no chip boundary) gets it on a property-only save
  and loses it again at the next full rebuild (the stale-derived rule removes it). Kept identical
  here (G6); fixing it changes results of such interfaces — own patch, progress item 46
  (**done** in patch 20: `build()` passes the physical boundaries too).
- **Manual check (review of patch 12):** after this change, an interface and a crossing flow show
  the new derived EL once their trust boundary's EL is changed (the UI may have been current only
  through the in-place write).

**Property-only save — a behaviour change (review of patch 14, patch 15).** The dump of patch 14
compared the saved records of the property-only branch (C2), not its graph maps. Measured on
`e296c5e2`: that branch kept the previous graph object as it was — its maps pointed at the
records of the previous save (`mergeElementProperties` makes new objects), so a property changed
without a topology change (e.g. `authenticatorStorage`) reached the graph, and threat generation
through the reference graph, only at the next rebuild or reload. Since patch 14 the maps are
rebuilt from the saved records — the graph follows at once. A fix with an effect on results inside
a session; release note in roadmap §3.2; test in `graph-builder-pure.test.ts`.


**Item 46 (patch 20).** `build()` passes the physical boundaries to `deriveExposureLevels`, as the
property-only save always did: an interface whose exposure level comes only from its physical
boundary (no chip boundary EL; on a single page an interface is never a trust-boundary member —
`buildTrustBoundaryMembership` skips interfaces, so the trust-boundary step derives nothing there)
keeps it through a full rebuild. Measured on every example and fixture: no interface changes —
the change shows only in models with such an interface. Test:
`derive-exposure-levels.interfaces.test.ts`.
