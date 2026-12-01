# Building a TARAflow project with an AI assistant

This folder contains instructions for an AI assistant (Claude, ChatGPT, Copilot or similar) that guides you from "I have a product" to a reviewed TARAflow project. The assistant asks for what it needs, drafts each part of the analysis, and you review it phase by phase in TARAflow.

**The assistant drafts; you decide.** Every rating the assistant makes is a proposal with a rationale. Nothing counts as done until you have reviewed it in TARAflow.

> **Confidential material.** A TARA describes the weak points of a product: interfaces, debug ports, keys, protection measures. Give it only to an assistant your organisation has approved for such data (contract with the provider, customer NDA, or a model that runs on your own infrastructure). If in doubt, ask before you start — and never give the assistant passwords, tokens or private keys.

**TARAflow version:** 0.20.2-beta or later. Older versions cannot import a DFD with child pages (chat mode).

## How to start

1. Open a new conversation with your assistant.
2. Give it this folder: attach [`agent-guide.md`](agent-guide.md) and the files in [`phases/`](phases/), or — if the assistant can read this repository — point it to `doc/ai/`.
3. Paste the start prompt:

   > Read `doc/ai/agent-guide.md` and follow it. Guide me through a TARA of my product in TARAflow. Start with the capability check and Phase 0.

4. Answer the questions. Have your material at hand — see [What you should prepare](#what-you-should-prepare).

## How it works

The work follows the phases of the [TARA process](../reference/tara-process.md). For every phase the same loop runs:

```
 ┌─▶ Assistant asks ──▶ You provide material ──▶ Assistant drafts
 │                                                    │
 │                                                    ▼
 │   Assistant fixes ◀── You report back ◀── You import and review in TARAflow
 │         │
 └─────────┴──── until you approve the phase ──▶ next phase
```

| Phase | The assistant drafts | You review in TARAflow |
|---|---|---|
| 0 Project | Project profile, regulation tag, hazard list | General, Hazard |
| 1 DFD | System context and detail DFDs with properties | DFD — no errors or warnings left |
| 2 Assets | Assets, impact ratings, CIANAAA, asset relations | Assets, DFD asset panel |
| 3 Threats | Review of the generated threats, exclusions with rationale | Threats |
| 4 Attack trees | Trees for the critical assets, leaf ratings | Attack Tree |
| 5 Risks | Likelihood ratings, treatment, MoSCoW, measures, residual risk | Risk |
| 6 Governance | Won't justifications, compliance gaps, report check | Compliance, Documentation, Audit |

## What you should prepare

You do not need everything at the start; the assistant asks per phase. The more you have, the less it has to assume.

| Material | Needed in phase |
|---|---|
| Product description, intended use, operating environment | 0 |
| Applicable regulations (CRA, IEC 62443, EN 50742, ISO/SAE 21434, …) | 0 |
| Safety analysis (ISO 12100 risk assessment, FMEA, hazard list) | 0, 2 |
| Architecture or block diagram, list of interfaces and protocols, debug ports | 1 |
| Data stored on the device (configuration, keys, logs, firmware) | 1, 2 |
| Existing security measures (secure boot, TLS, authentication, …) | 1, 5 |
| Who operates and services the product, remote access | 1 |

## Two ways the assistant can work

| | Repository mode | Chat mode |
|---|---|---|
| Assistant can | read this repository and run Node (e.g. Claude Code, Copilot agent) | only read and write files in the conversation |
| It produces | a complete `.tara.json`, built with TARAflow's own services and checked with the results dump | import files per tab (DFD, assets, hazards, risks) |
| Reliability | high — TARAflow computes threats and risks | lower — check every import carefully |
| State | ready | usable, still limited: it works through the exports of your TARAflow (see [`agent-guide.md` § 4](agent-guide.md#chat-mode)); a reference of the import formats is in preparation |

The assistant tells you at the start which mode it can use.

## Files in this folder

| File | Content |
|---|---|
| [`agent-guide.md`](agent-guide.md) | Instructions for the assistant: role, rules, interaction loop, review gates |
| [`phases/`](phases/) | One file per phase: what to ask, what to draft, how to review: [0 Project](phases/0-project.md) · [1 DFD](phases/1-dfd.md) · [2 Assets](phases/2-assets.md) · [3 Threats](phases/3-threats.md) · [4 Attack trees](phases/4-attack-trees.md) · [5 Risks](phases/5-risks.md) · [6 Governance](phases/6-governance.md) |
| `reference/` | Formats and conventions the assistant needs *(in preparation)* |
| `templates/` | Questionnaire you can fill in beforehand *(in preparation)* |
