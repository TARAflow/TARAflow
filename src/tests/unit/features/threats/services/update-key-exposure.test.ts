// 0.22 item 6, step 3 (update-key-credential-coverage.md §3.1): updateEncryption
// and keyRenewal raise gap I-008 (unencrypted update, EMB3D TID-215) and gap
// I-009 (renewal exposes the keys) — read where shown (R-3 / R-4), explicit
// values only (R-2, D2), an encrypted_update renewal only with an update that
// is explicitly not encrypted (D3). Set to a protecting value, they mark the
// new measures implemented (D-29).

import { describe, expect, it } from "vitest";
import i18n from "i18n/services/i18n";
import { MODEL_FIELDS, type VisibilityContext } from "shared";
import { findElementTemplate, getLocalizedElementCause } from "features/threats/services/threat-catalog-service";
import { getImplementedMitigationHints, mergeMitigationHints } from "features/threats/services/implemented-controls-mapper";
import { updateKeyFacts } from "features/threats/services/update-key-exposure";
// static: loading the validator inside the test counted against its timeout under load
import { validateEndpointProtection } from "features/dfd/services/validators/endpoint-protection-validator";
import type { ThreatProjectData } from "features/threats/models/threat-types";

const project = { info: { tags: { domain: [], regulation: [], platform: [] } } } as unknown as ThreatProjectData;
const updated = { updateMechanism: "signed_ota" };
const keys = { authenticationRequired: "certificate" };
const slot = (type: string, props: Record<string, unknown>) => {
  const t = findElementTemplate("I", type, project, props)!;
  return { winner: `${t.domain} ${t.id}`, further: t.furtherCauses?.map((c) => `${c.domain} ${c.templateId}`) ?? [], mitigations: t.mitigations };
};

describe.each(["Process", "Multiprocess"])("%s — gap I-008, unencrypted update", (type) => {
  it("updateEncryption none on an updated element: I-008 with its measures", () => {
    const s = slot(type, { ...updated, updateEncryption: "none" });
    expect(s.winner).toBe("gap I-008");
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-I-UPD-001", "M-T-007"]));
  });

  it.each([undefined, "not_specified", "per_type", "per_device"])("R-2: updateEncryption %s → no I-008", (value) => {
    expect(slot(type, { ...updated, ...(value ? { updateEncryption: value } : {}) }).winner).not.toBe("gap I-008");
  });

  it.each([{}, { updateMechanism: "none" }])("hidden field (not updated %j): none says nothing", (mechanism) => {
    expect(slot(type, { ...mechanism, updateEncryption: "none" }).winner).not.toBe("gap I-008");
  });
});

describe.each(["Process", "Multiprocess"])("%s — gap I-009, renewal exposes the keys", (type) => {
  it("plaintext on an element with keys: I-009; the assumed software key storage (gap I-001) is a further cause", () => {
    const s = slot(type, { ...keys, keyRenewal: "plaintext" });
    expect(s.winner).toBe("gap I-009");
    expect(s.further).toEqual(["gap I-001"]);
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-I-KEY-001", "M-I-006"]));
  });

  it("keys from a terminated channel, no login: I-009 alone, with M-I-006 of its own", () => {
    const s = slot(type, { tlsTermination: ["server"], keyRenewal: "plaintext" });
    expect(s.winner).toBe("gap I-009");
    expect(s.further).toEqual([]);
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-I-KEY-001", "M-I-006"]));
  });

  it("D3: in an update explicitly not encrypted → exposed; in an encrypted one or with the encryption unset → not", () => {
    const base = { ...keys, ...updated, keyRenewal: "encrypted_update" };
    expect(slot(type, { ...base, updateEncryption: "none" }).further).toContain("gap I-009");
    expect(slot(type, { ...base, updateEncryption: "per_device" }).winner).not.toBe("gap I-009");
    expect(slot(type, base).winner).not.toBe("gap I-009");
    // not updated: updateEncryption hidden — no key travels, the DFD warning names the contradiction
    expect(slot(type, { ...keys, keyRenewal: "encrypted_update", updateEncryption: "none" }).winner).not.toBe("gap I-009");
  });

  it.each([undefined, "not_specified", "not_possible", "secure_channel", "on_site"])("R-2: keyRenewal %s → no I-009", (value) => {
    expect(slot(type, { ...keys, ...(value ? { keyRenewal: value } : {}) }).winner).not.toBe("gap I-009");
  });

  it("hidden field (no keys): plaintext says nothing", () => {
    expect(slot(type, { keyRenewal: "plaintext" }).winner).not.toBe("gap I-009");
  });

  it("both: one I threat — I-008 wins (catalogue order), I-009 and I-001 are further causes with their measures", () => {
    const s = slot(type, { ...keys, ...updated, updateEncryption: "none", keyRenewal: "plaintext" });
    expect(s.winner).toBe("gap I-008");
    expect(s.further).toEqual(["gap I-009", "gap I-001"]);
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-I-UPD-001", "M-T-007", "M-I-KEY-001", "M-I-006"]));
  });
});

describe("implemented measures (D-29)", () => {
  const marked = (type: string, props: Record<string, unknown>, stride: "I" | "T" = "I") =>
    getImplementedMitigationHints(type, props, stride).map((h) => `${h.id}=${h.implementedByProperty}:${h.implementedByValue}`);
  const channel = { tlsTermination: ["server"] };
  // signed_ota also marks M-T-007 (below) — an unsigned mechanism keeps these cases to the two fields
  const updatedUnsigned = { updateMechanism: "vendor_only" };

  it.each(["Process", "Multiprocess"])("%s: encrypted update → M-I-UPD-001; protected renewal → M-I-KEY-001", (type) => {
    expect(marked(type, { ...updatedUnsigned, updateEncryption: "per_type" })).toEqual(["M-I-UPD-001=updateEncryption:per_type"]);
    expect(marked(type, { ...keys, ...channel, keyRenewal: "secure_channel" })).toEqual(["M-I-KEY-001=keyRenewal:secure_channel"]);
    expect(marked(type, { ...keys, keyRenewal: "on_site" })).toEqual(["M-I-KEY-001=keyRenewal:on_site"]);
    expect(marked(type, { ...keys, ...updatedUnsigned, keyRenewal: "encrypted_update", updateEncryption: "per_device" })).toEqual([
      "M-I-UPD-001=updateEncryption:per_device",
      "M-I-KEY-001=keyRenewal:encrypted_update",
    ]);
  });

  it("review of 46abd2bc: a secure channel the element does not offer protects nothing (the DFD warns)", () => {
    expect(marked("Process", { ...keys, keyRenewal: "secure_channel" })).toEqual([]);
    expect(marked("Process", { ...keys, tlsTermination: ["none"], keyRenewal: "secure_channel" })).toEqual([]);
    expect(updateKeyFacts("Process", { ...keys, keyRenewal: "secure_channel" }).renewalProtected).toBe(false);
    // and it exposes nothing either: no I-009
    expect(slot("Process", { ...keys, keyRenewal: "secure_channel" }).winner).not.toBe("gap I-009");
  });

  it("nothing for weak, unset or hidden values, nor outside the I slot", () => {
    expect(marked("Process", { ...updatedUnsigned, updateEncryption: "none" })).toEqual([]);
    expect(marked("Process", { ...keys, ...updatedUnsigned, keyRenewal: "encrypted_update", updateEncryption: "none" })).toEqual([]);
    expect(marked("Process", { ...keys, keyRenewal: "encrypted_update" })).toEqual([]);
    expect(marked("Process", { ...keys, keyRenewal: "plaintext" })).toEqual([]);
    expect(marked("Process", { updateEncryption: "per_type", keyRenewal: "secure_channel" })).toEqual([]);
    expect(marked("Process", { ...updated, updateEncryption: "per_type", authenticatorStorage: "tpm" }, "T")).toEqual([]);
    expect(marked("DataStore", { ...updated, updateEncryption: "per_type", authenticatorStorage: "tpm" })).toEqual([]);
  });

  it.each([
    ["updateMechanism", "signed_ota", "M-T-007"],
    ["updateMechanism", "signed_local", "M-T-007"],
    ["authenticatorStorage", "tpm", "M-I-006"],
    ["authenticatorStorage", "secure_element", "M-I-006"],
    ["authenticatorStorage", "hsm", "M-I-006"],
  ])("review of 46abd2bc: %s %s marks %s in the I slot", (property, value, id) => {
    expect(marked("Process", { [property]: value })).toEqual([`${id}=${property}:${value}`]);
    expect(marked("Multiprocess", { [property]: value })).toEqual([`${id}=${property}:${value}`]);
  });

  it.each([
    ["updateMechanism", ["none", "manual_local", "vendor_only", "mdm_managed", "ci_cd"]],
    ["authenticatorStorage", ["none", "software_only", "system_software", "keychain_os", "custom"]],
  ])("%s: no signature / no hardware → no mark", (property, values) => {
    for (const value of values as string[]) expect(marked("Process", { [property]: value })).toEqual([]);
  });

  it("M-T-007 / M-I-006 marked where I-008 / I-009 propose them, never appended to another threat", () => {
    const hints = getImplementedMitigationHints("Process", { ...keys, ...updated, authenticatorStorage: "secure_element", updateEncryption: "none", keyRenewal: "plaintext" }, "I");
    const proposed = slot("Process", { ...keys, ...updated, authenticatorStorage: "secure_element", updateEncryption: "none", keyRenewal: "plaintext" }).mitigations;
    const merged = mergeMitigationHints(proposed.map((id) => ({ id })), hints);
    expect(merged.filter((m) => m.alreadyImplemented).map((m) => m.id).sort()).toEqual(["M-I-006", "M-T-007"]);
    // a threat that proposes neither: nothing appended
    expect(mergeMitigationHints([{ id: "M-I-002" }], hints)).toEqual([{ id: "M-I-002" }]);
    // the other marks still append (unchanged behaviour)
    const encrypted = getImplementedMitigationHints("Process", { ...updatedUnsigned, updateEncryption: "per_type" }, "I");
    expect(mergeMitigationHints([{ id: "M-I-002" }], encrypted).map((m) => m.id)).toEqual(["M-I-002", "M-I-UPD-001"]);
  });

  it("the same reading as the DFD: a key-renewal warning exactly where the renewal is not protected", () => {
    const warns = (props: Record<string, unknown>) => {
      const warnings: { key: string }[] = [];
      validateEndpointProtection([], [{ id: "A", type: "Process", name: "A", properties: props } as never], [], warnings as never);
      return warnings.some((w) => w.key.split(".").pop()!.startsWith("keyRenewal"));
    };
    for (const keyRenewal of ["secure_channel", "on_site", "encrypted_update", "plaintext"])
      for (const tls of [{}, channel, { tlsTermination: ["none"] }])
        for (const update of [{}, { updateMechanism: "signed_ota", updateEncryption: "none" }, { updateMechanism: "signed_ota", updateEncryption: "per_type" }]) {
          const props = { ...keys, ...tls, ...update, keyRenewal };
          expect([keyRenewal, tls, update, warns(props)]).toEqual([keyRenewal, tls, update, !updateKeyFacts("Process", props).renewalProtected]);
        }
  });
});

describe("updateKeyFacts", () => {
  it("reads where shown; an element type without the fields reads nothing", () => {
    expect(updateKeyFacts("Process", { ...updated, ...keys, updateEncryption: "none", keyRenewal: "plaintext" })).toEqual({
      updateEncryption: "none",
      keyRenewal: "plaintext",
      renewalExposesKeys: true,
      updateEncrypted: false,
      renewalProtected: false,
    });
    expect(updateKeyFacts("DataStore", { ...updated, ...keys, updateEncryption: "none", keyRenewal: "plaintext" }).renewalExposesKeys).toBe(false);
    expect(updateKeyFacts("Process", { ...updated, ...keys, updateEncryption: "not_specified", keyRenewal: "not_specified" })).toMatchObject({
      updateEncryption: undefined,
      keyRenewal: undefined,
    });
    expect(updateKeyFacts(undefined, null)).toEqual({
      updateEncryption: undefined,
      keyRenewal: undefined,
      renewalExposesKeys: false,
      updateEncrypted: false,
      renewalProtected: false,
    });
  });

  it("guard: both fields' conditions read the element alone (the matcher's context has no neighbours)", () => {
    for (const property of ["updateEncryption", "keyRenewal"]) {
      const field = MODEL_FIELDS.find((f) => f.property === property)!;
      const context = new Proxy(
        { element: { id: "e", type: "Process", properties: { ...updated, ...keys } } } as unknown as VisibilityContext,
        {
          get(target, key) {
            if (key !== "element") throw new Error(`${property} reads ${String(key)}`);
            return target.element;
          },
        },
      );
      expect(() => field.shownWhen(context)).not.toThrow();
      expect(field.shownWhen(context)).toBe(true);
    }
  });
});

describe("catalogue texts", () => {
  it.each(["en", "de"] as const)("%s: causes and measures", (lang) => {
    for (const id of ["I-008", "I-009"]) expect(getLocalizedElementCause(id, "gap", lang)).toBeTruthy();
    for (const id of ["M-I-UPD-001", "M-I-KEY-001"]) {
      const text = i18n.t(`${id}.mitigation`, { ns: "mitigations", lng: lang });
      expect(text).not.toBe(`${id}.mitigation`);
      expect(text).not.toBe(i18n.t(`${id}.mitigation`, { ns: "mitigations", lng: lang === "en" ? "de" : "en" }));
    }
  });
});
