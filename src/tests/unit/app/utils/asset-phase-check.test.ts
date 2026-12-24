// Headlamp (0.21 examples, user 2026-12-24): the Asset phase tab showed a
// green check next to four open rationale warnings. The phase follows the
// Asset tab's validation now: warnings keep it from complete, the tooltip
// names them.
import { describe, expect, it } from "vitest";
import { assetPhaseCheck } from "app/utils/asset-phase-check";
import { deriveSecurityGoalSuggestions } from "features/assets/services/asset-cianaaa-deriver";
import type { AssetData, Asset } from "features/assets/models/asset-types";

const TYPES = ["C", "I", "A", "N", "AuthZ", "AuthN", "Acc"];
const t = (key: string, o?: Record<string, unknown>) => `${key}|${String(o?.id ?? "")}`;

function asset(extra: Partial<Asset> = {}): Asset {
  const base = {
    id: "uuid-1",
    displayId: "DA-001",
    name: "Lamp request",
    assetGroup: "data",
    properties: {},
    impactRatings: [{ criterionId: "financial_damage", value: 3 }],
    linkedDFDElements: [{ elementId: "E-1", elementName: "Flow", relationType: "transports" }],
    securityGoals: TYPES.map((type) => ({ type, level: "none", formalDescription: "desc" })),
    ...extra,
  } as unknown as Asset;
  return { ...base, securityGoals: deriveSecurityGoalSuggestions(base, base.securityGoals, "4-level") };
}
const data = (a: Asset) => ({ assets: [a], configuration: { impactScale: "4-level" } }) as unknown as AssetData;

describe("assetPhaseCheck", () => {
  it("no findings: complete, no lines", () => {
    expect(assetPhaseCheck(data(asset()), null, t)).toEqual({ lines: { errors: [], warnings: [] }, status: "complete" });
  });

  it("a warning (manual safety impact without a rationale): in progress, named by the asset", () => {
    const check = assetPhaseCheck(data(asset({ physicalImpact: "fatal", physicalImpactSource: "manual" } as Partial<Asset>)), null, t);
    expect(check?.status).toBe("in-progress");
    expect(check?.lines.errors).toEqual([]);
    expect(check?.lines.warnings).toContain("tabs.assets.validation.noPhysicalImpactRationale|DA-001 (Lamp request)");
  });

  it("the rationale given: complete again", () => {
    const a = asset({ physicalImpact: "fatal", physicalImpactSource: "manual", physicalImpactRationale: "Night driving." } as Partial<Asset>);
    expect(assetPhaseCheck(data(a), null, t)?.status).toBe("complete");
  });

  it("no assets: null — the stored status stays", () => {
    expect(assetPhaseCheck({ assets: [] } as unknown as AssetData, null, t)).toBeNull();
    expect(assetPhaseCheck(undefined, null, t)).toBeNull();
  });
});
