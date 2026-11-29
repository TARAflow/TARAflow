// scripts/property-reference/main.ts
// Writes doc/reference/dfd-element-properties.{en,de}.md from the code.
// Run: npm run gen:property-reference
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { OUTPUT_FILES, REPO_ROOT, renderPropertyReference, type Lang } from "./core";

for (const lang of Object.keys(OUTPUT_FILES) as Lang[]) {
  const file = join(REPO_ROOT, OUTPUT_FILES[lang]);
  writeFileSync(file, renderPropertyReference(lang));
  console.log(`wrote ${OUTPUT_FILES[lang]}`);
}
