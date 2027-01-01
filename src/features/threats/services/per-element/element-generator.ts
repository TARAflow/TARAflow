// ==================== ELEMENT THREAT GENERATOR ====================
// Single Responsibility: Generate threats using STRIDE per-element method

import type {
  DFDElementReference,
  DFDGraphReference,
  LinkedDFDElement,
  StrideCategory,
} from "shared";
import type {
  Threat,
  ThreatConfiguration,
  ThreatTable,
  ThreatProjectData,
} from "../../models/threat-types";
import {
  STRIDE_PER_ELEMENT_TYPE,
  generateThreatIdPerElement,
  generateThreatIdForInterface,
} from "../../models/per-element-types";
import { createEmptyThreat } from "../../models/threat-types";
import { genericThreatText } from "../threat-text-source";

/**
 * Cap on how many catalog STRIDE-category controls a generic (template-less)
 * threat receives, so the register never shows a threat flooded with the full
 * category list. Kept in sync with the attack-path enrichment cap
 * (build-attack-path-threat-references.ts).
 */
const GENERIC_CATEGORY_CONTROL_CAP = 4;

/**
 * Element types that receive a threat only where the catalog has a template
 * for the element (no generic fallback). A physical boundary is a housing,
 * cabinet or room: an impersonation threat makes sense for a room with
 * access control, not for a device enclosure — the catalog's boundaryType
 * context decides, and a category without a matching template is skipped.
 */
const TEMPLATE_ONLY_TYPES = new Set(["PhysicalBoundary"]);

/** Boundaries with a threat table of their own (never in a trust boundary's). */
const OWN_TABLE_BOUNDARY_TYPES = new Set(["PhysicalBoundary", "ChipBoundary"]);
import {
  findElementTemplate,
  getLocalizedElementThreat,
  getLocalizedElementAttack,
  getLocalizedElementCause,
  threatTextLanguageOf,
  selectCategoryControls,
  selectCategoryVerifications,
} from "../threat-catalog-service";
import { createStrategy } from "../strategies/strategy-factory";
import type { IGeneratorStrategy } from "../../models/strategy-types";
import { modulesToSource } from "../../models/strategy-types";
import { shouldEliminateThreat } from "../threat-elimination-filter";
import { isPhysicalCoupling, isPhysicalWorld } from "../physical-coupling-scope";
import { buildTransducerContext, impactAnchorIds, isVariantBSensor, SENSOR_SURFACE_STRIDE, strideBaseFor } from "../transducer/transducer-context";
import type { MatchScope } from "../threat-catalog-service";
import { safetyFunctionsOfElement, safetyFunctionsOfFlow } from "../../utils/threat-asset-utils";
import {
  getImplementedMitigationHints,
  mergeMitigationHints,
} from "../implemented-controls-mapper";
import {
  mergeGeneratedTables,
  elementThreatNaturalKey,
} from "../threat-identity";

// ==================== ASSET REVERSE INDEX ====================

/**
 * Build the reverse index elementId → assetIds[] from the asset reference.
 *
 * Single source of truth for asset↔element linkage during threat generation.
 * Used by BOTH the full project generator and the incremental sync add-path
 * (element-sync.ts), so a newly synced element receives the same
 * linkedAssetIds a full regeneration would produce — no divergence.
 */
/**
 * A flow between two external entities is out of the analysis scope — on a
 * single-page DFD as on a leveled one, where the effective model excludes it
 * (DFD_EE_TO_EE_FLOW), and as in per-interaction mode. Before, a single-page
 * DFD got per-element threats on it that vanished as soon as the DFD became
 * leveled, e.g. by a component import (manual test 2026-11-07).
 */
export function isEeToEeFlow(
  connection: { from?: string; to?: string },
  graph: Pick<DFDGraphReference, "elementsById">,
): boolean {
  const type = (id: string | undefined) => (id ? graph.elementsById.get(id)?.type : undefined);
  return type(connection.from) === "ExternalEntity" && type(connection.to) === "ExternalEntity";
}

/**
 * The match scope of an element (transducer design §4.2, phase 1): a sensor's
 * or actuator's inbound physical coupling (worst case) as the `edge` — the
 * same facts per interaction sees (P2). No other element has an edge per
 * element; the element type is added by the template lookup. A data flow
 * that crosses a physical boundary says so (R-4).
 */
export function elementMatchScope(
  element: { id: string; type: string },
  project: Pick<ThreatProjectData, "dfdGraph"> & Partial<Pick<ThreatProjectData, "assetDataRef">>,
): MatchScope | undefined {
  // §4a (FR-S11): linked to a safety function or an asset serving one; a
  // flow also through the element it delivers to (safetyFunctionsOfFlow)
  const served =
    element.type === "DataFlow"
      ? safetyFunctionsOfFlow(element.id, project.dfdGraph?.connectionsById?.get(element.id)?.to, project.assetDataRef)
      : safetyFunctionsOfElement(element.id, project.assetDataRef);
  const safety = served.length > 0 ? { safetyContext: true } : {};
  // R-4: a flow out of an enclosure — the same fact per interaction sees
  if (element.type === "DataFlow") {
    const scope = {
      ...(project.dfdGraph?.dataFlowAnalysis?.get(element.id)?.crossesPhysicalBoundary ? { crossesPhysicalBoundary: true } : {}),
      ...safety,
    };
    return Object.keys(scope).length > 0 ? scope : undefined;
  }
  const edge =
    (element.type === "Sensor" || element.type === "Actuator") && project.dfdGraph
      ? buildTransducerContext(project.dfdGraph, element.id)?.inboundEdge
      : undefined;
  const scope = { ...(edge ? { edge } : {}), ...safety };
  return Object.keys(scope).length > 0 ? scope : undefined;
}

export function buildElementToAssetsIndex(
  assetDataRef: ThreatProjectData["assetDataRef"],
): Map<string, string[]> {
  const elementToAssets = new Map<string, string[]>();
  if (!assetDataRef) return elementToAssets;
  for (const asset of assetDataRef.assets) {
    for (const elementId of asset.linkedElementIds ?? []) {
      const existing = elementToAssets.get(elementId) ?? [];
      existing.push(asset.id);
      elementToAssets.set(elementId, existing);
    }
  }
  return elementToAssets;
}

// ==================== ELEMENT THREAT GENERATOR ====================

export class ElementThreatGenerator {
  generateThreatsForProject(
    project: ThreatProjectData,
    configuration?: ThreatConfiguration,
    options?: { keepManual?: boolean },
  ): ThreatTable[] {
    if (!project.dfdGraph) return [];

    // Create strategy for this generation run
    const strategy = createStrategy();

    const graph = project.dfdGraph;
    const tables: ThreatTable[] = [];

    // ── Asset reverse index: elementId → assetIds[] ──────────────────────
    const elementToAssets = buildElementToAssetsIndex(project.assetDataRef);

    // ── Trust Boundary tables ─────────────────────────────────────────────
    // Build effective TB → elements map from effectiveElementTrustBoundary.
    // This uses the INNERMOST TB per element, preventing duplicates when
    // TrustBoundaries are nested (TB-B inside TB-A: element only appears in TB-B).
    const effectiveTBElements = new Map<string, string[]>();
    for (const [elementId, tbId] of graph.effectiveElementTrustBoundary) {
      if (!tbId) continue;
      const existing = effectiveTBElements.get(tbId) ?? [];
      existing.push(elementId);
      effectiveTBElements.set(tbId, existing);
    }

    for (const [trustBoundaryId, elementIds] of effectiveTBElements) {
      const trustBoundary = graph.elementsById.get(trustBoundaryId);
      if (!trustBoundary) continue;

      const applicableElements = elementIds
        .map((id) => graph.elementsById.get(id))
        .filter((el): el is NonNullable<typeof el> => {
          if (!el) return false;
          if (el.type === "TrustBoundary" || el.type === "ExternalEntity")
            return false;
          // A physical or chip boundary inside a trust boundary gets its own
          // table below; generating it here too put its threats into the
          // trust boundary's table and the de-duplication dropped them from
          // the boundary's own table.
          if (OWN_TABLE_BOUNDARY_TYPES.has(el.type)) return false;
          const stride = STRIDE_PER_ELEMENT_TYPE[el.type];
          return stride !== undefined && stride.length > 0;
        });

      if (applicableElements.length === 0) continue;

      const threats = this.generateThreatsForElements(
        applicableElements,
        trustBoundaryId,
        trustBoundary.name,
        trustBoundary.displayId ?? "",
        elementToAssets,
        project,
        strategy,
      );

      if (threats.length > 0) {
        tables.push({
          trustBoundaryId,
          trustBoundaryName: trustBoundary.name,
          displayIdentifier: `[${trustBoundary.displayId}]`,
          threats,
        });
      }
    }

    // ── Data Flows ────────────────────────────────────────────────────────
    const { tbThreats, crossBoundaryThreats } =
      this.generateDataFlowThreatsGrouped(
        graph,
        elementToAssets,
        project,
        strategy,
      );

    for (const table of tables) {
      if (!table.trustBoundaryId) continue;
      const dfThreats = tbThreats.get(table.trustBoundaryId);
      if (dfThreats?.length) table.threats = [...table.threats, ...dfThreats];
    }

    for (const [tbId, dfThreats] of tbThreats) {
      if (tables.some((t) => t.trustBoundaryId === tbId)) continue;
      const tb = graph.elementsById.get(tbId);
      if (!tb) continue;
      tables.push({
        trustBoundaryId: tbId,
        trustBoundaryName: tb.name,
        displayIdentifier: `[${tb.displayId}]`,
        threats: dfThreats,
      });
    }

    if (crossBoundaryThreats.length > 0) {
      tables.push({
        trustBoundaryId: null,
        trustBoundaryName: "Data Flows",
        displayIdentifier: "[DF]",
        threats: crossBoundaryThreats,
      });
    }

    // ── External Entities ─────────────────────────────────────────────────
    const eeThreats = this.generateExternalEntityThreats(
      graph,
      elementToAssets,
      project,
      strategy,
    );
    if (eeThreats.length > 0) {
      tables.push({
        trustBoundaryId: null,
        trustBoundaryName: "External Entities",
        displayIdentifier: "[EE]",
        threats: eeThreats,
      });
    }

    // ── Interfaces — grouped by PhysicalBoundary or ChipBoundary ─────────
    // Each PB/CB gets its own threat table. Interfaces with no parent
    // boundary fall into a shared "[IF]" fallback table.
    const ifTableMap = this.generateInterfaceThreatsGrouped(
      graph,
      elementToAssets,
      project,
      strategy,
    );
    for (const [parentId, threats] of ifTableMap) {
      if (threats.length === 0) continue;
      if (parentId === "__no_parent__") {
        tables.push({
          trustBoundaryId: null,
          trustBoundaryName: "Physical Interfaces",
          displayIdentifier: "[IF]",
          threats,
        });
      } else {
        const parent = graph.elementsById.get(parentId);
        tables.push({
          trustBoundaryId: parentId,
          trustBoundaryName: parent?.name ?? parentId,
          displayIdentifier: `[${parent?.displayId ?? parentId}]`,
          threats,
        });
      }
    }

    // ── ChipBoundary element threats — one table per ChipBoundary ─────────
    const cbTableMap = this.generateChipBoundaryThreats(
      graph,
      elementToAssets,
      project,
      strategy,
    );
    for (const [cbId, threats] of cbTableMap) {
      if (threats.length === 0) continue;
      const cb = graph.elementsById.get(cbId);
      tables.push({
        trustBoundaryId: cbId,
        trustBoundaryName: cb?.name ?? cbId,
        displayIdentifier: `[${cb?.displayId ?? cbId}]`,
        threats,
      });
    }

    // ── PhysicalBoundary element threats — one table per PhysicalBoundary ──
    const pbTableMap = this.generatePhysicalBoundaryThreats(
      graph,
      elementToAssets,
      project,
      strategy,
    );
    for (const [pbId, threats] of pbTableMap) {
      if (threats.length === 0) continue;
      const pb = graph.elementsById.get(pbId);
      tables.push({
        trustBoundaryId: pbId,
        trustBoundaryName: pb?.name ?? pbId,
        displayIdentifier: `[${pb?.displayId ?? pbId}]`,
        threats,
      });
    }

    // ── Coverage fallback: boundary-less TB-only element types ────────────
    // Process / DataStore / Multiprocess / Sensor / Actuator are otherwise
    // reached ONLY through the trust-boundary pass. An instance outside every
    // TrustBoundary (common for Sensors/Actuators in OT models) would silently
    // produce no threats. The effectiveElementTrustBoundary guard ensures we
    // only pick up what the TB pass skipped — no double emission.
    const TB_ONLY_TYPES = new Set([
      "Process",
      "Multiprocess",
      "DataStore",
      "Sensor",
      "Actuator",
    ]);
    const unboundedThreats: Threat[] = [];
    for (const element of graph.elementsById.values()) {
      if (!TB_ONLY_TYPES.has(element.type)) continue;
      if (graph.effectiveElementTrustBoundary.get(element.id)) continue;
      const stride = STRIDE_PER_ELEMENT_TYPE[element.type];
      if (!stride || stride.length === 0) continue;
      unboundedThreats.push(
        ...this.generateThreatsForElement(
          element,
          null,
          "Unbounded Elements",
          "",
          elementToAssets,
          project,
          strategy,
        ),
      );
    }
    if (unboundedThreats.length > 0) {
      tables.push({
        trustBoundaryId: null,
        trustBoundaryName: "Unbounded Elements",
        displayIdentifier: "[UB]",
        threats: unboundedThreats,
      });
    }

    // One table per boundary: a physical or chip boundary holds the threats
    // of its interfaces and its own element threats — two tables with the
    // same boundary were listed twice under the same name.
    const tableByBoundary = new Map<string, ThreatTable>();
    const mergedTables: ThreatTable[] = [];
    for (const table of tables) {
      const first = table.trustBoundaryId
        ? tableByBoundary.get(table.trustBoundaryId)
        : undefined;
      if (first) {
        first.threats = [...first.threats, ...table.threats];
        continue;
      }
      if (table.trustBoundaryId) tableByBoundary.set(table.trustBoundaryId, table);
      mergedTables.push(table);
    }

    // Safety net: deduplicate threats that appear twice for the SAME element
    // (e.g. a DataFlow threat that could theoretically land in two tables).
    // NB: not keyed on id — createEmptyThreat mints a fresh UUID per threat.
    // Keyed on element + display label, NOT the display label alone: display
    // ids derive from the element's displayId, which is not unique across
    // element kinds. A PhysicalBoundary and a ChipBoundary both labelled "SDC"
    // produced identical labels (SDC-T-1 …) and the chip boundary's threats
    // were silently dropped.
    const seenThreats = new Set<string>();
    const deduplicatedTables = mergedTables
      .map((table) => ({
        ...table,
        threats: table.threats.filter((threat) => {
          const key = `${threat.linkedElement?.elementId ?? ""}|${threat.displayId}`;
          if (seenThreats.has(key)) return false;
          seenThreats.add(key);
          return true;
        }),
      }))
      .filter((table) => table.threats.length > 0);

    // ── Preserve analyst-owned fields across full regeneration ────────────
    // A full regeneration rebuilds every threat from scratch (createEmptyThreat),
    // which would otherwise discard analyst edits (relevance, notes, custom
    // entries, ...) from the previous set — the renumber data-loss bug. Match
    // each fresh threat to its predecessor by stable natural key
    // (elementId + strideCategory) and carry the analyst fields over. When there
    // is no previous set the fresh tables are returned unchanged.
    return mergeGeneratedTables(
      deduplicatedTables,
      project.threats?.perElementTables,
      elementThreatNaturalKey,
      {
        keepManual: options?.keepManual,
        manualHints: (t) => {
          const el = t.linkedElement
            ? project.dfdGraph?.elementsById.get(t.linkedElement.elementId)
            : undefined;
          return el
            ? getImplementedMitigationHints(el.type, ((el as any).properties as Record<string, unknown> | null) ?? null, t.strideCategory)
            : [];
        },
      },
    );
  }

  // ── Private generators ──────────────────────────────────────────────────

  /**
   * Generate Interface threats grouped by parent PhysicalBoundary or ChipBoundary.
   * Interfaces belong exclusively to PB or CB — never to TrustBoundary.
   * Returns a Map<parentId | "__no_parent__", Threat[]> for table building.
   */
  private generateInterfaceThreatsGrouped(
    graph: DFDGraphReference,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Map<string, Threat[]> {
    const tableMap = new Map<string, Threat[]>();

    for (const element of graph.elementsById.values()) {
      if (element.type !== "Interface" && element.type !== "PhysicalInterface")
        continue;

      // Resolve parent: PB > CB > fallback
      const pbIds = graph.elementPhysicalBoundaries?.get(element.id) ?? [];
      const cbIds = graph.elementChipBoundaries?.get(element.id) ?? [];
      const parentId = pbIds[0] ?? cbIds[0] ?? "__no_parent__";
      const parent =
        parentId !== "__no_parent__" ? graph.elementsById.get(parentId) : null;
      const parentName = parent?.name ?? "Physical Interfaces";
      const parentDisplayId = parent?.displayId ?? "";

      const threats = this.generateThreatsForElement(
        element,
        parentId !== "__no_parent__" ? parentId : null,
        parentName,
        parentDisplayId,
        elementToAssets,
        project,
        strategy,
      );

      const existing = tableMap.get(parentId) ?? [];
      tableMap.set(parentId, [...existing, ...threats]);
    }

    return tableMap;
  }

  /**
   * Generate ChipBoundary element threats, one table per ChipBoundary.
   * Returns Map<chipBoundaryId, Threat[]>.
   */
  private generateChipBoundaryThreats(
    graph: DFDGraphReference,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Map<string, Threat[]> {
    const tableMap = new Map<string, Threat[]>();

    for (const element of graph.elementsById.values()) {
      if (element.type !== "ChipBoundary") continue;

      const threats = this.generateThreatsForElement(
        element,
        element.id,
        element.name,
        element.displayId ?? "",
        elementToAssets,
        project,
        strategy,
      );

      tableMap.set(element.id, threats);
    }

    return tableMap;
  }

  /**
   * Generate PhysicalBoundary element threats, one table per PhysicalBoundary.
   * PB is always its own table owner — it never has a TrustBoundary as parent.
   * Returns Map<physicalBoundaryId, Threat[]>.
   */
  private generatePhysicalBoundaryThreats(
    graph: DFDGraphReference,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Map<string, Threat[]> {
    const tableMap = new Map<string, Threat[]>();

    for (const element of graph.elementsById.values()) {
      if (element.type !== "PhysicalBoundary") continue;
      tableMap.set(
        element.id,
        this.generatePhysicalBoundaryElementThreats(
          element,
          elementToAssets,
          project,
          strategy,
        ),
      );
    }

    return tableMap;
  }

  generateDataFlowThreatsGrouped(
    graph: DFDGraphReference,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): { tbThreats: Map<string, Threat[]>; crossBoundaryThreats: Threat[] } {
    const tbThreats = new Map<string, Threat[]>();
    const crossBoundaryThreats: Threat[] = [];

    for (const connection of graph.connectionsById.values()) {
      const isExcluded =
        connection?.excludeFromThreatGen ||
        (connection as any)?.properties?.excludeFromThreatGen;
      if (isExcluded) continue;
      if (isEeToEeFlow(connection, graph)) continue;
      // F3: a physical coupling is no cyber interface (physical-coupling-scope.ts)
      if (isPhysicalCoupling(connection)) continue;

      // Properties MUST travel with the element: the strategy's property
      // modifiers (e.g. EL0 → no S/I) and the template matching read them.
      // They were dropped here, so data-flow properties never had any effect
      // in per-element mode (per-interaction always passed them).
      const dataFlowElement: DFDElementReference = {
        id: connection.id,
        type: "DataFlow",
        name: connection.name || connection.label || connection.id,
        displayId: connection.displayId,
        properties: (connection as any)?.properties ?? {},
      } as DFDElementReference;

      const sourceTB = graph.effectiveElementTrustBoundary.get(connection.from);
      const targetTB = graph.effectiveElementTrustBoundary.get(connection.to);

      if (sourceTB && sourceTB === targetTB) {
        const tbId = sourceTB;
        const tb = graph.elementsById.get(tbId);
        const threats = this.generateThreatsForElement(
          dataFlowElement,
          tbId,
          tb?.name ?? "Unknown",
          tb?.displayId ?? "",
          elementToAssets,
          project,
          strategy,
        );
        const existing = tbThreats.get(tbId) ?? [];
        tbThreats.set(tbId, [...existing, ...threats]);
      } else {
        crossBoundaryThreats.push(
          ...this.generateThreatsForElement(
            dataFlowElement,
            null,
            "Data Flows",
            "",
            elementToAssets,
            project,
            strategy,
          ),
        );
      }
    }

    return { tbThreats, crossBoundaryThreats };
  }

  private generateExternalEntityThreats(
    graph: DFDGraphReference,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Threat[] {
    const threats: Threat[] = [];
    for (const element of graph.elementsById.values()) {
      if (element.type !== "ExternalEntity") continue;
      // F4: the physical world is no actor (physical-coupling-scope.ts)
      if (isPhysicalWorld(element.id, graph)) continue;
      threats.push(
        ...this.generateThreatsForElement(
          element,
          null,
          "External Entities",
          "",
          elementToAssets,
          project,
          strategy,
        ),
      );
    }
    return threats;
  }

  private generateThreatsForElements(
    elements: DFDElementReference[],
    trustBoundaryId: string | null,
    trustBoundaryName: string,
    trustBoundaryDisplayId: string,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Threat[] {
    return elements.flatMap((el) =>
      this.generateThreatsForElement(
        el,
        trustBoundaryId,
        trustBoundaryName,
        trustBoundaryDisplayId,
        elementToAssets,
        project,
        strategy,
      ),
    );
  }

  /**
   * The element threats of one physical boundary — used by the
   * per-interaction method too: an enclosure has no flows and no partners,
   * so both methods take its threats from the physical element templates
   * (not from the sender/receiver flow templates).
   */
  public generatePhysicalBoundaryElementThreats(
    element: DFDElementReference,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Threat[] {
    return this.generateThreatsForElement(
      element,
      element.id,
      element.name,
      element.displayId ?? "",
      elementToAssets,
      project,
      strategy,
    );
  }

  /**
   * The threats of one interface — used by the per-interaction method too:
   * an interface has no flow of its own and no interaction partner, so both
   * methods take its threats from the interface element templates.
   */
  public generateInterfaceElementThreats(
    element: DFDElementReference,
    tableId: string | null,
    tableName: string,
    tableDisplayId: string,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Threat[] {
    return this.generateThreatsForElement(
      element,
      tableId,
      tableName,
      tableDisplayId,
      elementToAssets,
      project,
      strategy,
    );
  }

  /**
   * The physical surface of a sensor no physical coupling feeds — used by the
   * per-interaction method (Variant B, transducer design §7.4): the same
   * per-element templates, anchored on the sensor, restricted to the surface
   * categories. With a stimulus edge (Variant A) the edge carries them.
   */
  public generateSensorSurfaceThreats(
    element: DFDElementReference,
    tableId: string | null,
    tableName: string,
    tableDisplayId: string,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Threat[] {
    if (!project.dfdGraph || !isVariantBSensor(project.dfdGraph, element.id)) return [];
    return this.generateThreatsForElement(
      element,
      tableId,
      tableName,
      tableDisplayId,
      elementToAssets,
      project,
      strategy,
      SENSOR_SURFACE_STRIDE,
    );
  }

  /** The categories generateSensorSurfaceThreats gives this element — for the sync check. */
  public getSensorSurfaceStrideCategories(
    element: DFDElementReference,
    project: ThreatProjectData,
  ): StrideCategory[] {
    if (!project.dfdGraph || !isVariantBSensor(project.dfdGraph, element.id)) return [];
    return this.getEffectiveStrideCategories(element, project).filter((c) =>
      (SENSOR_SURFACE_STRIDE as readonly string[]).includes(c),
    );
  }

  private generateThreatsForElement(
    element: DFDElementReference,
    trustBoundaryId: string | null,
    trustBoundaryName: string,
    trustBoundaryDisplayId: string,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
    only?: readonly StrideCategory[],
  ): Threat[] {
    // Parts of an imported component get the component's threats (§7.1).
    if (project.excludedElementIds?.has(element.id)) return [];
    const baseCategories = strideBaseFor(element, STRIDE_PER_ELEMENT_TYPE[element.type] || []) as StrideCategory[];

    // Unified pipeline — returns categories + which modules were active
    const { categories: applicableStride } = strategy.getStrideCategories(
      element,
      baseCategories,
      project,
      project.threats?.configuration ?? {
        activeMethod: "per-element",
        zeroTrustMode: false,
        showThreatActor: false,
        forceClassicMode: false,
        customElementTemplates: [],
        customInteractionTemplates: [],
        customMitigations: [],
        customVerifications: [],
      },
    );

    const isInterface =
      element.type === "Interface" || element.type === "PhysicalInterface";

    const elementProps = (element as any).properties ?? {};
    return applicableStride
      .filter((strideCategory) => !only || only.includes(strideCategory))
      .filter(
        (strideCategory) =>
          !shouldEliminateThreat(element.type, elementProps, strideCategory),
      )
      .filter(
        (strideCategory) =>
          !TEMPLATE_ONLY_TYPES.has(element.type) ||
          strategy.selectElementTemplate(
            strideCategory,
            element.type,
            project,
            elementProps,
            elementMatchScope(element, project),
          ) !== undefined,
      )
      .map((strideCategory) =>
        this.createThreatForElement(
          element,
          strideCategory,
          trustBoundaryId,
          trustBoundaryName,
          trustBoundaryDisplayId,
          isInterface,
          elementToAssets,
          project,
          strategy,
        ),
      );
  }

  /**
   * The STRIDE categories this element would receive a generated threat for.
   *
   * checkSyncStatus calls this for EVERY element on EVERY DFD change, against a
   * minimal project stub that lacks the enrichment context (hazards etc.) the
   * generation strategy expects — and possibly for element types the strategy
   * doesn't map. It must therefore be total: any failure inside the strategy or
   * elimination filter falls back to the raw base table rather than throwing,
   * because a throw here would discard the entire sync status (including
   * renumber/rename detection) and silently kill sync.
   *
   * On the happy path it runs the same base → strategy → elimination pipeline
   * as generation, so an element whose categories are all eliminated (e.g. an
   * internal, authenticated ExternalEntity losing both S and R) is correctly
   * NOT reported as missing.
   */
  public getEffectiveStrideCategories(
    element: DFDElementReference,
    project: ThreatProjectData,
  ): StrideCategory[] {
    if (project.excludedElementIds?.has(element.id)) return [];
    // F4: the physical world gets no threat — not "missing" in the sync check
    if (project.dfdGraph && isPhysicalWorld(element.id, project.dfdGraph)) return [];
    const baseCategories = strideBaseFor(element, STRIDE_PER_ELEMENT_TYPE[element.type] || []) as StrideCategory[];
    try {
      const { categories } = createStrategy().getStrideCategories(
        element,
        baseCategories,
        project,
        project.threats?.configuration ?? {
          activeMethod: "per-element",
          zeroTrustMode: false,
          showThreatActor: false,
          forceClassicMode: false,
          customElementTemplates: [],
          customInteractionTemplates: [],
          customMitigations: [],
          customVerifications: [],
        },
      );
      const elementProps = (element as any).properties ?? {};
      return categories.filter(
        (strideCategory) =>
          !shouldEliminateThreat(element.type, elementProps, strideCategory) &&
          (!TEMPLATE_ONLY_TYPES.has(element.type) ||
            findElementTemplate(
              strideCategory,
              element.type,
              project,
              elementProps,
              elementMatchScope(element, project),
            ) !== undefined),
      );
    } catch {
      // Total fallback for the sync stub: treat the base table as the answer.
      return baseCategories;
    }
  }

  private createThreatForElement(
    element: DFDElementReference,
    strideCategory: StrideCategory,
    trustBoundaryId: string | null,
    trustBoundaryName: string,
    trustBoundaryDisplayId: string,
    isInterface: boolean,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
  ): Threat {
    const threatId = isInterface
      ? generateThreatIdForInterface(
          trustBoundaryDisplayId || "TB-EXT",
          element.displayId || element.id,
          strideCategory,
          1,
        )
      : generateThreatIdPerElement(
          element.displayId || element.id,
          strideCategory,
          1,
        );

    const threat = createEmptyThreat(
      threatId,
      strideCategory,
      trustBoundaryId,
      trustBoundaryName,
      trustBoundaryDisplayId,
    );

    threat.linkedElement = {
      elementId: element.id,
      elementName: element.name,
      elementType: element.type,
      displayId: element.displayId,
    } as LinkedDFDElement;

    // impact anchor (transducer §7.2): an actuator, or a command flow into
    // one, also endangers what its physical actuation reaches
    const anchorIds = [element.id, ...(project.dfdGraph ? impactAnchorIds(project.dfdGraph, element.id) : [])];
    threat.linkedAssetIds = [...new Set(anchorIds.flatMap((id) => elementToAssets?.get(id) ?? []))];

    // Determine source from active modules
    const config = project.threats?.configuration;
    const defaultConfig = {
      activeMethod: "per-element" as const,
      zeroTrustMode: false,
      showThreatActor: false,
      forceClassicMode: false,
      customElementTemplates: [],
      customInteractionTemplates: [],
      customMitigations: [],
      customVerifications: [],
    };
    const { modules, reclaimed } = strategy.getStrideCategories(
      element,
      [strideCategory],
      project,
      config ?? defaultConfig,
    );
    threat.source = modulesToSource(modules);
    // D7: a slot an explicit gap took back — only the gap facts compete for it
    const matchScope = elementMatchScope(element, project);
    const templateScope = reclaimed?.includes(strideCategory)
      ? { ...matchScope, reclaimedGapSlot: true }
      : matchScope;

    // Set initial impact from CIANAAA module
    const initialImpact = strategy.getInitialImpact(
      element,
      strideCategory,
      project,
    );
    if (initialImpact !== undefined) {
      threat.initialImpact = initialImpact;
    }

    // ── Catalog lookup ────────────────────────────────────────────────────
    const elementProps =
      ((element as any).properties as Record<string, unknown> | null) ?? null;
    const template = strategy.selectElementTemplate(
      strideCategory,
      element.type,
      project,
      elementProps,
      templateScope,
    );

    // Descriptions stored empty → rendered from i18n at display time.
    // Set them here so the dialog/table has immediate content without
    // requiring a separate i18n lookup call at each render.
    // The texts in the project language, never the UI's (0.22 item 5a).
    const lang = threatTextLanguageOf(project);
    if (template) {
      threat.templateId = template.id; // ← traceability: which catalog entry produced this
      const domain = template.domain ?? "general";
      threat.templateRef = { kind: "element", domain };
      // further gap causes the slot winner carries (0.22 item 6, D1)
      if (template.furtherCauses?.length) threat.furtherCauses = template.furtherCauses;
      threat.threatDescription = getLocalizedElementThreat(template.id, domain, lang);
      threat.attackDescription = getLocalizedElementAttack(template.id, domain, lang);
      threat.causeDescription = getLocalizedElementCause(template.id, domain, lang);
      const templateMitigations = template.mitigations.map((id) => ({
        id,
      }));
      const hints = getImplementedMitigationHints(
        element.type,
        elementProps,
        strideCategory,
      );
      threat.proposedMitigations = mergeMitigationHints(
        templateMitigations,
        hints,
      );
      threat.proposedVerifications = template.verifications.map((id) => ({
        id,
      }));
    } else {
      // Coverage gap: no catalog element template for this
      // (elementType, strideCategory). Some element types are emitted without
      // authored templates yet (e.g. Sensor / Actuator — see TB_ONLY_TYPES),
      // which otherwise yields a content-less threat (empty description,
      // no mitigations, no verifications). Fall back to a generic,
      // category-based threat so the register never shows an empty shell.
      // A real template, once authored, wins via selectElementTemplate and this
      // branch is skipped.
      threat.templateId = `__generic-${strideCategory}`;
      threat.threatDescription = genericThreatText(strideCategory, lang);
      threat.attackDescription = "";
      threat.causeDescription = "";
      const hints = getImplementedMitigationHints(
        element.type,
        elementProps,
        strideCategory,
      );
      // Curated cap: never flood a generic (template-less) threat with the
      // full category list. Analyst refines in the Risk tab. Implemented hints
      // may still append beyond this via mergeMitigationHints. Only controls
      // whose context fits the project (catalog design D4).
      const tags = project.info?.tags;
      threat.proposedMitigations = mergeMitigationHints(
        selectCategoryControls(strideCategory, { tags, limit: GENERIC_CATEGORY_CONTROL_CAP })
          .map((m) => ({ id: m.id })),
        hints,
      );
      threat.proposedVerifications = selectCategoryVerifications(strideCategory, {
        tags,
        limit: GENERIC_CATEGORY_CONTROL_CAP,
      }).map((v) => ({ id: v.id }));
    }

    return threat;
  }

  /**
   * Public entry point for sync — generates threats for a single element.
   * Strategy is auto-detected from project context.
   */
  public generateThreatsForSingleElement(
    element: DFDElementReference,
    trustBoundaryId: string | null,
    trustBoundaryName: string,
    trustBoundaryDisplayId: string,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
  ): Threat[] {
    const strategy = createStrategy();
    return this.generateThreatsForElement(
      element,
      trustBoundaryId,
      trustBoundaryName,
      trustBoundaryDisplayId,
      elementToAssets,
      project,
      strategy,
    );
  }
}

// ==================== EXPORT SINGLETON ====================

export const elementThreatGenerator = new ElementThreatGenerator();