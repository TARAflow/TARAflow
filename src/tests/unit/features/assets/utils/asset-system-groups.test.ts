// src/tests/unit/features/assets/utils/asset-system-groups.test.ts
//
// Asset tab grouped by system asset (asset-tab-system-grouping-design.md,
// FR-G1, rules R1 – R9 as decided 2026-12-08).

import { describe, it, expect } from "vitest";
import type { A2ARelation, A2ARelationType } from "shared";
import {
  systemGroupsOf,
  type SystemGroupAsset,
  type SystemGroupSection,
} from "features/assets/utils/asset-system-groups";

const asset = (displayId: string, assetGroup: string, importedFrom?: string): SystemGroupAsset => ({
  id: `id-${displayId}`,
  displayId,
  assetGroup,
  ...(importedFrom ? { importedFrom } : {}),
});

let n = 0;
const rel = (source: string, type: A2ARelationType, target: string): A2ARelation => ({
  id: `r${++n}`,
  sourceAssetId: `id-${source}`,
  targetAssetId: `id-${target}`,
  relationType: type,
});

/** Compact picture: section key → "displayId@depth" (+ "*" when shared). */
function picture(sections: SystemGroupSection<SystemGroupAsset>[]): Record<string, string[]> {
  return Object.fromEntries(
    sections.map((s) => [
      s.key.replace(/id-/g, ""),
      s.rows.map((r) => `${r.asset.displayId}@${r.depth}${r.shared ? "*" : ""}`),
    ]),
  );
}

describe("systemGroupsOf", () => {
  it("system with its functions (R2), processes (R3) and held data (R5)", () => {
    const assets = [
      asset("SY-001", "system"),
      asset("FU-002", "function"),
      asset("FU-001", "function"),
      asset("PR-001", "process"),
      asset("DA-001", "data"),
    ];
    const relations = [
      rel("SY-001", "implements", "FU-001"),
      rel("FU-002", "implemented_by", "SY-001"),
      rel("PR-001", "runs_on", "SY-001"),
      rel("DA-001", "held_by", "SY-001"),
    ];
    expect(picture(systemGroupsOf(assets, relations))).toEqual({
      "system:SY-001": ["SY-001@0", "FU-001@1", "FU-002@1", "PR-001@1", "DA-001@1"],
    });
  });

  it("data a function uses is not assigned without held_by — no guessing (R4 dropped)", () => {
    const assets = [asset("SY-001", "system"), asset("FU-001", "function"), asset("DA-001", "data"), asset("DA-002", "data")];
    const relations = [
      rel("SY-001", "implements", "FU-001"),
      rel("DA-001", "required_by", "FU-001"),
      rel("DA-002", "configures", "FU-001"),
      rel("FU-001", "creates", "DA-002"),
      rel("DA-001", "configures", "SY-001"),
    ];
    expect(picture(systemGroupsOf(assets, relations))).toEqual({
      "system:SY-001": ["SY-001@0", "FU-001@1"],
      not_assigned: ["DA-001@0", "DA-002@0"],
    });
  });

  it("an asset in two systems appears in each, marked shared, and once in Shared (R6)", () => {
    const assets = [asset("SY-001", "system"), asset("SY-002", "system"), asset("DA-001", "data"), asset("FU-001", "function")];
    const relations = [
      rel("DA-001", "held_by", "SY-001"),
      rel("DA-001", "held_by", "SY-002"),
      rel("SY-002", "implements", "FU-001"),
    ];
    expect(picture(systemGroupsOf(assets, relations))).toEqual({
      "system:SY-001": ["SY-001@0", "DA-001@1*"],
      "system:SY-002": ["SY-002@0", "FU-001@1", "DA-001@1*"],
      shared: ["DA-001@0*"],
    });
  });

  it("a function without a system and a system without members (R7)", () => {
    const assets = [asset("SY-001", "system"), asset("FU-001", "function"), asset("PR-001", "process")];
    expect(picture(systemGroupsOf(assets, []))).toEqual({
      "system:SY-001": ["SY-001@0"],
      not_assigned: ["FU-001@0", "PR-001@0"],
    });
  });

  it("integrates: a sub-system one level deep, deeper ones under the topmost system (R1, G5)", () => {
    const assets = [
      asset("SY-001", "system"),
      asset("SY-002", "system"),
      asset("SY-003", "system"),
      asset("FU-001", "function"),
      asset("FU-002", "function"),
    ];
    const relations = [
      rel("SY-001", "integrates", "SY-002"),
      rel("SY-002", "integrates", "SY-003"),
      rel("SY-001", "implements", "FU-001"),
      rel("SY-003", "implements", "FU-002"),
    ];
    expect(picture(systemGroupsOf(assets, relations))).toEqual({
      "system:SY-001": ["SY-001@0", "FU-001@1", "SY-002@1", "SY-003@1", "FU-002@2"],
    });
  });

  it("an asset of a system and of its sub-system appears once in the section", () => {
    const assets = [asset("SY-001", "system"), asset("SY-002", "system"), asset("FU-001", "function")];
    const relations = [
      rel("SY-001", "integrates", "SY-002"),
      rel("SY-001", "implements", "FU-001"),
      rel("SY-002", "implements", "FU-001"),
    ];
    expect(picture(systemGroupsOf(assets, relations))).toEqual({
      "system:SY-001": ["SY-001@0", "FU-001@1*", "SY-002@1"],
      shared: ["FU-001@0*"],
    });
  });

  it("a sub-system integrated by two systems is shared; an integrates cycle stays visible", () => {
    const shared = systemGroupsOf(
      [asset("SY-001", "system"), asset("SY-002", "system"), asset("SY-003", "system")],
      [rel("SY-001", "integrates", "SY-003"), rel("SY-002", "integrates", "SY-003")],
    );
    expect(picture(shared)).toEqual({
      "system:SY-001": ["SY-001@0", "SY-003@1*"],
      "system:SY-002": ["SY-002@0", "SY-003@1*"],
      shared: ["SY-003@0*"],
    });
    const cycle = systemGroupsOf(
      [asset("SY-001", "system"), asset("SY-002", "system")],
      [rel("SY-001", "integrates", "SY-002"), rel("SY-002", "integrates", "SY-001")],
    );
    const rows = cycle.flatMap((s) => s.rows.map((r) => r.asset.displayId));
    expect(new Set(rows)).toEqual(new Set(["SY-001", "SY-002"]));
  });

  it("imported assets no rule assigns fall back to their component instance (R8)", () => {
    const assets = [
      asset("SY-001", "system"),
      asset("FU-001", "function"),
      asset("SDC1:FU-001", "function", "SDC1 · Smoke Detector Case"),
      asset("SDC1:DA-001", "data", "SDC1 · Smoke Detector Case"),
      asset("SDC1:DA-002", "data", "SDC1 · Smoke Detector Case"),
    ];
    const relations = [rel("SY-001", "implements", "FU-001"), rel("SDC1:DA-002", "held_by", "SY-001")];
    expect(picture(systemGroupsOf(assets, relations))).toEqual({
      "system:SY-001": ["SY-001@0", "FU-001@1", "SDC1:DA-002@1"],
      "instance:SDC1 · Smoke Detector Case": ["SDC1:FU-001@0", "SDC1:DA-001@0"],
    });
  });

  it("the other asset groups keep their own sections (R9), in a fixed order", () => {
    const assets = [
      asset("HU-001", "human"),
      asset("IN-001", "infrastructure"),
      asset("PH-002", "physical"),
      asset("PH-001", "physical"),
      asset("SV-001", "service"),
    ];
    expect(picture(systemGroupsOf(assets, [rel("SV-001", "integrates_with", "IN-001")]))).toEqual({
      "group:infrastructure": ["IN-001@0"],
      "group:physical": ["PH-001@0", "PH-002@0"],
      "group:service": ["SV-001@0"],
      "group:human": ["HU-001@0"],
    });
  });

  it("ignores relations to deleted assets and relations between the wrong groups", () => {
    const assets = [asset("SY-001", "system"), asset("FU-001", "function"), asset("DA-001", "data")];
    const relations = [
      rel("SY-GONE", "implements", "FU-001"),
      rel("DA-001", "held_by", "SY-GONE"),
      rel("SY-001", "integrates", "SY-GONE"),
      rel("FU-001", "held_by", "SY-001"), // only data is held
      rel("SY-001", "implements", "DA-001"), // only functions are implemented
    ];
    expect(picture(systemGroupsOf(assets, relations))).toEqual({
      "system:SY-001": ["SY-001@0"],
      not_assigned: ["FU-001@0", "DA-001@0"],
    });
  });

  it("sections in order — systems, Shared, instances, Not assigned, other groups; empty project", () => {
    const assets = [
      asset("HU-001", "human"),
      asset("DA-009", "data"),
      asset("SY-010", "system"),
      asset("SY-002", "system"),
      asset("FU-001", "function", "B · Two"),
      asset("FU-002", "function", "A · One"),
      asset("DA-001", "data"),
    ];
    const relations = [rel("DA-001", "held_by", "SY-002"), rel("DA-001", "held_by", "SY-010")];
    expect(systemGroupsOf(assets, relations).map((s) => s.key.replace(/id-/g, ""))).toEqual([
      "system:SY-002",
      "system:SY-010",
      "shared",
      "instance:A · One",
      "instance:B · Two",
      "not_assigned",
      "group:human",
    ]);
    expect(systemGroupsOf([], [])).toEqual([]);
  });

  it("every asset appears at least once; only shared ones more than once", () => {
    const assets = [
      asset("SY-001", "system"),
      asset("SY-002", "system"),
      asset("FU-001", "function"),
      asset("DA-001", "data"),
      asset("DA-002", "data", "X · Comp"),
      asset("HU-001", "human"),
    ];
    const relations = [rel("SY-001", "implements", "FU-001"), rel("SY-002", "implements", "FU-001"), rel("DA-001", "held_by", "SY-001")];
    const rows = systemGroupsOf(assets, relations).flatMap((s) => s.rows);
    for (const a of assets) {
      const count = rows.filter((r) => r.asset.id === a.id).length;
      expect(count, a.displayId).toBe(a.displayId === "FU-001" ? 3 : 1);
    }
  });
});
