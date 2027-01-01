// 0.22 item 6, D1 (update-key-credential-coverage.md §3.1): the slot winner
// carries every gap template that matches the element — fact or assumption,
// whatever wins — with its measures, named as a further cause (kind, domain,
// id). A new further cause flags the threat for review; a lost one does not.

import { describe, expect, it } from "vitest";
import "i18n/services/i18n";
import {
  findElementTemplate,
  furtherCauseTexts,
  getLocalizedElementCause,
} from "features/threats/services/threat-catalog-service";
import { referenceChanges } from "features/threats/services/threat-identity";
// static: loading the generator inside the test counted against its timeout under load
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import type { Threat, ThreatFurtherCause, ThreatProjectData } from "features/threats/models/threat-types";

const project = { info: { tags: { domain: [], regulation: [], platform: [] } } } as unknown as ThreatProjectData;
const gapD001: ThreatFurtherCause = { kind: "element", domain: "gap", templateId: "D-001" };
const gapS001: ThreatFurtherCause = { kind: "element", domain: "gap", templateId: "S-001" };

describe("slot winner and gap templates (D1)", () => {
  it("a winner that is no gap template carries the matching gap (Headlamp: embedded D-001 ← gap D-001, backup assumed none)", () => {
    const t = findElementTemplate("D", "Multiprocess", project, { systemClass: "embedded_controller" })!;
    expect(t.id).toBe("D-001");
    expect(t.domain).toBe("embedded");
    expect(t.furtherCauses).toEqual([gapD001]);
    // the gap's measures come along (M-D-004 is gap D-001's, not embedded D-001's)
    expect(t.mitigations).toEqual(expect.arrayContaining(["M-D-001", "M-D-004", "M-D-006"]));
  });

  it("a gap fact: the same (SmokeDetector: embedded S-002 ← gap S-001, local accounts)", () => {
    const tagged = { info: { tags: { domain: [], regulation: ["IEC 62443"], platform: [] } } } as unknown as ThreatProjectData;
    const t = findElementTemplate("S", "Process", tagged, { technology: "protocol_stack", accountManagement: "local_only" })!;
    expect(`${t.domain} ${t.id}`).toBe("embedded S-002");
    expect(t.furtherCauses).toEqual([gapS001]);
    expect(t.mitigations).toEqual(expect.arrayContaining(["M-S-006"]));
  });

  it("the gap wins itself: no further cause; no gap matches: none", () => {
    const gapWins = findElementTemplate("D", "Multiprocess", project, { backupMechanism: "none" })!;
    expect(`${gapWins.domain} ${gapWins.id}`).toBe("gap D-001");
    expect(gapWins.furtherCauses).toBeUndefined();
    const noGap = findElementTemplate("D", "Multiprocess", project, { systemClass: "embedded_controller", backupMechanism: "automatic" })!;
    expect(noGap.furtherCauses).toBeUndefined();
  });

  it("the further cause is shown in the reader's language", () => {
    const threat = { furtherCauses: [gapD001, { kind: "interaction", domain: "gap", templateId: "D-001" }] } as Threat;
    expect(furtherCauseTexts(threat, "de")).toEqual([getLocalizedElementCause("D-001", "gap", "de")]);
    expect(furtherCauseTexts(threat, "en")).toEqual([getLocalizedElementCause("D-001", "gap", "en")]);
    expect(furtherCauseTexts(threat, "en")[0]).not.toBe(furtherCauseTexts(threat, "de")[0]);
  });
});

describe("referenceChanges — further causes", () => {
  const threat = (furtherCauses?: ThreatFurtherCause[], templateId = "D-001") =>
    ({
      id: "t",
      strideCategory: "D",
      templateId,
      templateRef: { kind: "element", domain: "embedded" },
      ...(furtherCauses ? { furtherCauses } : {}),
    }) as unknown as Threat;

  it("a new further cause with the same winner is a review reason", () => {
    expect(referenceChanges(threat([]), threat([gapD001]))).toEqual(["furtherCause"]);
    expect(referenceChanges(threat([gapD001]), threat([gapD001, gapS001]))).toEqual(["furtherCause"]);
  });

  it("a file of 0.21 (no furtherCauses): every cause is new once", () => {
    expect(referenceChanges(threat(undefined), threat([gapD001]))).toEqual(["furtherCause"]);
    expect(referenceChanges(threat([gapD001]), threat([gapD001]))).toEqual([]);
  });

  it("the cause is compared by kind, domain and id", () => {
    const otherDomain = { ...gapD001, domain: "embedded" };
    expect(referenceChanges(threat([otherDomain]), threat([gapD001]))).toEqual(["furtherCause"]);
  });

  it("a lost cause flags nothing; with another template only the template reason", () => {
    expect(referenceChanges(threat([gapD001]), threat([]))).toEqual([]);
    expect(referenceChanges(threat([]), threat([gapD001], "D-002"))).toEqual(["template"]);
  });
});

describe("the generator writes the further causes onto the threat", () => {
  it("embedded controller: the D threat carries gap D-001", () => {
    const mp = { id: "mp1", type: "Multiprocess", name: "Controller", displayId: "MP-1", properties: { systemClass: "embedded_controller" } };
    const p = {
      info: { tags: { domain: [], regulation: [], platform: [] } },
      dfdGraph: { elementsById: new Map([[mp.id, mp]]), connectionsById: new Map(), effectiveElementTrustBoundary: new Map() },
      threats: null,
    } as unknown as ThreatProjectData;
    const threats = elementThreatGenerator.generateThreatsForSingleElement(mp as never, null, "", "", new Map(), p);
    const d = threats.find((t) => t.strideCategory === "D")!;
    expect(d.templateRef).toEqual({ kind: "element", domain: "embedded" });
    expect(d.furtherCauses).toEqual([gapD001]);
    // a threat without further causes has no field (no churn in old files)
    expect(threats.filter((t) => t.strideCategory !== "D").every((t) => !("furtherCauses" in t) || t.furtherCauses!.length > 0)).toBe(true);
  });
});
