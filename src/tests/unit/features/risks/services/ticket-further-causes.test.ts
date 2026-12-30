// 0.22 item 6 (review of 46abd2bc): the ticket of a measure names every cause
// the risk covers — the main cause and the further gap causes, in the
// language of the stored texts. Headlamp: the D threat of MP-1 is embedded
// D-001; its backup measure M-D-004 comes from gap D-001 (no backup), whose
// cause the ticket did not mention.

import { describe, expect, it } from "vitest";
import "i18n/services/i18n";
import { buildTicketDescription } from "features/risks/services/ticket-text";
import { getLocalizedElementCause } from "features/threats/services/threat-catalog-service";
import { furtherCausesFor } from "app/services/shown-threat-texts";
import type { Risk } from "features/risks/models/risk-assessment-types";
import type { Threat, ThreatData } from "features/threats/models/threat-types";

const headlampD = {
  id: "t-mp1-d",
  displayId: "MP1-D-1",
  strideCategory: "D",
  templateId: "D-001",
  templateRef: { kind: "element", domain: "embedded" },
  furtherCauses: [{ kind: "element", domain: "gap", templateId: "D-001" }],
} as unknown as Threat;
const risk = (lang: "en" | "de") =>
  ({
    id: "R-1",
    threatId: headlampD.id,
    threatDisplayId: headlampD.displayId,
    threatDescription: "Resource exhaustion",
    causeDescription: getLocalizedElementCause("D-001", "embedded", lang),
  }) as unknown as Risk;
const threats = { perElementTables: [{ threats: [headlampD] }], perInteractionTables: [] } as unknown as ThreatData;
const backup = { id: "M-D-004", status: "planned" } as never;

describe("ticket text — further causes", () => {
  it("Headlamp D, M-D-004: the missing backup is named after the main cause", () => {
    const further = furtherCausesFor(threats, "en", "en")(headlampD.id, "stored");
    expect(further).toEqual([getLocalizedElementCause("D-001", "gap", "en")]);
    const lines = buildTicketDescription(risk("en"), backup, "Back up the configuration", [], further).split("\n");
    const cause = lines.indexOf(`*Cause:* ${getLocalizedElementCause("D-001", "embedded", "en")}`);
    expect(cause).toBeGreaterThan(-1);
    expect(lines[cause + 1]).toBe(`*Further cause:* ${getLocalizedElementCause("D-001", "gap", "en")}`);
  });

  it("in the language of the stored texts (the project's), not the UI's", () => {
    const show = furtherCausesFor(threats, "en", "de");
    expect(show(headlampD.id)).toEqual([getLocalizedElementCause("D-001", "gap", "en")]);
    expect(show(headlampD.id, "stored")).toEqual([getLocalizedElementCause("D-001", "gap", "de")]);
    expect(show(headlampD.id, "stored")).not.toEqual(show(headlampD.id));
    const text = buildTicketDescription(risk("de"), backup, "Konfiguration sichern", [], show(headlampD.id, "stored"));
    expect(text).toContain(`*Further cause:* ${getLocalizedElementCause("D-001", "gap", "de")}`);
  });

  it("none: no line; without a main cause the further causes still come", () => {
    expect(buildTicketDescription(risk("en"), backup, "x")).not.toContain("Further cause");
    const noMain = { ...risk("en"), causeDescription: undefined } as Risk;
    const text = buildTicketDescription(noMain, backup, "x", [], ["a", "b"]);
    expect(text).not.toContain("*Cause:*");
    expect(text).toContain("*Further cause:* a\n*Further cause:* b");
  });
});
