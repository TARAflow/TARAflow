// Dismissed proposals — the data model (doc/design/Open/Threat/proposed-
// mitigation-dismissal-design.md §3 D-M1 … D-M7, step 2, cut line row 1):
// the marker on catalogue proposals only, carried over a regeneration by
// catalogue id like the notes, gone when the template no longer proposes the
// id, copied to the risks feature through the shared reference, compared by
// the risk sync, covered by the audit, never written when absent.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Project } from "app/models/project-types";
import { parseAndRepair } from "app/services/migration-service";
import { prepareForDisk } from "app/services/prepare-for-disk";
import { extractThreatReferences } from "app/utils/extract-threat-references";
import { toReferenceGraph } from "app/utils/to-reference-graph";
import dfdService from "features/dfd/services/dfd-service";
import type { DFDGraph } from "features/dfd/models/dfd-graph-types";
import type { DFDProjectData } from "features/dfd/models/dfd-types";
import { DFDGraphAnalysisContext } from "features/dfd/adapters/dfd-graph-analysis-context";
import { canDismiss, dismissProposal, restoreProposal } from "features/threats";
import type { MitigationDraft, ThreatConfiguration, ThreatProjectData, ThreatTable, VerificationDraft } from "features/threats/models/threat-types";
import { mergeProposedMitigations, mergeProposedVerifications } from "features/threats/services/threat-identity";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import { elementThreatSync } from "features/threats/services/per-element/element-sync";
import { sameDrafts, syncRisksFromThreats } from "features/risks/services/risk-sync-service";
import { auditFieldEntry } from "features/audit/models/audit-field-register";
import { diffService } from "features/audit/services/diff-service";
import { flow, mxfile, node, page } from "../../../../fixtures/leveled-dfd-xml";

const AT = "2026-12-04T10:00:00.000Z";
const marker = { reason: "Mobile app, no chip", at: AT };

describe("dismissed proposals — who may carry the marker (D-M3)", () => {
  it("catalogue entries yes; custom entries and project mitigations no", () => {
    expect(canDismiss({ id: "M-I-006" })).toBe(true);
    expect(canDismiss({ id: "V-I-006" })).toBe(true);
    expect(canDismiss({})).toBe(false);
    expect(canDismiss({ id: "M-C-001" })).toBe(false);
  });

  it("dismiss: reason trimmed, time set; restore removes the field and nothing else (D-M6)", () => {
    const draft: MitigationDraft = { id: "M-I-006", notes: "n", alreadyImplemented: true };
    const dismissed = dismissProposal(draft, "  Mobile app, no chip ", AT);
    expect(dismissed).toEqual({ ...draft, dismissed: marker });
    expect(restoreProposal(dismissed)).toEqual(draft);
    expect(restoreProposal(draft)).toBe(draft);
  });

  it("editing the reason is dismissing again: new reason, new time (D3)", () => {
    const edited = dismissProposal(dismissProposal<MitigationDraft>({ id: "M-I-006" }, "first", AT), "second", "2026-12-05T08:00:00.000Z");
    expect(edited.dismissed).toEqual({ reason: "second", at: "2026-12-05T08:00:00.000Z" });
  });

  it("refused for a custom entry, a project mitigation and an empty reason", () => {
    expect(() => dismissProposal({ notes: "own text" }, "x", AT)).toThrow(/catalogue entries only/);
    expect(() => dismissProposal({ id: "M-C-002" }, "x", AT)).toThrow(/catalogue entries only/);
    expect(() => dismissProposal({ id: "M-I-006" }, "   ", AT)).toThrow(/needs a reason/);
  });
});

describe("dismissed proposals — regeneration (D-M5)", () => {
  it("the marker survives with the notes; the fresh derived flags win", () => {
    const existing: MitigationDraft[] = [{ id: "M-I-006", notes: "n", alreadyImplemented: true, dismissed: marker }, { id: "M-I-007" }];
    const fresh: MitigationDraft[] = [{ id: "M-I-006", alreadyImplemented: false }, { id: "M-I-007" }];
    expect(mergeProposedMitigations(existing, fresh)).toEqual([{ id: "M-I-006", alreadyImplemented: false, notes: "n", dismissed: marker }, { id: "M-I-007" }]);
  });

  it("a marker without a note is carried too; verifications the same way", () => {
    expect(mergeProposedMitigations([{ id: "M-I-006", dismissed: marker }], [{ id: "M-I-006" }])).toEqual([{ id: "M-I-006", dismissed: marker }]);
    const v: VerificationDraft[] = [{ id: "V-I-006", dismissed: marker }];
    expect(mergeProposedVerifications(v, [{ id: "V-I-006" }, { id: "V-I-007" }])).toEqual([{ id: "V-I-006", dismissed: marker }, { id: "V-I-007" }]);
  });

  it("the template no longer proposes the id: the marker goes with it", () => {
    expect(mergeProposedMitigations([{ id: "M-CB-I-001", dismissed: marker }], [{ id: "M-I-006" }])).toEqual([{ id: "M-I-006" }]);
    expect(mergeProposedVerifications([{ id: "V-CB-I-001", dismissed: marker }], [])).toEqual([]);
  });

  it("custom entries and project mitigations are kept, but without a marker", () => {
    const merged = mergeProposedMitigations([{ notes: "own", dismissed: marker }, { id: "M-C-001", dismissed: marker }], [{ id: "M-I-006" }]);
    expect(merged).toEqual([{ id: "M-I-006" }, { notes: "own" }, { id: "M-C-001" }]);
    expect(mergeProposedVerifications([{ notes: "own", dismissed: marker }], [])).toEqual([{ notes: "own" }]);
  });

  it("absent stays absent: no key is added (D-M7)", () => {
    const merged = mergeProposedMitigations([{ id: "M-I-006" }, { id: "M-I-007", notes: "n" }], [{ id: "M-I-006" }, { id: "M-I-007" }]);
    expect(JSON.stringify(merged)).not.toContain("dismissed");
    expect(merged.every((m) => !("dismissed" in m))).toBe(true);
  });

  it("the generator never sets it (D-M4): no generator source names the field", () => {
    const dir = join(process.cwd(), "src/features/threats/services");
    // paths with "/" on every platform (Windows: join gives "\\", CI 2026-12-04)
    const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
    const generators = files(dir).filter((f) => {
      const rel = f.replace(/\\/g, "/");
      return /(per-element|per-interaction|strategies|catalog)\//.test(rel) || /generator/.test(rel);
    });
    expect(generators.length).toBeGreaterThan(5);
    expect(generators.filter((f) => readFileSync(f, "utf-8").includes("dismissed"))).toEqual([]);
  });
});

// ── a real model: generate, dismiss, regenerate, extract, sync risks ─────────
const xml = mxfile(
  page(
    "top",
    "Panel",
    `<object label="Cabinet" type="trustboundary" id="tb"><mxCell vertex="1" parent="1" style="rounded=0;dashed=1;"><mxGeometry x="0" y="0" width="1400" height="900" as="geometry"/></mxCell></object>` +
      node("ee", "externalentity", "Operator", "EE-1", 1600) +
      node("p1", "process", "Alarm Logic", "P-1", 300) +
      flow("df1", "send command", "DF-1", "ee", "p1"),
  ),
);
const elements = [
  { id: "tb", displayId: "TB-1", name: "Cabinet", type: "TrustBoundary", position: { x: 0, y: 0 }, size: { width: 1400, height: 900 }, properties: {} },
  { id: "ee", displayId: "EE-1", name: "Operator", type: "ExternalEntity", position: { x: 1600, y: 10 }, size: { width: 120, height: 60 }, properties: {} },
  { id: "p1", displayId: "P-1", name: "Alarm Logic", type: "Process", position: { x: 300, y: 10 }, size: { width: 120, height: 60 }, properties: {} },
] as never[];
const connections = [{ id: "df1", displayId: "DF-1", name: "send command", from: "ee", to: "p1", properties: {} }] as never[];
const graph = dfdService.saveDFDFromXml({ id: "m", name: "Panel", phaseStatus: {}, dfd: { xml, elements, connections, assets: [] } } as unknown as DFDProjectData, xml).dfd.graph as DFDGraph;
const config = { activeMethod: "per-element", forceClassicMode: false, zeroTrustMode: false } as unknown as ThreatConfiguration;
const threatProject = (tables: ThreatTable[]): ThreatProjectData =>
  ({ id: "m", name: "Panel", phaseStatus: {}, dfdGraph: toReferenceGraph(graph), threats: { configuration: config, perElementTables: tables, perInteractionTables: [], lastModified: "" }, lastModified: "" }) as unknown as ThreatProjectData;

describe("dismissed proposals — generate, dismiss, regenerate, risk sync (acceptance on a test model)", () => {
  const generated = elementThreatGenerator.generateThreatsForProject(threatProject([]), config);
  const all = (t: ThreatTable[]) => t.flatMap((x) => x.threats);
  const target = all(generated).find((t) => t.proposedMitigations.some((m) => canDismiss(m)))!;
  const mitigationId = target.proposedMitigations.find((m) => canDismiss(m))!.id!;
  const dismissedTables: ThreatTable[] = generated.map((table) => ({
    ...table,
    threats: table.threats.map((t) =>
      t.id === target.id
        ? { ...t, relevance: "relevant", proposedMitigations: t.proposedMitigations.map((m) => (m.id === mitigationId ? dismissProposal(m, "Not for this product", AT) : m)) }
        : t,
    ),
  }));

  it("the generator wrote no marker", () => {
    expect(JSON.stringify(generated)).not.toContain("dismissed");
  });

  it("a regeneration keeps the marker on the same threat and proposal", () => {
    const status = elementThreatSync.checkSyncStatus(threatProject(dismissedTables), dismissedTables);
    const result = elementThreatSync.synchronizeThreats(threatProject(dismissedTables), new DFDGraphAnalysisContext(graph), dismissedTables, status, { updateReferences: true, removeOrphaned: true });
    const again = all(result.threatData!.perElementTables as ThreatTable[]).find((t) => t.id === target.id)!;
    expect(again.proposedMitigations.find((m) => m.id === mitigationId)?.dismissed).toEqual({ reason: "Not for this product", at: AT });
    expect(all(result.threatData!.perElementTables as ThreatTable[]).flatMap((t) => t.proposedMitigations).filter((m) => m.dismissed)).toHaveLength(1);
  });

  it("the shared reference carries it to the risks; the risk copy has it; sameDrafts sees the change", () => {
    const threatData = { configuration: config, perElementTables: dismissedTables, perInteractionTables: [], lastModified: "" } as never;
    const refs = extractThreatReferences(threatData, "per-element", [], []);
    const ref = refs.find((r) => r.id === target.id)!;
    expect(ref.proposedMitigations.find((m) => m.id === mitigationId)?.dismissed).toEqual({ reason: "Not for this product", at: AT });
    expect(refs.filter((r) => r.id !== target.id).every((r) => r.proposedMitigations.every((m) => !("dismissed" in m)))).toBe(true);

    const fixture = parseAndRepair(JSON.parse(readFileSync("src/tests/fixtures/SmokeDetector.tara.json", "utf-8"))) as Project;
    const riskData = { configuration: { ...fixture.risks!.configuration }, risks: [], lastModified: "" } as never;
    const synced = syncRisksFromThreats(riskData, refs).riskData;
    const risk = synced.risks.find((r) => r.threatId === target.id)!;
    expect(risk.proposedMitigations.find((m) => m.id === mitigationId)?.dismissed?.reason).toBe("Not for this product");

    const plain = ref.proposedMitigations.map((m) => restoreProposal(m));
    expect(sameDrafts(ref.proposedMitigations, plain)).toBe(false);
    expect(sameDrafts(ref.proposedMitigations, ref.proposedMitigations.map((m) => ({ ...m })))).toBe(true);
    const otherTime = ref.proposedMitigations.map((m) => (m.dismissed ? { ...m, dismissed: { ...m.dismissed, at: "2026-12-06T00:00:00.000Z" } } : m));
    expect(sameDrafts(ref.proposedMitigations, otherTime)).toBe(false);
  });
});

describe("dismissed proposals — audit and file (FR-D2, NFR-D3)", () => {
  it("the audit register covers the marker on threats, the risk copy is derived", () => {
    expect(auditFieldEntry(["threats", "perElement", "[P1-S-1]", "proposedMitigations", "[0]", "dismissed", "reason"])?.class).toBe("covered");
    expect(auditFieldEntry(["risks", "risks", "[R-1]", "proposedMitigations", "[0]", "dismissed", "reason"])?.class).toBe("derived");
  });

  it("dismissing on a loaded project is a change the audit diff lists", () => {
    const loaded = parseAndRepair(JSON.parse(readFileSync("src/tests/fixtures/SmokeDetector.tara.json", "utf-8"))) as Project;
    const committed = JSON.parse(JSON.stringify(prepareForDisk(loaded))) as Project;
    const next = parseAndRepair(JSON.parse(JSON.stringify(committed))) as Project;
    const table = next.threats!.perElementTables.find((t) => t.threats.some((x) => x.proposedMitigations.some((m) => canDismiss(m))))!;
    const threat = table.threats.find((x) => x.proposedMitigations.some((m) => canDismiss(m)))!;
    threat.proposedMitigations = threat.proposedMitigations.map((m, i) => (i === threat.proposedMitigations.findIndex((d) => canDismiss(d)) ? dismissProposal(m, "No chip", AT) : m));
    const changes = diffService.detectChanges(next, committed);
    expect(JSON.stringify(changes)).toContain("No chip");
  });

  it("a project without dismissals is written without the field", () => {
    const loaded = parseAndRepair(JSON.parse(readFileSync("src/tests/fixtures/SmokeDetector.tara.json", "utf-8"))) as Project;
    expect(JSON.stringify(prepareForDisk(loaded))).not.toContain('"dismissed"');
  });
});
