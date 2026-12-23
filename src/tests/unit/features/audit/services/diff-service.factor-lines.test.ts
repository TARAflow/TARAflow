// Manual test F7 (2026-12-23): one changed factor printed all ten factors
// before and after ("Factor ratings: skill_level=2 (manual), motive=2 … →
// skill_level=4, …"). Now one line per changed factor.
import { describe, expect, it } from "vitest";
import { DiffService } from "features/audit/services/diff-service";
import { DEFAULT_CONFIGURATION } from "features/risks/models/risk-config-types";

type Rating = { factorId: string; value: number; weight: number; source?: string; overrideRationale?: string };
const risk = (factorRatings: Rating[], mitigatedFactorRatings: Rating[] = []) => ({
  id: "r1",
  threatId: "t",
  threatDisplayId: "SMCU-T-1",
  strideCategory: "T",
  calculatedRiskBeforeMitigation: 6,
  calculatedRiskAfterMitigation: 0,
  moscowPriority: "must",
  selectedMitigations: [],
  factorRatings,
  mitigatedFactorRatings,
});
const project = (r: object) =>
  ({ dfd: null, assets: null, threats: null, attackTrees: null, risks: { configuration: DEFAULT_CONFIGURATION, risks: [r], lastModified: "" } }) as never;
const lines = (prev: object, cur: object) =>
  new DiffService()
    .detectChanges(project(cur), project(prev))
    .find((c) => c.phase === "risks")!
    .changes[0].details!.filter((d) => d.field === "factorRatings" || d.field === "mitigatedFactorRatings")
    .map((d) => `${d.fieldLabel}: ${d.oldValue ?? "—"} → ${d.newValue ?? "—"}`);

const f = (factorId: string, value: number, extra: Partial<Rating> = {}): Rating => ({ factorId, value, weight: 1, ...extra });

describe("audit diff — one line per changed factor", () => {
  it("only the changed factor, with its source", () => {
    const before = risk([f("skill_level", 2, { source: "manual" }), f("motive", 2), f("safety", 4, { source: "derived" })]);
    const after = risk([f("skill_level", 4), f("motive", 2), f("safety", 4, { source: "derived" })]);
    expect(lines(before, after)).toEqual(["Factor skill_level: 2 (manual) → 4"]);
  });

  it("after mitigation, a rationale, an added and a removed factor", () => {
    const before = risk([f("motive", 2)], [f("opportunity", 1), f("ease_of_exploit", 2)]);
    const after = risk([f("motive", 2, { overrideRationale: "plant network" })], [f("opportunity", 2), f("ease_of_exploit", 2), f("safety", 1)]);
    expect(lines(before, after)).toEqual([
      "Factor motive: 2 → 2 — plant network",
      "Factor after mitigation opportunity: 1 → 2",
      "Factor after mitigation safety: — → 1",
    ]);
    expect(lines(risk([f("motive", 2), f("safety", 3)]), risk([f("motive", 2)]))).toEqual(["Factor safety: 3 → —"]);
  });
});
