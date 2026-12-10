// features/hazards/models/hazard-tab-types.ts
//
// Tab contract for the Hazard feature slice — the narrowed project view the
// HazardsTab receives, and the result it emits back to the app layer.
// Mirrors the Asset slice (AssetProjectData / AssetUpdateResult).
//
// Dependency note: the tab reads EXISTING assets only via the shared
// AssetReference snapshot (Dependency Inversion) — no import of the heavy
// Asset type, no feature -> feature dependency. Asset CREATION from the Bowtie
// (IMPLEMENTATION-hazard-tab-ui_v2.md §4.2) is deferred until the shared
// AssetStore lands (§7.1).

import type { AssetDataReference, CreatedAsset, PhaseStatusMap } from "shared";
import type { HazardData } from "./hazard-data-types";

/**
 * A function asset that the imported "Safety function" column may name
 * (barrier design S7 (b)). Built by the app layer from the asset registry.
 */
export interface BarrierCandidate {
  readonly id: string;
  readonly name: string;
  readonly displayId?: string;
  /** Its SF-IDs (externalRefs[].id). */
  readonly sfIds: readonly string[];
}

/** Narrowed project view passed into the HazardsTab. */
export interface HazardProjectData {
  id: string;
  name: string;
  hazards: HazardData | null;
  phaseStatus: PhaseStatusMap;
  /**
   * Existing assets (read-only) feeding the Bowtie autocompletes.
   * Reuses the memoizedAssetDataRef already built in workspace-layout —
   * undefined while the Asset phase has produced nothing yet.
   */
  assetDataRef?: AssetDataReference;
  lastModified: string;
  /**
   * Label vocabulary of the preset: under "iso-21434" person-harm severities
   * show their ISO 26262 class (S0–S3, RQ-15-06, conformance plan 1H-S).
   */
  labelVocabulary?: "default" | "iso-21434";
  /**
   * The project's function assets with their SF-IDs, for the barrier
   * proposals of the imported "Safety function" column (barrier design
   * S7 (b)). Built by the app layer; none → no proposals, only unmatched names.
   */
  barrierCandidates?: readonly BarrierCandidate[];
}

/**
 * Result emitted by the tab. The app layer maps it onto Project.hazards and
 * derives phaseStatus[PhaseId.Hazard] via hazardService.deriveHazardPhaseStatus
 * (PhaseId lives in app/, so the numeric key is set there, not in the feature).
 */
export interface HazardUpdateResult {
  hazards: HazardData;
  lastModified: string;
  /**
   * Assets newly created inline in the Bowtie (quick-capture). The app layer
   * folds them into project.dfd.assets (the canonical asset store) via the DFD
   * feature's addCreatedAssets; from there the asset sync surfaces them in the
   * Asset tab. Undefined when nothing was created.
   */
  createdAssets?: CreatedAsset[];
}