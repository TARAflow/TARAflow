// 0.22 item 5b (threat-text-language.md §6): the report shows catalogue threat
// texts in its own language; the settings switch the project language and
// rewrite the texts nobody edited; a new project starts in the UI language.

import { describe, expect, it } from "vitest";
import "i18n/services/i18n";
import type { Threat, ThreatData } from "features/threats/models/threat-types";
import { createEmptyRisk, type Risk } from "features/risks/models/risk-assessment-types";
import type { GeneralTabData } from "features/overview";
import type { Project } from "app/models/project-types";
import {
  countRewrittenThreats,
  switchThreatTextLanguage,
  threatTextsIn,
} from "app/services/shown-threat-texts";
import { transformProjectToDocData } from "app/services/doc-transform";
import { buildGeneralTabPatch } from "app/services/general-tab-update";
import { parseAndRepair } from "app/services/migration-service";
import { loadProjectFixture } from "../../../fixtures/load-fixture";
import { generateTextModel } from "../../../fixtures/threat-text-model";

const all = (m: { perElement: { threats: Threat[] }[]; perInteraction: { threats: Threat[] }[] }) =>
  [...m.perElement, ...m.perInteraction].flatMap((t) => t.threats);
const anchor = (t: Threat) => `${t.linkedElement?.displayId ?? t.dataFlow?.dataFlowId}|${t.strideCategory}|${t.templateId}`;
const dataOf = (threats: Threat[]) => ({ perElementTables: [{ threats }], perInteractionTables: [] }) as unknown as ThreatData;
const riskOf = (t: Threat, overrides: Partial<Risk> = {}) =>
  ({
    id: `R-${t.id}`,
    threatId: t.id,
    threatDescription: t.threatDescription,
    attackDescription: t.attackDescription ?? "",
    causeDescription: t.causeDescription,
    ...overrides,
  }) as unknown as Risk;
const risksOf = (risks: Risk[]) => ({ risks }) as unknown as Project["risks"];

const loaded = parseAndRepair(loadProjectFixture("Simple_Test_Project.tara.json"))!;
/** A full risk (the report and the regulation pass read its ratings). */
const fullRiskOf = (t: Threat) =>
  createEmptyRisk({ ...t, displayId: t.displayId ?? "T-1", linkedAssetIds: [] } as never, loaded.risks!.configuration);
const projectWith = (threats: ThreatData, risks: Risk[], language?: "en" | "de") =>
  ({
    ...loaded,
    info: { ...loaded.info, ...(language ? { language } : { language: undefined }) },
    threats: { ...threats, configuration: loaded.threats?.configuration },
    risks: { ...loaded.risks!, risks },
  }) as Project;

async function models() {
  const english = all(await generateTextModel("en", "en"));
  const german = new Map(all(await generateTextModel("en", "de")).map((t) => [anchor(t), t]));
  const t = english.find((x) => x.templateRef?.kind === "element")!;
  return { english, german, t, de: german.get(anchor(t))! };
}

describe("threat texts in a language (0.22 item 5b)", () => {
  it("threats and risk copies in the language; an edited field, an out-of-sync copy and a manual threat stay as stored", async () => {
    const { english, t, de } = await models();
    const manual = { ...t, id: "manual", templateId: undefined, templateRef: undefined } as unknown as Threat;
    const edited = { ...english[1], isTextCustomized: true, attackDescription: "Own attack text" };
    const threats = [t, edited, manual, ...english.slice(2)];
    const project = {
      threats: dataOf(threats),
      risks: risksOf([riskOf(t), riskOf(t, { id: "stale", threatDescription: "an older copy" }), riskOf(manual)]),
    };
    const shown = threatTextsIn(project, "de");
    const shownThreats = shown.threats!.perElementTables[0].threats;
    expect(shownThreats[0].threatDescription).toBe(de.threatDescription);
    expect(shownThreats[0].attackDescription).toBe(de.attackDescription);
    expect(shownThreats[0].causeDescription ?? "").toBe(de.causeDescription ?? "");
    expect(shownThreats[1].attackDescription).toBe("Own attack text");
    expect(shownThreats[1].threatDescription).not.toBe(edited.threatDescription); // per field
    expect(shownThreats[2]).toBe(manual);
    const [risk, stale, manualRisk] = shown.risks!.risks;
    expect(risk.threatDescription).toBe(de.threatDescription);
    expect(risk.attackDescription).toBe(de.attackDescription);
    expect(stale.threatDescription).toBe("an older copy");
    expect(stale.attackDescription).toBe(de.attackDescription);
    expect(manualRisk).toBe(project.risks!.risks[2]);
    // the input is not changed
    expect(project.threats.perElementTables[0].threats[0]).toBe(t);
  });

  it("nothing to translate: the same objects", async () => {
    const { english, t } = await models();
    const project = { threats: dataOf(english), risks: risksOf([riskOf(t)]) };
    const same = threatTextsIn(project, "en");
    expect(same.threats).toBe(project.threats);
    expect(same.risks!.risks[0]).toBe(project.risks!.risks[0]);
    expect(threatTextsIn({ threats: null, risks: null }, "de")).toEqual({ threats: null, risks: null });
  });

  it("the switch counts the rewritten threats", async () => {
    const { english } = await models();
    const manual = { ...english[0], id: "manual", templateId: undefined } as unknown as Threat;
    const project = { threats: dataOf([...english, manual]), risks: null };
    const switched = switchThreatTextLanguage(project, "de");
    expect(switched.rewritten).toBe(english.length);
    expect(countRewrittenThreats(project.threats, switched.threats)).toBe(english.length);
    expect(switchThreatTextLanguage(project, "en").rewritten).toBe(0);
    expect(countRewrittenThreats(project.threats, undefined)).toBe(0);
  });
});

describe("the report in its language (item 5b)", () => {
  it("transformProjectToDocData writes the threats and the risks' copies in the report language", async () => {
    const { english, t, de } = await models();
    const project = projectWith(dataOf(english), [fullRiskOf(t)], "en");
    const inGerman = transformProjectToDocData(project, "de");
    const shownThreat = inGerman.threats!.perElementTables[0].threats.find((x) => x.id === t.id)!;
    expect(shownThreat.threatDescription).toBe(de.threatDescription);
    expect(inGerman.risks!.risks[0].threatDescription).toBe(de.threatDescription);
    // English report: as stored; the project is not changed
    const inEnglish = transformProjectToDocData(project, "en");
    expect(inEnglish.threats).toBe(project.threats);
    expect(project.threats!.perElementTables[0].threats[0]).toBe(english[0]);
  });
});

describe("the project language in the settings (item 5b)", () => {
  const tabData = (language?: "en" | "de") =>
    ({
      info: { ...loaded.info, ...(language ? { language } : { language: undefined }) },
      settings: loaded.settings,
      phaseStatus: loaded.phaseStatus,
    }) as unknown as GeneralTabData;

  it("a changed language rewrites the threats and the risks' copies in the patch", async () => {
    const { english, t, de } = await models();
    const project = projectWith(dataOf(english), [fullRiskOf(t)], "en");
    const patch = buildGeneralTabPatch(project, tabData("de"));
    expect(patch.info?.language).toBe("de");
    expect(patch.threats!.perElementTables[0].threats.find((x) => x.id === t.id)!.threatDescription).toBe(de.threatDescription);
    expect(patch.risks!.risks[0].threatDescription).toBe(de.threatDescription);
  });

  it("the same language, or none: no threats in the patch, the risks untouched", async () => {
    const { english, t } = await models();
    const project = projectWith(dataOf(english), [fullRiskOf(t)], "en");
    const same = buildGeneralTabPatch(project, tabData("en"));
    expect(same.threats).toBeUndefined();
    expect(same.risks!.risks[0]).toBe(project.risks!.risks[0]);
    expect(buildGeneralTabPatch(project, tabData()).threats).toBeUndefined();
    // any other General edit carries the unchanged language: a German text left
    // in an English project (mixed) is not rewritten behind the analyst's back
    const { de: germanTwin } = await models();
    const mixed = projectWith(dataOf([germanTwin, ...english.slice(1)]), [], "en");
    expect(buildGeneralTabPatch(mixed, { ...tabData("en"), info: { ...tabData("en").info, name: "Renamed" } }).threats).toBeUndefined();
    // German set on a project whose texts are German already: nothing rewritten
    const german = all(await generateTextModel("de", "de"));
    expect(buildGeneralTabPatch(projectWith(dataOf(german), []), tabData("de")).threats).toBeUndefined();
  });
});
