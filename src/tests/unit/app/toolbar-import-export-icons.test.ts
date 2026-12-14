// Customer report 2026-12-14: in the DFD toolbar the import and export icons
// were the wrong way round (import showed a download arrow, export an upload
// arrow); the Hazard toolbar's import showed a download arrow too. Every
// other toolbar uses Upload for import and Download for export — this guard
// holds every component to that.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "../../../..");
const IMPORT = new Set(["Upload", "FileUpload", "UploadFile"]);
const EXPORT = new Set(["Download", "FileDownload"]);

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "tests" || name === "node_modules") return [];
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return name.endsWith(".tsx") ? [path] : [];
  });
}

/** `<MuiIcon> as ImportIcon` / `as ExportIcon` aliases in the icon imports. */
function aliases(): Array<{ file: string; icon: string; alias: "ImportIcon" | "ExportIcon" }> {
  return tsxFiles(join(ROOT, "src")).flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/\b(\w+) as (ImportIcon|ExportIcon)\b/g)].map((m) => ({
      // posix separators: on Windows `join` yields backslashes (CI 2026-12-14)
      file: file.slice(ROOT.length + 1).replace(/\\/g, "/"),
      icon: m[1],
      alias: m[2] as "ImportIcon" | "ExportIcon",
    })),
  );
}

describe("import / export icons", () => {
  it("import is an upload arrow, export a download arrow — in every component", () => {
    const found = aliases();
    expect(found.length).toBeGreaterThanOrEqual(10);
    const wrong = found.filter(({ icon, alias }) => !(alias === "ImportIcon" ? IMPORT : EXPORT).has(icon));
    expect(wrong).toEqual([]);
  });

  it("the DFD and Hazard toolbars are covered", () => {
    const files = aliases().map((a) => a.file);
    expect(files).toContain("src/features/dfd/components/dfd-toolbar.tsx");
    expect(files).toContain("src/features/hazards/components/hazard-toolbar.tsx");
  });
});
