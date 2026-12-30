// The threat texts and their language (0.22 items 5a / 5b,
// threat-text-language.md §7). Model: src/tests/fixtures/threat-text-model.ts.
//
// Step 2 (patch 27) pinned the texts per threat in both languages,
// "<anchor>|<STRIDE>|<end>|<template>|<en hash>|<de hash>" (fnv1a-12 of
// threat \n attack \n cause) — then every writer stored the language the UI
// had. Step 3: the writers take the project language (info.language; the UI
// language while it is absent) and the same strings come out per template and
// language — the golden lines did not change.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import "i18n/services/i18n";
import i18n from "i18n/services/i18n";
import { fnv1aHex12 } from "shared/utils/fnv1a";
import type { Threat, ThreatTable } from "features/threats/models/threat-types";
import { repairThreatTexts } from "features/threats/services/threat-text-repair";
import { generateTextModel, mixedTextModel, type TextModelTables } from "../fixtures/threat-text-model";

const all = (m: TextModelTables) => [...m.perElement, ...m.perInteraction].flatMap((t: ThreatTable) => t.threats);
const anchor = (t: Threat) => t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId;
const key = (t: Threat) => `${anchor(t)}|${t.strideCategory}|${t.interactionContext?.victimRole ?? ""}|${t.templateId}`;
const textHash = (t: Threat) => fnv1aHex12(`${t.threatDescription}\n${t.attackDescription}\n${t.causeDescription}`);

const GOLDEN: string[] = [
  "P-1|S||S-002|21d5c166e44f|4e7e6ff66301",
  "P-1|T||T-001|3faa675f8cd6|7608ce335c8f",
  "P-1|R||R-002|27cdf1021f96|d2beaa669572",
  "P-1|I||I-001|58ff8cd235b4|f5fa8ee15bfa",
  "P-1|D||D-001|779a9aa0ecce|7c4fed321d48",
  "P-1|E||E-001|41f60a331bef|2805a817086f",
  "SE-1|S||S-003|369da73e3f1d|d9fe523db736",
  "SE-1|T||T-015|c014cd250f70|af712bb45bee",
  "SE-1|D||D-007|9d4fa334ff71|cf7c88fc885b",
  "AC-1|S||S-004|f5bf76528aed|d87e366360d7",
  "AC-1|T||T-016|726af459a013|d54fa6b0f6e6",
  "AC-1|D||D-010|08852c50d597|5646be05d9a6",
  "DS-1|T||T-005|1bed44e5981c|b2c3a5058f9b",
  "DS-1|R||R-004|f315d63e769d|1e1afefdbe5d",
  "DS-1|I||I-005|53120f621109|1757a926216a",
  "DS-1|D||D-004|a8f8d29f3c9f|216678248e4e",
  "DF-1|T||T-009|94a2b5e90ad5|13cff893874d",
  "DF-1|I||I-003|5742cae7cc51|98aa50edd841",
  "DF-1|D||D-004|804f03e767d8|da7c3c617c17",
  "DF-2|T||T-009|94a2b5e90ad5|13cff893874d",
  "DF-2|I||I-003|5742cae7cc51|98aa50edd841",
  "DF-2|D||D-004|804f03e767d8|da7c3c617c17",
  "DF-3|T||T-003|930f0687fa56|31b0022e6b8f",
  "DF-3|I||I-003|5742cae7cc51|98aa50edd841",
  "DF-3|D||D-003|c699d2f5ef6f|c43c352fc2d4",
  "DF-4|T||T-003|930f0687fa56|31b0022e6b8f",
  "DF-4|I||I-003|5742cae7cc51|98aa50edd841",
  "DF-4|D||D-003|c699d2f5ef6f|c43c352fc2d4",
  "DF-5|T||T-009|94a2b5e90ad5|13cff893874d",
  "DF-5|I||I-003|5742cae7cc51|98aa50edd841",
  "DF-5|D||D-004|804f03e767d8|da7c3c617c17",
  "EE-1|S||S-001|5588faab1ef9|c804d361b6d4",
  "EE-1|R||R-001|add23b62e536|b9fda0081833",
  "SE-2|S||S-003|369da73e3f1d|d9fe523db736",
  "SE-2|T||T-015|c014cd250f70|af712bb45bee",
  "SE-2|D||D-007|9d4fa334ff71|cf7c88fc885b",
  "DF-1|S|source|S-005|57e04cdaf26f|8aeee4e45fcb",
  "DF-1|T|source|T-018|8954f964d508|6d53b09b5528",
  "DF-1|R|source|R-002|62dc99fbc199|e0abd0665452",
  "DF-1|I|source|I-002|6b04cc7a7bfd|ff7d76fb0a32",
  "DF-1|D|source|D-002|e59cd81bc441|f9638b1db00e",
  "DF-1|E|source|E-002|86a563520550|36c34e49d9a5",
  "DF-2|S|source|S-002|31589c02000f|385dad7b243a",
  "DF-2|T|source|T-002|cb1b37112780|ab5e21c21932",
  "DF-2|R|source|R-002|98d69a2cabfb|189d2d8326b1",
  "DF-2|I|source|I-002|3d2291bb4c6e|2eaf53ae0d2a",
  "DF-2|D|source|D-002|b96ce2cd55dc|e46d664dfafa",
  "DF-2|E|source|E-002|dbe02ec1b96e|267a106c20b4",
  "DF-3|S|source|S-002|8dfa30d62f7a|d217edab22ed",
  "DF-3|T|source|T-002|015f33cb2550|c113da4c62ae",
  "DF-3|R|source|R-002|1dca7c63019a|de7be1889bcf",
  "DF-3|I|source|I-002|c0f1e03b9dc7|596f93e87c78",
  "DF-3|D|source|D-002|20131b0a6515|2e0f21f26600",
  "DF-3|E|source|E-002|1da185db7c13|7dc0944e52af",
  "DF-4|S|source|S-002|d223642f535a|e1ca40b084c6",
  "DF-4|T|source|T-002|d59c7f46b9e0|10e563e31ab2",
  "DF-4|R|source|R-002|022f1b576b4a|d9b5e2ca8953",
  "DF-4|I|source|I-002|3bd826949271|4a30da2d4af6",
  "DF-4|D|source|D-002|5d6a8a1de830|02a2d6cbce33",
  "DF-4|E|source|E-002|6925d9e4fa7b|b6f67597ad63",
  "DF-4|S|target|S-001|b551888416a6|78e900b01c05",
  "DF-4|T|target|T-001|617b6c0e3cc3|01eb169733bf",
  "DF-4|R|target|R-001|83abcee56228|76c55cb05445",
  "DF-4|I|target|I-001|580a409bea3d|bd972c173cdb",
  "DF-4|D|target|D-001|dbb01188c1e0|b38e51b8ddfe",
  "DF-4|E|target|E-001|dfaee1a644ad|f4b23dd5661e",
  "DF-5|S|source|S-005|57e04cdaf26f|8aeee4e45fcb",
  "DF-5|T|source|T-018|8954f964d508|6d53b09b5528",
  "DF-5|R|source|R-002|f7a8a83fc822|769282763c93",
  "DF-5|I|source|I-002|2571457cabb7|bd007c9110e0",
  "DF-5|D|source|D-002|61a91c599500|2d74cbf7c62d",
  "DF-5|E|source|E-002|6c26e2b04147|93e01327e9a0",
  "DF-5|S|target|S-001|d61199081333|0c08726010c2",
  "DF-5|T|target|T-019|8ccc323daf5e|a2e728d35a82",
  "DF-5|R|target|R-001|62bff865133d|4d2eb128a2ab",
  "DF-5|I|target|I-001|9f2ef58b2323|2080415358bb",
  "DF-5|D|target|D-003|804f03e767d8|da7c3c617c17",
  "DF-5|E|target|E-001|a553f58a08fb|4397d1f1f5ca",
  "SE-1|T||T-015|c014cd250f70|af712bb45bee",
  "SE-1|D||D-007|9d4fa334ff71|cf7c88fc885b",
  "SE-2|T||T-015|c014cd250f70|af712bb45bee",
  "SE-2|D||D-007|9d4fa334ff71|cf7c88fc885b",
];

describe("threat texts — characterization before the project language (0.22 item 5)", () => {
  it("golden: the texts per threat in English and German", async () => {
    const en = all(await generateTextModel("en"));
    const de = all(await generateTextModel("de"));
    expect(de.map(key)).toEqual(en.map(key)); // the same threats, only the language differs
    const lines = en.map((t, i) => `${key(t)}|${textHash(t)}|${textHash(de[i]!)}`);
    expect(lines).toEqual(GOLDEN);
  });

  it("without a project language the UI language decides: each catalogue text differs between en and de", async () => {
    const en = all(await generateTextModel("en"));
    const de = all(await generateTextModel("de"));
    const catalogue = en.map((t, i) => [t, de[i]!] as const).filter(([t]) => t.templateId && !t.templateId.startsWith("__generic"));
    expect(catalogue.length).toBeGreaterThan(40);
    for (const [e, g] of catalogue) {
      expect(g.threatDescription, key(e)).not.toBe(e.threatDescription);
      expect(g.attackDescription, key(e)).not.toBe(e.attackDescription);
    }
  });

  it("the project language wins over the UI: a German UI writes an English project's texts in English, and back", async () => {
    const en = all(await generateTextModel("en"));
    const de = all(await generateTextModel("de"));
    const deUiEnProject = all(await generateTextModel("de", "en"));
    const enUiDeProject = all(await generateTextModel("en", "de"));
    expect(deUiEnProject.map(textHash)).toEqual(en.map(textHash));
    expect(enUiDeProject.map(textHash)).toEqual(de.map(textHash));
  });

  it("every catalogue threat carries its templateRef, and the ref resolves to its stored text", async () => {
    const tables = await generateTextModel("de", "en");
    const threats = all(tables);
    const catalogue = threats.filter((t) => t.templateId && !t.templateId.startsWith("__generic"));
    expect(catalogue.every((t) => t.templateRef && t.templateRef.domain)).toBe(true);
    // interaction texts come from interaction templates, element texts from element templates
    expect(tables.perElement.flatMap((t) => t.threats).every((t) => !t.templateRef || t.templateRef.kind === "element")).toBe(true);
    expect(tables.perInteraction.flatMap((t) => t.threats).some((t) => t.templateRef?.kind === "interaction")).toBe(true);
    for (const t of catalogue) {
      const broken = { ...t, threatDescription: `general.${t.templateId}.threat` };
      const method = tables.perElement.some((x) => x.threats.includes(t)) ? "per-element" : "per-interaction";
      const table = [...tables.perElement, ...tables.perInteraction].find((x) => x.threats.includes(t));
      expect(repairThreatTexts(broken, method, table, "en").threatDescription, key(t)).toBe(t.threatDescription);
    }
  });

  it("the repair of an unresolved text writes the language it is given, whatever the UI", async () => {
    const [threat] = all(await generateTextModel("en")).filter((t) => t.linkedElement?.displayId === "P-1" && t.strideCategory === "S");
    const broken = { ...threat!, threatDescription: `general.${threat!.templateId}.threat` };
    const de = all(await generateTextModel("de")).find((t) => key(t) === key(threat!))!;
    const before = i18n.language;
    await i18n.changeLanguage("en");
    try {
      expect(repairThreatTexts(broken, "per-element", undefined, "de").threatDescription).toBe(de.threatDescription);
    } finally {
      await i18n.changeLanguage(before);
    }
  });

  it("the mixed fixture: P-1 German, the rest English, one customised threat", async () => {
    const en = all(await generateTextModel("en"));
    const de = all(await generateTextModel("de"));
    const mixed = all(await mixedTextModel());
    const lang = (t: Threat, i: number) =>
      t.isTextCustomized ? "custom" : t.threatDescription === en[i]!.threatDescription ? "en" : t.threatDescription === de[i]!.threatDescription ? "de" : "?";
    const byLang = mixed.map((t, i) => `${anchor(t)}:${lang(t, i)}`);
    expect(byLang.filter((x) => x.endsWith(":de")).every((x) => x.startsWith("P-1:"))).toBe(true);
    expect(byLang.filter((x) => x.startsWith("P-1:") && !mixed[byLang.indexOf(x)]!.dataFlow).every((x) => x === "P-1:de")).toBe(true);
    expect(byLang).toContain("DS-1:custom");
    expect(byLang.filter((x) => x.endsWith(":?"))).toEqual([]);
    expect(byLang.filter((x) => x.endsWith(":en")).length).toBeGreaterThan(byLang.filter((x) => x.endsWith(":de")).length);
  });
});

// The writers of stored threat text (§1). Step 3 moves them to the resolver
// with an explicit language; this inventory then shrinks to the resolver.
const SRC = join(process.cwd(), "src");
const WRITERS = [
  "features/threats/components/shared/create-threat-dialog.tsx",
  "features/threats/services/per-element/element-generator.ts",
  "features/threats/services/per-interaction/interaction-generator.ts",
  "features/threats/services/threat-text-repair.ts",
];
/**
 * Detection, the language-independent identity (5c) and the texts the
 * conversion stores (catalogueTextsIn → app/services/threat-text-conversion.ts,
 * always with the project language passed in) — like a writer, never the UI's.
 */
const READERS = ["features/threats/services/threat-text-source.ts"];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "tests" ? [] : sources(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("threat text writers — inventory (0.22 item 5)", () => {
  it("the catalogue text getters are called by exactly the known writers", () => {
    const callers = sources(SRC)
      .filter((f) => !f.endsWith("threat-catalog-service.ts"))
      .filter((f) => /getLocalized(Element|Interaction)(Threat|Attack|Cause)\(/.test(readFileSync(f, "utf8")))
      .map((f) => relative(SRC, f).split("\\").join("/"))
      .sort();
    expect(callers).toEqual([...WRITERS, ...READERS].sort());
  });

  it("no writer reads the UI language — only the resolver's fallback for a project without one", () => {
    for (const file of [...WRITERS, ...READERS]) {
      const text = readFileSync(join(SRC, file), "utf8");
      expect(text, file).not.toMatch(/i18n\.language|from "i18next"/);
    }
    const resolver = readFileSync(join(SRC, "features/threats/services/threat-catalog-service.ts"), "utf8");
    expect(resolver.match(/i18n\.language/g)).toHaveLength(1); // uiThreatTextLanguage
  });
});
