// src/tests/unit/features/hazards/services/barrier-import-proposals.test.ts
//
// Safety-function barrier design S7 (b), FR-S12: mitigates proposals from the
// imported "Safety function" column — matched against SF-ID, display id and
// name of the function assets; existing edges are not proposed again; names
// no function asset carries are reported, never created.

import { describe, expect, it } from "vitest";
import { proposeBarriersFromImport, type BarrierCandidate, type HazardData } from "features/hazards";
import type { HazardItem, HazardItemId, HazardRelation } from "shared";

const hz = (id: string, safetyFunction?: string): HazardItem =>
  ({
    id: id as HazardItemId,
    label: id,
    combinationType: "ANY",
    source: "imported",
    ...(safetyFunction !== undefined ? { importMeta: { safetyFunction } } : {}),
  }) as HazardItem;

const data = (hazards: HazardItem[], relations: HazardRelation[] = []): HazardData =>
  ({ hazards, relations, lastModified: "2026-12-10T00:00:00.000Z" }) as unknown as HazardData;

// robot cell of safety model §5
const CANDIDATES: BarrierCandidate[] = [
  { id: "f-door", name: "Door interlock", displayId: "FUN-1", sfIds: ["SF-01"] },
  { id: "f-curtain", name: "Light curtain muting / stop", displayId: "FUN-2", sfIds: ["SF-02"] },
  { id: "f-estop", name: "Emergency stop", displayId: "FUN-3", sfIds: [] },
];

describe("proposeBarriersFromImport", () => {
  it("matches the SF-ID, the display id and the name, case and spaces ignored", () => {
    const r = proposeBarriersFromImport(
      data([hz("H1", " sf-01 "), hz("H2", "fun-3"), hz("H3", "emergency   STOP")]),
      CANDIDATES,
    );
    expect(r.proposals.map((p) => [p.hazardId, p.assetId, p.matchedBy, p.ambiguous])).toEqual([
      ["H1", "f-door", "sfId", false],
      ["H2", "f-estop", "displayId", false],
      ["H3", "f-estop", "name", false],
    ]);
    expect(r.unmatched).toEqual([]);
  });

  it("splits a cell naming several safety functions, the whole cell first", () => {
    const r = proposeBarriersFromImport(
      data([hz("H1", "SF-01; SF-02\nSF-99"), hz("H2", "Light curtain muting / stop")]),
      CANDIDATES,
    );
    expect(r.proposals.map((p) => [p.hazardId, p.assetId, p.token])).toEqual([
      ["H1", "f-door", "SF-01"],
      ["H1", "f-curtain", "SF-02"],
      // the name contains a separator: the whole cell matches, it is not split
      ["H2", "f-curtain", "Light curtain muting / stop"],
    ]);
    expect(r.unmatched).toEqual([{ hazardId: "H1", token: "SF-99" }]);
  });

  it("\"ID: name\" / \"ID – name\" / \"ID - name\" (review of patch 57): the id first, else the name", () => {
    const candidates: BarrierCandidate[] = [
      { id: "estop", name: "Not-Halt", displayId: "FUN-7", sfIds: ["SF-01"] },
      { id: "door", name: "Schutztür überwachen", sfIds: [] },
      { id: "curtain", name: "Light curtain", displayId: "FUN-9", sfIds: ["SF-02"] },
    ];
    const r = proposeBarriersFromImport(
      data([
        hz("H1", "SF-01: Not-Halt"),
        hz("H2", "SF-01 – Not-Halt"),
        hz("H3", "SF-01 - Not-Halt"),
        hz("H4", "FUN-7—Not-Halt"),
        hz("H5", "SF-99: Schutztür überwachen"), // unknown id, the name matches
        hz("H6", "SF-02: Not-Halt"), // id and name disagree: the id wins
        hz("H7", "SF-01: Not-Halt; SF-02 – Light curtain"),
        hz("H8", "SF-98: Unknown"),
      ]),
      candidates,
    );
    expect(r.proposals.map((p) => [p.hazardId, p.assetId, p.matchedBy])).toEqual([
      ["H1", "estop", "sfId"],
      ["H2", "estop", "sfId"],
      ["H3", "estop", "sfId"],
      ["H4", "estop", "displayId"],
      ["H5", "door", "name"],
      ["H6", "curtain", "sfId"],
      ["H7", "estop", "sfId"],
      ["H7", "curtain", "sfId"],
    ]);
    expect(r.unmatched).toEqual([{ hazardId: "H8", token: "SF-98: Unknown" }]);
  });

  it("a hyphen without spaces does not split: \"SF-01\" and \"Not-Halt\" stay whole", () => {
    const r = proposeBarriersFromImport(data([hz("H1", "SF-0"), hz("H2", "Not")]), [
      { id: "estop", name: "Not-Halt", sfIds: ["SF-01"] },
      { id: "x", name: "Halt", displayId: "SF", sfIds: [] },
    ]);
    expect(r.proposals).toEqual([]);
    expect(proposeBarriersFromImport(data([hz("H1", "SF-Halt")]), [{ id: "x", name: "Halt", displayId: "SF", sfIds: [] }]).proposals).toEqual([]);
  });

  it("an SF-ID wins over a name; a token fitting several assets is ambiguous", () => {
    const candidates: BarrierCandidate[] = [
      { id: "a", name: "SF-01", sfIds: [] },
      { id: "b", name: "Door interlock", sfIds: ["SF-01"] },
      { id: "c", name: "Stop", sfIds: [] },
      { id: "d", name: "stop", sfIds: [] },
    ];
    const r = proposeBarriersFromImport(data([hz("H1", "SF-01"), hz("H2", "Stop")]), candidates);
    expect(r.proposals.map((p) => [p.hazardId, p.assetId, p.ambiguous])).toEqual([
      ["H1", "b", false],
      ["H2", "c", true],
      ["H2", "d", true],
    ]);
  });

  it("an existing mitigates edge is not proposed again; a cause is no barrier", () => {
    const relations = [
      { type: "mitigates", from: "f-door", to: "H1" },
      { type: "contributes_to", from: "f-curtain", to: "H1" },
    ] as unknown as HazardRelation[];
    const r = proposeBarriersFromImport(data([hz("H1", "SF-01, SF-02")], relations), CANDIDATES);
    expect(r.proposals.map((p) => p.assetId)).toEqual(["f-curtain"]);
  });

  it("the same asset named twice in one cell is proposed once", () => {
    const r = proposeBarriersFromImport(data([hz("H1", "SF-01, FUN-1")]), CANDIDATES);
    expect(r.proposals).toHaveLength(1);
  });

  it("no column, an empty cell or no candidates: nothing proposed, names reported", () => {
    expect(proposeBarriersFromImport(data([hz("H1"), hz("H2", "  ")]), CANDIDATES)).toEqual({
      proposals: [],
      unmatched: [],
    });
    expect(proposeBarriersFromImport(data([hz("H1", "SF-01")]), [])).toEqual({
      proposals: [],
      unmatched: [{ hazardId: "H1", token: "SF-01" }],
    });
  });
});
