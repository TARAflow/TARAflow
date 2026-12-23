// src/tests/unit/shared/models/asset-a2a-rules.test.ts
//
// A2A rule set in shared (asset-graph-view-requirements.md, AR-4).

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { A2A_STEP_TYPES, a2aTypeHasStep } from "shared/models/asset-a2a-rules";
import { join } from "node:path";
import {
  ALLOWED_A2A_RELATIONS,
  KERN_A2A_RELATIONS,
  classifyA2ATargetGroup,
  classifyA2ATargets,
  A2A_MIRROR_PAIRS,
  getA2AMirror,
  A2A_INVERSE_NAMES,
  a2aRelationName,
  getA2ARelationOptions,
  getAllowedA2ARelations,
  isKernA2ARelation,
} from "shared/models/asset-a2a-rules";
import type { AssetGroup } from "shared/models/asset-group-types";

const GROUPS: AssetGroup[] = [
  "data",
  "function",
  "system",
  "infrastructure",
  "process",
  "physical",
  "service",
  "human",
  "environment",
];

describe("A2A rules — matrix", () => {
  it("environment is a protection target only: no outgoing relations", () => {
    for (const target of GROUPS) {
      expect(getAllowedA2ARelations("environment", target)).toEqual([]);
    }
  });

  it("an undefined pair yields an empty list, not undefined", () => {
    expect(getAllowedA2ARelations("data", "infrastructure")).toEqual([]);
  });

  it("covers every source group", () => {
    expect(Object.keys(ALLOWED_A2A_RELATIONS).sort()).toEqual([...GROUPS].sort());
  });
});

describe("A2A rules — KERN", () => {
  it("every KERN relation is allowed by the matrix", () => {
    for (const source of GROUPS) {
      for (const target of GROUPS) {
        for (const type of KERN_A2A_RELATIONS[source]?.[target] ?? []) {
          expect(getAllowedA2ARelations(source, target)).toContain(type);
        }
      }
    }
  });

  it("matches the KERN overview of the relationship document", () => {
    expect(isKernA2ARelation("data", "process", "required_by")).toBe(true);
    expect(isKernA2ARelation("data", "function", "configures")).toBe(true);
    expect(isKernA2ARelation("process", "system", "runs_on")).toBe(true);
    expect(isKernA2ARelation("process", "function", "implements")).toBe(true);
    expect(isKernA2ARelation("system", "infrastructure", "hosted_on")).toBe(true);
    expect(isKernA2ARelation("process", "human", "affects_privacy")).toBe(true);
    // allowed, but not KERN
    expect(isKernA2ARelation("process", "function", "invokes")).toBe(false);
    expect(isKernA2ARelation("process", "human", "endangers")).toBe(false);
  });

  it("options list KERN first, then the rest in matrix order", () => {
    // matrix order: endangers, affects_privacy, operated_by
    expect(getA2ARelationOptions("process", "human")).toEqual([
      { relationType: "affects_privacy", kern: true },
      { relationType: "endangers", kern: false },
      { relationType: "operated_by", kern: false },
    ]);
  });

  it("options of an undefined pair are empty", () => {
    expect(getA2ARelationOptions("human", "data")).toEqual([]);
  });
});

describe("A2A rules — target classification (FR-E4/E5)", () => {
  it("valid when source → target is allowed", () => {
    const c = classifyA2ATargetGroup("process", "function");
    expect(c.targetClass).toBe("valid");
    expect(c.forward.map((o) => o.relationType)).toEqual(["implements", "invokes"]);
  });

  it("reverse_only when only target → source is allowed, with the reverse types", () => {
    // data → service: nothing; service → data: exposes, consumes
    const c = classifyA2ATargetGroup("data", "service");
    expect(c.targetClass).toBe("reverse_only");
    expect(c.forward).toEqual([]);
    expect(c.reverse.map((o) => o.relationType)).toEqual(["exposes", "consumes"]);
  });

  it("invalid when no direction is allowed", () => {
    expect(classifyA2ATargetGroup("data", "infrastructure").targetClass).toBe(
      "invalid",
    );
  });

  it("is consistent with the matrix for every group pair", () => {
    for (const s of GROUPS) {
      for (const t of GROUPS) {
        const c = classifyA2ATargetGroup(s, t);
        const fwd = getAllowedA2ARelations(s, t).length > 0;
        const rev = getAllowedA2ARelations(t, s).length > 0;
        expect(c.targetClass).toBe(fwd ? "valid" : rev ? "reverse_only" : "invalid");
      }
    }
  });

  it("classifies candidates by id and never offers the source itself", () => {
    const source = { id: "p1", assetGroup: "process" as const };
    const result = classifyA2ATargets(source, [
      source,
      { id: "f1", assetGroup: "function" },
      { id: "d1", assetGroup: "data" },
      { id: "e1", assetGroup: "environment" },
      { id: "p2", assetGroup: "process" },
    ]);
    expect(result.get("p1")!.targetClass).toBe("invalid");
    expect(result.get("f1")!.targetClass).toBe("valid");
    // process → data: nothing; data → process: required_by, …
    expect(result.get("d1")!.targetClass).toBe("reverse_only");
    expect(result.get("e1")!.targetClass).toBe("valid");
    expect(result.get("p2")!.targetClass).toBe("valid");
  });
});

describe("A2A rules — mirror pairs", () => {
  it("both sides of every pair are allowed and point in opposite directions", () => {
    for (const { preferred: p, mirror: m } of A2A_MIRROR_PAIRS) {
      expect(getAllowedA2ARelations(p.sourceGroup, p.targetGroup)).toContain(p.relationType);
      expect(getAllowedA2ARelations(m.sourceGroup, m.targetGroup)).toContain(m.relationType);
      expect([m.sourceGroup, m.targetGroup]).toEqual([p.targetGroup, p.sourceGroup]);
    }
  });

  it("finds the counterpart from either side", () => {
    expect(
      getA2AMirror({ sourceGroup: "function", targetGroup: "data", relationType: "reads" }),
    ).toEqual({
      counterpart: { sourceGroup: "data", targetGroup: "function", relationType: "required_by" },
      isPreferred: false,
    });
    expect(
      getA2AMirror({ sourceGroup: "data", targetGroup: "function", relationType: "required_by" })
        ?.isPreferred,
    ).toBe(true);
    expect(
      getA2AMirror({ sourceGroup: "function", targetGroup: "data", relationType: "modifies" }),
    ).toBeUndefined();
  });
});

describe("A2A rules — inverse names", () => {
  it("every type used in the matrix has an inverse name", () => {
    for (const s of GROUPS) {
      for (const t of GROUPS) {
        for (const type of getAllowedA2ARelations(s, t)) {
          expect(A2A_INVERSE_NAMES[type], type).toBeTruthy();
        }
      }
    }
  });

  it("structural mirror pairs invert into each other; required_by reads as requires", () => {
    expect(A2A_INVERSE_NAMES.implements).toBe("implemented_by");
    expect(A2A_INVERSE_NAMES.implemented_by).toBe("implements");
    expect(A2A_INVERSE_NAMES.located_in).toBe("houses");
    expect(A2A_INVERSE_NAMES.houses).toBe("located_in");
    // Not "reads": the inverse must keep the dependency meaning.
    expect(A2A_INVERSE_NAMES.required_by).toBe("requires");
  });

  it("reads from the listed asset", () => {
    expect(a2aRelationName("required_by", "out")).toBe("required_by");
    expect(a2aRelationName("required_by", "in")).toBe("requires");
    expect(a2aRelationName("connected_to", "in")).toBe("connected_to");
  });

  it.each(["de", "en"])("%s has a label and a sentence for every type", (lang) => {
    const file = join(process.cwd(), "src/i18n/locales", lang, "common.json");
    const a2a = JSON.parse(readFileSync(file, "utf-8")).assets.relations.a2a;
    for (const type of Object.keys(A2A_INVERSE_NAMES)) {
      expect(a2a[type], `${lang} label ${type}`).toBeTruthy();
      expect(a2a.sentence[type], `${lang} sentence ${type}`).toMatch(
        /\{\{source\}\}.*\{\{target\}\}/,
      );
    }
  });
});

describe("step order types", () => {
  it("only invokes and configures carry a step order", () => {
    expect([...A2A_STEP_TYPES].sort()).toEqual(["configures", "invokes"]);
    expect(a2aTypeHasStep("invokes")).toBe(true);
    expect(a2aTypeHasStep("required_by")).toBe(false);
  });
});

describe("A2A rules — held_by (asset-tab-system-grouping-design.md G2, FR-G5)", () => {
  it("is allowed from data to system only", () => {
    for (const s of GROUPS) {
      for (const t of GROUPS) {
        const allowed = getAllowedA2ARelations(s, t).includes("held_by");
        expect(allowed, `${s} → ${t}`).toBe(s === "data" && t === "system");
      }
    }
  });

  it("is not a KERN relation and reads as holds from the system", () => {
    expect(isKernA2ARelation("data", "system", "held_by")).toBe(false);
    expect(getA2ARelationOptions("data", "system")).toEqual([
      { relationType: "configures", kern: true },
      { relationType: "held_by", kern: false },
    ]);
    expect(a2aRelationName("held_by", "out")).toBe("held_by");
    expect(a2aRelationName("held_by", "in")).toBe("holds");
    // holds is a name for the target's side, not a second stored type
    expect(Object.keys(A2A_INVERSE_NAMES)).not.toContain("holds");
  });
});

describe("A2A rules — function implemented_by physical (safety-function barrier design S8 b)", () => {
  it("a function may be implemented by a physical device, in that direction only", () => {
    expect(getAllowedA2ARelations("function", "physical")).toEqual(["implemented_by"]);
    // a passive physical asset executes nothing: no implements back
    expect(getAllowedA2ARelations("physical", "function")).not.toContain("implements");
    expect(classifyA2ATargetGroup("function", "physical").targetClass).toBe("valid");
    expect(classifyA2ATargetGroup("physical", "function").targetClass).toBe("valid");
  });

  it("is not a KERN relation and has no mirror pair", () => {
    expect(isKernA2ARelation("function", "physical", "implemented_by")).toBe(false);
    expect(getA2AMirror({ sourceGroup: "function", targetGroup: "physical", relationType: "implemented_by" })).toBeUndefined();
    expect(a2aRelationName("implemented_by", "in")).toBe("implements");
  });
});
