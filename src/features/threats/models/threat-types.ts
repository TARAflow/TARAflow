// ==================== THREAT TYPES (SHARED) ====================
// Core domain model for threat management
// Contains types used by BOTH per-element and per-interaction methods

import type {
  AssetReference,
  AttackVector,
  AssetDataReference,
  CIANAAALevel,
  DFDReference,
  DismissedMarker,
  LinkedDFDElement,
  DataFlowReference,
  MitigationPropertyRole,
  PhaseStatusMap,
  ProjectTags,
  StrideCategory,
  StrideMethod,
  ThreatCatalogStamp,
} from "shared";

import type { StrategyType } from "./strategy-types";

// DFDGraphReference and its supporting types now live in shared/models/dfd-reference-types.
// Re-exported here so existing imports from "features/threats" continue to work
// without changes in consumers (element-generator, interaction-generator, etc.).
import type {
  DFDElementReference,
  DFDConnectionReference,
  DFDAssetReference,
  DataFlowAnalysisReference,
  TrustBoundaryAnalysisReference,
  DFDGraphReference,
} from "shared/models/dfd-reference-types";

// The threat bundle stored on the project (configuration + tables).
// Derived from ThreatProjectData so we don't depend on the exact type name.
export type ThreatBundle = NonNullable<ThreatProjectData["threats"]>;

// ==================== THREAT SOURCE ====================

/**
 * How the threat was created.
 *
 *   manual               → created by analyst in the Threat Tab
 *   generated:classic    → UnifiedStrategy, no modules active (forced or no data)
 *   generated:properties → UnifiedStrategy, element properties module only
 *   generated:cianaaa    → UnifiedStrategy, CIANAAA security goals module only
 *   generated:full       → UnifiedStrategy, both modules active
 */
export type ThreatSource =
  | "manual"
  | "generated:classic"
  | "generated:properties"
  | "generated:cianaaa"
  | "generated:full";

// ==================== STRIDE METHOD ====================

/**
 * Re-exported from shared, NOT redefined.
 *
 * This used to be a second, independent declaration. Phase 4 added "attack-path"
 * to one copy and not the other, and they drifted — the same class of bug as a
 * hand-copied type falling out of sync. shared is the single source of truth (it
 * sits beside StrideCategory, which was always shared); threats just surfaces it
 * for local imports.
 */
export type { StrideMethod } from "shared";
export type { ThreatCatalogStamp } from "shared";

// ==================== THREAT RELEVANCE ====================

/**
 * Analyst's domain judgement — is this threat real for this system?
 * Set explicitly in the Threat Eval dialog or via inline quick-actions.
 */
export type ThreatRelevance =
  | "unrated"       // not yet reviewed (default)
  | "relevant"      // confirmed as applicable to this system
  | "not_relevant"  // explicitly ruled out for this system
  | "uncertain";    // needs more information or a second opinion

// ==================== THREAT WORKFLOW STATUS ====================

/**
 * Workflow state — where is the threat in the processing pipeline?
 * Transitions: open → reviewed (Threat Eval) → closed (Risk Tab)
 */
/** Why a regenerated threat needs a review (Phase 6e, §10). */
export type ThreatReviewReason = "endpoint" | "boundary" | "template" | "furtherCause";

export type ThreatWorkflowStatus =
  | "open"      // not yet fully processed
  | "reviewed"  // analyst has evaluated, relevance decision recorded
  | "closed";   // treatment decided in Risk Tab

// ==================== RELEVANCE CHIP COLORS ====================

export const RELEVANCE_COLORS: Record<ThreatRelevance, string> = {
  unrated:      "#9ca3af",
  relevant:     "#16a34a",
  not_relevant: "#dc2626",
  uncertain:    "#d97706",
};

// ==================== MITIGATION DRAFT ====================

/**
 * A mitigation entry in the Threat Eval phase.
 * Catalog entries have an id; custom analyst additions have only notes.
 */
export interface MitigationDraft {
  /** Catalog ID (e.g. "M-S-001"). Undefined = custom entry added by analyst. */
  id?: string;
  /** Annotation for catalog entries, or full description for custom entries. */
  notes?: string;
  /**
   * True when the corresponding security control is already implemented on the
   * DFD element at threat-generation time (derived from element properties).
   *
   * Drives the "already implemented" badge in the Threat Eval dialog.
   * Risk treatment implication: threat exists but is Reduced, not Open.
   *
   * Reset to false on the next threat sync if implementedByProperty reverts
   * to "none" — this is the close-loop drift detection mechanism.
   */
  alreadyImplemented?: boolean;
  /**
   * The element property path that drives the implemented state.
   * Used for drift detection on threat sync.
   * @example "implementedControls.linkAuthentication"
   */
  implementedByProperty?: string;
  /**
   * The property value that triggered the implemented state.
   * @example "certificate"
   */
  implementedByValue?: string;
  /**
   * Marked not applicable on this threat by the analyst, with the reason
   * (dismissal design D-M1). Catalogue entries only (canDismiss), never set
   * by the generator; carried over a regeneration by catalogue id like the
   * notes (mergeProposedMitigations). Absent = not dismissed.
   */
  dismissed?: DismissedMarker;
}

// ==================== VERIFICATION DRAFT ====================

/**
 * A verification entry in the Threat Eval phase.
 * Same structure as MitigationDraft.
 */
export interface VerificationDraft {
  /** Catalog ID (e.g. "V-S-001"). Undefined = custom entry added by analyst. */
  id?: string;
  notes?: string;
  /** Marked not applicable on this threat (as MitigationDraft.dismissed). */
  dismissed?: DismissedMarker;
}

// ==================== STRIDE DEFINITIONS ====================

export interface StrideDefinition {
  type: StrideCategory;
  /** i18n key — resolved via t('stride.S.name') */
  name: string;
  nameDE: string;
  securityProperty: string;
  securityPropertyDE: string;
  description: string;
  descriptionDE: string;
}

export const STRIDE_DEFINITIONS: StrideDefinition[] = [
  {
    type: "S",
    name: "Spoofing",
    nameDE: "Spoofing",
    securityProperty: "Authentication",
    securityPropertyDE: "Authentifizierung",
    description: "Pretending to be something or someone you're not",
    descriptionDE: "Vorgeben, etwas oder jemand anderes zu sein",
  },
  {
    type: "T",
    name: "Tampering",
    nameDE: "Manipulation",
    securityProperty: "Integrity",
    securityPropertyDE: "Integrität",
    description: "Modifying something you're not supposed to modify",
    descriptionDE: "Ändern von etwas, das nicht geändert werden sollte",
  },
  {
    type: "R",
    name: "Repudiation",
    nameDE: "Abstreitbarkeit",
    securityProperty: "Non-repudiation",
    securityPropertyDE: "Nichtabstreitbarkeit",
    description:
      "Claiming you didn't do something, whether or not you actually did",
    descriptionDE: "Behaupten, etwas nicht getan zu haben",
  },
  {
    type: "I",
    name: "Information Disclosure",
    nameDE: "Informationspreisgabe",
    securityProperty: "Confidentiality",
    securityPropertyDE: "Vertraulichkeit",
    description:
      "Exposing information to people who aren't authorized to see it",
    descriptionDE: "Offenlegung von Informationen an Unbefugte",
  },
  {
    type: "D",
    name: "Denial of Service",
    nameDE: "Dienstverweigerung",
    securityProperty: "Availability",
    securityPropertyDE: "Verfügbarkeit",
    description: "Taking actions to prevent the system from providing service",
    descriptionDE:
      "Aktionen, die das System am Bereitstellen von Diensten hindern",
  },
  {
    type: "E",
    name: "Elevation of Privilege",
    nameDE: "Rechteausweitung",
    securityProperty: "Authorization",
    securityPropertyDE: "Autorisierung",
    description:
      "Being able to perform operations you aren't supposed to be able to do",
    descriptionDE: "Ausführen von Operationen ohne entsprechende Berechtigung",
  },
];

// ==================== THREAT ACTOR ====================

export type ThreatActorType =
  | "external"
  | "internal"
  | "nation-state"
  | "script-kiddie"
  | "competitor"
  | "other";

export interface ThreatActorDefinition {
  type: ThreatActorType;
  name: string;
  nameDE: string;
  description: string;
  descriptionDE: string;
}

export const THREAT_ACTORS: ThreatActorDefinition[] = [
  {
    type: "external",
    name: "External Attacker",
    nameDE: "Externer Angreifer",
    description: "Malicious actor from outside the organization",
    descriptionDE: "Böswilliger Akteur von außerhalb der Organisation",
  },
  {
    type: "internal",
    name: "Insider",
    nameDE: "Insider",
    description: "Malicious or negligent employee/contractor",
    descriptionDE: "Böswilliger oder fahrlässiger Mitarbeiter/Auftragnehmer",
  },
  {
    type: "nation-state",
    name: "Nation-State",
    nameDE: "Staatlicher Akteur",
    description: "Government-sponsored attacker with significant resources",
    descriptionDE: "Staatlich geförderter Angreifer mit erheblichen Ressourcen",
  },
  {
    type: "script-kiddie",
    name: "Script Kiddie",
    nameDE: "Script Kiddie",
    description: "Unskilled attacker using pre-made tools",
    descriptionDE: "Unerfahrener Angreifer mit vorgefertigten Tools",
  },
  {
    type: "competitor",
    name: "Competitor",
    nameDE: "Wettbewerber",
    description: "Business competitor seeking advantage",
    descriptionDE: "Geschäftlicher Konkurrent auf der Suche nach Vorteilen",
  },
  {
    type: "other",
    name: "Other",
    nameDE: "Andere",
    description: "Other threat actor type",
    descriptionDE: "Anderer Bedrohungsakteur-Typ",
  },
];

// ==================== THREAT (CORE) ====================

/**
 * Core Threat data structure.
 * Used by both per-element and per-interaction methods.
 * Method-specific fields: linkedElement (per-element), dataFlow + interactionContext (per-interaction).
 */
export interface Threat {
  /**
   * Stable identity — an opaque UUID minted once at creation and NEVER changed
   * by regeneration, renumber or sync. Every cross-reference (Risk.threatId,
   * AttackTreeAnchor.threatId, table row keys, dialog lookups) hangs on this.
   * Do NOT display it — show `displayId` instead.
   */
  id: string;

  /**
   * Human-readable, REGENERABLE label (e.g. "P1-S-1"). Derived from the
   * element/flow displayId + STRIDE + sequence and updated on renumber.
   * DISPLAY ONLY — never persist a cross-reference against it. Mirrors the
   * `AttackPath.id`/`pathKey` split already established in the attack-tree
   * module.
   */
  displayId: string;

  /** Trust Boundary ID this threat belongs to */
  trustBoundaryId: string | null;

  /** Trust Boundary name */
  trustBoundaryName: string | null;

  trustBoundaryDisplayId: string | null;

  /** STRIDE category */
  strideCategory: StrideCategory;

  /** Sequential number per STRIDE category */
  sequenceNumber: number;

  /** Linked DFD element — used by per-element method (typed since 0.21; the stored shape was always this) */
  linkedElement: LinkedDFDElement | null;

  /** Data flow reference — used by per-interaction method */
  dataFlow: DataFlowReference | null;

  /** Interaction context — used by per-interaction method */
  interactionContext?: any;

  /** Threat description (stored; empty = use i18n template at render time) */
  threatDescription: string;

  /** Possible attack scenario (stored; empty = use i18n template at render time) */
  attackDescription: string;

  /**
   * Root cause — explains why this threat is possible.
   * Pre-filled by generator from i18n catalog; shown read-only in dialog.
   */
  causeDescription: string;

  /** Threat actor */
  threatActor: ThreatActorType;

  /** Linked asset IDs */
  linkedAssetIds: string[];

  /**
   * Initial severity derived from CIANAAA level of linked assets.
   * Set at generation time by RelationStrategy (MAX level of driving securityGoals).
   * undefined for ClassicStrategy and HybridStrategy — no asset CIANAAA data available.
   * Used by Risk Tab as pre-populated impact baseline.
   */
  initialImpact?: CIANAAALevel;

  /** How this threat was created — strategy used or manually added */
  source: ThreatSource;

  /**
   * Proposed mitigations from the catalog generator, optionally annotated by the analyst.
   * Catalog entries carry an id; custom analyst additions carry only notes.
   * alreadyImplemented = true when the mitigation is already reflected in the
   * element's security control properties at generation time (close-loop).
   */
  proposedMitigations: MitigationDraft[];

  /**
   * Proposed verifications from the catalog generator, optionally annotated by the analyst.
   * Same structure as proposedMitigations.
   */
  proposedVerifications: VerificationDraft[];

  // ── Eval fields ──────────────────────────────────────────────────────────

  /**
   * Analyst's domain judgement — is this threat applicable to this system?
   * Setting any value except "unrated" automatically sets workflowStatus = "reviewed".
   */
  relevance: ThreatRelevance;

  /**
   * Workflow state — where is this threat in the processing pipeline?
   * Managed by the Threat Eval dialog and the Risk Tab.
   */
  workflowStatus: ThreatWorkflowStatus;

  /**
   * Optional free-text note explaining the relevance decision.
   * Useful for audit trail (e.g., why a threat was dismissed).
   */
  evalNote?: string;

  /**
   * ISO 21434 mode: true when the analyst manually set relevance, deviating
   * from (or parking, for "uncertain") the asset-derived default. Blocks the
   * asset-relevance auto-derivation from overwriting that decision.
   */
  relevanceOverridden?: boolean;

  /**
   * Threat of an imported component whose relevance this machine overrode
   * on a boundary flow (multi-project TARA, I3). `relevance` holds the
   * machine's decision; the component's decision and its note
   * (`evalNote`) stay as the component made them, the machine's rationale
   * is kept here — both are shown (review 2026-11-07).
   */
  importedOverride?: { componentRelevance: ThreatRelevance; rationale: string; date: string };

  /**
   * Threat of an imported component: the multiprocess of its instance —
   * the table group it belongs to (boundary flows included). Set when the
   * imported threats are derived from the snapshot; never stored.
   */
  componentMultiprocessId?: string;

  /** True when the analyst has manually edited threatDescription or attackDescription */
  isTextCustomized: boolean;

  /** Timestamps */
  created: string;
  lastModified: string;

  /**
   * Set when the analyst KEPT a generated threat that the current generation
   * rules no longer produce (drift review → Keep). The threat became manual so
   * it survives regeneration; this records when and from which generated
   * source, so the decision stays visible and can be undone.
   */
  retainedAfterRuleChange?: {
    at: string;
    previousSource: ThreatSource;
  };

  /**
   * Leveled DFD Phase 6e (§10, "reference changed"): a regeneration produced
   * this threat again (same generator key) but what it refers to changed —
   * the resolved endpoint of its flow, its trust boundary or its catalog
   * template. Relevance and risk rating are kept, never silently confirmed:
   * the threat is flagged until the analyst saves it again.
   */
  review?: {
    reasons: ThreatReviewReason[];
    /** When the change was first found. */
    since: string;
  };

  /**
   * Catalog template that produced this threat (e.g. "T-004").
   * Traceability only — text is resolved via domain + i18n, not via this field.
   * undefined for manually added threats and for elements with no template match.
   */
  templateId?: string;

  /** Gap causes carried by the slot winner (0.22 item 6, D1); absent = none. */
  furtherCauses?: ThreatFurtherCause[];
  /**
   * Which catalogue the template's texts come from (0.22 item 5a,
   * threat-text-language.md §3): a template id alone is ambiguous across
   * domains and between element and interaction templates. With it the texts
   * resolve in any language; absent on threats of older versions and on
   * threats whose stored text matched no template.
   */
  templateRef?: ThreatTemplateRef;
}

// ==================== THREAT TABLE ====================

export interface ThreatTable {
  /** Trust Boundary ID */
  trustBoundaryId: string | null;

  /** Trust Boundary name */
  trustBoundaryName: string;

  /** Display identifier (e.g., "[TB-1]" or "[External Entities]") */
  displayIdentifier: string;

  /** Threats in this table */
  threats: Threat[];
}

// ==================== TEMPLATES ====================

/**
 * Language-neutral element threat template (references i18n keys)
 */
export interface ElementTemplate {
  id: string;
  /**
   * Domain this template belongs to — used as i18n lookup prefix.
   * Values: "general" | "embedded" | "cloud" | "mobile" | "physical" | "gap"
   * Fallback to "general" when domain-specific text is missing.
   */
  domain: string;
  strideCategory: StrideCategory;
  elementTypes: string[];
  context: TemplateContext;
  mitigations: string[];
  verifications: string[];
  isCustom: boolean;
}

/**
 * Language-neutral interaction threat template
 */
export interface InteractionTemplate {
  id: string;
  /**
   * Domain this template belongs to — used as i18n lookup prefix.
   * Values: "general" | "embedded" | "cloud" | "physical"
   * Fallback to "general" when domain-specific text is missing.
   */
  domain: string;
  strideCategory: StrideCategory;
  perspective: "sender" | "receiver";
  context: TemplateContext;
  mitigations: string[];
  verifications: string[];
  isCustom: boolean;
}

/**
 * Language-neutral mitigation catalog entry.
 *
 * affectsProperties: describes which DFD element properties this mitigation
 * should influence when selected. Used by the closed-loop ControlInstance
 * derivation engine to generate DFD update suggestions.
 * Empty array = physical/system-level mitigation with no direct DFD property mapping.
 */
export interface MitigationEntry {
  id: string;
  strideCategory: StrideCategory;
  context: TemplateContext;
  /**
   * Attack vectors (ISO/SAE 21434 G.9) this control addresses; absent = every
   * vector. Lets an attack path get controls that fit how it attacks
   * (mitigation catalog design D2/D3).
   */
  attackVectors?: AttackVector[];
  isCustom: boolean;
  /** DFD property effects — drives ControlInstance derivation */
  affectsProperties: MitigationPropertyEffect[];
  /**
   * IEC 62443-4-2 requirement ids this control implements (e.g. "cr-7.2";
   * iec-62443-4-2-cra-coverage.md D-6, §9.2 ids). A chosen mitigation then
   * meets the matrix row where the model cannot show it (type C), or where
   * the model leaves it undecided (D-21). Strings here — the compliance
   * feature owns the id list; a test checks every reference against it.
   */
  iec62443?: string[];
  /**
   * Verification IDs that should be auto-selected when this mitigation is chosen.
   * Auto-deselected when the mitigation is deselected (unless manually re-added).
   */
  verifications?: string[];
}

/**
 * A mitigation of the project catalog (custom mitigation catalog design CM-2):
 * written by the analyst, stored with the project in
 * `threats.configuration.customMitigations`, id `M-C-nnn`. Unlike the built-in
 * catalog its text is not an i18n key but stored as written.
 */
export interface ProjectMitigation extends MitigationEntry {
  /** The mitigation, as written by the analyst. */
  text: string;
  description?: string;
  isCustom: true;
}

// ==================== MITIGATION PROPERTY MAPPING ====================

/**
 * DFD element types that a mitigation can target.
 * Matches DFDElementType — TrustBoundary excluded (not a security control target).
 */
export type MitigationTargetType =
  | "Process"
  | "Multiprocess"
  | "DataFlow"
  | "DataStore"
  | "ExternalEntity"
  | "Interface"
  | "PhysicalBoundary"
  | "ChipBoundary"
  // 0.21, transducer phase 2 (design §8.2)
  | "Sensor"
  | "Actuator";

/**
 * Describes the expected effect of a mitigation on a specific DFD element property.
 *
 * Used by the ControlInstance derivation engine (useControlInstanceDerivation)
 * to generate DFD update suggestions when a mitigation is selected in the Risk Tab.
 *
 * confidence:
 *   deterministic → property/value mapping is unambiguous (e.g. TLS → encryptionInTransit = "tls")
 *   heuristic     → likely correct, but analyst confirmation required
 */
export interface MitigationPropertyEffect {
  /** Which DFD element type this effect applies to */
  targetType: MitigationTargetType;

  /**
   * Role in per-interaction context.
   * Omit for per-element mitigations that apply to the element itself.
   */
  role?: MitigationPropertyRole;

  /** Property key on the corresponding *Properties interface */
  property: string;

  /** Expected/recommended value for the property after mitigation */
  expectedValue: unknown;

  /** Confidence level of this inference */
  confidence: "deterministic" | "heuristic";
}

/**
 * Language-neutral verification catalog entry
 */
export interface VerificationEntry {
  id: string;
  strideCategory: StrideCategory;
  context: TemplateContext;
  isCustom: boolean;
}

/**
 * Context field for template filtering.
 * Empty / missing = universal (shown always).
 * Non-empty = AND across keys, OR within a key.
 */
export interface TemplateContext {
  /**
   * Element-level: matches Multiprocess.systemClass.
   * Preferred over platform for Multiprocess templates.
   */
  systemClass?: string[];

  /**
   * Element-level: matches ChipBoundary.chipType.
   * Used for chip-specific templates.
   */
  chipType?: string[];

  /**
   * Element-level: matches Process.technology or DataStore.technology.
   * Used for technology-specific templates (bootloader, rtos_task, flash, etc.)
   */
  technology?: string[];

  /**
   * Element-level: matches DataStore.accessModel (the resolved access semantics).
   * Gates the access-semantics threat family:
   *   direct_access → Memory/Storage threats (readout, residual, tamper-at-rest;
   *                   concurrency threats are additionally gated by `technology`)
   *   communication → Channel threats (owned by the connecting DataFlow)
   *
   * NB: distinct from `accessMode` (a DataFlow property). Named storeAccessModel
   * to avoid the one-letter collision; reads elementProps["accessModel"].
   */
  storeAccessModel?: string[];

  /**
   * Element-level: matches DataFlow.protocol.
   * Used for protocol-specific templates (modbus, spi, i2c, mqtt, etc.)
   */
  protocol?: string[];

  /**
   * Element-level: matches ExternalEntity.entityType.
   * Used for entity-type-specific templates (iot, mobile_app, service, etc.)
   */
  entityType?: string[];

  /**
   * Element-level: matches Interface.type (InterfaceType enum value).
   * Used for interface-type-specific templates (usb, gpio, serial, jtag, etc.)
   * Note: stored as "type" on InterfaceProperties, not "interfaceType".
   */
  interfaceType?: string[];

  /**
   * Project-level: matches project.info.tags.regulation.
   * Used for regulatory-specific templates.
   */
  regulation?: string[];

  /**
   * Project-level: matches project.info.tags.platform.
   * @deprecated Prefer element-level keys (technology, protocol, interfaceType).
   * Kept for backwards compatibility with existing templates.
   */
  platform?: string[];

  /**
   * Project-level: matches project.info.tags.domain — the domain gate for
   * domain-specific templates and controls (e.g. in-vehicle controls:
   * ["Automotive"]). For regulatory requirements prefer `regulation`.
   */
  domain?: string[];

  // ── Physical Boundary context ─────────────────────────────────────────────

  /**
   * Element-level: matches PhysicalBoundary.boundaryType.
   * @example ["device_enclosure", "cabinet"]
   */
  boundaryType?: string[];

  /**
   * Element-level: matches Interface.implementedControls.serviceAccessPolicy.
   * Used to generate "factory interface active in production" gap threat.
   * @example ["factory_only"]
   */
  serviceAccessPolicy?: string[];

  /**
   * Element-level: matches PhysicalBoundary.physicalMobility.
   * @example ["portable", "removable"]
   */
  physicalMobility?: string[];

  /**
   * Element-level: matches PhysicalBoundary.accessibility.
   * @example ["public"]
   */
  accessibility?: string[];

  /**
   * Element-level: matches PhysicalBoundary.monitoringType.
   * Used to generate R-PB-001 (no physical audit trail).
   * @example ["none"]
   */
  monitoringType?: string[];

  /**
   * Element-level boolean flag: matches PhysicalBoundary.debugInterfaceAccessible.
   * When true in context: template only matches elements where this flag is true.
   * Omit (undefined) for templates that are universal regardless of debug access.
   */
  debugInterfaceAccessible?: boolean;

  /**
   * Element-level boolean flag: matches ChipBoundary.debugInterfaceLocked.
   * When true in context: template only matches a chip whose debug port is
   * locked (fault injection, EMB3D TID-105 — 0.21 item 16).
   */
  debugInterfaceLocked?: boolean;

  /**
   * Element-level boolean flag: matches PhysicalBoundary.removableMediaAccessible.
   * When true in context: template only matches elements where this flag is true.
   */
  removableMediaAccessible?: boolean;

  // ── Process / Multiprocess context ───────────────────────────────────────

  /**
   * Element-level: matches Process.failSafeOutputState.
   * Used to generate CR 3.6 gap threat when no fail-safe state is defined.
   * @example ["not_defined"]
   */
  failSafeOutputState?: string[];

  /**
   * Element-level: matches Process.processSemantic.
   * Restricts templates to specific process roles (functional_block, execution_unit).
   * @example ["functional_block"]
   */
  processSemantic?: string[];

  /**
   * Element-level: matches Process.accountManagement or Multiprocess.accountManagement.
   * Used to generate CR 1.3 gap threat when no central account management exists.
   * @example ["local_only"]
   */
  accountManagement?: string[];

  /**
   * Element-level: matches Multiprocess.updateMechanism.
   * Used to generate CR 7.2 gap threat when update signing is absent.
   * @example ["none", "manual_local"]
   */
  updateMechanism?: string[];

  /**
   * Element-level: matches Process.authenticatorStorage,
   * Multiprocess.authenticatorStorage, or ChipBoundary.authenticatorStorage.
   * Used to generate CR 1.5 RE1 gap threat when keys are software-only.
   * @example ["software_only"]
   */
  authenticatorStorage?: string[];

  /**
   * Element-level: matches Multiprocess.backupMechanism.
   * Used to generate CR 7.3 gap threat when no backup is configured.
   * @example ["none"]
   */
  backupMechanism?: string[];

  /**
   * Element-level: matches ChipBoundary.cryptoStandard, DataFlow.cryptoStandard,
   * or DataStore.cryptoStandard.
   * Used to generate CR 4.3 gap threat when crypto compliance is unassessed.
   * @example ["not_assessed"]
   */
  cryptoStandard?: string[];

  // ── DataFlow context ──────────────────────────────────────────────────────

  /**
   * Element-level: matches DataFlow.location (physical routing medium).
   * Used to trigger physical cable protection templates.
   * @example ["field_cable", "in_enclosure", "on_board"]
   */
  location?: string[];

  /**
   * Element-level: matches DataFlow.redundancy.
   * Used to generate DoS threat when safety-critical flow has no redundant path.
   * @example ["none"]
   */
  redundancy?: string[];

  /**
   * Element-level: matches DataFlow.safetyFunction.
   * Used to generate critical Tampering and DoS threats on safety-relevant flows.
   * @example ["emergency_stop", "safety_gate", "pressure_relief"]
   */
  safetyFunction?: string[];

  /**
   * Element-level: matches DataFlow.accessMode.
   * Used to generate Tampering threat on OT protocols with read_write access.
   * Unset counts as "read_write" (FX-7: unset = unknown, never the safe case).
   * @example ["read_write"]
   */
  accessMode?: string[];

  /**
   * Element-level: matches DataFlow.physicalPathProtection (multi-select since
   * schema 13 — any entry matches). Unset counts as "none" (FX-7).
   * @example ["none"]
   */
  physicalPathProtection?: string[];

  /**
   * Element-level: matches DataFlow.encryptionInTransit. Unset counts as
   * "none" (FX-7).
   * @example ["none"]
   */
  encryptionInTransit?: string[];

  /**
   * Element-level (0.22 item 6): Process / Multiprocess updateEncryption,
   * read where the field is shown (update-key-exposure.ts). Explicit values
   * only — unset matches nothing (D2).
   * @example ["none"]
   */
  updateEncryption?: string[];

  /**
   * Element-level (0.22 item 6): true = the key renewal exposes the keys —
   * in plain, or in an update explicitly not encrypted (D3); derived in
   * update-key-exposure.ts, read where the fields are shown.
   */
  keyRenewalExposed?: boolean;

  /**
   * Element-level (0.22 item 8): Process / Multiprocess updateDelivery, read
   * where the field is shown (update-key-exposure.ts). Explicit values only —
   * unset matches nothing (D8).
   * @example ["automatic"]
   */
  updateDelivery?: string[];

  /**
   * Element-level (0.22 item 8, D9): defaultCredentials / authenticatorChangeable,
   * read where shown (credential-exposure.ts). Explicit values only — unset
   * matches nothing.
   * @example ["universal"]
   */
  defaultCredentials?: string[];
  authenticatorChangeable?: string[];

  /**
   * Element-level (0.22 item 8, D9): true = logins can be guessed without a
   * limit — loginLockout or passwordStrength explicitly "none", each read
   * where shown (with the flows: MatchScope.visibility); derived in
   * credential-exposure.ts. Unset matches nothing.
   */
  bruteForceExposed?: boolean;

  // ── Transducer context (transducer-threat-catalogue-design.md §4.1, phase 1) ──
  // Matched against the element itself. Identity keys need the value; control
  // keys match an unset property as their weak value (FX-7).

  /** Sensor.stimulusDomain (identity). */
  stimulusDomain?: string[];
  /** Sensor.transductionPrinciple (identity). */
  transductionPrinciple?: string[];
  /** secondaryChannelCapabilities — any of the listed (identity). */
  secondaryChannel?: string[];
  /** Actuator.actuatorClass (identity). */
  actuatorClass?: string[];
  /** Sensor.signalAuthentication — unset = "none". */
  signalAuthentication?: string[];
  /** Sensor.plausibilityCheck — unset = "none". */
  plausibilityCheck?: string[];
  /** Sensor.redundancy — a key of its own, `redundancy` keeps its data-flow meaning; unset = "none". */
  sensorRedundancy?: string[];
  /** Sensor.lossDetection — unset = "none". */
  lossDetection?: string[];
  /** Actuator.commandAuthentication — unset = "none". */
  commandAuthentication?: string[];
  /** Actuator.safeState — unset = "none_defined". */
  safeState?: string[];
  /** Actuator.feedbackVerification — unset = "none". */
  feedbackVerification?: string[];
  /** Actuator.hardwareInterlock — unset = "none". */
  hardwareInterlock?: string[];

  // ── Scope (§4.2) ──────────────────────────────────────────────────────────

  /** The element's own type ("self is a Sensor") — interaction templates have no elementTypes. */
  elementType?: string[];
  /** Facts of the flow (per interaction: the data flow; per element: a transducer's inbound physical coupling). */
  edge?: EdgeContext;
  /** Facts of the other end of the flow. */
  peer?: PeerContext;
}

/** Context keys of the flow (transducer design §4.2). */
export interface EdgeContext {
  medium?: string[];
  /** unset = "passive_stimulus" */
  couplingMode?: string[];
  /** unset = "feasible" */
  injectability?: string[];
  /** unset = "uncontrolled" */
  controllability?: string[];
  messageType?: string[];
  location?: string[];
  /** unset = "none" */
  redundancy?: string[];
  protocol?: string[];
  safetyFunction?: string[];
  /** unset = "read_write" */
  accessMode?: string[];
  /** unset = "none" */
  encryptionInTransit?: string[];
  /** unset = "none" */
  physicalPathProtection?: string[];
}

/** Context keys of the other end of the flow (transducer design §4.2): its type and the transducer keys. */
export type PeerContext = Pick<
  TemplateContext,
  | "elementType"
  | "stimulusDomain"
  | "transductionPrinciple"
  | "secondaryChannel"
  | "actuatorClass"
  | "signalAuthentication"
  | "plausibilityCheck"
  | "sensorRedundancy"
  | "lossDetection"
  | "commandAuthentication"
  | "safeState"
  | "feedbackVerification"
  | "hardwareInterlock"
>;

// ==================== CONFIGURATION ====================

export interface ThreatConfiguration {
  activeMethod: StrideMethod;
  zeroTrustMode: boolean;
  showThreatActor: boolean;
  /**
   * Disables all STRIDE modulation — generates generic base categories only.
   * Useful for quick generation or debugging.
   * Replaces the former strategyOverride: StrategyType.
   */
  forceClassicMode?: boolean;
  /**
   * Enrichment provider configuration.
   * Phase E1: Mitre ATT&CK — maps STRIDE threats to ATT&CK techniques.
   * Phase E2: LLM — generates domain-specific threat descriptions.
   */
  enrichment?: {
    mitreEnabled?: boolean;
    llmEnabled?: boolean;
  };
  customElementTemplates: ElementTemplate[];
  customInteractionTemplates: InteractionTemplate[];
  /** Project mitigation catalog M-C-nnn (custom mitigation catalog CM-2). */
  customMitigations: ProjectMitigation[];
  /** Highest M-C number ever issued — ids are never reused. */
  customMitigationSeq?: number;
  customVerifications: VerificationEntry[];
}

export const DEFAULT_THREAT_CONFIGURATION: ThreatConfiguration = {
  activeMethod: "per-element",
  zeroTrustMode: false,
  showThreatActor: false,
  forceClassicMode: false,
  enrichment: {
    mitreEnabled: false,
    llmEnabled: false,
  },
  customElementTemplates: [],
  customInteractionTemplates: [],
  customMitigations: [],
  customVerifications: [],
};

// ==================== THREAT DATA ====================

export interface ThreatData {
  configuration: ThreatConfiguration;
  perElementTables: ThreatTable[];
  perInteractionTables: ThreatTable[];
  validation?: ThreatValidation;
  /**
   * Threat catalogue version each method's generated threats were last fully
   * (re)generated with (THREAT_CATALOG_VERSION, threat-catalog-version.ts).
   * Absent — files before 0.20, or a method never generated — counts as 1.
   * Optional and never written as a default (roadmap rule 5); not part of a
   * component snapshot (only the tables are).
   */
  catalogStamp?: ThreatCatalogStamp;
  lastModified: string;
}

export interface ThreatValidation {
  isComplete: boolean;
  errors: string[];
  warnings: string[];
  lastValidated: string;
}

// ==================== LEVELED DFD ====================

/** A data flow analysed on a parent level (leveled DFD §6.5). */
export interface ParentLevelFlowInfo {
  tfId: string;
  /** displayId and name */
  label: string;
  /** Endpoints the flow is analysed with. */
  from: string;
  to: string;
  /** ambiguous | dangling | unresolved */
  reason: "ambiguous" | "dangling" | "unresolved";
}

// ==================== PROJECT INTERFACE ====================

/** The language stored threat texts are written in (0.22 item 5a). */
export type ThreatTextLanguage = "en" | "de";

/** Where a threat's catalogue texts come from (threat-text-language.md §3). */
export interface ThreatTemplateRef {
  kind: "element" | "interaction";
  domain: string;
}

/**
 * A gap template that matches the threat's element but did not win its slot
 * (0.22 item 6, D1): its measures are proposed with the threat, its cause is
 * named with it. Kind + domain + id — the id alone repeats across domains
 * (embedded D-001 wins, gap D-001 is the further cause). Derived by the
 * generator; the text is resolved at display time in the reader's language.
 */
export interface ThreatFurtherCause extends ThreatTemplateRef {
  templateId: string;
}

export interface ThreatProjectData {
  id: string;
  name: string;
  threats: ThreatData | null;
  phaseStatus: PhaseStatusMap;
  dfdXml?: string;
  /**
   * pageIds of dfd.pages. A multi-page DFD whose pages are all adopted is
   * analysable (leveled-dfd-multi-diagram-design.md §11.2.1, Phase 2c-2).
   */
  dfdPageIds?: string[];
  dfdElements?: DFDElementReference[];
  dfdConnections?: DFDConnectionReference[];
  dfdPreviewImage?: string;
  /** Leveled DFD (D18): one thumbnail per page, Top first. */
  dfdPreviewPages?: import("shared").DFDPreviewPage[];
  /**
   * Leveled DFD (§6.5, 5j): data flows analysed on a parent level (state
   * "fallback") — their threats are provisional. Empty / absent: none.
   */
  dfdParentLevelFlows?: ParentLevelFlowInfo[];
  /**
   * Leveled DFD (Phase 6, D20): groups of the threat tables — one per
   * top-level decomposed multiprocess plus "Top level". Absent: as today.
   */
  dfdTableGroups?: import("shared").DfdTableGroups;
  assetIds?: string[];
  dfdGraph?: DFDGraphReference;
  assetDataRef?: AssetDataReference;
  info?: {
    tags: ProjectTags;
    /** The project language of the threat texts; absent = the UI language (0.22 item 5a). */
    language?: ThreatTextLanguage;
  };
  /** DFD state — used for mitigation coverage badges in Threat Dialog */
  dfd?: DFDReference | null;
  /**
   * Risk work attached to a threat, keyed by threat id. Built at the app layer
   * (features/threats ⊥ features/risks). Used to warn before an action would
   * drop a threat that carries a risk assessment. Optional: absent = unknown.
   */
  riskAttachments?: Record<string, ThreatRiskAttachment>;
  /**
   * EN 50742 (O18, 0.20 patch 28): the relevant interfaces and flows. A
   * threat on one of them may be dismissed ("not relevant") only with a
   * justification — the dialog asks for it, the findings list old cases.
   * Built at the app layer; absent = no EN 50742 project.
   */
  en50742RelevantAnchorIds?: ReadonlySet<string>;
  /**
   * Elements and flows whose threats come from elsewhere — the parts of an
   * imported component (multi-project TARA design v3 §7.1). No generator
   * runs on them; on a flow between such an element and another one only
   * the perspectives whose victim is the other element are generated
   * (interactionContext.victimRole). Built at the app layer. Absent: none.
   */
  excludedElementIds?: ReadonlySet<string>;
  /**
   * Threats of imported components per instance, read-only (patch 14) —
   * derived at the app layer, never part of `threats`.
   */
  importedThreatGroups?: readonly {
    key: string;
    label: string;
    threats: Threat[];
    /** Per threat: the component's decision, boundary flow, override (I3). */
    rows?: readonly ImportedThreatRow[];
    /** The component of the instance — its instances are shown together (I5). */
    componentKey?: string;
    componentLabel?: string;
    /** Instance prefix, e.g. "SD1". */
    prefix?: string;
  }[];
  lastModified: string;
}

/** An imported threat with the component's decision and the machine's override (I3). */
export interface ImportedThreatRow {
  threat: Threat;
  /** Id of the threat in the component — key of the override. */
  threatKey: string;
  componentRelevance: ThreatRelevance;
  /** On a boundary flow — the relevance may be overridden. */
  boundary: boolean;
  override?: { relevance: ThreatRelevance; rationale: string; date: string };
  /** The component changed its decision since the override. */
  stale?: boolean;
  /** The analysis method the threat belongs to (absent: shown in both). */
  method?: StrideMethod;
  /** Boundary-flow threat: the machine element at the flow's outer end in this instance. */
  counterpart?: string;
}

/** The machine's relevance decision on an imported boundary-flow threat (null = remove). */
export type ImportedRelevanceDecision = {
  relevance: ThreatRelevance;
  rationale: string;
  componentRelevance: ThreatRelevance;
} | null;

export interface ThreatRiskAttachment {
  /** Number of mitigations selected on the risk. */
  mitigationCount: number;
  /** The risk's label as the user sees it (R-<threat display id>). */
  riskLabel?: string;
  /**
   * Catalogue measures selected on the risk, by mitigation id: status and
   * linked ticket. A measure selected there cannot be marked "not
   * applicable" in the threat dialog (manual test 0.21, B4).
   */
  selectedMitigations?: Record<string, { status: string; ticketId?: string }>;
}

// ==================== SYNC STATUS ====================

export interface ThreatSyncStatus {
  inSync: boolean;
  missingInThreats: {
    elements: DFDElementReference[];
    dataFlows: DFDConnectionReference[];
  };
  orphanedThreats: {
    elementIds: string[];
    dataFlowIds: string[];
    threatIds: string[];
  };
  changedReferences: {
    elements: any[];
    dataFlows: any[];
  };
  summary: {
    missingElementCount: number;
    missingDataFlowCount: number;
    orphanedThreatCount: number;
    changedReferenceCount: number;
  };
  lastChecked: string;
}

export interface ThreatSyncResult {
  success: boolean;
  added: number;
  removed: number;
  updated: number;
  threatData?: ThreatData;
  error?: string;
}

// ==================== UPDATE RESULT ====================

export interface ThreatUpdateResult {
  threats: ThreatData;
  phaseStatus: PhaseStatusMap;
  lastModified: string;
}

// ==================== HELPERS ====================

export function createDefaultThreatData(): ThreatData {
  return {
    configuration: { ...DEFAULT_THREAT_CONFIGURATION },
    perElementTables: [],
    perInteractionTables: [],
    lastModified: new Date().toISOString(),
  };
}

export function getActiveThreatTables(
  threatData: ThreatData | null | undefined
): ThreatTable[] {
  if (!threatData?.configuration) return [];
  return threatData.configuration.activeMethod === "per-element"
    ? threatData.perElementTables ?? []
    : threatData.perInteractionTables ?? [];
}

export function createEmptyThreat(
  displayId: string,
  strideCategory: StrideCategory,
  trustBoundaryId: string | null,
  trustBoundaryName: string | null,
  trustBoundaryDisplayId: string | null,
  interactionContext?: any
): Threat {
  return {
    // Stable identity: a fresh UUID, independent of the display label. The
    // caller passes the human-readable label as `displayId`; identity is never
    // derived from it (that coupling was the renumber data-loss bug).
    id: crypto.randomUUID(),
    displayId,
    trustBoundaryId,
    trustBoundaryName,
    trustBoundaryDisplayId,
    strideCategory,
    sequenceNumber: 1,
    linkedElement: null,
    dataFlow: null,
    interactionContext,
    threatDescription: "",
    attackDescription: "",
    causeDescription: "",
    threatActor: "external",
    linkedAssetIds: [],
    source: "manual",
    proposedMitigations: [],
    proposedVerifications: [],
    relevance: "unrated",
    workflowStatus: "open",
    evalNote: undefined,
    relevanceOverridden: false,
    isTextCustomized: false,
    created: new Date().toISOString(),
    lastModified: new Date().toISOString(),
  };
}

export function isInterfaceTable(table: ThreatTable): boolean {
  // Detect by threat content — not by table name.
  // Interface tables are grouped under PhysicalBoundary or ChipBoundary
  // and can have any boundary name (e.g. "Device Boundary [DB]").
  // All threats in an interface table have linkedElement set; dataFlow is
  // null — interface threats and the threats of the boundary itself.
  // Every threat is checked, not only the first: a table filtered to a
  // subset (leveled DFD groups, D20) may start with a boundary threat and
  // must still render by element, not as an empty flow table.
  if (table.threats.length === 0) return false;
  return table.threats.every(
    (threat) => threat.dataFlow == null && threat.linkedElement != null,
  );
}

export function isInterfaceThreat(threat: Threat): boolean {
  return (
    threat.linkedElement != null &&
    threat.linkedElement.elementType === "Interface"
  );
}