// A model for the threat-text language tests (0.22 items 5a / 5b,
// threat-text-language.md §8): the plant of the transducer golden test —
// general, embedded and transducer templates, element and interaction tables.
// Built for the test, never a customer file. Generates its threats with the UI
// in a given language — the writers' behaviour before step 3 — and builds the
// German and the mixed fixture from it.

import i18n from "i18n/services/i18n";
import { toReferenceGraph } from "app/utils/to-reference-graph";
import dfdService from "features/dfd/services/dfd-service";
import type { DFDGraph } from "features/dfd/models/dfd-graph-types";
import type { DFDProjectData } from "features/dfd/models/dfd-types";
import { DFDGraphAnalysisContext } from "features/dfd/adapters/dfd-graph-analysis-context";
import type { Threat, ThreatConfiguration, ThreatProjectData, ThreatTable } from "features/threats/models/threat-types";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import { interactionThreatGenerator } from "features/threats/services/per-interaction/interaction-generator";
import { flow, mxfile, node, page } from "./leveled-dfd-xml";

const xml = mxfile(page("top", "Plant",
  `<object label="Controller" type="trustboundary" id="tb"><mxCell vertex="1" parent="1" style="rounded=0;dashed=1;"><mxGeometry x="0" y="0" width="1000" height="900" as="geometry"/></mxCell></object>` +
  node("p1", "process", "Control Logic", "P-1", 100) +
  node("se1", "sensor", "Tank Temperature", "SE-1", 300) +
  node("ac1", "actuator", "Inlet Valve", "AC-1", 500) +
  node("ds1", "datastore", "Recipe Store", "DS-1", 700) +
  node("op", "externalentity", "Operator", "EE-1", 1500) +
  node("se2", "sensor", "Field Level Sensor", "SE-2", 1800) +
  flow("df1", "send temperature", "DF-1", "se1", "p1") +
  flow("df2", "send valve command", "DF-2", "p1", "ac1") +
  flow("df3", "read recipe", "DF-3", "ds1", "p1") +
  flow("df4", "set point", "DF-4", "op", "p1") +
  flow("df5", "send level", "DF-5", "se2", "p1")));
const el = (id: string, displayId: string, name: string, type: string, x: number, properties: object = {}) => ({ id, displayId, name, type, position: { x, y: 10 }, size: { width: 120, height: 60 }, properties });
const elements = [
  { ...el("tb", "TB-1", "Controller", "TrustBoundary", 0), size: { width: 1000, height: 900 } },
  el("p1", "P-1", "Control Logic", "Process", 100),
  el("se1", "SE-1", "Tank Temperature", "Sensor", 300, { location: "internal", redundancy: "none" }),
  el("ac1", "AC-1", "Inlet Valve", "Actuator", 500, { location: "internal", redundancy: "none" }),
  el("ds1", "DS-1", "Recipe Store", "DataStore", 700),
  el("op", "EE-1", "Operator", "ExternalEntity", 1500),
  el("se2", "SE-2", "Field Level Sensor", "Sensor", 1800),
] as never[];
const c = (id: string, displayId: string, name: string, from: string, to: string, properties: object = {}) => ({ id, displayId, name, from, to, properties });
const connections = [
  c("df1", "DF-1", "send temperature", "se1", "p1", { location: "field_cable", redundancy: "none" }),
  c("df2", "DF-2", "send valve command", "p1", "ac1", { location: "field_cable", redundancy: "none" }),
  c("df3", "DF-3", "read recipe", "ds1", "p1"),
  c("df4", "DF-4", "set point", "op", "p1"),
  c("df5", "DF-5", "send level", "se2", "p1", { location: "field_cable", redundancy: "none" }),
] as never[];

const graph = dfdService.saveDFDFromXml({ id: "tt", name: "Plant", phaseStatus: {}, dfd: { xml, elements, connections, assets: [] } } as unknown as DFDProjectData, xml).dfd.graph as DFDGraph;
const config = { activeMethod: "per-element", forceClassicMode: false, zeroTrustMode: false } as unknown as ThreatConfiguration;
export const textModelProject = {
  id: "tt",
  name: "Plant",
  phaseStatus: {},
  info: { tags: { domain: ["industrial"], platform: ["Embedded"], regulation: [], custom: [] } },
  dfdGraph: toReferenceGraph(graph),
  threats: { configuration: config, perElementTables: [], perInteractionTables: [], lastModified: "" },
  lastModified: "",
} as unknown as ThreatProjectData;

export interface TextModelTables {
  perElement: ThreatTable[];
  perInteraction: ThreatTable[];
}

/**
 * Both methods generated with the UI in `lang` (the UI language is restored
 * after); `projectLanguage` sets info.language — absent: the UI language
 * decides, as for a project without a language (0.22 item 5a).
 */
export async function generateTextModel(lang: "en" | "de", projectLanguage?: "en" | "de"): Promise<TextModelTables> {
  const before = i18n.language;
  await i18n.changeLanguage(lang);
  const project = projectLanguage
    ? ({ ...textModelProject, info: { ...textModelProject.info!, language: projectLanguage } } as ThreatProjectData)
    : textModelProject;
  try {
    return {
      perElement: elementThreatGenerator.generateThreatsForProject(project, config),
      perInteraction: interactionThreatGenerator.generateThreatsForProject(
        project,
        new DFDGraphAnalysisContext(graph),
        { ...config, activeMethod: "per-interaction" } as ThreatConfiguration,
      ),
    };
  } finally {
    await i18n.changeLanguage(before);
  }
}

const anchorOf = (t: Threat) => t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId;

/**
 * The mixed fixture: an English project in which a colleague with a German UI
 * regenerated P-1 (its per-element threats German), and one threat the
 * analyst customised (wording kept in any language).
 */
export async function mixedTextModel(): Promise<TextModelTables> {
  const en = await generateTextModel("en");
  const de = await generateTextModel("de");
  const germanOf = new Map(de.perElement.flatMap((t) => t.threats).map((t) => [`${anchorOf(t)}|${t.strideCategory}`, t]));
  const perElement = en.perElement.map((table) => ({
    ...table,
    threats: table.threats.map((t) => {
      if (anchorOf(t) === "P-1") {
        const g = germanOf.get(`${anchorOf(t)}|${t.strideCategory}`)!;
        return { ...t, threatDescription: g.threatDescription, attackDescription: g.attackDescription, causeDescription: g.causeDescription };
      }
      if (anchorOf(t) === "DS-1" && t.strideCategory === "T") {
        return { ...t, isTextCustomized: true, threatDescription: "Analyst: recipe store tampering via the service laptop" };
      }
      return t;
    }),
  }));
  return { perElement, perInteraction: en.perInteraction };
}
