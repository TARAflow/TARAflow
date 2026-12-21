// Customer report 2026-12-14: in the DFD toolbar the import and export icons
// were the wrong way round; the Hazard toolbar's import differed too. Manual
// test 0.21 (user 2026-12-21): the direction is relative to the app, as in
// common import icons — import is an arrow into a box (MUI ExitToApp — square,
// the size of Output — lucide FileInput), export an arrow out of it (Output,
// lucide FileOutput); the
// arrows run sideways, so they never read as upload / download, the web pair
// that was easy to confuse. This guard holds every component to the pair.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "../../../..");
const IMPORT = new Set(["ExitToApp"]);
const EXPORT = new Set(["Output"]);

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

  it("no Upload / Download arrow stands for import or export (lucide icons of the app shell)", () => {
    const lucide = tsxFiles(join(ROOT, "src")).filter((file) => {
      const src = readFileSync(file, "utf8");
      const m = /import\s*\{([^}]*)\}\s*from\s*["']lucide-react["']/.exec(src);
      return !!m && /\b(Upload|Download)\b/.test(m[1]);
    });
    expect(lucide.map((f) => f.slice(ROOT.length + 1).replace(/\\/g, "/"))).toEqual([]);
  });

  // Manual test 0.21 (user 2026-12-21): import first, then export — in every
  // toolbar that has both.
  it("import comes before export in every component with both buttons", () => {
    const late = tsxFiles(join(ROOT, "src")).flatMap((file) => {
      const src = readFileSync(file, "utf8");
      const imp = src.indexOf("<ImportIcon");
      const exp = src.indexOf("<ExportIcon");
      if (imp < 0 || exp < 0) return [];
      // the asset export / import dialog shows one mode at a time — no order
      if (file.includes("asset-export-import-dialog")) return [];
      return imp < exp ? [] : [file.slice(ROOT.length + 1).replace(/\\/g, "/")];
    });
    expect(late).toEqual([]);
  });

  it("the DFD and Hazard toolbars are covered", () => {
    const files = aliases().map((a) => a.file);
    expect(files).toContain("src/features/dfd/components/dfd-toolbar.tsx");
    expect(files).toContain("src/features/hazards/components/hazard-toolbar.tsx");
  });
});
