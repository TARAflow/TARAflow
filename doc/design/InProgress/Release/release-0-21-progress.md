# TARAflow 0.21 — progress checklist

**Purpose:** one list of the work of 0.21 (roadmap §3.2, cut line rows 1 – 3), items of equal
weight, so the progress after each patch is a count, not an estimate (user 2026-12-05). An item
is ticked in the patch that finishes it. The weights are rough on purpose: a transducer phase-0
fix counts like a dialog. Changes of scope (a cut, a new item) are written here and in §3.2.

**Status:** 2026-12-23 · 50 of 51 done (98 %) · row 1: 10 of 10 (complete) · row 2: 20 of 20 (complete) · row 3: 20 of 21

## Row 1 — fence-bound (cannot move)

- [x] 1. Retirement commit + schema fence 14 → 15 (patches 01, 02)
- [x] 2. `dismissed` on proposed mitigations / verifications — data model (03)
- [x] 3. Hazard edge `mitigates` (04, 05)
- [x] 4. Transducer phase 0: golden test + F1 (07, 08)
- [x] 5. Transducer F3 + F4 — physical couplings / physical world (09)
- [x] 6. Transducer F2 — flow-scoped context keys (10)
- [x] 7. Transducer F5 — transducer flows outside every boundary (11)
- [x] 8. DFD graph builder without side effects (design 12, 13; implementation 14)
- [x] 9. Typed `linkedElement` / `dataFlow` — type-only, no normalisation (16)
- [x] 10. Snapshot hash test re-based once — reference `component-0.21/`, hash `076e60c10b01` (17)

## Row 2 — result-changing, additive (may move to 0.22, never after 1.0)

- [x] 11. Transducer phase 1 — context model (25, 26)
- [x] 12. Transducer phase 2 — mitigations / verifications (27)
- [x] 13. Transducer phase 3 — per-element templates (28)
- [x] 14. Transducer phase 4 — per-interaction (with 13 in the same release) — templates + stimulus edge (34); Variant B, impact anchor (35)
- [x] 15. Generator source for flows crossing a physical boundary (R-4) (36; medium from the protocol after review: 40)
- [x] 16. EMB3D hardware templates (EMB-2a) (37)
- [x] 17. ChipBoundary F-1 — `chipType` "se" (22)
- [x] 18. ChipBoundary F-2 — `sideChannelProtection` marks countermeasures implemented, drops no threat (23)
- [x] 19. ChipBoundary F-3 — checked, no duplicate (golden test 21); the unreachable side-channel templates it missed → 47
- [x] 20. Barrier step 3 — resolver source "barrier" (M4) (38)
- [x] 21. Barrier step 4 — EN 50742 scope from safety functions, S6 fallback (39; switch only on a real safety function after review: 41)
- [x] 22. Barrier step 7 — safety-function context in threat generation (FR-S10, FR-S11) (42; safety vs. cable in one slot after reviews: 43, 44)
- [x] 23. R-11 `authenticatorStorage: none` (dismissal step 7, D5) (19)
- [x] 24. Catalogue fix of gap template I-001 + consistency test (dismissal step 1) (18)
- [x] 25. `held_by` (additive A2A type, data → system, inverse *holds*; FR-G5) (46)
- [x] 46. Interface EL from a physical boundary derived in every save, not only the property-only one (found in item 8; changes results of such interfaces) (20)
- [x] 47. Unreachable ChipBoundary side-channel templates I-014 – I-016 (review of patch 21): one template per chip type, SCA-001 – 004 by chip type; guard test for templates that can never win (33 older ones frozen as known → 48); side-channel protection marks without SCA-004 (certified) and SCA-003 (basic) (29)
- [x] 48. The 33 unreachable templates (review of patch 29): manual alternatives in the create-threat dialog, not retired; the 7 that lost measures merged into their winners; guard fails on a lost measure; side-channel protection tooltips (30)
- [x] 49. Displacement rule (review of patch 30): a template that wins a slot proposes the measures of every more general template it displaces — gap templates (T-005 on chip boundaries first) and specific templates; guard with the real matcher, seven measures not inherited with reasons; replaces the same-keys check of 48 (31)
- [x] 50. `safetyFunction` values of T-010 / T-007 against the flow enum: `overspeed_protection` / `fire_suppression` do not exist, `limit_switch` / `fire_gas` / `motor_protection` match no template (found in patch 42) (45)

## Row 3 — UI / workflow

- [x] 26. Dismiss / restore in the threat dialog (dismissal step 3) (49)
- [x] 27. Risk dialog: dismissed hidden, "Show dismissed", guard finding (step 4; attack-path top-up — does not arise, §11) (50)
- [x] 28. Audit diff lines for dismissals (step 5) (51)
- [x] 29. Report: "Not applicable" per threat (step 6) (52)
- [x] 30. Open-work findings with click-through and implementation dialog navigation (53)
- [x] 31. Barrier step 2 — `mitigates` drawn in the asset graph (bar marker, legend, connect dialog; `onlyRelevantHazards`) (54)
- [x] 32. Barrier step 6 — safety-function marker and filter in the asset graph (56)
- [x] 33. Barrier step 8 — A2A rule `implemented_by` + hazard-import proposals (57)
- [x] 34. Barrier step 9 — component import and report of safety functions (58)
- [x] 35. Barrier step 10 — reference example with a safety function (60, examples repository)
- [x] 36. Acknowledged audit findings (moved from 0.20) (engine, CLI, display: 62; "Acknowledge…" in the Verify panel: 63)
- [x] 37. A component's physical-boundary interfaces as reference copies on the machine's top page (moved from 0.20) (64)
- [x] 38. Signing key from the git configuration shown in its field (moved from 0.20) (65)
- [x] 39. Audit commit names a record as the analyst knows it (0.20 manual test) (66)
- [x] 40. Risk register follows a threat / DFD change in the same save (0.20 manual test) (67)
- [x] 41. Missing DFD image rendered once the DFD tab is shown; Doc tab says why (0.20 manual test) (68)
- [x] 42. Two files with the same project id — notice (0.20 manual test) (69)
- [x] 43. Audit tab: discard the changes of the project file (0.20 manual test) (70)
- [x] 44. Asset tab grouped by system asset (design decisions G1, G3 – G7, then the view) — decisions and `systemGroupsOf` (47), the view (48); G1 (a) confirmed in the manual test (E4, 2026-12-23: "a view of its own — one sees better what belongs together under which system"); the ESE laser cell as reference (course project, outside this repository: `held_by` / `runs_on` for all data and process assets, results dump SAME)
- [ ] 45. Release: notes, examples saved again, manual test, tag — done: release note and test guide (72), version, CHANGELOG, README (73), test leftovers in the examples (71, texts only — the files stay at schema 14); open, in this order: manual test (`doc/Testing/manual/release-0.21.md`, incl. the G1 check E.2 of item 44), examples saved again with 0.21 (section G), results-dump reference `doc/Testing/results-dump/0.21`, CHANGELOG date checked against the release day, tag
- [x] 51. i18n key parity en / de (21 keys only in en, 24 only in de — review of the other instance, 2026-12-10) with a guard test; the Asset tab grouping remembered per viewer (G6) (55)
