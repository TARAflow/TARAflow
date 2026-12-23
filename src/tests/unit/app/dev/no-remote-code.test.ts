// Review 2026-12-12: index.html loaded Tailwind from cdn.tailwindcss.com at
// run time — also in the packaged app: code from a CDN in the renderer, which
// reaches files, git and signing through the preload bridge, and no styles
// without network. Tailwind is built by Vite now; the page loads nothing
// remote.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "../../../../..");
const read = (file: string) => readFileSync(join(root, file), "utf8");

describe("no remote code in the renderer page", () => {
  it("index.html has no script, stylesheet or module from another origin", () => {
    const html = read("index.html");
    const remote = [...html.matchAll(/<(script|link)\b[^>]*\b(src|href)\s*=\s*["']([^"']+)["']/gi)]
      .map((m) => m[3])
      .filter((url) => /^(https?:)?\/\//i.test(url));
    expect(remote).toEqual([]);
    expect(html).not.toMatch(/tailwindcss\.com/);
  });

  it("Tailwind comes from the build: directives in the entry stylesheet, plugin in PostCSS", () => {
    const css = read("src/styles/index.css");
    for (const layer of ["base", "components", "utilities"]) expect(css).toContain(`@tailwind ${layer};`);
    expect(read("src/main.tsx")).toMatch(/import\s+["']\.\/styles\/index\.css["']/);
    const postcss = require(join(root, "postcss.config.cjs")) as { plugins: Record<string, unknown> };
    expect(Object.keys(postcss.plugins)).toContain("tailwindcss");
  });
});
