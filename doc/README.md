# TARAflow documentation

This folder contains everything about TARAflow that is not code.

| Folder | Content | Audience |
|---|---|---|
| [`reference/`](reference/) | How TARAflow works and how to model with it. These documents are kept current. | Users, analysts |
| [`reference-cases/`](reference-cases/) | Complete worked examples (smoke detector, CNC manufacturing system, infusion pump system) | Users, trainers |
| [`ai/`](ai/) | Instructions for an AI assistant that guides a user to a reviewed TARAflow project | Users, AI assistants |
| [`design/`](design/) | Design and implementation documents, sorted by status | Developers |
| [`images/`](images/) | Workflow and overview diagrams (`.drawio` sources with rendered `.png` / `.svg`) | All |
| [`Testing/`](Testing/) | Manual test checklists and recorded results | Developers, release |
| [`release-notes/`](release-notes/) | Release notes per version | All |

## Reference

| Document | Language | Topic |
|---|---|---|
| [tara-process.md](reference/tara-process.md) | EN | The formal TARA process: phases 0–6, inputs, outputs, tabs, re-assessment, traceability |
| [taraflow-safety-model.md](reference/taraflow-safety-model.md) | EN | How harm to persons is modeled, rated and carried into the security analysis |
| [taraflow-asset-relations.md](reference/taraflow-asset-relations.md) / [taraflow-asset-beziehungen.md](reference/taraflow-asset-beziehungen.md) | EN / DE | DFD element ↔ asset relationships (active-impact model). Keep both versions in sync. |
| [taraflow-asset-to-asset-relations.md](reference/taraflow-asset-to-asset-relations.md) / [taraflow-asset-zu-asset-beziehungen.md](reference/taraflow-asset-zu-asset-beziehungen.md) | EN / DE | Direct relationships between assets. Keep both versions in sync. |
| [taraflow-beziehungen-cheatsheet.md](reference/taraflow-beziehungen-cheatsheet.md) | DE | One-page cheat sheet for all relationships |
| [dataflow-labeling-convention_v3.md](reference/dataflow-labeling-convention_v3.md) | EN | How data flows are labeled (verbs, `[req_resp]`, DF ids) |
| [dfd-element-properties-guide.md](reference/dfd-element-properties-guide.md) | EN | Ideas behind the element properties: effect, unset values, EL/PEL, boundaries, rationales |
| [dfd-element-properties.en.md](reference/dfd-element-properties.en.md) / [dfd-element-properties.de.md](reference/dfd-element-properties.de.md) | EN / DE | All fields per element type with values and effect — **generated** (`npm run gen:property-reference`) |
| [Assetbasierte_Steuerung_Bedrohungsanalyse.md](reference/Assetbasierte_Steuerung_Bedrohungsanalyse.md) | DE | Asset-driven control of the threat analysis |
| [taraflow_prozess_sicherheit.md](reference/taraflow_prozess_sicherheit.md) | DE | How TARAflow keeps the model consistent and current |
| [safety_security_methods_vergleich_de.md](reference/safety_security_methods_vergleich_de.md) | DE | ISO 12100, EN 50742 and TARAflow compared |

## Design documents

`design/` is sorted by status. A document moves between the folders as its work progresses.

| Folder | Meaning |
|---|---|
| [`design/Open/`](design/Open/) | Planned, not started |
| [`design/InProgress/`](design/InProgress/) | Being implemented |
| [`design/Done/`](design/Done/) | Implemented; kept as rationale. Code comments refer to these documents. |
| [`design/Old/`](design/Old/) | Superseded or abandoned; kept for history only |

Inside each status folder, documents are grouped by area (`App`, `Asset`, `Attacktree`, `Audit`, `DFD`, `Doc`, `Hazard`, `Integration`, `RegulationCompliance`, `Release`, `Risk`, `Threat`, …).

New design and implementation documents are written in English.
