# Phase 5 — Risk assessment

**Goal:** a rated risk for every relevant threat, with a treatment, a priority, the measures and the residual risk.
**Process reference:** [tara-process.md § Phase 5](../../reference/tara-process.md#phase-5--risk-assessment)
**TARAflow tab:** Risk

This is the phase with the most proposals. Work in batches (one element or one boundary at a time) so the review stays manageable.

## Ask

- Acceptance criteria: which risk level is acceptable without measures? Who may accept a risk?
- Measures already implemented or planned (with release), and measures that are ruled out (cost, certification, hardware).
- For EN 50742 A: confirm the severity of each safety function (reversible / irreversible / fatal).

## Draft

Per risk:

1. **Likelihood factors** with the method of the preset; where an attack tree exists, its path rating is used. One rationale per risk, naming what makes the attack easier or harder here.
2. **Impact** comes from the asset (Phase 2) — do not re-rate it here. If it seems wrong, go back to Phase 2.
3. **Treatment:** *reduce* with concrete measures where the risk is above the acceptance level; *accept* only with a reason; *eliminate*, *transfer* or *share* where they really apply.
4. **Priority (MoSCoW):** *Must* for risks above the acceptance level and safety-relevant risks, *Should* and *Could* by risk level and cost. *Won't* only with a justification the user agrees with.
5. **Measures:** pick from the proposed mitigations that fit (Phase 3), with status (implemented / planned / open) and the verification that proves them.
6. **Residual risk:** rate the risk after the measures. If it is still above the acceptance level, say so — do not lower the rating to make it fit.

For EN 50742 A, check that every relevant risk has an SRSL and that the measures match the requirements of that level.

**Chat mode:** ask for a fresh risk export before every batch and return the whole file. The import replaces the complete risk register — a file made from an older export would undo the user's changes since then. Remind the user of this each time.

### How to rate likelihood

- Rate as the attacker the preset describes; use exposure level, physical access and existing controls from the model.
- Similar threats on similar elements get the same ratings. Present them as a group so the user can review them together.
- Say where you are unsure and what the rating depends on.

## Review

Hand over in batches. For each batch:

| Part | Check |
|---|---|
| Facts | Implemented measures really exist in the release under analysis. |
| Assumptions | Attacker profile and access per risk. |
| Proposals | Likelihood ratings, treatment, MoSCoW, measures, residual risk — replace `AI proposal:` where you agree. |
| TARAflow | The findings of the Risk tab are empty: no unrated risk, no *reduce* without a measure, no treatment or *Won't* without justification, no missing residual risk. |

## Gate

The user approves the risk register. List the risks still above the acceptance level and every *accept* and *Won't* — these need the risk owner's sign-off in Phase 6.
