// taraflow-reporter/tests/component/not-applicable-report.test.ts
//
// proposed-mitigation-dismissal-design.md §4, step 6 (FR-D7, changed by the
// user 2026-12-23): a proposal marked "Not applicable" is left out of the
// threat's proposal list in the report — neither the measure nor its reason
// is written, in every format of the CLI report and in the PDF; the report is
// about the threats. A project without dismissals reads as before.

import { describe, it, expect } from "vitest";
import { fileURLToPath } from "url";
import path from "path";
import { loadProject } from "../../cli/load-project";
import { toDocProjectData } from "../../cli/to-doc-project-data";
import { resolveCliChapters } from "../../cli/resolve-chapters";
import { createCliGenerator } from "../../../src/features/documentation/utils/generators/cli-generators";
import { PdfMakeConverter } from "../../../src/features/documentation/utils/generators/pdfmake-converter";
import { proposalLines } from "../../../src/features/documentation/utils/proposal-lines";
import { DEFAULT_DOC_CONFIGURATION, type DocConfiguration, type DocFormat } from "../../../src/features/documentation/models/doc-types";
import type { Project } from "../../../src/app/models/project-types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(__dirname, "../../../src/tests/fixtures/SmokeDetector.tara.json");
const stubT = (key: string, defaultValue?: string): string => defaultValue ?? key;
const REASON = "No chip on this board — $1 and <tags> stay text";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Dismisses the first catalogue mitigation of every threat of both methods; returns their ids. */
function dismissFirst(project: Project): string[] {
  const ids: string[] = [];
  const p = project as Any;
  for (const table of [...(p.threats?.perElementTables ?? []), ...(p.threats?.perInteractionTables ?? [])]) {
    for (const threat of table.threats) {
      const i = (threat.proposedMitigations ?? []).findIndex((m: Any) => m.id && !m.id.startsWith("M-C-"));
      if (i < 0) continue;
      threat.proposedMitigations[i] = { ...threat.proposedMitigations[i], dismissed: { reason: REASON, at: "2026-12-10T00:00:00.000Z" } };
      ids.push(threat.proposedMitigations[i].id);
    }
  }
  return ids;
}

async function reports(dismiss: boolean) {
  const { project } = await loadProject(FIXTURE);
  const dismissed = dismiss ? dismissFirst(project) : [];
  const base = project.documentation?.configuration ?? DEFAULT_DOC_CONFIGURATION;
  const config: DocConfiguration = { ...base, language: "en", chapters: resolveCliChapters(base.chapters, undefined) };
  const doc = toDocProjectData(project, "en");
  const out: Record<string, string> = {};
  for (const format of ["markdown", "asciidoc", "html", "strictdoc"] as DocFormat[]) {
    out[format] = createCliGenerator(doc, { ...config, format }, stubT).generate().content;
  }
  out.pdf = JSON.stringify(new PdfMakeConverter(doc, { ...config, format: "pdf" }, stubT).createDocumentDefinition({}));
  return { out, dismissed };
}

describe("report — Not applicable per threat (FR-D7)", () => {
  it("proposalLines: the treatment only, dismissed proposals left out", () => {
    const lines = proposalLines([
      { text: "Secure boot", isCustom: false },
      { text: "Chip shield", isCustom: false, dismissed: { reason: "costs $1 — $& no" } },
      { text: "", notes: "own idea", isCustom: true },
    ]);
    expect(lines).toEqual(["Secure boot", "[custom] own idea"]);
  });

  it("no format names a dismissal or its reason", async () => {
    const { out, dismissed } = await reports(true);
    expect(dismissed.length).toBeGreaterThan(0);
    for (const [format, text] of Object.entries(out)) {
      expect(text, format).not.toContain("Not applicable: ");
      expect(text, format).not.toContain("No chip on this board");
    }
  });

  it("the dismissed measure is no longer a bullet of the treatment (markdown)", async () => {
    const before = (await reports(false)).out.markdown;
    const { out, dismissed } = await reports(true);
    const bullet = (text: string) => text.split("•").length - 1;
    expect(bullet(out.markdown)).toBe(bullet(before) - dismissed.length);
  });
});
