# Threat texts independent of the UI language

**Status:** v0.2 · 2026-12-30 · step 5b built (patch 36: the report in its language, the settings field with the rewrite, the new-project default; the documentation of patch 35 caught up) · step 5a review built (patch 35, review of c130659a: per field, drift dialog, findings, attack-tree selection, one auto-save error) · step 5a built (patch 34: the display in the UI language — threat and risk tables, dialogs, matrices, search) · step 4c built (patch 33, review of 3e1638a8: a read-only file opens unsaved; reasons per tab; `templateRef` derived in the audit; unrecognised threats named) · step 4b built (patch 32: the conversion on open, notice, tool reason; examples measured — 2318 referenced, 18 unmatched, none rewritten, so the results dump is unchanged; the examples convert when opened, manual test C) · step 4a built (patch 31: the conversion as a pure function; generic threats, several matches — review of d78d7994) · 2026-12-29 · step 3c built (patch 30: review basis by the English catalogue text, flow ends and trust boundary; detection as a pure module — review of 8c3d1f23) · step 3b built (patch 29) · step 3 built (patch 28) · step 2 built (patch 27) · review of the other instance against 894a889a: the risks' copies
of the texts, imported components (`templateRef` outside the hash, a language-independent review
basis — own step, item 5c), no language without a match, a re-check for threats a 0.21
regenerated, the conversion as a tool reason; the detection tried on the examples (2318 of 2336
not-customised threats matched, all English, all unique; 18 Headlamp interface threats unmatched —
names missing in their stored flow) · v0.1 · 2026-12-29 · design for 0.22 items 5a (L) and 5b (M);
decisions of the user 2026-12-29: project language + translated display, detect and rewrite once
(roadmap §3.3 "carried over from the 0.21 release")

## 1. Problem

A catalogue threat's texts (threat, attack, cause) are resolved once and stored as plain text
in the **language the UI has at that moment**:

| Writer | Where |
|---|---|
| Generation per element | `per-element/element-generator.ts` (`getLocalizedElement*`) |
| Generation per interaction | `per-interaction/interaction-generator.ts` (`getLocalizedInteraction*`, placeholders source / target / flow / boundary) |
| Generic fallback (no template) | `element-generator.ts`: `__generic-<STRIDE>` from `STRIDE_DEFINITIONS` by `i18n.language` |
| "Create threat" from a template | `components/shared/create-threat-dialog.tsx` |
| Repair of unresolved texts on load | `threat-text-repair.ts` |

So a German UI writes German texts into an English project, and the next regeneration by a
colleague with an English UI turns them back — a text diff in git that is no change of the
analysis. The examples were relocalised for 0.21 with a throw-away script.

Two facts shape the solution:

- **A template id is ambiguous.** 52 of the 78 template ids exist in several domains and / or
  both as element and as interaction template (`S-001`: seven times). Interface threats sit in
  the per-interaction tables but use element templates. A stored threat knows only
  `templateId`; its texts cannot be re-resolved from it alone.
- **Threat tables are part of the component snapshot** (`snapshot-builder.ts`). A change of
  stored threats while a component file is read for import changes its content hash, and every
  machine importing it would be told to refresh its stored state (roadmap rule 5).

Two more copies of the texts:

- **Risks** copy threat, attack and cause text at the risk sync (`risk-assessment-types.ts`,
  `risk-sync-service.ts`); a risk whose copy differs from its threat counts as outdated. A
  rewrite of the threats alone would mark every affected risk outdated and leave the risk dialog
  and the report in the old language.
- **Imported components:** the update inventory compares a threat's text to decide whether the
  machine's rating of it goes to review (`threatBasis` in `update-inventory.ts`), and the
  snapshot hash covers every threat field. Once a component team opens and commits with 0.22,
  `templateRef` alone changes the hash ("newer state available" without a change), and a
  language switch would put the ratings to review.

Found on the way: `mergeGeneratedThreat` (`threat-identity.ts`) keeps a customised threat and
attack text but overwrites the **cause** text with the fresh one. The old cause text is kept for
a **customised** threat only — for the others the fresh one is right.

## 2. Decisions (user 2026-12-29)

- **Project language + translated display.** A project has a language (`en` / `de`). Stored
  catalogue texts are always in the project language — the file reads the same whoever
  regenerates, and git diffs show analysis changes only. Where the UI language differs, a
  catalogue text the analyst did not customise is **shown** in the UI language (resolved from
  its template reference); a customised text is always shown as written.
- **Detect and rewrite once.** A new project takes the UI language at creation, changeable in
  the project settings. An existing project (no language yet) gets it detected from its stored
  catalogue texts when it is opened (majority); the catalogue texts not customised are rewritten
  once into that language. Customised texts are never touched. **No match** (e.g. a project with
  a DFD but no threats yet) sets no language — the first generation takes the UI language then
  (review: "none → en" gave a German user English threats).

## 3. Data model (additive, rule 5 — no schema bump)

- `ProjectInfoData.language?: "en" | "de"` — absent = not decided yet (an older file, or no
  threat matched). Written by the conversion (§5), the first generation (UI language) and the
  settings; never as a default by a migration.
- `Threat.templateRef?: { kind: "element" | "interaction"; domain: string }` — next to
  `templateId`, written by the generators and "Create threat". With it a text is resolvable in
  any language; without it (an old threat whose text matched no template, §5) the text stays as
  stored, also on display.
- The interaction placeholders are those of the stored threat (`dataFlow` names, the table's
  trust boundary name), as `threat-text-repair.ts` uses them today.
- Generic fallback threats (`__generic-<STRIDE>`) resolve from `STRIDE_DEFINITIONS` by
  language; they need no `templateRef`.

## 4. One resolver with an explicit language

`threatTextOf(ref, kind, lang, placeholders)` in `threat-catalog-service.ts`, through
`i18n.getFixedT(lang)` — never the global `i18n.language`. The five writers take the
**project language**; the getters without a language go. A guard test fails when a stored
threat text is written from `i18n.t` / `i18n.language` outside the resolver.

## 5. Conversion on open (item 5a)

Runs when a project without `info.language` is opened — **not** in `parseAndRepair`, so reading
a component file for import (`component-source.ts`) builds the same snapshot as before (rule 5;
the snapshot hash test proves it). Like the migration on open it happens before the project is
shown, once:

1. For every catalogue threat that is not customised, find the candidates for its
   `templateId` (kind × domain) and the language whose resolved text equals the stored threat
   and attack text exactly (placeholders as in §3) — `detectThreatTextSources`
   (`threat-text-source.ts`, patch 30, also the basis of 5c). A **generic fallback threat**
   (`__generic-<STRIDE>`) is matched against `STRIDE_DEFINITIONS` in en and de (review of
   d78d7994; `genericThreatText`, shared with the generator); it gets no `templateRef`.
   **Several matches** (decided with the review of d78d7994, patch 31): the source is the
   first in a fixed order — the template's candidates in catalogue order, element before
   interaction, then en before de — so everyone in the team gets the same `templateRef`; the
   threat votes when all matches have the same language (`sourceOfMatches`). Today no
   catalogue text is equal in en and de; the rule is defensive and tested on its own.
2. The project language is `info.language` if set; else the majority of the votes, a tie →
   English; no vote → no language (the first generation sets it).
3. Every matched threat gets its three texts in the project language (the cause from the same
   source) and its `templateRef`. A threat that matched nothing (a text of an older catalogue,
   hand-edited without the flag) keeps its texts and no `templateRef`.
4. **The risks follow in the same step:** a risk's copies of the threat, attack and cause text
   take the rewritten texts — no recalculation, no new `lastModified`, so no risk turns
   outdated. Only a copy equal to the threat's old text follows; a copy already out of sync
   stays (the risk sync shows it, as before).
5. `info.language` is set; the project is saved like after a migration (file dialog: at once; recent list: with the open's write; restored at start: in memory, with the next save). A notice names the
   language and the number of rewritten threats. The audit diff shows the text changes; the
   commit dialog proposes the reason as a **tool change** for Threats and Risks, like a
   regeneration (R-17 catalogue).

Threats without `templateId` (files from before the template trace, e.g. the SmokeDetector test
fixture) cannot be detected: they keep their texts and cast no vote. The commit reason is
category `migration` (a file conversion by the tool, no new analysis), offered — never prefilled
— per tab (review of 3e1638a8): Threats "Threat texts converted into the project language (…)"
only when catalogue texts were really rewritten; General "Project language for the threat
texts: …" when the language was set; Risks never — its copies of the texts are derived in the
audit field register, so the tab shows only the analyst's own changes. `templateRef` is derived
too (like `templateId`): an English project converted lists only the language. A file that
cannot be written (read-only) opens anyway, marked unsaved, with a warning; the conversion is
written with the next successful save. The notice names the threats no source matched (e.g.
18 in Headlamp) — only with a notice, so the re-check on each open stays silent.

**Re-check:** a project with `info.language` whose threats lost their `templateRef` (a colleague
regenerated with 0.21, which drops the unknown field — texts possibly in the wrong language
again) gets steps 1, 3 and 4 again on open, for the threats without `templateRef` only.

The imported component snapshots inside a machine are frozen and not converted; their threats
show their stored text (with `templateRef`, once the component team regenerated with 0.22,
translated like any other).

### 5.1 Components (item 5c, before the conversion)

- The **results dump** (`scripts/results-dump/core.ts`) leaves `templateRef` out for the same
  reason — with it the catalogue version guard saw a generation change where only the reference
  was added (step 3); `THREAT_CATALOG_VERSION` stays.
- **`templateRef` stays out of the content hash:** `snapshotContentHash` hashes the snapshot
  without the threats' `templateRef` — the reference is how a text is found, not content.
  A snapshot without any `templateRef` (0.21) is hashed unchanged — the very same object;
  tested against the plain canonical hash.
- **Review basis without the language:** `threatBasis` compares a catalogue threat that is not
  customised by its **English catalogue text** (`canonicalCatalogueText`, threat-text-source.ts):
  from `templateRef` (kind, domain), or for a 0.21 threat from the source detected in its stored
  text (§5: kind × domain × language, exact threat and attack text). So a 0.21 snapshot and a
  converted 0.22 snapshot in another language count as equal — but the template id alone is not
  enough (patch 29 compared only it; review of 8c3d1f23): it is ambiguous (33 of 74 element and
  10 of 53 interaction ids write another text per domain — S-001 embedded is a forged OT sender,
  cloud a forged cloud service), so another domain is another basis. Two domains that write the
  same text are the same basis. Not determinable (no match, matches with different English
  texts), customised or manual: the stored text, as before — in doubt, review.
- **The flow's ends and the trust boundary** (`sourceId`, `targetId`, `trustBoundaryId`) are part
  of the basis themselves — before 0.22 they were only inside the (interaction) text; another
  target of the same flow puts the rating to review.
- A changed catalogue wording of the same template and domain no longer puts a rating to review
  (no change of the analysis). Open review entries stored with the old basis
  (`ComponentInstance.reviewBasis`) stay open until confirmed; they no longer settle by
  themselves — release note (the safe direction).
- **Hash and review are not the same promise:** the conversion changes the stored texts, so the
  snapshot's content hash changes and the machine reports a **newer state** of the component —
  but its decisions are taken over, none goes to review. Only `templateRef` alone (a component
  regenerated with 0.22, texts unchanged) leaves the hash as it was.
- Test: a component opened with 0.22, converted and committed → the machine reports a newer
  state, takes every decision over, puts none to review (step 4, with the conversion).

## 6. Display and settings (item 5b)

- Threat table, threat dialog, risk dialog, report and export show a catalogue text that has a
  `templateRef` in the **UI language** (report: the report language); everything else as stored.
  Decided per field, not by `isTextCustomized` (review of c130659a, patch 35): the flag is the
  threat's and set when one text is edited — the other fields are still the catalogue's and stay
  translated. A risk finds the reference through its `threatId`. The tracker
  tickets and the audit trail take the stored text (the project language).
- **Search and filter** match the text shown, not the stored one.
- Built (patch 34): `ThreatTextDisplayContext` in `shared` — features must not import each other;
  the app provides the function (`useShowThreatText`, from the project's threats and the UI
  language, cached per threat and field). A text is translated only when it **is** the text of
  the threat's source (`templateRef`; a generic threat's STRIDE definition) in one of the
  languages — an older wording or a threat without `templateRef` is shown as stored — and a
  risk's copy only while it equals its threat's text (an out-of-sync copy is shown as stored; the
  risk sync shows the difference). The threat dialog starts an edit from the text shown;
  taking it over unchanged keeps the catalogue text (not customised, stored text untouched); a
  changed text is the analyst's and shown as written. Not translated: tickets, the audit trail,
  attack-tree titles (copied when the tree is made), the threats of imported components (their
  snapshot is frozen; translated once the component team regenerated with 0.22 — later).
  Also translated (patch 35): the drift dialog (obsolete threats), the findings list of the
  Threats tab (`threatFindings` takes the show function) and the threat selection of "Create
  attack tree" (the tree's title stays the stored text). Auto-save no longer retries a state
  whose write failed (a read-only file opened unsaved since patch 33): one error, a new change or
  a manual save tries again.
- Regeneration, "Create threat" and the repair write the project language.
- **Report and export** (patch 36): the app builds the report data in the **report language**
  (`DocConfiguration.language`), not the UI language — `transformProjectToDocData` applies
  `threatTextsIn` (`app/services/shown-threat-texts.ts`, the same rule as the display) to the
  threats and the risks' copies; the documentation tab gets `projectIn(language)` from the app
  and generates and downloads (PDF) from it. The CLI reporter calls the same transform with its
  `--lang`. A side effect: the labels the transform computes (STRIDE names, scale labels)
  follow the report language too — before, they followed the UI language.
- Project settings (patch 36): *Language of the threat texts* (General → Methodology). Changing
  it rewrites the catalogue texts nobody edited — per field, as the display decides it — and the
  risks' copies that still equal them (`switchThreatTextLanguage`, in `buildGeneralTabPatch`); an
  ordinary project change in the audit diff (General: the language, Threats: the texts). A toast
  names the number of rewritten threats. Only a **change** of the language rewrites: every other
  General edit carries the unchanged language and leaves a mixed text alone (that is the
  re-check's job on open).
- New project: the UI language (`info.language` set at creation, patch 36).

## 7. Steps

| Step | Content | Item | State |
|---|---|---|---|
| 1 | This design | 5a | patch 24 |
| 1b | Review of the other instance: risks, components, no-match, re-check, tool reason (v0.2) | 5a | patch 25 |
| 2 | Characterization: golden texts of a model in en and de per writer, a German and a mixed fixture; inventory of the writers; the cause text kept for customised threats only | 5a | patch 27 — `threat-text-language.golden.test.ts` (82 threats, 29 templates), `fixtures/threat-text-model.ts` |
| 3 | `templateRef`, the resolver with an explicit language, the writers on the project language (the UI language while `info.language` is absent — and set then), the guard | 5a | patch 28 — getters take `lang` (`lng`), `threatTextLanguageOf` / `uiThreatTextLanguage`, `ThreatTextLanguageProvider` for "Create threat", repair by `templateRef`, `infoWithFirstThreatLanguage` |
| 3b | Components: `templateRef` out of the content hash, the review basis language-independent (§5.1) | 5c | patch 29 — `withoutTemplateRefs` in `snapshotContentHash` (a snapshot without any ref is hashed as the same object), `ownText` in `threatBasis`; the successor matching of `component-update.ts` (same text) unchanged — after the conversion it matches by template |
| 3c | Components (review of 8c3d1f23): the review basis by the English catalogue text, the flow's ends and the trust boundary; the detection of §4 as a pure module first | 5c | patch 30 — `threat-text-source.ts` (`templateRefCandidates`, `detectThreatTextSources`, `canonicalCatalogueText`), `threatBasis` with `source`/`target`/`boundary` |
| 4a | The conversion as a pure function: detection incl. generic threats, several matches, vote, rewrite with `templateRef`, the risks' copies, the re-check (review of d78d7994) | 5a | patch 31 — `convertThreatTextLanguage` / `votedLanguage` (`app/services/threat-text-conversion.ts`), `textSourceOf` / `sourceOfMatches` / `catalogueTextsIn` / `genericThreatText`; not wired yet |
| 4b | Conversion on open (outside `parseAndRepair`), notice, tool reason, snapshot hash test, examples converted, results dump | 5a | patch 32 — both open paths (file dialog: `openFromFile`, written at once; recent list: `handleProjectOpen`, written with the open) right after `settleMigrationOnOpen`; restore at start in memory (written with the next save); `threatTextConversionNotice`; `ToolChangeFacts.textConversion` → Threats and Risks offered `migration` "Threat texts converted into the project language (…)"; guard: loader, repository and component source never call it. Examples: dry run over all 17 — 2318 threats get `templateRef`, 18 Headlamp interface threats unmatched, 0 rewritten → results dump unchanged; converted by opening them (manual test C) |
| 4c | Review of 3e1638a8: a failed write of the conversion opens the project unsaved (both paths; a failed write without a conversion is still refused); reasons per tab — Threats only when catalogue texts were rewritten, General the language, Risks never (its copies are derived); `templateRef` derived in the audit field register; the notice names the unrecognised threats | 5a | patch 33 |
| 5a | Translated display: threat tables, threat dialog, risk table / dialog / sidebar / matrices / status and goals dialogs, search and filter | 5b | patch 34 — `ThreatTextDisplayContext` (shared), `useShowThreatText` (app, provided in the workspace), `displayCatalogueText` (threats) |
| 5a' | Review of c130659a: per field instead of `isTextCustomized`, drift dialog, findings, attack-tree selection; auto-save does not retry a failed state | 5b | patch 35 (its documentation caught up in 36) |
| 5b | Report and export language, settings field (rewrite on change), new-project default | 5b | patch 36 — `shown-threat-texts.ts` (`threatTextsIn`, `switchThreatTextLanguage`, `countRewrittenThreats`; `showThreatTextFor` moved from the hook), `DocTabProps.projectIn`, `ProjectSettings` field, `project-shell` default |

## 8. Tests

- A model regenerated with UI `de` in an `en` project stores English texts; the dialog shows
  German; a customised text is shown and stored as written.
- Conversion: a mixed project (German texts in an English majority) is detected `en` and
  rewritten, its risks' copies too, without a risk turning outdated; a customised and an
  unmatched threat keep their texts; a second open changes nothing; a project without a match
  gets no language, and its first generation sets the UI language.
- Re-check: threats without `templateRef` in a project with a language are rewritten on open.
- Components: opened with 0.22, converted and committed → no newer state, no review at the
  machine; an old snapshot without `templateRef` and a new one in another language give the same
  review basis.
- A component saved with 0.21, read for import with 0.22, gives the same content hash
  (rule 5).
- The cause text of a customised threat survives regeneration.
- Guard: no stored threat text from the global UI language.
