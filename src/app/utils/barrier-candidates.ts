// src/app/utils/barrier-candidates.ts
//
// The function assets the Hazard tab may propose as barriers from the imported
// "Safety function" column (safety-function barrier design S7 (b), FR-S12):
// id, display id, name and the SF-IDs of externalRefs (S3). The app layer
// reads the asset registry — the hazards feature does not import assets.

import type { BarrierCandidate } from "features/hazards";
import type { Project } from "../models/project-types";

export function buildBarrierCandidates(assets: NonNullable<Project["assets"]>["assets"] | undefined): BarrierCandidate[] {
  return (assets ?? [])
    .filter((a) => a.assetGroup === "function")
    .map((a) => ({
      id: a.id,
      name: a.name,
      ...(a.displayId ? { displayId: a.displayId } : {}),
      sfIds: (a.properties?.externalRefs ?? []).map((r) => r.id?.trim() ?? "").filter((id) => id.length > 0),
    }));
}
