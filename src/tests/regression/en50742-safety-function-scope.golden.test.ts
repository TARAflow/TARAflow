// Barrier step 4 (0.21 progress item 21; safety-function-barrier-design.md
// M2 / M5 / S6, FR-S3): the EN 50742 scope comes from the safety functions —
// function assets with a `mitigates` edge — instead of every asset with a
// physical impact. A project without a safety function of M2 keeps the rule
// before 0.21 (fallback S6) and the SRSL summary says so (warning) — also
// when it has `mitigates` edges that make none: dangling, or from a physical
// guard only (review of patch 39 — the scope must not go silently empty).
//
// The model is built for the test, after the robot arm of the safety model
// reference §5 (doc/images/safety-security-chain-robot-arm.svg):
//
//   HMI ──DF-hmi (IF-eth, EL2)──▶ PLC ──DF-cmd (IF-drive, EL0)──▶ Drive
//   Laptop ──DF-param (IF-usb, EL1)──▶ Safety PLC ◀──DF-scan (IF-safe, EL0)── Scanner
//
//   arm-control (function, on PLC)       contributes_to Collision — the cause
//   collision-detection (function, on Safety PLC)  mitigates Collision — the barrier
//   fence (physical)                      mitigates Collision — a guard, no safety function (S5)
//
// Both function assets carry a physical impact (the cause from the hazard,
// the barrier from step 3), so the old rule takes both; M2 takes only the
// barrier. "As cause" = the same project before the barrier was modelled:
// the safety PLC is a contributes_to input too, there is no mitigates edge.
// "Guard only" = only the fence mitigates; "dangling only" = the safety
// PLC's edge points to a hazard the project does not have.
import { describe, expect, it } from "vitest";
import { buildEn50742View } from "app/utils/build-en50742-view";
import { selectSafetyFunctions } from "app/utils/safety-functions";
import type { SafetyPathInput } from "app/utils/safety-function-paths";
import { prepareProjectCompliance } from "app/services/compliance-report";
import { parseAndRepair } from "app/services/migration-service";
import { srslSummary, externalOutcome } from "features/compliance";
import { loadProjectFixture } from "../fixtures/load-fixture";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const FLOWS = [
  { id: "DF-hmi", from: "hmi", to: "plc", iface: "IF-eth", el: "EL2" },
  { id: "DF-cmd", from: "plc", to: "drive", iface: "IF-drive", el: "EL0" },
  { id: "DF-param", from: "laptop", to: "safety-plc", iface: "IF-usb", el: "EL1" },
  { id: "DF-scan", from: "scanner", to: "safety-plc", iface: "IF-safe", el: "EL0" },
];
const paths: SafetyPathInput = {
  flows: FLOWS.map(({ id, from, to }) => ({ id, from, to })),
  interfacesOf: (id) => FLOWS.filter((f) => f.id === id).map((f) => f.iface),
  blocked: () => false,
  parentOf: () => undefined,
};

const asset = (id: string, assetGroup: string, element: string | undefined, physicalImpact?: string) => ({
  id,
  name: id,
  assetGroup,
  physicalImpact,
  linkedDFDElements: element ? [{ elementId: element }] : [],
});

type Variant = "barrier" | "cause" | "guard-only" | "dangling-only";

function project(variant: Variant): Any {
  const relations: Any[] = [
    { type: "contributes_to", from: "arm-control", to: "h-collision", relevance: "direct", hazardDistance: 0 },
    { type: "endangers", from: "h-collision", to: "operator", impact: { target: "human", severity: "fatal" } },
  ];
  if (variant === "barrier") {
    relations.push(
      { type: "mitigates", from: "collision-detection", to: "h-collision", role: "preventive" },
      { type: "mitigates", from: "fence", to: "h-collision", role: "preventive" },
      // dangling: an edge to an unknown hazard makes nothing a safety function
      { type: "mitigates", from: "drive-data", to: "h-gone", role: "preventive" },
    );
  } else if (variant === "cause") {
    relations.push({ type: "contributes_to", from: "collision-detection", to: "h-collision", relevance: "indirect", hazardDistance: 1 });
  } else if (variant === "guard-only") {
    relations.push({ type: "mitigates", from: "fence", to: "h-collision", role: "preventive" });
  } else {
    relations.push({ type: "mitigates", from: "collision-detection", to: "h-gone", role: "preventive" });
  }
  return {
    info: { windowOfOpportunity: "WoO2" },
    dfd: {
      elements: [
        ...["hmi", "plc", "drive", "laptop", "safety-plc", "scanner"].map((id) => ({ id, type: "Process" })),
        ...FLOWS.map((f) => ({ id: f.iface, type: "Interface", properties: { exposureLevel: f.el } })),
      ],
      connections: FLOWS.map((f) => ({ id: f.id, type: "DataFlow", properties: {} })),
    },
    assets: {
      assets: [
        asset("arm-control", "function", "plc", "fatal"),
        asset("collision-detection", "function", "safety-plc", "fatal"),
        asset("fence", "physical", undefined),
        asset("drive-data", "function", "drive", undefined),
      ],
    },
    hazards: { hazards: [{ id: "h-collision", label: "Collision", combinationType: "ANY", source: "manual" }], relations },
    risks: { risks: [] },
    threats: { perElementTables: [], perInteractionTables: [] },
  };
}

/** The scope-relevant slice of the view, sorted — the golden record. */
function golden(variant: Variant) {
  const view = buildEn50742View(project(variant), paths);
  return {
    source: view.safetyFunctionSource,
    safetyFunctions: view.safetyFunctions.map((s) => `${s.id} → ${[...s.interfaces].sort().join(", ") || "—"}`),
    exposed: [...view.interfaces.exposed].sort(),
    summarySource: srslSummary(view).safetyFunctionSource,
    ignoredMitigates: srslSummary(view).ignoredMitigates ?? false,
    srslRow: externalOutcome({ kind: "project", check: "srsl-complete" } as Any, view, "planned" as Any)?.status,
  };
}

describe("EN 50742 scope from the safety functions (barrier step 4)", () => {
  it("golden: safety function as barrier — only the mitigating function asset, its path", () => {
    expect(golden("barrier")).toEqual({
      source: "mitigates",
      safetyFunctions: ["collision-detection → IF-safe, IF-usb"],
      exposed: ["IF-usb"],
      summarySource: "mitigates",
      ignoredMitigates: false,
      srslRow: "gap",
    });
  });

  it("golden: safety function as cause (no mitigates edge) — fallback on the physical impact, flagged", () => {
    expect(golden("cause")).toEqual({
      source: "physicalImpact",
      safetyFunctions: ["arm-control → IF-eth", "collision-detection → IF-safe, IF-usb"],
      exposed: ["IF-eth", "IF-usb"],
      summarySource: "physicalImpact",
      ignoredMitigates: false,
      srslRow: "gap",
    });
  });

  it("golden: only a physical guard mitigates — no safety function of M2, so the fallback stays, with its own warning", () => {
    expect(golden("guard-only")).toEqual({
      source: "physicalImpact",
      safetyFunctions: ["arm-control → IF-eth", "collision-detection → IF-safe, IF-usb"],
      exposed: ["IF-eth", "IF-usb"],
      summarySource: "physicalImpact",
      ignoredMitigates: true,
      srslRow: "gap",
    });
  });

  it("golden: only a dangling mitigates edge — the same: fallback, flagged as ignored", () => {
    expect(golden("dangling-only")).toEqual(golden("guard-only"));
  });

  it("the cause asset keeps its physical impact — it is just no safety function once barriers are modelled", () => {
    const selection = selectSafetyFunctions(project("barrier"));
    expect(selection.assets.map((a) => a.id)).toEqual(["collision-detection"]);
    expect(project("barrier").assets.assets[0].physicalImpact).toBe("fatal");
  });

  it("a view without a source reads as the fallback (views built before 0.21)", () => {
    const view = { ...buildEn50742View(project("barrier"), paths), safetyFunctionSource: undefined };
    expect(srslSummary(view).safetyFunctionSource).toBe("physicalImpact");
  });
});

describe("what the report names per safety function (FR-S8, barrier step 9)", () => {
  it("SF-IDs, the hazards of the project it mitigates, its implementers (implemented_by / implements) — not its data", () => {
    const p = project("barrier");
    p.assets.assets[1].properties = { externalRefs: [{ id: " SF-07 ", standard: "ISO 13849" }, { id: "", standard: "x" }] };
    p.assets.assets.push(
      { id: "scanner-dev", displayId: "PHY-1", name: "Laser scanner", assetGroup: "physical", linkedDFDElements: [] },
      { id: "safety-plc-sys", name: "Safety PLC", assetGroup: "system", linkedDFDElements: [] },
      { id: "sf-params", name: "Safety parameters", assetGroup: "data", linkedDFDElements: [] },
    );
    p.assets.relations = [
      { id: "r1", sourceAssetId: "collision-detection", targetAssetId: "scanner-dev", relationType: "implemented_by" },
      { id: "r2", sourceAssetId: "safety-plc-sys", targetAssetId: "collision-detection", relationType: "implements" },
      { id: "r3", sourceAssetId: "sf-params", targetAssetId: "collision-detection", relationType: "configures" },
      // another function's implementer is not this one's
      { id: "r4", sourceAssetId: "arm-control", targetAssetId: "sf-params", relationType: "implemented_by" },
      { id: "r5", sourceAssetId: "collision-detection", targetAssetId: "gone", relationType: "implemented_by" },
    ];
    p.hazards.hazards[0].externalRef = "HZ-01";
    p.hazards.relations.push(
      { type: "mitigates", from: "collision-detection", to: "h-gone" },
      { type: "contributes_to", from: "collision-detection", to: "h-collision" },
    );
    const view = buildEn50742View(p, paths);
    const sf = srslSummary(view).safetyFunctions;
    expect(sf.map(({ id, sfIds, mitigates, implementedBy }) => ({ id, sfIds, mitigates, implementedBy }))).toEqual([
      { id: "collision-detection", sfIds: ["SF-07"], mitigates: ["HZ-01 Collision"], implementedBy: ["PHY-1 Laser scanner", "Safety PLC"] },
    ]);
  });

  it("the S6 fallback: no mitigated hazard; without relations nothing else either", () => {
    const sf = srslSummary(buildEn50742View(project("cause"), paths)).safetyFunctions;
    expect(sf.every((s) => s.mitigates === undefined && s.implementedBy === undefined && s.sfIds === undefined)).toBe(true);
  });
});

describe("compliance-report takes the same safety functions (relevance, isolation)", () => {
  function fixture(withMitigates: boolean) {
    const p: Any = parseAndRepair(loadProjectFixture("Simple_Test_Project.tara.json"))!;
    p.info.tags = { ...p.info.tags, regulation: ["EN 50742 A"] };
    // the data asset on process 3 gets a physical impact (old style) …
    p.assets.assets[0].physicalImpact = "fatal";
    // … and a function asset on the data store 11 mitigates a hazard
    p.assets.assets.push({ ...p.assets.assets[0], id: "FN-SF", name: "Guard stop", assetGroup: "function", physicalImpact: undefined, linkedDFDElements: [{ elementId: "11" }] });
    p.hazards = {
      hazards: [{ id: "h1", label: "Crush", combinationType: "ANY", source: "manual" }],
      relations: withMitigates ? [{ type: "mitigates", from: "FN-SF", to: "h1", role: "preventive" }] : [],
    };
    return { ctx: prepareProjectCompliance(p)!, dataId: p.assets.assets[0].id as string };
  }

  const onPathOf = (ctx: ReturnType<typeof fixture>["ctx"]) =>
    new Set(
      [...ctx.en50742Relevance().relevant.values()].flatMap((r: Any) => (r.kind === "on-path" ? r.safetyFunctionIds : [])),
    );

  it("with a mitigates edge: the path search starts at the safety function only", () => {
    const { ctx } = fixture(true);
    expect(ctx.en50742View().safetyFunctionSource).toBe("mitigates");
    expect(ctx.en50742View().safetyFunctions.map((s) => s.id)).toEqual(["FN-SF"]);
    expect([...onPathOf(ctx)]).toEqual(["FN-SF"]);
    // DF-2 (process → data store 11) leads to the safety function only
    expect(ctx.en50742Relevance().relevant.has("13")).toBe(true);
  });

  it("without one: the asset with a physical impact, as before", () => {
    const { ctx, dataId } = fixture(false);
    expect(ctx.en50742View().safetyFunctionSource).toBe("physicalImpact");
    expect(ctx.en50742View().safetyFunctions.map((s) => s.id)).toEqual([dataId]);
    expect([...onPathOf(ctx)]).toEqual([dataId]);
    expect(ctx.en50742Relevance().relevant.has("13")).toBe(false);
  });
});
