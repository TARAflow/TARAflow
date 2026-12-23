// Golden test of the threats on a sensor / actuator model (roadmap §3.2: "the
// concrete wrong cases → a golden test on such a model, then the generator
// changes"; transducer-threat-catalogue-design.md §2, phase 0). A model built
// for the test, never a customer file:
//
//   TB-1 Controller: P-1 Control Logic, SE-1 Tank Temperature, AC-1 Inlet Valve
//   outside every boundary: EE-1 Physical World, SE-2 Field Level Sensor,
//                           AC-2 Field Pump (location external)
//   physical couplings (medium physical): DF-1 world → SE-1, DF-4 AC-1 → world,
//                                         DF-5 world → SE-2
//   cyber flows (field cable, no redundancy): DF-2 SE-1 → P-1, DF-3 P-1 → AC-1,
//                                             DF-6 SE-2 → P-1, DF-7 P-1 → AC-2,
//                                             DF-8 SE-2 → AC-2 (neither end in a
//                                             boundary — F5)
//
// The lists below are what the generators produce — "<anchor>|<STRIDE>|<flow
// end>|<template>|<source>", in output order (source: the provenance badge of
// the threat table). Every change of results is a reviewed line in a diff.
// Phase 0 fixed (transducer design §2): F1 (the "properties" badge from the
// no-op transducer rule), F3 + F4 (cyber threats on the physical couplings
// DF-1 / DF-4 / DF-5, S / R threats of the physical world EE-1), F2 (DF-7 into
// AC-2: the flow's field_cable now wins over the actuator's location — T-006 /
// D-003 instead of T-001 / D-001), F5 (DF-8 between two transducers outside
// every boundary: per element had its threats, per interaction none — now
// both perspectives in "Unbounded Elements").
//
// Phase 3: AC-1 / AC-2 have no safeState — the weak value none_defined picks
// D-010 (no safe state reached) instead of the generic D-008.
//
// Phase 4 (per interaction, §7): the stimulus edges DF-1 / DF-5 get the
// receiver-side T-011 / D-006 (the world has no perspective); the sensor end of
// a readout S-005 / T-018, its consumer T-019; the actuator end of a command
// S-006 / T-020 / D-010. On the field cables DF-6 / DF-7 the transducer
// templates win the T slot over the cable template T-006 (siblings — roadmap §5,
// several threats per slot); DF-8 (sensor → actuator, a coupling) stays generic.
//
// A change of these lists is a change of the threat catalogue: bump
// THREAT_CATALOG_VERSION (threat-catalog-version.ts) — its guard test hashes
// fixtures without transducers and does not see it.

import { describe, expect, it } from "vitest";
import { toReferenceGraph } from "app/utils/to-reference-graph";
import dfdService from "features/dfd/services/dfd-service";
import type { DFDGraph } from "features/dfd/models/dfd-graph-types";
import type { DFDProjectData } from "features/dfd/models/dfd-types";
import { DFDGraphAnalysisContext } from "features/dfd/adapters/dfd-graph-analysis-context";
import type { Threat, ThreatConfiguration, ThreatProjectData, ThreatTable } from "features/threats/models/threat-types";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import { interactionThreatGenerator } from "features/threats/services/per-interaction/interaction-generator";
import { elementThreatSync } from "features/threats/services/per-element/element-sync";
import { interactionThreatSync } from "features/threats/services/per-interaction/interaction-sync";
import { getApplicableElementTemplates, getApplicableInteractionTemplates } from "features/threats/services/threat-catalog-service";
import { flow, mxfile, node, page } from "../fixtures/leveled-dfd-xml";
import { syncThreatsWithGraph } from "features/threats/services/sync-threats-with-graph";

const xml = mxfile(page("top", "Plant",
  `<object label="Controller" type="trustboundary" id="tb"><mxCell vertex="1" parent="1" style="rounded=0;dashed=1;"><mxGeometry x="0" y="0" width="1000" height="900" as="geometry"/></mxCell></object>` +
  node("p1", "process", "Control Logic", "P-1", 100) +
  node("se1", "sensor", "Tank Temperature", "SE-1", 300) +
  node("ac1", "actuator", "Inlet Valve", "AC-1", 500) +
  node("world", "externalentity", "Physical World", "EE-1", 1500) +
  node("se2", "sensor", "Field Level Sensor", "SE-2", 1800) +
  flow("df1", "heat", "DF-1", "world", "se1") +
  flow("df2", "send temperature", "DF-2", "se1", "p1") +
  flow("df3", "send valve command", "DF-3", "p1", "ac1") +
  flow("df4", "move", "DF-4", "ac1", "world") +
  flow("df5", "level", "DF-5", "world", "se2") +
  flow("df6", "send level", "DF-6", "se2", "p1") +
  node("ac2", "actuator", "Field Pump", "AC-2", 2100) +
  flow("df7", "send pump command", "DF-7", "p1", "ac2") +
  flow("df8", "trip pump on high level", "DF-8", "se2", "ac2")));
const el = (id: string, displayId: string, name: string, type: string, x: number, properties: object = {}) => ({ id, displayId, name, type, position: { x, y: 10 }, size: { width: 120, height: 60 }, properties });
const elements = [
  { ...el("tb", "TB-1", "Controller", "TrustBoundary", 0), size: { width: 1000, height: 900 } },
  el("p1", "P-1", "Control Logic", "Process", 100),
  el("se1", "SE-1", "Tank Temperature", "Sensor", 300, { location: "internal", redundancy: "none" }),
  el("ac1", "AC-1", "Inlet Valve", "Actuator", 500, { location: "internal", redundancy: "none" }),
  el("world", "EE-1", "Physical World", "ExternalEntity", 1500, { entityType: "physical_environment" }),
  el("se2", "SE-2", "Field Level Sensor", "Sensor", 1800),
  el("ac2", "AC-2", "Field Pump", "Actuator", 2100, { location: "external", redundancy: "none" }),
] as never[];
const c = (id: string, displayId: string, name: string, from: string, to: string, properties: object = {}) => ({ id, displayId, name, from, to, properties });
const connections = [
  c("df1", "DF-1", "heat", "world", "se1", { medium: "physical" }),
  c("df2", "DF-2", "send temperature", "se1", "p1", { location: "field_cable", redundancy: "none" }),
  c("df3", "DF-3", "send valve command", "p1", "ac1", { location: "field_cable", redundancy: "none" }),
  c("df4", "DF-4", "move", "ac1", "world", { medium: "physical" }),
  c("df5", "DF-5", "level", "world", "se2", { medium: "physical" }),
  c("df6", "DF-6", "send level", "se2", "p1", { location: "field_cable", redundancy: "none" }),
  c("df7", "DF-7", "send pump command", "p1", "ac2", { location: "field_cable", redundancy: "none" }),
  c("df8", "DF-8", "trip pump on high level", "se2", "ac2", { location: "field_cable", redundancy: "none" }),
] as never[];

const graph = dfdService.saveDFDFromXml({ id: "m", name: "Plant", phaseStatus: {}, dfd: { xml, elements, connections, assets: [] } } as unknown as DFDProjectData, xml).dfd.graph as DFDGraph;
const config = { activeMethod: "per-element", forceClassicMode: false, zeroTrustMode: false } as unknown as ThreatConfiguration;
const project = {
  id: "m",
  name: "Plant",
  phaseStatus: {},
  info: { tags: { domain: ["industrial"], platform: ["Embedded"], regulation: [], custom: [] } },
  dfdGraph: toReferenceGraph(graph),
  threats: { configuration: config, perElementTables: [], perInteractionTables: [], lastModified: "" },
  lastModified: "",
} as unknown as ThreatProjectData;

const line = (t: Threat) =>
  `${t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId}|${t.strideCategory}|${t.interactionContext?.victimRole ?? ""}|${t.templateId}|${t.source}`;
const lines = (tables: ThreatTable[]) => tables.flatMap((x) => x.threats).map(line);

const PER_ELEMENT = [
  "P-1|S||S-002|generated:classic",
  "P-1|T||T-001|generated:classic",
  "P-1|R||R-002|generated:classic",
  "P-1|I||I-001|generated:classic",
  "P-1|D||D-001|generated:classic",
  "P-1|E||E-001|generated:classic",
  "SE-1|S||S-003|generated:classic",
  "SE-1|T||T-015|generated:classic",
  "SE-1|D||D-007|generated:classic",
  "AC-1|S||S-004|generated:classic",
  "AC-1|T||T-016|generated:classic",
  "AC-1|D||D-010|generated:classic",
  "DF-2|T||T-009|generated:classic",
  "DF-2|I||I-003|generated:classic",
  "DF-2|D||D-004|generated:classic",
  "DF-3|T||T-009|generated:classic",
  "DF-3|I||I-003|generated:classic",
  "DF-3|D||D-004|generated:classic",
  "DF-6|T||T-009|generated:classic",
  "DF-6|I||I-003|generated:classic",
  "DF-6|D||D-004|generated:classic",
  "DF-7|T||T-009|generated:classic",
  "DF-7|I||I-003|generated:classic",
  "DF-7|D||D-004|generated:classic",
  "DF-8|T||T-009|generated:classic",
  "DF-8|I||I-003|generated:classic",
  "DF-8|D||D-004|generated:classic",
  "SE-2|S||S-003|generated:classic",
  "SE-2|T||T-015|generated:classic",
  "SE-2|D||D-007|generated:classic",
  "AC-2|S||S-004|generated:classic",
  "AC-2|T||T-016|generated:classic",
  "AC-2|D||D-010|generated:classic",
];

const PER_INTERACTION = [
  "DF-1|T|target|T-011|generated:classic",
  "DF-1|D|target|D-006|generated:classic",
  "DF-2|S|source|S-005|generated:classic",
  "DF-2|T|source|T-018|generated:classic",
  "DF-2|R|source|R-002|generated:classic",
  "DF-2|I|source|I-002|generated:classic",
  "DF-2|D|source|D-002|generated:classic",
  "DF-2|E|source|E-002|generated:classic",
  "DF-3|S|source|S-002|generated:classic",
  "DF-3|T|source|T-002|generated:classic",
  "DF-3|R|source|R-002|generated:classic",
  "DF-3|I|source|I-002|generated:classic",
  "DF-3|D|source|D-002|generated:classic",
  "DF-3|E|source|E-002|generated:classic",
  "DF-6|S|source|S-005|generated:classic",
  "DF-6|T|source|T-018|generated:classic",
  "DF-6|R|source|R-002|generated:classic",
  "DF-6|I|source|I-002|generated:classic",
  "DF-6|D|source|D-002|generated:classic",
  "DF-6|E|source|E-002|generated:classic",
  "DF-6|S|target|S-001|generated:classic",
  "DF-6|T|target|T-019|generated:classic",
  "DF-6|R|target|R-001|generated:classic",
  "DF-6|I|target|I-001|generated:classic",
  "DF-6|D|target|D-003|generated:classic",
  "DF-6|E|target|E-001|generated:classic",
  "DF-7|S|source|S-002|generated:classic",
  "DF-7|T|source|T-002|generated:classic",
  "DF-7|R|source|R-002|generated:classic",
  "DF-7|I|source|I-002|generated:classic",
  "DF-7|D|source|D-002|generated:classic",
  "DF-7|E|source|E-002|generated:classic",
  "DF-7|S|target|S-006|generated:classic",
  "DF-7|T|target|T-020|generated:classic",
  "DF-7|R|target|R-001|generated:classic",
  "DF-7|I|target|I-001|generated:classic",
  "DF-7|D|target|D-010|generated:classic",
  "DF-7|E|target|E-001|generated:classic",
  "DF-5|T|target|T-011|generated:classic",
  "DF-5|D|target|D-006|generated:classic",
  "DF-8|S|source|S-002|generated:classic",
  "DF-8|T|source|T-002|generated:classic",
  "DF-8|R|source|R-002|generated:classic",
  "DF-8|I|source|I-002|generated:classic",
  "DF-8|D|source|D-002|generated:classic",
  "DF-8|E|source|E-002|generated:classic",
  "DF-8|S|target|S-001|generated:classic",
  "DF-8|T|target|T-006|generated:classic",
  "DF-8|R|target|R-001|generated:classic",
  "DF-8|I|target|I-001|generated:classic",
  "DF-8|D|target|D-003|generated:classic",
  "DF-8|E|target|E-001|generated:classic",
];

describe("transducer threats — golden (phase 0)", () => {
  it("per element", () => {
    expect(lines(elementThreatGenerator.generateThreatsForProject(project, config))).toEqual(PER_ELEMENT);
  });

  it("per interaction: DF-8 (no boundary at either end) is filed under Unbounded Elements, like per element (F5)", () => {
    const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
    const tables = interactionThreatGenerator.generateThreatsForProject(project, new DFDGraphAnalysisContext(graph), iconfig);
    const ub = tables.filter((t) => t.threats.some((x) => x.dataFlow?.dataFlowId === "DF-8"));
    expect(ub.map((t) => [t.displayIdentifier, t.trustBoundaryName, t.trustBoundaryId])).toEqual([["[UB]", "Unbounded Elements", null]]);
    expect(ub[0].threats.every((x) => x.trustBoundaryId === null)).toBe(true);
  });

  it("per interaction", () => {
    const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
    expect(lines(interactionThreatGenerator.generateThreatsForProject(project, new DFDGraphAnalysisContext(graph), iconfig))).toEqual(PER_INTERACTION);
  });
});

describe("transducer threats — the physical couplings are out of scope everywhere (F3, F4)", () => {
  const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
  const withTables = (pe: ThreatTable[], pi: ThreatTable[]) =>
    ({ ...project, threats: { configuration: config, perElementTables: pe, perInteractionTables: pi, lastModified: "" } }) as unknown as ThreatProjectData;

  it("after generation both methods are in sync — no physical flow, no physical world reported as missing", () => {
    const pe = elementThreatGenerator.generateThreatsForProject(project, config);
    const pi = interactionThreatGenerator.generateThreatsForProject(project, new DFDGraphAnalysisContext(graph), iconfig);
    const element = elementThreatSync.checkSyncStatus(withTables(pe, pi), pe);
    const interaction = interactionThreatSync.checkSyncStatus(withTables(pe, pi), pi);
    expect([element.missingInThreats.elements.map((e) => e.displayId), element.missingInThreats.dataFlows.map((c) => c.displayId)]).toEqual([[], []]);
    expect(interaction.missingInThreats.dataFlows.map((c) => c.displayId)).toEqual([]);
  });

  it("classic mode too: the coupling is a fact of the model, not a generation module", () => {
    const classic = { ...config, forceClassicMode: true } as ThreatConfiguration;
    const anchors = (tables: ThreatTable[]) => new Set(lines(tables).map((l) => l.split("|")[0]));
    const pe = anchors(elementThreatGenerator.generateThreatsForProject(project, classic));
    const pi = anchors(interactionThreatGenerator.generateThreatsForProject(project, new DFDGraphAnalysisContext(graph), { ...classic, activeMethod: "per-interaction" } as ThreatConfiguration));
    for (const physical of ["DF-1", "DF-4", "DF-5", "EE-1"]) expect(pe.has(physical), `per element ${physical}`).toBe(false);
    // per interaction: the actuation into the world and the world itself stay empty (P4, F4); the
    // stimulus into a sensor (DF-1, DF-5) has its receiver-side threats since phase 4 (§7.2)
    for (const physical of ["DF-4", "EE-1"]) expect(pi.has(physical), `per interaction ${physical}`).toBe(false);
    expect(pi.has("DF-1") && pi.has("DF-5")).toBe(true);
  });
});

// Phase 3 (transducer design §6.1 / §6.2): the per-element templates that read
// the transducer facts. A second model, also built for the test:
//
//   TB-1 Cell: P-1 Cell Controller,
//     SE-1 Distance LiDAR (optical, no loss detection, diagnostics channel),
//     SE-2 Door Position (magnetic, loss detected),
//     AC-1 Robot Axis (motion, de-energize to safe — releases the brake),
//     AC-2 Coolant Valve (flow, holds its last state, config channel)
//   EE-1 Physical World: DF-1 world → SE-1 (active reflection),
//                        DF-2 world → SE-2 (passive stimulus)
//
// Expected: S-005 (false echo) on SE-1 only, T-018 / T-020 by stimulus domain,
// T-025 / T-026 by actuator class, I-006 on the two transducers that declare a
// disclosing channel (the base set widens to S, T, I, D), D-009 on the blinded
// optical sensor without loss detection, D-011 on the motion axis whose
// de-energized state is not safe, D-010 on the valve that holds its last state.
const xml3 = mxfile(page("top", "Cell",
  `<object label="Cell" type="trustboundary" id="tb"><mxCell vertex="1" parent="1" style="rounded=0;dashed=1;"><mxGeometry x="0" y="0" width="1300" height="900" as="geometry"/></mxCell></object>` +
  node("p1", "process", "Cell Controller", "P-1", 100) +
  node("se1", "sensor", "Distance LiDAR", "SE-1", 300) +
  node("se2", "sensor", "Door Position", "SE-2", 500) +
  node("ac1", "actuator", "Robot Axis", "AC-1", 700) +
  node("ac2", "actuator", "Coolant Valve", "AC-2", 900) +
  node("world", "externalentity", "Physical World", "EE-1", 1500) +
  flow("df1", "reflect", "DF-1", "world", "se1") +
  flow("df2", "field", "DF-2", "world", "se2") +
  flow("df3", "send distance", "DF-3", "se1", "p1") +
  flow("df4", "send door state", "DF-4", "se2", "p1") +
  flow("df5", "send axis command", "DF-5", "p1", "ac1") +
  flow("df6", "send valve command", "DF-6", "p1", "ac2")));
const elements3 = [
  { ...el("tb", "TB-1", "Cell", "TrustBoundary", 0), size: { width: 1300, height: 900 } },
  el("p1", "P-1", "Cell Controller", "Process", 100),
  el("se1", "SE-1", "Distance LiDAR", "Sensor", 300, { location: "internal", stimulusDomain: "optical", lossDetection: "none", secondaryChannelCapabilities: ["diagnostics"] }),
  el("se2", "SE-2", "Door Position", "Sensor", 500, { location: "internal", stimulusDomain: "magnetic", lossDetection: "detected_failsafe" }),
  el("ac1", "AC-1", "Robot Axis", "Actuator", 700, { location: "internal", actuatorClass: "motion", safeState: "de_energize_to_safe" }),
  el("ac2", "AC-2", "Coolant Valve", "Actuator", 900, { location: "internal", actuatorClass: "flow", safeState: "hold_last", secondaryChannelCapabilities: ["config"] }),
  el("world", "EE-1", "Physical World", "ExternalEntity", 1500, { entityType: "physical_environment" }),
] as never[];
const connections3 = [
  c("df1", "DF-1", "reflect", "world", "se1", { medium: "physical", couplingMode: "active_reflection" }),
  c("df2", "DF-2", "field", "world", "se2", { medium: "physical", couplingMode: "passive_stimulus" }),
  c("df3", "DF-3", "send distance", "se1", "p1", { location: "internal_bus" }),
  c("df4", "DF-4", "send door state", "se2", "p1", { location: "internal_bus" }),
  c("df5", "DF-5", "send axis command", "p1", "ac1", { location: "internal_bus" }),
  c("df6", "DF-6", "send valve command", "p1", "ac2", { location: "internal_bus" }),
] as never[];
const graph3 = dfdService.saveDFDFromXml({ id: "m3", name: "Cell", phaseStatus: {}, dfd: { xml: xml3, elements: elements3, connections: connections3, assets: [] } } as unknown as DFDProjectData, xml3).dfd.graph as DFDGraph;
const project3 = { ...project, id: "m3", name: "Cell", dfdGraph: toReferenceGraph(graph3) } as unknown as ThreatProjectData;
const transducerLines = (tables: ThreatTable[]) => lines(tables).filter((l) => /^(SE|AC)-/.test(l));

const PER_ELEMENT_PHASE3 = [
  "SE-1|S||S-005|generated:classic",
  "SE-1|T||T-018|generated:classic",
  "SE-1|I||I-006|generated:classic",
  "SE-1|D||D-009|generated:classic",
  "SE-2|S||S-003|generated:classic",
  "SE-2|T||T-020|generated:classic",
  "SE-2|D||D-007|generated:classic",
  "AC-1|S||S-004|generated:classic",
  "AC-1|T||T-025|generated:classic",
  "AC-1|D||D-011|generated:classic",
  "AC-2|S||S-004|generated:classic",
  "AC-2|T||T-026|generated:classic",
  "AC-2|I||I-006|generated:classic",
  "AC-2|D||D-010|generated:classic",
];

const PER_INTERACTION_PHASE4_PHYSICAL = [
  "DF-1|S|target|S-004",
  "DF-1|T|target|T-013",
  "DF-1|D|target|D-007",
  "DF-2|T|target|T-015",
  "DF-2|D|target|D-006",
];

describe("transducer threats — golden (phase 4, per interaction)", () => {
  const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
  const generated = () => lines(interactionThreatGenerator.generateThreatsForProject(project3, new DFDGraphAnalysisContext(graph3), iconfig));

  it("the stimulus edges: false echo only at the active sensor, the stimulus domain picks T, blinding without loss detection picks D", () => {
    expect(generated().filter((l) => /^DF-[12]\|/.test(l)).map((l) => l.split("|").slice(0, 4).join("|"))).toEqual(PER_INTERACTION_PHASE4_PHYSICAL);
  });

  it("the sensor end of a readout: rogue sensor and readout tampering (sender)", () => {
    const readout = generated().filter((l) => /^DF-[34]\|[ST]\|source/.test(l)).map((l) => l.split("|").slice(0, 4).join("|"));
    expect(readout).toEqual(["DF-3|S|source|S-005", "DF-3|T|source|T-018", "DF-4|S|source|S-005", "DF-4|T|source|T-018"]);
  });

  it("the measures of an interaction template mirror its per-element template (P1), plus the line measures it inherits", () => {
    const pe = (id: string) => getApplicableElementTemplates("T", "Sensor").find((t) => t.id === id)!;
    const pi = (id: string) => getApplicableInteractionTemplates("T", "receiver").find((t) => t.id === id && t.domain === "embedded")!;
    expect(pi("T-013").mitigations).toEqual(pe("T-018").mitigations);
    expect(pi("T-013").verifications).toEqual(pe("T-018").verifications);
  });
});

describe("transducer threats — golden (phase 3, per element)", () => {
  it("the templates follow the transducer facts", () => {
    expect(transducerLines(elementThreatGenerator.generateThreatsForProject(project3, config))).toEqual(PER_ELEMENT_PHASE3);
  });

  it("classic mode (modifiers skipped) keeps I-006 — the I comes from the base set, not a modifier", () => {
    const classic = { ...config, forceClassicMode: true } as ThreatConfiguration;
    const out = transducerLines(elementThreatGenerator.generateThreatsForProject(project3, classic)).filter((l) => l.includes("|I|"));
    expect(out.map((l) => l.split("|").slice(0, 4).join("|"))).toEqual(["SE-1|I||I-006", "AC-2|I||I-006"]);
  });

  it("the effective STRIDE set (read by the sync check) has I on the transducers with a disclosing channel, so they are not reported missing", () => {
    const ids = ["se1", "se2", "ac1", "ac2"].map((id) => [id, elementThreatGenerator.getEffectiveStrideCategories(project3.dfdGraph!.elementsById.get(id) as never, project3)]);
    expect(ids).toEqual([["se1", ["S", "T", "I", "D"]], ["se2", ["S", "T", "D"]], ["ac1", ["S", "T", "D"]], ["ac2", ["S", "T", "I", "D"]]]);
  });
});

// Phase 4, part 2 (transducer design §7.2 impact anchor, §7.4 Variant B): the
// cell of model 3 without the LiDAR's stimulus edge, with the robot axis
// moving into the world, and two assets on what the axis endangers:
//
//   SE-1 Distance LiDAR: no physical coupling feeds it (Variant B)
//   DF-7 AC-1 Robot Axis → EE-1 Physical World (physical actuation)
//   A-1 Operator safety → EE-1, A-2 Axis motion → DF-7
//
// Expected: per interaction, the LiDAR's physical surface (T, D) anchored on
// the sensor, from the per-element templates; SE-2 keeps its stimulus edge and
// gets none. A-1 / A-2 on every threat of the axis and of the command flow
// into it (DF-5) — both methods, and still after a graph sync; not on the
// valve (AC-2, no actuation modelled) or the readouts.
const xml4 = mxfile(page("top", "Cell",
  `<object label="Cell" type="trustboundary" id="tb"><mxCell vertex="1" parent="1" style="rounded=0;dashed=1;"><mxGeometry x="0" y="0" width="1300" height="900" as="geometry"/></mxCell></object>` +
  node("p1", "process", "Cell Controller", "P-1", 100) +
  node("se1", "sensor", "Distance LiDAR", "SE-1", 300) +
  node("se2", "sensor", "Door Position", "SE-2", 500) +
  node("ac1", "actuator", "Robot Axis", "AC-1", 700) +
  node("ac2", "actuator", "Coolant Valve", "AC-2", 900) +
  node("world", "externalentity", "Physical World", "EE-1", 1500) +
  flow("df2", "field", "DF-2", "world", "se2") +
  flow("df3", "send distance", "DF-3", "se1", "p1") +
  flow("df4", "send door state", "DF-4", "se2", "p1") +
  flow("df5", "send axis command", "DF-5", "p1", "ac1") +
  flow("df6", "send valve command", "DF-6", "p1", "ac2") +
  flow("df7", "move", "DF-7", "ac1", "world")));
const elements4 = elements3;
const connections4 = [
  ...connections3.filter((x) => (x as { id: string }).id !== "df1"),
  c("df7", "DF-7", "move", "ac1", "world", { medium: "physical" }),
] as never[];
const graph4 = dfdService.saveDFDFromXml({ id: "m4", name: "Cell", phaseStatus: {}, dfd: { xml: xml4, elements: elements4, connections: connections4, assets: [] } } as unknown as DFDProjectData, xml4).dfd.graph as DFDGraph;
const assets4 = { assets: [{ id: "A-1", name: "Operator safety", linkedElementIds: ["world"] }, { id: "A-2", name: "Axis motion", linkedElementIds: ["df7"] }] };
const project4 = { ...project, id: "m4", name: "Cell", dfdGraph: toReferenceGraph(graph4), assetDataRef: assets4 } as unknown as ThreatProjectData;

describe("transducer threats — phase 4, part 2: Variant B and the impact anchor", () => {
  const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
  const generate = (p: ThreatProjectData = project4) => interactionThreatGenerator.generateThreatsForProject(p, new DFDGraphAnalysisContext(graph4), iconfig);
  const withTables = (p: ThreatProjectData, pi: ThreatTable[]) =>
    ({ ...p, threats: { configuration: iconfig, perElementTables: [], perInteractionTables: pi, lastModified: "" } }) as unknown as ThreatProjectData;
  const sensorThreats = (tables: ThreatTable[]) => tables.flatMap((t) => t.threats).filter((t) => t.linkedElement?.elementType === "Sensor");

  it("the model: SE-1 has no stimulus edge, SE-2 has one, AC-1 moves into the world", () => {
    const flows = [...project4.dfdGraph!.connectionsById.values()].map((x) => `${x.displayId}:${x.from}→${x.to}`);
    expect(flows).not.toContain("DF-1:world→se1");
    expect(flows).toContain("DF-2:world→se2");
    expect(flows).toContain("DF-7:ac1→world");
  });

  it("Variant B: the surface of a sensor no physical coupling feeds is anchored on the sensor, from the per-element templates", () => {
    const tables = generate();
    expect(sensorThreats(tables).map(line)).toEqual(["SE-1|T||T-018|generated:classic", "SE-1|D||D-009|generated:classic"]);
    // filed in the sensor's trust boundary, with the flows of the cell
    const cell = tables.find((t) => t.threats.some((x) => x.dataFlow?.dataFlowId === "DF-5"))!;
    expect(tables.filter((t) => sensorThreats([t]).length > 0)).toEqual([cell]);
  });

  it("sync: in sync after generation; a removed surface threat is missing and comes back; a new stimulus edge makes it stale", () => {
    const tables = generate();
    const status = interactionThreatSync.checkSyncStatus(withTables(project4, tables), tables);
    expect([status.missingInThreats.elements, status.orphanedThreats.threatIds]).toEqual([[], []]);

    const without = tables.map((t) => ({ ...t, threats: t.threats.filter((x) => x.linkedElement?.elementType !== "Sensor") }));
    const missing = interactionThreatSync.checkSyncStatus(withTables(project4, without), without);
    expect(missing.missingInThreats.elements.map((e) => e.displayId)).toEqual(["SE-1"]);
    const synced = interactionThreatSync.synchronizeThreats(withTables(project4, without), new DFDGraphAnalysisContext(graph4), without, missing, { updateReferences: true, removeOrphaned: true });
    expect(sensorThreats(synced.threatData!.perInteractionTables).map(line)).toEqual(sensorThreats(tables).map(line));

    // model 3: DF-1 feeds SE-1 — the edge carries the surface now (Variant A)
    const stale = interactionThreatSync.checkSyncStatus(withTables(project3, tables), tables);
    expect(stale.orphanedThreats.threatIds.sort()).toEqual(sensorThreats(tables).map((t) => t.id).sort());
  });

  const assetsOf = (tables: ThreatTable[], anchor: string) =>
    [...new Set(tables.flatMap((t) => t.threats).filter((t) => (t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId) === anchor).map((t) => [...(t.linkedAssetIds ?? [])].sort().join(",")))];

  it("impact anchor, per interaction: the command flow into the axis endangers what the axis moves — not the valve, not a readout", () => {
    const tables = generate();
    expect(assetsOf(tables, "DF-5")).toEqual(["A-1,A-2"]);
    expect(assetsOf(tables, "DF-6")).toEqual([""]);
    expect(assetsOf(tables, "DF-3")).toEqual([""]);
    expect(assetsOf(tables, "DF-7")).toEqual([]); // the actuation itself carries no threat (P4)
  });

  it("impact anchor, per element: the axis and the command flow into it", () => {
    const tables = elementThreatGenerator.generateThreatsForProject(project4, config);
    expect(assetsOf(tables, "AC-1")).toEqual(["A-1,A-2"]);
    expect(assetsOf(tables, "DF-5")).toEqual(["A-1,A-2"]);
    expect(assetsOf(tables, "AC-2")).toEqual([""]);
    expect(assetsOf(tables, "P-1")).toEqual([""]);
  });

  it("impact anchor survives the asset refresh of a graph sync", () => {
    const strip = (tables: ThreatTable[]) => tables.map((t) => ({ ...t, threats: t.threats.map((x) => ({ ...x, linkedAssetIds: [] })) }));
    const pe = elementThreatGenerator.generateThreatsForProject(project4, config);
    const pi = generate();
    const bundle = { configuration: config, perElementTables: strip(pe), perInteractionTables: strip(pi), lastModified: "" } as NonNullable<ThreatProjectData["threats"]>;
    const synced = syncThreatsWithGraph(bundle, project4.dfdGraph!, assets4 as ThreatProjectData["assetDataRef"])!;
    expect(assetsOf(synced.perInteractionTables, "DF-5")).toEqual(["A-1,A-2"]);
    expect(assetsOf(synced.perElementTables, "AC-1")).toEqual(["A-1,A-2"]);
  });
});
