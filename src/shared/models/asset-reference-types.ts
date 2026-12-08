// ==================== ASSET REFERENCE TYPES ====================
// Minimal asset snapshot consumed by Threat and Risk features.
// No dependency on asset feature types — Dependency Inversion.
//
// Consumers import directly from this file.

import type { SecurityGoalReference } from "./cianaaa-reference-types";
import type { SafetySeverity } from "./safety-types";

// ==================== IMPACT RATING REF ====================

/**
 * Per-criterion impact rating snapshot for Risk Tab prefill.
 * criterionId mirrors PREDEFINED_IMPACT_CRITERIA IDs:
 *   financial_damage | regulatory_compliance | reputation | privacy |
 *   operational | affected_users | recoverability | safety |
 *   physical_damage | environmental | supply_chain
 */
export interface AssetImpactRatingRef {
  criterionId: string;
  /** null = not rated, "na" = not applicable, number = 1–N on asset scale */
  value: number | null | "na";
}

// ==================== ASSET REFERENCE ====================

/**
 * Lightweight asset snapshot used in Threat and Risk dialogs.
 *
 * Phase 3: extended with impactRatings[] for direct 1:1 criterion→factor
 * prefill in Risk Tab. Optional for backward compatibility.
 */
export interface AssetReference {
  id: string;
  displayId?: string;
  name: string;
  description?: string;
  assetGroup: string;
  aggregatedImpact?: "LOW" | "MED" | "MED+" | "HIGH" | "HIGH+" | "CRITICAL";
  physicalImpact?: SafetySeverity;
  isHighValueAsset?: "low" | "medium" | "high" | "critical";
  hasSafetyAnnotation?: boolean;
  /**
   * HazardItem chain (current safety model): true if any hazard endangers this
   * asset (asset is a protection target). Populated by the app layer.
   * SafetyAnnotation/hasSafetyAnnotation is the legacy/override path.
   */
  isHazardTarget?: boolean;
  /** Worst endangers severity across hazards targeting this asset. */
  hazardSeverity?: SafetySeverity;
  linkedElementIds?: string[];
  /** Active security goals (level !== "none") — populated by app layer. */
  securityGoals?: SecurityGoalReference[];
  /**
   * Per-criterion impact ratings from Asset Tab.
   * Populated by memoizedAssetDataRef in main-layout.tsx.
   */
  impactRatings?: AssetImpactRatingRef[];
  /**
   * The asset is a safety function (barrier design M2, 0.21 step 7): a
   * function asset that mitigates a hazard of the project. Severity = worst
   * endangers severity of the mitigated hazards (M4). Derived by the app
   * layer, never stored.
   */
  safetyFunction?: { mitigatedHazardIds: string[]; severity?: SafetySeverity };
  /**
   * The safety functions this asset serves (M3 / M3b): it implements one
   * (`implemented_by` / `implements`) or is data it depends on (`configures`,
   * `required_by`). Elements linked to it get the derived safety context
   * (FR-S10 / FR-S11); it changes priority and the catalogue context match,
   * never the STRIDE set (S10). Derived by the app layer, never stored.
   */
  servesSafetyFunctionIds?: string[];
}

// ==================== ASSET DATA REFERENCE ====================

/**
 * Asset data bundle passed from Asset phase into Threat and Risk dialogs.
 *
 * Phase 3: extended with impactScale for normalisation when
 * Asset scale ≠ Risk scale.
 */
export interface AssetDataReference {
  assets: AssetReference[];
  hasSafetyAssets: boolean;
  /** Asset Tab impact scale — defaults to "4-level" when not set. */
  impactScale?: "3-level" | "4-level" | "5-level";
  /**
   * Asset criterion weights (AssetConfiguration.impactCriteria), keyed by
   * criterion id = risk impact factor id. The one weight source for impact
   * when the risk configuration says impactWeightSource "asset".
   */
  criterionWeights?: Record<string, number>;
}

// ==================== HELPERS ====================

/**
 * Returns true if any asset has safety-relevant data.
 *
 * Safety relevance now derives primarily from the HazardItem chain
 * (isHazardTarget — a hazard endangers this asset). physicalImpact and the
 * legacy hasSafetyAnnotation remain as override/legacy signals, and a rated
 * safety impactRating still counts.
 */
export function hasSafetyData(assets: AssetReference[]): boolean {
  return assets.some(
    (a) =>
      a.isHazardTarget ||
      a.physicalImpact !== undefined ||
      a.hasSafetyAnnotation ||
      (a.impactRatings?.some(
        (r) =>
          r.criterionId === "safety" &&
          typeof r.value === "number" &&
          r.value > 0,
      ) ??
        false),
  );
}

/**
 * Worst-case numeric value for a given criterion across a set of assets.
 * Returns 0 if no asset has a rated numeric value for that criterion.
 */
export function getWorstCriterionValue(
  assets: AssetReference[],
  criterionId: string,
): number {
  let worst = 0;
  for (const asset of assets) {
    if (!asset.impactRatings) continue;
    const rating = asset.impactRatings.find(
      (r) => r.criterionId === criterionId,
    );
    if (rating && typeof rating.value === "number" && rating.value > worst) {
      worst = rating.value;
    }
  }
  return worst;
}

/**
 * Proportional scale normalisation — conservative (Math.ceil).
 * Used when Asset scale ≠ Risk scale.
 *
 * Example: value=3 on 4-level → value=4 on 5-level
 */
export function normaliseImpactValue(
  assetValue: number,
  assetScaleLevels: number,
  riskScaleLevels: number,
): number {
  if (assetScaleLevels === riskScaleLevels) return assetValue;
  return Math.min(
    riskScaleLevels,
    Math.ceil((assetValue / assetScaleLevels) * riskScaleLevels),
  );
}
