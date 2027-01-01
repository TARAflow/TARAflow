// ==================== SHARED INDEX ====================
// Public API of the shared module
// Only export what should be used by app and features

// ==================== TYPES ====================
export type {
  MitigationPropertyRole,
  PhaseStatus,
  ProjectStatus,
  StrideMethod,
  StrideCategory,
  PhaseStatusMap,
  PhaseDefinition,
  ValidationResult,
} from "./models/common-types";

export {
  PHASES,
  PHASE_STATUS_CONFIG,
  PHASE_STATUS_KEY,
  STRIDE_COLORS,
} from "./models/common-types";

export type {
  ProjectData,
  FeatureTabProps,
  ProjectActions,
  ExportService,
  StorageService,
} from "./models/feature-interfaces";

// DFD
export type {
  LinkedDFDElement,
  DataFlowReference,
  SafetySeverityRef,
  SafetyAnnotationRef,
  DFDProcessRef,
  DFDReference,
  // Graph reference — full analysis graph snapshot consumed by threat
  // generators, risk analysis, and audit features.
  // Moved here from features/threats/models/threat-types so that
  // dfd-graph-builder.ts and to-reference-graph.ts can import without
  // creating a circular dependency back into the threat feature.
  DFDElementReference,
  DFDConnectionReference,
  DFDAssetReference,
  DataFlowAnalysisReference,
  TrustBoundaryAnalysisReference,
  DFDGraphReference,
} from "./models/dfd-reference-types";
export {
  hasDFDSafetyAnnotations,
  toGraphReference,
} from "./models/dfd-reference-types";

// Calculation stamp (ISO/SAE 21434 conformance plan 0c)
export type { CalcStamp } from "./models/calc-stamp";
export type { ThreatCatalogStamp } from "./models/threat-catalog-stamp";
// Field purpose register (model field purpose design, phase 1)
export { FIELD_PURPOSE_REGISTER, REGISTERED_ELEMENT_TYPES } from "./models/field-purpose-register";
export type { FieldPurpose, RegisteredInterface } from "./models/field-purpose-register";
export { UNSTAMPED_CATALOG_VERSION, storedCatalogVersion } from "./models/threat-catalog-stamp";

// CIANAAA
export type {
  CIANAAALevel,
  SecurityGoalType,
  SecurityGoalReference,
} from "./models/cianaaa-reference-types";
export { CIANAAA_TO_STRIDE } from "./models/cianaaa-reference-types";
export {
  FEASIBILITY_BAND_MINIMA,
  feasibilityBandFor,
  feasibilityLevelToRiskScale,
  LEGACY_LEVEL_TO_RISK_SCALE,
} from "./models/attack-feasibility-bands";
export type {
  FeasibilityBandLevel,
  RiskScaleLevels,
} from "./models/attack-feasibility-bands";

// Asset
export type {
  AssetImpactRatingRef,
  AssetReference,
  AssetDataReference,
} from "./models/asset-reference-types";
export {
  hasSafetyData,
  getWorstCriterionValue,
  normaliseImpactValue,
} from "./models/asset-reference-types";

// Threat
export type {
  ThreatRelevanceRef,
  DismissedMarker,
  MitigationDraftRef,
  ThreatReference,
  ThreatGoalLink,
} from "./models/threat-reference-types";
export { RELEVANCE_COLORS } from "./models/threat-reference-types";
export {
  ATTACK_VECTORS,
  ATTACK_VECTOR_ALIASES,
  parseAttackVector,
} from "./models/attack-vector";
export type { AttackVector } from "./models/attack-vector";

export type { ControlInstance } from "./models/control-instance";

export type { AttackTreeLikelihoodReference } from "./models/attacktree-reference-types";

export {
  DEFAULT_REGULATION_PRESET,
  REGULATION_PRESETS,
  REGULATION_PRESET_IDS,
  WINDOW_OF_OPPORTUNITY_OPTIONS,
  WINDOW_OF_OPPORTUNITY_MULTIPLIERS,
  getRegulationPreset,
  getDisabledThreatGenerators,
  hasEn50742Overlay,
  EN50742_OVERLAY_FACTOR_IDS,
  isThreatGeneratorEnabled,
  getRequiredImpactScale,
  type RegulationPreset,
  type RequiredImpactScale,
  type RegulationPresetId,
  type LikelihoodMethod,
  type ImpactAggregation,
  type WindowOfOpportunity,
} from "./models/regulation-preset";

export type {
  CredentialRef,
  DriftStatus,
  DriftEvent,
  LocalCheckoutHint,
  SourceBinding,
  SourceRefType,
} from "./models/source-binding-types";

// ==================== CYBERSECURITY CONCEPT (ISO/SAE 21434 9.4) ====================
export {
  addClaim,
  addGoal,
  claimsOfRisk,
  claimsOfRequirements,
  linkClaimRequirements,
  newSupportingClaim,
  RISK_CLAIM_KINDS,
  unlinkClaimRequirements,
  emptyCybersecurityConcept,
  goalsOfRisk,
  linkClaim,
  linkGoal,
  mergeClaims,
  mergeGoals,
  newClaim,
  newGoal,
  nextConceptDisplayId,
  removeClaim,
  removeGoal,
  unlinkClaim,
  unlinkGoal,
  updateClaim,
  updateGoal,
  VERIFICATION_HASH_VERSION,
  type AssetPropertyRef,
  type Cal,
  type ClaimKind,
  type CybersecurityClaim,
  type CybersecurityConcept,
  type CybersecurityGoal,
  type VerificationEntry,
  type VerificationResult,
  type VerificationScope,
} from "./models/cybersecurity-concept-types";

// ==================== ITEM DEFINITION (ISO/SAE 21434 9.3) ====================
export {
  ITEM_SECTION_IDS,
  LIFECYCLE_PHASES,
  emptyItemDefinition,
  newAssumption,
  nextAssumptionDisplayId,
  issuedAssumptionNumber,
  withAssumptions,
  type Assumption,
  type AssumptionStatus,
  type ItemDefinition,
  type ItemFunction,
  type ItemSection,
  type ItemSectionId,
  type LifecyclePhase,
  type SourceRef,
} from "./models/item-definition-types";

// ==================== REQUIREMENT MATRIX DATA (schema 13) ====================
export {
  FOUNDATIONAL_REQUIREMENTS,
  complianceComponentOf,
  familyHasComponent,
  familyCompliance,
  withComplianceComponent,
  withComplianceStatement,
  withComplianceTarget,
  withDeviceCategories,
  withoutComplianceStatement,
  requirementKey,
  type ComplianceData,
  type ComplianceEditionId,
  type ComplianceRowStatus,
  type ComplianceStatement,
  type DeviceCategory,
  type DeviceCategoryChoice,
  type FamilyComplianceData,
  type FoundationalRequirement,
  type StandardFamilyId,
  type StatementStatus,
  type TargetSecurityLevel,
} from "./models/compliance-data-types";

// ==================== MODEL FIELD VISIBILITY (model coverage plan §3) ====================
export {
  AUTHENTICATOR_CHANGEABLE_VALUES,
  DEFAULT_CREDENTIALS_VALUES,
  HUMAN_ENTITY_TYPES,
  LOGIN_LOCKOUT_VALUES,
  isFieldShown,
  isUnset,
  MODEL_CONDITION_IDS,
  MODEL_CONDITIONS,
  MODEL_FIELDS,
  PASSWORD_LIFETIME_VALUES,
  PASSWORD_STRENGTH_VALUES,
  ROLE_MAPPING_VALUES,
  BLACK_BOX_FIELDS,
  INNER_DATA_CLASSIFICATION_VALUES,
  INNER_DELETION_MECHANISM_VALUES,
  INNER_ENCRYPTION_AT_REST_VALUES,
  INNER_ERROR_HANDLING_VALUES,
  INNER_FAIL_SAFE_OUTPUT_STATE_VALUES,
  INNER_INPUT_VALIDATION_VALUES,
  INNER_INTEGRITY_PROTECTION_VALUES,
  SECURE_BY_DEFAULT_VALUES,
  SECURITY_CONFIG_REPORTING_VALUES,
  UPDATE_DEFAULTS_VALUES,
  UPDATE_DELIVERY_VALUES,
  UPDATE_ENCRYPTION_VALUES,
  KEY_RENEWAL_VALUES,
  CERTIFICATE_ISSUER_VALUES,
  CERTIFICATE_REVOCATION_VALUES,
  USER_DATA_DELETION_VALUES,
  AUDIT_RECORD_RETENTION_VALUES,
  SAFETY_ZONE_VALUES,
  safetyZoneIds,
  USER_ACCOUNTS_VALUES,
  modelField,
  offeredSecureChannels,
  NOT_SPECIFIED,
  readModelField,
  visibilityContexts,
  graphVisibilityContexts,
  isGuessableAuthentication,
  deniesAuthentication,
  withoutHiddenFields,
  type ModelConditionId,
  type ModelField,
  type SecurityGroup,
  type VisibilityContext,
  type VisibilityElement,
  type VisibilityFlowInput,
  type VisibilityLink,
  type VisibilityModel,
  type VisibilityOptions,
  type VisibilityGraph,
} from "./models/property-visibility";

// ==================== ASSET RELATION UNION TYPES ====================
// String union types for asset relations — used by dfd and threats features.
export type {
  DataAssetRelationType,
  FunctionAssetRelationType,
  ProcessAssetRelationType,
  SystemAssetRelationType,
  InfraAssetRelationType,
  PhysicalAssetRelationType,
  ServiceAssetRelationType,
  HumanAssetRelationType,
  EnvironmentAssetRelationType,
  AnyAssetRelationType,
} from "./models/asset-relation-union-types";

// ==================== SAFETY TYPES ====================
export type {
  PhysicalHazardPotential,
  SafetyRelevance,
  SafetyImpact,
  SafetyAnnotation,
  ValueSource,
} from "./models/safety-types";

export {
  isSafetyCritical,
  hasSafetyRelevance,
  createDefaultSafetyAnnotation,
  SAFETY_SEVERITIES,
  SAFETY_IMPACTS,
  SAFETY_SEVERITY_COLOR,
  safetyImpactI18nKey,
  safetyImpactRank,
  worseSafetyImpact,
  worstSafetySeverity,
  isIrreversibleOrWorse,
  isOverrideSeverity,
  safetySeverityToFactor,
  normalizeLegacySafetyImpact,
  iso26262SeverityClass,
  withSeverityClass,
  type Iso26262SeverityClass,
  type SafetySeverity,
} from "./models/safety-types";

// ==================== HAZARD TYPES ====================
export {
  DEFAULT_HAZARD_COMBINATION_TYPE,
  isContributesTo,
  isEndangers,
  isMitigates,
  HAZARD_BARRIER_GROUPS,
  hazardRelationAssetId,
  hazardRelationHazardId,
  type ContributesToRelation,
  type EndangersRelation,
  type MitigatesRelation,
  type HazardCategory,
  type HazardCombinationType,
  type HazardItem,
  type HazardItemId,
  type HazardRelation,
  type HazardSource,
} from "./models/hazard-types";
export {
  type HazardImpact,
  type HazardTargetKind,
  type HumanHarmSeverity,
  HUMAN_HARM_SEVERITY,
  SEVERITY_SCALE_BY_TARGET,
  isHumanImpact,
} from "./models/hazard-impact";
export {
  HAZARD_SEVERITY_RANK_COLOR,
  endangersSeverityRank,
  hazardSeverityRank,
  worstEndangersSeverity,
} from "./models/hazard-severity-display";

// ==================== UI COMPONENTS ====================
export { Button } from "./components/button";
export { AssetTooltipContent } from "./components/asset-tooltip-content";
export { Toast, ToastContainer } from "./components/toast";
export { Badge } from "./components/badge";
export { GenericAccordion } from "./components/generic-accordion";
export {
  GroupAccordions,
  type GroupAccordionSection,
  type GroupSummaryRow,
} from "./components/group-accordions";
export {
  FindingsPanel,
  type FindingSeverity,
  type FindingsPanelLabels,
  type PanelFinding,
} from "./components/findings-panel";
export { LazyTooltip } from "./components/lazy-tooltip";
export { OuterHeader } from "./components/outer-header";
export { InnerHeader } from "./components/inner-header";
export { DFDPreviewPanel } from "./components/dfd-preview-panel";
export {
  TOP_LEVEL_GROUP,
  dfdItemRefOfThreat,
  groupsOfDfdItem,
  type DfdItemRef,
  type DfdTableGroup,
  type DfdTableGroups,
} from "./models/dfd-table-groups";
export {
  NO_DFD_SCOPE_FILTER,
  dfdItemOf,
  dfdScopePredicate,
  isDfdScopeFilterActive,
  pageWithSubPages,
  type DfdScopeFilter,
  type DfdScopeIndex,
  type DfdScopePage,
} from "./models/dfd-scope";
export { DfdScopeFilterControls } from "./components/dfd-scope-filter-controls";
export {
  dfdPreviewPagesOf,
  type DFDPreviewPage,
} from "./utils/dfd-preview-pages";
export { MitigationCoverageBadge } from "./components/mitigation-coverage-badge";
export {
  type DataColumn,
  DataTable,
  type DataTableProps,
} from "./components/data-table";

// ==================== DIALOGS ====================
export { ConfirmDialog } from "./components/dialogs/confirm-dialog";
export type {
  ConfirmDialogProps,
  ConfirmDialogVariant,
} from "./components/dialogs/confirm-dialog";

export { ConfirmDeleteDialog } from "./components/dialogs/confirm-delete-dialog";
export { ConfirmAssetDeleteDialog } from "./components/dialogs/confirm-asset-delete-dialog";
export type { ConfirmAssetDeleteDialogProps } from "./components/dialogs/confirm-asset-delete-dialog";

export { SaveDiscardDialog } from "./components/dialogs/save-discard-dialog";
export type { SaveDiscardDialogProps } from "./components/dialogs/save-discard-dialog";

// ==================== CONSTANTS ====================
export {
  MIN_PANEL_HEIGHT,
  DEFAULT_TOP_HEIGHT,
} from "./hooks/use-split-view-resize";

// ==================== UTILS ====================
export { useToast } from "./components/toast";
export { useSplitViewResize } from "./hooks/use-split-view-resize";
export { useSplitPercentResize } from "./hooks/use-split-percent-resize";
export {
  ThreatTextDisplayContext,
  storedThreatText,
  useThreatTextDisplay,
  FurtherCausesContext,
  noFurtherCauses,
  useFurtherCauses,
  type ShowFurtherCauses,
  type ShowThreatText,
  type ThreatTextField,
} from "./hooks/threat-text-display";
export { formatExportFilename } from "./utils/formatters";
export { formatRiskLabel } from "./models/risk-label";
export type { RiskLabelSource } from "./models/risk-label";
export {
  getPhaseStatusBgColor,
  getPhaseStatusColor,
  getPhaseStatusIcon,
  getPhaseStatusLabel,
} from "./models/common-types";

// Tag Categories
export type {
  TagCategoryKey,
  TagDefinition,
  TagCategory,
} from "./utils/tag-categories";

export {
  TAG_CATEGORIES,
  getAllPredefinedTagNames,
  isPredefinedTag,
  isRegulationTag,
  getTagCategory,
  getTagDefinition,
  getTagStyles,
  getTagsByCategory,
  getRegulationTags,
  getAvailablePredefinedTags,
} from "./utils/tag-categories";

export { computeAllMitigationCoverage } from "./utils/mitigation-coverage";
export {
  resolveThreatImpactAssets,
  violatesGoal,
  goalTypesFor,
} from "./utils/threat-impact";
export { formatAssetLabel } from "./utils/asset-label";
export {
  inspectDrawioPages,
  describeUnsupportedPageLayout,
} from "./utils/drawio-page-layout";
export type { DrawioPageLayout } from "./utils/drawio-page-layout";
export type { ThreatImpactAssets } from "./utils/threat-impact";
export {
  ELEMENT_TYPE_ORDER,
  STRIDE_ORDER,
  compareDisplayIds,
  compareElementTypes,
  compareStride,
  compareByTypeAndDisplayId,
} from "./utils/display-order";

export { type DFDAnalysisContext } from "./ports/dfd-analysis-context";

export {
  type CreatedAsset,
  createAsset,
  generateAssetId,
} from "./services/asset-creation";

// ==================== ASSET GROUP TYPES ====================
// Single source of truth for AssetGroup and A2ARelationType.
// Used by both dfd and assets features without cross-feature dependency.
export type { AssetGroup, A2ARelationType } from "./models/asset-group-types";

// ==================== ASSET-TO-ASSET RULES ====================
// Allowed A2A relation types per source × target group (Core Rules).
export {
  ALLOWED_A2A_RELATIONS,
  getAllowedA2ARelations,
  KERN_A2A_RELATIONS,
  isKernA2ARelation,
  getA2ARelationOptions,
  classifyA2ATargetGroup,
  classifyA2ATargets,
  A2A_MIRROR_PAIRS,
  getA2AMirror,
  A2A_INVERSE_NAMES,
  a2aRelationName,
  A2A_STEP_TYPES,
  a2aTypeHasStep,
} from "./models/asset-a2a-rules";
export type {
  A2ARelationOption,
  A2ATargetClass,
  A2ATargetClassification,
  A2AEdgeShape,
  A2AMirrorPair,
} from "./models/asset-a2a-rules";

// ==================== A2A RELATIONS (CANONICAL) ====================
// Edge-list shape (D1) and the single write path for A2A relations (AR-5).
export type {
  A2ARelation,
  A2ARelationAttributes,
} from "./models/a2a-relation-types";
export {
  addA2ARelation,
  removeA2ARelation,
  updateA2ARelationAttributes,
  changeA2ARelationType,
  relationsOfAsset,
  removeA2ARelationsOfAsset,
  validateA2ARelations,
  sortA2ARelations,
  findMirrorRelation,
  applyA2AOps,
} from "./services/a2a-relation-service";
export type {
  AssetGroupLookup,
  A2ARejection,
  A2AResult,
  A2AFinding,
  NewA2ARelation,
  A2AOp,
  A2AOpsResult,
} from "./services/a2a-relation-service";

// ==================== ASSET COLORS ====================
// Display config for asset categories (colors, labels).
// AssetGroupConfig is re-exported here for consumers that need the config shape.
export type { AssetGroupConfig } from "./models/asset-color-constants";
export { ASSET_GROUP_CONFIG } from "./models/asset-color-constants";

export {
  type ProjectTags,
  EMPTY_PROJECT_TAGS,
  migrateProjectTags,
  addTagToProject,
  addTagWithOutcome,
  removeTagFromProject,
  flattenProjectTags,
  isProjectTags,
} from "./models/project-tags";

export {
  regulationPresetFromTags,
  en50742ApproachFromTags,
  getRegulationConflicts,
  hasTagConflicts,
  getTagWarnings,
  requiresHazardAnalysis,
  tagEffectOf,
  isEn50742ApproachATag,
  isEn50742ApproachBTag,
  methodTagOf,
  methodTagsExclude,
  type MethodTag,
  MATRIX_TAGS,
} from "./services/tag-validator";

// Multi-project TARA (I7 (4)): the residual risk a reader may count.
export {
  creditedResidual,
  withCreditedResidual,
  acceptanceToReview,
  blockerLines,
  type CreditedResidual,
  type ResidualBlocker,
  type ResidualCause,
  type ResidualInput,
  type UncreditedResiduals,
} from "./services/credited-residual";

export { SafetyAnalysisToggle } from "./components/safety-analysis-toggle";
export { ProjectTagsEditor } from "./components/project-tags-editor";
// Asset deletion impact (shared by the DFD and Asset tabs' confirm dialog).
export type {
  AssetUsage,
  AssetUsageBlocker,
  AssetUsageLookup,
} from "./models/asset-usage-types";
// Multi-project TARA — component import (design v3, phase 0).
export type {
  FactorClass,
  FactorScaleDefinition,
  FingerprintFactor,
  MethodologyFingerprint,
  ComponentSource,
  ComponentUnpinnedReason,
  ComponentImport,
  ComponentAssumptionStatus,
  ComponentInstance,
  ComponentRelevanceOverride,
  ComponentMeasureOverride,
  ComponentCitedClaim,
  ComponentPathOverlay,
  ProjectComponents,
} from "./models/component-import-types";
export {
  scaleHash,
  buildMethodologyFingerprint,
  compareFingerprints,
  type FingerprintComparison,
} from "./utils/methodology-fingerprint";

// EL badges in the diagram: shown by choice, else in EN 50742 projects (0.20)
export { dfdBadgesShown } from "./models/dfd-badges-setting";
