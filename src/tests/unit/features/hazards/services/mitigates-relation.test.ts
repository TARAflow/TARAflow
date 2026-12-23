// The hazard edge `mitigates` (0.21, safety-function-barrier-design.md M1,
// step 1; cut line row 1 — it shares the schema fence 14 → 15): asset →
// hazard item, the barrier side of the bowtie. Type, guard, endpoints, CRUD,
// validation (barrier group, M6 cause and barrier at once, dangling edge),
// and every place that reads the asset end of a hazard edge — an older
// release read "not contributes_to" as endangers (design §9); this one must
// not.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Project } from "app/models/project-types";
import { collectAssetUsage, purgeAssetFromProject } from "app/services/asset-deletion";
import { createEmptyHazardData, hazardRelationService, hazardService, hazardValidator } from "features/hazards";
import type { HazardData } from "features/hazards";
import { sourceOnPages } from "features/dfd/asset-graph/asset-graph-query";
import {
  hazardRelationAssetId,
  hazardRelationHazardId,
  isContributesTo,
  isEndangers,
  isMitigates,
  type AssetReference,
  type HazardItemId,
  type HazardRelation,
} from "shared";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const H = "H-1" as HazardItemId;
const contributes: HazardRelation = { type: "contributes_to", from: "SYS-1", to: H, relevance: "direct", hazardDistance: 0 };
const endangers: HazardRelation = { type: "endangers", from: H, to: "HUM-1", impact: { target: "human", severity: "fatal" } as Any };
const mitigates: HazardRelation = { type: "mitigates", from: "FU-1", to: H };

const ASSETS: AssetReference[] = [
  { id: "SYS-1", name: "Press", displayId: "SY-001", assetGroup: "system", hasSafetyAnnotation: false },
  { id: "FU-1", name: "Two-hand control", displayId: "FU-001", assetGroup: "function", hasSafetyAnnotation: false },
  { id: "DA-1", name: "Recipe", displayId: "DA-001", assetGroup: "data", hasSafetyAnnotation: false },
  { id: "HUM-1", name: "Operator", displayId: "HU-001", assetGroup: "human", hasSafetyAnnotation: false },
] as Any;

function hazardData(...relations: HazardRelation[]): HazardData {
  let d = createEmptyHazardData();
  const item = { ...hazardService.createHazardItem(d, { label: "Crushing" }), id: H, hazardType: "mechanical", description: "d", rationale: "r" } as Any;
  d = hazardService.addHazard(d, item);
  return { ...d, relations };
}

describe("mitigates — type, guard, endpoints", () => {
  it("the guards tell the three types apart", () => {
    expect([contributes, endangers, mitigates].map((r) => [isContributesTo(r), isEndangers(r), isMitigates(r)])).toEqual([
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ]);
  });

  it("asset and hazard end of every type", () => {
    expect([contributes, endangers, mitigates].map(hazardRelationAssetId)).toEqual(["SYS-1", "HUM-1", "FU-1"]);
    expect([contributes, endangers, mitigates].map(hazardRelationHazardId)).toEqual([H, H, H]);
  });
});

describe("mitigates — CRUD (hazardRelationService)", () => {
  it("add: idempotent on (asset, hazard), no optional attribute written when not given (rule 5)", () => {
    const once = hazardRelationService.addMitigates(hazardData(), { assetId: "FU-1", hazardId: H });
    expect(once.relations).toEqual([{ type: "mitigates", from: "FU-1", to: H }]);
    expect(hazardRelationService.addMitigates(once, { assetId: "FU-1", hazardId: H })).toBe(once);
    const withRole = hazardRelationService.addMitigates(hazardData(), { assetId: "FU-1", hazardId: H, role: "preventive", rationale: "ISO 13851" });
    expect(withRole.relations).toEqual([{ type: "mitigates", from: "FU-1", to: H, role: "preventive", rationale: "ISO 13851" }]);
  });

  it("update and remove touch only the mitigates edge of that pair", () => {
    const d = hazardData(contributes, mitigates);
    const updated = hazardRelationService.updateMitigates(d, "FU-1", H, { role: "mitigative" });
    expect(updated.relations).toEqual([contributes, { ...mitigates, role: "mitigative" }]);
    expect(hazardRelationService.removeMitigates(updated, "FU-1", H).relations).toEqual([contributes]);
    expect(hazardRelationService.removeMitigates(d, "SYS-1", H).relations).toEqual([contributes, mitigates]);
  });

  it("referencedAssetIds includes the barrier", () => {
    expect([...hazardRelationService.referencedAssetIds(hazardData(contributes, endangers, mitigates))].sort()).toEqual(["FU-1", "HUM-1", "SYS-1"]);
  });
});

describe("mitigates — validation", () => {
  const codes = (d: HazardData) => (hazardValidator.validate(d, ASSETS) as Any).findings.map((f: Any) => `${f.severity}:${f.code}`);

  it("a function asset as barrier: no finding of its own", () => {
    expect(codes(hazardData(contributes, endangers, mitigates))).toEqual([]);
  });

  it("a data asset cannot be a barrier", () => {
    expect(codes(hazardData(contributes, endangers, { type: "mitigates", from: "DA-1", to: H }))).toEqual(["error:barrierGroup"]);
  });

  it("M6: the same asset causes and mitigates the hazard → one warning naming it", () => {
    const d = hazardData({ ...contributes, from: "FU-1" } as HazardRelation, endangers, mitigates);
    const { findings } = hazardValidator.validate(d, ASSETS) as Any;
    expect(findings.map((f: Any) => `${f.severity}:${f.code}`)).toEqual(["warning:causeAndBarrier"]);
    expect(findings[0].params).toMatchObject({ hazard: "Crushing", asset: "FU-001" });
  });

  it("an edge to an unknown hazard is dangling", () => {
    expect(codes(hazardData(contributes, endangers, { type: "mitigates", from: "FU-1", to: "GONE" as HazardItemId }))).toEqual(["error:danglingMitigates"]);
  });
});

describe("mitigates — the places that read the asset end of a hazard edge", () => {
  it("deleting the hazard removes its mitigates edge too, and lists it before", () => {
    const d = hazardData(contributes, endangers, mitigates);
    expect(hazardService.getReferencingRelations(d, H)).toEqual([contributes, endangers, mitigates]);
    expect(hazardService.deleteHazard(d, H).relations).toEqual([]);
  });

  it("deleting the barrier asset counts and removes its mitigates edge (no dangling edge, design §9)", () => {
    const project = { id: "p", info: { name: "p" }, hazards: hazardData(contributes, endangers, mitigates), assets: { assets: [], relations: [] } } as unknown as Project;
    expect(collectAssetUsage(project, "FU-1").hazardRelations).toBe(1);
    expect(purgeAssetFromProject(project, "FU-1").hazards!.relations).toEqual([contributes, endangers]);
  });

  it("the asset graph of some pages keeps the hazard a held barrier mitigates", () => {
    const source = {
      assets: ASSETS.map((a) => ({ ...a, assetGroup: a.assetGroup })),
      relations: [],
      elements: [{ id: "p1", type: "Process", assetRelations: [{ assetId: "FU-1" }] }],
      hazards: { items: [{ id: H, label: "Crushing" }], relations: [mitigates, endangers] },
    } as Any;
    const onPages = sourceOnPages(source, new Set(["p1"]));
    expect(onPages.hazards?.items.map((h: Any) => h.id)).toEqual([H]);
  });

  it("no source reads the asset end as \"not contributes_to, so `to`\" (the misreading of older releases)", () => {
    const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
    const sources = [...files(join(process.cwd(), "src/app")), ...files(join(process.cwd(), "src/features")), ...files(join(process.cwd(), "src/shared"))].filter((f) => /\.tsx?$/.test(f));
    const misread = [
      /isContributesTo\((\w+)\)\s*\?\s*\1\.(from|to)\s*:\s*\1\.(from|to)/,
      /\.type\s*===\s*"contributes_to"\s*\?\s*\[?\s*\w+\.(from|to)\s*,?\s*\w*\.?\w*\]?\s*:\s*\[?\s*\w+\.(from|to)/,
      // the same through a local flag: const c = isContributesTo(r); … c ? r.from : r.to
      /(\w+)\s*=\s*isContributesTo\(\w+\);[\s\S]{0,300}?\b\1\s*\?\s*\w+\.(from|to)\s*:\s*\w+\.(from|to)/,
    ];
    expect(sources.filter((f) => misread.some((re) => re.test(readFileSync(f, "utf-8"))))).toEqual([]);
  });
});
