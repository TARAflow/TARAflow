// Barrier step 3 (0.21 progress item 20; safety-function-barrier-design.md M4,
// FR-S2): a safety function — a function asset with a mitigates edge (M2) —
// takes the worst endangers severity of the hazards it mitigates as its
// physical impact: corrupting it removes the barrier. Worst-of with the cause
// side and the annotation; manual wins; ties go to the cause, then the barrier.
// Stored as source "hazard" (the HazardItem chain), the rationale names the
// barrier. A barrier alone is indirect — no Safety Override to CRITICAL.
//
// The model is the robot arm of the safety model reference, section 5
// (doc/images/safety-security-chain-robot-arm.svg): the arm contributes_to
// Collision [direct], Collision endangers the operator (fatal), Collision
// detection (function) mitigates Collision. A fence (physical guard) mitigates
// it too — a barrier, but not a safety function a cyber attack removes (S5).
import { describe, expect, it } from "vitest";
import { buildAssetHazardLinks } from "app/utils/build-asset-hazard-links";
import { resolveAssetPhysicalImpact } from "app/utils/resolve-asset-physical-impact";
import { applyHazardSafetyToAsset, commitHazardSafety } from "app/utils/commit-hazard-safety";
import { deriveAggregatedImpact, hasDoubleSafetyModelling } from "features/assets/services/asset-physical-impact-deriver";
import type { Asset, AssetData } from "features/assets";
import type { HazardData } from "features/hazards";
import type { DFDElementLink } from "features/assets/models/dfd-asset-link-types";

const mkAsset = (id: string, assetGroup: Asset["assetGroup"], over: Partial<Asset> = {}): Asset => ({
  id,
  numericId: 0,
  name: id,
  assetGroup,
  impactRatings: [],
  overallImpact: 1,
  securityGoals: [],
  linkedDFDElements: [],
  source: "dfd",
  syncedWithDFD: true,
  created: "t0",
  lastModified: "t0",
  ...over,
});

const hazards = (withBarriers = true): HazardData =>
  ({
    hazards: [{ id: "h1", label: "Collision", combinationType: "ANY", source: "manual" }],
    relations: [
      { type: "contributes_to", from: "arm", to: "h1", relevance: "direct", hazardDistance: 0 },
      { type: "endangers", from: "h1", to: "operator", impact: { target: "human", severity: "fatal" } },
      ...(withBarriers
        ? [
            { type: "mitigates", from: "collision-detection", to: "h1", role: "preventive" },
            { type: "mitigates", from: "fence", to: "h1", role: "preventive" },
          ]
        : []),
    ],
  }) as unknown as HazardData;

const arm = mkAsset("arm", "physical");
const sf = mkAsset("collision-detection", "function");
const fence = mkAsset("fence", "physical");

describe("barrier source: the safety function takes the severity of the hazard it mitigates", () => {
  it("the projection lists the mitigated hazard with its worst severity", () => {
    const links = buildAssetHazardLinks(hazards());
    expect(links["collision-detection"].mitigates).toEqual([
      { hazardId: "h1", externalRef: undefined, label: "Collision", role: "barrier", severity: "fatal" },
    ]);
    expect(links["collision-detection"].barrierSeverity).toBe("fatal");
    expect(links["collision-detection"].causeSeverity).toBeUndefined();
    expect(links.arm.barrierSeverity).toBeUndefined();
  });

  it("resolver: a function asset → barrier; a physical guard → nothing (not a safety function, S5)", () => {
    const links = buildAssetHazardLinks(hazards());
    expect(resolveAssetPhysicalImpact(sf, links["collision-detection"])).toEqual({ level: "fatal", source: "barrier" });
    expect(resolveAssetPhysicalImpact(fence, links.fence)).toEqual({});
    expect(resolveAssetPhysicalImpact(arm, links.arm)).toEqual({ level: "fatal", source: "hazard" });
  });

  it("manual wins; a tie goes to the cause; a worse annotation wins and is reported as double modelling", () => {
    const summary = buildAssetHazardLinks(hazards())["collision-detection"];
    expect(resolveAssetPhysicalImpact({ ...sf, physicalImpact: "reversible_minor", physicalImpactSource: "manual" }, summary)).toEqual({
      level: "reversible_minor",
      source: "manual",
    });
    const both = { ...summary, contributesTo: [{ hazardId: "h2", label: "Pinch", role: "cause" as const, severity: "fatal" as const }], causeSeverity: "fatal" as const };
    expect(resolveAssetPhysicalImpact(sf, both).source).toBe("hazard");

    const annotated = mkAsset("collision-detection", "function", {
      linkedDFDElements: [{ elementId: "E1", elementName: "E1", relationType: "uses", safety: { relevance: "direct", impact: "fatal" } } as DFDElementLink],
    });
    const lower = { ...summary, barrierSeverity: "irreversible_minor" as const };
    expect(resolveAssetPhysicalImpact(annotated, lower)).toEqual({ level: "fatal", source: "annotation", conflict: true });
    expect(hasDoubleSafetyModelling(annotated, lower)).toBe(true);
  });

  it("commit: stored as the hazard chain with the barrier in the rationale; indirect — no override to CRITICAL", () => {
    const links = buildAssetHazardLinks(hazards());
    const out = applyHazardSafetyToAsset(sf, links["collision-detection"]);
    expect(out.physicalImpact).toBe("fatal");
    expect(out.physicalImpactSource).toBe("hazard");
    expect(out.physicalImpactRationale).toBe(
      'Derived from HazardItem chain: mitigates "Collision" (fatal) — corrupting the safety function removes the barrier',
    );
    expect(out.aggregatedImpact).toBe(deriveAggregatedImpact("fatal", false, "LOW", undefined, undefined));
    // the direct cause does reach the override
    expect(applyHazardSafetyToAsset(arm, links.arm).aggregatedImpact).toBe(deriveAggregatedImpact("fatal", true, "LOW", undefined, undefined));
    expect(out.aggregatedImpact).not.toBe(applyHazardSafetyToAsset(arm, links.arm).aggregatedImpact);
    // the fence is not rated
    expect(applyHazardSafetyToAsset(fence, links.fence)).toBe(fence);
  });

  it("removing the mitigates edge hands the safety function back (reverted, no stale fatal)", () => {
    const data = { assets: [arm, sf, fence] } as unknown as AssetData;
    const rated = commitHazardSafety(data, buildAssetHazardLinks(hazards()))!;
    expect(rated.assets.find((a) => a.id === "collision-detection")?.physicalImpact).toBe("fatal");
    const reverted = commitHazardSafety(rated, buildAssetHazardLinks(hazards(false)))!;
    const back = reverted.assets.find((a) => a.id === "collision-detection")!;
    expect([back.physicalImpact, back.physicalImpactSource]).toEqual([undefined, undefined]);
  });
});
