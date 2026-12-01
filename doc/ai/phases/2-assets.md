# Phase 2 — Asset definition

**Goal:** know what is worth protecting, which protection goals apply and how bad a loss would be.
**Process reference:** [tara-process.md § Phase 2](../../reference/tara-process.md#phase-2--asset-definition)
**TARAflow tabs:** Assets, DFD (asset panel)

## Ask

- Which functions of the product are critical for the customer (production, safety, availability)?
- Which data is confidential (recipes, keys, personal data, intellectual property)?
- What would a failure or a manipulation cost: injury, downtime, damage to the machine, recall, fines, reputation?
- Which safety functions are assets, and which hazards does each one protect against?

## Draft

1. **Assets** by category: data, function, process, system, infrastructure, physical, service, human, environment. Every safety function is an asset; interfaces can be assets too (EN 50742).
2. **Relations to the DFD:** which element stores, processes, transports or *is* the asset ([asset relations](../../reference/taraflow-asset-relations.md)). An asset without a relation produces no threats.
3. **Relations between assets** where one depends on another ([asset-to-asset relations](../../reference/taraflow-asset-to-asset-relations.md)).
4. **Security goals (CIANAAA)** per asset: which of Confidentiality, Integrity, Availability, Non-repudiation, Authenticity, Authorization, Accountability matter, and why.
5. **Impact ratings** against the configured criteria (safety, financial damage, operational, privacy, reputation, …), each with a rationale.
6. **Safety:** link safety functions to the hazards they contribute to; the harm rating follows from the [safety model](../../reference/taraflow-safety-model.md).

### How to rate impact

- Rate the **realistic worst consequence** for this product in its environment, not the worst imaginable in general.
- Same consequence, same rating across assets. If two assets differ, say why.
- Safety impact comes from the hazards; do not rate it lower than the hazard analysis says.
- Rationale example: `AI proposal: Manipulated calibration makes the detector miss smoke; hazard H-3 (fire spreads, persons in the hall) → safety impact high.`

## Review

| Part | Check |
|---|---|
| Facts | No important asset is missing; the categories are right. |
| Assumptions | Consequences assumed for confidentiality and availability are realistic. |
| Proposals | CIANAAA and impact ratings with their rationales; replace `AI proposal:` where you agree. |
| TARAflow | Every asset has at least one relation to a DFD element; the DFD tab still shows no warnings. |

## Gate

The user approves the asset table and the impact ratings. They decide how severe a risk can be — mistakes here shift every risk later.
