// 0.22 item 6 step 2b (update-key-credential-coverage.md §4): the further gap
// causes a slot winner carries are shown wherever the cause is — the risk
// dialog (component test) and the report, in the report language, one line
// "Further cause: …" under the threat description.

import { describe, expect, it } from "vitest";
import "i18n/services/i18n";
import type { Threat } from "features/threats/models/threat-types";
import type { Project } from "app/models/project-types";
import { furtherCausesFor } from "app/services/shown-threat-texts";
import { transformProjectToDocData } from "app/services/doc-transform";
import { parseAndRepair } from "app/services/migration-service";
import { getLocalizedElementCause } from "features/threats/services/threat-catalog-service";
import { furtherCauseLines } from "features/documentation/utils/imported-report";
import { MarkdownGenerator } from "features/documentation/utils/generators/markdown-generator";
import { PdfMakeConverter } from "features/documentation/utils/generators/pdfmake-converter";
import { DEFAULT_CHAPTER_CONFIG, createDefaultDocData } from "features/documentation/models/doc-types";
import { loadProjectFixture } from "../../../fixtures/load-fixture";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const t = ((k: string, d?: string) => d ?? k) as never;

const loaded = parseAndRepair(loadProjectFixture("Simple_Test_Project.tara.json"))!;
const gapD001 = { kind: "element" as const, domain: "gap", templateId: "D-001" };

/** The fixture with the further cause gap D-001 on its first per-element threat. */
function withFurtherCause(): { project: Project; threat: Threat } {
  const tables = loaded.threats!.perElementTables;
  const threat = { ...tables[0].threats[0], furtherCauses: [gapD001] } as Threat;
  const project = {
    ...loaded,
    threats: {
      ...loaded.threats!,
      perElementTables: [{ ...tables[0], threats: [threat, ...tables[0].threats.slice(1)] }, ...tables.slice(1)],
    },
  } as Project;
  return { project, threat };
}

const cfg = (): Any => ({
  ...createDefaultDocData().configuration,
  language: "en",
  chapters: DEFAULT_CHAPTER_CONFIG.filter((c) => c.id === "threats-per-element"),
});

describe("further causes in the report (item 6 step 2b)", () => {
  const de = getLocalizedElementCause("D-001", "gap", "de");
  const en = getLocalizedElementCause("D-001", "gap", "en");

  it("the catalogue has both texts (else the test proves nothing)", () => {
    expect(de).toBeTruthy();
    expect(en).toBeTruthy();
    expect(de).not.toBe(en);
  });

  it("transformProjectToDocData: the further causes in the report language, only for threats that have some", () => {
    const { project, threat } = withFurtherCause();
    expect(transformProjectToDocData(project, "de").computed.furtherCauses).toEqual(new Map([[threat.id, [de]]]));
    expect(transformProjectToDocData(project, "en").computed.furtherCauses).toEqual(new Map([[threat.id, [en]]]));
    expect(transformProjectToDocData(loaded, "en").computed.furtherCauses?.size ?? 0).toBe(0);
  });

  it("furtherCauseLines: one line per cause; none without", () => {
    const computed = { furtherCauses: new Map([["T1", ["a", "b"]]]) };
    expect(furtherCauseLines("T1", computed, t)).toEqual(["Further cause: a", "Further cause: b"]);
    expect(furtherCauseLines("T2", computed, t)).toEqual([]);
    expect(furtherCauseLines("T1", undefined, t)).toEqual([]);
  });

  it("markdown and PDF: the line under the threat description", () => {
    const { project, threat } = withFurtherCause();
    const doc = transformProjectToDocData(project, "en");
    const md = new MarkdownGenerator(doc, cfg(), t).generate().content;
    const row = md.split("\n").find((l) => l.includes(threat.displayId!) && l.includes("Further cause:"));
    expect(row).toBeDefined();
    expect(row).toContain(`<br>Further cause: ${en}`);
    const pdf = JSON.stringify(new PdfMakeConverter(doc, cfg(), t).createDocumentDefinition().content);
    expect(pdf).toContain(JSON.stringify(`\nFurther cause: ${en}`).slice(1, -1));
  });
});

describe("furtherCausesFor (the UI's lookup)", () => {
  it("texts per threat id in the language; unknown id or none → []", () => {
    const { project, threat } = withFurtherCause();
    const show = furtherCausesFor(project.threats, "de");
    expect(show(threat.id)).toEqual([getLocalizedElementCause("D-001", "gap", "de")]);
    expect(show(project.threats!.perElementTables[0].threats[1]?.id)).toEqual([]);
    expect(show(undefined)).toEqual([]);
    expect(furtherCausesFor(null, "en")("x")).toEqual([]);
  });
});
