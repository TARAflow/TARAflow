// app/utils/asset-phase-check.ts
//
// The Asset phase as the phase tabs show it: the Asset tab's validation (the
// same the tab stores its status from — validateAssetData with the hazard
// links), as text lines and the status they stand for. Warnings keep the
// phase from complete: a green check next to four open rationale warnings
// (Headlamp, 0.21 examples, user 2026-12-24).

import type { PhaseStatus } from "shared";
import { assetFindingLines, assetPhaseStatusOf, collectAssetFindings, validateAssetData } from "features/assets";
import type { Project } from "../models/project-types";
import { buildAssetHazardLinks } from "./build-asset-hazard-links";

type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface AssetPhaseCheck {
  lines: { errors: string[]; warnings: string[] };
  status: PhaseStatus;
}

/** null without assets — the stored status stays. */
export function assetPhaseCheck(
  assets: Project["assets"] | null | undefined,
  hazards: Project["hazards"] | null | undefined,
  t: Translate,
): AssetPhaseCheck | null {
  if (!assets?.assets?.length) return null;
  const links = buildAssetHazardLinks(hazards);
  return {
    lines: assetFindingLines(collectAssetFindings(assets, undefined, links), t),
    status: assetPhaseStatusOf(validateAssetData(assets, links)),
  };
}
