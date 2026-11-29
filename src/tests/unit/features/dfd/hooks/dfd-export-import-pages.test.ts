// A leveled DFD must survive its own export and import: the export carries
// the page tree (version 1.1), the import adopts it, and the re-imported
// model is analysed exactly like the original. Before, the export dropped
// dfd.pages and the import refused every multi-page XML as "not adopted".
import { describe, it, expect } from "vitest";
import {
  buildDFDExportData,
  dfdImportError,
  importedDfdData,
  DFD_EXPORT_VERSION,
} from "features/dfd/hooks/use-dfd-export-import";
import { buildAnalysisView } from "features/dfd/services/build-dfd-graph";
import type { DFDData, DFDExportData, DFDPage } from "features/dfd/models/dfd-types";
import fixture from "../../../../fixtures/leveled/smoke-detector-leveled.json";

const NOW = new Date("2026-11-29T12:00:00.000Z");

const leveledDfd = (): DFDData =>
  ({
    xml: fixture.leveledXml,
    pages: fixture.pages as DFDPage[],
    elements: fixture.leveledElements,
    connections: fixture.connections,
    assets: fixture.assets,
    lastModified: "2026-11-01T00:00:00.000Z",
  }) as unknown as DFDData;

const singleDfd = (): DFDData =>
  ({
    xml: fixture.singlePageXml,
    elements: fixture.singleElements,
    connections: fixture.connections,
    assets: fixture.assets,
  }) as unknown as DFDData;

/** Export → file → parse, as the user does it. */
const roundTrip = (dfd: DFDData): DFDExportData =>
  JSON.parse(JSON.stringify(buildDFDExportData({ name: "SmokeDetector", dfd }, NOW)));

const analyse = (dfd: DFDData) => buildAnalysisView(dfd as never);

describe("DFD export / import of a leveled DFD", () => {
  it("the export carries version 1.1 and the page tree", () => {
    const data = buildDFDExportData({ name: "SmokeDetector", dfd: leveledDfd() }, NOW)!;
    expect(data.version).toBe(DFD_EXPORT_VERSION);
    expect(data.version).toBe("1.1");
    expect(data.pages?.map((p) => p.pageId)).toEqual(fixture.pages.map((p) => p.pageId));
  });

  it("its own export is accepted by the import", () => {
    expect(dfdImportError(roundTrip(leveledDfd()))).toBeNull();
  });

  it("the re-imported model is analysed like the original", () => {
    const original = analyse(leveledDfd());
    expect(original.elements.length).toBeGreaterThan(10);
    const imported = analyse(importedDfdData(null, roundTrip(leveledDfd()), NOW));
    expect(imported.elements.map((e) => e.id).sort()).toEqual(
      original.elements.map((e) => e.id).sort(),
    );
    expect(imported.validationConnections.length).toBe(original.validationConnections.length);
  });

  it("a multi-page XML without its page tree is still refused", () => {
    const { pages: _pages, ...withoutPages } = roundTrip(leveledDfd());
    expect(dfdImportError(withoutPages)).toMatch(/not adopted/);
  });

  it("a single-page export has no pages and imports as before (1.0 files too)", () => {
    const data = roundTrip(singleDfd());
    expect(data.pages).toBeUndefined();
    expect(dfdImportError(data)).toBeNull();
    expect(dfdImportError({ ...data, version: "1.0" })).toBeNull();
  });

  it("a page tree that does not match the diagram is refused", () => {
    const data = roundTrip(leveledDfd());
    const [root, ...children] = data.pages!;
    // a page the XML does not have
    expect(
      dfdImportError({ ...data, pages: [...data.pages!, { pageId: "ghost", name: "Ghost", order: 9 }] }),
    ).toMatch(/"ghost" is not in the diagram/);
    // a page listed twice
    expect(dfdImportError({ ...data, pages: [root, ...children, children[0]] })).toMatch(/listed twice/);
    // a child page of an element that is not a Multiprocess
    const process = data.elements.find((e) => e.type === "Process")!;
    expect(
      dfdImportError({ ...data, pages: [root, { ...children[0], decomposes: process.id }, ...children.slice(1)] }),
    ).toMatch(/not a Multiprocess/);
  });

  it("a missing xml or element list is reported", () => {
    expect(dfdImportError({ version: "1.1", elements: [] } as never)).toMatch(/missing required fields/);
  });
});

describe("importedDfdData", () => {
  it("takes the page tree of the file", () => {
    const dfd = importedDfdData(singleDfd(), roundTrip(leveledDfd()), NOW);
    expect(dfd.pages?.length).toBe(fixture.pages.length);
    expect(dfd.lastModified).toBe(NOW.toISOString());
  });

  it("drops the page tree of the previous model when the file has none", () => {
    const dfd = importedDfdData(leveledDfd(), roundTrip(singleDfd()), NOW);
    expect(dfd.pages).toBeUndefined();
    expect(dfd.xml).toBe(fixture.singlePageXml);
  });

  it("keeps the settings of the current model", () => {
    const current = { ...singleDfd(), autoNumberingConfig: { enabled: true } } as unknown as DFDData;
    const dfd = importedDfdData(current, roundTrip(singleDfd()), NOW);
    expect(dfd.autoNumberingConfig).toEqual({ enabled: true });
  });
});
