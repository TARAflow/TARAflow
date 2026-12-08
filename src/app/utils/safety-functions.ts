// src/app/utils/safety-functions.ts
//
// Which assets are the safety functions EN 50742 is about (barrier design
// M2 / M5, step 4 — 0.21):
//
//   mitigates        a safety function is a FUNCTION asset with at least one
//                    `mitigates` edge to a hazard of the project (M2). A
//                    physical guard with such an edge is a barrier but no
//                    safety function (S5); a cause (`contributes_to`) alone
//                    makes nothing a safety function (M6).
//   physicalImpact   fallback (S6 (b)): a project without a safety function
//                    of M2 keeps the rule before 0.21 — every asset with a
//                    physical impact — and the compliance tab warns
//                    "safety functions derived from physical impact — link
//                    the hazards they mitigate". Removed before the RC (R-15).
//
// The switch is per project, not per asset: once one function asset
// mitigates a hazard of the project, the project models its safety
// functions and the physical-impact rule no longer applies (a cause asset
// with a physical impact is no safety function). A `mitigates` edge that
// makes no safety function — dangling, or from a physical guard only — does
// not switch (review of patch 39: the scope would go silently empty); the
// fallback stays and `ignoredMitigates` lets the tab say why. Pure; one
// place for build-en50742-view.ts and compliance-report.ts (relevance,
// isolation).

import { isMitigates, type HazardRelation } from "shared";
import type { Project } from "../models/project-types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export type SafetyFunctionSource = "mitigates" | "physicalImpact";

export interface SafetyFunctionSelection {
  source: SafetyFunctionSource;
  /** The safety-function assets, in asset order. */
  assets: Any[];
  /**
   * Fallback although the project has `mitigates` edges: none of them runs
   * from a function asset to a hazard of the project (dangling, or physical
   * guards only) — the compliance tab names that case.
   */
  ignoredMitigates?: true;
}

export function selectSafetyFunctions(project: Pick<Project, "assets" | "hazards">): SafetyFunctionSelection {
  const assets = (project.assets?.assets ?? []) as Any[];
  const relations = (project.hazards?.relations ?? []) as HazardRelation[];
  const mitigates = relations.filter((r) => !!r && isMitigates(r));
  const hazardIds = new Set(((project.hazards?.hazards ?? []) as Any[]).map((h) => h.id as string));
  const barriers = new Set(mitigates.filter((r) => hazardIds.has(r.to)).map((r) => r.from));
  const safetyFunctions = assets.filter((a) => a.assetGroup === "function" && barriers.has(a.id));
  if (safetyFunctions.length > 0) return { source: "mitigates", assets: safetyFunctions };
  return {
    source: "physicalImpact",
    assets: assets.filter((a) => !!a.physicalImpact),
    ...(mitigates.length > 0 ? { ignoredMitigates: true as const } : {}),
  };
}
