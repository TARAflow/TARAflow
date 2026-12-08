// The DFD element property reference (doc/reference/dfd-element-properties.
// {en,de}.md) is generated from the property interfaces, the dfd i18n texts
// and FIELD_PURPOSE_REGISTER. This test fails when a committed file no longer
// matches the code — run `npm run gen:property-reference` and commit the result.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  OUTPUT_FILES,
  REPO_ROOT,
  readModel,
  renderPropertyReference,
  type Lang,
} from "../../../../scripts/property-reference/core";

describe("DFD element property reference", () => {
  it("covers every element type with its fields", () => {
    const model = readModel();
    expect(model.size).toBe(11);
    for (const [iface, fields] of model) {
      expect(fields.length, iface).toBeGreaterThan(5);
    }
  });

  it.each(Object.keys(OUTPUT_FILES) as Lang[])("committed %s file is up to date", (lang) => {
    // line endings as the generator writes them: a Windows checkout
    // (core.autocrlf) gives CRLF (CI 2026-12-04)
    const committed = readFileSync(join(REPO_ROOT, OUTPUT_FILES[lang]), "utf-8").replace(/\r\n/g, "\n");
    expect(committed, `run "npm run gen:property-reference"`).toBe(renderPropertyReference(lang));
  });
});
