// ==================== DFD SERVICE ====================
// Single Responsibility: Business logic for DFD operations
// Orchestrates Parser, Validator, and StorageAdapter
// NO dependency on app - uses DFDProjectData from dfd-types

import { PhaseStatus, PhaseStatusMap } from "shared";
import { PHASE_STATUS_KEY } from "shared";
import { inspectDrawioPages, describeUnsupportedPageLayout } from "shared";
import type { DrawioPageLayout } from "shared";
import {
  DFDData,
  DFDStats,
  DFDProjectData,
  DFDElement,
  DFDConnection,
  DFDPage,
} from "../models/dfd-types";
import type { DFDAsset, ElementRelation } from "../models/dfd-asset-types";
import { DFDParser, dfdParser } from "./dfd-parser";
import { DFDValidator, dfdValidator, ValidationResult } from "./dfd-validator";
import {
  DFDStorageAdapter,
  createDFDStorageAdapter,
} from "./dfd-storage-adapter";
import { applyDerivedProperties, DefaultDFDGraphBuilder } from "./dfd-graph-builder";
import {
  buildAnalysisView,
  analysisViewWithDerived,
  buildDfdGraph,
  buildDfdGraphWithRecords,
  isLeveled,
  type AnalysisView,
} from "./build-dfd-graph";
import { dfdChangeDetector } from "../utils/dfd-change-detector";
import { DFDGraphAnalysisContext } from "../adapters/dfd-graph-analysis-context";
import { calculateStats } from "./parsers/stats-calculator";
import {
  isSystemUsesRelation,
  isInfraAccessesRelation,
} from "../models/asset-relation-types";
import { validatePageLayout } from "./validators/page-layout-validator";
import { reassignDuplicateDefinitions } from "./leveled";
import { RecentRemovals } from "./recent-removals";
import { reconcileAssetRollup } from "./leveled/asset-rollup";
import { parseDfd } from "./leveled/leveled-analysis";
import { stripDfdBadges } from "./dfd-badges";
import type { DfdGraphSource } from "./build-dfd-graph";

/** pageIds of dfd.pages — an adopted multi-page DFD is analysable (§11.2.1). */
/**
 * dfd.pages for a save of `xml` (leveled DFDs, §5.2): links of returned
 * cells restored (undo), stale links pruned, duplicated definitions (draw.io "Duplicate page") reassigned to fresh
 * identities against the last saved state. Same array when nothing changes;
 * undefined for classic projects.
 */
function linksForSave(
  project: DFDProjectData,
  xml: string,
  removals: RecentRemovals,
): DFDPage[] | undefined {
  const pages = removals.linksForSave(project.id, project.dfd?.pages, project.dfd?.xml, xml);
  return reassignDuplicateDefinitions({
    xml,
    pages,
    previousXml: project.dfd?.xml,
    previousPages: project.dfd?.pages,
  }).pages;
}

function adoptedPageIds(pages: readonly { pageId: string }[] | undefined) {
  return pages?.map((p) => p.pageId);
}

export interface DFDSaveResult {
  success: boolean;
  dfd: DFDData;
  graphContext: DFDGraphAnalysisContext;
  phaseStatus: PhaseStatusMap;
  lastModified: string;
  validation: ValidationResult;
  error?: string;
  /** Set when the save was refused because of an unsupported page layout. */
  unsupportedPageLayout?: DrawioPageLayout;
}

export interface DFDLoadResult {
  success: boolean;
  hasData: boolean;
  stats?: DFDStats;
  error?: string;
  graphContext: DFDGraphAnalysisContext;
  /**
   * Set when the stored XML has an unsupported page layout. The XML is still
   * handed to draw.io (so the extra pages can be seen and removed), but the
   * model is NOT re-derived from it and project.dfd stays untouched.
   */
  unsupportedPageLayout?: DrawioPageLayout;
}

// ==================== PAGE LAYOUT GUARD ====================
// Phase 0 of the leveled-DFD design (leveled-dfd-multi-diagram-design.md
// §13). The parsers merge all <diagram> pages into one model and
// cannot read compressed pages. Such a layout must never be turned into
// dfd.elements/connections: the merged model is wrong, and an empty parse of
// a compressed page would replace the stored elements and drop their
// properties and asset relations. Every entry point that derives the model
// from XML checks the layout first and refuses.

function unsupportedLayoutValidation(
  layout: DrawioPageLayout,
): ValidationResult {
  return {
    isValid: false,
    isComplete: false,
    errors: validatePageLayout(layout),
    warnings: [],
    scenario: null,
  };
}

function refuseSave(
  emptyResult: DFDSaveResult,
  layout: DrawioPageLayout,
): DFDSaveResult {
  return {
    ...emptyResult,
    validation: unsupportedLayoutValidation(layout),
    error: describeUnsupportedPageLayout(layout),
    unsupportedPageLayout: layout,
  };
}

/**
 * DFDService - Orchestrates DFD operations
 * 
 * Follows Single Responsibility: Only handles DFD business logic
 * Depends on: DFDParser, DFDValidator, DFDStorageAdapter (Dependency Inversion)
 * 
 * Uses DFDProjectData instead of Project to avoid circular dependency with app.
 * Returns DFDSaveResult with just the DFD-related updates, not a full Project.
 */
class DFDService {
  private parser: DFDParser;
  private validator: DFDValidator;
  /** What saves removed, for undo / redo in draw.io (session only). */
  private removals = new RecentRemovals();

  constructor(parser: DFDParser, validator: DFDValidator) {
    this.parser = parser;
    this.validator = validator;
  }

  // ==================== LOAD OPERATIONS ====================

  /**
   * Load DFD data from project into localStorage for DrawIO
   */
  loadDFDForEditing(project: DFDProjectData): DFDLoadResult {
    try {
      const emptyContext = DFDGraphAnalysisContext.createDummyGraph();
      const adapter = createDFDStorageAdapter(project.id);
      adapter.loadToLocalStorage(project.dfd);

      const hasData = Boolean(project.dfd?.xml);

      if (!hasData) {
        // keep any other field (review 2026-11-14: never drop one silently)
        project.dfd = {
          ...(project.dfd ?? {}),
          xml: undefined,
          elements: [],
          connections: [],
          assets: [],
          stats: undefined,
          lastModified: new Date().toISOString(),
        };
        return {
          success: true,
          hasData: false,
          stats: project.dfd.stats,
          graphContext: emptyContext,
        };
      }

      // Phase 0 guard: hand the XML to draw.io (done above) but do not derive
      // the model from an unsupported page layout.
      const pageLayout = inspectDrawioPages(
        project.dfd!.xml,
        adoptedPageIds(project.dfd!.pages),
      );
      if (!pageLayout.supported) {
        console.error(
          "[DFDService] loadDFDForEditing:",
          describeUnsupportedPageLayout(pageLayout),
        );
        return {
          success: true,
          hasData: true,
          stats: project.dfd?.stats,
          error: describeUnsupportedPageLayout(pageLayout),
          graphContext: emptyContext,
          unsupportedPageLayout: pageLayout,
        };
      }

      // Parse XML
      const parseResult = parseDfd(project.dfd!.xml!, project.dfd!.pages, this.parser);
      const { elements, connections, unconnectedDataflows } =
        parseResult;

      // Merge with existing user properties
      const mergedElements = this.mergeElementProperties(
        elements,
        project.dfd?.elements || [],
      );
      const mergedConnections = this.mergeConnectionProperties(
        connections,
        project.dfd?.connections || [],
      );
      const mergedAssets = this.mergeAssetProperties(project.dfd?.assets || []);

      // Sync linkedElements
      const syncedAssets = this.syncAssetLinkedElements(
        mergedElements,
        mergedConnections,
        mergedAssets,
      );

      // Recalculate stats **nach merge**
      const stats = calculateStats(
        mergedElements,
        mergedConnections,
        syncedAssets,
      );

      // Build DFD graph (leveled DFDs: effective model, §6). Graph and
      // validation share one analysis view.
      const graphSource = {
        xml: project.dfd!.xml,
        pages: project.dfd!.pages,
        elements: mergedElements,
        connections: mergedConnections,
        assets: syncedAssets,
      };
      const view = buildAnalysisView(graphSource);
      // The derived values reach the records here, explicitly (graph builder design G3)
      const built = buildDfdGraphWithRecords(graphSource, view);
      const graph = built.graph;

      const graphContext = new DFDGraphAnalysisContext(graph);

      // Run initial validation
      const validation = this.validator.validate(
        built.view.elements,
        built.view.validationConnections,
        syncedAssets,
        stats,
        graph,
        {
          unconnectedDataflows,
          knownAssets: project.knownAssets,
          leveledFindings: view.leveledFindings,
          decomposed: view.decomposed,
          decomposedWeakness: project.decomposedWeakness,
        },
      );

      // Assign fully initialized DFD to project — keeping every other field
      // (page tree, thumbnail, …): this object is the DFD tab's project, and
      // a dfd without `pages` made its validation see every page of a
      // leveled DFD as not adopted after a project switch (2026-11-14).
      project.dfd = {
        ...project.dfd!,
        xml: project.dfd!.xml,
        elements: built.elements,
        connections: built.connections,
        assets: syncedAssets,
        stats,
        validation: this.validator.createValidationData(validation),
        lastModified: new Date().toISOString(),
        graph: graph,
      };

      return { success: true, hasData: true, stats, graphContext };
    } catch (error) {
      return {
        success: false,
        hasData: false,
        error: error instanceof Error ? error.message : "Failed to load DFD",
        graphContext: DFDGraphAnalysisContext.createDummyGraph(),
      };
    }
  }

  // ==================== SAVE OPERATIONS ====================

  /**
   * Merge parsed elements with existing properties
   * Parser gives us fresh geometry/names, but we keep user-defined properties
   */
  private mergeElementProperties(
    parsedElements: DFDElement[],
    existingElements: DFDElement[],
  ): DFDElement[] {
    // Always new objects with their own properties: the parse is shared
    // (leveled-analysis cache). (The graph builder no longer writes into
    // properties — 0.21, graph builder design — the copies stay as a guard.)
    return parsedElements.map((parsed) => {
      const existing = existingElements.find((e) => e.id === parsed.id);
      if (!existing) return { ...parsed, properties: copyProperties(parsed.properties) };

      // Keep geometry/name from parser, but preserve user properties
      return {
        ...parsed,
        properties: existing.properties || copyProperties(parsed.properties),
        assetRelations: existing.assetRelations || parsed.assetRelations,
        // The description lives in the record only (no XML attribute).
        ...(existing.description ? { description: existing.description } : {}),
      };
    });
  }

  /**
   * Merge parsed connections with existing properties
   */
  private mergeConnectionProperties(
    parsedConnections: DFDConnection[],
    existingConnections: DFDConnection[],
  ): DFDConnection[] {
    return parsedConnections.map((parsed) => {
      const existing = existingConnections.find((c) => c.id === parsed.id);
      if (!existing) return { ...parsed, properties: copyProperties(parsed.properties) };

      return {
        ...parsed,
        properties: existing.properties || copyProperties(parsed.properties),
        assetRelations: existing.assetRelations || parsed.assetRelations,
        // The description lives in the record only (no XML attribute).
        ...(existing.description ? { description: existing.description } : {}),
      };
    });
  }

  /**
   * Carry the project's assets through a re-parse of the DrawIO XML.
   *
   * Assets are NOT markers on the canvas — they are references that live in
   * dfd.assets[] and are linked to elements via element.assetRelations. The
   * XML therefore contributes nothing to the asset list; the project's
   * existing assets are the single source of truth and pass through
   * untouched here. linkedElements are cleared and recomputed from
   * assetRelations in syncAssetLinkedElements().
   *
   * (Historically this merged a parsed "asset marker" list against the
   * project's assets — the marker concept has been removed, so there is no
   * parsed list to merge anymore.)
   */
  private mergeAssetProperties(existingAssets: DFDAsset[]): DFDAsset[] {
    return existingAssets.map((a) => ({
      ...a,
      linkedElements: [], // Recomputed by syncAssetLinkedElements()
    }));
  }

  /**
   * Synchronize asset.linkedElements from element.assetRelations
   *
   * This is the SINGLE SOURCE OF TRUTH sync:
   * - element.assetRelations → asset.linkedElements (one-way sync)
   * - Overwrites all linkedElements based on current assetRelations
   * - Called after merge, before validation
   */
  private syncAssetLinkedElements(
    elements: DFDElement[],
    connections: DFDConnection[],
    assets: DFDAsset[],
  ): DFDAsset[] {
    // Build map: assetId → ElementRelation[]
    const assetLinksMap = new Map<string, ElementRelation[]>();

    // Process all elements
    elements.forEach((element) => {
      if (!element.assetRelations || element.assetRelations.length === 0) {
        return;
      }

      element.assetRelations.forEach((relation) => {
        const elementRelation: ElementRelation = {
          elementId: element.id,
          elementName: element.name,
          elementType: element.type,
          displayId: element.displayId,
          relationType: relation.relationType,
          qualifier: isSystemUsesRelation(relation)
            ? relation.qualifier
            : isInfraAccessesRelation(relation)
              ? relation.qualifier
              : undefined,
          notes: relation.notes,
        };

        const existing = assetLinksMap.get(relation.assetId) || [];
        assetLinksMap.set(relation.assetId, [...existing, elementRelation]);
      });
    });

    // Process all connections (DataFlows can also have assetRelations)
    connections.forEach((connection) => {
      if (
        !connection.assetRelations ||
        connection.assetRelations.length === 0
      ) {
        return;
      }

      connection.assetRelations.forEach((relation) => {
        const elementRelation: ElementRelation = {
          elementId: connection.id,
          elementName: connection.name || "Unnamed DataFlow",
          elementType: "DataFlow",
          displayId: connection.displayId,
          relationType: relation.relationType,
          qualifier: isSystemUsesRelation(relation)
            ? relation.qualifier
            : isInfraAccessesRelation(relation)
              ? relation.qualifier
              : undefined,
          notes: relation.notes,
        };

        const existing = assetLinksMap.get(relation.assetId) || [];
        assetLinksMap.set(relation.assetId, [...existing, elementRelation]);
      });
    });

    // Update all assets with computed linkedElements
    return assets.map((asset) => ({
      ...asset,
      linkedElements: assetLinksMap.get(asset.id) || [],
    }));
  }

  /**
   * Save current DFD state
   * Returns DFDSaveResult with DFD data and phase status updates
   * App layer is responsible for merging this into the full Project
   */
  saveDFD(project: DFDProjectData): DFDSaveResult {
    const emptyResult: DFDSaveResult = {
      success: false,
      dfd: {
        elements: [],
        connections: [],
        assets: [], // ← NEW
      },
      graphContext: DFDGraphAnalysisContext.createDummyGraph(),
      phaseStatus: { ...project.phaseStatus },
      lastModified: new Date().toISOString(),
      validation: {
        isValid: false,
        isComplete: false,
        errors: [],
        warnings: [],
        scenario: null,
      },
    };

    try {
      const adapter = createDFDStorageAdapter(project.id);

      // Sync from legacy keys (DrawIO writes to legacy keys)
      adapter.syncFromLegacy();

      // Get current XML — without the badges / zone frames the editor shows
      // (display only, never stored; patch 23)
      const rawXml = adapter.getXml();
      const xml = rawXml ? stripDfdBadges(rawXml) : rawXml;

      // Phase 0 guard: never derive the model from an unsupported layout.
      const pageLayout = inspectDrawioPages(
        xml,
        adoptedPageIds(project.dfd?.pages),
      );
      if (!pageLayout.supported) {
        return refuseSave(emptyResult, pageLayout);
      }

      // Leveled DFD (§5.2): drop identity links whose cell is gone, so a
      // link can never attach to a different cell later. No-op without links.
      // Then give duplicated definitions their own identity (Phase 3.3).
      const pages = linksForSave(project, xml || "", this.removals);

      // Parse and validate
      const { elements, connections, unconnectedDataflows } =
        parseDfd(xml || "", pages, this.parser);

      // An undone deletion gets its record back (properties, asset
      // relations, description), not only what the last save kept.
      const saved = {
        elements: project.dfd?.elements ?? [],
        connections: project.dfd?.connections ?? [],
      };
      const known = this.removals.recordsFor(project.id, saved);
      // Merge with existing properties (preserves assetRelations, user descriptions, etc.)
      const mergedConnections = this.mergeConnectionProperties(
        connections,
        known.connections,
      );
      // Leveled DFD (6d, §9): pending asset relations a part now covers
      // leave the decomposed multiprocess; a decomposition that ended keeps
      // its roll-up as the multiprocess' own relations.
      const mergedElements = reconcileAssetRollup(previousSourceOf(project), {
        xml: xml || undefined,
        pages,
        elements: this.mergeElementProperties(elements, known.elements),
        connections: mergedConnections,
        assets: [],
      });
      this.removals.remember(project.id, saved, {
        elements: mergedElements,
        connections: mergedConnections,
      });

      const mergedAssets = this.mergeAssetProperties(project.dfd?.assets || []);

      // Sync linkedElements from assetRelations (SINGLE SOURCE OF TRUTH)
      const syncedAssets = this.syncAssetLinkedElements(
        mergedElements,
        mergedConnections,
        mergedAssets,
      );

      // Recalculate stats after merge — assets live in dfd.assets[], not
      // in the XML, so parse-time stats always report 0 assets.
      const stats = calculateStats(
        mergedElements,
        mergedConnections,
        syncedAssets,
      );

      // One analysis view for graph and validation (leveled DFDs: leaves
      // and stitched flows, §6).
      const graphSource = {
        xml: xml || undefined,
        pages,
        elements: mergedElements,
        connections: mergedConnections,
        assets: syncedAssets,
      };
      const view = buildAnalysisView(graphSource);
      const graphBuilder = new DefaultDFDGraphBuilder();

      // Detect topology changes — only rebuild graph if structure changed.
      // Property-only changes (e.g. TB.exposureLevel) only need deriveExposureLevels().
      const changeResult = dfdChangeDetector.detect(
        project.dfd?.elements ?? [],
        project.dfd?.connections ?? [],
        mergedElements,
        mergedConnections,
      );

      console.debug(
        "[saveDFD] Topology change:",
        changeResult.level,
        "-",
        changeResult.reason,
      );

      let dfdGraph;
      // The records saved: with the derived values (graph builder design G3)
      let savedElements = mergedElements;
      let savedConnections = mergedConnections;
      let checkedView = view;
      if (
        changeResult.requiresRebuild ||
        !project.dfd?.graph ||
        isLeveled(xml || undefined) // graph holds leaves only: always rebuild
      ) {
        // Full rebuild — topology changed or no existing graph
        const built = buildDfdGraphWithRecords(graphSource, view);
        dfdGraph = built.graph;
        savedElements = built.elements;
        savedConnections = built.connections;
        checkedView = built.view;
      } else {
        // Reuse existing graph — only re-derive exposure levels
        dfdGraph = project.dfd.graph;
        const derived = graphBuilder.deriveExposureLevels(
          mergedElements,
          mergedConnections,
          dfdGraph.dataFlowAnalysis,
          dfdGraph.elementTrustBoundaries,
          dfdGraph.elementChipBoundaries,
          dfdGraph.elementPhysicalBoundaries,
        );
        // Single page only (a leveled DFD always rebuilds): the graph's
        // records are the saved ones, so it takes the same derived values.
        savedElements = applyDerivedProperties(mergedElements, derived.elements);
        savedConnections = applyDerivedProperties(mergedConnections, derived.connections);
        checkedView = analysisViewWithDerived(view, derived);
        dfdGraph = {
          ...dfdGraph,
          elementsById: new Map(savedElements.map((e) => [e.id, e])),
          connectionsById: new Map(savedConnections.map((c) => [c.id, c])),
        };
      }

      console.debug("[saveDFD] DFDGraph ready", dfdGraph);
      const graphContext = new DFDGraphAnalysisContext(dfdGraph);

      const validation = this.validator.validate(
        checkedView.elements,
        checkedView.validationConnections,
        syncedAssets,
        stats,
        dfdGraph,
        {
          unconnectedDataflows,
          leveledFindings: view.leveledFindings,
          decomposed: view.decomposed,
          decomposedWeakness: project.decomposedWeakness,
        },
      );

      // Create DFD data
      const dfdData: DFDData = {
        xml: xml || undefined,
        elements: savedElements,
        connections: savedConnections,
        assets: syncedAssets, // Use synced assets with computed linkedElements
        stats,
        validation: this.validator.createValidationData(validation),
        lastModified: new Date().toISOString(),
        graph: dfdGraph,
        ...(pages ? { pages } : {}),
      };

      // Determine phase status
      const phaseStatus = this.determinePhaseStatus(validation);
      const lastModified = new Date().toISOString();

      // Create updated phase status map
      const updatedPhaseStatus: PhaseStatusMap = {
        ...project.phaseStatus,
        [PHASE_STATUS_KEY.dfd]: phaseStatus,
      };

      return {
        success: true,
        dfd: dfdData,
        graphContext: graphContext,
        phaseStatus: updatedPhaseStatus,
        lastModified,
        validation,
      };
    } catch (error) {
      return {
        ...emptyResult,
        error: error instanceof Error ? error.message : "Failed to save DFD",
      };
    }
  }

  /**
   * Save DFD from XML passed directly — no localStorage read.
   * Called by scheduleDrawioSave() after draw.io autosave event.
   * The autosave event already carries the XML; reading it back from
   * localStorage is unnecessary and adds a race condition.
   */
  saveDFDFromXml(project: DFDProjectData, editorXml: string): DFDSaveResult {
    // The badges / zone frames are display only (patch 23): never stored.
    const xml = stripDfdBadges(editorXml);
    const emptyResult: DFDSaveResult = {
      success: false,
      dfd: { elements: [], connections: [], assets: [] },
      graphContext: DFDGraphAnalysisContext.createDummyGraph(),
      phaseStatus: { ...project.phaseStatus },
      lastModified: new Date().toISOString(),
      validation: {
        isValid: false,
        isComplete: false,
        errors: [],
        warnings: [],
        scenario: null,
      },
    };

    // Phase 0 guard: never derive the model from an unsupported layout.
    const pageLayout = inspectDrawioPages(
      xml,
      adoptedPageIds(project.dfd?.pages),
    );
    if (!pageLayout.supported) {
      return refuseSave(emptyResult, pageLayout);
    }

    try {
      // Leveled DFD (§5.2): drop identity links whose cell is gone, then
      // give duplicated definitions their own identity (Phase 3.3).
      const pages = linksForSave(project, xml, this.removals);

      const { elements, connections, unconnectedDataflows } =
        parseDfd(xml, pages, this.parser);

      // An undone deletion gets its record back (properties, asset
      // relations, description), not only what the last save kept.
      const saved = {
        elements: project.dfd?.elements ?? [],
        connections: project.dfd?.connections ?? [],
      };
      const known = this.removals.recordsFor(project.id, saved);
      const mergedConnections = this.mergeConnectionProperties(
        connections,
        known.connections,
      );
      // Leveled DFD (6d, §9): pending asset relations a part now covers
      // leave the decomposed multiprocess; a decomposition that ended keeps
      // its roll-up as the multiprocess' own relations.
      const mergedElements = reconcileAssetRollup(previousSourceOf(project), {
        xml: xml,
        pages,
        elements: this.mergeElementProperties(elements, known.elements),
        connections: mergedConnections,
        assets: [],
      });
      this.removals.remember(project.id, saved, {
        elements: mergedElements,
        connections: mergedConnections,
      });
      const mergedAssets = this.mergeAssetProperties(project.dfd?.assets || []);
      const syncedAssets = this.syncAssetLinkedElements(
        mergedElements,
        mergedConnections,
        mergedAssets,
      );

      // Recalculate stats after merge — assets live in dfd.assets[], not
      // in the XML, so parse-time stats always report 0 assets.
      const stats = calculateStats(
        mergedElements,
        mergedConnections,
        syncedAssets,
      );

      const graphSource = {
        xml,
        pages,
        elements: mergedElements,
        connections: mergedConnections,
        assets: syncedAssets,
      };
      const view = buildAnalysisView(graphSource);
      const graphBuilder = new DefaultDFDGraphBuilder();
      const changeResult = dfdChangeDetector.detect(
        project.dfd?.elements ?? [],
        project.dfd?.connections ?? [],
        mergedElements,
        mergedConnections,
      );

      let dfdGraph;
      // The records saved: with the derived values (graph builder design G3)
      let savedElements = mergedElements;
      let savedConnections = mergedConnections;
      let checkedView = view;
      if (
        changeResult.requiresRebuild ||
        !project.dfd?.graph ||
        isLeveled(xml) // graph holds leaves only: always rebuild
      ) {
        const built = buildDfdGraphWithRecords(graphSource, view);
        dfdGraph = built.graph;
        savedElements = built.elements;
        savedConnections = built.connections;
        checkedView = built.view;
      } else {
        dfdGraph = project.dfd.graph;
        const derived = graphBuilder.deriveExposureLevels(
          mergedElements,
          mergedConnections,
          dfdGraph.dataFlowAnalysis,
          dfdGraph.elementTrustBoundaries,
          dfdGraph.elementChipBoundaries,
          dfdGraph.elementPhysicalBoundaries,
        );
        // Single page only (a leveled DFD always rebuilds): the graph's
        // records are the saved ones, so it takes the same derived values.
        savedElements = applyDerivedProperties(mergedElements, derived.elements);
        savedConnections = applyDerivedProperties(mergedConnections, derived.connections);
        checkedView = analysisViewWithDerived(view, derived);
        dfdGraph = {
          ...dfdGraph,
          elementsById: new Map(savedElements.map((e) => [e.id, e])),
          connectionsById: new Map(savedConnections.map((c) => [c.id, c])),
        };
      }

      const graphContext = new DFDGraphAnalysisContext(dfdGraph);
      const validation = this.validator.validate(
        checkedView.elements,
        checkedView.validationConnections,
        syncedAssets,
        stats,
        dfdGraph,
        {
          unconnectedDataflows,
          leveledFindings: view.leveledFindings,
          decomposed: view.decomposed,
          decomposedWeakness: project.decomposedWeakness,
        },
      );

      const dfdData: DFDData = {
        xml, // ← direkt, kein localStorage
        elements: savedElements,
        connections: savedConnections,
        assets: syncedAssets,
        stats,
        validation: this.validator.createValidationData(validation),
        lastModified: new Date().toISOString(),
        graph: dfdGraph,
        ...(pages ? { pages } : {}),
      };

      const phaseStatus = this.determinePhaseStatus(validation);
      const updatedPhaseStatus: PhaseStatusMap = {
        ...project.phaseStatus,
        [PHASE_STATUS_KEY.dfd]: phaseStatus,
      };

      return {
        success: true,
        dfd: dfdData,
        graphContext,
        phaseStatus: updatedPhaseStatus,
        lastModified: new Date().toISOString(),
        validation,
      };
    } catch (error) {
      return {
        ...emptyResult,
        error: error instanceof Error ? error.message : "Failed to save DFD",
      };
    }
  }

  // ==================== VALIDATION ====================

  /**
   * Validate current DFD state (without saving) — the editor's diagram in
   * localStorage, unsaved changes included.
   */
  validateCurrentState(project: DFDProjectData): ValidationResult {
    const adapter = createDFDStorageAdapter(project.id);
    adapter.syncFromLegacy();
    return this.validateXml(project, adapter.getXml());
  }

  /**
   * Validate the DFD as stored in the project (project.dfd.xml) — no editor,
   * no localStorage. The app derives the DFD indicators of the open project
   * from it, so they never show a validation stored in the file by an older
   * version (Overview / tab badge, review 2026-10-30). null without a diagram.
   */
  validateSavedState(project: DFDProjectData): ValidationResult | null {
    const xml = project.dfd?.xml;
    return xml ? this.validateXml(project, xml) : null;
  }

  /** The DFD phase status a validation stands for (as the editor sets it on save). */
  phaseStatusOf(validation: ValidationResult): PhaseStatus {
    return this.determinePhaseStatus(validation);
  }

  private validateXml(project: DFDProjectData, xml: string | null | undefined): ValidationResult {
    // Phase 0 guard: report the unsupported layout instead of validating a
    // merged multi-page model. This is what makes the refusal visible in the
    // DFD notification panel.
    const pageLayout = inspectDrawioPages(
      xml,
      adoptedPageIds(project.dfd?.pages),
    );
    if (!pageLayout.supported) {
      return unsupportedLayoutValidation(pageLayout);
    }

    const { elements, connections, unconnectedDataflows } =
      parseDfd(xml || "", project.dfd?.pages, this.parser);

    const mergedConnections = this.mergeConnectionProperties(
      connections,
      project.dfd?.connections || [],
    );
    const mergedElements = this.mergeElementProperties(
      elements,
      project.dfd?.elements || [],
    );

    // NEU — Assets aus project.dfd mergen und linkedElements syncen
    const mergedAssets = this.mergeAssetProperties(project.dfd?.assets || []);
    const syncedAssets = this.syncAssetLinkedElements(
      mergedElements,
      mergedConnections,
      mergedAssets,
    );

    // Recalculate stats after merge — assets live in dfd.assets[], not in
    // the XML, so parse-time stats always report 0 assets.
    const stats = calculateStats(
      mergedElements,
      mergedConnections,
      syncedAssets,
    );

    const graphSource = {
      xml: xml || undefined,
      pages: project.dfd?.pages,
      elements: mergedElements,
      connections: mergedConnections,
      assets: syncedAssets,
    };
    // Validation reads the derived values, the records stay untouched (graph builder design G5)
    const { graph, view } = buildDfdGraphWithRecords(graphSource);

    return this.validator.validate(
      view.elements,
      view.validationConnections,
      syncedAssets,
      stats,
      graph,
      // The canonical asset registry, as on load — not the dfd.assets mirror.
      {
        unconnectedDataflows,
        knownAssets: project.knownAssets,
        leveledFindings: view.leveledFindings,
        decomposed: view.decomposed,
        decomposedWeakness: project.decomposedWeakness,
      },
    );
  }

  /**
   * Get current DFD stats
   */
  getCurrentStats(projectId: string): DFDStats {
    const adapter = createDFDStorageAdapter(projectId);
    adapter.syncFromLegacy();

    const xml = adapter.getXml();
    return parseDfd(xml || "", undefined, this.parser).stats;
  }

  // ==================== PHASE STATUS ====================

  private determinePhaseStatus(validation: ValidationResult): PhaseStatus {
    if (validation.isComplete) return "complete";
    if (validation.isValid) return "in-progress";
    if (validation.errors.length > 0) return "incomplete";
    return "in-progress";
  }

  // ==================== PROJECT SWITCHING ====================

  /**
   * Clear DFD data when switching projects
   */
  clearForProjectSwitch(projectId: string): void {
    this.removals.clear(projectId);
    const adapter = createDFDStorageAdapter(projectId);
    adapter.clearLocalStorage();
    DFDStorageAdapter.clearLegacyStorage();
  }

  // ==================== EXPORT ====================

  /**
   * Get DFD data for project export
   */
  exportDFDData(projectId: string): {
    xml: string | null;
    overviewTable: unknown[];
    threatTables: unknown[][];
  } {
    const adapter = createDFDStorageAdapter(projectId);
    adapter.syncFromLegacy();

    const xml = adapter.getXml();
    return {
      // without the display-only badges / zone frames (patch 23)
      xml: xml ? stripDfdBadges(xml) : xml,
      overviewTable: adapter.getOverviewTable(),
      threatTables: adapter.getThreatTables(),
    };
  }
}

// Export singleton instance with injected dependencies
export const dfdService = new DFDService(dfdParser, dfdValidator);
export default dfdService;

/** The persisted DFD before this save, as the source of its analysis. */
function previousSourceOf(project: DFDProjectData): DfdGraphSource | undefined {
  const dfd = project.dfd;
  if (!dfd) return undefined;
  return {
    xml: dfd.xml,
    pages: dfd.pages,
    elements: dfd.elements ?? [],
    connections: dfd.connections ?? [],
    assets: [],
  };
}

/** A record's own copy of the parsed properties (the parse is shared). */
function copyProperties<T>(properties: T): T {
  return properties && typeof properties === "object" ? ({ ...properties } as T) : properties;
}
