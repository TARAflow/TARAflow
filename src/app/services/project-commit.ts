// app/services/project-commit.ts
//
// The pure core of the project write channel. useProjectManager.updateProject
// and the open/load paths call these; integration tests drive them directly,
// so tests and the app run the same merge and the same commit chain.

import type { Project } from "../models/project-types";
import { buildDfdGraphWithRecords } from "features/dfd";
import { commitAssetSync } from "../utils/commit-asset-sync";
import { buildAssetHazardLinks } from "../utils/build-asset-hazard-links";
import { commitHazardSafety } from "../utils/commit-hazard-safety";
import { commitCalcStamps } from "../utils/commit-calc-stamps";
import { commitIsoRiskValues } from "../utils/commit-iso-risk-values";
import { commitLoadedPhaseStatus, commitPhaseStatus } from "./phase-status-commit";

// HazardItem safety chokepoint — runs right after commitAssetSync. Re-rates
// CAUSE assets (physicalImpact / aggregatedImpact) from the bowtie via the
// Safety Override. Reference-guarded: returns the same Project when no cause
// asset changes, so it is a cheap no-op on DFD-only edits.
export function commitProjectSafety(project: Project): Project {
  const summaries = buildAssetHazardLinks(project.hazards);
  const assets = commitHazardSafety(project.assets, summaries) ?? null;
  return assets === project.assets ? project : { ...project, assets };
}

/**
 * Builds the DFD graph for a project that has elements but no graph yet. The
 * derived values (exposure level, transducer location) are applied to the
 * records explicitly — before 0.21 the graph builder wrote them in place
 * (graph builder design G4): a value of an older derivation rule is updated
 * on load and reaches the file at the next save.
 */
export function ensureProjectGraph(p: Project): Project {
  if (p.dfd?.graph || !p.dfd?.elements?.length) return p;
  try {
    const { graph, elements, connections } = buildDfdGraphWithRecords({
      ...p.dfd,
      connections: p.dfd.connections ?? [],
      assets: p.dfd.assets ?? [],
    });
    // no connections key added where the file had none
    return { ...p, dfd: { ...p.dfd, elements, ...(p.dfd.connections ? { connections } : {}), graph } };
  } catch {
    return p;
  }
}

/**
 * Merges a partial patch onto the freshest project state and runs the commit
 * chain (asset sync, safety, ISO risk values 1–5, then ISO calculation
 * stamps + attack-tree date churn fix — the last two against `p`). Every top-level field not in the patch is taken
 * from `p`.
 */
export function mergeProjectPatch(
  p: Project,
  patch: Partial<Project> & { id: string },
  now: string,
): Project {
  const merged: Project = {
    ...p,
    ...patch,
    info: { ...p.info, ...patch.info, lastModified: now },
    hasUnsavedChanges: true,
    // one more revision of the in-memory project (runtime only)
    revision: (p.revision ?? 0) + 1,
  };
  return commitPhaseStatus(
    commitCalcStamps(
      p,
      commitIsoRiskValues(p, commitProjectSafety(commitAssetSync(p, merged))),
    ),
  );
}

/** Load-side commit: graph, asset mirror re-derived, safety, phase statuses. */
export function commitLoadedProject(p: Project): Project {
  return commitLoadedPhaseStatus(
    commitProjectSafety(commitAssetSync(undefined, ensureProjectGraph(p))),
  );
}
