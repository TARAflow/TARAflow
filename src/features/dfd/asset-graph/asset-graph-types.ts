// features/dfd/asset-graph/asset-graph-types.ts
//
// Input and output of the asset graph preparation (AR-11). The preparation is
// a pure function; rendering (D3) only draws what it returns.

import type { A2ARelation, AssetGroup, HazardItem, HazardRelation } from "shared";

// ==================== INPUT ====================

/** The asset fields the graph needs (feature store or DFD mirror). */
export interface GraphAssetInput {
  readonly id: string;
  readonly displayId?: string;
  readonly name?: string;
  readonly assetGroup: AssetGroup | string;
  /** The SF-ID of a safety function (FunctionAsset.externalRefs, S3) — its marker's tooltip. */
  readonly properties?: { readonly externalRefs?: readonly { readonly id?: string }[] };
}

/** A DFD element or data flow with its element-to-asset relations. */
export interface GraphElementInput {
  readonly id: string;
  readonly displayId?: string;
  readonly name?: string;
  /** DFD element type; "DataFlow" for connections. */
  readonly type: string;
  readonly assetRelations?: readonly {
    readonly assetId: string;
    readonly relationType: string;
  }[];
}

export interface AssetGraphSource {
  readonly assets: readonly GraphAssetInput[];
  /** Canonical asset-to-asset edges (assets.relations). */
  readonly relations: readonly A2ARelation[];
  /** DFD elements and data flows (element anchors, FR-V6). */
  readonly elements: readonly GraphElementInput[];
  /**
   * Hazard Items and their edges (FR-V11, read-only), from the project's
   * hazard data — passed by the app layer. Absent: the graph shows no hazards
   * and behaves as before.
   */
  readonly hazards?: AssetGraphHazards;
}

/**
 * The canonical asset registry (assets.assets, assets.relations), passed by
 * the app layer: it also holds the manual assets the dfd.assets mirror lacks.
 */
export interface AssetGraphRegistry {
  readonly assets: readonly GraphAssetInput[];
  readonly relations: readonly A2ARelation[];
}

export interface AssetGraphHazards {
  readonly items: readonly HazardItem[];
  readonly relations: readonly HazardRelation[];
}

/**
 * Writing a barrier from the asset graph (barrier design step 2, 0.21): the
 * app layer adds / removes the `mitigates` edge in the hazard data — the DFD
 * feature never imports the hazards feature. Absent: hazards stay read-only.
 */
export interface AssetGraphHazardLinking {
  addMitigates(assetId: string, hazardId: string): void;
  removeMitigates(assetId: string, hazardId: string): void;
}

export type AssetGraphViewKind = "layers" | "focus";

export interface AssetGraphOptions {
  readonly view: AssetGraphViewKind;
  /** Visible layers (asset groups). */
  readonly layers: readonly AssetGroup[];
  /** Focus view: the asset — or the hazard, "hz:" + id — in the centre. */
  readonly focusAssetId?: string | null;
  /** Focus view: hops in both directions (default 1). */
  readonly depth?: number;
  /** Relation types to show; null/undefined = all (FR-V10). */
  readonly relationTypes?: readonly string[] | null;
  /** Element anchors (FR-V6). */
  readonly showAnchors?: boolean;
  /**
   * Hazard Items and their edges (FR-V11); in the focus view hazards are
   * neighbours (FR-V11b). A hazard as the focus shows them regardless.
   */
  readonly showHazards?: boolean;
}

// ==================== OUTPUT ====================

export interface AssetGraphAssetNode {
  readonly kind: "asset";
  readonly id: string;
  readonly displayId: string;
  readonly name: string;
  readonly group: AssetGroup | string;
  /** Hops from the focus asset (focus view only; 0 = the focus asset). */
  readonly distance?: number;
}

export interface AssetGraphAnchorNode {
  readonly kind: "anchor";
  /** "el:" + element id — never collides with an asset id. */
  readonly id: string;
  readonly elementId: string;
  readonly elementType: string;
  readonly displayId: string;
  readonly name: string;
}

/** A Hazard Item (FR-V11) — read-only, edited in the Hazard tab (G2). */
export interface AssetGraphHazardNode {
  readonly kind: "hazard";
  /** "hz:" + hazard item id — never collides with an asset or anchor id. */
  readonly id: string;
  readonly hazardId: string;
  /** `externalRef`, else the label (FR-V11). */
  readonly displayId: string;
  readonly name: string;
  /** Worst severity of its endangers edges ("" without one) and its rank 0–4. */
  readonly severity: string;
  readonly severityRank: number;
  /** False: no edge to an existing asset (FR-V11e, "not linked"). */
  readonly linked: boolean;
  /** Hops from the focus (focus view only). */
  readonly distance?: number;
}

export type AssetGraphNode =
  | AssetGraphAssetNode
  | AssetGraphAnchorNode
  | AssetGraphHazardNode;

export interface AssetGraphEdge {
  /** A2A: the relation id; anchor and hazard edges: derived, stable. */
  readonly id: string;
  /**
   * Solid (A2A) vs dashed (element → asset) — UX-3. Hazard edges (FR-V11a):
   * asset → hazard (`contributes_to`), hazard → protection target
   * (`endangers`), barrier → hazard (`mitigates`, 0.21 — bar marker ⊣);
   * relationType is the same word.
   */
  readonly kind: "a2a" | "anchor" | "contributes_to" | "endangers" | "mitigates";
  readonly source: string;
  readonly target: string;
  readonly relationType: string;
  readonly stepOrder?: number;
  /** contributes_to: direct / indirect (stroke width). */
  readonly relevance?: string;
  /** endangers: the severity, legacy values normalised (edge label). */
  readonly severity?: string;
  /** mitigates: preventive / mitigative, when given (tooltip). */
  readonly role?: string;
}

/** Edges to assets in hidden layers, as a counter at the node (FR-V4). */
export interface AssetGraphStub {
  readonly layer: AssetGroup | string;
  readonly count: number;
}

/** What the context bar reports (FR-V14, UX-6). */
export interface AssetGraphCounts {
  readonly assetsTotal: number;
  readonly assetsVisible: number;
  /** Assets not shown because their layer is hidden. */
  readonly assetsInHiddenLayers: number;
  /** Assets in visible layers but beyond the focus depth. */
  readonly assetsOutsideFocus: number;
  /** A2A edges between visible assets that the type filter hides. */
  readonly edgesHiddenByFilter: number;
  readonly edgesVisible: number;
  readonly anchorsVisible: number;
  /** Hazard Items in the source / drawn (FR-V11c). */
  readonly hazardsTotal: number;
  readonly hazardsVisible: number;
}

export interface AssetGraph {
  readonly nodes: readonly AssetGraphNode[];
  readonly edges: readonly AssetGraphEdge[];
  /** Per visible asset or hazard node id, sorted by layer. */
  readonly stubs: Readonly<Record<string, readonly AssetGraphStub[]>>;
  readonly counts: AssetGraphCounts;
  /** Focus view with an id that is not (or no longer) an asset. */
  readonly focusMissing: boolean;
}
