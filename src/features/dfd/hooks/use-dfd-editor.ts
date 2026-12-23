// ==================== USE DFD EDITOR HOOK (REFACTORED) ====================
// Single Responsibility: Orchestrate atomic hooks into unified API
// Follows Facade Pattern - simple interface, complex implementation

import type { A2AOp, PhaseStatusMap } from "shared";
import { PHASE_STATUS_KEY, dfdBadgesShown } from "shared";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DFDPage,
  DFDProjectData,
  DFDUpdateResult,
  DFDElement,
  DFDConnection,
  DFDStats,
  DFDExportData,
  DFDData,
  ComponentImportRunner,
} from "../models/dfd-types";
import type { DFDAsset } from "../models/dfd-asset-types";
import type { ValidationResult } from "../services/dfd-validator";
import type {
  DrawioViewport,
  DrawioExportResult,
} from "../models/drawio-types";

// Atomic hooks
import { useDFDData } from "./use-dfd-data";
import {
  useDrawioBridge,
  type UseDrawioBridgeReturn,
} from "./use-drawio-bridge";
import { useDFDValidation } from "./use-dfd-validation";
import { useDFDPersistence } from "./use-dfd-persistence";
import { useDFDThumbnail } from "./use-dfd-thumbnail";
import { useDFDAutoNumbering } from "./use-dfd-auto-numbering";
import { useDfdBadges } from "./use-dfd-badges";
import { useDFDExportImport } from "./use-dfd-export-import";
import { useCellIdentity } from "./use-cell-identity";
import { withPageThumbnails } from "../services/leveled/page-thumbnails";
import { withCompleteness } from "../services/dfd-completeness";
import type { PageTabInfoMap } from "../services/leveled/page-tab-info";
import type {
  ContextCellMap,
  PageSvgExport,
  DrawioPageSyncResult,
  DrawioPageSyncSpec,
} from "../services/drawio-bridge";

import { DFDGraph } from "../models/dfd-graph-types";
import { DFDGraphAnalysisContext } from "../adapters/dfd-graph-analysis-context";
import { waitForRenderable } from "../utils/wait-for-renderable";
import { renderMissingThumbnail } from "../utils/missing-thumbnail";

// ==================== TYPES ====================


/** How long a thumbnail to render again for changed marks waits for the DFD tab to be shown. */
const MARKS_THUMBNAIL_WAIT_MS = 60 * 60 * 1000;

export interface UseDFDEditorOptions {
  onDirtyChange?: (isDirty: boolean) => void;
  onUpdate?: (updates: DFDUpdateResult) => void;
  onSelectionChanged?: (cells: any[]) => void;
  darkMode?: boolean;
  autoValidateInterval?: number;
  autoNumberOnSave?: boolean;
  generateThumbnailOnSave?: boolean;
  graphContext?: DFDGraphAnalysisContext | null;
  /** Auto-numbering sort strategy, tolerance and diagonal weights */
  autoNumberingConfig?: {
    tolerance?: number;
    sortStrategy?: "top-down" | "left-right" | "diagonal";
    weightX?: number;
    weightY?: number;
  };
  /** Pages of imported components (multi-project TARA) — never numbered. */
  getLockedPageIds?: () => ReadonlySet<string> | undefined;
}

export interface UseDFDEditorReturn {
  // State
  isLoading: boolean;
  isDirty: boolean;
  validation: ValidationResult | null;
  stats: DFDStats | undefined;
  previewImage: string | null;
  selectedCells: any[];
  elements: DFDElement[];
  connections: DFDConnection[];

  // Refs
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  iframeKey: number;

  // Lifecycle
  initialize: () => void;

  // Save operations
  save: () => Promise<DFDUpdateResult | null>;
  /** Save with new dfd.pages (leveled DFD identity review, 5b). */
  savePages: (pages: DFDPage[]) => Promise<DFDUpdateResult | null>;

  // Validation
  validate: () => ValidationResult;

  // Image operations
  exportImage: () => void;
  generateThumbnail: () => Promise<string | null>;

  // Editor operations
  sendAction: (action: string) => void;
  /**
   * Select the cell of a logical element / flow (its tfId = record id). In a
   * leveled DFD this opens the page of the chosen occurrence: the current
   * page if the element is shown there, otherwise its definition (§5.2).
   */
  selectCell: (tfId: string) => Promise<void>;
  /** The TARAflow plugin runs in draw.io (Electron). */
  pluginReady: boolean;
  /** Tooltip and finding badge per draw.io page tab (leveled DFD 5c). */
  setPageTabInfo: (info: PageTabInfoMap) => Promise<void>;
  /** Child pages, page links, page names in draw.io (leveled DFD 5d). */
  syncPages: (spec: DrawioPageSyncSpec) => Promise<DrawioPageSyncResult>;
  /** Context copies shown faded and dashed (leveled DFD 5g). */
  setContextCells: (cells: ContextCellMap) => Promise<void>;
  setLockedPages: (pageIds: readonly string[]) => Promise<void>;
  /** Select one particular cell (page + cell), e.g. "Go to definition". */
  selectCellAt: (pageId: string, cellId: string) => Promise<void>;
  /** Open a draw.io page without selecting a cell (leveled DFD). */
  openPage: (pageId: string) => Promise<void>;
  /** The draw.io page last reported by the selection events; null before. */
  getCurrentPageId: () => string | null;
  /** Multi-project TARA: run the app's component import on the editor's diagram; true = applied. */
  insertComponent: (runner: ComponentImportRunner) => Promise<boolean>;
  /** One SVG thumbnail per page (leveled DFD 5i, D18). */
  exportPageSvgs: (pageIds: string[]) => Promise<PageSvgExport>;
  /**
   * What the EL badges and the safety-zone frame in the editor stand for
   * (badgeSignature), once applied; null before. The page thumbnails of a
   * leveled DFD are exported again when it changes.
   */
  appliedMarks: string | null;
  /**
   * Store page thumbnails (debounced, JSON only): dfd.pages[].thumbnail,
   * dfd.thumbnail mirrors the root page.
   */
  updatePageThumbnails: (svgs: Record<string, string>) => void;
  exportXML: () => Promise<DrawioExportResult>;
  getCurrentXML: () => Promise<string | null>;
  /** Renumber; with a page id one page and its child pages (5l). */
  autoNumberLabels: (onlyPageId?: string) => Promise<void>;

  // Description editing (triggers debounced save)
  updateElementDescription: (
    elementId: string,
    updates: Partial<DFDElement>,
  ) => void;
  updateAssetDescription: (assetId: string, updates: Partial<DFDAsset>) => void;
  updateConnectionDescription: (
    connectionId: string,
    updates: Partial<DFDConnection>,
  ) => void;

  // Export/Import
  exportDFD: () => DFDExportData | null;
  importDFD: (data: DFDExportData) => Promise<void>;

  // Utility
  flushDebouncedSave: () => void;
  /** Queue A2A operations for the next save of this editor (DFD import). */
  queueA2AOps: (ops: A2AOp[]) => void;

  // Completion
  graphContext: DFDGraph | null;

  /** Send XML to draw.io without persisting — for transient overlay only. */
  loadXMLTransient: (xml: string, viewport?: DrawioViewport, pageId?: string | null) => void;

  /** Load XML into draw.io and persist to localStorage. Used by import. */
  loadXML: (xml: string) => Promise<void>;
}

/**
 * A form edit (description, properties) saves the records only: refresh the
 * DFD's description counts, isComplete and phase status from them — the
 * description decides completeness (fix with the record description).
 */
function withRecordCompleteness(dfd: DFDData, phaseStatus: PhaseStatusMap) {
  const done = withCompleteness(dfd);
  return {
    dfd: done.dfd,
    phaseStatus: done.phaseStatus
      ? { ...phaseStatus, [PHASE_STATUS_KEY.dfd]: done.phaseStatus }
      : phaseStatus,
    lastModified: done.dfd.lastModified!,
  };
}

// ==================== HOOK ====================

export function useDFDEditor(
  project: DFDProjectData,
  options: UseDFDEditorOptions = {},
): UseDFDEditorReturn {
  const {
    onDirtyChange,
    onUpdate,
    onSelectionChanged,
    darkMode = false,
    autoValidateInterval = 500,
    autoNumberOnSave = false,
    generateThumbnailOnSave = true,
    graphContext,
    autoNumberingConfig,
  } = options;

  // Data consistency layer
  const data = useDFDData(project);

  // ==================== SELECTION RESOLUTION ====================

  // Cell ↔ tfId (leveled DFD §5.2): draw.io reports page-local cells, the
  // records and the side panel use logical identities. Every forwarded cell
  // gets `tfId`; for classic projects tfId = cell id.
  const cellIdentity = useCellIdentity(data.dfd);
  const cellIdentityRef = useRef(cellIdentity);
  cellIdentityRef.current = cellIdentity;
  // The draw.io page the user is looking at; navigation prefers it.
  const currentPageIdRef = useRef<string | null>(null);

  const withTfIds = useCallback(
    (cells: any[]) =>
      cells.map((cell) => {
        const cellId = cell?.xmlId || cell?.id;
        if (!cellId) return cell;
        return {
          ...cell,
          tfId: cellIdentityRef.current.tfIdOf(cellId, cell?.pageId),
        };
      }),
    [],
  );

  const [pendingCells, setPendingCells] = useState<any[] | null>(null);

  /**
   * Wrapper um onSelectionChanged.
   * Wenn das selektierte Element noch nicht in data.dfd ist (neues Element,
   * Sync ausstehend), wird die Selection gepuffert und automatisch
   * neu emittiert sobald data.dfd.elements updated.
   */
  const handleSelectionChanged = useCallback(
    (rawCells: any[], pageId?: string | null) => {
      if (pageId !== undefined) currentPageIdRef.current = pageId;
      const cells = withTfIds(rawCells);
      if (!cells.length) {
        setPendingCells(null);
        onSelectionChanged?.(cells);
        return;
      }

      const cell = cells[0];
      const id = cell?.tfId;
      if (!id) {
        onSelectionChanged?.(cells);
        return;
      }

      const existsInData =
        data.dfd?.elements.some((e) => e.id === id) ||
        data.dfd?.connections.some((c) => c.id === id);

      if (existsInData) {
        // Element bereits im State → sofort forwarden
        setPendingCells(null);
        onSelectionChanged?.(cells);
      } else {
        // Noch nicht synchronisiert → puffern, retry via useEffect
        setPendingCells(rawCells);
      }
    },
    [data.dfd?.elements, data.dfd?.connections, onSelectionChanged, withTfIds],
  );

  /**
   * Retry: sobald data.dfd.elements updated (nach Debounce-Save),
   * prüfen ob das gepufferte Element jetzt vorhanden ist.
   */
  useEffect(() => {
    if (!pendingCells?.length) return;

    // Resolve again: the save that brought the record may also have
    // brought its identity link.
    const cells = withTfIds(pendingCells);
    const id = cells[0]?.tfId;
    if (!id) return;

    const existsInData =
      data.dfd?.elements.some((e) => e.id === id) ||
      data.dfd?.connections.some((c) => c.id === id);

    if (existsInData) {
      onSelectionChanged?.(cells);
      setPendingCells(null);
    }
    // Bewusst nur auf elements/connections reagieren, nicht auf pendingCells
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.dfd?.elements, data.dfd?.connections]);

  // ==================== ATOMIC HOOKS ====================

  // Validation layer
  const validation = useDFDValidation(project, {
    autoValidateDelay: autoValidateInterval,
  });

  // Ref to persistence.save — used inside onAfterDrawioSave to avoid a
  // circular reference (persistence is not yet declared when the options
  // object is constructed, so we access it via ref at call time).
  const persistenceSaveRef = useRef<
    ((thumbnail?: string) => Promise<any>) | null
  >(null);

  // Persistence layer
  const persistence = useDFDPersistence(project, {
    onUpdate,
    onDirtyChange,
    // Called after every DrawIO autosave (1.5s debounce after diagram change).
    // At this point the XML is already persisted — generate a fresh thumbnail
    // so the preview stays in sync without requiring a manual save.
    onAfterDrawioSave: generateThumbnailOnSave
      ? async () => {
          // A leveled DFD has one thumbnail per page (D18, usePageThumbnails);
          // exporting the page that happens to be shown would put a child
          // page into dfd.thumbnail.
          if ((project.dfd?.pages?.length ?? 0) > 1) return;
          try {
            // Same guard as the initial thumbnail: an export from a hidden or
            // not-yet-laid-out iframe persists a broken image. Skip it — the
            // next autosave while the DFD is visible refreshes the thumbnail.
            const renderable = await waitForRenderable(
              () => bridgeRef.current?.iframeRef.current,
              { timeoutMs: 2_000 },
            );
            if (!renderable) {
              console.debug(
                "[useDFDEditor] Thumbnail skipped — DFD iframe not visible",
              );
              return;
            }
            const imageData = (await bridgeRef.current?.exportImage()) ?? null;
            if (!imageData) return;

            // Write thumbnail via the persistence ref — avoids referencing
            // the persistence object before it is declared.
            await persistenceSaveRef.current?.(imageData);
          } catch (err) {
            console.warn(
              "[useDFDEditor] Thumbnail update after autosave failed:",
              err,
            );
          }
        }
      : undefined,
  });

  // Keep the ref current after persistence is constructed.
  persistenceSaveRef.current = persistence.save;

  // iframe communication layer
  const handleDiagramChangeWithXml = useCallback(
    (xml: string) => {
      persistence.markDirty();
      validation.scheduleValidation(autoValidateInterval);
      persistence.scheduleDrawioSave(xml);
    },
    [persistence, validation, autoValidateInterval],
  );

  // Latest project, readable from the (intentionally stable) plugin-ready
  // callback without re-subscribing the bridge.
  const projectRef = useRef(project);
  projectRef.current = project;
  const [appliedMarks, setAppliedMarks] = useState<string | null>(null);

  // Called once after the draw.io plugin is fully injected (~3 s after mount).
  // Only projects WITHOUT a thumbnail get one here. The thumbnail is a
  // derivation of the diagram and is refreshed after every autosave
  // (onAfterDrawioSave); regenerating it on every OPEN raced draw.io's
  // rendering (hidden tab, fonts not loaded → missing/shifted labels) and
  // rewrote dfd.thumbnail on every open (churn in the .tara.json history).
  //
  // 0.21 item 41 (0.20 manual test): the plugin is ready while the DFD tab
  // is still hidden (it is mounted with the project); the wait for it to be
  // shown used to end after 10 s, so a file without an image kept it missing
  // until the next edit. Now it waits until the DFD tab is shown, for as long
  // as the editor is mounted.
  const unmountedRef = useRef(false);
  useEffect(() => {
    // set again on mount: StrictMode runs cleanup + setup once more
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);
  const handlePluginReady = useCallback(async () => {
    if (!generateThumbnailOnSave) return;
    try {
      const saved = await renderMissingThumbnail({
        missing: () =>
          !projectRef.current.dfd?.thumbnail &&
          // Leveled DFD: thumbnails per page (D18, usePageThumbnails).
          (projectRef.current.dfd?.pages?.length ?? 0) <= 1,
        // Wait until draw.io can export faithfully (visible, fonts loaded,
        // layout settled) instead of a fixed delay.
        waitUntilShown: () =>
          waitForRenderable(() => bridgeRef.current?.iframeRef.current, {
            timeoutMs: Infinity,
            cancelled: () => unmountedRef.current,
          }),
        exportImage: async () => (await bridgeRef.current?.exportImage?.()) ?? null,
        // A lightweight save: the image persists without a manual save.
        // Through the ref: the tab may be shown minutes later, a save of the
        // first render's project would be stale.
        save: async (image) => persistenceSaveRef.current?.(image),
        gone: () => unmountedRef.current,
      });
      if (saved) console.log("[useDFDEditor] Missing thumbnail rendered and saved");
    } catch (err) {
      console.warn("[useDFDEditor] Initial thumbnail generation failed:", err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generateThumbnailOnSave]);

  // Ref so handlePluginReady can call bridge.exportImage without closing
  // over a stale bridge instance from a previous render.
  const bridgeRef = useRef<UseDrawioBridgeReturn | null>(null);

  const bridge = useDrawioBridge(project, {
    darkMode,
    onDiagramChangeWithXml: handleDiagramChangeWithXml, // ersetzt onDiagramChange
    onSelectionChanged: handleSelectionChanged,
    onPluginReady: handlePluginReady,
  });

  // Keep bridgeRef in sync so handlePluginReady can call bridge.exportImage
  // without closing over a stale bridge instance.
  bridgeRef.current = bridge;

  // Stable: the child-page sync (5d) runs an effect on it.
  const persistenceSavePages = persistence.savePages;
  const validate = validation.validate;
  const savePages = useCallback(
    async (pages: DFDPage[]) => {
      const result = await persistenceSavePages(pages);
      if (result) validate();
      return result;
    },
    [persistenceSavePages, validate],
  );

  const bridgeSelectCell = bridge.selectCell;
  // An empty cell id makes drawio:selectCell only open the page.
  const selectCellAt = useCallback(
    (pageId: string, cellId: string) => bridgeSelectCell(cellId, pageId),
    [bridgeSelectCell],
  );
  // Stable: reads the page last reported by the selection events.
  const getCurrentPageId = useCallback(() => currentPageIdRef.current, []);
  const openPage = useCallback(
    (pageId: string) => bridgeSelectCell("", pageId),
    [bridgeSelectCell],
  );

  // Multi-project TARA (design v3 §5): the app runs the import (dialog,
  // checks, insertComponentInstance) on the diagram as it is in the editor;
  // the result is saved at once with its records as the base (commitXml),
  // then loaded into draw.io.
  const persistenceGetBase = persistence.getBase;
  const persistenceCommitXml = persistence.commitXml;
  const insertComponent = useCallback(
    async (runner: ComponentImportRunner): Promise<boolean> => {
      const base = persistenceGetBase();
      const xml = bridgeRef.current?.getCurrentXML() ?? base?.xml ?? "";
      if (!xml) return false;
      const outcome = await runner({
        xml,
        pages: base?.pages ?? [],
        pageId: currentPageIdRef.current ?? "",
        elements: base?.elements ?? [],
        connections: base?.connections ?? [],
        assets: base?.assets ?? [],
      });
      if (!outcome) return false;
      // Saved and handed on BEFORE draw.io shows it: from here on every
      // save, validation and page step sees the new page tree with its links.
      const committed = persistenceCommitXml(
        {
          ...(base ?? { elements: [], connections: [], assets: [] }),
          xml: outcome.xml,
          pages: outcome.pages,
          elements: outcome.elements,
          connections: outcome.connections,
          assets: outcome.assets,
          lastModified: new Date().toISOString(),
        },
        outcome.xml,
      );
      if (!committed || !bridgeRef.current) return false;
      await bridgeRef.current.loadXML(outcome.xml);
      return true;
    },
    [persistenceGetBase, persistenceCommitXml],
  );
  const selectCell = useCallback(
    async (tfId: string): Promise<void> => {
      const target = cellIdentityRef.current.cellOf(tfId, currentPageIdRef.current);
      // No cell known (classic project, or not parsed yet): the id is the cell id.
      await bridgeSelectCell(target?.cellId ?? tfId, target?.pageId);
    },
    [bridgeSelectCell],
  );

  // Thumbnail layer
  const thumbnail = useDFDThumbnail(bridge, project, {
    restoreFromProject: true,
  });

  // Auto-numbering layer — reads the current page tree and identity links
  // (leveled DFDs) at the moment of numbering, not at hook creation.
  const getProjectPages = useCallback(() => projectRef.current.dfd?.pages, []);
  const autoNumbering = useDFDAutoNumbering(bridge, validation, persistence, {
    tolerance: autoNumberingConfig?.tolerance ?? 50,
    sortStrategy: autoNumberingConfig?.sortStrategy ?? "diagonal",
    weightX: autoNumberingConfig?.weightX ?? 0.8,
    weightY: autoNumberingConfig?.weightY ?? 1.0,
    validateAfter: true,
    validationDelay: 500,
    getPages: getProjectPages,
    getLockedPageIds: options.getLockedPageIds,
  });

  // EL badges and the safety-zone style (0.20) — written by the app, read-only in draw.io
  useDfdBadges(bridge, {
    elements: project.dfd?.elements,
    pages: project.dfd?.pages,
    enabled: dfdBadgesShown(project.settings?.dfdBadges, project.en50742 === true),
    en50742: project.en50742 === true,
    onApplied: setAppliedMarks,
  });

  // The stored image shows the marks too, but they are display only: a change
  // of the setting, the EN 50742 tag or a level saves no diagram, and the
  // report kept the old image (manual test en-50742 7.2, 2026-11-25). Render
  // it again once the editor shows the new marks — the DFD tab stays mounted
  // while hidden, so wait until it is shown. At open the stored image counts
  // as current. Leveled DFD: usePageThumbnails (appliedMarks).
  const renderedMarksRef = useRef<string | null>(null);
  useEffect(() => {
    if (appliedMarks === null) return;
    if (renderedMarksRef.current === null || !generateThumbnailOnSave) {
      renderedMarksRef.current = appliedMarks;
      return;
    }
    if (renderedMarksRef.current === appliedMarks) return;
    if ((projectRef.current.dfd?.pages?.length ?? 0) > 1) {
      renderedMarksRef.current = appliedMarks;
      return;
    }
    const marks = appliedMarks;
    let cancelled = false;
    void (async () => {
      const renderable = await waitForRenderable(
        () => (cancelled ? null : bridgeRef.current?.iframeRef.current),
        { timeoutMs: MARKS_THUMBNAIL_WAIT_MS },
      );
      if (!renderable || cancelled) return;
      try {
        const imageData = (await bridgeRef.current?.exportImage()) ?? null;
        if (!imageData || cancelled) return;
        if (await persistenceSaveRef.current?.(imageData)) renderedMarksRef.current = marks;
      } catch (err) {
        console.warn("[useDFDEditor] Thumbnail update after a change of the marks failed:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedMarks]);

  // Export/Import layer
  const exportImport = useDFDExportImport(project, bridge, persistence);

  // ==================== COORDINATED OPERATIONS ====================

  /**
   * Save with optional auto-numbering and thumbnail generation
   */
  const save = useCallback(async (): Promise<DFDUpdateResult | null> => {
    try {
      // Step 1: Auto-number if enabled
      if (autoNumberOnSave) {
        await autoNumbering.autoNumber();

        // Wait for draw.io to update
        await new Promise((resolve) => setTimeout(resolve, 800));
      }

      // Step 2: Generate thumbnail if enabled
      let thumbnailData: string | undefined;
      if (generateThumbnailOnSave) {
        const generated = await thumbnail.generate();
        thumbnailData = generated || undefined;
      }

      // Step 3: Execute save
      const result = await persistence.save(thumbnailData);

      if (result) {
        // Update validation state
        validation.validate();
      }

      return result;
    } catch (error) {
      console.error("[useDFDEditor] Save failed:", error);
      return null;
    }
  }, [
    autoNumberOnSave,
    generateThumbnailOnSave,
    autoNumbering,
    thumbnail,
    persistence,
    validation,
  ]);

  /**
   * Update element and schedule debounced save
   */
  const updateElementDescription = useCallback(
    (elementId: string, updates: Partial<DFDElement>) => {
      // THE FIX: build from `base` (scheduleSave's freshest known state —
      // pending unflushed edit, or project.dfd if nothing is pending), via
      // data.updateElement's optional baseDfd override — not from data's
      // own closed-over `dfd` (project.dfd). Without this, editing one
      // element/asset/connection then another within the ~500ms debounce
      // window computed the second edit from a dfd missing the first
      // edit's still-pending change, and scheduleSave's wholesale replace
      // of the pending save silently discarded it — the same bug fixed in
      // dfd-tab.tsx's handleAssetChange.
      persistence.scheduleSave((base) =>
        withRecordCompleteness(data.updateElement(elementId, updates, base), project.phaseStatus),
      );
      validation.scheduleValidation(autoValidateInterval);
    },
    [data, project.phaseStatus, persistence, validation, autoValidateInterval],
  );

  /**
   * Update asset and schedule debounced save
   */
  const updateAssetDescription = useCallback(
    (assetId: string, updates: Partial<DFDAsset>) => {
      persistence.scheduleSave((base) => {
        const updatedDFD = data.updateAsset(assetId, updates, base);
        return {
          dfd: updatedDFD,
          phaseStatus: project.phaseStatus,
          lastModified: updatedDFD.lastModified!,
        };
      });
    },
    [data, project.phaseStatus, persistence],
  );

  /**
   * Update connection and schedule debounced save
   */
  const updateConnectionDescription = useCallback(
    (connectionId: string, updates: Partial<DFDConnection>) => {
      persistence.scheduleSave((base) =>
        withRecordCompleteness(data.updateConnection(connectionId, updates, base), project.phaseStatus),
      );
      validation.scheduleValidation(autoValidateInterval);
    },
    [data, project.phaseStatus, persistence, validation, autoValidateInterval],
  );

  /**
   * Store page thumbnails (leveled DFD 5i, D18) on the freshest base, like
   * the description edits — JSON only, no re-parse.
   */
  const scheduleSave = persistence.scheduleSave;
  const updatePageThumbnails = useCallback(
    (svgs: Record<string, string>) => {
      scheduleSave((base) => {
        const { pages, thumbnail } = withPageThumbnails(base.pages, base.thumbnail, svgs);
        const lastModified = new Date().toISOString();
        return {
          dfd: { ...base, ...(pages ? { pages } : {}), thumbnail, lastModified },
          phaseStatus: project.phaseStatus,
          lastModified,
        };
      });
    },
    [scheduleSave, project.phaseStatus],
  );

  /**
   * Export image and update preview
   */
  const exportImage = useCallback(() => {
    thumbnail.generate();
  }, [thumbnail]);

  // ==================== INITIAL VALIDATION ====================

  // Run initial validation after bridge initializes
  useEffect(() => {
    if (!bridge.isLoading) {
      const timer = setTimeout(() => {
        validation.validate();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [bridge.isLoading]);

  // ==================== RETURN UNIFIED API ====================

  return {
    // State
    isLoading: bridge.isLoading,
    isDirty: persistence.isDirty,
    validation: validation.current,
    stats: data.stats,
    previewImage: thumbnail.preview,
    selectedCells: bridge.selectedCells,

    // Refs
    iframeRef: bridge.iframeRef,
    iframeKey: bridge.iframeKey,

    // Lifecycle
    initialize: bridge.initialize,

    // Save operations
    save,
    savePages,

    // Validation
    validate: validation.validate,

    // Image operations
    exportImage,
    generateThumbnail: thumbnail.generate,

    // Editor operations
    sendAction: bridge.sendAction,
    selectCell,
    pluginReady: bridge.pluginReady,
    setPageTabInfo: bridge.setPageTabInfo,
    syncPages: bridge.syncPages,
    setContextCells: bridge.setContextCells,
    setLockedPages: bridge.setLockedPages,
    selectCellAt,
    openPage,
    getCurrentPageId,
    insertComponent,
    exportPageSvgs: bridge.exportPageSvgs,
    appliedMarks,
    updatePageThumbnails,
    getCurrentXML: async () => bridge.getCurrentXML(),
    exportXML: bridge.exportXML,
    loadXMLTransient: bridge.loadXMLTransient,
    loadXML: bridge.loadXML,
    autoNumberLabels: autoNumbering.autoNumber,

    // Description editing
    updateElementDescription,
    updateAssetDescription,
    updateConnectionDescription,

    // Export/Import
    exportDFD: exportImport.exportDFD,
    importDFD: exportImport.importDFD,

    // Utility
    flushDebouncedSave: persistence.flush,
    queueA2AOps: persistence.queueA2AOps,

    // Completion
    elements: data.dfd?.elements ?? [],
    connections: data.dfd?.connections ?? [],

    graphContext: project.dfd?.graph ?? null,
  };
}

export default useDFDEditor;