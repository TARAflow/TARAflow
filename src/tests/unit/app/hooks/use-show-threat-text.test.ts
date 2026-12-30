// 0.22 item 5b (threat-text-language.md §6): catalogue threat texts shown in
// the UI language, the file keeps the project language. The show function the
// app provides to Threats and Risks (ThreatTextDisplayContext).

import { describe, expect, it } from "vitest";
import "i18n/services/i18n";
import type { Threat, ThreatData } from "features/threats/models/threat-types";
import { displayCatalogueText, genericThreatText } from "features/threats/services/threat-text-source";
import { showThreatTextFor, threatTextLanguageOfUi } from "app/services/shown-threat-texts";
import { generateTextModel } from "../../../fixtures/threat-text-model";

const all = (m: { perElement: { threats: Threat[] }[]; perInteraction: { threats: Threat[] }[] }) =>
  [...m.perElement, ...m.perInteraction].flatMap((t) => t.threats);
const anchor = (t: Threat) => `${t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId}|${t.strideCategory}|${t.templateId}`;
const dataOf = (threats: Threat[]) => ({ perElementTables: [{ threats }], perInteractionTables: [] }) as unknown as ThreatData;

describe("shown threat texts (0.22 item 5b)", () => {
  it("the UI language code: de* → de, anything else → en", () => {
    expect(threatTextLanguageOfUi("de-CH")).toBe("de");
    expect(threatTextLanguageOfUi("en")).toBe("en");
    expect(threatTextLanguageOfUi(undefined)).toBe("en");
  });

  it("an English project shown in German: every catalogue threat as the German generation writes it; English UI: as stored", async () => {
    const english = all(await generateTextModel("en", "en"));
    const german = new Map(all(await generateTextModel("en", "de")).map((t) => [anchor(t), t]));
    for (const t of english) {
      const de = german.get(anchor(t))!;
      for (const field of ["threatDescription", "attackDescription", "causeDescription"] as const) {
        expect(displayCatalogueText(t, field, "de"), `${anchor(t)} ${field}`).toBe(de[field] ?? "");
        expect(displayCatalogueText(t, field, "en")).toBe(t[field] ?? "");
      }
    }
  });

  it("shown as stored: a customised text, a manual threat, an older wording, a threat without templateRef", async () => {
    const t = all(await generateTextModel("en", "en")).find((x) => x.templateRef?.kind === "element")!;
    // per field (review of c130659a): only the attack text edited — the threat is
    // isTextCustomized, its threat and cause text are still the catalogue's
    const german = new Map(all(await generateTextModel("en", "de")).map((x) => [anchor(x), x]));
    const edited = { ...t, isTextCustomized: true, attackDescription: "Own attack text" };
    expect(displayCatalogueText(edited, "attackDescription", "de")).toBe("Own attack text");
    expect(displayCatalogueText(edited, "threatDescription", "de")).toBe(german.get(anchor(t))!.threatDescription);
    expect(displayCatalogueText(edited, "causeDescription", "de")).toBe(german.get(anchor(t))!.causeDescription ?? "");
    expect(displayCatalogueText({ ...t, templateId: undefined } as Threat, "threatDescription", "de")).toBe(t.threatDescription);
    expect(displayCatalogueText({ ...t, threatDescription: "Older wording" }, "threatDescription", "de")).toBe("Older wording");
    const { templateRef: _ref, ...noRef } = t;
    expect(displayCatalogueText(noRef as Threat, "threatDescription", "de")).toBe(t.threatDescription);
  });

  it("a generic fallback threat follows the UI language", () => {
    const t = { id: "g", templateId: "__generic-T", strideCategory: "T", threatDescription: genericThreatText("T", "en"), attackDescription: "" } as unknown as Threat;
    expect(displayCatalogueText(t, "threatDescription", "de")).toBe(genericThreatText("T", "de"));
  });

  it("the show function: by threat id; a risk's copy only while it equals the threat's text; unknown ids as stored", async () => {
    const english = all(await generateTextModel("en", "en"));
    const german = new Map(all(await generateTextModel("en", "de")).map((x) => [anchor(x), x]));
    const t = english.find((x) => x.templateRef?.kind === "element")!;
    const show = showThreatTextFor(dataOf(english), "de");
    expect(show(t.id, "threatDescription", t.threatDescription)).toBe(german.get(anchor(t))!.threatDescription);
    // a risk copy out of sync with its threat: as stored (the risk sync shows the difference)
    expect(show(t.id, "threatDescription", "an older copy")).toBe("an older copy");
    expect(show("unknown", "threatDescription", t.threatDescription)).toBe(t.threatDescription);
    expect(show(undefined, "threatDescription", "x")).toBe("x");
    expect(show(t.id, "threatDescription", undefined)).toBe("");
    // the same function for the same input (cached) — and English UI shows the stored text
    expect(show(t.id, "threatDescription", t.threatDescription)).toBe(german.get(anchor(t))!.threatDescription);
    expect(showThreatTextFor(dataOf(english), "en")(t.id, "threatDescription", t.threatDescription)).toBe(t.threatDescription);
  });
});
