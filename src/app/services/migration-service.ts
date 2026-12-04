// ==================== MIGRATION SERVICE ====================
// Single Responsibility: schema repair and data migration.
// No I/O, no storage — pure data transformation.
// Imported by ProjectRepository; never by UI components directly.

import { repairHazardAssetRefs } from "./repair-hazard-asset-refs";
import { repairStoredThreatTexts } from "./repair-threat-texts";
import { repairElementRelationGroups } from "./repair-element-relation-groups";
import {
  migrateProjectTags,
  EMPTY_PROJECT_TAGS,
} from "../../shared/models/project-tags";
import type { PhaseStatus, PhaseStatusMap } from "shared";
import type { ProjectSettingsData } from "features/overview";
import { DEFAULT_REGULATION_PRESET } from "shared";
import type { Project } from "../models/project-types";
import { migrateRiskData } from "../../features/risks/models/risk-assessment-types";
import { CURRENT_SCHEMA_VERSION } from "./schema-version";
import { carryVerifications, verificationStateHash } from "./verification-state";
import {
  migrate_0_to_1,
  migrate_1_to_2,
  migrate_2_to_3,
  migrate_3_to_4,
  migrate_4_to_5,
  migrate_5_to_6,
  migrate_6_to_7,
  migrate_7_to_8,
  migrate_8_to_9,
  migrate_9_to_10,
  migrate_10_to_11,
  migrate_11_to_12,
  migrate_12_to_13,
  migrate_13_to_14,
  migrate_14_to_15,
} from "./versions";
import { normalizeThreatTables } from "../../features/threats/services/threat-table-normalize";
import { dropRetiredAssetFields } from "./drop-retired-asset-fields";
import { freezeComponentSnapshots } from "./component-import/snapshot-freeze";


// ==================== DEFAULTS ====================
// Single source of truth — previously duplicated across StorageService,
// ProjectService, and repairProject.

export const DEFAULT_PHASE_STATUS: PhaseStatusMap = {
  0: "not-started",
  1: "not-started",
  2: "not-started",
  3: "not-started",
  4: "not-started",
  5: "not-started",
  6: "not-started",
  7: "not-started",
  8: "not-started",
  9: "not-started",
};

export const DEFAULT_SETTINGS: ProjectSettingsData = {
  strictMode: false,
  autoSave: true,
  autoSaveInterval: 2,
  regulationPreset: DEFAULT_REGULATION_PRESET,
};

// ==================== VALIDATION ====================

/**
 * Minimal structural check — is this object a recognisable Project?
 * Returns true even for incomplete projects so repair() can fill gaps.
 * Only returns false for truly unrecoverable objects (no id, no info).
 */
export function isRecognisableProject(raw: any): boolean {
  return (
    raw != null &&
    typeof raw.id === "string" &&
    raw.id.length > 0 &&
    raw.info != null &&
    typeof raw.info.name === "string"
  );
}

/**
 * Full validity check — all required fields present and correct type.
 * Used to decide whether repair() is needed.
 */
export function isValidProject(raw: any): raw is Project {
  return (
    isRecognisableProject(raw) &&
    raw.phaseStatus != null &&
    typeof raw.phaseStatus[0] !== "undefined"
  );
}

// ==================== REPAIR ====================

/**
 * Fill in missing fields with safe defaults.
 * Returns null only if the object is fundamentally unrecoverable
 * (no id or no info.name).
 *
 * Keep this function pure — no I/O, no side effects.
 */
export function repairProject(raw: any): Project | null {
  if (!isRecognisableProject(raw)) {
    console.warn(
      "[MigrationService] Cannot repair project — missing id or info.name:",
      raw,
    );
    return null;
  }

  const now = new Date().toISOString();

  const repaired: Project = {
    schemaVersion: raw.schemaVersion ?? 0,
    id: raw.id,
    info: {
      ...raw.info,
      tags: migrateProjectTags(raw.info.tags ?? []),
      team: raw.info.team ?? [],
      lastModified: raw.info.lastModified ?? now,
    },
    lastOpened: raw.lastOpened ?? now,
    currentPhase: raw.currentPhase ?? 0,
    strideMethod: raw.strideMethod ?? null,
    methodSelected: raw.methodSelected ?? false,
    phaseStatus: {
      0: raw.phaseStatus?.[0] ?? "not-started",
      1: raw.phaseStatus?.[1] ?? "not-started",
      2: raw.phaseStatus?.[2] ?? "not-started",
      3: raw.phaseStatus?.[3] ?? "not-started",
      4: raw.phaseStatus?.[4] ?? "not-started",
      5: raw.phaseStatus?.[5] ?? "not-started",
      6: raw.phaseStatus?.[6] ?? "not-started",
      7: raw.phaseStatus?.[7] ?? "not-started",
      8: raw.phaseStatus?.[8] ?? "not-started",
      9: raw.phaseStatus?.[9] ?? "not-started",
    },
    settings: {
      strictMode: raw.settings?.strictMode ?? DEFAULT_SETTINGS.strictMode,
      autoSave: raw.settings?.autoSave ?? DEFAULT_SETTINGS.autoSave,
      autoSaveInterval:
        raw.settings?.autoSaveInterval ?? DEFAULT_SETTINGS.autoSaveInterval,
      regulationPreset:
        raw.settings?.regulationPreset ?? DEFAULT_SETTINGS.regulationPreset,
      // the analyst's explicit choice is kept; absent = by the EN 50742 tag
      ...(typeof raw.settings?.dfdBadges === "boolean" ? { dfdBadges: raw.settings.dfdBadges } : {}),
    },
    status: raw.status ?? "draft",
    hazards: raw.hazards ?? null,
    dfd: raw.dfd ?? null,
    assets: raw.assets ?? null,
    threats: raw.threats ?? null,
    risks: raw.risks ?? null,
    attackTrees: raw.attackTrees ?? null,
    documentation: raw.documentation ?? null,
    audit: raw.audit ?? null,
    integration: raw.integration ?? null,
    // Optional project-level data — kept as they are (a repair must not
    // drop what it does not rebuild).
    ...(raw.sourceBindings ? { sourceBindings: raw.sourceBindings } : {}),
    ...(raw.itemDefinition ? { itemDefinition: raw.itemDefinition } : {}),
    ...(raw.cybersecurityConcept ? { cybersecurityConcept: raw.cybersecurityConcept } : {}),
    ...(raw.compliance ? { compliance: raw.compliance } : {}),
    ...(raw.components ? { components: raw.components } : {}),
    isOpen: raw.isOpen ?? false,
    hasUnsavedChanges: false,
    filePath: raw.filePath,
  };

  return repaired;
}

// ==================== SCHEMA MIGRATIONS ====================

/**
 * Result of the migration pipeline.
 * `migrated` is true when the schema version was bumped — the caller
 * should save the file immediately and optionally show a UI notice.
 */
export interface MigrationResult {
  project: Project;
  migrated: boolean;
  fromVersion: number;
}

// ==================== MIGRATION PIPELINE ====================

/**
 * Apply all required schema migrations to bring a raw project to
 * CURRENT_SCHEMA_VERSION.
 *
 * Returns the migrated data plus a flag indicating whether any migration
 * was applied — the caller (ProjectRepository) uses this to decide whether
 * to write the file back to disk and show a UI notice.
 */
/**
 * Schema migrations declared to keep the analysis content — what the TARA
 * verification hash covers (app/services/verification-state.ts) — unchanged,
 * keyed by the version they migrate TO. Only these let a recorded TARA
 * verification be re-sealed on load; any other migration makes it ask to be
 * confirmed again. Declare a migration here only when it changes the form
 * of the data, never a value of the analysis (review 2026-10-30). Files
 * before schema 11 hold no verification, so nothing before 12 is listed.
 *   12  version fence for project.compliance; defaultDenyPolicy "x" → ["x"]
 *       (multi-select, 1:1 — P-1) (0.17.0-beta)
 */
export const ANALYSIS_PRESERVING_MIGRATIONS: ReadonlySet<number> = new Set<number>([12]);

/**
 * From this schema on, a migration reports per file whether it changed an
 * analysis value (model-coverage-implementation-plan.md §6, K-9) instead of
 * being declared above: a step that changes values only in some files
 * (e.g. FX-6 path keys only where an attack tree has an AND gate) does not
 * invalidate the verification of every other file.
 */
const FIRST_REPORTING_VERSION = 13;

export function applyMigrations(raw: any): {
  data: any;
  migrated: boolean;
  fromVersion: number;
  /** The versions migrated to, in order. */
  applied: number[];
  /** Every migration that ran kept the analysis values of this file (declared or reported, K-9). */
  analysisPreserved: boolean;
} {
  const fromVersion: number = raw.schemaVersion ?? 0;
  let data = raw;
  let migrated = false;
  /** Versions ≥ 13 whose migration reported an analysis change for this file. */
  const changedBy: number[] = [];

  if (fromVersion < 1) {
    data = migrate_0_to_1(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 2) {
    data = migrate_1_to_2(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 3) {
    data = migrate_2_to_3(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 4) {
    data = migrate_3_to_4(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 5) {
    data = migrate_4_to_5(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 6) {
    data = migrate_5_to_6(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 7) {
    data = migrate_6_to_7(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 8) {
    data = migrate_7_to_8(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 9) {
    data = migrate_8_to_9(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 10) {
    data = migrate_9_to_10(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 11) {
    data = migrate_10_to_11(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 12) {
    data = migrate_11_to_12(data);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 13) {
    const step = migrate_12_to_13(data);
    data = step.data;
    if (step.analysisChanged) changedBy.push(13);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 14) {
    const step = migrate_13_to_14(data);
    data = step.data;
    if (step.analysisChanged) changedBy.push(14);
    migrated = true;
  }

  if ((data.schemaVersion ?? 0) < 15) {
    const step = migrate_14_to_15(data);
    data = step.data;
    if (step.analysisChanged) changedBy.push(15);
    migrated = true;
  }

  // Add future version checks here:
  // if ((data.schemaVersion ?? 0) < 2) { data = migrate_1_to_2(data); migrated = true; }

  // Guard: after all migrations the version must match CURRENT_SCHEMA_VERSION.
  // If it does not, the file was saved by a newer version of TARAflow that
  // this build does not know how to handle.
  if (data.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported schema version: ${data.schemaVersion}. ` +
        `This version of TARAflow supports up to schema v${CURRENT_SCHEMA_VERSION}. ` +
        `Please update TARAflow to open this project.`,
    );
  }

  const applied: number[] = [];
  for (let v = fromVersion + 1; v <= CURRENT_SCHEMA_VERSION; v++) applied.push(v);
  const analysisPreserved = applied.every((v) => (v >= FIRST_REPORTING_VERSION ? !changedBy.includes(v) : ANALYSIS_PRESERVING_MIGRATIONS.has(v)));
  return { data, migrated, fromVersion, applied, analysisPreserved };
}

// ==================== LEGACY DATA MIGRATIONS ====================
// These run regardless of schemaVersion — they fix data format issues
// that existed before schemaVersion was introduced.

/**
 * Apply all legacy data migrations (tag format, risk data schema).
 * Safe to call on already-migrated projects (idempotent).
 */
export function applyLegacyMigrations(raw: any): any {
  let data = raw;

  // Migrate legacy string[] tags → ProjectTags object
  if (Array.isArray(data.info?.tags)) {
    data = {
      ...data,
      info: { ...data.info, tags: migrateProjectTags(data.info.tags) },
    };
  }

  // Tags are never rewritten on load (review 2026-11-21): a stored alias
  // ("EN50742_A", the bare "EN 50742") is read by methodTagOf; rewriting it
  // would change the file and a component's snapshot hash (about.tags).

  // Migrate risk data schema
  if (data.risks) {
    data = { ...data, risks: migrateRiskData(data.risks) };
  }

  // Repair threat tables: dissolve legacy element-keyed/untitled tables into
  // their trust-boundary table, align manual threats with their table, make
  // manual labels unique. Version-independent on purpose — it repairs data
  // written by any older build, and is a no-op (same arrays) on clean files.
  if (data.threats) {
    const repair = (tables: any) =>
      Array.isArray(tables) ? normalizeThreatTables(tables) : tables;
    const perElementTables = repair(data.threats.perElementTables);
    const perInteractionTables = repair(data.threats.perInteractionTables);
    if (
      perElementTables !== data.threats.perElementTables ||
      perInteractionTables !== data.threats.perInteractionTables
    ) {
      data = {
        ...data,
        threats: { ...data.threats, perElementTables, perInteractionTables },
      };
    }
  }

  // Threat / risk text stored as an unresolved i18n key (0.20 patch 30,
  // persisted-threat-text-fix.md): resolved again from the catalog.
  // Idempotent; no-op on clean files.
  data = repairStoredThreatTexts(data);

  // Repair hazard edges orphaned by the 5 → 6 asset identity split (they
  // still point at the old readable label, now the displayId). Idempotent;
  // no-op on clean files and on pre-v6 files.
  data = repairHazardAssetRefs(data);

  // Element → asset relations take their asset's group (B15: service "uses"
  // and physical "accesses" were stored as system / infrastructure).
  // Idempotent; no-op on clean files.
  data = repairElementRelationGroups(data);

  return data;
}

// ==================== FULL PIPELINE ====================

/**
 * Complete pipeline for loading any project file:
 * 1. Apply legacy data migrations (idempotent)
 * 2. Apply schema version migrations
 * 3. Validate and repair missing fields
 *
 * Returns null only if the object is fundamentally unrecoverable.
 */
/**
 * `dropped` with the verifications of `read` that matched it re-keyed to the
 * state without the retired fields; `dropped` itself when nothing was dropped.
 */
function rekeyVerifications(read: any, dropped: any): any {
  if (dropped === read) return dropped;
  const entries = dropped?.cybersecurityConcept?.verifications;
  if (!entries?.length) return dropped;
  const before = verificationStateHash(read);
  const after = verificationStateHash(dropped);
  return {
    ...dropped,
    cybersecurityConcept: {
      ...dropped.cybersecurityConcept,
      verifications: entries.map((e: any) => (e?.stateHash === before ? { ...e, stateHash: after } : e)),
    },
  };
}

export function parseAndRepair(raw: any): Project | null {
  return parseAndRepairWithMetadata(raw)?.project ?? null;
}

/**
 * Full pipeline with migration metadata — used by ProjectRepository
 * to decide whether to write back and show a UI notice.
 */
export function parseAndRepairWithMetadata(input: any): MigrationResult | null {
  // Step 0: retired fields (0.19: the asset protection need; 0.21: the last
  // batch, values kept as note lines) — never analysis content, so a
  // verification of the file as read stays valid: it is re-keyed to the
  // state without them (drop-retired-asset-fields.ts).
  const raw = rekeyVerifications(input, dropRetiredAssetFields(input));

  // Hash of the analysis as read — before anything touches it (step 4).
  const hasVerifications = !!raw?.cybersecurityConcept?.verifications?.length;
  const readHash = hasVerifications ? verificationStateHash(raw) : "";

  // Step 1: legacy migrations (never declared analysis-preserving)
  let data = applyLegacyMigrations(raw);
  const legacyKept = !hasVerifications || verificationStateHash(data) === readHash;

  // Step 2: schema migrations
  const {
    data: migrated,
    migrated: wasMigrated,
    fromVersion,
    analysisPreserved,
  } = applyMigrations(data);
  data = migrated;
  const migratedHash = hasVerifications ? verificationStateHash(data) : "";

  // Step 3: validate + repair
  let project: Project | null;
  if (isValidProject(data)) {
    project = data as Project;
  } else {
    project = repairProject(data);
  }

  if (!project) return null;

  // Step 4: a verification of the file as read is carried over the
  // conversion only where it is declared analysis-preserving; otherwise it
  // asks to be confirmed again (verification-state.ts, review 2026-10-30).
  if (hasVerifications) {
    project = carryVerifications(
      project,
      { read: readHash, migrated: migratedHash, loaded: verificationStateHash(project) },
      legacyKept && analysisPreserved,
    );
  }

  // Imported component snapshots are hashed: frozen in development and tests (6b).
  freezeComponentSnapshots(project);
  return { project, migrated: wasMigrated, fromVersion };
}