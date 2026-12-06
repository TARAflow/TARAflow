# TARAflow — Input from EmbedRisk: SL-T Attacker Profile, EN IEC 62443 prAA:2026, MITRE EMB3D

> **Purpose of this document:** a listener of a TARAflow talk sent his own tool, EmbedRisk. This document records the three points from that review that are worth following up in TARAflow, with the current state verified in code, the open questions, and proposed work packages. Decisions and their state are listed in §6.

**Status:** Open — rev. 5 (2026-12-06): EMB-2a built (0.21 patch 37, §4.5, Appendix A); rev. 4 (2026-12-02): EN 40000-1-2 profile planned in 0.22 next to EN 40000-1-4 (§1, `roadmap-to-1.0.md` v0.16); rev. 3 (2026-12-02): EMB-2b decision note on TID-210 / TID-217 vs. gap T-004 (§4.5); next step of §3 against the 4-2 draft already in `Standards/`; D4 and the 4-1 scope decision; EN 40000-1-2 profile in the roadmap (§1); rev. 2 (2026-12-02): release assignment of F-1..F-3 and EMB-2a/2b/2c (§4.5, §6, `roadmap-to-1.0.md` v0.14); rev. 1: analysis only
**Code baseline:** `6a09b1d` (TARAflow), `511684d` (EmbedRisk, github.com/npaulat99/EmbedRisk, GPL-3.0)
**Related:**
- `doc/design/Open/Threat/TARAflow_ThreatEnrichment.md` — Level 1 / Level 2 threat generation, Phase E1 (MITRE ATT&CK)
- `doc/design/Open/Risk/model-field-purpose-and-rating-context-design.md` — every model field needs a purpose (field-purpose register + guard test)
- `doc/design/Done/RegulationCompliance/iec-62443-4-2-cra-coverage.md` — SL-T per FR in the Compliance tab
- `doc/design/Open/Threat/TARAflow-threat-catalog-divergence.md` — catalogue changes vs. stored threats
- `server-trust-validation-in-taraflow.md` — planned `serverTrustValidation` field (referenced by §4)

---

## 1. Context

EmbedRisk is a TRA tool for embedded OT field devices (React web app + VS Code extension, one JSON file per TRA step, Copilot agents that interview the engineer and propose threats). Compared with TARAflow it has no property-driven threat generation, no asset-to-asset relations, no hazard chain, no signed audit trail and no ISO 21434 / EN 50742 support.

Out of scope here:
- **EN 40000-1-2 clause mapping** — straightforward as a compliance profile in the Compliance tab; no design work needed beyond the profile itself. Planned in 0.22 next to EN 40000-1-4 — both are parts of the same series (`roadmap-to-1.0.md` §3.3) — with the same condition: the draft text in `Standards/` first, no matrix from headings; without the text when 0.22 starts it moves to after 1.0.
- Everything else in EmbedRisk is already covered by TARAflow or not wanted.

The three points that remain:

| # | Point | Kind |
|---|---|---|
| 1 | Attacker profile derived from the target security level | Risk rating |
| 2 | EN IEC 62443-4-1/-4-2 prAA:2026 (CRA harmonisation drafts) | Standards watch |
| 3 | MITRE EMB3D as a source for the threat catalogue | Threat generation |

---

## 2. Point 1 — Attacker profile from the target security level

### 2.1 What EmbedRisk does

The project's target SL-C *n* selects one managed attacker profile with capability *n* (4-level scale: casual → simple means → sophisticated means, moderate resources → extended resources). Every threat and every attack-tree step carries a *required* capability on the same scale. A threat whose required capability exceeds the profile is marked **unfeasible (L0)** in cost-based scoring; in matrix mode it only raises a plausibility notice.

### 2.2 TARAflow today (verified at `6a09b1d`)

- **SL-T per FR** exists — in the Compliance tab only (`shared/models/compliance-data-types.ts`, target SL-C vector per FR group). The risk feature does not see it.
- **`ExternalEntityProperties.threatActor`** (`benign | curious | malicious | advanced | insider | compromised`) — per entity, documentation purpose (`field-purpose-register.ts`: `threatActor: DOC`).
- **Likelihood factors** `expertise`, `motive` (and ISO 21434 `iso_expertise`) — rated per risk by the analyst.
- **No link** between the target SL and the expertise/motive ratings. A project with SL-T 1 can rate a threat as needing "multiple experts" without any notice; a project with SL-T 3 can rate everything "layman" without any notice.

### 2.3 Proposal

A **consistency check, not a cut-off**:

- Derive the *assumed attacker* from the SL-T (wording per IEC 62443 SL definitions: SL 1 casual/coincidental, SL 2 simple means / low resources / generic skills / low motivation, SL 3 sophisticated means / moderate resources / IACS-specific skills / moderate motivation, SL 4 extended resources).
- Map that attacker onto the active likelihood method's expertise level (and motive where the preset has it).
- Raise a **validation finding** when a risk's expertise rating lies above the assumed attacker ("threat assumes a stronger attacker than the SL-T covers — either the SL-T is too low or the rating is not justified"), and an info finding when it lies far below.

Why not the EmbedRisk cut-off: an SL choice that silently removes threats from the register turns a target statement into a reduced analysis. The initial risk is rated "as if you had nothing"; whether a threat is outside the SL-T scope is a **treatment** argument (accept / transfer, with rationale) that must stay visible, not a generation filter.

Architecture: Compliance owns the SL-T, Risks owns the ratings — the features must not import each other. The check lives in the app layer (same pattern as `applyRegulationPresetToProject`): the app reads the SL-T vector and passes a plain "assumed attacker level" into the risk validation.

### 2.4 Open questions

- **Q1-a — which SL-T?** The SL-T is a vector per FR, the attacker is one profile. Options: (i) max over all FRs; (ii) per risk via STRIDE → FR (S/E → FR 1/2, T → FR 3, I → FR 4/5, D → FR 7, R → FR 2/6); (iii) analyst picks one project-wide attacker SL. (ii) is the most precise; (i) is the simplest and conservative.
- **Q1-b — presets.** Only meaningful in IEC 62443 / CRA presets. ISO 21434 and EN 50742 A have their own attack-potential logic — no check there.
- **Q1-c — attack trees.** Should the check also run on leaf ratings, or only on the aggregated risk likelihood?

---

## 3. Point 2 — EN IEC 62443-4-1/-4-2 prAA:2026

### 3.1 Status (as of 2026-12-02)

- **EN IEC 62443-4-1:2018/prAA:2026** — CLC/TC 65X/WG 03, enquiry circulated 2026-03-13 (stage 40.20).
- **EN IEC 62443-4-2:2019/prAA:2026** — enquiry results established 2026-06-05 (stage 40.60); planned publication 2027-08.
- No CRA harmonised standard has been cited in the Official Journal yet (as of 2026-07).
- CENELEC describes the 4-1 amendment as adding requirements on documenting *intended use* and *security context* and specifying the expected development artefacts.

Sources: standards.iteh.ai catalogue entries for both drafts; CEN-CENELEC webinar announcement "EN IEC 62443 to CRA" (2025-09-09); cyberresilienceact.eu (2026-07-30).

### 3.2 What EmbedRisk claims (not verified)

According to the EmbedRisk README, the 4-1 draft names **four threat-actor levels** and the 4-2 draft states the SL-C assumption in the same terms — i.e. the SL definitions become an explicit attacker model for the TRA required by 4-1. The level texts quoted there match the established SL definitions; what would be new is that 4-1 ties the TRA's attacker assumption to them.

### 3.3 Consequence for TARAflow

- If confirmed, Point 1 changes from "nice consistency check" to "evidence for a harmonised standard": a CRA TARA would need to show that the attacker assumed in the ratings matches the claimed SL.
- The 4-1 amendment (intended use, security context, development artefacts) is a candidate for a `en-iec-62443-4-1` compliance profile next to the 4-2 matrix — check overlap with the planned EN 40000-1-2 profile first.

### 3.4 Next step

The **4-2** draft (EN IEC 62443-4-2:2019/prAA:2026) is already in `Standards/` (licensed, not committed) and implemented as the compliance edition `edition-en-iec-62443-4-2-praa-2026.ts`. Next step: verify EmbedRisk's claim (§3.2) against the 4-2 draft now — whether it states the SL-C assumption as threat-actor levels. For **4-1** it is open whether the draft text is available; until it is, the 4-1 half of the claim (the TRA's attacker tied to the SL levels) stays unverified. Until then, Point 1 is designed so that it works with the published SL definitions alone.

---

## 4. Point 3 — MITRE EMB3D

### 4.1 What EMB3D is

MITRE EMB3D is a threat model for embedded devices: **device properties** (PID, e.g. *PID-11 "Device includes a microprocessor"*, *PID-15 "hardware access port"*) → **threats** (TID, 81 entries) → **mitigations** (MID, with IEC 62443 CR references). Categories: hardware, system software, application software, networking. Licence: MITRE custom, permissive; redistribution requires the notice "©2026 The MITRE Corporation. This work is reproduced and distributed with the permission of The MITRE Corporation." and a notification to EMB3D@mitre.org.

### 4.2 Relation to the existing enrichment plan

`TARAflow_ThreatEnrichment.md` places MITRE ATT&CK on **Level 2** (enrich existing threats with TTPs, never create threats). EMB3D is different in kind: it maps *properties* to *threats*, i.e. it is a **Level 1 source** (and a mitigation catalogue). It must not be folded into Phase E1 as just another reference list.

### 4.3 Principle: no model anchor — no generated threat

EmbedRisk lets an agent infer EMB3D properties from source code and part numbers and stores the property only as rationale text in the threat. The chain mitigation → risk → threat → DFD element then ends at a component; the reason the threat exists ("has a microprocessor") is not in the model and is not re-checked when the model changes.

For TARAflow: an EMB3D threat may be generated **only** if every PID it depends on corresponds to a modelled element property. A PID without a model anchor may at most produce a review hint ("model states nothing about X"), never a threat.

### 4.4 Gap analysis (first pass)

Each of the 81 EMB3D threats was mapped against the TARAflow threat catalogue (`features/threats/services/catalog/threats/**`) and the element property model (`features/dfd/models/element-properties.ts`). Full table in Appendix A.

| Result | Count | Meaning |
|---|---:|---|
| Covered | 32 | A template exists and fires from existing properties — add an EMB3D reference only |
| Partial | 7 | Covered in part, or only if the analyst models the item in a specific way |
| Template missing | 16 | The model already holds the property; no template consumes it |
| Property missing | 14 | Needs a new element property (schema change) |
| Code level | 12 | Implementation weakness (CWE class), no architecture anchor |

Observations:
- The **ChipBoundary already carries the hardware vocabulary** EMB3D needs (`chipType`, debug interface + lock, `secureBootEnabled`, `firmwareProtection`, `tamperProtection`, `supplyChainTrust`, `authenticatorStorage`, `cryptoStandard`). Most hardware TIDs are covered.
- **Several existing properties feed no threat template at all:** `defaultCredentials`, `loginLockout`, `passwordStrength`, `authenticatorChangeable`, `updateEncryption`, `updateDelivery`, `errorHandling`, `operatingSystem` (none is read under `features/threats` or `features/risks`). They are used by Compliance; EMB3D supplies ready-made threats for them (TID-311, -312, -314, -215, -217, -226, -203, -205, -218).
- **Missing properties cluster in four areas:** external RAM (`dram` as DataStore technology: TID-109, -110), virtualization/containers (TID-207..209), update chain details (anti-rollback, update-integrity key type, root-of-trust mutability: TID-212, -216, -220), deployable custom programs such as PLC logic (TID-302, -305..308). The last one is OT-relevant and worth its own design.
- **Code-level TIDs** (XSS, SQLi, CSRF, deserialization, out-of-bounds access, …) belong to Level 2 (CWE enrichment of existing process-input threats), not to Level 1.

The mapping is a first pass from catalogue texts and contexts; each entry must be confirmed against generator behaviour before it becomes a work package (cf. the debug-interface fix that showed context and modifier can disagree).

### 4.5 Proposed work packages

| WP | Content | Schema change | Depends on | Release |
|---|---|---|---|---|
| EMB-0 | Local EMB3D data copy (JSONL) with version pin + MITRE notice in THIRD_PARTY_NOTICES / About | no | — | 1.x |
| EMB-1 | `emb3dRefs` on threat templates for the 39 covered/partial TIDs; show in Threat tab and report | template format only | EMB-0 | 1.x |
| EMB-2a | New hardware templates: TID-103, TID-105, TID-118 | no | — | **0.21** — done (patch 37) |
| EMB-2b | New update / credential templates: TID-210, -215, -217, -311, -312, -314, -328 | no | — | **0.22** |
| EMB-2c | Remaining new templates: TID-203, -205, -218, -226, -329, -412 | no | — | not planned (R-8) |
| EMB-3 | EMB3D mitigations (MID) into the mitigation catalogue, with their 62443 CR reference | no | EMB-1 | 1.x |
| EMB-4 | Property extensions, one design each: external RAM, virtualization, update chain, custom programs | yes | field-purpose register | not planned (R-8) |
| EMB-5 | Code-level TIDs as Level 2 references (with CWE) | no | Enrichment E1 hook | not planned (enrichment) |

**EMB-2b — TID-210 and TID-217 vs. gap T-004.** Both name `updateMechanism`, which already feeds the gap template T-004 (`shared/threats-gap.json`, Multiprocess, `updateMechanism: none | manual_local`, "unsigned firmware update"); for TID-217 only `updateDelivery` is unused. Decide at implementation whether each gets a template of its own or T-004 is extended. Note that T-004 already covers TID-211 (unauthenticated firmware installation, Appendix A): folding TID-210 into it would make "unpatchable" and "unsigned update" one threat, although they protect different goals — the availability of a fix versus the integrity of the update — and exactly that distinction would be lost. The same holds for TID-217 (availability during an update).

Release assignment (user 2026-12-02, `roadmap-to-1.0.md` v0.14): everything that changes threat results goes before the release candidate (roadmap rule 1) and into the release whose theme it shares — hardware templates with the physical attacks of 0.21, update / credential templates with model coverage stage 2 and EN 18031 in 0.22. EMB-2a/2b therefore do **not** depend on EMB-1: the templates are written in TARAflow's own wording and the TID is recorded here (Appendix A); the `emb3dRefs` are added with EMB-1 after 1.0.

**EMB-2a as built (0.21 patch 37).** One threat per slot — each template takes its slot only where it fits. TID-103 → `physical:I-018`, ChipBoundary `chipType: som` (cores that share caches and speculate — one side-channel template per chip type, as I-013 – I-015); its countermeasure M-CB-MA-001 (TEE / dedicated core, speculative-execution mitigations, no SMT across security domains) has the attack vector `local`, the only CB mitigation that is not `physical`. TID-105 → `physical:E-012`, ChipBoundary `debugInterfaceLocked: true` (a new boolean context key): with the port locked the debug escalation (embedded E-003) is mitigated and the glitch is what bypasses the lock and secure boot; the anchor is the lock, not `tamperProtection` — a control never narrows the scope (P7), so `tamperProtection: active` marks the detection M-CB-FI-001 implemented (`cr-3.11`); M-CB-FI-002 hardens the firmware checks. TID-118 → `interface:D-010`, `interfaceType: usb`, M-IF-D-005 (overvoltage / surge protection, isolation). The winners keep the measures of the general templates they displace (item 49). Examples: only USB interfaces change (D-006 → D-010); no example models a SoM or a locked debug port.

EMB-0 answers open decision 1 of `TARAflow_ThreatEnrichment.md` (local copy vs. API) for EMB3D: local, because TARAflow is an offline Electron app and the reference must be reproducible in the audit trail. Adding templates (EMB-2) changes what the generator produces — it falls under the catalogue-divergence handling (catalogue version stamp, sync banner).

---

## 5. Catalogue findings made during the mapping

Not caused by EmbedRisk, but found while checking the ChipBoundary templates. Each is a small, separate fix.

- **F-1 — `chipType` value mismatch** (**fixed** in 0.21 patch 22: `"se"`; a test checks every catalogue `chipType` against the model type). `shared/threats-physical.json` I-013 and I-016 list `"secure_element"` in `context.chipType`; the model value is `"se"` (`ChipBoundaryProperties.chipType`). The condition never matches, so a secure element never receives these two templates via `chipType`.
- **F-2 — `sideChannelProtection` has no model field** (**fixed** in 0.21 patch 23, option 3 of the review: the field is added — `none` / `basic` / `certified`, optional, no default — but it never drops a threat (transducer design P7): the context key leaves I-013 – I-016 and the matching, the elimination rule (which dropped every I threat of a certified chip) is removed, and the value marks the side-channel countermeasures implemented through `implemented-controls-mapper.ts` — certified: `M-CB-I-001`, `M-CB-SCA-001` – `003`; basic: `M-CB-I-001` — patch 29 after the review of patch 23: the board-level potting `M-CB-SCA-004` is not part of a chip certification, and constant-time cryptography `M-CB-SCA-003` is a property of the firmware, not of a chip without an evaluation. The threat stays as residual risk with the certification as evidence). The catalogue context (I-013..I-016), `threat-catalog-service.ts` and `threat-elimination-filter.ts` (`"certified"` eliminates side-channel I threats) read `sideChannelProtection`, but `ChipBoundaryProperties` does not declare it and `chip-boundary-form.tsx` does not offer it. The value is always absent → treated as `"none"`; the elimination is unreachable. Either add the field (with a field-purpose register entry) or remove the context key and the rule.
- **F-3 — probable duplicate side-channel threat** (**checked** in 0.21 patch 21: no duplicate — both templates are candidates, the generator emits one threat per element and STRIDE category, the more specific I-013; no change). **Corrected in patch 29 (item 47, review of patch 21):** the check missed that I-014 – I-016 could never win — same constraint key as I-013, a subset of its chip types, later in the catalogue — so the EM, timing and probing countermeasures were never proposed. Now one side-channel template per chip type with every countermeasure that fits it: I-013 `se` (power analysis, bus probing), I-014 `fpga` (+ EM), I-015 `mcu` (+ timing); I-016 is gone. A catalogue guard (`catalog-unreachable-templates.test.ts`) reports templates that can never win. Patch 30 (item 48): the embedded chip templates T-002 / T-003 / I-002 / E-004 that never win stay as manual alternatives in the create-threat dialog; their measures are merged into T-001 / I-001 / E-003. On a chip the T slot usually goes to the gap template T-005 (`cryptoStandard` not assessed); patch 31 (item 49) makes it propose the measures of embedded T-001 it displaces (debug lock, readback protection, bitstream encryption, supply chain), and the side-channel templates those of embedded I-001. `embedded/threats-information.json` I-001 (side-channel key extraction, any ChipBoundary) and `shared/threats-physical.json` I-013 (power side channel, `mcu`/`fpga`) both fire for an MCU chip boundary. Verify with a generation run; if confirmed, narrow I-001 or merge.

---

## 6. Decisions needed

| # | Decision | Options | State |
|---|---|---|---|
| D1 | Point 1 at all? | consistency check (§2.3) / not now | **after 1.0** (user 2026-12-02), once the prAA drafts are checked |
| D2 | Which SL-T drives the attacker (Q1-a) | max over FRs / per STRIDE → FR / project-wide choice | open |
| D3 | Check on attack-tree leaves (Q1-c) | yes / aggregated risk only | open |
| D4 | 4-1 prAA compliance profile | after draft review / merged with EN 40000-1-2 profile / no | open — note: `doc/design/Done/RegulationCompliance/iec-62443-4-2-cra-coverage.md` lists the 62443-4-1 process requirements as "out of scope (external)"; a 4-1 profile would revise that decision |
| D5 | EMB3D as Level 1 source | yes (EMB-0..3) / references only (EMB-1) / no | **partly decided** (user 2026-12-02): EMB-2a in 0.21, EMB-2b in 0.22, EMB-0/1/3 in 1.x |
| D6 | Property extensions (EMB-4) | which of the four clusters, in which order | not before 1.0 |
| D7 | F-1..F-3 | fix now as separate patches / with EMB-2 | **decided** (user 2026-12-02): 0.21, three separate commits |

---

## Appendix A — EMB3D threat mapping (first pass)

Template ids refer to `features/threats/services/catalog/threats/**` (folder in brackets where ids repeat across folders).

| TID | EMB3D threat | Result | Model anchor | TARAflow template / gap |
|---|---|---|---|---|
| TID-101 | Power Consumption Analysis Side Channel | Covered | ChipBoundary | I-013 / I-014 / I-015 side channel per chip type (shared/physical); I-001 (embedded) |
| TID-102 | Electromagnetic Analysis Side Channel | Covered | ChipBoundary | I-014 (FPGA) / I-015 (MCU) side channel — EM countermeasure M-CB-SCA-002 |
| TID-103 | Microarchitectural Side Channels | Covered (0.21) | ChipBoundary `chipType: som` | I-018 (shared/physical) — microarchitectural side channel on a system-on-module, M-CB-MA-001 |
| TID-105 | Hardware Fault Injection – Control Flow Modification | Covered (0.21) | ChipBoundary `debugInterfaceLocked: true` | E-012 (shared/physical) — fault injection on a chip whose debug port is locked, M-CB-FI-001 / -002; `tamperProtection: active` marks M-CB-FI-001 implemented |
| TID-106 | Data Bus Interception | Covered | ChipBoundary / DataFlow `on_board` | I-013 – I-015 bus probing (M-CB-SCA-004), I-017 on-board bus eavesdropping |
| TID-107 | Unauthorized Direct Memory Access (DMA) | Partial | DataStore `shared_memory` + `direct_access` | I-005/T-013 isolation bypass; DMA-capable bus masters not modelled |
| TID-108 | ROM/NVRAM Data Extraction or Modification | Covered | DataStore `flash`/`eeprom`/`nvram` | I-003, T-005 (embedded) |
| TID-109 | RAM Chip Contents Readout | Property missing | DataStore `technology` | no external RAM value (`dram`) → no cold-boot readout |
| TID-110 | Hardware Fault Injection – Data Manipulation | Property missing | DataStore `technology` | needs `dram`/DDR value → Rowhammer-type data manipulation |
| TID-111 | Untrusted External Storage | Covered | PhysicalBoundary `removableMediaAccessible` | T-003, I-006 (shared/physical) |
| TID-113 | Unverified Peripheral Firmware Loaded | Partial | peripheral modelled as own ChipBoundary | T-001 secure-boot bypass fires on the peripheral chip; host-loaded peripheral FW not expressed |
| TID-114 | Peripheral Data Bus Interception | Covered | DataFlow `spi`/`i2c`/`uart`/`can`/`lin` | per-interaction I-001/T-002, per-element T-014 |
| TID-115 | Firmware/Data Extraction via Hardware Interface | Covered | ChipBoundary debug; Interface `jtag`/`swd`/`serial` | I-002 (embedded), per-interaction I-002 |
| TID-116 | Latent Privileged Access Port | Covered | Interface `serviceAccessPolicy` | gap T-002/T-003 |
| TID-118 | Weak Peripheral Port Electrical Damage Protection | Covered (0.21) | Interface `usb` | D-010 (shared/interface) — electrical overstress through the USB port, M-IF-D-005 |
| TID-119 | Latent Hardware Debug Port Allows Memory/Code Manipulation | Covered | ChipBoundary debug; PhysicalBoundary `debugInterfaceAccessible` | E-001 (embedded), E-011, per-interaction T-003/E-004 |
| TID-201 | Inadequate Bootloader Protection and Verification | Covered | Process `bootloader`; ChipBoundary `secureBootEnabled` | E-005, T-001 (embedded) |
| TID-202 | Exploitable System Network Stack Component | Covered | Process `protocol_stack` | D-003, T-006 (embedded), E-001 (general) |
| TID-203 | Malicious OS Kernel Driver/Module Installable | Template missing | Multiprocess `operatingSystem` | no loadable-kernel-module template |
| TID-204 | Untrusted Programs Can Access Privileged OS Functions | Covered | Process `privilegeLevel` | E-001 (general) |
| TID-205 | Existing OS Tools Maliciously Used for Device Manipulation | Template missing | Multiprocess `operatingSystem` | no living-off-the-land (OS tool misuse) template |
| TID-206 | Memory Management Protections Subverted | Partial | DataStore `shared_memory` | I-005/T-013 cover shared memory; OS/MMU protection not modelled |
| TID-207 | Container Escape | Property missing | – | no container property |
| TID-208 | Virtual Machine Escape | Property missing | – | no hypervisor property |
| TID-209 | Host Can Manipulate Guest Virtual Machines | Property missing | – | no hypervisor property |
| TID-210 | Device Vulnerabilities Unpatchable | Template missing | Multiprocess `updateMechanism: none` | gap template missing (unpatchable vulnerabilities) |
| TID-211 | Device Allows Unauthenticated Firmware Installation | Covered | Multiprocess `updateMechanism` | gap T-004 (unsigned update) |
| TID-212 | FW/SW Update Integrity Shared Secrets Extraction | Property missing | – | no property for update-integrity key type (shared secret vs. signature) |
| TID-213 | Faulty FW/SW Update Integrity Verification | Code level | – | implementation flaw in signature check |
| TID-214 | Secrets Extracted from Device Root of Trust | Covered | ChipBoundary `authenticatorStorage` | gap I-001; I-001/I-013 side channel |
| TID-215 | Unencrypted SW/FW Updates | Template missing | Multiprocess `updateEncryption: none` | property exists, no template consumes it |
| TID-216 | Firmware Update Rollbacks Allowed | Property missing | – | no anti-rollback property |
| TID-217 | Remotely Initiated Updates Can Cause DoS | Template missing | Multiprocess `updateMechanism: signed_ota` / `updateDelivery` | no update-induced DoS template |
| TID-218 | Operating System Susceptible to Rootkit | Template missing | Multiprocess `operatingSystem` | no rootkit template |
| TID-219 | OS/Kernel Privilege Escalation | Covered | Process/Multiprocess | E-001 (general), E-004 (embedded) |
| TID-220 | Unpatchable Hardware Root of Trust | Property missing | – | no property for (im)mutable root of trust |
| TID-221 | Authentication Bypass By Message Replay | Covered | DataFlow | T-004 replay (general) |
| TID-222 | Critical System Service May Be Disabled | Covered | Process/Multiprocess | D-001, D-002, D-007 (general) |
| TID-223 | System Susceptible to RAM Scraping | Covered | Process | I-002 process memory disclosure |
| TID-224 | Excessive Access via Software Diagnostic Features | Partial | Interface `serviceAccessPolicy` / `operationalState` | only if the diagnostic feature is modelled as an interface |
| TID-225 | Logs can be manipulated on the device | Covered | Process | R-003 audit log tampering |
| TID-226 | Device leaks security information in logs | Template missing | Process `errorHandling: verbose` | property exists, no log-leak template |
| TID-301 | Applications Binaries Modified | Covered | Process (embedded technologies) | T-004 (embedded) |
| TID-302 | Install Untrusted Application | Property missing | – | no property for deployable custom programs (PLC logic, apps) |
| TID-303 | Excessive Trust in Offboard Management/IDE Software | Partial | Multiprocess `systemClass: workstation` | per-interaction T-005 (compromised source) |
| TID-304 | Manipulate Runtime Environment | Covered | Process | E-003 environment manipulation |
| TID-305 | Program Executes Dangerous System Calls | Property missing | – | custom-program execution model not modelled |
| TID-306 | Sandboxed Environments Escaped | Property missing | – | sandbox not modelled |
| TID-307 | Device Code Representations Inconsistent | Property missing | – | program upload/download not modelled |
| TID-308 | Code Overwritten to Avoid Detection | Property missing | – | program upload/download not modelled |
| TID-309 | Device Exploits Engineering Workstation | Covered | DataFlow (response path) | per-interaction E-002 response manipulation |
| TID-310 | Remotely Accessible Unauthenticated Services | Covered | DataFlow `endpointAuthentication` | S-001 (general), per-interaction S-001 |
| TID-311 | Default Credentials | Template missing | Process/Multiprocess `defaultCredentials: universal` | property exists, no template consumes it |
| TID-312 | Credential Change Mechanism Can Be Abused | Template missing | `authenticatorChangeable` | property exists, no template |
| TID-313 | Unauthenticated Session Changes Credential | Code level | – | implementation flaw |
| TID-314 | Passwords Can Be Guessed Using Brute-Force Attempts | Template missing | `loginLockout: none`, `passwordStrength: none` | properties exist, no brute-force template |
| TID-315 | Password Retrieval Mechanism Abused | Code level | – | implementation flaw |
| TID-316 | Incorrect Certificate Verification Allows Authentication Bypass | Property missing | DataFlow `serverTrustValidation` (planned) | see server-trust-validation-in-taraflow.md |
| TID-317 | Predictable Cryptographic Key | Partial | ChipBoundary `cryptoStandard` | gap T-005 |
| TID-318 | Insecure Cryptographic Implementation | Covered | ChipBoundary `cryptoStandard` | gap T-005 |
| TID-319 | Cross Site Scripting (XSS) | Code level | – | web vulnerability class (CWE level) |
| TID-320 | SQL Injection | Code level | – | web vulnerability class; T-006 data store injection is the model-level anchor |
| TID-321 | HTTP Application Session Hijacking | Covered | Process | S-003 session hijacking |
| TID-322 | Cross Site Request Forgery (CSRF) | Code level | – | web vulnerability class |
| TID-323 | Path Traversal | Code level | – | web vulnerability class |
| TID-324 | HTTP Direct Object Reference | Covered | Process | E-002 insecure direct object reference |
| TID-325 | HTTP Injection/Response Splitting | Code level | – | web vulnerability class |
| TID-326 | Insecure Deserialization | Code level | – | language/library vulnerability class |
| TID-327 | Out of Bounds Memory Access | Code level | – | memory-safety class; D-002 malformed input is the model-level anchor |
| TID-328 | Hardcoded Credentials | Template missing | `defaultCredentials` / `authenticatorStorage: software_only` | no hardcoded-credential template |
| TID-329 | Improper Password Storage | Template missing | DataStore encryption at rest | no password-storage template |
| TID-330 | Cryptographic Timing Side-Channel | Covered | ChipBoundary `chipType: mcu` | I-015 (MCU) side channel — constant-time countermeasure M-CB-SCA-003 |
| TID-401 | Undocumented Protocol Features | Code level | – | protocol implementation property, no model anchor |
| TID-404 | Remotely Triggerable Deadlock/DoS | Covered | Process | D-002 crash via malformed input |
| TID-405 | Network Stack Resource Exhaustion | Covered | Process/Multiprocess | D-001 (general), D-001 (embedded) |
| TID-406 | Unauthorized Messages or Connections | Covered | DataFlow `endpointAuthentication` | S-001, per-interaction T-001 |
| TID-407 | Missing Message Replay Protection | Covered | DataFlow | T-004 replay |
| TID-408 | Unencrypted Sensitive Data Communication | Covered | DataFlow `encryptionInTransit` | I-003 eavesdropping |
| TID-410 | Cryptographic Protocol Side Channel | Code level | – | crypto protocol implementation (e.g. padding oracle) |
| TID-411 | Weak/Insecure Cryptographic Protocol | Partial | ChipBoundary `cryptoStandard` | gap T-005; no crypto-strength property on DataFlow |
| TID-412 | Network Routing Capability Abuse | Template missing | Multiprocess `systemClass: gateway` | no routing-abuse template |
