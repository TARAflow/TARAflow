# Manual test: release 0.21

## Purpose

This guide tests the changes of 0.21 by hand before the release: the conversion to
schema 15 (retired fields), the threat generation changes (sensors and actuators,
physical boundaries, EMB3D hardware, chips, safety-function context), safety functions as
barriers, dismissed proposals, the Asset tab grouped by system, the audit additions and
the notes from the 0.20 manual test. Most steps point at a row of
[`regression-checklist.md`](regression-checklist.md) added in 0.21; run that row as written
there. Section G re-saves the examples for the release.

Mark every step **OK** or **Deviation** (see [Reporting](#reporting)).

## Prerequisites

- TARAflow desktop app (Electron), built from the release branch
  (`npm run build:electron-dev`).
- The `TARAflow_Examples` repository checked out next to the TARAflow repository.
- A git repository for the audit steps (a copy of an example in a fresh `git init`
  folder is enough; one step with SSH signing).

### Test data

| File | Use |
|---|---|
| `SmokeDetector.tara.json`, `SmokeDetector-leveled.tara.json` | Conversion, threats, grouping (A, B, E) |
| `en50742/EN50742-A-SafetyZone.tara.json` | Safety functions (C) |
| `Simple_Test_Project.tara.json` | Dismissed proposals, risks (D, F) |
| `import-example/SmokeDetectorCase.tara.json`, `…Controller.tara.json` | Component interfaces on the case (F) |
| A model built for the test | Steps that change catalogue measures (THR-13) — never a customer file |

Copy every file you open to a scratch folder and work on the copies — except in section G.

---

## A. Conversion to schema 15

| # | Step | Expected |
|---|---|---|
| A.1 | Open a copy of `SmokeDetector.tara.json`. | The conversion dialog lists the step to v15 with its reason and the backup path. After *Convert and open* the backup `….tara.v14.backup.json` lies next to the file. |
| A.2 | Assets tab: an asset that had one of the retired fields (exposure, location, portability, service type, role, domain, environmental hazard, uniqueness rationale). | Its notes (asset dialog, field *Notes*; also DFD tab → assets panel) end with lines `Retired in 0.21: <field> = <value>`; the form no longer shows the field. An asset that was marked as safety function has a task line to link the hazard it mitigates — in `SmokeDetector` the function assets FU-001 … FU-003. |
| A.3 | Save, close, open again. | No conversion dialog; no "unsaved changes" prompt. |
| A.4 | Examples repository at the commit you test. `npm run dump:results -- ../TARAflow_Examples --out /tmp/dump --compare doc/Testing/results-dump/0.21`. Before the 0.21 reference existed (examples not yet saved with 0.21): `doc/Testing/results-dump/0.20` is no baseline — it was made from other inputs and holds only the projects that changed in 0.20 — so dump the examples with the code of `main` before 0.21 and compare with that dump instead. | Against `0.21/`: every example SAME. Against a dump of the 0.20 code on the same inputs: every example DIFF with `project.schemaVersion 14 → 15`, added proposed mitigations / verifications, threats of the areas of section B replaced by more specific templates, `mitigationsOpen` in the risk findings; no threat is gone or new — the changes are within threats; EN 50742 projects add the source of their safety functions. |

## B. Threat generation

| # | Step | Expected |
|---|---|---|
| B.1 | Copy of `SmokeDetector` → Threats tab. | The banner names the newer threat catalogue. *Regenerate* → the preview lists added and changed threats; after it, threats with your data are kept (reconciliation). |
| B.2 | A sensor with stimulus domain and an actuator with actuator class set (a copy of `Headlamp_ISO21434_Example`: SE1, AC1). Then an external entity with a flow into the sensor; in the flow's form set *Medium* to *Physical* (offered only on a sensor / actuator ↔ external entity flow) and a coupling mode. | Sensor / actuator specific threats on the element; changing the stimulus domain or actuator class makes the Threats banner name the threats a regeneration would update, and the regeneration changes them. The physical flow shows coupling fields instead of protocol and cyber fields, gets no cyber threats, and its physical attack appears at the sensor. |
| B.3 | A model built for the test: a physical boundary around a process, an external entity outside it, a flow from the entity to the process with protocol and location unset; a second entity with a flow of protocol *human input*. | The crossing flow gets cable tampering and cable disconnection threats with their measures (an assumption: the location counts as field cable). Location *local network* → both go on the next regeneration; *in enclosure* → only the disconnection threat goes, tampering on a cable inside the enclosure stays. The operator-input flow gets neither. |
| B.4 | A chip boundary (e.g. STM in a copy of `Simple_Test_Project`): chip type *secure element*, then *MCU*; set *Side-channel protection* to *certified* and regenerate. | One side-channel threat per chip type with the countermeasures of the type (the banner names the changed threat). A secure element with a locked debug interface has no debug elevation threat. With protection the threat stays; in its risk dialog (Mitigations) power analysis, EM shielding, constant-time crypto and the general countermeasure show *Already implemented* (tooltip: `sideChannelProtection = certified`) and are ticked and locked (not stored in the risk's selection), potting does not. In the threat dialog these measures cannot be marked *Not applicable*; the tooltip says why. Select another measure in the risk dialog: in the threat dialog it is blocked too, the tooltip names the risk, status and ticket; deselect it and it is free again. |
| B.5 | An interface of type USB. | The electrical-overstress threat ("USB killer") with its countermeasures. |

## C. Safety functions as barriers

| # | Step | Expected |
|---|---|---|
| C.1 | AST-18, AST-19, AST-20, AST-21 | As in the checklist. |
| C.2 | HAZ-6, HAZ-7 | As in the checklist. |
| C.3 | DOC-16 | As in the checklist. |
| C.4 | `EN50742-A-SafetyZone` → Compliance → EN 50742 A. | The scope names safety function SF-01 (E-Stop); no fallback warning. A copy without the *mitigates* edge: the fallback warning in the compliance tab and the report. |

## D. Dismissed proposals

| # | Step | Expected |
|---|---|---|
| D.1 | THR-13, RSK-17, AUD-18, DOC-15 | As in the checklist. |

## E. Assets grouped by system (item 44)

| # | Step | Expected |
|---|---|---|
| E.1 | AST-15, AST-16, AST-17 | As in the checklist. |
| E.2 | A machine with several system assets and one data asset without `held_by` (G1 check). | The data asset stands under *Not assigned*, not under a system; give it `held_by` → it moves under that system. Report what reads wrong to you — the grouping rules (G1, G3 – G7) are decided on this test. |

## F. Audit, components and the notes from the 0.20 manual test

| # | Step | Expected |
|---|---|---|
| F.1 | AUD-19, AUD-20, AUD-21, AUD-22 | As in the checklist. |
| F.2 | `component-import.md` §3 and §12.1: the interfaces of the component's case on the machine's top page, after an import and after an update. | As described there. |
| F.3 | RSK-18, RSK-19, INT-15 | As in the checklist. |
| F.4 | DOC-17, GEN-16, LNG-7 | As in the checklist. |

## G. Examples saved again (release)

Work in `TARAflow_Examples` itself, one file after the other; commit per file or once
(`audit: examples saved with 0.21`).

| # | Step | Expected |
|---|---|---|
| G.1 | Open each example (all 17 `*.tara.json`), convert, Threats tab → *Regenerate*, Risks tab → update the risks, save. Delete the new `….tara.v14.backup.json` files before committing. | Each file at schema 15; the Threats tab names no newer catalogue; no sync banner in the Risks tab. Generated examples (`en50742/*`): regenerate them with the generator instead (`WRITE_EXAMPLES=../TARAflow_Examples/en50742 npx vitest run src/tests/examples/en50742-examples.test.ts`). |
| G.2 | `npm run dump:results -- ../TARAflow_Examples --out doc/Testing/results-dump/0.21` | The 0.21 reference for the next release; commit it with the release. |
| G.3 | Open each saved example again. | Nothing changes (no prompt, no banner); `git status` in `TARAflow_Examples` clean. |

## Reporting

Per deviation, note the step number, what happened, and a screenshot. Name the project
file and the app version (About).
