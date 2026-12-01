# Phase 6 — Validation and governance

**Goal:** a result the risk owner can sign off and an auditor can follow.
**Process reference:** [tara-process.md § Phase 6](../../reference/tara-process.md#phase-6--validation-and-governance)
**TARAflow tabs:** Compliance, Documentation, Audit, Integration

## Ask

- Who is the risk owner who signs off?
- Is the project kept in a git repository with signed commits (Audit tab)? If not, should it be?
- Is an issue tracker connected for the measures (Integration tab)?

## Draft

1. **Won't validation:** for every *Won't* or *accept* on a risk with high or critical impact, a short justification: why the residual risk is acceptable, with the attack tree path or the existing controls as evidence.
2. **Compliance gaps:** ask the user to send the open requirements of the Compliance tab. For each, propose whether it is met by an existing property or measure (then the model is incomplete — say which property to set) or a real gap (then propose a measure).
3. **Report check:** ask the user to generate the report in the Documentation tab and read the summary; list anything that looks wrong or incomplete.
4. **Closing summary** (see [agent guide § 9](../agent-guide.md#9--at-the-end)): content of the project, ratings still marked `AI proposal:`, open assumptions, next steps.

## Review

| Part | Check |
|---|---|
| Facts | Compliance gaps are real gaps, not missing properties. |
| Assumptions | The open assumption list is complete and owned by someone. |
| Proposals | Won't justifications. |
| TARAflow | No rating is still marked `AI proposal:` — or the remaining ones are listed and accepted as open. |

## Gate

The risk owner signs off. With the Audit tab, this is a signed `[TARA]` review commit. The project is then the baseline for the next re-assessment.
