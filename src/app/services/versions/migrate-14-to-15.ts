/**
 * Migrate schema version 14 → 15 (0.21).
 *
 * Version fence — no data change (doc/design/InProgress/Release/field-
 * retirement-0-21-plan.md RC-7; decision 15 as refined: a fence when an
 * older release would misread or drop new fields). The one fence of 0.21
 * (roadmap §3.2 cut line), for:
 *   - the field retirements of 0.21 (R-5) — done by the drop step before
 *     every migration (drop-retired-asset-fields.ts), not here; a value
 *     kept as a line in the notes;
 *   - the dismissed marker on proposed mitigations / verifications — an
 *     older release drops it on the next regeneration;
 *   - the hazard edge `mitigates` — an older release misreads it.
 *
 * Reports per file (K-9): a fence never changes an analysis value.
 * Runs once per file through the version gate in migration-service.
 */
export function migrate_14_to_15(data: any): { data: any; analysisChanged: boolean } {
  return { data: { ...data, schemaVersion: 15 }, analysisChanged: false };
}
