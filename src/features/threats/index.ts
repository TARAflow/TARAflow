// ==================== TYPES ====================
export type {
  StrideMethod,
  ThreatProjectData,
  ThreatData,
  ThreatUpdateResult,
  Threat,
  ThreatTable,
  ThreatConfiguration,
  ThreatSyncStatus,
  ThreatSyncResult,
  MitigationEntry,
  MitigationPropertyEffect,
  ProjectMitigation,
  ThreatRiskAttachment,
  ThreatCatalogStamp,
} from "./models/threat-types";

export type {
  InteractionContext,
  InteractionDirection,
} from "./models/per-interaction-types";


// ==================== COMPONENTS ====================
export { ThreatsTab } from "./components/threats-tab";
export { ThreatConfigDialog } from "./components/shared/threat-config-dialog";

// Shared Components
export { ThreatToolbar } from "./components/shared/threat-toolbar";
export { ThreatFilters } from "./components/shared/threat-filters";
export { ThreatSyncBanner } from "./components/shared/threat-sync-banner";

// Per-Element Components
export { ElementThreatsView } from "./components/per-element/element-threats-view";
export { ElementThreatTable } from "./components/per-element/element-threat-table";

// Per-Interaction Components
export { InteractionThreatsView } from "./components/per-interaction/interaction-threats-view";
export { InteractionThreatTable } from "./components/per-interaction/interaction-threat-table";

// ==================== HOOKS ====================
export { useThreatFilters } from "./hooks/shared/use-threat-filters";
export { useThreatValidation } from "./hooks/shared/use-threat-validation";
export { useElementThreats } from "./hooks/per-element/use-element-threats";
export { useInteractionThreats } from "./hooks/per-interaction/use-interaction-threats";

// Hook Types
export type { UseThreatFiltersResult } from "./hooks/shared/use-threat-filters";

export type { ValidationResult } from "./hooks/shared/use-threat-validation";

export type {
  UseElementThreatsResult,
  UseElementThreatsOptions,
} from "./hooks/per-element/use-element-threats";

export type {
  UseInteractionThreatsResult,
  UseInteractionThreatsOptions,
} from "./hooks/per-interaction/use-interaction-threats";

// ==================== SERVICES ====================
// Base Service Types
export type {
  ThreatService,
  GenerationResult,
  ValidationResult as ServiceValidationResult,
  StatisticsResult,
} from "./services/threat-service";

// Per-Element Service
export { elementThreatService } from "./services/per-element/element-threat-service";
export { syncPerElementThreatsForGraph } from "./services/per-element/apply-dfd-change-sync";

// Per-Interaction Service
export { interactionThreatService } from "./services/per-interaction/interaction-threat-service";

// ==================== UTILITIES ====================
export {
  createDefaultThreatData,
  createEmptyThreat,
  getActiveThreatTables,
  isInterfaceTable,
  isInterfaceThreat,
} from "./models/threat-types";

// 0.22 item 6 (D1): the further gap causes as text in a language
export { furtherCauseTexts } from "./services/threat-catalog-service";

export {
  canonicalCatalogueText,
  detectThreatTextSources,
  templateRefCandidates,
  catalogueTextsIn,
  displayCatalogueText,
  genericStrideOf,
  textSourceOf,
  type ThreatTextSource,
} from "./services/threat-text-source";
export {
  resolveMitigationDrafts,
  resolveVerificationDrafts,
  getAllMitigations,
  getAllVerifications,
  selectCategoryControls,
  selectCategoryVerifications,
  getProjectMitigations,
  gapFactTemplateRefs,
} from "./services/threat-catalog-service";
export {
  addProjectMitigation,
  updateProjectMitigation,
  removeProjectMitigation,
  nextProjectMitigationId,
  isProjectMitigationId,
} from "./services/project-mitigations";
export type { ProjectMitigationInput } from "./services/project-mitigations";
// Dismissed proposals (dismissal design D-M1 … D-M7)
export { canDismiss, dismissProposal, restoreProposal } from "./services/proposal-dismissal";

export { syncThreatsWithGraph } from "./services/sync-threats-with-graph";
export { threatPhaseStatus } from "./services/threat-phase-status";
export {
  projectGenerationDrift,
  driftCount,
  NO_DRIFT,
} from "./services/threat-generation-drift";
export type { GenerationDrift } from "./services/threat-generation-drift";
export {
  THREAT_CATALOG_VERSION,
  isCatalogOutdated,
  outdatedCatalog,
} from "./services/threat-catalog-version";

export { formatDataFlowDisplay } from "./models/per-interaction-types";