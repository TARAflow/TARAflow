// A page tree with a blocking issue is refused even when the findings do not
// name it (review of fe18e300, 2026-11-29): the import filters the leveled
// findings by key — should a later change leave one of the blocking codes
// out there, the import would otherwise take a broken tree silently.
import { describe, expect, it, vi } from "vitest";
import fixture from "../../../../fixtures/leveled/smoke-detector-leveled.json";
import type { DFDExportData, DFDPage } from "features/dfd/models/dfd-types";

vi.mock("features/dfd/services/leveled/leveled-findings", async (importOriginal) => {
  const actual = await importOriginal<typeof import("features/dfd/services/leveled/leveled-findings")>();
  // the findings name nothing
  return { ...actual, collectLeveledFindings: () => actual.emptyLeveledFindings() };
});

const { dfdImportFindings, DFD_IMPORT_INVALID_PAGE_TREE } = await import("features/dfd/hooks/use-dfd-export-import");

const data = {
  version: "1.1",
  projectName: "SmokeDetector",
  exportDate: "2026-11-29T00:00:00.000Z",
  xml: fixture.leveledXml,
  pages: fixture.pages as DFDPage[],
  elements: fixture.leveledElements,
  connections: fixture.connections,
  assets: fixture.assets,
} as unknown as DFDExportData;

describe("a blocking page-tree issue without a finding", () => {
  it("still refuses the file", () => {
    const [root, ...children] = data.pages!;
    const twoRoots = [root, { ...children[0], decomposes: undefined }, ...children.slice(1)];
    expect(dfdImportFindings({ ...data, pages: twoRoots })).toEqual([{ key: DFD_IMPORT_INVALID_PAGE_TREE }]);
  });

  it("a sound tree is still accepted", () => {
    expect(dfdImportFindings(data)).toEqual([]);
  });
});
