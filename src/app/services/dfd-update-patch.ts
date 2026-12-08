// app/services/dfd-update-patch.ts
//
// What the app does with a DFD tab update, as a pure function: reconcile the
// asset store against the new DFD, propagate explicit asset deletions, then
// re-sync threats against the new graph. WorkspaceLayout.handleDFDUpdate
// passes the result to updateProject; integration tests call it directly so
// they run exactly the production chain.

import type { Project } from "../models/project-types";
import type { DFDUpdateResult } from "features/dfd";
import { syncThreatsWithGraph } from "features/threats";
import { syncFromDFD } from "features/assets/services/asset-sync-service";
import { createDefaultAssetData } from "features/assets/services/asset-factory";
import {
  EMPTY_PROJECT_TAGS,
  applyA2AOps,
  regulationPresetFromTags,
  toGraphReference,
  type A2AOp,
  type A2ARejection,
  type AssetGroup,
} from "shared";
import {
  mapDFDAssetsToAssetFeature,
  mapDFDConnectionsToAssetFeature,
  mapDFDElementsToAssetFeature,
} from "../utils/dfd-to-asset-mapper";
import { buildAssetHazardLinks } from "../utils/build-asset-hazard-links";
import { buildAssetDataReference } from "../utils/build-asset-data-reference";
import { resolveDfdGraphAndRecords } from "../utils/resolve-dfd-graph";
import { purgeAssetFromProject } from "./asset-deletion";
import {
  pruneDeletedInstances,
  type RemovedComponentInstance,
} from "./component-import/instance-lifecycle";

const normDesc = (s: string | undefined): string | undefined =>
  s && s.trim().length > 0 ? s : undefined;

export interface DfdUpdateOutcome {
  patch: Partial<Project> & { id: string };
  /** A2A operations the relations service refused (to tell the user). */
  rejectedA2AOps: readonly { op: A2AOp; reason: A2ARejection }[];
  /** Component instances whose multiprocess was deleted (to tell the user). */
  removedComponentInstances: RemovedComponentInstance[];
}

export function buildDfdUpdatePatch(
  current: Project,
  updates: DFDUpdateResult,
): Partial<Project> & { id: string } {
  return buildDfdUpdate(current, updates).patch;
}

export function buildDfdUpdate(
  current: Project,
  updates: DFDUpdateResult,
): DfdUpdateOutcome {
  // Merge the incoming DFD changes — the new single source of truth. When
  // neither carries a graph it is built here, and the merged DFD is saved:
  // the derived values go into its records (graph builder design G3, C7a).
  const merged = { ...current.dfd, ...updates.dfd } as NonNullable<Project["dfd"]>;
  const resolved =
    updates.dfd?.graph ?? current.dfd?.graph
      ? { graph: updates.dfd?.graph ?? current.dfd?.graph, dfd: merged }
      : resolveDfdGraphAndRecords(merged);
  const graph = resolved.graph;
  if (!graph) {
    throw new Error(
      "[DFD] Invariant violation: graph must exist after DFD update",
    );
  }

  const dfd = { ...resolved.dfd, graph };

  // 1) Asset-sync FIRST. Reconcile the asset store against the new DFD so
  //    newly drawn elements exist as linked assets BEFORE threats sync —
  //    otherwise new-element threats would resolve empty linkedAssetIds.
  //    Mirrors the canonical DFD→Assets sync in handleHazardsUpdate.
  // A project without an asset store (new project) gets one as soon as its
  // DFD carries assets — e.g. a DFD import. Without it the imported assets
  // and their asset-to-asset operations had nowhere to land and the
  // relations were dropped silently.
  const baseAssets =
    current.assets ?? (dfd.assets?.length ? createDefaultAssetData() : null);
  let assets = current.assets;
  if (dfd.assets && baseAssets) {
    const { assetData } = syncFromDFD(
      baseAssets,
      mapDFDAssetsToAssetFeature(
        dfd.assets,
        dfd.elements ?? [],
        dfd.connections ?? [],
      ),
      mapDFDElementsToAssetFeature(dfd.elements ?? []),
      mapDFDConnectionsToAssetFeature(dfd.connections ?? []),
    );

    // syncFromDFD deliberately never touches `description` (see
    // asset-sync-service.ts) — that was previously the sole
    // responsibility of the now-removed useBidirectionalAssetSync.
    // Mirror it here explicitly, synchronously, in the same
    // updateProject call — symmetric to the Asset→DFD mirroring added
    // in handleAssetsUpdate. Without this, a description edited in the
    // DFD tab never reaches the Assets tab.
    const dfdAssetsList = dfd.assets;
    assets = {
      ...assetData,
      assets: assetData.assets.map((asset) => {
        const dfdAsset = dfdAssetsList.find((a) => a.id === asset.id);
        if (!dfdAsset) return asset;
        const newDesc = normDesc(dfdAsset.description);
        if (newDesc === normDesc(asset.properties?.description)) {
          return asset;
        }
        return {
          ...asset,
          properties: { ...asset.properties, description: newDesc },
        };
      }),
    };
  }

  // 1b) Explicit deletions from the DFD tab. The DFD already lacks the
  //     asset (the tab stripped it and its relations), but syncFromDFD
  //     never removes store records — purge the remaining holders here,
  //     or the asset stays visible in the Asset/Hazard tabs.
  let hazards = current.hazards;
  let risks = current.risks;
  for (const assetId of updates.deletedAssetIds ?? []) {
    try {
      const purged = purgeAssetFromProject(
        { ...current, dfd: dfd as Project["dfd"], assets, hazards, risks },
        assetId,
      );
      ({ assets, hazards, risks } = purged);
    } catch (err) {
      // The DFD confirm dialog blocks this case; reaching it means a
      // caller bypassed the dialog. Keep the other stores untouched.
      console.error("[DFD] asset deletion not propagated:", err);
    }
  }

  // 1c) Asset-to-asset operations (relation dialog, DFD import) — the single
  //     write path to the canonical list (AR-5). Applied after the sync and
  //     the deletions, so imported assets exist and deleted ones are gone.
  let rejectedA2AOps: DfdUpdateOutcome["rejectedA2AOps"] = [];
  if (updates.a2aOps?.length && !assets) {
    // No asset store and no DFD assets: nothing the operations could refer
    // to. Report them instead of dropping them silently.
    rejectedA2AOps = updates.a2aOps.map((op) => ({
      op,
      reason: "source_missing" as const,
    }));
  } else if (updates.a2aOps?.length && assets) {
    const groups = new Map(
      assets.assets.map((a) => [a.id, a.assetGroup as AssetGroup]),
    );
    const base = assets.relations ?? [];
    const result = applyA2AOps(
      base,
      updates.a2aOps,
      (id) => groups.get(id),
      () => crypto.randomUUID(),
    );
    rejectedA2AOps = result.rejected;
    if (result.relations !== base) {
      assets = { ...assets, relations: result.relations };
    }
  }

  // 2) Build the enriched asset reference from the freshly-synced store.
  const assetDataRef = assets
    ? buildAssetDataReference(
        assets.assets,
        buildAssetHazardLinks(hazards ?? null),
        assets.configuration?.impactScale ?? "4-level",
        undefined,
        assets.relations,
      )
    : undefined;

  // 3) Threat-sync SECOND, against the fresh graph and asset reference.
  const threats = syncThreatsWithGraph(
    current.threats ?? null,
    toGraphReference(graph),
    assetDataRef,
    regulationPresetFromTags(current.info?.tags ?? EMPTY_PROJECT_TAGS) ===
      "iso-21434",
  );


  // 4) A deleted multiprocess of a component instance removes the instance
  //    (multi-project TARA §6.7) and its assets (E5): the asset sync never
  //    removes store records, so they are purged like a deleted asset.
  const pruned = pruneDeletedInstances(current, dfd.elements ?? []);
  let purgedDfd = dfd as Project["dfd"];
  let purgedAssets = assets;
  for (const removed of pruned.removed) {
    for (const assetId of removed.assetIds) {
      if (!purgedAssets?.assets.some((a) => a.id === assetId)) continue;
      try {
        const purged = purgeAssetFromProject(
          { ...current, dfd: purgedDfd, assets: purgedAssets, hazards, risks },
          assetId,
        );
        ({ assets: purgedAssets, hazards, risks } = purged);
        purgedDfd = purged.dfd;
      } catch (err) {
        console.error("[DFD] component asset not purged:", err);
      }
    }
  }

  // …and the risks of its imported threats, with the goals' / claims'
  // references to them: stored records the risk sync never removes.
  const goneThreats = new Set(pruned.removed.flatMap((r) => r.threatIds));
  let concept = current.cybersecurityConcept;
  let risksPurged = false;
  if (goneThreats.size > 0 && risks) {
    const goneRisks = new Set(risks.risks.filter((r) => goneThreats.has(r.threatId)).map((r) => r.id));
    if (goneRisks.size > 0) {
      risks = { ...risks, risks: risks.risks.filter((r) => !goneRisks.has(r.id)) };
      risksPurged = true;
      if (concept) {
        const keep = (ids: string[]) => ids.filter((id) => !goneRisks.has(id));
        concept = {
          ...concept,
          goals: concept.goals.map((g) => ({ ...g, riskIds: keep(g.riskIds) })),
          claims: concept.claims.map((c) => ({ ...c, riskIds: keep(c.riskIds) })),
        };
      }
    }
  }

  const purgedAny = pruned.removed.some((r) => r.assetIds.length > 0);
  const patch = {
    id: current.id,
    dfd: purgedAny ? { ...(purgedDfd as typeof dfd), graph } : dfd,
    assets: purgedAny ? purgedAssets : assets, // persist the reconciled asset store too
    phaseStatus: updates.phaseStatus,
    threats,
    ...(updates.deletedAssetIds?.length || purgedAny || risksPurged ? { hazards, risks } : {}),
    ...(risksPurged && concept !== current.cybersecurityConcept ? { cybersecurityConcept: concept } : {}),
    ...(pruned.components ? { components: pruned.components } : {}),
  };
  return { patch, rejectedA2AOps, removedComponentInstances: pruned.removed };
}
