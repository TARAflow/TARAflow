// A leveled DFD must survive its own export and import: the export carries
// the page tree (version 1.1), the import adopts it, and the re-imported
// model is analysed exactly like the original. Before, the export dropped
// dfd.pages and the import refused every multi-page XML as "not adopted".
import { readFileSync } from "node:fs";
import { join } from "node:path";
import i18next from "i18next";
import { describe, it, expect } from "vitest";
import {
  buildDFDExportData,
  dfdImportFindings,
  dfdImportFailureMessage,
  DFDImportError,
  DFD_IMPORT_INVALID_FORMAT,
  importedDfdData,
  DFD_EXPORT_VERSION,
  DFD_IMPORT_INVALID_PAGE_TREE,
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

/** Keys of the findings a file is refused with; empty = accepted. */
const refusal = (data: Partial<DFDExportData>) => dfdImportFindings(data).map((f) => f.key);
const LEVELED = (code: string) => `dfdValidation.leveled.${code}`;

describe("DFD export / import of a leveled DFD", () => {
  it("the export carries version 1.1 and the page tree", () => {
    const data = buildDFDExportData({ name: "SmokeDetector", dfd: leveledDfd() }, NOW)!;
    expect(data.version).toBe(DFD_EXPORT_VERSION);
    expect(data.version).toBe("1.1");
    expect(data.pages?.map((p) => p.pageId)).toEqual(fixture.pages.map((p) => p.pageId));
  });

  it("its own export is accepted by the import", () => {
    expect(refusal(roundTrip(leveledDfd()))).toEqual([]);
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
    expect(refusal(withoutPages)).toEqual([LEVELED("ID_ADOPTION_PENDING")]);
  });

  it("a single-page export has no pages and imports as before (1.0 files too)", () => {
    const data = roundTrip(singleDfd());
    expect(data.pages).toBeUndefined();
    expect(refusal(data)).toEqual([]);
    expect(refusal({ ...data, version: "1.0" })).toEqual([]);
  });

  it("a page tree that does not match the diagram is refused", () => {
    const data = roundTrip(leveledDfd());
    const [root, ...children] = data.pages!;
    const refused = (pages: DFDPage[]) => refusal({ ...data, pages });
    // a page the XML does not have
    expect(refused([...data.pages!, { pageId: "ghost", name: "Ghost", decomposes: children[0].decomposes, order: 9 }]))
      .toContain(LEVELED("PAGE_MISSING"));
    // two root pages
    expect(refused([root, { ...children[0], decomposes: undefined }, ...children.slice(1)]))
      .toContain(LEVELED("PAGE_MULTIPLE_ROOTS"));
    // a child page of an element that is not a Multiprocess
    const process = data.elements.find((e) => e.type === "Process")!;
    expect(refused([root, { ...children[0], decomposes: process.id }, ...children.slice(1)]))
      .toContain(LEVELED("PAGE_DECOMPOSES_NOT_MULTIPROCESS"));
    // a Multiprocess with two child pages
    expect(refused([root, children[0], { ...children[1], decomposes: children[0].decomposes }]))
      .toContain(LEVELED("PAGE_DECOMPOSED_TWICE"));
  });

  it("a missing xml or element list is reported", () => {
    expect(refusal({ version: "1.1", elements: [] } as never)).toEqual([DFD_IMPORT_INVALID_FORMAT]);
  });
});

const locale = (lang: string) =>
  JSON.parse(readFileSync(join(__dirname, `../../../../../i18n/locales/${lang}/dfd.json`), "utf-8"));

describe("message of a refused import", () => {
  it("is translated — German UI, German reasons with the page names", async () => {
    const i18n = i18next.createInstance();
    await i18n.init({
      lng: "de",
      fallbackLng: "en",
      interpolation: { escapeValue: false },
      resources: { de: { translation: locale("de") }, en: { translation: locale("en") } },
    });
    const data = roundTrip(leveledDfd());
    const [root, ...children] = data.pages!;
    const findings = dfdImportFindings({ ...data, pages: [root, { ...children[0], decomposes: undefined }, ...children.slice(1)] });
    const text = dfdImportFailureMessage(new DFDImportError(findings), i18n.t.bind(i18n) as never);
    expect(text.split("\n")[0]).toBe("Das DFD konnte nicht importiert werden:");
    expect(text).toMatch(/• Mehrere Seiten sind Wurzelseiten \(.+\)/);
    expect(text).not.toMatch(/PAGE_|dfdValidation\./);
  });

  it("every key it can use exists in en and de", () => {
    for (const lang of ["en", "de"]) {
      const texts = locale(lang);
      const at = (key: string) => key.split(".").reduce((o, k) => o?.[k], texts);
      for (const key of [
        DFD_IMPORT_INVALID_FORMAT,
        DFD_IMPORT_INVALID_PAGE_TREE,
        "tabs.dfd.importErrors.failed",
        "tabs.dfd.importErrors.unreadable",
      ]) {
        expect(typeof at(key), `${lang} ${key}`).toBe("string");
      }
    }
  });

  it("an unreadable file says why", () => {
    const t = (key: string, params?: Record<string, unknown>) => `${key}${params ? JSON.stringify(params) : ""}`;
    expect(dfdImportFailureMessage(new SyntaxError("Unexpected token"), t)).toContain(
      'tabs.dfd.importErrors.unreadable{"message":"Unexpected token"}',
    );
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

  it("keeps the settings of the current model, not its derived data", () => {
    const current = {
      ...leveledDfd(),
      autoNumberingConfig: { enabled: true },
      thumbnail: "data:old",
      stats: { elements: 99 },
    } as unknown as DFDData;
    const dfd = importedDfdData(current, roundTrip(singleDfd()), NOW);
    expect(dfd.autoNumberingConfig).toEqual({ enabled: true });
    expect(dfd.thumbnail).toBeUndefined();
    expect(dfd.stats).toBeUndefined();
  });
});
