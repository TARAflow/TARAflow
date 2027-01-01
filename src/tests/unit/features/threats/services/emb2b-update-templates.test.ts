// 0.22 item 8, update part (update-key-credential-coverage.md §5, D6, D8):
//   gap T-006  unpatchable device (EMB3D TID-210) — updateMechanism explicitly
//              "none"; T-004 (unsigned update) on manual_local only, an unset
//              mechanism assumed manual_local — so "none" carries no signing
//              measures, and unset keeps T-004 (cnc-ref unchanged).
//   gap D-002  update-induced outage (EMB3D TID-217) — updateDelivery
//              explicitly "automatic", read where shown (an updated element);
//              before D-001 in the catalogue: on a tie of facts the outage an
//              update causes names the threat, the missing backup is a further
//              cause.

import { describe, expect, it } from "vitest";
import i18n from "i18n/services/i18n";
import {
  findElementTemplate,
  getLocalizedElementThreat,
  getLocalizedMitigation,
  getLocalizedVerification,
} from "features/threats/services/threat-catalog-service";
import type { ThreatProjectData } from "features/threats/models/threat-types";

const project = { info: { tags: { domain: [], regulation: [], platform: [] } } } as unknown as ThreatProjectData;
const slot = (category: "T" | "D", type: string, props: Record<string, unknown>) => {
  const t = findElementTemplate(category, type, project, props)!;
  return { winner: `${t.domain} ${t.id}`, further: t.furtherCauses?.map((c) => `${c.domain} ${c.templateId}`) ?? [], mitigations: t.mitigations };
};

describe("gap T-006 — unpatchable device; T-004 on manual_local only (D6)", () => {
  it.each(["Process", "Multiprocess"])("%s: updateMechanism none → T-006 with its measures, no signing measures", (type) => {
    const s = slot("T", type, { updateMechanism: "none" });
    expect(s.winner).toBe("gap T-006");
    // no T-004 under it; a Process carries the assumed fail-safe gap (T-001, D1)
    expect(s.further).toEqual(type === "Process" ? ["gap T-001"] : []);
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-T-UPD-001", "M-T-UPD-002", "M-OPS-001"]));
    expect(s.mitigations).not.toContain("M-T-007");
    expect(s.mitigations).not.toContain("M-T-006");
  });

  it("Multiprocess: unset mechanism → T-004 as an assumption (cnc-ref keeps its threats); manual_local → T-004", () => {
    expect(slot("T", "Multiprocess", {}).winner).toBe("gap T-004");
    expect(slot("T", "Multiprocess", { updateMechanism: "not_specified" }).winner).toBe("gap T-004");
    expect(slot("T", "Multiprocess", { updateMechanism: "manual_local" }).winner).toBe("gap T-004");
    expect(slot("T", "Multiprocess", { updateMechanism: "manual_local" }).further).not.toContain("gap T-006");
  });

  it.each(["signed_local", "signed_ota", "vendor_only"])("Multiprocess: %s → neither T-004 nor T-006", (value) => {
    const s = slot("T", "Multiprocess", { updateMechanism: value });
    expect([s.winner, ...s.further]).not.toContain("gap T-004");
    expect([s.winner, ...s.further]).not.toContain("gap T-006");
  });

  it("Process: unset → no T-006 (explicit only), no T-004 (Multiprocess template)", () => {
    const s = slot("T", "Process", {});
    expect([s.winner, ...s.further]).not.toContain("gap T-006");
    expect([s.winner, ...s.further]).not.toContain("gap T-004");
  });
});

describe("gap D-002 — update-induced outage (D8: explicit automatic delivery only)", () => {
  const updated = { updateMechanism: "signed_ota" };

  it("Process: automatic delivery → D-002 with its measures", () => {
    const s = slot("D", "Process", { ...updated, updateDelivery: "automatic" });
    expect(s.winner).toBe("gap D-002");
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-D-UPD-001", "M-D-UPD-002", "M-D-014"]));
  });

  it("Multiprocess: D-002 wins on a fact; the assumed missing backup (D-001) is a further cause", () => {
    const s = slot("D", "Multiprocess", { ...updated, updateDelivery: "automatic" });
    expect(s.winner).toBe("gap D-002");
    expect(s.further).toEqual(["gap D-001"]);
  });

  it("Multiprocess: backup explicitly none too — a tie of facts, catalogue order: D-002 names the threat", () => {
    const s = slot("D", "Multiprocess", { ...updated, updateDelivery: "automatic", backupMechanism: "none" });
    expect(s.winner).toBe("gap D-002");
    expect(s.further).toEqual(["gap D-001"]);
    expect(s.mitigations).toEqual(expect.arrayContaining(["M-D-UPD-001", "M-D-006"]));
  });

  it.each([undefined, "not_specified", "manual_only", "notification", "on_request_or_scheduled"])("R-2: updateDelivery %s → no D-002", (value) => {
    const s = slot("D", "Process", { ...updated, ...(value ? { updateDelivery: value } : {}) });
    expect([s.winner, ...s.further]).not.toContain("gap D-002");
  });

  it.each([{}, { updateMechanism: "none" }])("hidden field (not updated %j): automatic says nothing", (mechanism) => {
    const s = slot("D", "Process", { ...mechanism, updateDelivery: "automatic" });
    expect([s.winner, ...s.further]).not.toContain("gap D-002");
  });
});

describe("texts in en and de", () => {
  it.each(["en", "de"] as const)("%s", (lang) => {
    for (const id of ["T-006", "D-002"]) {
      const text = getLocalizedElementThreat(id, "gap", lang);
      expect(text).not.toMatch(/pending|^$/i);
    }
    expect(getLocalizedElementThreat("T-006", "gap", "de")).toMatch(/^Nicht aktualisierbares Gerät/);
    for (const id of ["M-T-UPD-001", "M-T-UPD-002", "M-D-UPD-001", "M-D-UPD-002"]) {
      expect(i18n.t(`mitigations:${id}.mitigation`, { lng: lang, defaultValue: "" })).not.toBe("");
    }
    for (const id of ["V-T-UPD-001", "V-D-UPD-001"]) {
      expect(i18n.t(`verifications:${id}.verification`, { lng: lang, defaultValue: "" })).not.toBe("");
    }
  });

  it("the UI lookups find the new measures", () => {
    expect(getLocalizedMitigation("M-D-UPD-001")).toMatch(/fallback|Rückfall/);
    expect(getLocalizedVerification("V-D-UPD-001")).not.toBe("V-D-UPD-001");
  });
});
