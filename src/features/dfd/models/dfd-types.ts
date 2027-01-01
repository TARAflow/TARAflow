// ==================== DFD TYPES ====================
// Single Responsibility: type definitions for DFD-related data structures
//
// Types moved to dedicated files (backwards-compatible re-exports remain):
//   DFDElementType, SecurityLevel, TrustLevel → dfd-element-types.ts
//   AssetProperties, ElementRelation, DFDAsset → asset-types.ts

import type { A2AOp } from "shared";
import type { ControlInstance, PhaseStatusMap } from "shared";
import type {
  ProcessProperties,
  MultiprocessProperties,
  ExternalEntityProperties,
  DataStoreProperties,
  DataFlowProperties,
  InterfaceProperties,
  TrustBoundaryProperties,
  PhysicalBoundaryProperties,
  ChipBoundaryProperties,
} from "./element-properties";

import type { DFDGraph } from "./dfd-graph-types";
import type { DFDElementType } from "./dfd-element-types";
import type { DFDAsset } from "./dfd-asset-types";
import {
  AssetGroup,
  A2ARelationType,
  AnyAssetRelationType,
  DataAssetRelationType,
  FunctionAssetRelationType,
  ProcessAssetRelationType,
  SystemAssetRelationType,
  InfraAssetRelationType,
  PhysicalAssetRelationType,
  ServiceAssetRelationType,
  HumanAssetRelationType,
} from "shared";

import type { ExposureLevel } from "./element-shared-types";

import type {
  SensorProperties,
  ActuatorProperties,
} from "./transducer-properties";

// ==================== DFD ELEMENT TYPES ====================
// Re-exported from dfd-element-types.ts for backwards compatibility

export type {
  DFDElementType,
  SecurityLevel,
  TrustLevel,
} from "./dfd-element-types";

// ==================== ASSET RELATIONS ====================
// All asset relation types live in asset-relation-types.ts
// Re-exported here for convenient imports throughout the project

export type {
  // Core
  AssetRelation,
  IsAnRelation,

  // Data
  DataAssetRelation,
  DataAssetInteractionRelation,

  // Function (new)
  FunctionAssetRelation,
  FunctionAssetInteractionRelation,

  // Process
  ProcessAssetRelation,
  ProcessAssetInteractionRelation,

  // System
  SystemAssetRelation,
  SystemUsesRelation,
  SystemUsesQualifier,
  SystemOtherRelation,

  // Infrastructure
  InfraAssetRelation,
  InfraAccessesRelation,
  InfraAccessesQualifier,
  InfraOtherRelation,

  // Physical (new)
  PhysicalAssetRelation,
  PhysicalAccessesRelation,
  PhysicalContactQualifier,
  PhysicalOtherRelation,

  // Service (new)
  ServiceAssetRelation,
  ServiceUsesRelation,
  ServiceUsesQualifier,
  ServiceOtherRelation,

  // Human
  HumanAssetRelation,
  HumanAssetInteractionRelation,

  // Asset-to-Asset relations (Layer 2)
  AssetToAssetRelation,
} from "./asset-relation-types";

export {
  // Existing guards
  isIsAnRelation,
  isDataRelation,
  isSystemUsesRelation,
  isInfraAccessesRelation,
  hasQualifier,
  hasIsAnConflict,
  // New guards
  isFunctionRelation,
  isPhysicalRelation,
  isPhysicalAccessesRelation,
  isServiceRelation,
  isServiceUsesRelation,
} from "./asset-relation-types";

// ==================== BASE ENTITY ====================

/**
 * Shared base for DFDElement and DFDConnection.
 *
 * name:
 * - Elements:    own name       e.g. "Monitor Process", "Control System"
 * - Connections: action text    e.g. "send cmd", "request status"
 *   (In DrawIO, connection.label is mapped to name on import)
 */
export interface DFDBaseEntity {
  id: string;
  displayId: string;
  name: string;
  description?: string;
}

// ==================== DFD ELEMENT ====================

export interface DFDElement extends DFDBaseEntity {
  type: DFDElementType;
  position: { x: number; y: number };
  size: { width: number; height: number };

  /**
   * Asset relations (Element → Assets)
   * Type-safe via discriminated union from asset-relation-types.ts
   */
  assetRelations?: import("./asset-relation-types").AssetRelation[];

  /** Element-specific properties (type depends on element.type) */
  properties:
    | ProcessProperties
    | MultiprocessProperties
    | ExternalEntityProperties
    | DataStoreProperties
    | InterfaceProperties
    | TrustBoundaryProperties
    | PhysicalBoundaryProperties
    | ChipBoundaryProperties
    | SensorProperties
    | ActuatorProperties;
}

// ==================== DFD CONNECTION ====================

export interface DFDConnection extends DFDBaseEntity {
  from: string;
  to: string;

  // Visual layout (from draw.io)
  waypoints?: Array<{ x: number; y: number }>;
  sourcePoint?: { x: number; y: number };
  targetPoint?: { x: number; y: number };
  offset?: { x: number; y: number };
  /**
   * draw.io anchors (style exitX/exitY, entryX/entryY): where the flow leaves
   * its source and enters its target, as fractions of the shape's width and
   * height. Absent = the shape's centre. Re-read from the XML on every parse.
   */
  exitX?: number;
  exitY?: number;
  entryX?: number;
  entryY?: number;
  curved?: boolean;
  /**
   * The flow is drawn as a straight line (draw.io style without an
   * `edgeStyle`, or `edgeStyle=none`). Without it the geometry assumes an
   * orthogonal route (one of the two L-paths) — also for records saved
   * before this field existed. Re-read from the XML on every parse.
   */
  straight?: boolean;
  arrow?: {
    start?: string;
    end?: string;
    bidirectional?: boolean;
  };

  /**
   * Connector kind. Absent or "DataFlow" = information flow.
   * "PhysicalChannel" = physical coupling (stimulus / actuation).
   */
  connectionType?: "DataFlow";

  /**
   * Asset relations (DataFlow → Assets)
   * DataFlow allows: transports (Data), invokes (Process/Function), uses (System/Service)
   */
  assetRelations?: import("./asset-relation-types").AssetRelation[];

  /** Connection-specific properties (shape depends on connectionType). */
  properties?: DataFlowProperties;
}

// ==================== DFD VALIDATION ====================
//
// Every validator pushes a ValidationFinding instead of an ad-hoc encoded
// string. `params` is passed 1:1 as i18next interpolation values for `key` —
// no positional parsing, no parts.length branching in the notification panel.
//
// Two param keys carry identifiers that need a *second* i18n lookup, because
// they're names of things (an element type, a field) rather than plain text:
//   - params.type / params.elementType / params.targetType
//       → resolved against `dfdValidation.elementTypes.*`
//   - params.field (always paired with params.elementType in the same finding)
//       → resolved against `tabs.dfd.element_description.<ns>.fields.<field>.label`
// This resolution happens generically in the notification panel (two small
// helper functions), based on the param *name*, not on message shape.
// All other params are interpolated as plain values.
export interface ValidationFinding {
  /** i18next key, e.g. ValidationMessages.DF_DEPRECATED_VERB */
  key: string;
  /** Rendered as a clickable Chip in the notification panel. Purely cosmetic — NOT used for selection. */
  displayId?: string;
  /** Internal DFDElement/DFDConnection/DFDAsset id — used for cell selection on click. */
  elementId?: string;
  /** Passed 1:1 as i18next interpolation params for `key`. */
  params?: Record<string, string | number | string[]>;
}
export interface DFDValidation {
  isComplete: boolean;
  errors: ValidationFinding[];
  warnings: ValidationFinding[];
  /** Notes without action pressure (leveled DFDs, §7); absent = none. */
  infos?: ValidationFinding[];
  lastValidated: string;
}

// ==================== DFD STATS ====================

export interface DFDStats {
  totalElements: number;
  externalEntities: number;
  processes: number;
  multiprocesses: number;
  dataStores: number;
  dataFlows: number;
  trustBoundaries: number;
  chipBoundaries: number;
  physicalBoundaries: number;
  interfaces: number;
  sensors: number;
  actuators: number;

  /** Number of unique assets in the project */
  assets: number;

  /**
   * Asset distribution per group (all 8 groups).
   * Vertical hierarchy: data / function / system / infrastructure
   * Orthogonal:         process / physical / service / human
   */
  assetsByGroup?: {
    data: number;
    function: number;
    system: number;
    infrastructure: number;
    process: number;
    physical: number;
    service: number;
    human: number;
  };

  // Description completion stats
  describedElements: number;
  describedAssets: number;
  describedConnections: number;

  /** Elements without an asset relation (for completeness display) */
  elementsWithoutAssets?: number;
}

// ==================== DFD AUTO-NUMBERING CONFIG ====================

export type DFDSortStrategy = "top-down" | "left-right" | "diagonal";

export interface DFDAutoNumberingConfig {
  /**
   * Sorting strategy for numbering order.
   *  top-down:   top wins, left as tiebreaker
   *  left-right: left wins, top as tiebreaker
   *  diagonal:   weightX*x + weightY*y — weighted, default 0.8x + 1.0y
   */
  sortStrategy: DFDSortStrategy;
  /** Tolerance (px) within which two elements are treated as aligned. Default: 50 */
  tolerance: number;
  /** X weight for diagonal scoring (default: 0.8). Only used in diagonal mode. */
  weightX?: number;
  /** Y weight for diagonal scoring (default: 1.0). Only used in diagonal mode. */
  weightY?: number;
}

export const DEFAULT_AUTONUMBERING_CONFIG: DFDAutoNumberingConfig = {
  sortStrategy: "diagonal",
  tolerance: 50,
  weightX: 0.8,
  weightY: 1.0,
};

// ==================== DFD DATA ====================

export interface DFDData {
  xml?: string;
  elements: DFDElement[];
  connections: DFDConnection[];
  assets: DFDAsset[];
  validation?: DFDValidation;
  stats?: DFDStats;
  lastModified?: string;
  thumbnail?: string;
  graph?: DFDGraph;
  /** Auto-numbering configuration — persisted per project */
  autoNumberingConfig?: DFDAutoNumberingConfig;
  /**
   * Pages of a leveled DFD with their identity links
   * (leveled-dfd-multi-diagram-design.md §5.2, §5.3). Absent = classic
   * single-page project. Optional and additive; schema 9 is the version
   * fence for multi-page files (§11.2).
   */
  pages?: DFDPage[];
}

/**
 * One draw.io page of a leveled DFD. Lives in the JSON, not on <diagram>:
 * draw.io does not guarantee to keep unknown <diagram> attributes, and the
 * XML stays plain draw.io.
 */
export interface DFDPage {
  /** draw.io <diagram id> */
  pageId: string;
  /** Display name; the <diagram name> in the XML is authoritative. */
  name: string;
  /** tfId of the multiprocess this page details; absent = root page. */
  decomposes?: string;
  /** Sibling order for navigation and numbering. */
  order: number;
  /**
   * Identity links of the cells on this page (lazy identity, §5.2). Only
   * cells whose identity differs from their own cell id are listed; every
   * other cell is a definition with tfId = cell id.
   */
  links?: DFDCellLink[];
  /**
   * Leveled DFD (§12.1, D18): SVG thumbnail of this page (data URL). The
   * root page's is mirrored in dfd.thumbnail for readers that know only it.
   */
  thumbnail?: string;
}

/** Links one draw.io cell of a page to a logical element / flow. */
export interface DFDCellLink {
  /** draw.io cell id, unique within its page only */
  cellId: string;
  /** Logical identity the cell shows */
  tfId: string;
  /** "ref" = context copy; "definition" = home of a tfId ≠ cell id (moved / adopted) */
  role: "definition" | "ref";
  /**
   * Leveled DFD 5h: a context copy the analyst inserted by hand ("Insert as
   * context…"). A pure context page never removes it automatically, also
   * when it is not part of the multiprocess's flow context.
   */
  manual?: boolean;
  /**
   * Component import (multi-project TARA, I4): a copy that belongs to its
   * definition — a component's shell boundary around the imported
   * multiprocess on the parent page. Higher than its definition by design
   * (no BAL_HOME_NOT_HIGHEST); removed automatically once its definition is
   * gone (the component's page deleted), never left behind dangling.
   */
  attached?: boolean;
}

// ==================== DFD EXPORT/IMPORT ====================

export interface DFDExportData {
  /** "1.0" single-page; "1.1" adds `pages` for leveled DFDs. */
  version: string;
  projectName: string;
  exportDate: string;
  xml: string;
  elements: DFDElement[];
  assets: DFDAsset[];
  connections: DFDConnection[];
  /**
   * Page tree of a leveled DFD (dfd.pages, version 1.1). Without it a
   * multi-page XML cannot be imported: its pages would not be adopted.
   */
  pages?: DFDPage[];
}

// ==================== DFD PROJECT INTERFACE ====================

export interface DFDProjectData {
  id: string;
  name: string;
  dfd: DFDData | null;
  /**
   * Canonical asset registry (id + name) from the feature store, used to
   * validate DFD asset relations against the single source of truth rather
   * than the dfd.assets mirror (which can lag). Optional: absent → validation
   * falls back to the mirror.
   */
  knownAssets?: readonly { id: string; name: string; assetGroup?: import("shared").AssetGroup }[];
  phaseStatus: PhaseStatusMap;
  settings: {
    autoSave: boolean;
    autoSaveInterval?: number;
    /** EL badges in the diagram (0.20) — absent = on in EN 50742 projects (dfdBadgesShown). */
    dfdBadges?: boolean;
  };
  /** The project follows EN 50742 (its tags) — asks for the safety zone (O18). */
  en50742?: boolean;
  /**
   * D10 (a), supplied by the app from the threat catalogue: the gap threats
   * a decomposed multiprocess's own settings would raise if it were
   * analysed. Absent → no such notice.
   */
  decomposedWeakness?: DecomposedWeaknessCheck;
  lastModified: string;
}

/** A gap (element) threat template as the D10 (a) notice names it — its title is translated at display time. */
export interface WeaknessTemplateRef {
  domain: string;
  id: string;
}

/**
 * D10 (a): the gap threat templates an element's settings match by facts
 * alone, read with the given context. Empty = none.
 */
export type DecomposedWeaknessCheck = (
  element: import("shared").VisibilityElement,
  context: import("shared").VisibilityContext,
) => WeaknessTemplateRef[];

// ==================== DFD UPDATE RESULT ====================

/**
 * Multi-project TARA (design v3 §5): what the DFD hands to the app when the
 * analyst imports a component TARA — the diagram as it is in the editor now
 * and the page shown (the multiprocess goes there).
 */
export interface ComponentInsertContext {
  xml: string;
  pages: DFDPage[];
  /** draw.io page id of the page shown; "" when unknown (first page). */
  pageId: string;
  elements: DFDElement[];
  connections: DFDConnection[];
  /** The DFD asset mirror (patch 13). */
  assets: DFDAsset[];
}

/** The DFD after the import — complete arrays, loaded into draw.io and saved as they are. */
export interface ComponentInsertOutcome {
  xml: string;
  pages: DFDPage[];
  elements: DFDElement[];
  connections: DFDConnection[];
  assets: DFDAsset[];
}

/** What the details panel shows about an imported multiprocess (multi-project TARA). */
export interface ComponentMultiprocessInfo {
  /** Component name. */
  name: string;
  /** Where it comes from, e.g. "tag sd/v1 · commit 01234567" or "unpinned". */
  source: string;
  /** Instance prefix, e.g. "SD1". */
  prefix: string;
  /** Identical units this instance stands for (same context, I5); 1 = one. */
  quantity?: number;
  /** Sets the quantity (≥ 1); absent = read-only. */
  onSetQuantity?: (quantity: number) => void;
  /** Instances of the same import whose ratings can be copied here (I5). */
  copySources?: { id: string; label: string }[];
  /** Copies the ratings of a source instance once (no live coupling). */
  onCopyRatings?: (sourceId: string, options: ComponentCopyOptions) => void;
  /** Further component content for the details panel (e.g. the AoU checklist, filled by the app). */
  renderExtra?: () => import("react").ReactNode;
  /** Opens the component TARA as a further project; absent = not available. */
  onOpen?: () => void;
  /**
   * Is a newer state of the component available (phase 5a, read-only)? The
   * status in words; absent = not checked (e.g. outside Electron).
   */
  drift?: { kind: "up_to_date" | "newer_available" | "diverged" | "unreachable"; text: string };
  /** A check is running. */
  driftChecking?: boolean;
  /** Check again; fetch = `git fetch` first (network, on request only). */
  onCheckDrift?: (fetch: boolean) => void;
  /** An unpinned import is read from its file: there is nothing to fetch — no "Fetch and check". */
  fetchNotApplicable?: boolean;
  /**
   * Update to the newer state (phase 5c-2): a runner like the import's — the
   * DFD tab commits its outcome and loads it into draw.io, so the update
   * reaches the editor the same single way. Absent = no newer state.
   */
  updateRunner?: ComponentImportRunner;
  /**
   * The update reads the imported commit again: only this TARAflow reads it
   * differently (builder changed) — the button says "Refresh stored state…".
   */
  updateIsRefresh?: boolean;
  /** "Discard update" while not saved: the project as before, through the same runner path. */
  discardRunner?: ComponentImportRunner;
  /**
   * "Change prefix…" (0.20 manual test E3): why a prefix cannot be taken (in
   * the UI language, undefined = fine), and the runner that inserts the
   * instance again with it. Absent = not available.
   */
  renamePrefix?: { check: (prefix: string) => string | undefined; runnerFor: (prefix: string) => ComponentImportRunner };
  /** Assumptions of use still open in this instance — counted on the tab "Component". */
  openAssumptions?: number;
  /** Decisions to review after an update (derived), each with its confirm action. */
  reviews?: { key: string; text: string; onConfirm: () => void }[];
}

/** What "copy ratings from another instance" takes over (I5). */
export interface ComponentCopyOptions {
  /** Likelihood factors (context, prefill overrides), relevance overrides, windows of opportunity. */
  decisions: boolean;
  /** Impact of the instance assets (and the risks' impact factors). */
  assetImpact: boolean;
  /** "fill": only what is not rated here yet; "overwrite": the source's values replace these. */
  mode: "fill" | "overwrite";
}

/** The app's import flow (dialog etc.); null = cancelled. */
export type ComponentImportRunner = (
  context: ComponentInsertContext,
) => Promise<ComponentInsertOutcome | null>;

export interface DFDUpdateResult {
  dfd: DFDData;
  phaseStatus: PhaseStatusMap;
  lastModified: string;
  /**
   * Assets the user deleted in the DFD tab since the last emitted update. The
   * DFD itself already lacks them; the app layer removes them from every OTHER
   * store (asset store, hazards, risks) — the asset store never drops records
   * as a side effect of a mirror diff, so the deletion has to be explicit.
   */
  deletedAssetIds?: string[];
  /**
   * Asset-to-asset relation operations (relation dialog, DFD import) since
   * the last emitted update. The app layer applies them to the canonical
   * list assets.relations through the relations service (AR-5); the
   * dfd.assets mirror is only a projection of that list.
   */
  a2aOps?: A2AOp[];
}

// ==================== DFD VIEW MODE ====================

/** draw.io diagram, description list, asset graph (D2). */
export type DFDViewMode = "draw" | "describe" | "graph";

// ==================== RE-EXPORTS ====================

export { DFD_ELEMENT_CONFIG } from "./dfd-constants";

export {
  type DocLanguage,
  getSecurityLevelText,
  getTrustLevelText,
  getDFDElementTypeText,
  getDFDElementTypePluralText,
} from "./dfd-formatters";