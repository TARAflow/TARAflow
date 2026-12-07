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
//   physicalImpact   fallback (S6 (b)): a project WITHOUT ANY `mitigates`
//                    edge keeps the rule before 0.21 — every asset with a
//                    physical impact — and the compliance tab warns
//                    "safety functions derived from physical impact — link
//                    the hazards they mitigate". Removed before the RC.
//
// The switch is per project, not per asset: once one `mitigates` edge
// exists, the project models its barriers and the physical-impact rule no
// longer applies (a cause asset with a physical impact is no safety
// function). Pure; one place for build-en50742-view.ts and
// compliance-report.ts (relevance, isolation).

import type { Project } from "../models/project-types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export type SafetyFunctionSource = "mitigates" | "physicalImpact";

export interface SafetyFunctionSelection {
  source: SafetyFunctionSource;
  /** The safety-function assets, in asset order. */
  assets: Any[];
}

export function selectSafetyFunctions(project: Pick<Project, "assets" | "hazards">): SafetyFunctionSelection {
  const assets = (project.assets?.assets ?? []) as Any[];
  const relations = (project.hazards?.relations ?? []) as Any[];
  const mitigates = relations.filter((r) => r?.type === "mitigates");
  if (mitigates.length === 0) {
    return { source: "physicalImpact", assets: assets.filter((a) => !!a.physicalImpact) };
  }
  const hazardIds = new Set(((project.hazards?.hazards ?? []) as Any[]).map((h) => h.id as string));
  const barriers = new Set(mitigates.filter((r) => hazardIds.has(r.to)).map((r) => r.from as string));
  return { source: "mitigates", assets: assets.filter((a) => a.assetGroup === "function" && barriers.has(a.id)) };
}
