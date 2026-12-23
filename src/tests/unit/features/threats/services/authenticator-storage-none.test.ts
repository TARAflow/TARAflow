// R-11 / D5 (proposed-mitigation-dismissal-design.md §6, FR-D8; 0.21 progress
// item 23): `authenticatorStorage: "none"` — the element stores no
// authenticator (e.g. it validates tokens issued elsewhere). Not weak: the gap
// template I-001 (weak authenticator storage) no longer matches it. Unset keeps
// the rule of before (weak where the element authenticates). The multiprocess
// value for software storage is `system_software`; before 0.21 I-001 compared
// with `software_only` only, so a multiprocess that DECLARED weak storage never
// matched while an unset one did.
import { describe, expect, it } from "vitest";
import { getApplicableElementTemplates } from "features/threats/services/threat-catalog-service";
import { CONTROL_PROPERTY_OPTIONS } from "features/dfd/models/control-property-options";
import { EVIDENCE_RULES } from "features/compliance/data/evidence-rules";
import type { ThreatProjectData } from "features/threats/models/threat-types";

const project = { info: { tags: { regulation: [], platform: [], domain: [], custom: [] } } } as unknown as ThreatProjectData;
const gapI001 = (type: string, props: Record<string, unknown>) =>
  getApplicableElementTemplates("I", type, project, props).some((t) => t.id === "I-001" && t.domain === "gap");

describe("authenticatorStorage none and the gap template I-001 (FR-D8)", () => {
  it("Process: unset and authenticating → I-001", () => {
    expect(gapI001("Process", { authenticationRequired: "yes" })).toBe(true);
  });
  it("Process: none → no I-001", () => {
    expect(gapI001("Process", { authenticationRequired: "yes", authenticatorStorage: "none" })).toBe(false);
  });
  it("Process: software_only → I-001 (as before)", () => {
    expect(gapI001("Process", { authenticationRequired: "yes", authenticatorStorage: "software_only" })).toBe(true);
  });
  it("Multiprocess: system_software → I-001 (the multiprocess weak value, D5)", () => {
    expect(gapI001("Multiprocess", { boundaryAuthentication: "password", authenticatorStorage: "system_software" })).toBe(true);
  });
  it("Multiprocess: none → no I-001", () => {
    expect(gapI001("Multiprocess", { boundaryAuthentication: "password", authenticatorStorage: "none" })).toBe(false);
  });
  it("Multiprocess: unset and authenticating → I-001, as before", () => {
    expect(gapI001("Multiprocess", { boundaryAuthentication: "password" })).toBe(true);
  });
  it("hardware storage → no I-001; not authenticating and unset → no I-001", () => {
    expect(gapI001("Process", { authenticationRequired: "yes", authenticatorStorage: "tpm" })).toBe(false);
    expect(gapI001("Process", {})).toBe(false);
  });
});

describe("authenticatorStorage none — form and compliance", () => {
  it("offered for Process and Multiprocess, not for the chip boundary", () => {
    expect(CONTROL_PROPERTY_OPTIONS["Process.authenticatorStorage"]).toContain("none");
    expect(CONTROL_PROPERTY_OPTIONS["Multiprocess.authenticatorStorage"]).toContain("none");
    expect(CONTROL_PROPERTY_OPTIONS["ChipBoundary.authenticatorStorage"]).not.toContain("none");
  });

  it("CR 1.5 RE(1): an element that stores no authenticator has nothing to protect in hardware", () => {
    const rule = EVIDENCE_RULES.get("cr-1.5-re1" as never)!;
    for (const target of rule.targets) {
      const check = (target.satisfiedIf ?? []).find((c) => c.property === "authenticatorStorage");
      expect(check?.in).toContain("none");
    }
  });
});
