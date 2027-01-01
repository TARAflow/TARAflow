// 0.22 item 8, credential part 1 (update-key-credential-coverage.md §5, D9):
//   gap S-002  credentials the same on every device (EMB3D TID-311) —
//              defaultCredentials explicitly "universal"
//   gap S-003  hard-coded credentials (TID-328) — "universal" and
//              authenticatorChangeable explicitly "no"; two constraints,
//              so it names the threat and S-002 is a further cause
// Explicit only (D9); read where shown (the element authenticates). Order in
// the S slot: 328 · 311 · 314 · S-001 — on a tie of facts S-002 heads S-001.

import { describe, expect, it } from "vitest";
import i18n from "i18n/services/i18n";
import { findElementTemplate, getLocalizedElementThreat } from "features/threats/services/threat-catalog-service";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import type { Threat, ThreatConfiguration, ThreatProjectData } from "features/threats/models/threat-types";

const project = { info: { tags: { domain: [], regulation: [], platform: [] } } } as unknown as ThreatProjectData;
const login = { authenticationRequired: "yes" };
const slot = (type: string, props: Record<string, unknown>) => {
  const t = findElementTemplate("S", type, project, props)!;
  return { winner: `${t.domain} ${t.id}`, further: t.furtherCauses?.map((c) => `${c.domain} ${c.templateId}`) ?? [], mitigations: t.mitigations };
};
const causes = (s: { winner: string; further: string[] }) => [s.winner, ...s.further];

describe("gap S-002 — credentials the same on every device (311)", () => {
  it("universal on an authenticating process: S-002 with its measures; the assumed account gap S-001 a further cause", () => {
    const s = slot("Process", { ...login, defaultCredentials: "universal" });
    expect(s.winner).toBe("gap S-002");
    expect(s.further).toEqual(["gap S-001"]);
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-S-CRED-001", "M-S-006"]));
    expect(s.mitigations).not.toContain("M-S-CRED-002");
  });

  it("a tie of facts with local accounts: S-002 names the threat (catalogue order), S-001 a further cause", () => {
    const s = slot("Process", { ...login, defaultCredentials: "universal", accountManagement: "local_only" });
    expect(s.winner).toBe("gap S-002");
    expect(s.further).toEqual(["gap S-001"]);
  });

  it.each([undefined, "not_specified", "none_preinstalled", "unique_per_device", "change_enforced"])("D9: defaultCredentials %s → no S-002", (value) => {
    const s = slot("Process", { ...login, ...(value ? { defaultCredentials: value } : {}) });
    expect(causes(s)).not.toContain("gap S-002");
    expect(causes(s)).not.toContain("gap S-003");
  });

  it("a certificate login shows the field too — universal counts (password, PIN or key)", () => {
    expect(slot("Process", { authenticationRequired: "certificate", defaultCredentials: "universal" }).winner).toBe("gap S-002");
  });

  it("hidden: the element does not authenticate, or says nothing about it", () => {
    expect(causes(slot("Process", { authenticationRequired: "no", defaultCredentials: "universal" }))).not.toContain("gap S-002");
    expect(causes(slot("Process", { defaultCredentials: "universal" }))).not.toContain("gap S-002");
    expect(causes(slot("Multiprocess", { boundaryAuthentication: "none", defaultCredentials: "universal" }))).not.toContain("gap S-002");
  });

  it("Multiprocess authenticating at its boundary", () => {
    expect(slot("Multiprocess", { boundaryAuthentication: "password", defaultCredentials: "universal" }).winner).toBe("gap S-002");
  });
});

describe("gap S-003 — hard-coded credentials (328)", () => {
  it("universal and not changeable: S-003 names the threat, S-002 and S-001 further causes, measures of all", () => {
    const s = slot("Process", { ...login, defaultCredentials: "universal", authenticatorChangeable: "no" });
    expect(s.winner).toBe("gap S-003");
    expect(s.further).toEqual(["gap S-002", "gap S-001"]);
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-S-CRED-002", "M-S-CRED-001", "M-S-006"]));
  });

  it.each([
    { authenticatorChangeable: "no" },
    { authenticatorChangeable: "no", defaultCredentials: "unique_per_device" },
    { authenticatorChangeable: "yes", defaultCredentials: "universal" },
    { authenticatorChangeable: "not_specified", defaultCredentials: "universal" },
  ])("%j → no S-003", (props) => {
    expect(causes(slot("Process", { ...login, ...props }))).not.toContain("gap S-003");
  });
});

describe("D7: a functional block with universal credentials", () => {
  const CONFIG = { activeMethod: "per-element", forceClassicMode: false, customElementTemplates: [], customInteractionTemplates: [], customMitigations: [], customVerifications: [] } as unknown as ThreatConfiguration;
  const sOf = (props: Record<string, unknown>): Threat | undefined => {
    const p = { id: "p1", type: "Process", name: "P", displayId: "P-1", properties: props };
    const tb = { id: "tb1", type: "TrustBoundary", name: "TB", displayId: "TB-1" };
    const data = {
      info: { tags: { domain: [], regulation: [], platform: [] } },
      dfdGraph: {
        elementsById: new Map<string, unknown>([
          [p.id, p],
          [tb.id, tb],
        ]),
        connectionsById: new Map(),
        effectiveElementTrustBoundary: new Map([[p.id, tb.id]]),
        elementPhysicalBoundaries: new Map(),
        elementChipBoundaries: new Map(),
      },
      assetDataRef: { assets: [] },
      threats: { configuration: CONFIG },
    } as unknown as ThreatProjectData;
    return elementThreatGenerator
      .generateThreatsForProject(data, CONFIG, { keepManual: false })
      .flatMap((t) => t.threats)
      .find((t) => t.linkedElement?.elementId === "p1" && t.strideCategory === "S");
  };

  it("S is taken back; only the gap facts compete — S-003 heads, S-002 under it, the assumed S-001 stays out", () => {
    const s = sOf({ ...login, processSemantic: "functional_block", defaultCredentials: "universal", authenticatorChangeable: "no" });
    expect(s?.templateId).toBe("S-003");
    expect(s?.furtherCauses?.map((c) => c.templateId)).toEqual(["S-002"]);
  });

  it("unset: no S on the functional block", () => {
    expect(sOf({ ...login, processSemantic: "functional_block" })).toBeUndefined();
  });
});

describe("texts in en and de — neutral: password, PIN or key", () => {
  it.each(["en", "de"] as const)("%s", (lang) => {
    for (const id of ["S-002", "S-003"]) expect(getLocalizedElementThreat(id, "gap", lang)).not.toMatch(/pending|^$/i);
    expect(getLocalizedElementThreat("S-002", "gap", lang)).toMatch(lang === "en" ? /password, PIN or key/ : /Passwort, eine PIN oder ein Schlüssel/);
    for (const id of ["M-S-CRED-001", "M-S-CRED-002"]) expect(i18n.t(`mitigations:${id}.mitigation`, { lng: lang, defaultValue: "" })).not.toBe("");
    for (const id of ["V-S-CRED-001", "V-S-CRED-002"]) expect(i18n.t(`verifications:${id}.verification`, { lng: lang, defaultValue: "" })).not.toBe("");
  });
});
