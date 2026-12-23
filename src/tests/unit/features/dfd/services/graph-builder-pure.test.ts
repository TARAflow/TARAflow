// The DFD graph builder without side effects (doc/design/Open/DFD/graph-
// builder-without-side-effects-design.md, 0.21 cut line row 1): the builder
// derives the exposure level of interfaces and data flows and the location of
// transducers, but never writes into the records it is given (G1); the graph
// carries the derived values (G2); the callers that save the DFD take the
// records with the derived values (G3), the load applies them explicitly (G4),
// everyone else writes nothing (G5); a leveled flow without properties gets
// its derived EL (G7).
//
// Checked before the change by a byte-for-byte dump of every example project
// and test fixture (load, init, save, property-only save, finalize, DFD update,
// asset purge, validation, compliance evaluation) — identical after it, except
// that the compliance report no longer changes the project it reports on.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Project } from "app/models/project-types";
import { parseAndRepair } from "app/services/migration-service";
import { ensureProjectGraph } from "app/services/project-commit";
import { prepareProjectCompliance } from "app/services/compliance-report";
import { resolveDfdGraph, resolveDfdGraphAndRecords } from "app/utils/resolve-dfd-graph";
import { buildDfdGraph, buildDfdGraphWithRecords } from "features/dfd";
import dfdService from "features/dfd/services/dfd-service";
import { dfdChangeDetector } from "features/dfd/utils/dfd-change-detector";
import { applyDerivedProperties } from "features/dfd/services/dfd-graph-builder";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const deepFreeze = <T,>(value: T): T => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
};

/** Simple_Test_Project: single page, one interface and data flows with a derived EL. */
const singlePage = (): Project => {
  const p = parseAndRepair(JSON.parse(readFileSync("src/tests/fixtures/Simple_Test_Project.tara.json", "utf-8"))) as Project;
  delete (p.dfd as Any).graph;
  return p;
};
const leveledFixture = JSON.parse(readFileSync("src/tests/fixtures/leveled/smoke-detector-leveled.json", "utf-8"));
const leveledSource = () =>
  structuredClone({ xml: leveledFixture.leveledXml, pages: leveledFixture.pages, elements: leveledFixture.leveledElements, connections: leveledFixture.connections, assets: leveledFixture.assets ?? [] });

const derivedOf = (records: Any[]) =>
  records.filter((r) => r.properties?.exposureLevelSource === "derived").map((r) => [r.displayId ?? r.id, r.properties.exposureLevel]);

describe("graph builder — pure (G1, G2)", () => {
  it("single page: frozen records, no throw; the graph carries the derived values", () => {
    const dfd = singlePage().dfd as Any;
    const before = JSON.stringify(dfd);
    const graph = buildDfdGraph(deepFreeze({ ...dfd, connections: dfd.connections ?? [], assets: dfd.assets ?? [] }));
    expect(JSON.stringify(dfd)).toBe(before);
    expect(derivedOf([...graph.elementsById.values(), ...graph.connectionsById.values()]).length).toBeGreaterThan(0);
  });

  it("leveled: frozen records, no throw", () => {
    const source = deepFreeze(leveledSource());
    const graph = buildDfdGraph(source);
    expect(derivedOf([...graph.connectionsById.values()]).length).toBeGreaterThan(0);
  });
});

describe("applyDerivedProperties — copy-on-write", () => {
  const records = [
    { id: "a", properties: { exposureLevel: "EL1", exposureLevelSource: "derived", name: "x" } },
    { id: "b", properties: { other: 1 } },
    { id: "c" },
  ];

  it("a record that does not change stays the same object; nothing changes → the same array", () => {
    const same = applyDerivedProperties(records, new Map([["a", { exposureLevel: "EL1", exposureLevelSource: "derived" }]]));
    expect(same).toBe(records);
    expect(applyDerivedProperties(records, new Map())).toBe(records);
  });

  it("set, remove, and a record without properties", () => {
    const out = applyDerivedProperties(
      records,
      new Map<string, Record<string, unknown>>([
        ["a", { exposureLevel: undefined, exposureLevelSource: undefined }],
        ["c", { exposureLevel: "EL2", exposureLevelSource: "derived" }],
      ]),
    );
    expect(out).toEqual([{ id: "a", properties: { name: "x" } }, records[1], { id: "c", properties: { exposureLevel: "EL2", exposureLevelSource: "derived" } }]);
    expect(out[1]).toBe(records[1]);
    expect(records[0].properties?.exposureLevel).toBe("EL1"); // input untouched
  });
});

describe("where the derived values reach the records (G3, G4, G5)", () => {
  it("a DFD save returns the records with the derived values; the project it got is untouched", () => {
    const p = singlePage();
    const before = JSON.stringify(p.dfd);
    const saved = dfdService.saveDFDFromXml(p as Any, (p.dfd as Any).xml) as Any;
    expect(JSON.stringify(p.dfd)).toBe(before);
    expect(derivedOf([...saved.dfd.elements, ...saved.dfd.connections])).toEqual(
      derivedOf([...saved.dfd.graph.elementsById.values(), ...saved.dfd.graph.connectionsById.values()]),
    );
  });

  it("on load: a stale derived value is updated in the returned project, the loaded one is untouched (G4)", () => {
    const p = singlePage();
    const flow = (p.dfd!.connections as Any[]).find((c) => c.properties?.exposureLevelSource === "derived" || c.properties?.exposureLevel);
    const stale = { ...p, dfd: { ...p.dfd!, connections: (p.dfd!.connections as Any[]).map((c) => (c.id === flow?.id ? { ...c, properties: { ...c.properties, exposureLevel: "EL4", exposureLevelSource: "derived" } } : c)) } } as Project;
    const before = JSON.stringify(stale.dfd);
    const loaded = ensureProjectGraph(stale);
    expect(JSON.stringify(stale.dfd)).toBe(before);
    const now = (loaded.dfd!.connections as Any[]).find((c) => c.id === flow.id);
    expect(now.properties.exposureLevel).not.toBe("EL4");
    expect(now.properties.exposureLevel).toBe((loaded.dfd!.graph as Any).connectionsById.get(flow.id).properties.exposureLevel);
  });

  it("the graph for the UI and the compliance report write nothing (G5)", () => {
    const p = singlePage();
    deepFreeze(p.dfd);
    expect(resolveDfdGraph(p.dfd)).toBeDefined();
    expect(() => prepareProjectCompliance(p)).not.toThrow();
  });

  it("a caller that saves after building the missing graph gets the records with the derived values (C7a / C7b)", () => {
    const p = singlePage();
    // a stale derived value, as an older derivation rule may have left it
    const stale = (p.dfd!.connections as Any[]).map((c) => (c.properties?.exposureLevelSource === "derived" ? { ...c, properties: { ...c.properties, exposureLevel: "EL4" } } : c));
    const input = { ...p.dfd!, connections: stale };
    const before = JSON.stringify(input);
    const { graph, dfd } = resolveDfdGraphAndRecords(input);
    expect(JSON.stringify(input)).toBe(before);
    expect(stale.some((c) => c.properties?.exposureLevel === "EL4")).toBe(true);
    expect(derivedOf([...(dfd.elements as Any[]), ...((dfd.connections ?? []) as Any[])])).toEqual(
      derivedOf([...(graph as Any).elementsById.values(), ...(graph as Any).connectionsById.values()]),
    );
    expect(((dfd.connections ?? []) as Any[]).some((c) => c.properties?.exposureLevel === "EL4")).toBe(false);
  });
});

describe("leveled flow without properties (G7)", () => {
  it("its derived EL reaches the saved record (before 0.21 it was written onto a copy and lost)", () => {
    const source = leveledSource();
    const flow = source.connections.find((c: Any) => c.displayId === "DF-7");
    delete flow.properties;
    const built = buildDfdGraphWithRecords(source);
    expect(built.connections.find((c: Any) => c.id === flow.id)?.properties).toEqual({ exposureLevel: "EL1", exposureLevelSource: "derived" });
    expect(flow.properties).toBeUndefined();
  });
});

describe("property-only save: the graph follows the properties (review of patch 14)", () => {
  // Before 0.21 the property-only branch of saveDFDFromXml kept the previous
  // graph object as it was: its maps pointed at the records of the previous
  // save, so a property changed without a topology change (e.g.
  // authenticatorStorage) reached the graph — and threat generation through
  // the reference graph — only at the next rebuild or reload (measured on
  // e296c5e2). Now the maps are rebuilt from the saved records.
  it("a property changed without a topology change is in the graph at once", () => {
    const p = singlePage();
    const s1 = dfdService.saveDFDFromXml(p as Any, (p.dfd as Any).xml) as Any;
    const proc = s1.dfd.elements.find((e: Any) => e.type === "Process");
    const p2 = { ...p, dfd: { ...s1.dfd, xml: (p.dfd as Any).xml } } as Any;
    p2.dfd.elements = p2.dfd.elements.map((e: Any) => (e.id === proc.id ? { ...e, properties: { ...e.properties, authenticatorStorage: "hardware_backed" } } : e));
    expect(dfdChangeDetector.detect(s1.dfd.elements, s1.dfd.connections, p2.dfd.elements, p2.dfd.connections).requiresRebuild).toBe(false);
    const s2 = dfdService.saveDFDFromXml(p2, (p.dfd as Any).xml) as Any;
    expect(s2.dfd.graph.elementsById.get(proc.id).properties.authenticatorStorage).toBe("hardware_backed");
    expect(s2.dfd.elements.find((e: Any) => e.id === proc.id).properties.authenticatorStorage).toBe("hardware_backed");
  });
});
