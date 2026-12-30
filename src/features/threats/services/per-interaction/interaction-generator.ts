// ==================== INTERACTION THREAT GENERATOR ====================
// STRIDE per-interaction: generates threats from sender AND/OR receiver perspective.
//
// Threat allocation rules — always both perspectives, one exception:
//
//   Any flow (cross-boundary or EE-involved):
//     Sender perspective  → senderTB if set, else receiverTB
//     Receiver perspective → receiverTB if set, else senderTB
//
//   Internal flow (senderTB === receiverTB, no ZeroTrust):
//     Sender perspective only → that TB  [the only exception]
//
// Rationale: both ends must verify identity of the other party.
// An EE could be spoofed (sender perspective) and a Process target
// could be spoofed too (receiver perspective). Symmetric coverage
// regardless of TB presence.

import type {
  DFDGraphReference,
  DFDElementReference,
  DataFlowAnalysisReference,
  StrideCategory,
} from "shared";
import type {
  Threat,
  ThreatTable,
  ThreatProjectData,
  ThreatConfiguration,
} from "../../models/threat-types";
import {
  InteractionDirection,
  STRIDE_PER_INTERACTION,
  generateThreatIdPerInteraction,
  createInteractionContext,
} from "../../models/per-interaction-types";
import { createEmptyThreat } from "../../models/threat-types";
import { DataFlowReference, DFDAnalysisContext } from "shared";
import {
  findInteractionTemplate,
  getLocalizedInteractionThreat,
  getLocalizedInteractionAttack,
  getLocalizedInteractionCause,
  threatTextLanguageOf,
} from "../threat-catalog-service";
import { createStrategy } from "../strategies/strategy-factory";
import type { IGeneratorStrategy } from "../../models/strategy-types";
import { modulesToSource } from "../../models/strategy-types";
import { shouldEliminateThreat } from "../threat-elimination-filter";
import { elementThreatGenerator } from "../per-element/element-generator";
import {
  getImplementedMitigationHints,
  mergeMitigationHints,
} from "../implemented-controls-mapper";
import {
  mergeGeneratedTables,
  interactionThreatNaturalKey,
} from "../threat-identity";
import { isPhysicalCoupling } from "../physical-coupling-scope";
import { classifyTransducerInteraction, physicalStimulusStride } from "../transducer/transducer-interaction";
import { impactAnchorIds } from "../transducer/transducer-context";
import { safetyFunctionsOfFlow } from "../../utils/threat-asset-utils";

// ==================== TYPES ====================

type Perspective = "sender" | "receiver";

// ==================== CONTEXT OF A PERSPECTIVE ====================

/**
 * Flat context keys that describe the flow, not its ends (transducer design
 * §4.2, F2): resolved from the data flow only. Before, the template context
 * was `{ ...connectionProps, ...endpointProps }`, so an endpoint field of the
 * same name shadowed the flow's — a sensor's `location` (internal / external)
 * or `redundancy` (none / homogeneous / diverse) replaced the flow's
 * `location` (field_cable, …) and `redundancy` (none / failover, …), and the
 * embedded templates T-006 / D-003 never matched a flow into a transducer.
 */
export const FLOW_SCOPED_FLAT_KEYS = [
  "location",
  "redundancy",
  "protocol",
  "safetyFunction",
  "accessMode",
  "encryptionInTransit",
  "physicalPathProtection",
] as const;

/**
 * The template context of one perspective: the flow's properties, the
 * endpoint's on top — except the flow-scoped keys, which come from the flow
 * alone (absent on the flow = absent, never the endpoint's value).
 */
export function interactionContextProps(
  connectionProps: Record<string, unknown>,
  endpointProps: Record<string, unknown> | null,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...connectionProps, ...(endpointProps ?? {}) };
  for (const key of FLOW_SCOPED_FLAT_KEYS) {
    if (key in connectionProps) merged[key] = connectionProps[key];
    else delete merged[key];
  }
  return merged;
}

// ==================== SCOPE ====================

/**
 * Whether the per-interaction generator produces threats for a data flow at
 * all. Threats are filed in the table of the trust boundary that owns the
 * conversation; a flow with no effective trust boundary on EITHER side (e.g.
 * External Entity → External Entity) is outside the analysed system and no
 * table owns it. Exceptions: a flow terminating at a ChipBoundary gets the
 * receiver perspective in the chip boundary's table; a flow with a sensor or
 * actuator end gets both perspectives in "Unbounded Elements" (F5).
 *
 * Shared with the DFD sync check: a flow the generator never covers must not
 * be reported as "without threats" — syncing could never resolve it.
 */
export function isInteractionFlowInScope(
  fromEffectiveTB: string | null | undefined,
  toEffectiveTB: string | null | undefined,
  targetType: string | undefined,
  sourceType?: string,
): boolean {
  if (fromEffectiveTB || toEffectiveTB) return true;
  if (targetType === "ChipBoundary") return true;
  // F5: a transducer outside every boundary — per element covers it too
  return UNBOUNDED_INTERACTION_TYPES.has(targetType ?? "") || UNBOUNDED_INTERACTION_TYPES.has(sourceType ?? "");
}

/**
 * Element types that bring a flow into the per-interaction scope although
 * neither end is in a trust boundary (transducer phase 0, F5): a sensor or
 * actuator outside every boundary — the common OT case. Per element gives
 * such an element its threats in "Unbounded Elements" ([UB]); per
 * interaction files the flow's threats in a table of the same name. Process,
 * Multiprocess and DataStore outside every boundary have the same asymmetry
 * — not changed here (transducer design §12).
 */
export const UNBOUNDED_INTERACTION_TYPES: ReadonlySet<string> = new Set(["Sensor", "Actuator"]);

/** Table key of the flows filed under "Unbounded Elements" (F5). */
const UNBOUNDED_TABLE_KEY = "__unbounded__";
const UNBOUNDED_TABLE_NAME = "Unbounded Elements";

// ==================== INTERACTION THREAT GENERATOR ====================

export class InteractionThreatGenerator {
  generateThreatsForProject(
    project: ThreatProjectData,
    dfdContext: DFDAnalysisContext,
    configuration?: ThreatConfiguration,
    options?: { keepManual?: boolean },
  ): ThreatTable[] {
    if (!project.dfdGraph) return [];

    const strategy = createStrategy();

    const defaultConfig = {
      activeMethod: "per-interaction" as const,
      zeroTrustMode: false,
      showThreatActor: false,
      forceClassicMode: false,
      customElementTemplates: [],
      customInteractionTemplates: [],
      customMitigations: [],
      customVerifications: [],
    };

    const graph = project.dfdGraph;
    const zeroTrust = configuration?.zeroTrustMode ?? false;

    // ── Asset reverse index ───────────────────────────────────────────────
    const elementToAssets = new Map<string, string[]>();
    if (project.assetDataRef) {
      for (const asset of project.assetDataRef.assets) {
        for (const elementId of asset.linkedElementIds ?? []) {
          const existing = elementToAssets.get(elementId) ?? [];
          existing.push(asset.id);
          elementToAssets.set(elementId, existing);
        }
      }
    }

    // ── Table map: tbId → Threat[] ────────────────────────────────────────
    const tableMap = new Map<string, Threat[]>();
    const addThreat = (tbId: string, threat: Threat) => {
      const existing = tableMap.get(tbId) ?? [];
      existing.push(threat);
      tableMap.set(tbId, existing);
    };

    // ── DataFlow threats ──────────────────────────────────────────────────
    for (const df of dfdContext.getDataFlows()) {
      const source = dfdContext.getElement(df.fromElementId);
      const target = dfdContext.getElement(df.toElementId);
      if (!source || !target) continue;

      const connection = graph.connectionsById.get(df.connectionId);
      const dfDisplayId = connection?.displayId ?? df.connectionId;

      const isExcluded =
        connection?.excludeFromThreatGen ||
        (connection as any)?.properties?.excludeFromThreatGen;
      if (isExcluded) continue;
      // F3: a physical coupling is no cyber interface (physical-coupling-scope.ts)
      // — except the stimulus into a sensor (transducer phase 4, §7.2): the
      // attack entry, seen from the sensor alone (the world has no
      // perspective); the actuation into the world stays empty (P4).
      if (isPhysicalCoupling(connection)) {
        if (
          classifyTransducerInteraction(source, target, connection) === "physical-stimulus" &&
          !project.excludedElementIds?.has(df.toElementId)
        ) {
          const tableKey = df.toEffectiveTrustBoundary ?? UNBOUNDED_TABLE_KEY;
          const targetProps = ((target as any).properties as Record<string, unknown>) ?? null;
          const connectionProps = ((connection as any)?.properties as Record<string, unknown>) ?? {};
          for (const stride of physicalStimulusStride(connection)) {
            if (shouldEliminateThreat("DataFlow", targetProps ?? {}, stride)) continue;
            addThreat(
              tableKey,
              this.createDataFlowThreat(
                df,
                dfDisplayId,
                connection?.label || connection?.name || dfDisplayId,
                source,
                target,
                stride,
                "receiver",
                tableKey,
                this.getTBName(graph, tableKey),
                this.getTBDisplayId(graph, tableKey),
                elementToAssets,
                project,
                strategy,
                interactionContextProps(connectionProps, targetProps),
              ),
            );
          }
        }
        continue;
      }

      // Imported component (§7.1): a perspective whose victim is a part of
      // the component gets the component's threat, not a generated one.
      // victimRole: sender perspective → source, receiver → target.
      const excluded = project.excludedElementIds;
      const sourceExcluded = !!excluded?.has(df.fromElementId);
      const targetExcluded = !!excluded?.has(df.toElementId);
      if (sourceExcluded && targetExcluded) continue;

      const senderTB = df.fromEffectiveTrustBoundary ?? null;
      const receiverTB = df.toEffectiveTrustBoundary ?? null;
      if (
        !isInteractionFlowInScope(
          senderTB,
          receiverTB,
          graph.elementsById.get(df.toElementId)?.type,
          graph.elementsById.get(df.fromElementId)?.type,
        )
      )
        continue;
      const internalFlow = senderTB !== null && senderTB === receiverTB;

      // Element props for context-aware template matching:
      // sender → source properties, receiver → target properties
      const sourceProps =
        ((source as any).properties as Record<string, unknown>) ?? null;
      const targetProps =
        ((target as any).properties as Record<string, unknown>) ?? null;

      // Strategy modulates STRIDE based on DataFlow properties
      const dataFlowElementWithProps: DFDElementReference = {
        id: connection?.id ?? df.connectionId,
        type: "DataFlow",
        name: connection?.name || dfDisplayId,
        displayId: dfDisplayId,
        properties: (connection as any)?.properties ?? {},
      } as DFDElementReference;

      const config = configuration ?? project.threats?.configuration;
      const { categories: applicableStride } = strategy.getStrideCategories(
        dataFlowElementWithProps,
        STRIDE_PER_INTERACTION,
        project,
        config ?? defaultConfig,
      );

      // ── Special case: flow terminates at ChipBoundary ───────────────────
      // ChipBoundary has no effectiveTB → senderTB and receiverTB are both null.
      // The flow is unidirectional (e.g. Debugger → CB via JTAG) — there is no
      // modelled response channel. Generate receiver perspective only:
      // "Can the CB trust the sender?" — is the Debugger really who it claims?
      if (!senderTB && !receiverTB && df.terminatesAtChipBoundary) {
        const targetEl = graph.elementsById.get(df.toElementId);
        if (targetEl?.type === "ChipBoundary" && !targetExcluded) {
          const cbId = targetEl.id;
          const cbName = targetEl.name;
          const cbDisplayId = targetEl.displayId ?? cbId;
          for (const stride of applicableStride) {
            if (shouldEliminateThreat("DataFlow", targetProps ?? {}, stride))
              continue;
            addThreat(
              cbId,
              this.createDataFlowThreat(
                df,
                dfDisplayId,
                connection?.label || connection?.name || dfDisplayId,
                source,
                target,
                stride,
                "receiver",
                cbId,
                cbName,
                cbDisplayId,
                elementToAssets,
                project,
                strategy,
                targetProps,
              ),
            );
          }
        }
        continue; // Skip normal sender/receiver block
      }

      // ── Sender perspective ──────────────────────────────────────────────
      // Table key: senderTB if set, else receiverTB (EE source has no TB —
      // threat belongs to the boundary that owns the conversation).
      // connectionProps merged with element props: DataFlow-level properties
      // (location, safetyFunction, accessMode, protocol) are needed for
      // safety/physical DataFlow interaction templates — and win over an
      // endpoint field of the same name (interactionContextProps, F2).
      const connectionProps =
        ((connection as any)?.properties as Record<string, unknown>) ?? {};
      // F5: neither end in a trust boundary (a transducer end) → "Unbounded Elements"
      const senderTableKey = senderTB ?? receiverTB ?? UNBOUNDED_TABLE_KEY;
      if (senderTableKey && !sourceExcluded) {
        const sourcePropsForElim = sourceProps ?? {};
        for (const stride of applicableStride) {
          if (shouldEliminateThreat("DataFlow", sourcePropsForElim, stride))
            continue;
          addThreat(
            senderTableKey,
            this.createDataFlowThreat(
              df,
              dfDisplayId,
              connection?.label || connection?.name || dfDisplayId,
              source,
              target,
              stride,
              "sender",
              senderTableKey,
              this.getTBName(graph, senderTableKey),
              this.getTBDisplayId(graph, senderTableKey),
              elementToAssets,
              project,
              strategy,
              interactionContextProps(connectionProps, sourceProps),
            ),
          );
        }
      }

      // ── Receiver perspective ─────────────────────────────────────────────
      // Exception: internal flows (senderTB === receiverTB, no ZeroTrust)
      // get sender perspective only — both sides trust each other within same TB.
      // Table key: receiverTB if set, else senderTB (EE target has no TB).
      const skipReceiver = internalFlow && !zeroTrust;
      const receiverTableKey = receiverTB ?? senderTB ?? UNBOUNDED_TABLE_KEY;
      if (!skipReceiver && receiverTableKey && !targetExcluded) {
        const targetPropsForElim = targetProps ?? {};
        for (const stride of applicableStride) {
          if (shouldEliminateThreat("DataFlow", targetPropsForElim, stride))
            continue;
          addThreat(
            receiverTableKey,
            this.createDataFlowThreat(
              df,
              dfDisplayId,
              connection?.label || connection?.name || dfDisplayId,
              source,
              target,
              stride,
              "receiver",
              receiverTableKey,
              this.getTBName(graph, receiverTableKey),
              this.getTBDisplayId(graph, receiverTableKey),
              elementToAssets,
              project,
              strategy,
              interactionContextProps(connectionProps, targetProps),
            ),
          );
        }
      }
    }

    // ── Interface threats ─────────────────────────────────────────────────
    for (const element of graph.elementsById.values()) {
      if (element.type !== "Interface" && element.type !== "PhysicalInterface")
        continue;
      if (project.excludedElementIds?.has(element.id)) continue;

      const effectiveTB = graph.effectiveElementTrustBoundary.get(element.id);
      const tbId = effectiveTB ?? null;

      // Resolve parent boundary name: TB > PB > CB > fallback
      let tbName: string;
      let tbDisplayId: string;
      if (tbId) {
        tbName = this.getTBName(graph, tbId);
        tbDisplayId = this.getTBDisplayId(graph, tbId);
      } else {
        const pbIds = graph.elementPhysicalBoundaries?.get(element.id) ?? [];
        const cbIds = graph.elementChipBoundaries?.get(element.id) ?? [];
        const parentBoundaryId = pbIds[0] ?? cbIds[0] ?? null;
        const parentBoundary = parentBoundaryId
          ? graph.elementsById.get(parentBoundaryId)
          : null;
        tbName = parentBoundary?.name ?? "Physical Interfaces";
        tbDisplayId = parentBoundary?.displayId ?? "";
      }

      // tableKey: use PB or CB id so each boundary gets its own threat table
      const tableKey =
        tbId ??
        (() => {
          const pbIds = graph.elementPhysicalBoundaries?.get(element.id) ?? [];
          const cbIds = graph.elementChipBoundaries?.get(element.id) ?? [];
          return pbIds[0] ?? cbIds[0] ?? "__no_tb__";
        })();

      // An interface has no flow of its own and no interaction partner: its
      // threats come from the interface element templates, as in the
      // per-element method. The flow templates put the interface on both
      // ends ("Attacker impersonates the bus to deceive the bus").
      const threats = elementThreatGenerator.generateInterfaceElementThreats(
        element,
        tbId,
        tbName,
        tbDisplayId,
        elementToAssets,
        project,
        strategy,
      );
      if (threats.length === 0) continue;
      tableMap.set(tableKey, [...(tableMap.get(tableKey) ?? []), ...threats]);
    }

    // ── Sensor surface threats (Variant B) ────────────────────────────────
    // A sensor no physical coupling feeds still has a physical surface: it is
    // anchored on the sensor, from the per-element templates (transducer
    // design §7.4, P3 — with a stimulus edge, the edge carries it). Table: the
    // sensor's trust boundary, else the unbounded table, as for the edge.
    for (const element of graph.elementsById.values()) {
      if (element.type !== "Sensor") continue;
      const tableKey = graph.effectiveElementTrustBoundary.get(element.id) ?? UNBOUNDED_TABLE_KEY;
      const threats = elementThreatGenerator.generateSensorSurfaceThreats(
        element,
        tableKey === UNBOUNDED_TABLE_KEY ? null : tableKey,
        this.getTBName(graph, tableKey),
        this.getTBDisplayId(graph, tableKey),
        elementToAssets,
        project,
        strategy,
      );
      if (threats.length === 0) continue;
      tableMap.set(tableKey, [...(tableMap.get(tableKey) ?? []), ...threats]);
    }

    // ── PhysicalBoundary threats ──────────────────────────────────────────
    // An enclosure has no flows and no interaction partners: its threats come
    // from the physical element templates, as in the per-element method. The
    // flow templates (sender/receiver) made nonsense of it ("Attacker
    // impersonates the enclosure to deceive the enclosure"). PB is always its
    // own table key (never has a TB parent).
    for (const element of graph.elementsById.values()) {
      if (element.type !== "PhysicalBoundary") continue;
      const threats = elementThreatGenerator.generatePhysicalBoundaryElementThreats(
        element,
        elementToAssets,
        project,
        strategy,
      );
      if (threats.length === 0) continue;
      tableMap.set(element.id, [...(tableMap.get(element.id) ?? []), ...threats]);
    }

    // ── Build tables ──────────────────────────────────────────────────────
    const tables: ThreatTable[] = [];
    for (const [tbId, threats] of tableMap) {
      if (threats.length === 0) continue;

      if (tbId === UNBOUNDED_TABLE_KEY) {
        tables.push({
          trustBoundaryId: null,
          trustBoundaryName: UNBOUNDED_TABLE_NAME,
          displayIdentifier: "[UB]",
          threats,
        });
      } else if (tbId === "__no_tb__") {
        tables.push({
          trustBoundaryId: null,
          trustBoundaryName: "Physical Interfaces",
          displayIdentifier: "[IF]",
          threats,
        });
      } else {
        const boundary = graph.elementsById.get(tbId);
        tables.push({
          trustBoundaryId: tbId,
          trustBoundaryName: boundary?.name ?? tbId,
          displayIdentifier: `[${boundary?.displayId ?? tbId}]`,
          threats,
        });
      }
    }

    // ── Preserve analyst-owned fields across full regeneration ────────────
    // See threat-identity.ts. Match each fresh threat to its predecessor by
    // stable natural key (connectionId + strideCategory + direction for
    // data-flow threats, elementId + strideCategory for interface threats) and
    // carry the analyst fields over. No previous set → fresh tables unchanged.
    return mergeGeneratedTables(
      tables,
      project.threats?.perInteractionTables,
      interactionThreatNaturalKey,
      {
        keepManual: options?.keepManual,
        // The perspective of a manual threat is not stored: both ends count.
        manualHints: (t) => {
          const ids = t.dataFlow
            ? [t.dataFlow.sourceId, t.dataFlow.targetId]
            : t.linkedElement
              ? [t.linkedElement.elementId]
              : [];
          return ids.flatMap((id) => {
            const el = project.dfdGraph?.elementsById.get(id);
            return el
              ? getImplementedMitigationHints(el.type, ((el as any).properties as Record<string, unknown> | null) ?? null, t.strideCategory)
              : [];
          });
        },
      },
    );
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private getTBName(graph: DFDGraphReference, tbId: string): string {
    if (tbId === UNBOUNDED_TABLE_KEY) return UNBOUNDED_TABLE_NAME;
    return graph.elementsById.get(tbId)?.name ?? tbId;
  }

  private getTBDisplayId(graph: DFDGraphReference, tbId: string): string {
    if (tbId === UNBOUNDED_TABLE_KEY) return "UB";
    return graph.elementsById.get(tbId)?.displayId ?? tbId;
  }

  // ── Threat creation ───────────────────────────────────────────────────────

  private createDataFlowThreat(
    dataFlow: DataFlowAnalysisReference,
    dfDisplayId: string,
    connectionLabel: string,
    source: DFDElementReference,
    target: DFDElementReference,
    strideCategory: StrideCategory,
    perspective: Perspective,
    trustBoundaryId: string,
    trustBoundaryName: string,
    trustBoundaryDisplayId: string,
    elementToAssets: Map<string, string[]>,
    project: ThreatProjectData,
    strategy: IGeneratorStrategy,
    elementProps: Record<string, unknown>,
  ): Threat {
    const direction: InteractionDirection =
      perspective === "sender" ? "outgoing" : "incoming";

    const dataFlowNumber = dfDisplayId.replace(/^DF-/, "");
    const dataFlowIdPart = `DF${dataFlowNumber}`;
    const threatId = generateThreatIdPerInteraction(
      trustBoundaryDisplayId,
      dataFlowIdPart,
      strideCategory,
      direction,
      1,
    );

    const interactionContext = createInteractionContext(
      direction,
      dataFlow.crossesTrustBoundary,
    );

    const threat = createEmptyThreat(
      threatId,
      strideCategory,
      trustBoundaryId === UNBOUNDED_TABLE_KEY ? null : trustBoundaryId,
      trustBoundaryName,
      trustBoundaryDisplayId,
      interactionContext,
    );

    threat.dataFlow = {
      connectionId: dataFlow.connectionId,
      dataFlowId: dfDisplayId,
      dataFlowName: connectionLabel || dfDisplayId,
      sourceId: source.id,
      sourceName: source.name,
      sourceType: source.type,
      targetId: target.id,
      targetName: target.name,
      targetType: target.type,
    } as DataFlowReference;

    const connAssets = elementToAssets.get(dataFlow.connectionId) ?? [];
    const sourceAssets = elementToAssets.get(dataFlow.fromElementId) ?? [];
    const targetAssets = elementToAssets.get(dataFlow.toElementId) ?? [];
    // impact anchor (transducer §7.2): a command flow into an actuator also
    // endangers what the actuator's physical actuation reaches
    const impactAssets = project.dfdGraph
      ? impactAnchorIds(project.dfdGraph, dataFlow.connectionId).flatMap((id) => elementToAssets.get(id) ?? [])
      : [];
    threat.linkedAssetIds = [
      ...new Set([...connAssets, ...sourceAssets, ...targetAssets, ...impactAssets]),
    ];

    // Determine source from active modules
    const impactElement = perspective === "sender" ? source : target;
    const defaultConfig = {
      activeMethod: "per-interaction" as const,
      zeroTrustMode: false,
      showThreatActor: false,
      forceClassicMode: false,
      customElementTemplates: [],
      customInteractionTemplates: [],
      customMitigations: [],
      customVerifications: [],
    };
    const { modules } = strategy.getStrideCategories(
      impactElement,
      [strideCategory],
      project,
      project.threats?.configuration ?? defaultConfig,
    );
    threat.source = modulesToSource(modules);

    const initialImpact = strategy.getInitialImpact(
      impactElement,
      strideCategory,
      project,
    );
    if (initialImpact !== undefined) {
      threat.initialImpact = initialImpact;
    }

    // ── Catalog lookup ────────────────────────────────────────────────────
    // Scope (transducer design §4.2, phase 1): the perspective's own end, the
    // flow and the other end — templates may ask for them; none does yet.
    const self = perspective === "sender" ? source : target;
    const other = perspective === "sender" ? target : source;
    const flowProps = (project.dfdGraph?.connectionsById.get(dataFlow.connectionId)?.properties ?? {}) as Record<string, unknown>;
    const template = strategy.selectInteractionTemplate(
      strideCategory,
      perspective,
      project,
      elementProps,
      {
        elementType: self.type,
        ...(dataFlow.crossesPhysicalBoundary ? { crossesPhysicalBoundary: true } : {}),
        // §4a (FR-S11): the flow or the element it delivers to is linked to a
        // safety function or an asset serving one — as per element
        ...(safetyFunctionsOfFlow(dataFlow.connectionId, target.id, project.assetDataRef).length > 0 ? { safetyContext: true } : {}),
        edge: flowProps,
        peer: { elementType: other.type, props: ((other as { properties?: unknown }).properties ?? null) as Record<string, unknown> | null },
      },
    );

    if (template) {
      threat.templateId = template.id; // ← traceability: originating catalog entry
      const placeholders = {
        sourceName: source.name,
        targetName: target.name,
        sourceType: source.type,
        targetType: target.type,
        dataFlowName: dfDisplayId,
        trustBoundaryName,
      };
      // The texts in the project language, never the UI's (0.22 item 5a).
      const lang = threatTextLanguageOf(project);
      const domain = template.domain ?? "general";
      threat.templateRef = { kind: "interaction", domain };
      // further gap causes the slot winner carries (0.22 item 6, D1)
      if (template.furtherCauses?.length) threat.furtherCauses = template.furtherCauses;
      threat.threatDescription = getLocalizedInteractionThreat(template.id, placeholders, domain, lang);
      threat.attackDescription = getLocalizedInteractionAttack(template.id, placeholders, domain, lang);
      threat.causeDescription = getLocalizedInteractionCause(template.id, placeholders, domain, lang);
      const templateMitigations = template.mitigations.map((id) => ({ id }));
      const hints = getImplementedMitigationHints(
        perspective === "sender" ? source.type : target.type,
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
    }

    return threat;
  }
}

// ==================== EXPORT SINGLETON ====================

export const interactionThreatGenerator = new InteractionThreatGenerator();