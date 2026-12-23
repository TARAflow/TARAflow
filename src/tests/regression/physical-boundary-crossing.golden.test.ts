// R-4 (0.21 progress item 15): a data flow whose ends lie in different
// physical boundaries leaves an enclosure — its path is physically reachable.
// `crossesPhysicalBoundary` was computed by the graph builder and read by
// nothing. Now, with the flow's `location` unset, the crossing counts as a
// field cable — an assumption (FX-7), so the cable templates match: per
// element T-009 / D-004, per interaction (receiver) T-006 / D-003. A set
// location is the analyst's fact and wins. A model built for the test:
//
//   TB-1 Plant (everything)
//     PB-1 Controller Enclosure: P-1 Control Logic, DS-1 Parameter Store
//     EE-1 Field Device, EE-2 Engineering PC (outside the enclosure)
//   DF-1 EE-1 → P-1  crosses, location unset      → cable templates (assumed)
//   DF-2 EE-2 → P-1  crosses, location local_network → no cable template (fact)
//   DF-3 P-1 → DS-1  inside the enclosure          → no cable template
//
// Refined after the review of patch 36: the assumption follows the protocol.
//   EE-3 Operator, EE-4 BLE Sensor (outside the enclosure)
//   DF-4 EE-3 → P-1  crosses, human_input, location unset → no medium, no cable template
//   DF-5 EE-4 → P-1  crosses, bluetooth, location unset   → wireless_local, no cable template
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
import { flow, mxfile, node, page } from "../fixtures/leveled-dfd-xml";
import {
  assumedCrossingLocation,
  CROSSING_NO_MEDIUM_PROTOCOLS,
  CROSSING_WIRELESS_PROTOCOLS,
} from "features/threats/services/threat-catalog-service";
import { NO_TRANSPORT_MEDIUM_PROTOCOLS } from "features/dfd/models/element-property-defaults";
import { PROTOCOL_META } from "features/dfd/models/protocol-registry";

const box = (id: string, type: string, label: string, width: number) =>
  `<object label="${label}" type="${type}" id="${id}"><mxCell vertex="1" parent="1" style="rounded=0;dashed=1;"><mxGeometry x="0" y="0" width="${width}" height="900" as="geometry"/></mxCell></object>`;
const xml = mxfile(page("top", "Plant",
  box("tb", "trustboundary", "Plant", 2000) +
  box("pb", "physicalboundary", "Controller Enclosure", 450) +
  node("p1", "process", "Control Logic", "P-1", 100) +
  node("ds1", "datastore", "Parameter Store", "DS-1", 300) +
  node("ee1", "externalentity", "Field Device", "EE-1", 900) +
  node("ee2", "externalentity", "Engineering PC", "EE-2", 1200) +
  node("ee3", "externalentity", "Operator", "EE-3", 1500) +
  node("ee4", "externalentity", "BLE Sensor", "EE-4", 1800) +
  flow("df1", "send reading", "DF-1", "ee1", "p1") +
  flow("df2", "write parameters", "DF-2", "ee2", "p1") +
  flow("df3", "store parameters", "DF-3", "p1", "ds1") +
  flow("df4", "operate", "DF-4", "ee3", "p1") +
  flow("df5", "send level", "DF-5", "ee4", "p1")));
const el = (id: string, displayId: string, name: string, type: string, x: number, properties: object = {}) => ({ id, displayId, name, type, position: { x, y: 10 }, size: { width: 120, height: 60 }, properties });
const elements = [
  { ...el("tb", "TB-1", "Plant", "TrustBoundary", 0), size: { width: 2000, height: 900 } },
  { ...el("pb", "PB-1", "Controller Enclosure", "PhysicalBoundary", 0, { boundaryType: "device_enclosure" }), size: { width: 450, height: 900 } },
  el("p1", "P-1", "Control Logic", "Process", 100),
  el("ds1", "DS-1", "Parameter Store", "DataStore", 300),
  el("ee1", "EE-1", "Field Device", "ExternalEntity", 900),
  el("ee2", "EE-2", "Engineering PC", "ExternalEntity", 1200),
  el("ee3", "EE-3", "Operator", "ExternalEntity", 1500),
  el("ee4", "EE-4", "BLE Sensor", "ExternalEntity", 1800),
] as never[];
const c = (id: string, displayId: string, name: string, from: string, to: string, properties: object = {}) => ({ id, displayId, name, from, to, properties });
const connections = [
  c("df1", "DF-1", "send reading", "ee1", "p1"),
  c("df2", "DF-2", "write parameters", "ee2", "p1", { location: "local_network" }),
  c("df3", "DF-3", "store parameters", "p1", "ds1"),
  c("df4", "DF-4", "operate", "ee3", "p1", { protocol: "human_input" }),
  c("df5", "DF-5", "send level", "ee4", "p1", { protocol: "bluetooth" }),
] as never[];

const graph = dfdService.saveDFDFromXml({ id: "m", name: "Plant", phaseStatus: {}, dfd: { xml, elements, connections, assets: [] } } as unknown as DFDProjectData, xml).dfd.graph as DFDGraph;
const config = { activeMethod: "per-element", forceClassicMode: false, zeroTrustMode: false } as unknown as ThreatConfiguration;
const project = {
  id: "m",
  name: "Plant",
  phaseStatus: {},
  info: { tags: { domain: ["industrial"], platform: ["Embedded"], regulation: [], custom: [] } },
  dfdGraph: toReferenceGraph(graph),
  assetDataRef: { assets: [] },
  threats: { configuration: config, perElementTables: [], perInteractionTables: [], lastModified: "" },
  lastModified: "",
} as unknown as ThreatProjectData;

const anchor = (t: Threat) => t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId;
const slots = (tables: ThreatTable[], id: string, categories = ["T", "D"]) =>
  tables
    .flatMap((x) => x.threats)
    .filter((t) => anchor(t) === id && categories.includes(t.strideCategory))
    .map((t) => `${t.strideCategory}${t.interactionContext?.victimRole ? `|${t.interactionContext.victimRole}` : ""}|${t.templateId}`);

describe("R-4: a flow out of an enclosure counts as a field cable while its location is unset", () => {
  it("the model: DF-1 and DF-2 cross the enclosure, DF-3 stays inside", () => {
    const crosses = (id: string) => project.dfdGraph!.dataFlowAnalysis.get(id)?.crossesPhysicalBoundary;
    expect([crosses("df1"), crosses("df2"), crosses("df3"), crosses("df4"), crosses("df5")]).toEqual([true, true, false, true, true]);
  });

  it("per element: the cable templates on the crossing flow, not where the location says otherwise or nothing crosses", () => {
    const tables = elementThreatGenerator.generateThreatsForProject(project, config);
    expect(slots(tables, "DF-1")).toEqual(["T|T-009", "D|D-004"]);
    expect(slots(tables, "DF-2").some((s) => /T-009|D-004/.test(s))).toBe(false);
    expect(slots(tables, "DF-3").some((s) => /T-009|D-004/.test(s))).toBe(false);
  });

  it("per interaction: the receiver gets the cable templates — the same fact as per element", () => {
    const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
    const tables = interactionThreatGenerator.generateThreatsForProject(project, new DFDGraphAnalysisContext(graph), iconfig);
    expect(slots(tables, "DF-1").filter((s) => s.includes("target"))).toEqual(["T|target|T-006", "D|target|D-003"]);
    expect(slots(tables, "DF-2").some((s) => /T-006|D-003/.test(s))).toBe(false);
    expect(slots(tables, "DF-3").some((s) => /T-006|D-003/.test(s))).toBe(false);
  });

  it("an analyst's location wins: field cable is a fact then, on_board takes the board template", () => {
    const withLocation = (location: string) => {
      const g = toReferenceGraph(graph);
      const conn = g.connectionsById.get("df1")!;
      g.connectionsById.set("df1", { ...conn, properties: { ...(conn.properties ?? {}), location } });
      return { ...project, dfdGraph: g } as ThreatProjectData;
    };
    expect(slots(elementThreatGenerator.generateThreatsForProject(withLocation("wireless_local"), config), "DF-1", ["T"])).not.toEqual(["T|T-009"]);
    expect(slots(elementThreatGenerator.generateThreatsForProject(withLocation("field_cable"), config), "DF-1")).toEqual(["T|T-009", "D|D-004"]);
  });

  it("sync adds a missing flow threat as the full generation does — with the flow's properties (they were dropped)", () => {
    const full = elementThreatGenerator.generateThreatsForProject(project, config);
    const without = full.map((t) => ({ ...t, threats: t.threats.filter((x) => !["DF-1", "DF-2"].includes(anchor(x) ?? "")) }));
    const withTables = { ...project, threats: { configuration: config, perElementTables: without, perInteractionTables: [], lastModified: "" } } as unknown as ThreatProjectData;
    const status = elementThreatSync.checkSyncStatus(withTables, without);
    expect(status.missingInThreats.dataFlows.map((d) => d.displayId).sort()).toEqual(["DF-1", "DF-2"]);
    const synced = elementThreatSync.synchronizeThreats(withTables, new DFDGraphAnalysisContext(graph), without, status, { updateReferences: true, removeOrphaned: true });
    const tables = synced.threatData!.perElementTables;
    expect(slots(tables, "DF-1", ["T", "I", "D"])).toEqual(slots(full, "DF-1", ["T", "I", "D"]));
    expect(slots(tables, "DF-2", ["T", "I", "D"])).toEqual(slots(full, "DF-2", ["T", "I", "D"]));
  });

  it("the assumption follows the protocol: operator input and a radio link get no cable templates (review of patch 36)", () => {
    const tables = elementThreatGenerator.generateThreatsForProject(project, config);
    for (const id of ["DF-4", "DF-5"]) expect(slots(tables, id).some((s) => /T-009|D-004/.test(s))).toBe(false);
    const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
    const itables = interactionThreatGenerator.generateThreatsForProject(project, new DFDGraphAnalysisContext(graph), iconfig);
    for (const id of ["DF-4", "DF-5"]) expect(slots(itables, id).some((s) => /T-006|D-003/.test(s))).toBe(false);
    // the protocol set but the location set too: the analyst's fact wins
    const g = toReferenceGraph(graph);
    const conn = g.connectionsById.get("df5")!;
    g.connectionsById.set("df5", { ...conn, properties: { ...(conn.properties ?? {}), location: "field_cable" } });
    expect(slots(elementThreatGenerator.generateThreatsForProject({ ...project, dfdGraph: g } as ThreatProjectData, config), "DF-5")).toEqual(["T|T-009", "D|D-004"]);
  });

  it("the medium per protocol", () => {
    expect(assumedCrossingLocation(undefined)).toBe("field_cable");
    expect(assumedCrossingLocation("modbus_tcp")).toBe("field_cable");
    expect(assumedCrossingLocation("human_input")).toBeUndefined();
    expect(assumedCrossingLocation("in_process_call")).toBeUndefined();
    expect(assumedCrossingLocation("bluetooth")).toBe("wireless_local");
  });

  it("guard: the protocol lists mirror the DFD (no-transport set, protocol group wireless)", () => {
    expect([...CROSSING_NO_MEDIUM_PROTOCOLS].sort()).toEqual([...NO_TRANSPORT_MEDIUM_PROTOCOLS].sort());
    const wireless = Object.entries(PROTOCOL_META).filter(([, m]) => m.group === "wireless").map(([p]) => p);
    expect([...CROSSING_WIRELESS_PROTOCOLS].sort()).toEqual(wireless.sort());
  });
});
