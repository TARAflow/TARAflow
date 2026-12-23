// tests/unit/features/dfd/asset-graph/safety-function-marks.test.ts
//
// Safety-function barrier design step 6 (0.21, M8 / FR-S9): which assets the
// asset graph marks as safety functions — function assets with a `mitigates`
// edge to a hazard of the project (the rule of selectSafetyFunctions), with
// the hazards they mitigate and their SF-IDs — and the filter "safety
// functions only": the safety functions, their implementing assets (M3),
// their data (M3b), their hazards and those hazards' protection targets.
//
// Model: the robot cell of the safety model reference §5 — the light-curtain
// stop (safety function) implemented by the light curtain, the safety PLC and
// the contactor, configured by the muting parameters; a fence (guard) also
// mitigates the crushing hazard; the robot motion causes it.

import { describe, expect, it } from "vitest";
import { onlySafetyFunctions, safetyFunctionMarks, type AssetGraphSource } from "features/dfd/asset-graph";
import type { A2ARelation, HazardItem, HazardRelation } from "shared";

const asset = (id: string, assetGroup: string, extra: object = {}) => ({ id, displayId: id.toUpperCase(), name: id, assetGroup, ...extra });
const rel = (id: string, sourceAssetId: string, relationType: string, targetAssetId: string) =>
  ({ id, sourceAssetId, relationType, targetAssetId }) as A2ARelation;
const hazard = (id: string) => ({ id, label: id, combinationType: "ANY", source: "manual", systemRelevance: "in_scope" }) as HazardItem;
const h = (r: object) => r as unknown as HazardRelation;

const SOURCE: AssetGraphSource = {
  assets: [
    asset("sf", "function", { properties: { externalRefs: [{ id: "SF-01" }, { id: " " }] } }),
    asset("motion", "function"),
    asset("curtain", "physical"),
    asset("plc", "system"),
    asset("contactor", "physical"),
    asset("muting", "data"),
    asset("recipe", "data"),
    asset("fence", "infrastructure"),
    asset("op", "human"),
    asset("other", "system"),
  ],
  relations: [
    rel("a1", "sf", "implemented_by", "curtain"),
    rel("a2", "plc", "implements", "sf"),
    rel("a3", "sf", "implemented_by", "contactor"),
    rel("a4", "muting", "configures", "sf"),
    rel("a5", "recipe", "configures", "motion"),
    rel("a6", "motion", "implemented_by", "other"),
  ],
  elements: [],
  hazards: {
    items: [hazard("H1"), hazard("H2")],
    relations: [
      h({ type: "contributes_to", from: "motion", to: "H1", relevance: "direct" }),
      h({ type: "mitigates", from: "sf", to: "H1" }),
      h({ type: "mitigates", from: "sf", to: "H1" }), // twice: one mark entry
      h({ type: "mitigates", from: "fence", to: "H1" }), // a guard: barrier, no safety function
      h({ type: "mitigates", from: "motion", to: "H9" }), // unknown hazard: nothing
      h({ type: "endangers", from: "H1", to: "op", impact: { target: "human", severity: "fatal" } }),
    ],
  },
};

describe("safety functions in the asset graph (barrier design step 6)", () => {
  it("marks function assets that mitigate a hazard of the project, with the hazards and SF-IDs", () => {
    const marks = safetyFunctionMarks(SOURCE);
    expect([...marks.entries()]).toEqual([["sf", { hazardIds: ["H1"], sfIds: ["SF-01"] }]]);
  });

  it("a cause, a guard or an edge to an unknown hazard makes no safety function; no hazards, no marks", () => {
    const marks = safetyFunctionMarks(SOURCE);
    expect(marks.has("motion")).toBe(false);
    expect(marks.has("fence")).toBe(false);
    expect(safetyFunctionMarks({ ...SOURCE, hazards: undefined }).size).toBe(0);
  });

  it("only safety functions: the function, its implementing assets, its data, its hazards and their protection targets", () => {
    const only = onlySafetyFunctions(SOURCE, safetyFunctionMarks(SOURCE));
    expect(only.assets.map((a) => a.id).sort()).toEqual(["contactor", "curtain", "muting", "op", "plc", "sf"]);
    expect(only.relations.map((r) => r.id).sort()).toEqual(["a1", "a2", "a3", "a4"]);
    expect(only.hazards!.items.map((x) => x.id)).toEqual(["H1"]);
    // the edges between kept nodes: its barrier and the protection target — not the cause or the guard (hidden)
    expect(only.hazards!.relations.map((r) => `${r.type}:${"from" in r ? r.from : ""}`)).toEqual([
      "mitigates:sf",
      "mitigates:sf",
      "endangers:H1",
    ]);
  });
});
