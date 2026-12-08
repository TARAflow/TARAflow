// ==================== THREAT ASSET UTILITIES ====================
// Shared helpers for asset-enriched threat display.
// Used by ElementThreatTable and InteractionThreatTable.

import {
  isIrreversibleOrWorse,
  SAFETY_SEVERITY_COLOR,
  type AssetDataReference,
  type AssetReference,
  type SafetyImpact,
} from "shared";
import type { Threat } from "../models/threat-types";

// ==================== COLOR MAPS ====================

export const IMPACT_COLORS: Record<string, string> = {
  CRITICAL: "#dc2626",
  "HIGH+": "#ea580c",
  HIGH: "#f97316",
  "MED+": "#ca8a04",
  MED: "#eab308",
  LOW: "#16a34a",
};

export function getImpactColor(impact?: string): string {
  return impact ? (IMPACT_COLORS[impact] ?? "#6b7280") : "#6b7280";
}

export function getPhysicalImpactColor(impact?: SafetyImpact): string {
  return impact && impact !== "none"
    ? SAFETY_SEVERITY_COLOR[impact]
    : "#6b7280";
}

// ==================== PRIORITY ====================

/**
 * Returns a sort priority for a threat based on linked asset criticality.
 * Lower value = higher priority.
 *
 * 0 — Safety direct + CRITICAL
 * 1 — CRITICAL (no safety or safety indirect)
 * 2 — Safety: irreversible harm or worse (irreversible_minor … fatal) — also
 *     an asset serving a safety function of that severity (barrier design
 *     M3 / M3b, §4a: corrupting it removes the barrier like corrupting the
 *     safety function itself)
 * 3 — HIGH / HIGH+
 * 4 — MED+ / MED
 * 5 — LOW or no linked assets
 */
export function getThreatPriority(
  threat: Threat,
  assetDataRef?: AssetDataReference,
): number {
  if (!assetDataRef || threat.linkedAssetIds.length === 0) return 5;

  const linked = threat.linkedAssetIds
    .map((id) => assetDataRef.assets.find((a) => a.id === id))
    .filter((a): a is AssetReference => Boolean(a));

  const hasCritical = linked.some((a) => a.aggregatedImpact === "CRITICAL");
  const hasSafetyDirect = linked.some(
    (a) =>
      isIrreversibleOrWorse(a.physicalImpact) ||
      servedSafetyFunctions(a, assetDataRef).some((sf) => isIrreversibleOrWorse(sf.safetyFunction?.severity)),
  );
  const hasHigh = linked.some(
    (a) => a.aggregatedImpact === "HIGH" || a.aggregatedImpact === "HIGH+",
  );
  const hasMed = linked.some(
    (a) => a.aggregatedImpact === "MED" || a.aggregatedImpact === "MED+",
  );

  if (hasSafetyDirect && hasCritical) return 0;
  if (hasCritical) return 1;
  if (hasSafetyDirect) return 2;
  if (hasHigh) return 3;
  if (hasMed) return 4;
  return 5;
}

// ==================== SAFETY-FUNCTION CONTEXT ====================
// Barrier design §4a (FR-S10 / FR-S11, 0.21 step 7): the app layer marks the
// safety functions and the assets serving them in AssetReference; here they
// are read for priority, the catalogue context match and the trace. Never a
// STRIDE change (S10).

/** The safety-function assets an asset serves (resolved, existing only). */
function servedSafetyFunctions(asset: AssetReference, assetDataRef: AssetDataReference): AssetReference[] {
  return (asset.servesSafetyFunctionIds ?? [])
    .map((id) => assetDataRef.assets.find((a) => a.id === id))
    .filter((a): a is AssetReference => Boolean(a?.safetyFunction));
}

/** Safety functions an asset stands for: itself, or the ones it serves. */
function safetyFunctionIdsOf(asset: AssetReference): string[] {
  return asset.safetyFunction ? [asset.id] : (asset.servesSafetyFunctionIds ?? []);
}

/**
 * The safety functions a DFD element works for — through the assets linked
 * to it: a safety function itself or an asset serving one. Non-empty = the
 * element has the derived safety context.
 */
export function safetyFunctionsOfElement(elementId: string, assetDataRef: AssetDataReference | undefined): string[] {
  if (!assetDataRef) return [];
  const ids = assetDataRef.assets
    .filter((a) => a.linkedElementIds?.includes(elementId))
    .flatMap(safetyFunctionIdsOf);
  return [...new Set(ids)];
}

/**
 * The safety functions a data flow works for: through the assets linked to
 * the flow itself or to the element it delivers to — data or commands into
 * a safety function's element can defeat it (the direction of the EN 50742
 * path search). The same in both methods (per element, per interaction).
 */
export function safetyFunctionsOfFlow(
  flowId: string,
  targetId: string | undefined,
  assetDataRef: AssetDataReference | undefined,
): string[] {
  return [
    ...new Set([
      ...safetyFunctionsOfElement(flowId, assetDataRef),
      ...(targetId ? safetyFunctionsOfElement(targetId, assetDataRef) : []),
    ]),
  ];
}

/**
 * Trace (FR-S11): the safety functions a threat can defeat — from its linked
 * assets. Derived on display, never stored.
 */
export function threatSafetyFunctionIds(threat: Pick<Threat, "linkedAssetIds">, assetDataRef: AssetDataReference | undefined): string[] {
  if (!assetDataRef) return [];
  const ids = (threat.linkedAssetIds ?? [])
    .map((id) => assetDataRef.assets.find((a) => a.id === id))
    .filter((a): a is AssetReference => Boolean(a))
    .flatMap(safetyFunctionIdsOf);
  return [...new Set(ids)];
}

/**
 * Sort a list of threats by asset-based priority (in-place safe — returns new array).
 */
export function sortThreatsByPriority(
  threats: Threat[],
  assetDataRef?: AssetDataReference,
): Threat[] {
  if (!assetDataRef) return threats;
  return [...threats].sort(
    (a, b) =>
      getThreatPriority(a, assetDataRef) - getThreatPriority(b, assetDataRef),
  );
}
