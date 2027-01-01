// 0.22 item 8, credential part 2 (update-key-credential-coverage.md §5, D9):
// gap S-004 brute-force login (EMB3D TID-314) — loginLockout OR
// passwordStrength explicitly "none", each read where shown: a guessable login
// / a password must reach the element, so the fields are read with the flows
// (the visibility context of the analysis graph, patch 51). Unset matches
// nothing. Order in the S slot: 328 · 311 · 314 · S-001. Its measures (login
// limit, password rules) are marked implemented where the model states them,
// only where proposed. The examples have no S slot at the elements concerned
// — own cases.

import { describe, expect, it } from "vitest";
import i18n from "i18n/services/i18n";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import { getLocalizedElementThreat } from "features/threats/services/threat-catalog-service";
import type { Threat, ThreatConfiguration, ThreatProjectData } from "features/threats/models/threat-types";

const CONFIG = {
  activeMethod: "per-element",
  forceClassicMode: false,
  customElementTemplates: [],
  customInteractionTemplates: [],
  customMitigations: [],
  customVerifications: [],
} as unknown as ThreatConfiguration;

/** The S threat of element e1 (a Process, or what `type` says), reached by a flow with `auth`. */
function sThreat(props: Record<string, unknown>, auth: string | null = "password", type = "Process"): Threat | undefined {
  const ee = { id: "ee1", type: "ExternalEntity", name: "Operator", displayId: "EE-1", properties: {} };
  const el = { id: "e1", type, name: "Login", displayId: type === "Process" ? "P-1" : "MP-1", properties: props };
  const tb = { id: "tb1", type: "TrustBoundary", name: "TB", displayId: "TB-1", properties: {} };
  const flows = auth ? [{ id: "df1", from: "ee1", to: "e1", displayId: "DF-1", name: "login", properties: { endpointAuthentication: auth } }] : [];
  const data = {
    info: { tags: { domain: [], regulation: [], platform: [] } },
    dfdGraph: {
      elementsById: new Map<string, unknown>([
        [ee.id, ee],
        [el.id, el],
        [tb.id, tb],
      ]),
      connectionsById: new Map(flows.map((f) => [f.id, f])),
      effectiveElementTrustBoundary: new Map([[el.id, tb.id]]),
      elementPhysicalBoundaries: new Map(),
      elementChipBoundaries: new Map(),
      incomingConnections: new Map([[el.id, flows.map((f) => f.id)]]),
      outgoingConnections: new Map([[ee.id, flows.map((f) => f.id)]]),
    },
    assetDataRef: { assets: [] },
    threats: { configuration: CONFIG },
  } as unknown as ThreatProjectData;
  return elementThreatGenerator
    .generateThreatsForProject(data, CONFIG, { keepManual: false })
    .flatMap((t) => t.threats)
    .find((t) => t.linkedElement?.elementId === "e1" && t.strideCategory === "S");
}

const login = { authenticationRequired: "yes" };
const head = (t: Threat | undefined) => t?.templateId;
const further = (t: Threat | undefined) => t?.furtherCauses?.map((c) => c.templateId) ?? [];
const causes = (t: Threat | undefined) => [head(t), ...further(t)];
const proposed = (t: Threat | undefined, id: string) => t?.proposedMitigations.find((m) => m.id === id);

describe("gap S-004 — each field alone, both", () => {
  it.each([{ loginLockout: "none" }, { passwordStrength: "none" }, { loginLockout: "none", passwordStrength: "none" }])(
    "%j with a password login: S-004 with its measures; the assumed account gap S-001 a further cause",
    (fields) => {
      const s = sThreat({ ...login, ...fields });
      expect(head(s)).toBe("S-004");
      expect(s?.templateRef?.domain).toBe("gap");
      expect(further(s)).toEqual(["S-001"]);
      expect(s?.proposedMitigations.map((m) => m.id)).toEqual(expect.arrayContaining(["M-S-LOCK-001", "M-S-PWD-001"]));
    },
  );
});

describe("D9: explicit none only, where shown", () => {
  it.each([{}, { loginLockout: "not_specified" }, { loginLockout: "delay" }, { passwordStrength: "fixed_rules" }, { loginLockout: "admin_unlock", passwordStrength: "configurable_policy" }])(
    "%j → no S-004 (unset or a limit)",
    (fields) => {
      expect(causes(sThreat({ ...login, ...fields }))).not.toContain("S-004");
    },
  );

  it("hidden: the element states it does not authenticate", () => {
    expect(causes(sThreat({ authenticationRequired: "no", loginLockout: "none", passwordStrength: "none" }))).not.toContain("S-004");
  });

  it("hidden: no login flow reaches the element, or a certificate login (not guessable)", () => {
    expect(causes(sThreat({ ...login, loginLockout: "none", passwordStrength: "none" }, null))).not.toContain("S-004");
    expect(causes(sThreat({ ...login, loginLockout: "none", passwordStrength: "none" }, "certificate"))).not.toContain("S-004");
  });

  it("a pairing login: the lockout is asked, the password rules are not", () => {
    expect(head(sThreat({ ...login, loginLockout: "none" }, "pairing"))).toBe("S-004");
    expect(causes(sThreat({ ...login, passwordStrength: "none" }, "pairing"))).not.toContain("S-004");
  });

  it("a Multiprocess with a boundary password: no flow needed", () => {
    expect(head(sThreat({ boundaryAuthentication: "password", loginLockout: "none" }, null, "Multiprocess"))).toBe("S-004");
  });
});

describe("order 328 · 311 · 314 · S-001", () => {
  it("with local accounts set: a tie of facts — S-004 heads, S-001 a further cause", () => {
    const s = sThreat({ ...login, loginLockout: "none", accountManagement: "local_only" });
    expect(head(s)).toBe("S-004");
    expect(further(s)).toEqual(["S-001"]);
  });

  it("with credentials the same on every device: S-002 heads, S-004 a further cause", () => {
    const s = sThreat({ ...login, loginLockout: "none", defaultCredentials: "universal" });
    expect(head(s)).toBe("S-002");
    expect(further(s)).toEqual(["S-004", "S-001"]);
  });
});

describe("implemented marks — where proposed", () => {
  it("no lockout, but password rules: M-S-PWD-001 marked implemented, M-S-LOCK-001 open", () => {
    const s = sThreat({ ...login, loginLockout: "none", passwordStrength: "configurable_policy" });
    expect(proposed(s, "M-S-PWD-001")).toMatchObject({ alreadyImplemented: true, implementedByProperty: "passwordStrength", implementedByValue: "configurable_policy" });
    expect(proposed(s, "M-S-LOCK-001")?.alreadyImplemented).toBeFalsy();
  });

  it("weak passwords, but a lock: M-S-LOCK-001 marked implemented", () => {
    const s = sThreat({ ...login, loginLockout: "admin_unlock", passwordStrength: "none" });
    expect(proposed(s, "M-S-LOCK-001")).toMatchObject({ alreadyImplemented: true, implementedByProperty: "loginLockout" });
    expect(proposed(s, "M-S-PWD-001")?.alreadyImplemented).toBeFalsy();
  });

  it("never appended to an S threat that does not propose them", () => {
    const s = sThreat({ ...login, loginLockout: "delay", passwordStrength: "fixed_rules" });
    expect(head(s)).not.toBe("S-004");
    expect(proposed(s, "M-S-LOCK-001")).toBeUndefined();
    expect(proposed(s, "M-S-PWD-001")).toBeUndefined();
  });
});

describe("D7: a functional block with a password login and no lockout", () => {
  it("S is taken back with S-004 alone — the assumed S-001 stays out", () => {
    const s = sThreat({ ...login, processSemantic: "functional_block", loginLockout: "none" });
    expect(head(s)).toBe("S-004");
    expect(further(s)).toEqual([]);
  });

  it("unset: no S on the functional block", () => {
    expect(sThreat({ ...login, processSemantic: "functional_block" })).toBeUndefined();
  });
});

describe("texts in en and de", () => {
  it.each(["en", "de"] as const)("%s", (lang) => {
    expect(getLocalizedElementThreat("S-004", "gap", lang)).toMatch(lang === "en" ? /^Brute-force login/ : /^Brute-Force-Anmeldung/);
    for (const id of ["M-S-LOCK-001", "M-S-PWD-001"]) expect(i18n.t(`mitigations:${id}.mitigation`, { lng: lang, defaultValue: "" })).not.toBe("");
    for (const id of ["V-S-LOCK-001", "V-S-PWD-001"]) expect(i18n.t(`verifications:${id}.verification`, { lng: lang, defaultValue: "" })).not.toBe("");
  });
});
