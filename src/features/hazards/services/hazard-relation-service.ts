// features/hazards/services/hazard-relation-service.ts
//
// CRUD + validation for the Hazard edges (contributes_to / endangers; mitigates
// from 0.21 — safety-function-barrier-design.md M1).
// A HazardItem is NOT an asset and has no AssetGroup, so these edges form a
// SEPARATE relation system from AssetToAssetRelation (see hazard-types.ts).
// Consequently the validation does NOT piggyback on ALLOWED_A2A_RELATIONS; it
// uses a dedicated, minimal rule set keyed by the asset's category.
//
// DECISION TO CONFIRM (refines IMPLEMENTATION-hazard-item.md change 7 / §6):
// change 7 spoke of extending ALLOWED_A2A_RELATIONS, but since the hazard end
// of the edge has no asset group, a dedicated matrix is cleaner. The allowed
// categories live in eligible-assets-service.ts and are reused here.
//
// All operations are immutable: they return a new HazardData with a fresh
// lastModified. Edges carry no id; they are identified by their endpoints
// (contributes_to and mitigates: asset->hazard, endangers: hazard->targetAsset).

import type { HazardData } from "../models/hazard-data-types";
import type {
  AssetReference,
  ContributesToRelation,
  EndangersRelation,
  HazardImpact,
  HazardItemId,
  MitigatesRelation,
  SafetyRelevance,
  ValueSource,
} from "shared";
import { hazardRelationAssetId, isContributesTo, isEndangers, isMitigates } from "shared";
import {
  HAZARD_BARRIER_GROUPS,
  HAZARD_CONTRIBUTOR_GROUPS,
  HAZARD_TARGET_GROUPS,
  targetKindForAssetGroup,
} from "./eligible-assets-service";
import { hazardFindingText, type EdgeFinding } from "./hazard-findings";

// ==================== PARAMS ====================

export interface AddContributesToParams {
  assetId: string;
  hazardId: HazardItemId;
  relevance: SafetyRelevance;
  /** Topological distance to the hazard, >= 0 (0 = at the hazard). */
  hazardDistance: number;
  rationale?: string;
  provenance?: ValueSource;
}

export interface AddEndangersParams {
  hazardId: HazardItemId;
  targetAssetId: string;
  impact: HazardImpact;
  rationale?: string;
  provenance?: ValueSource;
}

export interface AddMitigatesParams {
  assetId: string;
  hazardId: HazardItemId;
  role?: MitigatesRelation["role"];
  rationale?: string;
  provenance?: ValueSource;
}

export type MitigatesPatch = Partial<Pick<MitigatesRelation, "role" | "rationale" | "provenance">>;

export type ContributesToPatch = Partial<
  Pick<ContributesToRelation, "relevance" | "hazardDistance" | "rationale" | "provenance">
>;

export type EndangersPatch = Partial<
  Pick<EndangersRelation, "impact" | "rationale" | "provenance">
>;

// ==================== HELPERS ====================

function withTimestamp(data: HazardData): HazardData {
  return { ...data, lastModified: new Date().toISOString() };
}

function findAsset(
  assets: readonly AssetReference[] | undefined,
  id: string,
): AssetReference | undefined {
  return assets?.find((a) => a.id === id);
}

// ==================== SERVICE ====================

export const hazardRelationService = {
  // ---- queries --------------------------------------------------------------

  /**
   * Every asset id referenced by any edge (contributes_to.from, endangers.to,
   * mitigates.from).
   * Used to drop quick-capture assets whose only edge was removed again before
   * the dialog committed — otherwise they would be created as orphans.
   */
  referencedAssetIds(data: HazardData): Set<string> {
    const ids = new Set<string>();
    for (const r of data.relations) ids.add(hazardRelationAssetId(r));
    return ids;
  },

  // ---- contributes_to ------------------------------------------------------

  /** Adds a contributes_to edge. Idempotent on (asset, hazard). */
  addContributesTo(data: HazardData, p: AddContributesToParams): HazardData {
    const exists = data.relations.some(
      (r) => isContributesTo(r) && r.from === p.assetId && r.to === p.hazardId,
    );
    if (exists) return data;

    const rel: ContributesToRelation = {
      type: "contributes_to",
      from: p.assetId,
      to: p.hazardId,
      relevance: p.relevance,
      hazardDistance: p.hazardDistance,
      rationale: p.rationale,
      provenance: p.provenance,
    };
    return withTimestamp({ ...data, relations: [...data.relations, rel] });
  },

  removeContributesTo(
    data: HazardData,
    assetId: string,
    hazardId: HazardItemId,
  ): HazardData {
    return withTimestamp({
      ...data,
      relations: data.relations.filter(
        (r) =>
          !(isContributesTo(r) && r.from === assetId && r.to === hazardId),
      ),
    });
  },

  updateContributesTo(
    data: HazardData,
    assetId: string,
    hazardId: HazardItemId,
    patch: ContributesToPatch,
  ): HazardData {
    return withTimestamp({
      ...data,
      relations: data.relations.map((r) =>
        isContributesTo(r) && r.from === assetId && r.to === hazardId
          ? { ...r, ...patch }
          : r,
      ),
    });
  },

  // ---- mitigates (0.21) ----------------------------------------------------

  /** Adds a mitigates edge (the asset is a barrier of the hazard). Idempotent on (asset, hazard). */
  addMitigates(data: HazardData, p: AddMitigatesParams): HazardData {
    const exists = data.relations.some((r) => isMitigates(r) && r.from === p.assetId && r.to === p.hazardId);
    if (exists) return data;
    // optional attributes only when given (rule 5: nothing written as a default)
    const rel: MitigatesRelation = {
      type: "mitigates",
      from: p.assetId,
      to: p.hazardId,
      ...(p.role ? { role: p.role } : {}),
      ...(p.rationale ? { rationale: p.rationale } : {}),
      ...(p.provenance ? { provenance: p.provenance } : {}),
    };
    return withTimestamp({ ...data, relations: [...data.relations, rel] });
  },

  removeMitigates(data: HazardData, assetId: string, hazardId: HazardItemId): HazardData {
    return withTimestamp({
      ...data,
      relations: data.relations.filter((r) => !(isMitigates(r) && r.from === assetId && r.to === hazardId)),
    });
  },

  updateMitigates(data: HazardData, assetId: string, hazardId: HazardItemId, patch: MitigatesPatch): HazardData {
    return withTimestamp({
      ...data,
      relations: data.relations.map((r) => (isMitigates(r) && r.from === assetId && r.to === hazardId ? { ...r, ...patch } : r)),
    });
  },

  // ---- endangers -----------------------------------------------------------

  /** Adds an endangers edge. Idempotent on (hazard, targetAsset). */
  addEndangers(data: HazardData, p: AddEndangersParams): HazardData {
    const exists = data.relations.some(
      (r) =>
        isEndangers(r) && r.from === p.hazardId && r.to === p.targetAssetId,
    );
    if (exists) return data;

    const rel: EndangersRelation = {
      type: "endangers",
      from: p.hazardId,
      to: p.targetAssetId,
      impact: p.impact,
      rationale: p.rationale,
      provenance: p.provenance,
    };
    return withTimestamp({ ...data, relations: [...data.relations, rel] });
  },

  removeEndangers(
    data: HazardData,
    hazardId: HazardItemId,
    targetAssetId: string,
  ): HazardData {
    return withTimestamp({
      ...data,
      relations: data.relations.filter(
        (r) =>
          !(isEndangers(r) && r.from === hazardId && r.to === targetAssetId),
      ),
    });
  },

  updateEndangers(
    data: HazardData,
    hazardId: HazardItemId,
    targetAssetId: string,
    patch: EndangersPatch,
  ): HazardData {
    return withTimestamp({
      ...data,
      relations: data.relations.map((r) =>
        isEndangers(r) && r.from === hazardId && r.to === targetAssetId
          ? { ...r, ...patch }
          : r,
      ),
    });
  },

  // ---- validation ----------------------------------------------------------
  // assets is optional: without the snapshot only endpoint-independent checks
  // run (category and discriminator consistency are skipped, not failed).

  contributesToFindings(
    rel: ContributesToRelation,
    assets?: readonly AssetReference[],
  ): EdgeFinding[] {
    const out: EdgeFinding[] = [];
    if (rel.hazardDistance < 0) {
      out.push({ code: "negativeDistance", params: { distance: rel.hazardDistance } });
    }
    const asset = findAsset(assets, rel.from);
    if (asset && !HAZARD_CONTRIBUTOR_GROUPS.includes(asset.assetGroup)) {
      out.push({ code: "contributorGroup", params: { group: asset.assetGroup } });
    }
    return out;
  },

  endangersFindings(
    rel: EndangersRelation,
    assets?: readonly AssetReference[],
  ): EdgeFinding[] {
    const out: EdgeFinding[] = [];
    const asset = findAsset(assets, rel.to);
    if (asset) {
      if (!HAZARD_TARGET_GROUPS.includes(asset.assetGroup)) {
        out.push({ code: "targetGroup", params: { group: asset.assetGroup } });
      }
      const expected = targetKindForAssetGroup(asset.assetGroup);
      if (expected && rel.impact.target !== expected) {
        out.push({ code: "targetMismatch", params: { target: rel.impact.target, group: asset.assetGroup } });
      }
    }
    return out;
  },

  mitigatesFindings(rel: MitigatesRelation, assets?: readonly AssetReference[]): EdgeFinding[] {
    const asset = findAsset(assets, rel.from);
    return asset && !HAZARD_BARRIER_GROUPS.includes(asset.assetGroup)
      ? [{ code: "barrierGroup", params: { group: asset.assetGroup } }]
      : [];
  },

  /** The English sentences of contributesToFindings. */
  validateContributesTo(
    rel: ContributesToRelation,
    assets?: readonly AssetReference[],
  ): string[] {
    return this.contributesToFindings(rel, assets).map((f) => hazardFindingText(f));
  },

  /** The English sentences of endangersFindings. */
  validateEndangers(
    rel: EndangersRelation,
    assets?: readonly AssetReference[],
  ): string[] {
    return this.endangersFindings(rel, assets).map((f) => hazardFindingText(f));
  },
};
