// ChipBoundary F-2 (0.21; embedrisk-input-emb3d-slc-design.md §5): side-channel
// protection marks the side-channel countermeasures implemented (Reduce) — the
// threats stay. Back to none: the next sync removes the marks
// (refreshImplementedFlags, the close-loop fields implementedByProperty /
// implementedByValue).
import { describe, expect, it } from "vitest";
import { getImplementedMitigationHints, refreshImplementedFlags } from "features/threats/services/implemented-controls-mapper";

const ids = (props: Record<string, unknown>, stride: "I" | "T" = "I") =>
  getImplementedMitigationHints("ChipBoundary", props, stride).map((h) => h.id);

describe("side-channel protection → implemented countermeasures", () => {
  it("certified: the generic side-channel countermeasure and M-CB-SCA-001 … 003 — not the board-level potting M-CB-SCA-004", () => {
    expect(ids({ sideChannelProtection: "certified" })).toEqual(["M-CB-I-001", "M-CB-SCA-001", "M-CB-SCA-002", "M-CB-SCA-003"]);
  });

  it("basic: vendor countermeasures without an evaluation — generic hardening only (constant-time crypto is firmware)", () => {
    expect(ids({ sideChannelProtection: "basic" })).toEqual(["M-CB-I-001"]);
  });

  it("none, unset, another STRIDE category: nothing", () => {
    expect(ids({ sideChannelProtection: "none" })).toEqual([]);
    expect(ids({})).toEqual([]);
    expect(ids({ sideChannelProtection: "certified" }, "T")).toEqual([]);
  });

  it("each mark names the property and value (close loop)", () => {
    expect(getImplementedMitigationHints("ChipBoundary", { sideChannelProtection: "basic" }, "I")[0]).toEqual({
      id: "M-CB-I-001",
      alreadyImplemented: true,
      implementedByProperty: "sideChannelProtection",
      implementedByValue: "basic",
    });
  });

  it("set back to none: the next refresh removes the marks", () => {
    const marked = [
      { id: "M-CB-SCA-001", alreadyImplemented: true, implementedByProperty: "sideChannelProtection", implementedByValue: "certified" },
    ];
    const now = getImplementedMitigationHints("ChipBoundary", { sideChannelProtection: "none" }, "I");
    expect(refreshImplementedFlags(marked, now)).toEqual([{ id: "M-CB-SCA-001" }]);
  });
});
