// Snapshot hash test, reference 0.21 (roadmap-to-1.0.md rule 5; field-
// retirement-0-21-plan.md RC-10): a component TARA saved with 0.21 gives the
// same content hash with the current version — when loaded and after saving
// it again. Re-based once in 0.21, after every part of plan §5 A had landed:
// the field retirements (patch 02) changed the snapshot content on purpose
// (rule 4); the graph builder without side effects and the typed threat
// references turned out to change none (§5 B). The upgrade from 0.19 stays in
// component-snapshot-hash-0-19.test.ts.
//
// Reference: SmokeDetectorCase.tara.json — the 0.19 test fixture (TARAflow's
// own example, never a customer file) loaded and saved with the 0.21 build
// (schema 15) — and the snapshot + content hash the 0.21 import builds from it.
//
// When it fails: a migration or repair step writes into the parts of a
// component that go into the snapshot, or a new field is written as a default
// (rule 5: new fields optional, absent = default, never written). The snapshot
// test names the places. Until 1.0 no field carried in snapshots is retired
// (rule 4) — a failure here is a bug, not a planned refresh.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { componentSnapshotOfText } from "app/services/component-import/component-source";
import { serialiseProject } from "app/services/prepare-for-disk";
import { changedJsonPaths } from "features/audit/services/unlisted-changes";
import { canonicalStringify } from "shared/utils/tcs-canonical";

const DIR = join(__dirname, "../fixtures/component-0.21");
// line endings as TARAflow writes them: a Windows checkout (core.autocrlf)
// gives the committed file CRLF (CI 2026-12-05)
const COMPONENT_0_21 = readFileSync(join(DIR, "SmokeDetectorCase.tara.json"), "utf-8").replace(/\r\n/g, "\n");
const STORED_0_21 = JSON.parse(readFileSync(join(DIR, "SmokeDetectorCase.snapshot-0.21.json"), "utf-8")) as {
  contentHash: string;
  snapshot: unknown;
};

function snapshotOf(text: string) {
  const result = componentSnapshotOfText(text);
  if (!result.ok) throw new Error(`component not readable: ${result.error} ${result.detail ?? ""}`);
  return result;
}

describe("component snapshot hash — reference 0.21 (rule 5, plan RC-10)", () => {
  it("the reference is a file of schema 15 and the hash 0.21 recorded", () => {
    expect(JSON.parse(COMPONENT_0_21).schemaVersion).toBe(15);
    expect(STORED_0_21.contentHash).toBe("076e60c10b01");
  });

  it("loaded with the current version: the content hash of 0.21", () => {
    expect(snapshotOf(COMPONENT_0_21).contentHash).toBe(STORED_0_21.contentHash);
  });

  it("saved again with the current version and loaded: still the hash of 0.21; the save is byte-stable", () => {
    const saved = serialiseProject(snapshotOf(COMPONENT_0_21).project);
    expect(snapshotOf(saved).contentHash).toBe(STORED_0_21.contentHash);
    expect(saved).toBe(COMPONENT_0_21);
  });

  it("the snapshot itself equals the one 0.21 stored (names the places on failure)", () => {
    const now = JSON.parse(canonicalStringify(snapshotOf(COMPONENT_0_21).snapshot));
    const then = JSON.parse(canonicalStringify(STORED_0_21.snapshot));
    expect(changedJsonPaths(then, now)).toEqual([]);
  });

  it("the 0.19 component upgraded to 0.21 gives the 0.21 reference (the one planned refresh, RC-9)", () => {
    const upgraded = snapshotOf(readFileSync(join(__dirname, "../fixtures/component-0.19/SmokeDetectorCase.tara.json"), "utf-8"));
    expect(upgraded.contentHash).toBe(STORED_0_21.contentHash);
  });
});
