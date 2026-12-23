// Golden test of the threats on chip boundaries (roadmap §3.2: ChipBoundary
// catalogue fixes F-1 – F-3, each "with a golden test on a ChipBoundary
// model"; embedrisk-input-emb3d-slc-design.md §5). A model built for the test:
//
//   CB-1 Main MCU (chipType mcu), CB-2 Secure Element (se), CB-3 FPGA (fpga),
//   CB-4 SoM (som) — no side-channel protection set; CB-5 Certified MCU (mcu,
//   sideChannelProtection certified — F-2); EE-1 Debugger with a JTAG flow
//   DF-1 into the MCU
//
// The lists are what the generators produce — "<anchor>|<STRIDE>|<flow end>|
// <template>|<proposed mitigations>", in output order. Every change of
// results is a reviewed line in a diff. Fixed: F-1 (CB-2, a secure element,
// got only the generic embedded I-001 — I-013 / I-016 tested chipType
// "secure_element", the model value is "se"); F-2 (sideChannelProtection, a
// model field since 0.21: CB-5 keeps its side-channel threat — protection
// never drops a threat (P7) — and its countermeasures are marked implemented).
//
// F-3 (a probable duplicate side-channel threat — embedded I-001 and shared
// I-013 both apply to an MCU) is checked below: both templates are candidates,
// but the generator emits one threat per element and STRIDE category — the
// more specific I-013. No duplicate.
//
// Item 47 (0.21 patch 29, review of patch 21): I-014 – I-016 could never win —
// same constraint key as I-013, a subset of its chip types, later in the
// catalogue — so the EM, timing and probing countermeasures were never
// proposed. Now one side-channel template per chip type, each with every
// countermeasure that fits it: I-013 secure element, I-014 FPGA, I-015 MCU;
// I-016 is gone. The secure-element threat lists no constant-time or EM
// measure, as before (the old I-014 / I-015 did not name it).
//
// Item 16 (0.21 patch 37, EMB3D TID-103): the SoM (CB-4) gets the
// microarchitectural side channel I-018 instead of the generic embedded
// I-001, whose measures it keeps (displacement rule, item 49).
//
// Item 48 (patch 30): the measures of the unreachable embedded E-004 and I-002
// are in the winners E-003 (+ secure boot) and I-001 (+ debug lock, readback
// protection; CB-4, a SoM, has no side-channel template of its own).
//
// Item 49 (patch 31): a winner proposes the measures of the more general
// templates it displaces — the gap template T-005 (crypto standard not
// assessed, assumed when unset) now brings debug lock, readback protection,
// bitstream encryption and supply chain from embedded T-001; the side-channel
// templates bring debug lock and readback protection from embedded I-001.
//
// A change of these lists is a change of the threat catalogue: bump
// THREAT_CATALOG_VERSION (threat-catalog-version.ts) — once per release.

import { describe, expect, it } from "vitest";
import { toReferenceGraph } from "app/utils/to-reference-graph";
import dfdService from "features/dfd/services/dfd-service";
import type { DFDGraph } from "features/dfd/models/dfd-graph-types";
import type { DFDProjectData } from "features/dfd/models/dfd-types";
import { DFDGraphAnalysisContext } from "features/dfd/adapters/dfd-graph-analysis-context";
import type { Threat, ThreatConfiguration, ThreatProjectData, ThreatTable } from "features/threats/models/threat-types";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import { interactionThreatGenerator } from "features/threats/services/per-interaction/interaction-generator";
import { getApplicableElementTemplates } from "features/threats/services/threat-catalog-service";
import { flow, mxfile, node, page } from "../fixtures/leveled-dfd-xml";

const box = (type: string, id: string, label: string, displayId: string, x: number) =>
  `<object label="${label}" type="${type}" id="${id}"><mxCell vertex="1" parent="1" style="rounded=0;"><mxGeometry x="${x}" y="0" width="200" height="200" as="geometry"/></mxCell></object>` +
  `<object label="${displayId}" type="idlabel" id="${id}_id"><mxCell connectable="0" parent="${id}" vertex="1"><mxGeometry width="35" height="18" relative="1" as="geometry"/></mxCell></object>`;
const xml = mxfile(page("top", "Board",
  box("chipboundary", "mcu", "Main MCU", "CB-1", 0) + box("chipboundary", "se", "Secure Element", "CB-2", 300) + box("chipboundary", "fpga", "FPGA", "CB-3", 600) + box("chipboundary", "som", "SoM", "CB-4", 900) + box("chipboundary", "mcu2", "Certified MCU", "CB-5", 1600) +
  node("dbg", "externalentity", "Debugger", "EE-1", 1300) + flow("df1", "debug access", "DF-1", "dbg", "mcu")));
const el = (id: string, displayId: string, name: string, type: string, x: number, properties: object = {}) => ({ id, displayId, name, type, position: { x, y: 0 }, size: { width: 200, height: 200 }, properties });
const elements = [
  el("mcu", "CB-1", "Main MCU", "ChipBoundary", 0, { chipType: "mcu" }),
  el("se", "CB-2", "Secure Element", "ChipBoundary", 300, { chipType: "se" }),
  el("fpga", "CB-3", "FPGA", "ChipBoundary", 600, { chipType: "fpga" }),
  el("som", "CB-4", "SoM", "ChipBoundary", 900, { chipType: "som" }),
  el("mcu2", "CB-5", "Certified MCU", "ChipBoundary", 1600, { chipType: "mcu", sideChannelProtection: "certified" }),
  { ...el("dbg", "EE-1", "Debugger", "ExternalEntity", 1300), size: { width: 120, height: 60 } },
] as never[];
const connections = [{ id: "df1", displayId: "DF-1", name: "debug access", from: "dbg", to: "mcu", properties: { protocol: "jtag" } }] as never[];

const graph = dfdService.saveDFDFromXml({ id: "m", name: "Board", phaseStatus: {}, dfd: { xml, elements, connections, assets: [] } } as unknown as DFDProjectData, xml).dfd.graph as DFDGraph;
const config = { activeMethod: "per-element", forceClassicMode: false, zeroTrustMode: false } as unknown as ThreatConfiguration;
const project = {
  id: "m",
  name: "Board",
  phaseStatus: {},
  info: { tags: { domain: ["industrial"], platform: ["Embedded"], regulation: [], custom: [] } },
  dfdGraph: toReferenceGraph(graph),
  threats: { configuration: config, perElementTables: [], perInteractionTables: [], lastModified: "" },
  lastModified: "",
} as unknown as ThreatProjectData;

const line = (t: Threat) =>
  `${t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId}|${t.strideCategory}|${t.interactionContext?.victimRole ?? ""}|${t.templateId}|${(t.proposedMitigations ?? []).map((m) => m.id).join(",")}`;
const lines = (tables: ThreatTable[]) => tables.flatMap((x) => x.threats).map(line);

const PER_ELEMENT = [
  "DF-1|T||T-003|M-T-001,M-T-002",
  "DF-1|I||I-003|M-I-001,M-I-002",
  "DF-1|D||D-003|M-D-001,M-D-003",
  "EE-1|S||S-001|M-S-001,M-S-002,M-S-004",
  "EE-1|R||R-001|M-R-001,M-R-002",
  "CB-1|T||T-005|M-T-012,M-CB-T-001,M-CB-E-001,M-CB-T-002,M-CB-T-003,M-CB-T-004",
  "CB-1|I||I-015|M-CB-I-001,M-CB-SCA-001,M-CB-SCA-002,M-CB-SCA-003,M-CB-SCA-004,M-IF-I-002,M-CB-E-001,M-CB-T-002",
  "CB-1|E||E-003|M-CB-E-001,M-CB-E-002,M-CB-T-001",
  "CB-2|T||T-005|M-T-012,M-CB-T-001,M-CB-E-001,M-CB-T-002,M-CB-T-003,M-CB-T-004",
  "CB-2|I||I-013|M-CB-I-001,M-CB-SCA-001,M-CB-SCA-004,M-IF-I-002,M-CB-E-001,M-CB-T-002",
  "CB-2|E||E-003|M-CB-E-001,M-CB-E-002,M-CB-T-001",
  "CB-3|T||T-005|M-T-012,M-CB-T-001,M-CB-E-001,M-CB-T-002,M-CB-T-003,M-CB-T-004",
  "CB-3|I||I-014|M-CB-I-001,M-CB-SCA-001,M-CB-SCA-002,M-CB-SCA-004,M-IF-I-002,M-CB-E-001,M-CB-T-002",
  "CB-3|E||E-003|M-CB-E-001,M-CB-E-002,M-CB-T-001",
  "CB-4|T||T-005|M-T-012,M-CB-T-001,M-CB-E-001,M-CB-T-002,M-CB-T-003,M-CB-T-004",
  "CB-4|I||I-018|M-CB-MA-001,M-CB-SCA-003,M-CB-I-002,M-CB-I-001,M-CB-E-001,M-CB-T-002",
  "CB-4|E||E-003|M-CB-E-001,M-CB-E-002,M-CB-T-001",
  "CB-5|T||T-005|M-T-012,M-CB-T-001,M-CB-E-001,M-CB-T-002,M-CB-T-003,M-CB-T-004",
  "CB-5|I||I-015|M-CB-I-001,M-CB-SCA-001,M-CB-SCA-002,M-CB-SCA-003,M-CB-SCA-004,M-IF-I-002,M-CB-E-001,M-CB-T-002", // F-2: the threat stays, its countermeasures implemented (below)
  "CB-5|E||E-003|M-CB-E-001,M-CB-E-002,M-CB-T-001",
];

const PER_INTERACTION = [
  "DF-1|S|target|S-001|M-S-001,M-S-002,M-S-004,M-S-008",
  "DF-1|T|target|T-001|M-T-001,M-T-002",
  "DF-1|R|target|R-001|M-R-001,M-R-002",
  "DF-1|I|target|I-001|M-I-001,M-I-002",
  "DF-1|D|target|D-001|M-D-001,M-D-003",
  "DF-1|E|target|E-001|M-E-001,M-E-002,M-E-003",
];

describe("chip boundary threats — golden", () => {
  it("per element", () => {
    expect(lines(elementThreatGenerator.generateThreatsForProject(project, config))).toEqual(PER_ELEMENT);
  });

  it("per interaction", () => {
    const iconfig = { ...config, activeMethod: "per-interaction" } as ThreatConfiguration;
    expect(lines(interactionThreatGenerator.generateThreatsForProject(project, new DFDGraphAnalysisContext(graph), iconfig))).toEqual(PER_INTERACTION);
  });

  it("F-3: embedded I-001 and shared I-015 both apply to an MCU — one I threat is generated, the more specific I-015", () => {
    const candidates = getApplicableElementTemplates("I", "ChipBoundary", project, { chipType: "mcu" }).map((t) => `${t.domain}:${t.id}`);
    expect(candidates).toContain("embedded:I-001");
    expect(candidates[0]).toBe("physical:I-015");
    const mcuI = lines(elementThreatGenerator.generateThreatsForProject(project, config)).filter((l) => l.startsWith("CB-1|I|"));
    expect(mcuI).toEqual(["CB-1|I||I-015|M-CB-I-001,M-CB-SCA-001,M-CB-SCA-002,M-CB-SCA-003,M-CB-SCA-004,M-IF-I-002,M-CB-E-001,M-CB-T-002"]);
  });

  it("F-2: a certified chip keeps its side-channel threat; the countermeasures are marked implemented", () => {
    const threat = elementThreatGenerator.generateThreatsForProject(project, config).flatMap((t) => t.threats).find((t) => t.linkedElement?.displayId === "CB-5" && t.strideCategory === "I")!;
    expect(threat.templateId).toBe("I-015");
    const implemented = threat.proposedMitigations.filter((m) => m.alreadyImplemented).map((m) => [m.id, m.implementedByProperty, m.implementedByValue]);
    expect(implemented).toEqual([
      ["M-CB-I-001", "sideChannelProtection", "certified"],
      ["M-CB-SCA-001", "sideChannelProtection", "certified"],
      ["M-CB-SCA-002", "sideChannelProtection", "certified"],
      ["M-CB-SCA-003", "sideChannelProtection", "certified"],
    ]);
    // the board-level potting is not part of a chip certification (review of patch 23)
    expect(threat.proposedMitigations.find((m) => m.id === "M-CB-SCA-004")?.alreadyImplemented).toBeFalsy();
    // the uncertified MCU: nothing marked
    const plain = elementThreatGenerator.generateThreatsForProject(project, config).flatMap((t) => t.threats).find((t) => t.linkedElement?.displayId === "CB-1" && t.strideCategory === "I")!;
    expect(plain.proposedMitigations.some((m) => m.alreadyImplemented)).toBe(false);
  });
});
