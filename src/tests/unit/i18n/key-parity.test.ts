// src/tests/unit/i18n/key-parity.test.ts
//
// 0.21 (review of the other instance, 2026-12-10): en and de had drifted —
// 21 keys only in en, 24 only in de. Some German keys had their names
// translated instead of their values (`options.ja` for `options.yes`,
// `config.tooManyCriteria` for `dialog.tooManyCriteria`), others were left
// over from an older design; and texts the code uses showed in English in the
// German UI. Guard: every namespace exists in both languages with exactly the
// same keys (plural forms included — en and de share _one / _other).

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(__dirname, "../../../i18n/locales");
const files = (lang: string) => readdirSync(join(DIR, lang)).filter((f) => f.endsWith(".json")).sort();
const load = (lang: string, file: string): unknown => JSON.parse(readFileSync(join(DIR, lang, file), "utf8"));

/** Leaf keys as dotted paths (an array is one leaf — a list of lines). */
function leafKeys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => leafKeys(v, prefix ? `${prefix}.${k}` : k));
}

describe("i18n: en and de have the same keys", () => {
  it("the same namespace files", () => {
    expect(files("de")).toEqual(files("en"));
  });

  for (const file of files("en")) {
    it(file, () => {
      const en = new Set(leafKeys(load("en", file)));
      const de = new Set(leafKeys(load("de", file)));
      expect({ onlyEn: [...en].filter((k) => !de.has(k)), onlyDe: [...de].filter((k) => !en.has(k)) }).toEqual({
        onlyEn: [],
        onlyDe: [],
      });
    });
  }
});
