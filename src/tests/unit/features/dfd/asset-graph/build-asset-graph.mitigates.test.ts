// tests/unit/features/dfd/asset-graph/build-asset-graph.mitigates.test.ts
//
// Safety-function barrier design step 2 (0.21, FR-S5): the asset graph draws
// the `mitigates` edge (barrier → hazard) next to `contributes_to` and
// `endangers` — its own kind and id (the same asset may also cause the
// hazard), the role when given; a barrier alone does not make a hazard
// "linked" (FR-V11e: cause or protection target); the focus walk crosses it;
// the hazard filters (only in-scope hazards, relation kinds) keep it like the
// other hazard edges.
//
// Data: the SmokeDetector fixture — FU-001 (function) mitigates HZ-01.

import { describe, expect, it } from "vitest";
import {
  ASSET_GRAPH_PRESETS,
  buildAssetGraph,
  filterByRelations,
  onlyRelevantHazards,
  relationIndex,
  type AssetGraphHazardNode,
  type AssetGraphSource,
} from "features/dfd/asset-graph";
import type { A2ARelation, HazardItem, HazardRelation } from "shared";
import fixture from "../../../../fixtures/hazards/smoke-detector-hazard-graph.json";

const FU1 = fixture.assets.assets.find((a) => a.displayId === "FU-001")!.id;

const source = (extra: HazardRelation[], items?: HazardItem[]): AssetGraphSource => ({
  assets: fixture.assets.assets,
  relations: fixture.assets.relations as unknown as A2ARelation[],
  elements: [],
  hazards: {
    items: items ?? (fixture.hazards.hazards as unknown as HazardItem[]),
    relations: [...(fixture.hazards.relations as unknown as HazardRelation[]), ...extra],
  },
});
const barrier = (to: string, extra: Partial<HazardRelation> = {}) =>
  ({ type: "mitigates", from: FU1, to, ...extra }) as unknown as HazardRelation;
const all = { view: "layers" as const, layers: ASSET_GRAPH_PRESETS.all, showHazards: true };

describe("asset graph — mitigates (barrier design step 2)", () => {
  it("draws the barrier: own kind and id, asset → hazard, the role when given", () => {
    const g = buildAssetGraph(source([barrier("H-01", { role: "preventive" } as Partial<HazardRelation>)]), all);
    const edges = g.edges.filter((e) => e.kind === "mitigates");
    expect(edges).toEqual([
      { id: `${FU1}-|hz:H-01`, kind: "mitigates", source: FU1, target: "hz:H-01", relationType: "mitigates", role: "preventive" },
    ]);
    // the other hazard edges are as before
    expect(g.edges.filter((e) => e.kind === "contributes_to")).toHaveLength(21);
    expect(g.edges.filter((e) => e.kind === "endangers")).toHaveLength(10);
  });

  it("cause and barrier of the same hazard: two edges (M6 warns, the graph shows both)", () => {
    const cause = { type: "contributes_to", from: FU1, to: "H-02", relevance: "direct" } as unknown as HazardRelation;
    const g = buildAssetGraph(source([cause, barrier("H-02")]), all);
    const between = g.edges.filter((e) => e.source === FU1 && e.target === "hz:H-02").map((e) => e.kind);
    expect(between.sort()).toEqual(["contributes_to", "mitigates"]);
  });

  it("a barrier alone does not make a hazard linked; a dangling barrier draws nothing", () => {
    const lonely = { id: "H-99", label: "Lonely", systemRelevance: "in_scope" } as unknown as HazardItem;
    const items = [...(fixture.hazards.hazards as unknown as HazardItem[]), lonely];
    const g = buildAssetGraph(source([barrier("H-99"), { type: "mitigates", from: "gone", to: "H-01" } as unknown as HazardRelation], items), all);
    const node = g.nodes.find((n): n is AssetGraphHazardNode => n.kind === "hazard" && n.hazardId === "H-99")!;
    expect(node.linked).toBe(false);
    expect(g.edges.filter((e) => e.kind === "mitigates").map((e) => e.target)).toEqual(["hz:H-99"]);
  });

  it("the focus walk crosses it: focus on the hazard reaches the safety function", () => {
    const withBarrier = buildAssetGraph(source([barrier("H-05")]), { ...all, view: "focus", focusAssetId: "hz:H-05", depth: 1 });
    const without = buildAssetGraph(source([]), { ...all, view: "focus", focusAssetId: "hz:H-05", depth: 1 });
    expect(withBarrier.nodes.some((n) => n.id === FU1)).toBe(true);
    expect(without.nodes.some((n) => n.id === FU1)).toBe(false);
  });

  it("onlyRelevantHazards keeps the barrier of an in-scope hazard and drops that of an out-of-scope one", () => {
    const items = (fixture.hazards.hazards as unknown as HazardItem[]).map((h) =>
      h.id === "H-02" ? ({ ...h, systemRelevance: "out_of_scope" } as HazardItem) : h,
    );
    const kept = onlyRelevantHazards(source([barrier("H-01"), barrier("H-02")], items));
    expect(kept.hazards!.relations.filter((r) => r.type === "mitigates").map((r) => r.to)).toEqual(["H-01"]);
  });

  it("the relation filter counts the barrier as a hazard relation and keeps it with its ends", () => {
    const s = source([barrier("H-01")]);
    const index = relationIndex(s);
    expect(index.assets.hazard.has(FU1)).toBe(true);
    // an asset whose only hazard relation is a barrier counts too
    const guard = { id: "g1", displayId: "IN-099", name: "Fence", assetGroup: "infrastructure" };
    const onlyBarrier = relationIndex({
      ...s,
      assets: [...s.assets, guard],
      hazards: { items: s.hazards!.items, relations: [{ type: "mitigates", from: "g1", to: "H-01" } as unknown as HazardRelation] },
    });
    expect(onlyBarrier.assets.hazard.has("g1")).toBe(true);
    expect(onlyBarrier.linkedHazards.has("H-01")).toBe(true);
    const filtered = filterByRelations(s, index, ["element", "asset", "hazard"].filter((k) => k !== "element") as never);
    expect(filtered.hazards!.relations.some((r) => r.type === "mitigates" && r.from === FU1)).toBe(true);
    // hazard relations unticked: the safety function (it has one) is hidden, its barrier with it
    const noHazard = filterByRelations(s, index, ["element", "asset"]);
    expect(noHazard.assets.some((a) => a.id === FU1)).toBe(false);
    expect(noHazard.hazards!.relations.some((r) => r.type === "mitigates")).toBe(false);
  });
});
