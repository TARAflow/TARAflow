// app/utils/resolve-asset-physical-impact.ts
//
// Resolves an asset's effective physical (safety) impact from its two
// modelling paths — the HazardItem bowtie and the SafetyAnnotation on the
// asset's DFD relations — plus the analyst's manual override.
//
// Rules:
//   1. manual      — analyst override (physicalImpactSource === "manual") wins,
//                    with audit rationale. A deliberate, documented decision.
//   2. worst-of    — otherwise the WORST of
//                      hazard:     cause-side severity from the HazardItem chain
//                      barrier:    a safety function (function asset with a
//                                  mitigates edge — barrier design M2 / M4):
//                                  worst severity of the hazards it mitigates;
//                                  corrupting it removes the barrier (0.21)
//                      annotation: worst SafetyAnnotation on linkedDFDElements
//                    Ties go to the hazard, then the barrier (richer audit
//                    trail). Only a function asset is a safety function: a
//                    physical guard is a barrier, but not one a cyber attack
//                    removes (barrier design S5).
//
// Both paths present for one asset is a modelling smell (double bookkeeping);
// the resolver flags it as `conflict` and the asset validator reports a
// warning. Worst-of guarantees that ignoring the warning never under-rates
// safety. The stricter follow-up (annotations read-only once the asset is a
// hazard cause, "convert to Hazard Item") is documented in
// doc/reference/taraflow-asset-beziehungen.md, "Zwei Modellierungspfade".
//
// This resolves the LEVEL only. Whether the level triggers the Safety Override
// Rule (→ CRITICAL) additionally requires relevance === "direct" — see
// isSafetyCritical() in shared/models/safety-types.ts and the stored committer
// commit-hazard-safety.ts.

import {
  safetyImpactRank,
  type SafetyImpact,
  type ValueSource,
} from "shared/models/safety-types";
import type { AssetHazardSummary } from "shared/models/asset-hazard-reference-types"; // or barrel: "shared"
import type { DFDElementLink } from "features/assets/models/dfd-asset-link-types";
import { derivePhysicalImpact } from "features/assets/services/asset-physical-impact-deriver";

/** Provenance of the resolved level — richer than ValueSource (adds "hazard"). */
export type PhysicalImpactSource = "manual" | "hazard" | "barrier" | "annotation";

export interface ResolvedPhysicalImpact {
  level?: SafetyImpact;
  source?: PhysicalImpactSource;
  /** true when hazard chain (cause or barrier) AND annotation both rate this asset. */
  conflict?: boolean;
}

export interface ResolvablePhysicalImpactAsset {
  physicalImpact?: SafetyImpact;
  physicalImpactSource?: ValueSource | "hazard";
  /** Only a function asset takes the barrier source (M2). */
  assetGroup?: string;
  /** Source of the annotation level. Absent → stored non-hazard value. */
  linkedDFDElements?: readonly DFDElementLink[];
}

/**
 * Annotation-derived level of an asset. Derived fresh from the DFD links when
 * given (the stored physicalImpact may hold a hazard-written value); else the
 * stored value, unless it was written by the hazard chain.
 */
export function annotationPhysicalImpact(
  asset: ResolvablePhysicalImpactAsset,
): SafetyImpact | undefined {
  if (asset.linkedDFDElements) {
    return derivePhysicalImpact([...asset.linkedDFDElements]).level;
  }
  if (asset.physicalImpactSource === "hazard") return undefined;
  return asset.physicalImpact;
}

export function resolveAssetPhysicalImpact(
  asset: ResolvablePhysicalImpactAsset,
  hazard?: AssetHazardSummary,
): ResolvedPhysicalImpact {
  // 1. Manual override always wins.
  if (asset.physicalImpactSource === "manual" && asset.physicalImpact) {
    return { level: asset.physicalImpact, source: "manual" };
  }

  // 2. Worst of the hazard chain — cause side (a pure protection target has
  //    no causeSeverity → no attack-surface rating) and barrier side — and
  //    the annotation. Candidates in tie order: hazard, barrier, annotation.
  const rated = (v: SafetyImpact | undefined) => (v && v !== "none" ? v : undefined);
  const candidates: { level: SafetyImpact; source: PhysicalImpactSource }[] = [];
  const fromHazard = rated(hazard?.causeSeverity);
  if (fromHazard) candidates.push({ level: fromHazard, source: "hazard" });
  const fromBarrier = asset.assetGroup === "function" ? rated(hazard?.barrierSeverity) : undefined;
  if (fromBarrier) candidates.push({ level: fromBarrier, source: "barrier" });
  const fromAnnotation = rated(annotationPhysicalImpact(asset));
  if (fromAnnotation) candidates.push({ level: fromAnnotation, source: "annotation" });

  if (candidates.length === 0) return {};
  const best = candidates.reduce((a, b) => (safetyImpactRank(b.level) > safetyImpactRank(a.level) ? b : a));
  const conflict = !!fromAnnotation && (!!fromHazard || !!fromBarrier);
  return conflict ? { ...best, conflict: true } : best;
}
