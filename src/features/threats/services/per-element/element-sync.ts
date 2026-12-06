// ==================== ELEMENT THREAT SYNC ====================
// Single Responsibility: Synchronize per-element threats with DFD changes
// Now using DFDGraph for efficient element analysis

import type {
  Threat,
  ThreatTable,
  ThreatProjectData,
  ThreatSyncStatus,
  ThreatSyncResult,
} from "../../models/threat-types";
import { ElementChange } from "../../models/per-element-types";
import { isPhysicalCoupling } from "../physical-coupling-scope";
import {
  elementThreatGenerator,
  buildElementToAssetsIndex,
  isEeToEeFlow,
} from "./element-generator";
import {
  DFDAnalysisContext,
  DFDElementReference,
  DFDConnectionReference,
  DFDGraphReference,
  type LinkedDFDElement,
} from "shared";

// ==================== TRUST BOUNDARY CHANGE ====================

interface TrustBoundaryChange {
  tableIndex: number;
  oldName: string;
  newName: string;
  trustBoundaryId: string;
}

// ==================== ELEMENT SYNC SERVICE ====================

export class ElementThreatSync {
  /**
   * Check if threats are in sync with DFD elements using DFDGraph
   */
  checkSyncStatus(
    project: ThreatProjectData,
    tables: ThreatTable[],
  ): ThreatSyncStatus {
    if (!project.dfdGraph) {
      return this.createEmptySyncStatus();
    }

    const graph = project.dfdGraph;
    const threatenedElements = new Set<string>();
    const threatenedConnections = new Set<string>();

    const orphanedThreatIds: string[] = [];
    const changedReferences: ElementChange[] = [];

    // ── Trust Boundary changes ────────────────────────────────────────────
    const trustBoundaryChanges: TrustBoundaryChange[] = [];

    tables.forEach((table, tableIndex) => {
      if (!table.trustBoundaryId) return;

      const tb = graph.elementsById.get(table.trustBoundaryId);
      if (tb && tb.name !== table.trustBoundaryName) {
        trustBoundaryChanges.push({
          tableIndex,
          oldName: table.trustBoundaryName,
          newName: tb.name,
          trustBoundaryId: table.trustBoundaryId,
        });
      }
    });

    // ── Check existing threats ────────────────────────────────────────────
    for (const table of tables) {
      for (const threat of table.threats) {
        if (!threat.linkedElement) continue;

        const elementId = threat.linkedElement.elementId;
        const elementType = threat.linkedElement.elementType;

        // DataFlow references
        if (elementType === "DataFlow") {
          const conn = graph.connectionsById.get(elementId);
          if (conn) {
            threatenedConnections.add(conn.id);

            const dataFlowIdNormalized = (conn.displayId || "").replace(
              /-/g,
              "",
            );
            const expectedId = `${dataFlowIdNormalized}-${threat.strideCategory}-${threat.sequenceNumber}`;

            const changes: ("name" | "id" | "type")[] = [];

            if ((threat.displayId ?? threat.id) !== expectedId) {
              changes.push("id");
            }

            if (
              (threat.linkedElement.elementName || "") !==
              (conn.label || conn.name || "")
            ) {
              changes.push("name");
            }

            if (
              threat.linkedElement.displayId &&
              conn.displayId &&
              threat.linkedElement.displayId !== conn.displayId
            ) {
              if (!changes.includes("id")) {
                changes.push("id");
              }
            }

            if (changes.length > 0) {
              changedReferences.push({
                threatId: threat.id,
                oldRef: threat.linkedElement,
                newRef: {
                  id: conn.id,
                  name: conn.label || conn.name || "",
                  type: "DataFlow",
                  displayId: conn.displayId,
                  position: { x: 0, y: 0 },
                  size: { width: 0, height: 0 },
                } as DFDElementReference,
                newDisplayId: expectedId,
                changes,
              });
            }
          } else {
            orphanedThreatIds.push(threat.id);
          }
          continue;
        }

        // Normal DFD elements
        const element = graph.elementsById.get(elementId);
        if (!element) {
          orphanedThreatIds.push(threat.id);
          continue;
        }

        threatenedElements.add(elementId);

        const currentTB = threat.trustBoundaryId
          ? graph.elementsById.get(threat.trustBoundaryId)
          : null;
        const isInterface =
          element.type === "Interface" || element.type === "PhysicalInterface";

        let expectedId: string;
        if (isInterface && currentTB) {
          const interfaceIdNormalized = (element.displayId || "").replace(
            /-/g,
            "",
          );
          expectedId = `${currentTB.displayId}-${interfaceIdNormalized}-${threat.strideCategory}-${threat.sequenceNumber}`;
        } else {
          const elementIdNormalized = (element.displayId || element.id).replace(
            /-/g,
            "",
          );
          expectedId = `${elementIdNormalized}-${threat.strideCategory}-${threat.sequenceNumber}`;
        }

        const elemChanges: ("name" | "id" | "type")[] = [];

        if ((threat.displayId ?? threat.id) !== expectedId) {
          elemChanges.push("id");
        }
        if (element.name !== threat.linkedElement.elementName) {
          elemChanges.push("name");
        }
        if (element.type !== threat.linkedElement.elementType) {
          elemChanges.push("type");
        }

        if (elemChanges.length > 0) {
          changedReferences.push({
            threatId: threat.id,
            oldRef: threat.linkedElement,
            newRef: {
              id: element.id,
              name: element.name,
              type: element.type,
              displayId: element.displayId,
            } as DFDElementReference,
            newDisplayId: expectedId,
            changes: elemChanges,
          });
        }
      }
    }

    // ── Missing elements ──────────────────────────────────────────────────
    // An element is only "missing" if the generator WOULD produce at least one
    // threat for it. Using the raw STRIDE_PER_ELEMENT_TYPE table here would
    // flag elements whose categories are all eliminated (e.g. an internal,
    // authenticated ExternalEntity) as missing forever, since sync then adds
    // zero threats. getEffectiveStrideCategories is the shared source of truth.
    const missingElements: DFDElementReference[] = [];
    for (const element of graph.elementsById.values()) {
      if (element.type === "TrustBoundary") continue;
      if (element.type === "ExternalEntity") continue;

      const effective = elementThreatGenerator.getEffectiveStrideCategories(
        element,
        project,
      );
      if (effective.length === 0) continue;

      if (!threatenedElements.has(element.id)) {
        missingElements.push(element);
      }
    }

    // ── Missing External Entities ─────────────────────────────────────────
    for (const element of graph.elementsById.values()) {
      if (element.type !== "ExternalEntity") continue;

      const effective = elementThreatGenerator.getEffectiveStrideCategories(
        element,
        project,
      );
      if (effective.length === 0) continue;

      if (!threatenedElements.has(element.id)) {
        missingElements.push(element);
      }
    }

    // ── Missing DataFlows ─────────────────────────────────────────────────
    const missingConnections: DFDConnectionReference[] = [];
    for (const connection of graph.connectionsById.values()) {
      // Skip connections explicitly excluded from threat generation
      const isExcluded =
        connection.excludeFromThreatGen ||
        (connection as any)?.properties?.excludeFromThreatGen;
      if (isExcluded) continue;
      // Flows of an imported component carry the component's threats (§7.1).
      if (project.excludedElementIds?.has(connection.id)) continue;
      // EE → EE: out of scope, the generator makes none — never "missing".
      if (isEeToEeFlow(connection, graph)) continue;
      // F3: a physical coupling gets no threat — never "missing" either.
      if (isPhysicalCoupling(connection)) continue;

      if (!threatenedConnections.has(connection.id)) {
        missingConnections.push(connection);
      }
    }

    const inSync =
      missingElements.length === 0 &&
      missingConnections.length === 0 &&
      orphanedThreatIds.length === 0 &&
      changedReferences.length === 0 &&
      trustBoundaryChanges.length === 0;

    return {
      inSync,
      missingInThreats: {
        elements: missingElements,
        dataFlows: missingConnections,
      },
      orphanedThreats: {
        elementIds: orphanedThreatIds,
        dataFlowIds: [],
        threatIds: orphanedThreatIds,
      },
      changedReferences: {
        elements: changedReferences,
        dataFlows: [],
      },
      summary: {
        missingElementCount: missingElements.length,
        missingDataFlowCount: missingConnections.length,
        orphanedThreatCount: orphanedThreatIds.length,
        changedReferenceCount:
          changedReferences.length + trustBoundaryChanges.length,
      },
      lastChecked: new Date().toISOString(),
    };
  }

  /**
   * Apply reference drift (rename / renumber / retype) to a set of tables.
   *
   * Pure and NON-destructive: refreshes each threat's linkedElement mirror and
   * regenerates threat.displayId from the precomputed newDisplayId (the stable
   * UUID threat.id is left untouched). Never adds or removes
   * threats. This is the "silent" half of sync (Class A) — the live DFD-change
   * path applies it on every save without a banner, because a rename/renumber
   * has exactly one correct outcome and needs no user decision. Adding or
   * removing threats (Class B) stays behind the sync banner.
   */
  applyChangedReferences(
    tables: ThreatTable[],
    changedReferences: ElementChange[],
  ): { tables: ThreatTable[]; updated: number } {
    if (changedReferences.length === 0) return { tables, updated: 0 };

    const changeMap = new Map(changedReferences.map((c) => [c.threatId, c]));
    let updated = 0;

    const next = tables.map((table) => ({
      ...table,
      threats: table.threats.map((threat) => {
        const change = changeMap.get(threat.id);
        if (!change || !threat.linkedElement) return threat;
        updated++;
        return {
          ...threat,
          // Identity (threat.id, a UUID) is stable across renumber — only the
          // human-readable label is regenerated.
          displayId: change.newDisplayId ?? threat.displayId,
          linkedElement: {
            elementId: change.newRef.id,
            elementName: change.newRef.name,
            elementType: change.newRef.type,
            displayId: change.newRef.displayId,
          } as LinkedDFDElement,
          lastModified: new Date().toISOString(),
        };
      }),
    }));

    return { tables: next, updated };
  }

  /**
   * Synchronize threats with DFD changes using DFDGraph.
   * Note: catalog parameter removed — generator uses threat-catalog-service directly.
   */
  synchronizeThreats(
    project: ThreatProjectData,
    dfdContext: DFDAnalysisContext,
    tables: ThreatTable[],
    syncStatus: ThreatSyncStatus,
    options: {
      updateReferences: boolean;
      removeOrphaned: boolean;
    },
  ): ThreatSyncResult {
    if (!project.dfdGraph) {
      return {
        success: false,
        added: 0,
        removed: 0,
        updated: 0,
        threatData: project.threats || {
          configuration: {
            activeMethod: "per-element" as const,
            zeroTrustMode: false,
            showThreatActor: false,
            customElementTemplates: [],
            customInteractionTemplates: [],
            customMitigations: [],
            customVerifications: [],
          },
          perElementTables: tables,
          perInteractionTables: [],
          lastModified: new Date().toISOString(),
        },
      };
    }

    const graph = project.dfdGraph;
    let updatedTables = [...tables];
    let added = 0;
    let removed = 0;
    let updated = 0;

    // Reverse index element/dataFlow id -> linked asset ids, so threats added
    // for newly synced elements carry their linkedAssetIds (not an empty list).
    const elementToAssets = buildElementToAssetsIndex(project.assetDataRef);

    // ── Update Trust Boundary names ───────────────────────────────────────
    const trustBoundaryChanges = this.findTrustBoundaryChanges(tables, graph);
    if (trustBoundaryChanges.length > 0) {
      trustBoundaryChanges.forEach((change) => {
        const table = updatedTables[change.tableIndex];
        if (table) {
          table.trustBoundaryName = change.newName;
          updated++;
        }
      });
    }

    // ── Update Threat IDs ─────────────────────────────────────────────────
    updatedTables = updatedTables.map((table) => ({
      ...table,
      threats: table.threats.map((threat) => {
        if (!threat.linkedElement) return threat;

        const elementId = threat.linkedElement.elementId;
        const elementType = threat.linkedElement.elementType;

        // DataFlows
        if (elementType === "DataFlow") {
          const conn = graph.connectionsById.get(elementId);
          if (!conn) return threat;

          const dataFlowIdNormalized = (conn.displayId || "").replace(/-/g, "");
          const newThreatId = `${dataFlowIdNormalized}-${threat.strideCategory}-${threat.sequenceNumber}`;

          if ((threat.displayId ?? threat.id) !== newThreatId) {
            updated++;
            return {
              ...threat,
              displayId: newThreatId,
              linkedElement: {
                ...threat.linkedElement,
                elementName:
                  conn.label || conn.name || threat.linkedElement.elementName,
                displayId: conn.displayId,
              },
              lastModified: new Date().toISOString(),
            };
          }
          return threat;
        }

        // Normal Elements & Interfaces
        const element = graph.elementsById.get(elementId);
        if (!element) return threat;

        const currentTB = threat.trustBoundaryId
          ? graph.elementsById.get(threat.trustBoundaryId)
          : null;
        const isInterface =
          element.type === "Interface" || element.type === "PhysicalInterface";

        let newThreatId: string;
        if (isInterface && currentTB) {
          const interfaceIdNormalized = (element.displayId || "").replace(
            /-/g,
            "",
          );
          newThreatId = `${currentTB.displayId}-${interfaceIdNormalized}-${threat.strideCategory}-${threat.sequenceNumber}`;
        } else {
          const elementIdNormalized = (element.displayId || element.id).replace(
            /-/g,
            "",
          );
          newThreatId = `${elementIdNormalized}-${threat.strideCategory}-${threat.sequenceNumber}`;
        }

        if ((threat.displayId ?? threat.id) !== newThreatId) {
          updated++;
          return {
            ...threat,
            displayId: newThreatId,
            trustBoundaryDisplayId:
              currentTB?.displayId || threat.trustBoundaryDisplayId,
            linkedElement: {
              ...threat.linkedElement,
              elementName: element.name,
              elementType: element.type,
              displayId: element.displayId,
            },
            lastModified: new Date().toISOString(),
          };
        }
        return threat;
      }),
    }));

    // ── Update changed references ─────────────────────────────────────────
    if (
      options.updateReferences &&
      syncStatus.changedReferences.elements.length > 0
    ) {
      const applied = this.applyChangedReferences(
        updatedTables,
        syncStatus.changedReferences.elements,
      );
      updatedTables = applied.tables;
      updated += applied.updated;
    }

    // ── Remove orphaned threats ───────────────────────────────────────────
    if (
      options.removeOrphaned &&
      syncStatus.orphanedThreats.threatIds.length > 0
    ) {
      const orphanedSet = new Set(syncStatus.orphanedThreats.threatIds);
      updatedTables = updatedTables.map((table) => ({
        ...table,
        threats: table.threats.filter((t) => {
          if (orphanedSet.has(t.id)) {
            removed++;
            return false;
          }
          return true;
        }),
      }));
    }

    // ── Add missing element threats ───────────────────────────────────────
    if (syncStatus.missingInThreats.elements.length > 0) {
      for (const missingElement of syncStatus.missingInThreats.elements) {
        const trustBoundaryId = this.getElementTrustBoundary(
          graph,
          missingElement.id,
        );

        let trustBoundaryName: string;
        let trustBoundaryDisplayId: string;
        let isInterfaceWithoutTB = false;

        if (missingElement.type === "ExternalEntity") {
          trustBoundaryName = "External Entities";
          trustBoundaryDisplayId = "";
        } else if (
          (missingElement.type === "Interface" ||
            missingElement.type === "PhysicalInterface") &&
          !trustBoundaryId
        ) {
          trustBoundaryName = "Physical Interfaces";
          trustBoundaryDisplayId = "";
          isInterfaceWithoutTB = true;
        } else if (trustBoundaryId) {
          const tb = graph.elementsById.get(trustBoundaryId);
          trustBoundaryName = tb?.name || "Unknown";
          trustBoundaryDisplayId = tb?.displayId || "";
        } else {
          trustBoundaryName = "No Trust Boundary";
          trustBoundaryDisplayId = "";
        }

        // Build a minimal project stub so the generator can run without
        // a full project object. settings = undefined → no context filtering
        // (correct for sync — we don't want to filter here).
        const projectStub = {
          ...project,
          dfdGraph: {
            ...graph,
            // Provide a single-element map so elementToAssets lookup works
            elementsById: graph.elementsById,
            connectionsById: graph.connectionsById,
          },
        } as ThreatProjectData;

        // Generation is guarded per element: a type the strategy/templates
        // don't fully support yet (e.g. a freshly added Sensor/Actuator) must
        // not abort the whole sync. On failure we skip it — it stays flagged in
        // the banner rather than silently killing renumber/rename sync.
        let newThreats: Threat[] = [];
        try {
          newThreats = elementThreatGenerator.generateThreatsForSingleElement(
            missingElement,
            missingElement.type === "ExternalEntity" || isInterfaceWithoutTB
              ? null
              : trustBoundaryId,
            trustBoundaryName,
            trustBoundaryDisplayId,
            elementToAssets, // populated reverse index
            projectStub, // project
          );
        } catch {
          newThreats = [];
        }

        if (newThreats.length === 0) continue;
        let table = updatedTables.find((t) => {
          if (missingElement.type === "ExternalEntity") {
            return t.trustBoundaryName === "External Entities";
          }
          if (isInterfaceWithoutTB) {
            return t.trustBoundaryName === "Physical Interfaces";
          }
          return (
            t.trustBoundaryId === trustBoundaryId &&
            t.trustBoundaryName === trustBoundaryName
          );
        });

        if (!table) {
          table = {
            trustBoundaryId:
              missingElement.type === "ExternalEntity" || isInterfaceWithoutTB
                ? null
                : trustBoundaryId,
            trustBoundaryName,
            displayIdentifier:
              missingElement.type === "ExternalEntity"
                ? "[EE]"
                : isInterfaceWithoutTB
                  ? "[IF]"
                  : `[${trustBoundaryDisplayId}]`,
            threats: [],
          };
          updatedTables.push(table);
        }

        table.threats.push(...newThreats);
        added += newThreats.length;
      }
    }

    // ── Add missing DataFlow threats ──────────────────────────────────────
    if (syncStatus.missingInThreats.dataFlows.length > 0) {
      const missingConnIds = new Set(
        syncStatus.missingInThreats.dataFlows.map((df) => df.id),
      );

      const projectStub = { ...project } as ThreatProjectData;

      const newDfThreats = syncStatus.missingInThreats.dataFlows.flatMap(
        (conn) => {
          // The flow's properties travel with it, as in the full generator
          // (location, protocol, … pick the template) — they were dropped
          // here, so a synced flow threat matched as if nothing was set.
          const dfElem = {
            id: conn.id,
            type: "DataFlow",
            name: conn.label || conn.displayId || `DataFlow ${conn.id}`,
            displayId: conn.displayId,
            properties: conn.properties ?? {},
          } as DFDElementReference;

          try {
            return elementThreatGenerator.generateThreatsForSingleElement(
              dfElem,
              null,
              "Data Flows",
              "",
              elementToAssets, // populated reverse index
              projectStub, // project
            );
          } catch {
            return [];
          }
        },
      );

      let dfTable = updatedTables.find(
        (t) =>
          t.trustBoundaryId === null && t.trustBoundaryName === "Data Flows",
      );
      if (!dfTable) {
        dfTable = {
          trustBoundaryId: null,
          trustBoundaryName: "Data Flows",
          displayIdentifier: "[DF]",
          threats: [],
        };
        updatedTables.push(dfTable);
      }

      const threatsForMissing = newDfThreats.filter(
        (t) =>
          t.linkedElement?.elementType === "DataFlow" &&
          t.linkedElement?.elementId &&
          missingConnIds.has(t.linkedElement.elementId),
      );

      dfTable.threats.push(...threatsForMissing);
      added += threatsForMissing.length;
    }

    return {
      success: true,
      added,
      removed,
      updated,
      threatData: {
        configuration: {
          activeMethod: "per-element" as const,
          zeroTrustMode: false,
          showThreatActor: false,
          customElementTemplates: [],
          customInteractionTemplates: [],
          customMitigations: [],
          customVerifications: [],
        },
        perElementTables: updatedTables,
        perInteractionTables: project.threats?.perInteractionTables ?? [],
        lastModified: new Date().toISOString(),
      },
    };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private getElementTrustBoundary(
    graph: DFDGraphReference,
    elementId: string,
  ): string | null {
    const effectiveTB = graph.effectiveElementTrustBoundary.get(elementId);
    return effectiveTB || null;
  }

  private findTrustBoundaryChanges(
    tables: ThreatTable[],
    graph: DFDGraphReference,
  ): TrustBoundaryChange[] {
    const changes: TrustBoundaryChange[] = [];

    tables.forEach((table, tableIndex) => {
      if (!table.trustBoundaryId) return;

      const tb = graph.elementsById.get(table.trustBoundaryId);
      if (tb && tb.name !== table.trustBoundaryName) {
        changes.push({
          tableIndex,
          oldName: table.trustBoundaryName,
          newName: tb.name,
          trustBoundaryId: table.trustBoundaryId,
        });
      }
    });

    return changes;
  }

  private createEmptySyncStatus(): ThreatSyncStatus {
    return {
      inSync: true,
      missingInThreats: { elements: [], dataFlows: [] },
      orphanedThreats: { elementIds: [], dataFlowIds: [], threatIds: [] },
      changedReferences: { elements: [], dataFlows: [] },
      summary: {
        missingElementCount: 0,
        missingDataFlowCount: 0,
        orphanedThreatCount: 0,
        changedReferenceCount: 0,
      },
      lastChecked: new Date().toISOString(),
    };
  }
}

// ==================== EXPORT SINGLETON ====================

export const elementThreatSync = new ElementThreatSync();