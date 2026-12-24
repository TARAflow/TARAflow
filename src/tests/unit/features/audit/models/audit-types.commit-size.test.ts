// User 2026-12-24: the audit commit message must carry only what is needed.
// The converted SmokeDetector example produced 288 KB — full description
// texts old → new and the raw mitigation JSON of 447 threats (and failed with
// spawn E2BIG). Short values stay old → new; lists of records by the ids they
// gained and lost; long texts by name only, in one line per change.
import { describe, expect, it } from "vitest";
import { commitDetailLines, generateCommitMessage, groupedChangeLines } from "features/audit/models/audit-types";

const long = (s: string) => `${s} `.repeat(20).trim();
const detail = (fieldLabel: string, oldValue: unknown, newValue: unknown) => ({ fieldLabel, oldValue, newValue });

describe("commitDetailLines", () => {
  it("short values old → new, as before (ratings, factors, status)", () => {
    expect(commitDetailLines([detail("Factor skill_level", "2 (manual)", "4"), detail("Status", "open", "implemented")])).toEqual([
      "Factor skill_level: 2 (manual) → 4",
      "Status: open → implemented",
    ]);
    expect(commitDetailLines([detail("properties.tlsTermination", undefined, ["none"])])).toEqual(["properties.tlsTermination: — → none"]);
  });

  it("long texts by name only, together in one line", () => {
    expect(
      commitDetailLines([
        detail("Threat Description", long("old threat"), long("new threat")),
        detail("Attack Description", long("old attack"), long("new attack")),
        detail("description", undefined, long("a new description")),
      ]),
    ).toEqual(["Text changed: Threat Description, Attack Description, description"]);
  });

  it("a list of records by the ids it gained and lost — also a JSON string, also a short one", () => {
    const before = JSON.stringify([{ id: "M-E-001" }, { id: "M-E-002" }]);
    const after = JSON.stringify([{ id: "M-E-001" }, { id: "M-E-007", alreadyImplemented: true }]);
    expect(commitDetailLines([detail("Mitigations", before, after)])).toEqual(["Mitigations: +M-E-007, -M-E-002"]);
    expect(commitDetailLines([detail("Verifications", [{ id: "V-1" }], [{ id: "V-1" }, { id: "V-2" }])])).toEqual(["Verifications: +V-2"]);
  });

  it("a list whose records changed but not their ids: by name", () => {
    expect(commitDetailLines([detail("Mitigations", [{ id: "M-1", status: "open" }], [{ id: "M-1", status: "done" }])])).toEqual([
      "Text changed: Mitigations",
    ]);
  });

  it("no change, no line", () => {
    expect(commitDetailLines([detail("Status", "open", "open"), detail("Mitigations", "[]", [])])).toEqual([]);
  });
});

describe("generateCommitMessage — size", () => {
  it("447 regenerated threats with long texts stay small; the texts are not in the message", () => {
    const changes = Array.from({ length: 447 }, (_, i) => ({
      type: "modified",
      id: `T-${i}`,
      name: `Threat ${i}`,
      description: "modified",
      details: [
        detail("Threat Description", long(`old text ${i}`), long(`new text ${i}`)),
        detail("Attack Description", long(`old attack ${i}`), long(`new attack ${i}`)),
        detail("Mitigations", JSON.stringify([{ id: "M-E-001", implementedByProperty: "malwareProtection" }]), JSON.stringify([{ id: "M-E-001", implementedByProperty: "malwareProtection" }, { id: "M-E-007" }])),
      ],
    }));
    const msg = generateCommitMessage({
      round: "Detail Review",
      affectedPhases: ["Threats"],
      batchSize: 447,
      author: "Tester",
      changes: [{ phase: "threats", phaseLabel: "Threats", changeCount: 447, changes }],
    } as never);
    expect(msg).not.toContain("new text 1");
    expect(msg).not.toContain("implementedByProperty");
    // grouped (user 2026-12-24): one line for the 447, the first ids, the rest counted
    expect(msg).toContain("    ~ 447× Mitigations: +M-E-007; Text changed: Threat Description, Attack Description");
    expect(msg).toContain("        T-0, T-1, T-2");
    expect(msg).toContain("(+427 more)");
    expect(msg.length).toBeLessThan(1_000);
  });
});

describe("groupedChangeLines", () => {
  const change = (id: string, details: ReturnType<typeof detail>[], extra: Record<string, unknown> = {}) =>
    ({ type: "modified", id, name: "", description: "modified", details, ...extra }) as never;

  it("groups by the fields that changed, the biggest group first; equal values shown, differing ones by name", () => {
    const lines = groupedChangeLines([
      change("P-1", [detail("tls", undefined, ["none"]), detail("description", undefined, long("first description"))]),
      change("P-2", [detail("Status", "open", "done")]),
      change("P-3", [detail("tls", undefined, ["none"]), detail("description", undefined, long("second description"))]),
      change("P-4", [detail("Status", "open", "verified")]),
      change("P-5", [detail("Status", "open", "done")]),
    ]);
    expect(lines).toEqual([
      "    ~ 3× Status",
      "        P-2, P-4, P-5",
      "    ~ 2× tls: — → none; Text changed: description",
      "        P-1, P-3",
    ]);
  });

  it("added and removed apart; the id the analyst knows for internal ids; a group of one as without grouping", () => {
    const lines = groupedChangeLines([
      change("uuid-1", [], { type: "deleted", name: "SHE-S-1 (S)", internalId: true }),
      change("uuid-2", [], { type: "deleted", name: "CTE-S-1 (S)", internalId: true }),
      change("uuid-3", [], { type: "added", name: "DA-009 Sensor", internalId: true }),
      change("cat", [detail("Version", 1, 2)], { name: "Threat catalogue", internalId: true }),
    ]);
    expect(lines).toEqual([
      "    - 2× removed",
      "        SHE-S-1, CTE-S-1",
      // a group of one: as without grouping
      "    + DA-009 Sensor",
      "    ~ Threat catalogue",
      "        Version: 1 → 2",
    ]);
  });

  it("up to 10 changes a phase keeps one block per change", () => {
    const changes = Array.from({ length: 10 }, (_, i) => change(`P-${i}`, [detail("Status", "open", "done")]));
    const msg = generateCommitMessage({
      round: "Detail Review",
      affectedPhases: ["DFD"],
      batchSize: 10,
      author: "Tester",
      changes: [{ phase: "dfd", phaseLabel: "DFD", changeCount: 10, changes }],
    } as never);
    expect(msg).toContain("    ~ P-0\n        Status: open → done");
    expect(msg).not.toContain("10×");
  });
});
