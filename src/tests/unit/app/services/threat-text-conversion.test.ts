// The conversion of an existing project's catalogue texts into one language
// (0.22 item 5a, threat-text-language.md §5): detection and vote, the rewrite
// with templateRef, the risks' copies, the re-check, idempotence.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import "i18n/services/i18n";
import type { Threat, ThreatTable } from "features/threats/models/threat-types";
import { genericThreatText } from "features/threats/services/threat-text-source";
import type { Project } from "app/models/project-types";
import { convertThreatTextLanguage, threatTextConversionNotice, votedLanguage, type ThreatTextConversion } from "app/services/threat-text-conversion";
import { generateTextModel, mixedTextModel, type TextModelTables } from "../../../fixtures/threat-text-model";
import { parseAndRepair } from "app/services/migration-service";
import { buildComponentSnapshot, snapshotContentHash } from "app/services/component-import/snapshot-builder";
import { loadProjectFixture } from "../../../fixtures/load-fixture";

/** As 0.21 stored it: no templateRef. */
const strip = (tables: ThreatTable[]): ThreatTable[] =>
  tables.map((table) => ({
    ...table,
    threats: table.threats.map((t) => {
      const { templateRef: _ref, ...rest } = t;
      return rest as Threat;
    }),
  }));
/** A project from the model's tables: no templateRef, a risk per threat with copies of its texts. */
const projectOf = (m: TextModelTables, language?: "en" | "de", keepRefs = false): Project => {
  const perElementTables = keepRefs ? m.perElement : strip(m.perElement);
  const perInteractionTables = keepRefs ? m.perInteraction : strip(m.perInteraction);
  const all = [...perElementTables, ...perInteractionTables].flatMap((t) => t.threats);
  return {
    id: "p",
    info: { name: "Plant", ...(language ? { language } : {}) },
    threats: { configuration: {}, perElementTables, perInteractionTables, lastModified: "2026-01-01" },
    risks: {
      configuration: {},
      lastModified: "2026-01-01",
      risks: all.map((t, i) => ({ id: `R-${i}`, threatId: t.id, threatDescription: t.threatDescription, attackDescription: t.attackDescription, causeDescription: t.causeDescription })),
    },
  } as unknown as Project;
};
const threatsOf = (p: Project) => [...p.threats!.perElementTables, ...p.threats!.perInteractionTables].flatMap((t) => t.threats);
const anchor = (t: Threat) => `${t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId}|${t.strideCategory}|${t.templateId}`;
const textsBy = (threats: Threat[]) => new Map(threats.map((t) => [anchor(t), [t.threatDescription, t.attackDescription, t.causeDescription ?? ""]]));

describe("threat text conversion (0.22 item 5a)", () => {
  it("the vote: majority, a tie → English, no vote → none", () => {
    expect(votedLanguage(["de", "de", "en"])).toBe("de");
    expect(votedLanguage(["de", "en"])).toBe("en");
    expect(votedLanguage([])).toBeUndefined();
  });

  it("an English 0.21 project: detected English, every catalogue threat gets its templateRef, no text changes", async () => {
    const model = await generateTextModel("en", "en");
    const p = projectOf(model);
    const r = convertThreatTextLanguage(p);
    expect(r).toMatchObject({ language: "en", firstConversion: true, rewritten: 0, unmatched: 0, risksUpdated: 0 });
    expect(r.project.info.language).toBe("en");
    expect(r.referenced).toBeGreaterThan(20);
    // the same references the generator writes
    const refOf = new Map([...model.perElement, ...model.perInteraction].flatMap((t) => t.threats).map((t) => [anchor(t), t.templateRef]));
    for (const t of threatsOf(r.project)) expect(t.templateRef, anchor(t)).toEqual(refOf.get(anchor(t)));
  });

  it("a mixed project (P-1 German in an English majority): English; P-1 rewritten as the English generation, the customised threat untouched, the risks follow", async () => {
    const p = projectOf(await mixedTextModel());
    const r = convertThreatTextLanguage(p);
    expect(r.language).toBe("en");
    const english = textsBy(threatsOf(projectOf(await generateTextModel("en", "en"))));
    const p1 = threatsOf(r.project).filter((t) => t.linkedElement?.displayId === "P-1");
    expect(p1.length).toBeGreaterThan(0);
    expect(r.rewritten).toBe(p1.length);
    for (const t of p1) expect([t.threatDescription, t.attackDescription, t.causeDescription ?? ""], anchor(t)).toEqual(english.get(anchor(t)));
    const customised = threatsOf(r.project).find((t) => t.isTextCustomized)!;
    expect(customised.threatDescription).toBe("Analyst: recipe store tampering via the service laptop");
    expect(customised.templateRef).toBeUndefined();
    // risks: copies follow, nothing else changes
    expect(r.risksUpdated).toBe(p1.length);
    for (const t of p1) {
      const risk = r.project.risks!.risks.find((x) => x.threatId === t.id)!;
      expect([risk.threatDescription, risk.attackDescription, risk.causeDescription]).toEqual([t.threatDescription, t.attackDescription, t.causeDescription]);
    }
    expect(r.project.risks!.lastModified).toBe("2026-01-01");
    expect(r.project.threats!.lastModified).toBe("2026-01-01");
  });

  it("a risk copy that was not the threat's text stays (the sync shows it, as before)", async () => {
    const p = projectOf(await mixedTextModel());
    const p1 = threatsOf(p).find((t) => t.linkedElement?.displayId === "P-1")!;
    const risk = p.risks!.risks.find((x) => x.threatId === p1.id)!;
    risk.threatDescription = "an older copy";
    const r = convertThreatTextLanguage(p);
    const after = r.project.risks!.risks.find((x) => x.threatId === p1.id)!;
    expect(after.threatDescription).toBe("an older copy");
    expect(after.attackDescription).not.toBe(risk.attackDescription); // the other copies were in sync and follow
  });

  it("the re-check: a German project whose threats lost templateRef and came back English → only those to German", async () => {
    const german = await generateTextModel("en", "de");
    const english = await generateTextModel("en", "en");
    // P-1 regenerated by a colleague with 0.21 in English: English texts, no templateRef; the rest German with refs
    const englishOf = new Map([...english.perElement].flatMap((t) => t.threats).map((t) => [anchor(t), t]));
    const perElement = german.perElement.map((table) => ({
      ...table,
      threats: table.threats.map((t) => {
        if (t.linkedElement?.displayId !== "P-1") return t;
        const e = englishOf.get(anchor(t))!;
        const { templateRef: _ref, ...rest } = { ...t, threatDescription: e.threatDescription, attackDescription: e.attackDescription, causeDescription: e.causeDescription };
        return rest as Threat;
      }),
    }));
    const p = projectOf({ perElement, perInteraction: german.perInteraction }, "de", true);
    const r = convertThreatTextLanguage(p);
    expect(r).toMatchObject({ language: "de", firstConversion: false });
    expect(r.rewritten).toBe(threatsOf(p).filter((t) => t.linkedElement?.displayId === "P-1").length);
    expect(textsBy(threatsOf(r.project))).toEqual(textsBy([...german.perElement, ...german.perInteraction].flatMap((t) => t.threats)));
    // threats with templateRef are not looked at in the re-check
    expect(threatsOf(r.project).filter((t) => t.linkedElement?.displayId !== "P-1").every((t) => threatsOf(p).includes(t))).toBe(true);
  });

  it("a set language wins over the vote: an English 0.21 project with language de is rewritten to the German generation", async () => {
    const r = convertThreatTextLanguage(projectOf(await generateTextModel("en", "en"), "de"));
    expect(r.language).toBe("de");
    expect(textsBy(threatsOf(r.project))).toEqual(textsBy(threatsOf(projectOf(await generateTextModel("en", "de")))));
  });

  it("a generic fallback threat follows the language (review of d78d7994)", async () => {
    const p = projectOf(await generateTextModel("en", "en"));
    const t = p.threats!.perElementTables.find((x) => x.threats.length > 0)!.threats[0];
    Object.assign(t, { templateId: "__generic-T", threatDescription: genericThreatText("T", "en"), attackDescription: "", causeDescription: "" });
    const r = convertThreatTextLanguage({ ...p, info: { ...p.info, language: "de" } });
    const after = threatsOf(r.project).find((x) => x.id === t.id)!;
    expect(after.threatDescription).toBe(genericThreatText("T", "de"));
    expect(after.templateRef).toBeUndefined();
  });

  it("no vote (no catalogue threat matches): no language, the same project", () => {
    const p = {
      id: "p",
      info: { name: "x" },
      threats: { perElementTables: [{ threats: [{ id: "t", templateId: "S-001", threatDescription: "Own", attackDescription: "Own" }] }], perInteractionTables: [] },
      risks: null,
    } as unknown as Project;
    const r = convertThreatTextLanguage(p);
    expect(r).toMatchObject({ language: undefined, rewritten: 0, unmatched: 1 });
    expect(r.project).toBe(p);
    const empty = { ...p, threats: null } as Project;
    expect(convertThreatTextLanguage(empty).project).toBe(empty);
  });

  it("idempotent: converting the result again changes nothing (same object)", async () => {
    const once = convertThreatTextLanguage(projectOf(await mixedTextModel())).project;
    const twice = convertThreatTextLanguage(once);
    expect(twice.project).toBe(once);
    expect(twice).toMatchObject({ firstConversion: false, rewritten: 0, referenced: 0 });
  });

  it("outside parseAndRepair (§5, rule 5): loading converts nothing, so a component file read for import builds the snapshot it built before", () => {
    const loaded = parseAndRepair(loadProjectFixture("SmokeDetector.tara.json")) as Project;
    expect(loaded.info.language).toBeUndefined();
    expect(threatsOf(loaded).some((t) => t.templateRef)).toBe(false);
    // (the old fixtures get fresh threat UUIDs per migration — the hash is compared on one load)
    const hash = snapshotContentHash(buildComponentSnapshot(loaded));
    expect(snapshotContentHash(buildComponentSnapshot(structuredClone(loaded)))).toBe(hash);
    // SmokeDetector's threats predate templateId: nothing to detect — no language, the same object
    const converted = convertThreatTextLanguage(loaded);
    expect(converted).toMatchObject({ language: undefined, rewritten: 0 });
    expect(converted.project).toBe(loaded);
    // the loader and the component source never call the conversion
    const SRC = join(__dirname, "../../../..");
    for (const file of ["app/services/migration-service.ts", "app/services/component-import/component-source.ts", "app/services/project-repository.ts"]) {
      expect(readFileSync(join(SRC, file), "utf8"), file).not.toMatch(/threat-text-conversion|convertThreatTextLanguage/);
    }
  });

  it("the notice: rewritten, or the language set; the unrecognised threats named (review of 3e1638a8); nothing on a quiet re-check", () => {
    const t = (key: string, o?: Record<string, unknown>) => `${key.split(".").pop()}(${Object.entries(o ?? {}).filter(([k]) => k !== "defaultValue").map(([k, v]) => `${k}=${v}`).join(",")})`;
    const r = (x: Partial<ThreatTextConversion>) => ({ project: {} as Project, language: "en", firstConversion: true, rewritten: 0, referenced: 0, unmatched: 0, risksUpdated: 0, ...x }) as ThreatTextConversion;
    expect(threatTextConversionNotice(r({ rewritten: 2 }), "P", t)).toBe("threatTextsConverted(name=P,language=en(),count=2)");
    expect(threatTextConversionNotice(r({}), "P", t)).toBe("threatTextsLanguageSet(name=P,language=en())");
    expect(threatTextConversionNotice(r({ unmatched: 18 }), "P", t)).toBe("threatTextsLanguageSet(name=P,language=en()) · threatTextsUnmatched(count=18)");
    // the re-check on every open: 18 unmatched again, nothing rewritten → silent
    expect(threatTextConversionNotice(r({ firstConversion: false, unmatched: 18 }), "P", t)).toBeUndefined();
    expect(threatTextConversionNotice(r({ language: undefined, unmatched: 3 }), "P", t)).toBeUndefined();
  });
});
