// ==================== USE DFD EXPORT IMPORT HOOK ====================
// Single Responsibility: Manage DFD export and import operations

import type { A2AOp, NewA2ARelation } from "shared";
import { inspectDrawioPages } from "shared";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type {
  DFDData,
  DFDExportData,
  DFDPage,
  DFDProjectData,
  ValidationFinding,
} from "../models/dfd-types";
import { analyseLeveled } from "../services/leveled/leveled-analysis";
import {
  collectLeveledFindings,
  leveledFindingKey,
} from "../services/leveled/leveled-findings";
import { validatePageLayout } from "../services/validators/page-layout-validator";
import type { PageTreeIssue } from "../services/leveled/page-tree";
import type { UseDrawioBridgeReturn } from "./use-drawio-bridge";
import type { UseDFDPersistenceReturn } from "./use-dfd-persistence";

// ==================== TYPES ====================

export interface UseDFDExportImportReturn {
  // Export operations
  exportDFD: () => DFDExportData | null;
  downloadExport: () => void;

  // Import operations
  importDFD: (data: DFDExportData) => Promise<void>;
  promptImport: () => Promise<void>;
}

// ==================== HOOK ====================

/** Add operations for the A2A lists carried by exported assets. */
export function a2aOpsFromExport(assets: readonly unknown[]): A2AOp[] {
  const ops: A2AOp[] = [];
  for (const asset of assets as { id?: unknown; assetRelations?: unknown }[]) {
    if (typeof asset?.id !== "string" || !Array.isArray(asset.assetRelations)) continue;
    for (const r of asset.assetRelations as Record<string, unknown>[]) {
      if (typeof r?.targetAssetId !== "string" || typeof r?.relationType !== "string") continue;
      const { id: _id, sourceGroup: _s, targetGroup: _t, targetAssetId, relationType, ...attributes } = r;
      ops.push({
        kind: "add",
        relation: {
          ...(attributes as object),
          sourceAssetId: asset.id,
          targetAssetId,
          relationType,
        } as NewA2ARelation,
      });
    }
  }
  return ops;
}

/** Version written by the export. 1.1 = 1.0 + `pages` (leveled DFD). */
export const DFD_EXPORT_VERSION = "1.1";
const KNOWN_EXPORT_VERSIONS = ["1.0", "1.1"];

/** The export of a project's DFD, including its page tree. */
export function buildDFDExportData(
  project: Pick<DFDProjectData, "name" | "dfd">,
  now: Date = new Date(),
): DFDExportData | null {
  if (!project.dfd) return null;
  return {
    version: DFD_EXPORT_VERSION,
    projectName: project.name,
    exportDate: now.toISOString(),
    xml: project.dfd.xml || "",
    elements: project.dfd.elements,
    assets: project.dfd.assets,
    connections: project.dfd.connections,
    ...(project.dfd.pages && project.dfd.pages.length > 0
      ? { pages: project.dfd.pages }
      : {}),
  };
}

/** i18n key of a file that is not a DFD export (xml or elements missing). */
export const DFD_IMPORT_INVALID_FORMAT = "tabs.dfd.importErrors.invalidFormat";

/** i18n key of a page tree that does not fit its diagram, when no finding names why. */
export const DFD_IMPORT_INVALID_PAGE_TREE = "tabs.dfd.importErrors.invalidPageTree";

/**
 * Why an export file cannot be imported — as translatable findings (i18n key
 * + params), empty if it can. A multi-page XML is accepted when the file
 * carries its page tree (version 1.1) — the same rule as for an opened
 * project (leveled-dfd design §11.2.1). Layout and page-tree findings use the
 * keys and texts of the DFD validation.
 */
export function dfdImportFindings(data: Partial<DFDExportData>): ValidationFinding[] {
  if (!data.xml || !data.elements) return [{ key: DFD_IMPORT_INVALID_FORMAT }];
  const layout = inspectDrawioPages(
    data.xml,
    data.pages?.map((p) => p.pageId),
  );
  if (!layout.supported) return validatePageLayout(layout);
  return data.pages
    ? pageTreeFindings({
        xml: data.xml,
        elements: data.elements,
        pages: data.pages,
        connections: data.connections ?? [],
        assets: data.assets ?? [],
      })
    : [];
}

/** The import was refused; `findings` say why (translated by the caller). */
export class DFDImportError extends Error {
  constructor(readonly findings: ValidationFinding[]) {
    super(`DFD import refused: ${findings.map((f) => f.key).join(", ")}`);
    this.name = "DFDImportError";
  }
}

type Translate = (key: string, params?: Record<string, unknown>) => string;

/** The text shown when an import fails: why it was refused, or why the file could not be read. */
export function dfdImportFailureMessage(error: unknown, t: Translate): string {
  const reasons =
    error instanceof DFDImportError
      ? error.findings.map((f) => `• ${t(f.key, f.params)}`)
      : [t("tabs.dfd.importErrors.unreadable", { message: (error as Error)?.message ?? String(error) })];
  return [t("tabs.dfd.importErrors.failed"), "", ...reasons].join("\n");
}

/**
 * Page-tree issues an imported file must not bring in. The same check as for
 * an opened project (buildPageTree via analyseLeveled, texts via
 * collectLeveledFindings) — but an opened project shows them for review,
 * while a file with a broken tree is refused before it replaces the model.
 * Balance findings (BAL_*) are model content, shown by the validation as
 * usual, and do not block.
 */
const BLOCKING_PAGE_ISSUES: ReadonlySet<PageTreeIssue["code"]> = new Set([
  "PAGE_UNASSIGNED",
  "PAGE_MISSING",
  "PAGE_NO_ROOT",
  "PAGE_MULTIPLE_ROOTS",
  "PAGE_DECOMPOSES_UNKNOWN",
  "PAGE_DECOMPOSES_NOT_MULTIPROCESS",
  "PAGE_DECOMPOSED_TWICE",
  "PAGE_PARENT_UNRESOLVED",
  "PAGE_CYCLE",
]);

function pageTreeFindings(data: {
  xml: string;
  elements: DFDExportData["elements"];
  pages: DFDPage[];
  connections: DFDExportData["connections"];
  assets: DFDExportData["assets"];
}): ValidationFinding[] {
  const analysis = analyseLeveled(data);
  if (!analysis.tree.issues.some((i) => BLOCKING_PAGE_ISSUES.has(i.code))) return [];
  const { errors, warnings, infos } = collectLeveledFindings({
    ...analysis,
    persistedPages: data.pages,
    assets: data.assets,
  });
  const blockingKeys = new Set([...BLOCKING_PAGE_ISSUES].map(leveledFindingKey));
  const found = [...errors, ...warnings, ...infos].filter((f) => blockingKeys.has(f.key));
  // A blocking issue the findings do not name (should one ever be left out
  // there) still refuses the file — never an import of a broken tree.
  return found.length > 0 ? found : [{ key: DFD_IMPORT_INVALID_PAGE_TREE }];
}

/**
 * The project's dfd after an import: the file replaces the model, its page
 * tree included. Of the current model only its settings stay (auto-numbering);
 * page tree, thumbnail, graph, validation and stats belong to the old model —
 * the following save derives graph, validation and stats again, the editor
 * renders new thumbnails. lastModified is set so the import is the freshest
 * state for that save.
 */
export function importedDfdData(
  current: DFDData | null | undefined,
  data: DFDExportData,
  now: Date = new Date(),
): DFDData {
  return {
    ...(current?.autoNumberingConfig
      ? { autoNumberingConfig: current.autoNumberingConfig }
      : {}),
    xml: data.xml,
    elements: data.elements,
    connections: data.connections,
    assets: data.assets ?? [],
    ...(data.pages && data.pages.length > 0 ? { pages: data.pages } : {}),
    lastModified: now.toISOString(),
  };
}

export function useDFDExportImport(
  project: DFDProjectData,
  bridge: UseDrawioBridgeReturn,
  persistence: UseDFDPersistenceReturn,
): UseDFDExportImportReturn {
  const { t } = useTranslation();

  // ==================== EXPORT ====================

  /**
   * Create export data from current project
   */
  const exportDFD = useCallback((): DFDExportData | null => {
    const exportData = buildDFDExportData(project);
    if (!exportData) {
      console.warn("[useDFDExportImport] No DFD data to export");
    }
    return exportData;
  }, [project]);

  /**
   * Download export as JSON file
   */
  const downloadExport = useCallback(() => {
    const data = exportDFD();
    if (!data) return;

    console.log("[useDFDExportImport] Downloading export...");

    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${project.name}_DFD.json`;
      link.click();
      URL.revokeObjectURL(url);

      console.log("[useDFDExportImport] Export downloaded successfully");
    } catch (error) {
      console.error("[useDFDExportImport] Download failed:", error);
    }
  }, [exportDFD, project.name]);

  // ==================== IMPORT ====================

  /**
   * Import DFD data from export file
   */
  const importDFD = useCallback(
    async (data: DFDExportData) => {
      console.log("[useDFDExportImport] Importing DFD...");

      try {
        // Validate format and page layout BEFORE project.dfd is touched
        // (leveled-DFD design §13): a multi-page file without its page tree
        // or a compressed layout cannot be parsed and must not replace the
        // current model.
        const findings = dfdImportFindings(data);
        if (findings.length > 0) throw new DFDImportError(findings);

        if (!KNOWN_EXPORT_VERSIONS.includes(data.version)) {
          console.warn(
            `[useDFDExportImport] Unknown export version: ${data.version}`,
          );
        }

        // Pre-populate project.dfd with imported properties and pages BEFORE
        // save(). persistence.save() derives the model from the draw.io XML
        // and merges it with project.dfd.elements; without this step the
        // imported properties and the page tree are silently discarded.
        project.dfd = importedDfdData(project.dfd, data);

        // Asset-to-asset relations in the export (mirror lists on the
        // assets) go through the single write path: they ride on the save
        // below as add operations and are applied to assets.relations after
        // the imported assets exist. Rejected ones (e.g. a type not allowed
        // any more) are reported by the app layer.
        persistence.queueA2AOps(a2aOpsFromExport(data.assets ?? []));

        // Wait for the browser to restore focus to the iframe after the
        // file-picker dialog closes. On some browsers/Electron the iframe
        // loses contentWindow temporarily, causing "bridge not ready".
        // Two rAF cycles are enough for the browser to re-attach the frame.
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });

        // Load XML into draw.io and persist to localStorage
        console.log("[useDFDExportImport] Loading XML into editor...");
        await bridge.loadXML(data.xml);

        // Wait for draw.io to process and write to localStorage
        await new Promise((resolve) => setTimeout(resolve, 500));

        // Save: reads XML from localStorage, merges with pre-populated project.dfd
        console.log("[useDFDExportImport] Saving imported data...");
        await persistence.save();

        console.log("[useDFDExportImport] Import successful");
      } catch (error) {
        console.error("[useDFDExportImport] Import failed:", error);
        throw error;
      }
    },
    [bridge, persistence, project],
  );

  /**
   * Prompt user to select and import a file
   */
  const promptImport = useCallback(async (): Promise<void> => {
    return new Promise((resolve, reject) => {
      console.log("[useDFDExportImport] Prompting for file...");

      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json";

      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) {
          resolve();
          return;
        }

        try {
          const text = await file.text();
          const data: DFDExportData = JSON.parse(text);
          await importDFD(data);
          resolve();
        } catch (error) {
          console.error("[useDFDExportImport] File import failed:", error);
          alert(dfdImportFailureMessage(error, t));
          reject(error);
        }
      };

      input.click();
    });
  }, [importDFD, t]);

  // ==================== RETURN ====================

  return {
    exportDFD,
    downloadExport,
    importDFD,
    promptImport,
  };
}

export default useDFDExportImport;