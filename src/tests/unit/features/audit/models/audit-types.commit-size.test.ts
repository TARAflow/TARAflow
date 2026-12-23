// User 2026-12-24: the audit commit message must carry only what is needed.
// The converted SmokeDetector example produced 288 KB — full description
// texts old → new and the raw mitigation JSON of 447 threats (and failed with
// spawn E2BIG). Short values stay old → new; lists of records by the ids they
// gained and lost; long texts by name only, in one line per change.
import { describe, expect, it } from "vitest";
import { commitDetailLines, generateCommitMessage } from "features/audit/models/audit-types";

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
    expect(msg).toContain("~ T-0: Threat 0");
    expect(msg).toContain("Mitigations: +M-E-007");
    expect(msg.length).toBeLessThan(60_000);
  });
});
