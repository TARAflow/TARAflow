# Phase 3 — Threat analysis

**Goal:** a complete threat list that the user understands and agrees with.
**Process reference:** [tara-process.md § Phase 3](../../reference/tara-process.md#phase-3--threat-analysis)
**TARAflow tab:** Threats

TARAflow generates the threats from the DFD, the properties and the asset relations. Your job is not to write threats but to **review the generated ones** with the user and to find what the generator cannot know.

## Ask

- Ask the user to generate the threats and to send you the threat export (or, in repository mode, generate them yourself).
- Known attack scenarios, incidents, penetration test findings or CVEs for the components used?
- Which attackers are realistic: remote via network, insider, service technician, someone with physical access in the field?

## Draft

1. **Review list:** go through the generated threats element by element. For each group say whether it applies, with one sentence why. Pay special attention to threats on boundary-crossing flows, debug interfaces and safety functions.
2. **Corrections to the model:** if a threat is wrong because a property is wrong, correct the property (back to Phase 1) instead of excluding the threat.
3. **Exclusions:** only where a threat cannot apply in this system, each with a rationale (`AI proposal: …`). Excluding is not accepting a risk — risks are accepted in Phase 5.
4. **Gaps:** threats the generator could not know (business logic, supply chain, misuse of a legitimate function). Propose them; ask whether to model them as attack trees (Phase 4) or as additional threats.
5. **Mitigations:** for each relevant threat, check which proposed mitigations fit the product. Flag unsuitable ones (e.g. TLS on an on-chip bus) and say why.

## Review

| Part | Check |
|---|---|
| Facts | The attackers and scenarios match the product's real environment. |
| Assumptions | Exclusions rest on facts, not on hopes. |
| Proposals | Every exclusion rationale; the list of gaps; the unsuitable mitigations. |
| TARAflow | The threat count per element is plausible; no element with relations has zero threats. |

## Gate

The user approves the threat list. Remind them: a threat that is excluded here will not appear in the risk register.
