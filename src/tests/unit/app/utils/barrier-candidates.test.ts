// src/tests/unit/app/utils/barrier-candidates.test.ts
//
// Barrier design S7 (b): the Hazard tab's candidates are the function assets
// with their SF-IDs (externalRefs); other groups and empty ids are left out.

import { describe, expect, it } from "vitest";
import { buildBarrierCandidates } from "../../../../app/utils/barrier-candidates";

type Assets = Parameters<typeof buildBarrierCandidates>[0];

describe("buildBarrierCandidates", () => {
  it("function assets only, with display id and trimmed SF-IDs", () => {
    const assets = [
      {
        id: "f1",
        name: "Door interlock",
        displayId: "FUN-1",
        assetGroup: "function",
        properties: { externalRefs: [{ id: " SF-01 ", standard: "ISO 13849" }, { id: " ", standard: "x" }] },
      },
      { id: "f2", name: "Emergency stop", assetGroup: "function" },
      { id: "p1", name: "Light curtain", assetGroup: "physical", properties: { externalRefs: [{ id: "SF-02", standard: "x" }] } },
    ] as unknown as Assets;
    expect(buildBarrierCandidates(assets)).toEqual([
      { id: "f1", name: "Door interlock", displayId: "FUN-1", sfIds: ["SF-01"] },
      { id: "f2", name: "Emergency stop", sfIds: [] },
    ]);
  });

  it("no registry: no candidates", () => {
    expect(buildBarrierCandidates(undefined)).toEqual([]);
  });
});
