// ==================== BUILD ASSET DATA REFERENCE ====================
// App-layer read-model builder.
//
// Produces the AssetDataReference consumed by the Threat and Risk features.
// This is NOT a subset projection of Asset: it fuses asset fields with
// hazard-chain data (isHazardTarget, hazardSeverity, resolved physicalImpact)
// so that downstream features depend on neither features/assets nor
// features/hazards.
//
// That cross-feature fusion is exactly why this lives in the app layer — the
// only layer that holds both the asset store and the hazard chain. It must NOT
// move into shared (would need hazard data shared deliberately lacks) nor into
// a feature (would couple assets to hazards).

import type { Asset } from "features/assets";
import type { A2ARelation, SafetySeverity } from "shared";
import {
  type AssetReference,
  type AssetDataReference,
  hasSafetyData,
} from "shared";
import { buildAssetHazardLinks } from "./build-asset-hazard-links";
import { resolveAssetPhysicalImpact } from "./resolve-asset-physical-impact";

type AssetHazardLinks = ReturnType<typeof buildAssetHazardLinks>;

/**
 * Safety-function context (barrier design M2 / M3 / M3b, FR-S10 — 0.21 step
 * 7). A safety function is a function asset with a `mitigates` edge to a
 * hazard of the project (dangling edges are dropped by buildAssetHazardLinks;
 * no S6 fallback here — that one is the EN 50742 scope's). It is served by
 *   M3   the assets implementing it: function `implemented_by` X, X `implements` function
 *   M3b  the data it depends on: data `configures` / `required_by` function
 * — one hop, no transitive closure. Returns per asset id the served safety
 * function ids (an asset serving several lists them all, in asset order).
 */
export function safetyFunctionContext(
  assets: readonly Pick<Asset, "id" | "assetGroup">[],
  hazardLinks: AssetHazardLinks,
  relations: readonly A2ARelation[] = [],
): { safetyFunctionIds: Set<string>; served: Map<string, string[]> } {
  const safetyFunctionIds = new Set(
    assets.filter((a) => a.assetGroup === "function" && (hazardLinks[a.id]?.mitigates?.length ?? 0) > 0).map((a) => a.id),
  );
  const served = new Map<string, Set<string>>();
  const serve = (assetId: string, sfId: string) => {
    if (assetId === sfId) return;
    const set = served.get(assetId) ?? new Set<string>();
    set.add(sfId);
    served.set(assetId, set);
  };
  for (const r of relations) {
    if (r.relationType === "implemented_by" && safetyFunctionIds.has(r.sourceAssetId)) serve(r.targetAssetId, r.sourceAssetId);
    else if (r.relationType === "implements" && safetyFunctionIds.has(r.targetAssetId)) serve(r.sourceAssetId, r.targetAssetId);
    else if ((r.relationType === "configures" || r.relationType === "required_by") && safetyFunctionIds.has(r.targetAssetId))
      serve(r.sourceAssetId, r.targetAssetId);
  }
  const order = new Map(assets.map((a, i) => [a.id, i]));
  return {
    safetyFunctionIds,
    served: new Map(
      [...served].map(([id, set]) => [id, [...set].sort((x, y) => (order.get(x) ?? 0) - (order.get(y) ?? 0))]),
    ),
  };
}

/**
 * Build the enriched AssetDataReference from the asset store plus the
 * hazard→asset projection.
 *
 * @param assets       The current asset store (project.assets.assets).
 * @param hazardLinks  Output of buildAssetHazardLinks(project.hazards).
 * @param impactScale  Asset Tab impact scale (defaults applied by caller).
 * @param impactCriteria  Asset criterion weights — projected as
 *                     criterionWeights (one weight source for impact).
 * @param relations    The asset-to-asset relations (project.assets.relations)
 *                     — for the assets serving a safety function (M3 / M3b).
 */
export function buildAssetDataReference(
  assets: Asset[],
  hazardLinks: AssetHazardLinks,
  impactScale: "3-level" | "4-level" | "5-level",
  impactCriteria?: readonly { id: string; weight: number }[],
  relations?: readonly A2ARelation[],
): AssetDataReference {
  const sfContext = safetyFunctionContext(assets, hazardLinks, relations);
  const assetRefs: AssetReference[] = assets.map((a) => ({
    id: a.id,
    displayId: a.displayId,
    name: a.name,
    description: a.properties?.description ?? "",
    assetGroup: a.assetGroup,
    aggregatedImpact: a.aggregatedImpact,
    // Effective physical impact: manual > HazardItem chain > legacy annotation.
    // Resolver returns SafetyImpact ("none" guarded out); narrow to the ref type.
    physicalImpact: resolveAssetPhysicalImpact(a, hazardLinks[a.id])
      .level as typeof a.physicalImpact,
    isHighValueAsset: a.properties?.isHighValueAsset,
    hasSafetyAnnotation:
      a.linkedDFDElements?.some(
        (el) => (el as any).safety && (el as any).safety.relevance !== "none",
      ) ?? false,
    // HazardItem chain — the current safety model. A physical asset
    // contributes_to a hazard that endangers a human/environment target; the
    // target's worst endangers severity is its safety signal. SafetyAnnotation
    // (above) is legacy / override.
    isHazardTarget: hazardLinks[a.id]?.isHazardTarget ?? false,
    hazardSeverity: hazardLinks[a.id]?.worstSeverity as
      | SafetySeverity
      | undefined,
    linkedElementIds: [
      ...new Set(a.linkedDFDElements?.map((el) => el.elementId) ?? []),
    ],
    securityGoals:
      a.securityGoals
        ?.filter((g) => g.level !== "none")
        .map((g) => ({
          type: g.type,
          level: g.level,
          ...(g.formalDescription?.trim() ? { formalDescription: g.formalDescription.trim() } : {}),
          ...(g.impactRatings?.length
            ? {
                impactRatings: g.impactRatings.map((r) => ({
                  criterionId: r.criterionId,
                  value: r.value,
                })),
              }
            : {}),
        })) ?? [],
    impactRatings:
      a.impactRatings?.map((r) => ({
        criterionId: r.criterionId,
        value: r.value,
      })) ?? [],
    ...(sfContext.safetyFunctionIds.has(a.id)
      ? {
          safetyFunction: {
            mitigatedHazardIds: (hazardLinks[a.id]?.mitigates ?? []).map((l) => l.hazardId),
            ...(hazardLinks[a.id]?.barrierSeverity
              ? { severity: hazardLinks[a.id]!.barrierSeverity as SafetySeverity }
              : {}),
          },
        }
      : {}),
    ...(sfContext.served.has(a.id) ? { servesSafetyFunctionIds: sfContext.served.get(a.id)! } : {}),
  }));

  return {
    assets: assetRefs,
    // Canonical safety definition — the same predicate Threat/Risk use
    // downstream. The previous inline check in workspace-layout omitted the
    // safety-impactRating case (a narrower, divergent definition); routing
    // through hasSafetyData unifies it and removes that silent drift.
    hasSafetyAssets: hasSafetyData(assetRefs),
    impactScale,
    ...(impactCriteria
      ? { criterionWeights: Object.fromEntries(impactCriteria.map((c) => [c.id, c.weight])) }
      : {}),
  };
}