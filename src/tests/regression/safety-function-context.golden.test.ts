// Barrier step 7 (0.21 progress item 22; safety-function-barrier-design.md
// §4a, M3 / M3b / M9, FR-S10 / FR-S11, S10, S11): the safety-function
// context reaches threat generation through the app layer. It changes the
// priority, the catalogue context match and the trace — never the STRIDE
// set (S10). A model built for the test:
//
//   TB-1 Machine
//     P-1 Safety Logic       ← asset "Safety PLC program" (process) — implements the safety function (M3)
//     P-2 Drive Control      ← asset "Drive control" (function) — contributes_to Crush (the cause)
//     DS-1 Safety Parameters ← asset "Safety parameters" (data) — configures the safety function (M3b)
//     EE-1 Light Curtain, EE-2 Engineering PC
//   DF-1 EE-1 → P-1  curtain signal     → into the implementing element
//   DF-2 DS-1 → P-1  read parameters    → into the implementing element
//   DF-3 EE-2 → DS-1 write parameters   → into the configuration data
//   DF-4 EE-2 → P-2  jog command        → no safety function
//   PB-1 Safety PLC enclosure around P-1: DF-1 and DF-2 leave it, their
//   location unset — a field cable is assumed (R-4) next to the assumed
//   safety context (review of patch 42: two undecided templates per slot)
//   "Guard stop" (function) mitigates Crush (endangers the operator, fatal).
//
// "Without" = the same model before the barrier was modelled (no mitigates).
import { describe, expect, it } from "vitest";
import { toReferenceGraph } from "app/utils/to-reference-graph";
import { buildAssetDataReference } from "app/utils/build-asset-data-reference";
import { buildAssetHazardLinks } from "app/utils/build-asset-hazard-links";
import dfdService from "features/dfd/services/dfd-service";
import type { DFDGraph } from "features/dfd/models/dfd-graph-types";
import type { DFDProjectData } from "features/dfd/models/dfd-types";
import { DFDGraphAnalysisContext } from "features/dfd/adapters/dfd-graph-analysis-context";
import type { Threat, ThreatConfiguration, ThreatProjectData, ThreatTable } from "features/threats/models/threat-types";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import { interactionThreatGenerator } from "features/threats/services/per-interaction/interaction-generator";
import { getThreatPriority, threatSafetyFunctionIds } from "features/threats/utils/threat-asset-utils";
import type { Asset } from "features/assets";
import type { HazardData } from "features/hazards";
import type { A2ARelation, AssetDataReference } from "shared";
import { flow, mxfile, node, page } from "../fixtures/leveled-dfd-xml";

const box = (id: string, type: string, label: string, width: number) =>
  `<object label="${label}" type="${type}" id="${id}"><mxCell vertex="1" parent="1" style="rounded=0;dashed=1;"><mxGeometry x="0" y="0" width="${width}" height="900" as="geometry"/></mxCell></object>`;
const xml = mxfile(page("top", "Machine",
  box("tb", "trustboundary", "Machine", 2000) +
  box("pb", "physicalboundary", "Safety PLC enclosure", 250) +
  node("p1", "process", "Safety Logic", "P-1", 100) +
  node("p2", "process", "Drive Control", "P-2", 300) +
  node("ds1", "datastore", "Safety Parameters", "DS-1", 500) +
  node("ee1", "externalentity", "Light Curtain", "EE-1", 900) +
  node("ee2", "externalentity", "Engineering PC", "EE-2", 1200) +
  flow("df1", "curtain signal", "DF-1", "ee1", "p1") +
  flow("df2", "read parameters", "DF-2", "ds1", "p1") +
  flow("df3", "write parameters", "DF-3", "ee2", "ds1") +
  flow("df4", "jog command", "DF-4", "ee2", "p2")));
const el = (id: string, displayId: string, name: string, type: string, x: number) => ({ id, displayId, name, type, position: { x, y: 10 }, size: { width: 120, height: 60 }, properties: {} });
const elements = [
  { ...el("tb", "TB-1", "Machine", "TrustBoundary", 0), size: { width: 2000, height: 900 } },
  { ...el("pb", "PB-1", "Safety PLC enclosure", "PhysicalBoundary", 0), properties: { boundaryType: "device_enclosure" }, size: { width: 250, height: 900 } },
  el("p1", "P-1", "Safety Logic", "Process", 100),
  el("p2", "P-2", "Drive Control", "Process", 300),
  el("ds1", "DS-1", "Safety Parameters", "DataStore", 500),
  el("ee1", "EE-1", "Light Curtain", "ExternalEntity", 900),
  el("ee2", "EE-2", "Engineering PC", "ExternalEntity", 1200),
] as never[];
const c = (id: string, displayId: string, name: string, from: string, to: string) => ({ id, displayId, name, from, to, properties: {} });
const connections = [
  c("df1", "DF-1", "curtain signal", "ee1", "p1"),
  c("df2", "DF-2", "read parameters", "ds1", "p1"),
  c("df3", "DF-3", "write parameters", "ee2", "ds1"),
  c("df4", "DF-4", "jog command", "ee2", "p2"),
] as never[];
const graph = dfdService.saveDFDFromXml({ id: "m", name: "Machine", phaseStatus: {}, dfd: { xml, elements, connections, assets: [] } } as unknown as DFDProjectData, xml).dfd.graph as DFDGraph;

const asset = (id: string, assetGroup: Asset["assetGroup"], elementId?: string): Asset =>
  ({
    id,
    numericId: 0,
    name: id,
    assetGroup,
    impactRatings: [],
    overallImpact: 1,
    securityGoals: [],
    linkedDFDElements: elementId ? [{ elementId }] : [],
    source: "dfd",
    syncedWithDFD: true,
    created: "t0",
    lastModified: "t0",
  }) as unknown as Asset;
const ASSETS = [
  asset("guard-stop", "function"),
  asset("safety-plc-program", "process", "p1"),
  asset("drive-control", "function", "p2"),
  asset("safety-parameters", "data", "ds1"),
];
const RELATIONS: A2ARelation[] = [
  { id: "r1", sourceAssetId: "guard-stop", targetAssetId: "safety-plc-program", relationType: "implemented_by" },
  { id: "r2", sourceAssetId: "safety-parameters", targetAssetId: "guard-stop", relationType: "configures" },
];
const hazards = (barrier: boolean): HazardData =>
  ({
    hazards: [{ id: "h1", label: "Crush", combinationType: "ANY", source: "manual" }],
    relations: [
      { type: "contributes_to", from: "drive-control", to: "h1", relevance: "direct", hazardDistance: 0 },
      { type: "endangers", from: "h1", to: "operator", impact: { target: "human", severity: "fatal" } },
      ...(barrier ? [{ type: "mitigates", from: "guard-stop", to: "h1", role: "preventive" }] : []),
      // dangling: no safety function from an edge to an unknown hazard
      { type: "mitigates", from: "drive-control", to: "h-gone", role: "preventive" },
    ],
  }) as unknown as HazardData;
const assetRef = (barrier: boolean): AssetDataReference =>
  buildAssetDataReference(ASSETS, buildAssetHazardLinks(hazards(barrier)), "4-level", undefined, RELATIONS);

const config = { activeMethod: "per-element", forceClassicMode: false, zeroTrustMode: false } as unknown as ThreatConfiguration;
const project = (barrier: boolean, dfdGraph = toReferenceGraph(graph)) =>
  ({
    id: "m",
    name: "Machine",
    phaseStatus: {},
    info: { tags: { domain: ["industrial"], platform: ["Embedded"], regulation: [], custom: [] } },
    dfdGraph,
    assetDataRef: assetRef(barrier),
    threats: { configuration: config, perElementTables: [], perInteractionTables: [], lastModified: "" },
    lastModified: "",
  }) as unknown as ThreatProjectData;

const anchor = (t: Threat) => t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId;
const all = (tables: ThreatTable[]) => tables.flatMap((x) => x.threats);
const stride = (tables: ThreatTable[]) =>
  [...new Set(all(tables).map((t) => `${anchor(t)}|${t.interactionContext?.victimRole ?? ""}|${t.strideCategory}`))].sort();
const slots = (tables: ThreatTable[], id: string) =>
  all(tables)
    .filter((t) => anchor(t) === id && ["T", "D"].includes(t.strideCategory))
    .map((t) => `${t.strideCategory}${t.interactionContext?.victimRole ? `|${t.interactionContext.victimRole}` : ""}|${t.templateId}`)
    .sort();
const perElement = (barrier: boolean) => elementThreatGenerator.generateThreatsForProject(project(barrier), config);
const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
const perInteraction = (barrier: boolean) =>
  interactionThreatGenerator.generateThreatsForProject(project(barrier), new DFDGraphAnalysisContext(graph), iconfig);

describe("safety-function context in threat generation (barrier step 7)", () => {
  it("FR-S10: the app layer marks the safety function and the assets serving it — one hop, derived", () => {
    const ref = assetRef(true);
    const byId = (id: string) => ref.assets.find((a) => a.id === id)!;
    expect(byId("guard-stop").safetyFunction).toEqual({ mitigatedHazardIds: ["h1"], severity: "fatal" });
    expect(byId("safety-plc-program").servesSafetyFunctionIds).toEqual(["guard-stop"]);
    expect(byId("safety-parameters").servesSafetyFunctionIds).toEqual(["guard-stop"]);
    // the cause is no safety function; its dangling mitigates edge makes none
    expect(byId("drive-control").safetyFunction).toBeUndefined();
    expect(byId("drive-control").servesSafetyFunctionIds).toBeUndefined();
    // without the barrier nothing is marked
    expect(assetRef(false).assets.some((a) => a.safetyFunction || a.servesSafetyFunctionIds)).toBe(false);
  });

  it("S10: the STRIDE sets stay the same — per element and per interaction", () => {
    expect(stride(perElement(true))).toEqual(stride(perElement(false)));
    expect(stride(perInteraction(true))).toEqual(stride(perInteraction(false)));
  });

  it("golden, per element: flows into the implementing element and the configuration data take the safety templates", () => {
    const withSf = perElement(true);
    const without = perElement(false);
    expect(slots(withSf, "DF-1")).toEqual(["D|D-005", "T|T-010"]);
    expect(slots(withSf, "DF-2")).toEqual(["D|D-005", "T|T-010"]);
    expect(slots(withSf, "DF-3")).toEqual(["D|D-005", "T|T-010"]);
    for (const id of ["DF-1", "DF-2", "DF-3", "DF-4"]) expect(slots(without, id).some((s) => /T-010|D-005/.test(s)), id).toBe(false);
    // the flow to the drive works for no safety function: unchanged
    expect(slots(withSf, "DF-4")).toEqual(slots(without, "DF-4"));
  });

  it("golden, per interaction: the receiver of such a flow takes T-007 / D-004", () => {
    const withSf = perInteraction(true);
    expect(slots(withSf, "DF-1").filter((s) => s.includes("target"))).toEqual(["D|target|D-004", "T|target|T-007"]);
    expect(slots(perInteraction(false), "DF-1").some((s) => /T-007|D-004/.test(s))).toBe(false);
    expect(slots(withSf, "DF-4")).toEqual(slots(perInteraction(false), "DF-4"));
  });

  it("S11: a hand-set safetyFunction wins in both directions — none removes the assumption", () => {
    const g = toReferenceGraph(graph);
    const conn = g.connectionsById.get("df1")!;
    g.connectionsById.set("df1", { ...conn, properties: { ...(conn.properties ?? {}), safetyFunction: "none" } });
    const tables = elementThreatGenerator.generateThreatsForProject(project(true, g), config);
    expect(slots(tables, "DF-1").some((s) => /T-010|D-005/.test(s))).toBe(false);
    // and a hand-set kind matches as a fact, with or without the barrier
    const g2 = toReferenceGraph(graph);
    const conn4 = g2.connectionsById.get("df4")!;
    g2.connectionsById.set("df4", { ...conn4, properties: { ...(conn4.properties ?? {}), safetyFunction: "emergency_stop" } });
    expect(slots(elementThreatGenerator.generateThreatsForProject(project(false, g2), config), "DF-4")).toEqual(["D|D-005", "T|T-010"]);
  });

  it("priority: a threat on an asset serving a fatal safety function is in the safety tier; the trace names it", () => {
    const tables = perElement(true);
    const onStore = all(tables).find((t) => anchor(t) === "DS-1")!;
    expect(onStore.linkedAssetIds).toEqual(["safety-parameters"]);
    expect(getThreatPriority(onStore, assetRef(true))).toBe(2);
    expect(getThreatPriority(onStore, assetRef(false))).toBe(5);
    expect(threatSafetyFunctionIds(onStore, assetRef(true))).toEqual(["guard-stop"]);
    expect(threatSafetyFunctionIds(onStore, assetRef(false))).toEqual([]);
    const onDrive = all(tables).find((t) => anchor(t) === "P-2")!;
    expect(threatSafetyFunctionIds(onDrive, assetRef(true))).toEqual([]);
  });

  it("undecided slot (review of patch 42): a flow out of the enclosure into the safety function — the safety template wins and carries the cable measures", () => {
    const crosses = (id: string) => project(true).dfdGraph!.dataFlowAnalysis.get(id)?.crossesPhysicalBoundary;
    expect([crosses("df1"), crosses("df2"), crosses("df3"), crosses("df4")]).toEqual([true, true, false, false]);
    const threat = (tables: ThreatTable[], id: string, cat: string) =>
      all(tables).find((t) => anchor(t) === id && t.strideCategory === cat && (t.interactionContext?.victimRole ?? "target") === "target")!;
    const ids = (xs: readonly { id?: string }[] | undefined) => (xs ?? []).map((x) => x.id);
    // per element: T-010 (safety) wins over T-009 (cable), D-005 over D-004 — each with both sets
    const withSf = perElement(true);
    const t = threat(withSf, "DF-1", "T");
    expect(t.templateId).toBe("T-010");
    expect(ids(t.proposedMitigations)).toEqual(expect.arrayContaining(["M-T-011", "M-T-008", "M-T-009", "M-T-001", "M-T-002"]));
    expect(ids(t.proposedVerifications)).toEqual(["V-T-007", "V-T-001", "V-T-002", "V-T-006"]);
    const d = threat(withSf, "DF-1", "D");
    expect(d.templateId).toBe("D-005");
    expect(ids(d.proposedVerifications)).toEqual(["V-D-007", "V-D-006", "V-D-001", "V-D-003"]);
    // without the barrier the cable assumption decides alone, as before
    expect(threat(perElement(false), "DF-1", "T").templateId).toBe("T-009");
    expect(ids(threat(perElement(false), "DF-1", "T").proposedMitigations)).not.toContain("M-T-011");
    expect(threat(perElement(false), "DF-1", "D").templateId).toBe("D-004");
    // per interaction (receiver): the same — T-007 over T-006, D-004 over D-003
    const it = threat(perInteraction(true), "DF-1", "T");
    expect(it.templateId).toBe("T-007");
    expect(ids(it.proposedMitigations)).toEqual(expect.arrayContaining(["M-T-011", "M-T-008", "M-T-009"]));
    expect(threat(perInteraction(true), "DF-1", "D").templateId).toBe("D-004");
    expect(threat(perInteraction(false), "DF-1", "T").templateId).toBe("T-006");
  });

  it("safety measures are never lost to a sibling (review of patch 43): set location, and both values set", () => {
    const g = toReferenceGraph(graph);
    const conn = g.connectionsById.get("df1")!;
    const tOf = (props: Record<string, unknown>) => {
      g.connectionsById.set("df1", { ...conn, properties: { ...(conn.properties ?? {}), ...props } });
      return all(elementThreatGenerator.generateThreatsForProject(project(true, g), config)).find((x) => anchor(x) === "DF-1" && x.strideCategory === "T")!;
    };
    const ids = (t: Threat) => (t.proposedMitigations ?? []).map((m) => m.id);
    // location set: T-009 matches on a fact, T-010 on an assumption — T-009 wins, proposes M-T-011 too
    const located = tOf({ location: "field_cable" });
    expect(located.templateId).toBe("T-009");
    expect(ids(located)).toEqual(expect.arrayContaining(["M-T-008", "M-T-009", "M-T-011"]));
    expect((located.proposedVerifications ?? []).map((v) => v.id)).toContain("V-T-007");
    // both set by the analyst: a tie on facts — the safety template wins, with the cable measures
    const both = tOf({ location: "field_cable", safetyFunction: "emergency_stop" });
    expect(both.templateId).toBe("T-010");
    expect(ids(both)).toEqual(expect.arrayContaining(["M-T-011", "M-T-008", "M-T-009"]));
  });

  it("other ties stay as they are: a fact and an assumption tied on facts, no safety template — no merge", () => {
    // DF-4 serves no safety function: location field_cable (T-009, a fact) and protocol
    // modbus_tcp (T-011: protocol a fact, accessMode unset an assumption) tie on facts; the
    // template with the assumption ranks first (as before) and carries nothing of T-009
    const g = toReferenceGraph(graph);
    const conn = g.connectionsById.get("df4")!;
    g.connectionsById.set("df4", { ...conn, properties: { ...(conn.properties ?? {}), location: "field_cable", protocol: "modbus_tcp" } });
    const t = all(elementThreatGenerator.generateThreatsForProject(project(false, g), config)).find((x) => anchor(x) === "DF-4" && x.strideCategory === "T")!;
    expect(t.templateId).toBe("T-011");
    expect((t.proposedMitigations ?? []).map((m) => m.id)).not.toContain("M-T-009");
  });
});
