// features/threats/services/sync-threats-with-graph.ts
import type { ThreatProjectData } from "../models/threat-types";
import type { DFDGraphReference } from "shared";
import { elementThreatSync } from "./per-element/element-sync";
import { buildElementToAssetsIndex } from "./per-element/element-generator";
import { impactAnchorIds } from "./transducer/transducer-context";
// NOTE: align path with the per-element import above (per-interaction/ sibling).
import { interactionThreatSync } from "./per-interaction/interaction-sync";

type ThreatBundle = NonNullable<ThreatProjectData["threats"]>;

/**
 * Single entry point for reconciling threats with a DFD graph.
 *
 * Pure: graph + current threats in, consistent threats out. No project
 * state, no refs, no hooks — the caller is responsible for passing a fresh
 * graph and threats (freshness is a caller concern, not ours).
 *
 * The graph is the single source of truth; the DFD tab owns it. This
 * function is the only place that knows how each STRIDE method reacts to a
 * graph change.
 */
export function syncThreatsWithGraph(
  threats: ThreatBundle | null,
  graph: DFDGraphReference,
  assetDataRef?: ThreatProjectData["assetDataRef"],
  isoMode = false,
): ThreatBundle | null {
  if (!threats || !graph) return threats;

  let working = threats;

  // ── Per-interaction: silently absorb reference drift (Class A) ───────────
  if ((working.perInteractionTables?.length ?? 0) > 0) {
    working = syncPerInteractionThreats(working, graph, assetDataRef);
  }

  // ── Per-element: structural re-sync (renumber / new / removed) ───────────
  if ((working.perElementTables?.length ?? 0) > 0) {
    working = syncPerElementThreats(working, graph, assetDataRef);
  }

  // ── Asset-link freshness ────────────────────────────────────────────────
  // A threat's linkedAssetIds is a cache of the element→asset index taken at
  // GENERATION time. When an asset relation is later added/removed on the DFD
  // (e.g. a DataFlow gains a safety-function asset), the cache goes stale and
  // the risk — which inherits linkedAssetIds from the threat — never sees the
  // asset, so its EN 50742 severity can't resolve. Re-derive linkedAssetIds
  // from the CURRENT asset store on every graph sync so the chain stays live.
  working = refreshLinkedAssets(working, assetDataRef, graph);

  // ── ISO 21434: derive relevance from the asset relationship ──────────────
  // In ISO mode a threat scenario is relevant iff it relates to an asset. Drive
  // relevance from linkedAssetIds instead of a manual choice; analyst overrides
  // (relevanceOverridden) and the transient "uncertain" state are preserved.
  working = applyIsoAssetRelevance(working, isoMode);

  return working;
}

/**
 * ISO mode only: set each threat's relevance from its asset relationship
 * (asset-linked → "relevant", none → "not_relevant"). Self-correcting on every
 * sync, so a later DFD asset change re-derives relevance. Never touches a
 * threat the analyst overrode (relevanceOverridden) or parked as "uncertain".
 */
export function applyIsoAssetRelevance(
  bundle: ThreatBundle,
  isoMode: boolean,
): ThreatBundle {
  if (!isoMode) return bundle;

  const deriveThreat = <
    T extends {
      linkedAssetIds?: string[];
      relevance: ThreatBundle["perElementTables"][number]["threats"][number]["relevance"];
      relevanceOverridden?: boolean;
      workflowStatus: ThreatBundle["perElementTables"][number]["threats"][number]["workflowStatus"];
    },
  >(
    threat: T,
  ): T => {
    if (threat.relevanceOverridden || threat.relevance === "uncertain") {
      return threat;
    }
    const desired =
      (threat.linkedAssetIds?.length ?? 0) > 0 ? "relevant" : "not_relevant";
    if (threat.relevance === desired) return threat;
    return {
      ...threat,
      relevance: desired,
      workflowStatus:
        threat.workflowStatus === "open" ? "reviewed" : threat.workflowStatus,
    };
  };

  const deriveTables = <TT extends { threats: unknown[] }>(
    tables: TT[] | undefined,
  ): TT[] | undefined =>
    tables?.map((t) => ({
      ...t,
      threats: (t.threats as Parameters<typeof deriveThreat>[0][]).map(
        deriveThreat,
      ),
    }));

  return {
    ...bundle,
    perElementTables:
      deriveTables(bundle.perElementTables) ?? bundle.perElementTables,
    perInteractionTables:
      deriveTables(bundle.perInteractionTables) ?? bundle.perInteractionTables,
  };
}

function sameIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

/**
 * Re-derive every threat's linkedAssetIds from the current asset store, so a
 * DFD asset-relation change propagates threat → risk without a full
 * regeneration. Per-element anchors read the element's assets directly;
 * per-interaction anchors union the connection + both endpoints, both add the
 * impact anchor of an actuator or a command flow into one (mirrors the
 * generators). Only rewrites a threat object when its asset set actually
 * changed, to avoid needless churn.
 */
export function refreshLinkedAssets(
  bundle: ThreatBundle,
  assetDataRef: ThreatProjectData["assetDataRef"],
  graph?: DFDGraphReference,
): ThreatBundle {
  if (!assetDataRef) return bundle;
  const index = buildElementToAssetsIndex(assetDataRef);
  // the impact anchor of the generators (transducer §7.2) — else this
  // refresh dropped it on the next graph sync
  const impact = (anchorId: string) => (graph ? impactAnchorIds(graph, anchorId).flatMap((id) => index.get(id) ?? []) : []);

  const refreshThreat = <T extends ThreatBundle["perElementTables"][number]["threats"][number]>(
    threat: T,
  ): T => {
    let ids: string[] | undefined;
    const df = threat.dataFlow;
    if (df?.connectionId) {
      // A stored flow threat names its ends sourceId / targetId (the
      // DataFlowReference); reading fromElementId / toElementId — the
      // analysis graph's names — found nothing and dropped the endpoints'
      // assets on every sync.
      ids = [
        ...new Set([
          ...(index.get(df.connectionId) ?? []),
          ...(df.sourceId ? (index.get(df.sourceId) ?? []) : []),
          ...(df.targetId ? (index.get(df.targetId) ?? []) : []),
          ...impact(df.connectionId),
        ]),
      ];
    } else if (threat.linkedElement?.elementId) {
      const elementId = threat.linkedElement.elementId;
      const extra = impact(elementId);
      ids = extra.length > 0 ? [...new Set([...(index.get(elementId) ?? []), ...extra])] : (index.get(elementId) ?? []);
    }
    if (ids === undefined) return threat;
    if (sameIds(threat.linkedAssetIds ?? [], ids)) return threat;
    return { ...threat, linkedAssetIds: ids };
  };

  const refreshTables = <
    TT extends { threats: unknown[] },
  >(
    tables: TT[] | undefined,
  ): TT[] | undefined =>
    tables?.map((t) => ({
      ...t,
      threats: (t.threats as Parameters<typeof refreshThreat>[0][]).map(
        refreshThreat,
      ),
    }));

  return {
    ...bundle,
    perElementTables: refreshTables(bundle.perElementTables) ??
      bundle.perElementTables,
    perInteractionTables:
      refreshTables(bundle.perInteractionTables) ??
      bundle.perInteractionTables,
  };
}

function syncPerElementThreats(
  threats: ThreatBundle,
  graph: DFDGraphReference,
  assetDataRef?: ThreatProjectData["assetDataRef"],
): ThreatBundle {
  const perElementTables = threats.perElementTables ?? [];

  const syncProject = {
    dfdGraph: graph,
    threats,
    assetDataRef,
  } as ThreatProjectData;

  const syncStatus = elementThreatSync.checkSyncStatus(
    syncProject,
    perElementTables,
  );

  // Class A only — silently absorb reference drift (rename / renumber / retype).
  // These have exactly one correct outcome and need no user decision, so we
  // apply them on every DFD save without a banner. Class B (missing / orphaned
  // threats: a change in the SET of threats) is intentionally NOT applied here
  // — it surfaces via the Threat tab's sync banner for an explicit decision,
  // since generating or removing threats is the user's call.
  if (syncStatus.changedReferences.elements.length === 0) return threats;

  const { tables, updated } = elementThreatSync.applyChangedReferences(
    perElementTables,
    syncStatus.changedReferences.elements,
  );
  if (updated === 0) return threats;

  return {
    ...threats,
    perElementTables: tables,
    lastModified: new Date().toISOString(),
  };
}

function syncPerInteractionThreats(
  threats: ThreatBundle,
  graph: DFDGraphReference,
  assetDataRef?: ThreatProjectData["assetDataRef"],
): ThreatBundle {
  const perInteractionTables = threats.perInteractionTables ?? [];

  const syncProject = {
    dfdGraph: graph,
    threats,
    assetDataRef,
  } as ThreatProjectData;

  const syncStatus = interactionThreatSync.checkSyncStatus(
    syncProject,
    perInteractionTables,
  );

  // Class A only — silently absorb reference drift: TB / interface / data-flow
  // rename, renumber, retype, plus endpoint (source/target) name changes. The
  // helper regenerates threat.id via generateThreatIdPerInteraction and
  // refreshes every mirror, but never adds or removes a threat. Missing /
  // orphaned interactions (Class B — the SET of threats changed) are NOT
  // applied here; they surface via the Threat tab's sync banner so the user
  // decides whether to generate or remove.
  const { tables, updated } = interactionThreatSync.applyChangedReferences(
    perInteractionTables,
    syncStatus,
    graph,
  );
  if (updated === 0) return threats;

  return {
    ...threats,
    perInteractionTables: tables,
    lastModified: new Date().toISOString(),
  };
}