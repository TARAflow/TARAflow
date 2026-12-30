// Where a stored catalogue text comes from (0.22 items 5a/5c,
// threat-text-language.md §4, §5.1): detection over kind × domain × language
// for threats without templateRef (0.21), and the language-independent
// identity the component review basis compares.

import { describe, expect, it } from "vitest";
import "i18n/services/i18n";
import type { Threat } from "features/threats/models/threat-types";
import {
  canonicalCatalogueText,
  catalogueTexts,
  catalogueTextsIn,
  detectThreatTextSources,
  genericThreatText,
  sourceOfMatches,
  templateRefCandidates,
  textSourceOf,
} from "features/threats/services/threat-text-source";
import { generateTextModel, type TextModelTables } from "../../../../fixtures/threat-text-model";

const catalogueThreats = (m: TextModelTables) =>
  [...m.perElement, ...m.perInteraction].flatMap((table) => table.threats).filter((t) => t.templateId && t.templateRef) as Threat[];
/** As a 0.21 project stored it: no templateRef. */
const as021 = (t: Threat): Threat => {
  const { templateRef: _ref, ...rest } = t;
  return rest as Threat;
};

describe("threat text source (0.22 items 5a/5c)", () => {
  it("the candidates of a template id are every kind and domain the catalogue has for it", () => {
    const s001 = templateRefCandidates("S-001");
    expect(s001).toEqual(expect.arrayContaining([
      { kind: "element", domain: "general" },
      { kind: "element", domain: "embedded" },
      { kind: "element", domain: "cloud" },
      { kind: "interaction", domain: "general" },
    ]));
    expect(templateRefCandidates("X-999")).toEqual([]);
  });

  it("every generated catalogue threat, stored without templateRef, is detected with its own source and language", async () => {
    for (const lang of ["en", "de"] as const) {
      const threats = catalogueThreats(await generateTextModel("en", lang));
      expect(threats.length).toBeGreaterThan(20);
      for (const t of threats) {
        const found = detectThreatTextSources(as021(t));
        expect(found, `${t.templateId} ${lang}`).toContainEqual({ ref: t.templateRef!, lang });
        // the canonical text is the English text of its own source
        expect(canonicalCatalogueText(as021(t)), `${t.templateId} ${lang}`).toEqual(catalogueTexts(t, t.templateId!, t.templateRef!, "en"));
      }
    }
  });

  it("the same template id in two domains with different texts is told apart (S-001 embedded ≠ cloud)", () => {
    const of = (domain: string) => {
      const texts = catalogueTexts({} as Threat, "S-001", { kind: "element", domain }, "de");
      return { templateId: "S-001", threatDescription: texts.threat, attackDescription: texts.attack } as Threat;
    };
    expect(detectThreatTextSources(of("embedded"))).toEqual([{ ref: { kind: "element", domain: "embedded" }, lang: "de" }]);
    expect(canonicalCatalogueText(of("embedded"))).not.toEqual(canonicalCatalogueText(of("cloud")));
  });

  it("no catalogue text: no source, no canonical text — the caller compares the stored text", () => {
    const t = { templateId: "S-001", threatDescription: "Own wording", attackDescription: "Own attack" } as Threat;
    expect(detectThreatTextSources(t)).toEqual([]);
    expect(canonicalCatalogueText(t)).toBeUndefined();
    expect(canonicalCatalogueText({ ...t, templateId: undefined } as unknown as Threat)).toBeUndefined();
  });

  it("an interaction text is detected with its placeholders (source, target, flow, boundary)", async () => {
    const t = catalogueThreats(await generateTextModel("en", "de")).find((x) => x.templateRef?.kind === "interaction" && !!x.dataFlow?.targetName && x.threatDescription.includes(x.dataFlow.targetName))!;
    expect(t).toBeDefined();
    expect(detectThreatTextSources(as021(t))).toContainEqual({ ref: t.templateRef!, lang: "de" });
    // another target name is another text (a template whose text names the target)
    const renamed = { ...as021(t), dataFlow: { ...t.dataFlow!, targetName: "Somewhere else" } } as Threat;
    expect(detectThreatTextSources(renamed)).toEqual([]);
  });

  it("a generic fallback threat (__generic-<STRIDE>) is matched against STRIDE_DEFINITIONS, en and de (review of d78d7994)", () => {
    const generic = (lang: "en" | "de") => ({ templateId: "__generic-T", threatDescription: genericThreatText("T", lang), attackDescription: "" }) as Threat;
    expect(genericThreatText("T", "en")).toMatch(/^Tampering — ./);
    expect(genericThreatText("T", "de")).not.toBe(genericThreatText("T", "en"));
    expect(detectThreatTextSources(generic("de"))).toEqual([{ ref: null, lang: "de" }]);
    expect(textSourceOf(generic("de"))).toEqual({ ref: null, lang: "de" });
    expect(canonicalCatalogueText(generic("de"))).toEqual({ threat: genericThreatText("T", "en"), attack: "" });
    expect(catalogueTextsIn(generic("de"), { ref: null }, "en")).toEqual({ threat: genericThreatText("T", "en"), attack: "", cause: "" });
    // another category, an own wording, an unknown suffix: no source
    expect(detectThreatTextSources({ ...generic("en"), templateId: "__generic-S" } as Threat)).toEqual([]);
    expect(detectThreatTextSources({ ...generic("en"), threatDescription: "Tampering with the PLC" } as Threat)).toEqual([]);
    expect(detectThreatTextSources({ ...generic("en"), templateId: "__generic-X" } as Threat)).toEqual([]);
  });

  it("several matches: the first in the fixed order is the source; a language only when all matches agree (review of d78d7994)", async () => {
    // every catalogue threat of the text model: the source is the first match, and
    // a threat whose text matches in more than one language casts no vote
    for (const t of catalogueThreats(await generateTextModel("en", "de"))) {
      const found = detectThreatTextSources(as021(t));
      const source = textSourceOf(as021(t))!;
      expect(source.ref).toEqual(found[0].ref);
      if (new Set(found.map((f) => f.lang)).size === 1) expect(source.lang).toBe(found[0].lang);
      else expect(source.lang).toBeUndefined();
    }
    // the order is the catalogue's: element candidates before interaction ones
    const kinds = templateRefCandidates("S-001").map((r) => r.kind);
    expect(kinds.indexOf("interaction")).toBeGreaterThan(kinds.lastIndexOf("element"));
    expect(textSourceOf({ templateId: "S-001", threatDescription: "x", attackDescription: "y" } as Threat)).toBeUndefined();
    // the rule itself (no catalogue text is equal in en and de today)
    const a = { kind: "element", domain: "embedded" } as const;
    const b = { kind: "element", domain: "cloud" } as const;
    expect(sourceOfMatches([{ ref: a, lang: "de" }, { ref: b, lang: "de" }])).toEqual({ ref: a, lang: "de" });
    expect(sourceOfMatches([{ ref: a, lang: "en" }, { ref: a, lang: "de" }])).toEqual({ ref: a });
    expect(sourceOfMatches([])).toBeUndefined();
  });

  it("the cause comes from the same source in the target language", async () => {
    const t = catalogueThreats(await generateTextModel("en", "en")).find((x) => x.templateRef?.kind === "element" && !!x.causeDescription)!;
    const german = (await generateTextModel("en", "de")).perElement.flatMap((tb) => tb.threats).find((x) => x.linkedElement?.elementId === t.linkedElement?.elementId && x.strideCategory === t.strideCategory)!;
    expect(catalogueTextsIn(as021(t), { ref: t.templateRef! }, "de")).toEqual({ threat: german.threatDescription, attack: german.attackDescription, cause: german.causeDescription });
  });
});
