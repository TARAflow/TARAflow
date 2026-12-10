// src/tests/unit/features/audit/services/diff-service.dismissal-lines.test.ts
//
// proposed-mitigation-dismissal-design.md §4, step 5 (FR-D6, D3): the audit
// diff shows one readable line per dismissed / restored proposal and per
// edited reason, instead of the whole list as JSON; any other change of the
// list keeps its JSON line, without the markers.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { diffService, proposalDetails } from "features/audit/services/diff-service";
import { parseAndRepair } from "app/services/migration-service";
import { prepareForDisk } from "app/services/prepare-for-disk";
import { dismissProposal, restoreProposal, canDismiss } from "features/threats/services/proposal-dismissal";
import type { Project } from "app";

const A = { reason: "OAuth only", at: "2026-12-10T08:00:00.000Z" };
const B = { reason: "OAuth only, tokens in the OS key store", at: "2026-12-10T09:00:00.000Z" };
const lines = (prev: object[], curr: object[]) =>
  proposalDetails("proposedMitigations", "Mitigations", "Mitigation", prev, curr).map(
    (d) => `${d.fieldLabel}: ${d.oldValue} → ${d.newValue}`,
  );

describe("audit diff — Not applicable lines (FR-D6)", () => {
  it("dismissed: one line with the reason, no JSON", () => {
    expect(lines([{ id: "M-T-001" }, { id: "M-T-002" }], [{ id: "M-T-001", dismissed: A }, { id: "M-T-002" }])).toEqual([
      "Mitigation M-T-001: proposed → not applicable: OAuth only",
    ]);
  });

  it("restored: one line", () => {
    expect(lines([{ id: "M-T-001", dismissed: A }], [{ id: "M-T-001" }])).toEqual([
      "Mitigation M-T-001: not applicable: OAuth only → proposed (restored)",
    ]);
  });

  it("reason edited: old → new (D3)", () => {
    expect(lines([{ id: "M-T-001", dismissed: A }], [{ id: "M-T-001", dismissed: B }])).toEqual([
      "Mitigation M-T-001: not applicable: OAuth only → not applicable: OAuth only, tokens in the OS key store",
    ]);
  });

  it("another change of the list keeps its JSON line, without the markers", () => {
    const details = proposalDetails(
      "proposedMitigations",
      "Mitigations",
      "Mitigation",
      [{ id: "M-T-001" }, { id: "M-T-002", dismissed: A }],
      [{ id: "M-T-001", notes: "see ticket" }, { id: "M-T-002", dismissed: A }],
    );
    expect(details).toHaveLength(1);
    expect(details[0].field).toBe("proposedMitigations");
    expect(details[0].newValue).toBe('[{"id":"M-T-001","notes":"see ticket"},{"id":"M-T-002"}]');
  });

  it("no change, no line; a new entry carrying the marker gets its line next to the JSON", () => {
    expect(lines([{ id: "M-T-001", dismissed: A }], [{ id: "M-T-001", dismissed: A }])).toEqual([]);
    expect(lines([], [{ id: "M-T-001", dismissed: A }])).toEqual([
      'Mitigations: [] → [{"id":"M-T-001"}]',
      "Mitigation M-T-001: (new) → not applicable: OAuth only",
    ]);
  });

  it("verifications are named as such", () => {
    const d = proposalDetails("proposedVerifications", "Verifications", "Verification", [{ id: "V-T-001" }], [{ id: "V-T-001", dismissed: A }]);
    expect(d.map((x) => [x.field, x.fieldLabel])).toEqual([["proposedVerifications.dismissed", "Verification V-T-001"]]);
  });

  it("on a real project: dismissing and restoring is one line each in the threat's details", () => {
    const loaded = parseAndRepair(JSON.parse(readFileSync("src/tests/fixtures/SmokeDetector.tara.json", "utf-8"))) as Project;
    const committed = JSON.parse(JSON.stringify(prepareForDisk(loaded))) as Project;
    const next = parseAndRepair(JSON.parse(JSON.stringify(committed))) as Project;
    const threat = next.threats!.perElementTables.flatMap((t) => t.threats).find((x) => x.proposedMitigations.some((m) => canDismiss(m)))!;
    const index = threat.proposedMitigations.findIndex((m) => canDismiss(m));
    const id = threat.proposedMitigations[index].id!;
    threat.proposedMitigations = threat.proposedMitigations.map((m, i) => (i === index ? dismissProposal(m, "No chip", A.at) : m));
    const details = diffService
      .detectChanges(next, committed)
      .flatMap((p) => p.changes)
      .flatMap((c) => c.details ?? [])
      .filter((d) => d.field.startsWith("proposed"));
    expect(details).toEqual([
      {
        field: "proposedMitigations.dismissed",
        fieldLabel: `Mitigation ${id}`,
        oldValue: "proposed",
        newValue: "not applicable: No chip",
        valueType: "string",
      },
    ]);
    const restored = JSON.parse(JSON.stringify(next)) as Project;
    const back = restored.threats!.perElementTables.flatMap((t) => t.threats).find((x) => x.id === threat.id)!;
    back.proposedMitigations = back.proposedMitigations.map((m) => restoreProposal(m));
    const again = diffService
      .detectChanges(restored, next)
      .flatMap((p) => p.changes)
      .flatMap((c) => c.details ?? [])
      .filter((d) => d.field.startsWith("proposed"));
    expect(again.map((d) => d.newValue)).toEqual(["proposed (restored)"]);
  });
});
