// ==================== THREAT GENERATION DRIFT ====================
//
// Threats are stored in the project file; the generation RULES are code. When
// the rules change (e.g. how security goals and element properties combine),
// stored threats do not change on their own. Two situations then stay invisible:
//
//   1. A later full regeneration silently drops every generated threat the
//      current rules no longer produce — together with the analyst's work on it
//      (relevance, notes) and, on the next risk sync, its risk assessment.
//   2. The incremental DFD sync only generates threats for NEW elements, so a
//      project ends up with mixed semantics: old elements under the old rules,
//      new elements under the current ones.
//
// detectGenerationDrift() makes both visible: it runs the current generator
// (pure, nothing is written) and compares natural keys with the stored threats.
// The resolution is always an explicit analyst action — keep a threat as a
// manual threat (survives every regeneration) or remove it. Nothing is changed
// silently.
//
// Pure: no React, no project state, no side effects.

import type {
  StrideMethod,
  Threat,
  ThreatConfiguration,
  ThreatProjectData,
  ThreatReviewReason,
  ThreatTable,
} from "../models/threat-types";
import type { DFDAnalysisContext } from "shared";
import { compareDisplayIds, compareElementTypes, compareStride } from "shared";
import { elementThreatGenerator } from "./per-element/element-generator";
import { interactionThreatGenerator } from "./per-interaction/interaction-generator";
import {
  elementThreatNaturalKey,
  interactionThreatNaturalKey,
  referenceChanges,
} from "./threat-identity";
import { elementThreatService } from "./per-element/element-threat-service";
import { interactionThreatService } from "./per-interaction/interaction-threat-service";

// ==================== TYPES ====================

/** A stored generated threat the current rules would no longer produce. */
export interface ObsoleteThreat {
  threatId: string;
  displayId: string;
  strideCategory: Threat["strideCategory"];
  elementName: string;
  relevance: Threat["relevance"];
  /** Stored threat text, so the drift dialog can show what is decided on. */
  threatDescription?: string;
  /** Stored attack scenario (may be empty). */
  attackDescription?: string;
  /** For ordering: element kind ("DataFlow" for per-interaction flows). */
  elementType?: string;
  /** For ordering: display id of the element / data flow (DF-3, P-1 …). */
  ownerDisplayId?: string;
}

/** Reading order: element kind, then DF-1, DF-2 … DF-10, then S-T-R-I-D-E. */
function compareObsolete(a: ObsoleteThreat, b: ObsoleteThreat): number {
  return (
    compareElementTypes(a.elementType, b.elementType) ||
    compareDisplayIds(a.ownerDisplayId, b.ownerDisplayId) ||
    compareStride(a.strideCategory, b.strideCategory) ||
    compareDisplayIds(a.displayId, b.displayId)
  );
}

/**
 * A stored generated threat the current rules still produce under its key
 * (element / flow + STRIDE) but from another template, or with another
 * endpoint or boundary — e.g. after the stimulus domain of a sensor changed.
 * A regeneration updates it and marks it for review (referenceChanges).
 */
export interface ChangedThreat {
  threatId: string;
  displayId: string;
  reasons: ThreatReviewReason[];
}

export interface GenerationDrift {
  /** Stored generated threats the current rules no longer produce. */
  obsolete: ObsoleteThreat[];
  /** Threats the current rules would produce that are not stored yet. */
  addedCount: number;
  /** Stored threats a regeneration would update (manual test 0.21, B2). */
  changed: ChangedThreat[];
}

export const NO_DRIFT: GenerationDrift = { obsolete: [], addedCount: 0, changed: [] };

// ==================== DETECTION ====================

export function keyFnFor(method: StrideMethod) {
  return method === "per-element"
    ? elementThreatNaturalKey
    : interactionThreatNaturalKey;
}

export function storedTables(
  project: ThreatProjectData,
  method: StrideMethod,
): ThreatTable[] {
  return (
    (method === "per-element"
      ? project.threats?.perElementTables
      : project.threats?.perInteractionTables) ?? []
  );
}

export function generateFresh(
  project: ThreatProjectData,
  dfdContext: DFDAnalysisContext,
  configuration: ThreatConfiguration,
  method: StrideMethod,
): ThreatTable[] {
  // threats: null — only the KEYS of a fresh run matter here; merging with the
  // stored set would not change them and is skipped.
  const blank: ThreatProjectData = { ...project, threats: null };
  return method === "per-element"
    ? elementThreatGenerator.generateThreatsForProject(blank, configuration, {
        keepManual: false,
      })
    : interactionThreatGenerator.generateThreatsForProject(
        blank,
        dfdContext,
        configuration,
        { keepManual: false },
      );
}

/** Name shown in the drift list: element, or data flow (per-interaction). */
export function threatElementName(threat: Threat): string {
  return (
    threat.linkedElement?.elementName ??
    threat.dataFlow?.dataFlowName ??
    ""
  );
}

/**
 * Compare the stored threats of one STRIDE method with what the current
 * generation rules would produce. Manual threats are never obsolete — the
 * generator does not own them.
 *
 * Returns NO_DRIFT when nothing has been generated yet (no stored threats) or
 * there is no DFD graph: drift is only meaningful against an existing set.
 */
export function detectGenerationDrift(
  project: ThreatProjectData,
  dfdContext: DFDAnalysisContext,
  configuration: ThreatConfiguration,
  method: StrideMethod,
): GenerationDrift {
  const stored = storedTables(project, method);
  const storedGenerated = stored
    .flatMap((t) => t.threats)
    .filter((t) => t.source !== "manual");
  if (storedGenerated.length === 0 || !project.dfdGraph) return NO_DRIFT;

  const keyFn = keyFnFor(method);
  // First fresh threat per key — the generator's own dedup keeps one per key.
  const freshByKey = new Map<string, Threat>();
  for (const fresh of generateFresh(project, dfdContext, configuration, method).flatMap((t) => t.threats)) {
    const key = keyFn(fresh);
    if (key !== null && !freshByKey.has(key)) freshByKey.set(key, fresh);
  }
  const freshKeys = new Set(freshByKey.keys());

  const storedKeys = new Set<string>();
  const obsolete: ObsoleteThreat[] = [];
  const changed: ChangedThreat[] = [];
  for (const threat of storedGenerated) {
    const key = keyFn(threat);
    if (key === null) continue;
    storedKeys.add(key);
    const fresh = freshByKey.get(key);
    if (fresh) {
      const reasons = referenceChanges(threat, fresh);
      if (reasons.length > 0) {
        changed.push({ threatId: threat.id, displayId: threat.displayId ?? threat.id, reasons });
      }
    } else {
      obsolete.push({
        threatId: threat.id,
        displayId: threat.displayId ?? threat.id,
        strideCategory: threat.strideCategory,
        elementName: threatElementName(threat),
        relevance: threat.relevance,
        threatDescription: threat.threatDescription ?? "",
        attackDescription: threat.attackDescription ?? "",
        elementType: threat.dataFlow
          ? "DataFlow"
          : threat.linkedElement?.elementType,
        ownerDisplayId:
          threat.dataFlow?.dataFlowId ?? threat.linkedElement?.displayId,
      });
    }
  }

  let addedCount = 0;
  for (const key of freshKeys) if (!storedKeys.has(key)) addedCount++;

  return { obsolete: obsolete.sort(compareObsolete), addedCount, changed };
}

export function hasDrift(drift: GenerationDrift): boolean {
  return drift.obsolete.length > 0 || drift.addedCount > 0 || drift.changed.length > 0;
}

/**
 * Drift of a whole project for its active STRIDE method — for surfaces that
 * are NOT the Threats tab (e.g. the phase tab badge), so the analyst sees the
 * drift right after changing security goals, without opening the tab.
 *
 * Same gating as the Threats tab banner: only evaluated while the DFD sync is
 * clean — threats for new or deleted elements are the sync's job, not drift.
 */
export function projectGenerationDrift(
  project: ThreatProjectData,
  dfdContext: DFDAnalysisContext,
): GenerationDrift {
  const configuration = project.threats?.configuration;
  if (!configuration) return NO_DRIFT;
  const method: StrideMethod = configuration.activeMethod ?? "per-element";
  const tables = storedTables(project, method);
  if (!project.dfdElements?.length || tables.length === 0) return NO_DRIFT;

  const service =
    method === "per-element" ? elementThreatService : interactionThreatService;
  if (!service.checkSyncStatus(project, tables).inSync) return NO_DRIFT;

  return detectGenerationDrift(project, dfdContext, configuration, method);
}

/** Number of threats affected by the drift (to be removed + added + updated). */
export function driftCount(drift: GenerationDrift): number {
  return drift.obsolete.length + drift.addedCount + drift.changed.length;
}

// ==================== RESOLUTION (explicit analyst actions) ====================

/**
 * Keep the given threats as manual threats. A manual threat is analyst-owned:
 * it survives every regeneration (keepManual) and keeps its id, so its risk
 * stays linked. It no longer receives generator updates — that is the point.
 * The decision is recorded (retainedAfterRuleChange) so it stays visible in
 * the tables and can be undone.
 */
export function keepThreatsAsManual(
  tables: ThreatTable[],
  threatIds: ReadonlySet<string>,
  now: string = new Date().toISOString(),
): ThreatTable[] {
  if (threatIds.size === 0) return tables;
  return tables.map((table) =>
    table.threats.some((t) => threatIds.has(t.id))
      ? {
          ...table,
          threats: table.threats.map((t) =>
            threatIds.has(t.id)
              ? {
                  ...t,
                  source: "manual" as const,
                  retainedAfterRuleChange: t.retainedAfterRuleChange ?? {
                    at: now,
                    previousSource: t.source,
                  },
                }
              : t,
          ),
        }
      : table,
  );
}

/**
 * Undo a Keep: the threat returns to its previous generated source. If the
 * current rules still do not produce it, it shows up in the drift review
 * again; a regeneration would drop it. Threats that were not retained are
 * returned unchanged (no update).
 */
export function releaseRetainedThreat(threat: Threat): Partial<Threat> | null {
  const r = threat.retainedAfterRuleChange;
  if (!r) return null;
  return { source: r.previousSource, retainedAfterRuleChange: undefined };
}

/** Remove the given threats; tables left empty are dropped. */
export function removeThreats(
  tables: ThreatTable[],
  threatIds: ReadonlySet<string>,
): ThreatTable[] {
  if (threatIds.size === 0) return tables;
  return tables
    .map((table) => ({
      ...table,
      threats: table.threats.filter((t) => !threatIds.has(t.id)),
    }))
    .filter((table) => table.threats.length > 0);
}
