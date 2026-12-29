// ==================== OVERVIEW TYPES ====================
// Data structures for the Overview/General feature
// These define the shape of data this feature works with

import type { ComponentDeviation } from "shared/services/component-deviations";
import type {
  VerificationEntry,
  ItemDefinition,
  PhaseStatusMap,
  ProjectTags,
  RegulationPresetId,
  SourceBinding,
  WindowOfOpportunity,
} from "shared";

// ==================== OVERVIEW-SPECIFIC TYPES ====================
/**
 * Overview-specific aggregation for UI display
 * Transforms ValidationResult (errors[], warnings[]) into counts
 */

// ==================== PROJECT INFO ====================
export interface ProjectInfoData {
  name: string;
  description: string;
  version: string;
  responsible: string;
  created: string;
  lastModified: string;
  tags: ProjectTags;
  team: string[];
  isHighImpact: boolean; // Required field
  /**
   * Safety relevance. When true, the Hazard tab is shown directly after
   * Overview and before DFD (independent of Standard/Critical). Default: false.
   */
  safetyRelevant?: boolean;
  /**
   * Project-global Window of Opportunity (EN 50742 Approach A, Annex B, Table
   * B.3 — prEN 50742:2025 §3.3). Only meaningful when the project's regulation
   * tags resolve to the `en-50742-a` preset (regulationPresetFromTags); the
   * orchestrator threads this value onto
   * RiskConfiguration.windowOfOpportunity via threadWindowOfOpportunity() —
   * it is NOT a per-risk factor. Undefined until the analyst sets it.
   */
  windowOfOpportunity?: WindowOfOpportunity;
  /**
   * The language the threat texts are stored in (0.22 item 5a,
   * threat-text-language.md §3). Absent = not decided yet: the UI language
   * is used, and the first generation sets it. Never written as a default.
   */
  language?: "en" | "de";
}
export interface PhaseValidationInfo {
  errors: number;
  warnings: number;
}

// ==================== PROJECT SETTINGS ====================

/**
 * What a tag change would delete (app layer, rating-loss.ts): the ratings of
 * the risk factors the change switches off. The Overview asks before it
 * saves such a change (user 2026-11-21).
 */
export interface RatingLoss {
  /** The factors switched off that hold ratings (id, English name for the default). */
  factors: { id: string; name: string }[];
  /** Ratings deleted (before and after mitigation counted on their own). */
  ratings: number;
  /** Risks that lose a rating. */
  risks: number;
}

export interface ProjectSettingsData {
  strictMode: boolean;
  autoSave: boolean;
  autoSaveInterval?: number;
  /**
   * Project-wide regulation preset (single-select). Undefined → treated as the
   * default ("owasp"). Drives which likelihood factors the risk config uses;
   * see regulation-preset-service.applyRegulationPreset.
   */
  regulationPreset?: RegulationPresetId;
  /**
   * EL badges at the top right of boundaries and interfaces in the diagram
   * (0.20). Absent → on in EN 50742 projects, off otherwise (dfdBadgesShown);
   * the analyst's choice is stored as true / false.
   */
  dfdBadges?: boolean;
}

// ==================== PROJECT PROGRESS ====================

export interface ProjectProgressData {
  phaseStatus: PhaseStatusMap;
  /** Validation info per phase (optional) */
  validationInfo?: Record<number, PhaseValidationInfo>;
  /** The lines behind a phase's status, shown in the card tooltip (optional). */
  details?: Record<number, string[]>;
}

// ==================== PROJECT STATUS CONFIGURATION ====================

export const PROJECT_STATUS_CONFIG = {
  draft: {
    icon: "📝",
    color: "#6b7280",
    label: "Draft",
  },
  "in-progress": {
    icon: "🟡",
    color: "#f59e0b",
    label: "In Progress",
  },
  review: {
    icon: "👀",
    color: "#3b82f6",
    label: "Under Review",
  },
  complete: {
    icon: "✅",
    color: "#10b981",
    label: "Complete",
  },
} as const;

// ==================== ITEM DEFINITION: MODEL ITEMS ====================

/**
 * A model item a Definition section can link to (Phase 1 stage A, A-2):
 * DFD elements and flows, DFD pages (leveled DFD) and assets. Built by the app
 * layer — the overview feature imports no other feature.
 */
export interface ItemModelItem {
  id: string;
  kind: "element" | "flow" | "page" | "asset";
  /** e.g. "EE-1 Operator", "DF-3 push alarm", "Top level", "FU-001 Smoke detection" */
  label: string;
  /** Element type or asset group, for the picker. */
  detail?: string;
}

// ==================== METHODOLOGY SUMMARY ====================

/**
 * What the Methodology sub-tab shows (conformance plan Phase 1 stage A, A-4):
 * the methodology record of the app layer (buildMethodologyRecord, 0b),
 * reduced to values — read-only, the configuration stays in the Risk tab's
 * dialog (decision 2026-10-16). Values are the record's keys; the view labels
 * them with the report's methodology texts.
 */
export interface MethodologySummary {
  presetNameKey: string;
  /** The base method, then EN 50742 A if it adds AP and SRSL (shown joined with " + "). */
  basisNameKeys?: string[];
  impactScale: string;
  requiredImpactScale?: string;
  impactScaleConforms: boolean;
  impactCriteriaIds: string[];
  impactAggregation: string;
  likelihoodMethod: string;
  feasibilityMethod: string;
  likelihoodModel: string;
  treatmentOptions: string[];
  securityProperties: string[];
  /** Risk value from the matrix of Annex H.8 (iso-21434). */
  riskMatrix: boolean;
  /** "iso-21434 · risk-1+feasibility-1 · 3f2a…" (iso-21434) */
  calcStamps?: { risk: string; path: string };
  /** Threat catalogue version per method with generated threats, and the current one. */
  threatCatalog?: {
    current: number;
    stored: Partial<Record<"per-element" | "per-interaction", number>>;
  };
}

// ==================== VERIFICATION STATUS ====================

/**
 * Status of the TARA verification (ISO/SAE 21434 RQ-09-07, plan Phase 4,
 * decision 25), derived by the app layer; shown under iso-21434 only.
 */
export interface VerificationStatusView {
  kind: "verified" | "changed" | "reconfirm" | "outdated" | "failed" | "none";
  latest?: VerificationEntry;
  ageDays?: number;
  maxAgeDays: number;
}

// ==================== GENERAL TAB ====================
// Main data structure for the General/Overview tab

/**
 * One imported component as the Overview shows it (tab "Components", user
 * 2026-11-11): the component's overview at the imported commit, where it
 * comes from, its instances in this machine. Built by the app layer from
 * project.components — the Overview does not import the component feature.
 */
export interface ComponentOverviewItem {
  importId: string;
  name: string;
  version?: string;
  /** In the component's language — read-only, never translated. */
  description?: string;
  responsible?: string;
  tags?: ProjectTags;
  safetyRelevant?: boolean;
  /** Item Definition texts by section id (boundary, architecture, environment, constraints, functions). */
  sections: { id: string; text?: string; source?: string }[];
  functions: { name: string; description?: string; lifecyclePhases: string[] }[];
  /** The component's own source references (code repositories, pinned commits). */
  sourceBindings: { repoUrl: string; refType: string; refLabel: string; commit?: string }[];
  /** Where the component TARA comes from. */
  origin: {
    repoUrl?: string;
    sameRepo?: boolean;
    path?: string;
    branch?: string;
    tag?: string;
    commit?: string;
    unpinned?: boolean;
    importedAt: string;
    lastUpdateAt?: string;
  };
  /** An update (or a refresh of the stored state) can be started; absent = nothing to update. */
  update?: { refresh: boolean };
  /** The checked-out branch of the component's repository has a newer state — the import can follow it. */
  followBranch?: string;
  /** Is a newer state available? Absent = not checked. */
  drift?: { kind: "up_to_date" | "newer_available" | "diverged" | "unreachable"; text: string };
  /** Same likelihood method and intrinsic factor scales as this machine; absent = unknown. */
  methodologyMatches?: boolean;
  /** The import was taken before the overview crossed (no `about`). */
  aboutMissing?: boolean;
  /** What this TARA decided differently from the component — the list for its platform team (6a-3). */
  deviations: ComponentDeviation[];
  instances: {
    id: string;
    prefix: string;
    multiprocessTfId: string;
    quantity: number;
    assumptionsTotal: number;
    /** Decided assumptions (fulfilled, not fulfilled, not applicable). */
    assumptionsDecided: number;
    assumptionsNotFulfilled: number;
  }[];
}

export interface GeneralTabData {
  // Project info
  info: ProjectInfoData;

  // Settings
  settings: ProjectSettingsData;

  // Phase status
  phaseStatus: PhaseStatusMap;

  /**
   * Project-level source-repository references (Source Version Binding,
   * implementation plan §3.5) — "this TARA was performed against repo X,
   * release Y". An analysis/evidence reference, deliberately NOT implied to
   * apply to every element automatically; element-level bindings on
   * Function/Process/System Asset properties are a separate, non-inheriting
   * collection. Rendered as its own section in GeneralTab, directly below
   * Project Information (plan §4). Undefined/empty is the normal case — this is
   * an optional documentation reference, not a required field.
   */
  sourceBindings?: SourceBinding[];

  /**
   * Item Definition (ISO/SAE 21434 9.3; conformance plan Phase 1 stage A,
   * decision 24) — edited in the Definition sub-tab. Its "Purpose and
   * functions" text is info.description.
   */
  itemDefinition?: ItemDefinition;

}

/**
 * The phase progress as the app derives it (app/utils/phase-indicators.ts):
 * the status per phase — the DFD's from its current validation — and the
 * error / warning count per phase id.
 */
export interface PhaseIndicatorsView {
  status: PhaseStatusMap;
  counts: Record<number, PhaseValidationInfo>;
  /** Why a phase is not complete — translated lines for the card tooltip. */
  details?: Record<number, string[]>;
}