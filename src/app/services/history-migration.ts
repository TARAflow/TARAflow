// ==================== HISTORY — THE TWO VERSIONS OF A COMMIT (R-17 step 4a) ====================
// The audit history compares the project file at <c>^ with <c> ("Changes of
// this commit", features/audit/services/audit-history.ts). The audit feature
// gets the migrations through this callback (feature independence).
//
// Both versions are migrated only when the migration keeps the ids: the
// migrations 4→5, 5→6 and 6→7 give records random UUIDs, so two versions of
// a file before schema 7 migrated one by one have different ids and every
// record would look new. Such a pair is compared as committed — the DiffService
// reads it as far as the old shape allows; the uncovered fields come from the
// committed text either way. Guard: history-migration.test.ts migrates every
// fixture of schema ≥ 7 twice and expects the same project.

import type { Project } from "../models/project-types";
import { parseAndRepair } from "./migration-service";

/** From this schema on, migrating a file twice gives the same ids. */
export const STABLE_ID_SCHEMA = 7;

const schemaOf = (raw: unknown): number => {
  const v = (raw as { schemaVersion?: unknown } | null)?.schemaVersion;
  return typeof v === "number" ? v : 0;
};

export function migrateCommitPair(before: unknown | null, after: unknown): { before: Project | null; after: Project | null } {
  const stable = schemaOf(after) >= STABLE_ID_SCHEMA && (before === null || schemaOf(before) >= STABLE_ID_SCHEMA);
  const one = (raw: unknown | null): Project | null => {
    if (raw === null || typeof raw !== "object") return null;
    return stable ? parseAndRepair(raw) : (raw as Project);
  };
  return { before: one(before), after: one(after) };
}
