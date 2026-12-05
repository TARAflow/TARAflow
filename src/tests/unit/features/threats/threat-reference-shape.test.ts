// Typed threat references (0.21 cut line row 1, progress item 9; retirement
// plan §5 A3): Threat.linkedElement is a LinkedDFDElement, Threat.dataFlow a
// DataFlowReference (shared/models/dfd-reference-types.ts) instead of `any`.
// A type-only change: the stored references already have exactly this shape
// (checked 2026-12-05 on 3917 threats of the examples and fixtures), so no
// load step normalises them and no file changes — the snapshot hash is not
// affected. This test keeps it so for the stored references of the test
// fixtures (written by the generators of several releases): the fields of the
// types and nothing else.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Project } from "app/models/project-types";
import { parseAndRepair } from "app/services/migration-service";
import type { Threat } from "features/threats/models/threat-types";

const LINKED = ["displayId", "elementId", "elementName", "elementType"];
const LINKED_REQUIRED = ["elementId", "elementName", "elementType"];
const FLOW = ["connectionId", "dataFlowId", "dataFlowName", "sourceId", "sourceName", "sourceType", "targetId", "targetName", "targetType"];
const FLOW_REQUIRED = FLOW.filter((k) => k !== "connectionId");

const threatsOf = (p: Project): Threat[] =>
  [...(p.threats?.perElementTables ?? []), ...(p.threats?.perInteractionTables ?? [])].flatMap((t) => t.threats);

describe.each(["SmokeDetector.tara.json", "Simple_Test_Project.tara.json", "cnc-ref.tara.json", "component-0.19/SmokeDetectorCase.tara.json"])("threat references of %s", (file) => {
  const threats = threatsOf(parseAndRepair(JSON.parse(readFileSync(`src/tests/fixtures/${file}`, "utf-8"))) as Project);

  it("linkedElement: the fields of LinkedDFDElement, nothing else", () => {
    for (const t of threats.filter((x) => x.linkedElement)) {
      const keys = Object.keys(t.linkedElement!);
      expect(keys.filter((k) => !LINKED.includes(k)), t.displayId).toEqual([]);
      expect(LINKED_REQUIRED.filter((k) => !keys.includes(k)), t.displayId).toEqual([]);
    }
  });

  it("dataFlow: the fields of DataFlowReference, nothing else", () => {
    for (const t of threats.filter((x) => x.dataFlow)) {
      const keys = Object.keys(t.dataFlow!);
      expect(keys.filter((k) => !FLOW.includes(k)), t.displayId).toEqual([]);
      expect(FLOW_REQUIRED.filter((k) => !keys.includes(k)), t.displayId).toEqual([]);
    }
  });
});
