# Phase 4 — Attack trees

**Goal:** analyse in depth the attacks where a single threat is not enough.
**Process reference:** [tara-process.md § Phase 4](../../reference/tara-process.md#phase-4--attack-trees)
**TARAflow tab:** Attack Tree

Required for ISO/SAE 21434; optional for the other presets. Ask the user whether to do this phase. If they skip it, record that as an assumption.

## Ask

- Which assets are most critical (highest impact, safety functions)?
- Which multi-step attacks worry the user most (e.g. "manipulate the safety function remotely")?

## Draft

1. **Choose the goals:** two to five attack goals, each anchored to a high-impact asset.
2. **Build the trees:** goal at the root, intermediate steps as AND/OR nodes, concrete actions as leaves. Every leaf must be something an attacker can actually do on this product, on an element of the DFD.
3. **Rate the leaves** with the method of the preset (attack potential factors), with a rationale per leaf. Use the context of the model: exposure level, physical boundary, existing controls.
4. **Compare with Phase 3:** a path without a matching threat, or a threat no tree explains, is a gap — propose how to close it.

### How to rate leaves

- Rate the **cheapest realistic way** to do this step on this product.
- Consistency: the same action (e.g. "attach SWD probe") gets the same rating in every tree.
- Rationale example: `AI proposal: Needs the service password; it is the same on all devices and printed in the service manual → elapsed time < 1 day, layman with manual.`

## Review

| Part | Check |
|---|---|
| Facts | Every leaf is technically possible on this product. |
| Assumptions | Attacker knowledge and access assumed per leaf. |
| Proposals | Leaf ratings and the AND/OR structure. |
| TARAflow | The trees show the cheapest path the user would expect; gaps found against Phase 3 are closed. |

## Gate

The user approves the trees and the leaf ratings.
