// R-17 step 4a: the app's pair migration for "Changes of this commit" —
// migrated only where migrating twice gives the same ids (schema ≥ 7).

import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { STABLE_ID_SCHEMA, migrateCommitPair } from "app/services/history-migration";
import { parseAndRepair } from "app/services/migration-service";
import { CURRENT_SCHEMA_VERSION } from "app/services/schema-version";

const FIXTURES = join(__dirname, "../../../fixtures");
function taraFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return taraFiles(path);
    return name.endsWith(".tara.json") ? [path] : [];
  });
}
const fixtures = taraFiles(FIXTURES).map((path) => ({ path, raw: JSON.parse(readFileSync(path, "utf8")) }));

describe("migrateCommitPair", () => {
  it("guard: every fixture of schema ≥ STABLE_ID_SCHEMA migrates to the same project twice", () => {
    const stable = fixtures.filter((f) => (f.raw.schemaVersion ?? 0) >= STABLE_ID_SCHEMA);
    expect(stable.length).toBeGreaterThan(2);
    for (const f of stable) {
      const once = parseAndRepair(structuredClone(f.raw));
      const twice = parseAndRepair(structuredClone(f.raw));
      expect(JSON.stringify(twice), f.path).toBe(JSON.stringify(once));
    }
  });

  it("the premise: a file before schema 7 gets other ids on each migration", () => {
    const old = fixtures.find((f) => (f.raw.schemaVersion ?? 0) < 5 && f.raw.assets?.assets?.length);
    expect(old).toBeDefined();
    const a = parseAndRepair(structuredClone(old!.raw)) as { assets: { assets: { id: string }[] } };
    const b = parseAndRepair(structuredClone(old!.raw)) as { assets: { assets: { id: string }[] } };
    expect(a.assets.assets[0].id).not.toBe(b.assets.assets[0].id);
  });

  it("both versions of schema ≥ 7: migrated to today's schema", () => {
    const f = fixtures.find((x) => x.raw.schemaVersion === STABLE_ID_SCHEMA)!;
    const { before, after } = migrateCommitPair(structuredClone(f.raw), structuredClone(f.raw));
    expect(before?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(after?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it("a version before schema 7 on either side: both as committed", () => {
    const old = fixtures.find((x) => x.raw.schemaVersion === 2)!.raw;
    const newer = fixtures.find((x) => x.raw.schemaVersion === 15)!.raw;
    const pair = migrateCommitPair(old, newer);
    expect(pair.before).toBe(old);
    expect(pair.after).toBe(newer);
  });

  it("the file new at the commit: before null; not an object → null", () => {
    expect(migrateCommitPair(null, "text").after).toBeNull();
    const f = fixtures.find((x) => x.raw.schemaVersion === 15)!.raw;
    expect(migrateCommitPair(null, structuredClone(f)).before).toBeNull();
  });
});
