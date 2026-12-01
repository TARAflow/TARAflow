# Phase 0 — Project initialisation

**Goal:** fix scope and rules of the analysis: what is analysed, against which regulation, with which hazards.
**Process reference:** [tara-process.md § Phase 0](../../reference/tara-process.md#phase-0--project-initialisation)
**TARAflow tabs:** General, Hazard

## Ask

Block 1 — the product

- What is the product, what does it do, who uses it, where is it installed?
- Which part is in scope of this TARA (whole machine, one controller, one module)? What is explicitly out of scope?
- Version or release the analysis applies to.

Block 2 — the rules

- Which regulations or standards must the result satisfy? (CRA, IEC 62443-4-1/-4-2, EN 50742, ISO/SAE 21434, ETSI EN 303 645, …)
- Industry and platform (e.g. Industrial / Embedded, OT).
- Is the product safety-relevant — can a successful attack lead to harm to persons?

Block 3 — safety (only if safety-relevant)

- Is there a risk assessment to ISO 12100, an FMEA or a hazard list? Ask for the file.
- Which safety functions exist (e.g. emergency stop, light curtain, smoke detection, safe torque off)?

## Draft

1. **Project profile:** name, version, description of the system and its intended use, scope and out-of-scope list.
2. **Tags:** domain, platform, regulation. The regulation tag selects the regulation preset and with it the rating method. Explain the choice in one sentence. If two method tags conflict (e.g. EN 50742 A and B, ISO 21434 and EN 50742), ask the user which one applies.
3. **Hazard list** (safety-relevant products only): per hazard a short label, description, ISO 12100 hazard type (mechanical, electrical, thermal, noise, vibration, radiation, material/substance, ergonomic, environment, combined, other), physical hazard potential (low / medium / high), reference to the source document, and whether it is in scope of this system. Take the hazards from the user's safety analysis; do not invent new ones. If you see a hazard that seems missing, list it as a question.

**Repository mode:** set `info` and `info.tags` in the project, add the hazards.
**Chat mode:** give the profile and tags as text for the General tab; give the hazards as a CSV with a header row for the Hazard tab import — the import lets the user map your columns to the hazard fields in a dialog (see [`agent-guide.md` § 4](../agent-guide.md#chat-mode)).

## Review

| Part | Check |
|---|---|
| Facts | Scope and out-of-scope are correct and complete. |
| Facts | The hazard list matches the safety analysis. |
| Assumptions | Every assumption about scope or environment is acceptable. |
| Proposals | The regulation tag and therefore the rating method are right. |
| TARAflow | General shows the expected regulation preset; the Hazard tab is active for a safety-relevant product and shows all hazards. |

## Gate

The user approves scope, regulation and hazard list. Changing the regulation later means re-rating every risk — say so before the gate.

## Common mistakes

- Scope too large ("the whole plant") — the DFD in Phase 1 becomes unmanageable. Suggest analysing one product, with neighbouring systems as external entities.
- Choosing a regulation because it sounds relevant, not because the product must comply with it.
