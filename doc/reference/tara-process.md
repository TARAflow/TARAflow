# The TARA Process in TARAflow

This document describes the formal Threat Analysis and Risk Assessment (TARA) process that TARAflow implements: what happens in each phase, what goes in, what comes out, and which tab of TARAflow does the work.

The goal of the process is **traceability**: for every measure you can show which risk it reduces, which threat and asset the risk belongs to, where in the architecture the threat applies and why the remaining risk is acceptable. Every phase below adds one link to that chain.

![TARAflow formal threat modeling and risk workflow](../images/TARAflow-Workflow.png)

*Figure 1 — Phases, artefacts and the re-assessment cycle. Source: [`../images/TARAflow-Workflow.drawio`](../images/TARAflow-Workflow.drawio). The hazard analysis (step 0.3) is not drawn in the figure yet.*

---

## Overview

| Phase | Name | TARAflow tab | Main output |
|---|---|---|---|
| 0 | Project initialisation | General, Hazard | Project and context profile, regulation preset, hazard list |
| 1 | DFD modeling | DFD | Validated, leveled DFD with element properties and asset relations |
| 2 | Asset definition | Assets | Asset table with impact ratings, security goals (CIANAAA), safety rating |
| 3 | Threat analysis | Threats | Threat table with proposed mitigations and verifications |
| 4 | Attack trees | Attack Tree | Attack trees with rated paths |
| 5 | Risk assessment | Risk | Risk register with treatment, priority, selected measures and residual risk |
| 6 | Validation and governance | Documentation, Audit, Compliance, Integration | Report, signed audit trail, compliance matrix, tracker tickets |
| ↻ | Re-assessment | all | Next iteration when a trigger fires |

The phases are a logical order, not a waterfall. A TARA is iterative: teams return to earlier phases whenever later work reveals a gap (see [Re-assessment](#re-assessment-cycle)).

---

## Phase 0 · Project initialisation

**Goal:** fix the scope and the rules of the analysis before modeling anything.

**Inputs:** product description, intended use and environment, applicable regulations, known safety analysis (risk assessment to ISO 12100, FMEA, hazard list).

**Activities**

| Step | What | Where |
|---|---|---|
| 0.1 | Name, version, responsible role, system description and context | General |
| 0.2 | Set the tags: industry, platform and **regulation**. The regulation tag selects the regulation preset (below). | General |
| 0.3 | For safety-relevant products: record or import the hazards (CSV, XLSX/ODS or TARAflow JSON), each with severity and who is endangered | Hazard |

**Regulation presets** — chosen by the regulation tag, they configure how risks are rated:

| Preset | Likelihood method | Typical use |
|---|---|---|
| Standard | Weighted mean of TARAflow likelihood factors | General products, IEC 62443 without a mandated method |
| ISO/SAE 21434 | ISO 18045 attack potential (score table); attack trees central | Automotive |
| EN 50742 Approach A | Annex B attack potential AP = (EL × WoO) + AC, mapped to a Security Risk Severity Level (SRSL) | Machinery, safety functions |
| EN 50742 Approach B | IEC 62443 compliance subset, evaluated in the Compliance tab | Machinery |
| ETSI TVRA | ETSI TS 102 165-1 weighted attack potential (score table) | Telecom, ETSI-oriented projects |

Changing the regulation preset later changes how every risk is rated. Decide it here; a later change is a re-assessment trigger.

**Output:** project and context profile, regulation preset, hazard list (if safety-relevant).

---

## Phase 1 · DFD modeling

**Goal:** a data flow diagram that shows every component, data flow and boundary relevant to security — the map on which all threats are placed.

**Inputs:** architecture documentation, interface list, hardware block diagram, the profile from Phase 0.

**Activities**

1. **System context first.** Draw a top-level page with the product as one or more **Multiprocesses**, the external entities (operators and service staff as stick figures) and the neighbouring systems, each in its trust boundary.
2. **Decompose.** Give each Multiprocess that needs detail a child page; leave the others as black boxes (`noChildPage`). Flows that enter a Multiprocess on the top page must reappear on its child page (leveled DFD).
3. **Elements.** Processes, data stores, external entities, sensors and actuators.
4. **Boundaries.** Trust boundaries (who trusts whom), chip boundaries (hardware isolation) and physical boundaries (who can physically reach it). See the [property guide](dfd-element-properties-guide.md#4--three-kinds-of-boundaries).
5. **Interfaces.** Every physical or logical port where a flow crosses a chip or physical boundary — including debug ports (JTAG, SWD, UART).
6. **Data flows.** Label each flow by the [labeling convention](dataflow-labeling-convention_v3.md): verb and tag, `[req_resp]` where useful, the DF id underneath.
7. **Properties.** Fill in the element properties; they decide which threats apply. Reference: [dfd-element-properties.en.md](dfd-element-properties.en.md).
8. **Asset relations.** Link elements to the assets they store, process, transport or are ([asset relations](taraflow-asset-relations.md)).

**Validation checklist**

| Check | |
|---|---|
| All system components and external entities are in the DFD | ☐ |
| Every data flow has a unique id and a label by the convention | ☐ |
| All trust, chip and physical boundaries are drawn | ☐ |
| Every boundary crossing goes through an interface | ☐ |
| Every Multiprocess either has a balanced child page or is marked as black box | ☐ |
| The DFD tab shows no errors or warnings | ☐ |
| All elements are described and their key properties are set | ☐ |
| The DFD matches the architecture documentation and is versioned | ☐ |

**Output:** validated DFD, element descriptions, element–asset relations.

---

## Phase 2 · Asset definition

**Goal:** know what is worth protecting and how bad its loss would be.

**Inputs:** validated DFD, element descriptions, hazard list.

**Activities**

1. **Inventory.** Record the assets by category: data, function, process, system, infrastructure, physical, service, human, environment. Safety functions are assets; interfaces can be assets too.
2. **Impact ratings.** Rate each asset against the configured impact criteria (e.g. safety, financial, operational, privacy). The criteria configured here are the impact factors of every risk later — the same set for all risks, so risks stay comparable.
3. **Security goals.** Assign the protection goals per asset: Confidentiality, Integrity, Availability, Non-repudiation, Authenticity, Authorization, Accountability (**CIANAAA**).
4. **Safety rating.** For safety-relevant assets: derive or set the harm rating from the hazards. How this works is described in [taraflow-safety-model.md](taraflow-safety-model.md).
5. **Asset-to-asset relations** where one asset depends on another ([asset-to-asset relations](taraflow-asset-to-asset-relations.md)).

**Output:** asset table with impact ratings, security goals and safety rating.

---

## Phase 3 · Threat analysis

**Goal:** a complete, reproducible list of threats against the modeled system.

**Inputs:** DFD with properties, asset table.

**Activities**

1. **Generate.** TARAflow generates STRIDE threats from the model:
   - **per element** — threats against a single element (e.g. `P1.4-T-1`: Tampering with process P-1.4);
   - **per interaction** — threats against a data flow crossing a boundary, in a direction (e.g. `RM-DF4-T-IN-1`);
   - **from attack trees** — threats from asset-anchored attack tree paths (Phase 4).
   Which threats appear depends on the element type, its properties, its boundaries and its asset relations.
2. **Review.** Check every generated threat: does it apply? Complete the description (actor, attack, affected asset).
3. **Mitigations and verifications.** Each threat comes with proposed mitigations from the catalogue and the verifications that prove them. Keep the suitable ones; add your own.
4. **Exclusions** are allowed only with a rationale.

**Output:** threat table with threat id, description, actor, asset, proposed mitigations and verifications.

---

## Phase 4 · Attack trees

**Goal:** analyse in depth the threats where a list is not enough — high-impact assets, unclear feasibility, multi-step attacks.

The Attack Tree tab is **central for ISO/SAE 21434** and **optional** for the other presets.

**Activities**

1. Derive attack goals from high-impact assets and threats.
2. Model the tree: goal at the root, steps as AND/OR nodes, concrete actions as leaves.
3. Rate the feasibility of each leaf (method by preset); TARAflow aggregates it along the paths.
4. Record the mitigations and verifications per path.

**Feedback loop with Phase 3.** Compare the paths with the STRIDE threats. A path without a matching threat, or a threat no tree explains, is a gap: return to Phase 3 and close it, then continue.

**Output:** attack trees with rated paths; additional threats from asset-anchored paths.

---

## Phase 5 · Risk assessment

**Goal:** decide, for every threat, how big the risk is and what to do about it.

**Inputs:** threat table, attack trees, asset impact ratings, regulation preset.

**Activities**

1. **Likelihood.** Rate the likelihood factors by the method of the preset. Where an attack tree exists, its path rating feeds the likelihood.
2. **Impact.** Taken from the impact ratings of the affected asset (Phase 2).
3. **Risk.** Risk = likelihood × impact, placed in the risk matrix. For **EN 50742 Approach A** the attack potential and the severity of the safety function give the **SRSL** per safety function and interface.
4. **Treatment** per risk: *eliminate*, *reduce*, *accept*, *transfer* or *share*.
5. **Priority** (MoSCoW): *Must*, *Should*, *Could*, *Won't*. A *Won't* always needs a written justification.
6. **Measures.** Select the mitigations that implement the treatment, with their implementation status and verification.
7. **Residual risk.** Rate the risk after the measures and check it against the acceptance criteria.

**Output:** risk register — threat, asset, risk before, treatment, priority, measures, risk after, owner, status.

---

## Phase 6 · Validation and governance

**Goal:** make the result reviewable, approvable and provable.

**Activities**

| Step | What | Where |
|---|---|---|
| 6.1 | **Cost–benefit check** of the selected measures: effectiveness, implementation and operating cost, regulatory effect, usability | Risk |
| 6.2 | **Validate *Won't* decisions.** A *Won't* on a risk with high or critical impact needs evidence that the residual risk is acceptable — typically an attack tree showing that the paths are expensive or already controlled | Attack Tree, Risk |
| 6.3 | **Compliance.** Check the requirement matrix of the selected standard (IEC 62443-4-2, EN IEC 62443-4-2 / CRA, EN 50742 A or B): which requirements are met by which property or measure, which are open | Compliance |
| 6.4 | **Tickets.** Hand the measures to development through the connected issue tracker | Integration |
| 6.5 | **Report.** Generate the TARA documentation (Markdown, AsciiDoc, HTML, PDF, StrictDoc); the CLI `taraflow-report` produces the same in a build pipeline | Documentation |
| 6.6 | **Audit trail and sign-off.** Commit every review round as a signed `[TARA] <round>` commit with the required trailers; the risk owner signs off. The Audit Verification Engine (in the Audit tab, or the CLI `taraflow-verify` in CI) proves that the history is complete and signed by authorised people | Audit |

**Roles**

| Role | Responsibility |
|---|---|
| Security manager | Owns the process and the method |
| System owner | Technical assessment and implementation of measures |
| Risk owner | Accepts residual risks, signs off |
| Governance board | Release, escalation |

**Output:** report, compliance matrix, tickets, signed audit trail with sign-off.

---

## Re-assessment cycle

A TARA is never finished; it is kept current. When a trigger fires, return to the phase it affects and continue from there.

| Trigger | Example | Return to |
|---|---|---|
| Architecture change | New interface, new component, changed hardware | Phase 1 |
| New threats or vulnerabilities | CVE, CERT advisory, penetration test finding, incident | Phase 3 |
| New or changed assets | New function, changed protection need | Phase 2 |
| New or changed hazards | Updated safety analysis | Phase 0 (Hazard) |
| Regulatory change | New standard edition, new law, changed regulation tag | Phase 0, full re-assessment |
| Time | At least yearly | Review of all phases |

---

## Traceability chain

Each phase produces one link; together they answer the auditor's question *"Why does this measure exist, and is it enough?"*

```
Hazard ─▶ Asset (safety function) ─▶ DFD element / flow ─▶ Threat ─▶ Risk ─▶ Measure ─▶ Verification
                                                                       │
                                                                       ├─▶ Requirement (Compliance)
                                                                       └─▶ Signed review commit (Audit)
```

| Artefact | Created in | Used in |
|---|---|---|
| Project profile, regulation preset | 0 | all |
| Hazard list | 0 | 2, 5 |
| DFD, element properties, interfaces | 1 | 2, 3 |
| Element–asset relations | 1 | 2, 3 |
| Asset table, impact ratings, CIANAAA | 2 | 3, 5 |
| Threat table, proposed mitigations | 3 | 4, 5 |
| Attack trees | 4 | 3, 5, 6 |
| Risk register, treatment, measures | 5 | 6 |
| Report, compliance matrix, audit trail | 6 | re-assessment |
