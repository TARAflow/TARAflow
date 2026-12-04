// src/tests/unit/app/services/migrate_14_to_15.test.ts
//
// Schema 15 (0.21, field-retirement-0-21-plan.md RC-7): the one fence of
// 0.21 — no data change, the analysis is kept (a TARA verification is
// re-sealed). The retired fields are dropped by the step before every
// migration, not here (retired-fields-0-21.test.ts).

import { describe, expect, it } from "vitest";
import { migrate_14_to_15 } from "app/services/versions";
import { applyMigrations } from "app/services/migration-service";
import { CURRENT_SCHEMA_VERSION } from "app/services/schema-version";

describe("migrate_14_to_15", () => {
  it("only bumps the version and reports no analysis change", () => {
    const input = { schemaVersion: 14, info: { name: "x" }, dfd: { elements: [] } };
    const { data, analysisChanged } = migrate_14_to_15(input);
    expect(data).toEqual({ ...input, schemaVersion: 15 });
    expect(analysisChanged).toBe(false);
  });

  it("is the current schema", () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(15);
  });

  it("a schema-14 file migrates to 15 with its analysis preserved", () => {
    const r = applyMigrations({ schemaVersion: 14, info: { name: "x" } });
    expect(r.data.schemaVersion).toBe(15);
    expect(r.applied).toEqual([15]);
    expect(r.analysisPreserved).toBe(true);
  });

  it("a file from a newer TARAflow is refused", () => {
    expect(() => applyMigrations({ schemaVersion: 16 })).toThrow(/Unsupported schema version: 16/);
  });
});
