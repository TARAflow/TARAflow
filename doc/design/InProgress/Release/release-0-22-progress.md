# TARAflow 0.22 — progress checklist

**Purpose:** one list of the work of 0.22 (roadmap §3.3, including "Carried over from the 0.21
release", and the decision rows R-14 – R-17), items of equal weight, so the progress after each
patch is a count, not an estimate (as for 0.21). An item is ticked in the patch that finishes it.
The weights are rough on purpose. Changes of scope (a cut, a new item) are written here and in
§3.3.

**Marks:** **(R)** changes threat, risk or stored results on purpose — before the RC (roadmap §2
rule 1) and named in the release note (rule 2). **(S?)** may change the file format (a schema
bump raises the minor version; additive fields follow rule 5).

**Order:** row 1 (R-17) first (user 2026-12-27). Then item 35 (security), item 5 (threat texts
independent of the UI language — every later regeneration writes texts, so the result diffs of
the following items stay clean), items 6 – 8 together (same properties), the catalogue pass
9 – 12, then 13 – 17. The EN 18031 coverage documents (18) can run alongside. Item 38 before 39,
so the split runs against the new guards.

**Status:** 2026-12-28 · 2 of 40 done (5 %) · row 1: 2 of 4 · row 2: 0 of 13 · row 3: 0 of 5 ·
row 4: 0 of 12 · row 5: 0 of 6

## Row 1 — R-17 audit commit message (built first)

- [x] 1. R-17 design and message format: one reason line per changed tab, `Reason:` category trailer, `Changed-Tabs:`; `message-schema.ts` and the git hook accept the old and the new format (old trails stay valid) — `audit-commit-reasons-design.md`, `MSG_REASON` (AVE v4), hook v4 (02)
- [x] 2. R-17 tab assignment: every change — including the fields the DiffService does not cover (`unlisted-changes.ts`) — goes to the tab of its path; a count line per tab — `change-tabs.ts`, counts shown by the dialog of item 3 (03)
- [ ] 3. R-17 commit dialog: a mandatory reason per changed tab, "same reason for all tabs", a reason catalogue to click from (templates per category with placeholders that must be filled, the project's own templates, recently used reasons), the switch-off in the audit configuration, prefilled reasons for changes the tool made
- [ ] 4. R-17 "Changes of this commit" (HEAD~1 against HEAD, incl. the unlisted fields) in the history / Verify panel, with an export for an auditor without TARAflow

## Row 2 — result-changing (before the RC, rule 1)

- [ ] 5. (R)(S?) Threat texts independent of the UI language (stored in the project language or as template reference + parameters, translated on display)
- [ ] 6. (R) Model coverage stage 2 — the matrix and the threats react to `updateEncryption` and `keyRenewal`
- [ ] 7. (R) F-7 certificate management (CR 1.8)
- [ ] 8. (R) EMB3D update / credential templates (EMB-2b: TID-210, 215, 217, 311, 312, 314, 328)
- [ ] 9. (R) Embedded T-006 with a context of its own; M-T-002 / M-T-010 / V-IF-T-001 leave T-004; the other manual alternatives checked
- [ ] 10. (R) Touchscreen out of D-009 or the ESD part split from M-IF-D-001; M-D-015 split (monitoring vs. safe state)
- [ ] 11. (R) R-4 follow-ups (a) validator finding for a crossing flow with an inner location, (b) chip-boundary flags decided or dropped
- [ ] 12. (R) R-4 follow-ups (c) flow-level radio template (`wireless_local`, displacement check against D-009), (d) nested physical boundaries
- [ ] 13. (R) R-14 per-interaction scope of processes / data stores outside every boundary
- [ ] 14. Quick action "Convert to `mitigates`" on the S6 fallback warning (proposes, never creates; prerequisite for 15)
- [ ] 15. (R) R-15 S6 fallback of the EN 50742 scope removed
- [ ] 16. (R)(S?) R-16 measures the DFD implements taken into the treatment (status implemented, DFD setting as evidence; Risk After stays the analyst's — no double lowering)
- [ ] 17. (R) Customer feedback "too many physical-disassembly threats" — scope lever decided, then built

## Row 3 — standards

- [ ] 18. EN 18031-1 / -2 / -3 coverage documents and K-points (gate of `model-coverage-implementation-plan.md` §8)
- [ ] 19. EN 18031 module(s) and the shared control catalogue (ACM … CRY, with the EN 40000-1-4 changes of its Annex C)
- [ ] 20. EN 40000-1-2 coverage document and compliance profile (clauses; overlap with a 62443-4-1 profile checked)
- [ ] 21. EN 40000-1-4 preview, data: Annex A as lookup tables (Threat.X → SO → controls, control → ECR); TARAflow threats mapped to Threat.X; additive, results unchanged
- [ ] 22. EN 40000-1-4 preview, view: candidate controls from the treated risks, "implemented / not applicable because of risk …" as a Statement of Applicability; marked as draft, controls by title until the draft text is available; doc note that the TARAflow *security goal* is not the 1-4 *security objective*

## Row 4 — UI / workflow (additive)

- [ ] 23. `mitigates` editor in the Hazard tab (barrier column in the Bowtie)
- [ ] 24. Safety-function marker in the asset table and the DFD asset panel; SRSL header columns SF-ID / mitigates / implemented by
- [ ] 25. S11 finding "linked to a safety function, but marked not safety-relevant"
- [ ] 26. FR-S4 info finding "safety function implemented by no asset" (info severity in the hazard findings)
- [ ] 27. Create the missing function asset from the barrier proposal dialog (app-layer callback)
- [ ] 28. Open a copied project file as a copy with a new id
- [ ] 29. Format check of the top-level sections when a project file is loaded
- [ ] 30. Doc tab warnings as codes + i18n keys
- [ ] 31. Stale generated documentation in project files — marked outdated or not stored
- [ ] 32. Time source (F-13 `timeSource`) — marked (R) if a template reads it
- [ ] 33. Risks tab slow on the large examples — measured, then fixed
- [ ] 34. EN 50742 example generator updated to the converted examples (or dropped); EN 50742 factors of the A example rated

## Row 5 — maintenance, guards, release

- [ ] 35. `git:restoreFile` and the other git calls in arbitrary directories limited to the bound repository
- [ ] 36. Dependencies: i18next major update, `minimatch` (electron-builder)
- [ ] 37. i18n leftovers: `tabs.dfd.levels.*` keys, fallback strings of `useAuditRepo` / `useAuditProtection`
- [ ] 38. Architecture guards: depcruise rules feature → app and shared → features with a baseline; file-size guard (about 1500 lines, baseline of today's larger files)
- [ ] 39. dfd ↔ threats cycle resolved; `asset-graph-view.tsx` split (refactor with the regression net)
- [ ] 40. Release: notes, examples saved again, results-dump reference 0.22, manual test, tag
