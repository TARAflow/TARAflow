// 0.22 D7 (update-key-credential-coverage.md §7): functional_block (Process:
// no S, R) and airGapped (Multiprocess: no S, I) no longer drop a slot an
// explicitly set gap claims. Only a gap matched by facts takes the slot back,
// and only gap facts compete for it — a general, systemClass or technology
// template and an assumed gap stay out, with their measures (D1 among the
// facts). The security goals still decide; classic mode and the skips of the
// other element types are unchanged. Per element only: per interaction the
// categories come from the flow.

import { describe, expect, it } from "vitest";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import { UnifiedStrategy } from "features/threats/services/strategies/unified-strategy";
import { findElementTemplate } from "features/threats/services/threat-catalog-service";
import { detectGenerationDrift } from "features/threats/services/threat-generation-drift";
import { gapReclaimableSkips } from "features/threats/utils/stride-modifier";
import { getAllElementTemplates } from "features/threats/services/threat-catalog-service";
import type { Threat, ThreatConfiguration, ThreatProjectData } from "features/threats/models/threat-types";
import type { DFDElementReference, StrideCategory } from "shared";

const CONFIG = {
  activeMethod: "per-element",
  zeroTrustMode: false,
  showThreatActor: false,
  forceClassicMode: false,
  customElementTemplates: [],
  customInteractionTemplates: [],
  customMitigations: [],
  customVerifications: [],
} as unknown as ThreatConfiguration;

/** P-9 of SmokeDetector: the WLAN driver, a functional block, under IEC 62443. */
const WLAN_DRIVER = { processSemantic: "functional_block", technology: "driver" };
const UPDATED = { airGapped: true, updateMechanism: "signed_ota" };
/** a login with keys: authenticatorStorage is shown, unset it is assumed weak (gap I-001, FX-7) */
const KEYS = { authenticationRequired: "certificate" };

function element(type: string, properties: Record<string, unknown>): DFDElementReference {
  return { id: "e-1", type, name: "E", displayId: type === "Process" ? "P-1" : "MP-1", properties } as unknown as DFDElementReference;
}

function project(el: DFDElementReference, goals: string[] | null = null): ThreatProjectData {
  const tb = { id: "tb-1", type: "TrustBoundary", name: "TB", displayId: "TB-1" } as unknown as DFDElementReference;
  return {
    info: { tags: { domain: [], regulation: ["IEC 62443"], platform: [] } },
    dfdGraph: {
      elementsById: new Map([
        [el.id, el],
        [tb.id, tb],
      ]),
      connectionsById: new Map(),
      effectiveElementTrustBoundary: new Map([[el.id, tb.id]]),
      elementPhysicalBoundaries: new Map(),
      elementChipBoundaries: new Map(),
    },
    assetDataRef: {
      assets: goals
        ? [{ id: "a-1", name: "A", linkedElementIds: [el.id], securityGoals: goals.map((type) => ({ type, level: "high" })) }]
        : [],
    },
  } as unknown as ThreatProjectData;
}

function threats(el: DFDElementReference, goals: string[] | null = null, config = CONFIG): Threat[] {
  // the generator reads the categories' configuration from the project
  const p = { ...project(el, goals), threats: { configuration: config } } as unknown as ThreatProjectData;
  return elementThreatGenerator
    .generateThreatsForProject(p, config, { keepManual: false })
    .flatMap((t) => t.threats)
    .filter((t) => t.linkedElement?.elementId === el.id);
}

const slot = (list: Threat[], c: StrideCategory) => list.find((t) => t.strideCategory === c);
const winner = (t: Threat | undefined) => t && `${t.templateRef?.domain} ${t.templateId}`;
const further = (t: Threat | undefined) => t?.furtherCauses?.map((c) => `${c.domain} ${c.templateId}`) ?? [];
const measures = (t: Threat | undefined) => t?.proposedMitigations.map((m) => m.id) ?? [];

describe("D7 — functional_block: an explicit gap takes its slot back", () => {
  it("P-9 with local_only accounts: S is back, gap S-001 wins alone — not embedded S-002", () => {
    const list = threats(element("Process", { ...WLAN_DRIVER, accountManagement: "local_only" }));
    const s = slot(list, "S");
    expect(winner(s)).toBe("gap S-001");
    expect(further(s)).toEqual([]);
    const gap = findElementTemplate("S", "Process", project(element("Process", {})), { accountManagement: "local_only" })!;
    expect(measures(s)).toEqual(gap.mitigations);
    // without D7's rule the general winner would take it — embedded S-002 on the driver
    const general = findElementTemplate("S", "Process", project(element("Process", {})), { ...WLAN_DRIVER, accountManagement: "local_only" })!;
    expect(`${general.domain} ${general.id}`).toBe("embedded S-002");
    expect(measures(s)).not.toEqual(expect.arrayContaining(general.mitigations.filter((m) => !gap.mitigations.includes(m))));
    // R has no gap: it stays skipped
    expect(slot(list, "R")).toBeUndefined();
  });

  it.each([undefined, "not_specified", "central"])("accountManagement %s: no S (an assumption takes nothing back)", (value) => {
    const list = threats(element("Process", { ...WLAN_DRIVER, ...(value ? { accountManagement: value } : {}) }));
    expect(slot(list, "S")).toBeUndefined();
  });

  it("the security goals still decide: without an authenticity goal no S", () => {
    expect(slot(threats(element("Process", { ...WLAN_DRIVER, accountManagement: "local_only" }), ["C", "I", "A"]), "S")).toBeUndefined();
    expect(winner(slot(threats(element("Process", { ...WLAN_DRIVER, accountManagement: "local_only" }), ["AuthN", "I"]), "S"))).toBe("gap S-001");
  });

  it("without functional_block the slot is an ordinary one: the specific template wins, the gap is a further cause", () => {
    const s = slot(threats(element("Process", { technology: "driver", accountManagement: "local_only" })), "S");
    expect(winner(s)).toBe("embedded S-002");
    expect(further(s)).toEqual(["gap S-001"]);
  });

  it("classic mode unchanged: base S with its ordinary winner", () => {
    const classic = { ...CONFIG, forceClassicMode: true } as ThreatConfiguration;
    const s = slot(threats(element("Process", { ...WLAN_DRIVER, accountManagement: "local_only" }), null, classic), "S");
    expect(winner(s)).toBe("embedded S-002");
  });
});

describe("D7 — airGapped: an explicit gap takes its slot back", () => {
  it("updateEncryption none: I is back with gap I-008; the assumed key storage (I-001) stays out", () => {
    const i = slot(threats(element("Multiprocess", { ...UPDATED, ...KEYS, updateEncryption: "none" })), "I");
    expect(winner(i)).toBe("gap I-008");
    expect(further(i)).toEqual([]);
    expect(measures(i)).not.toContain("M-I-006");
  });

  it("two gap facts: D1 among them — a tie on facts, catalogue order: I-001 wins, I-008 is a further cause", () => {
    const i = slot(threats(element("Multiprocess", { ...UPDATED, updateEncryption: "none", authenticatorStorage: "software_only" })), "I");
    expect(winner(i)).toBe("gap I-001");
    expect(further(i)).toEqual(["gap I-008"]);
    expect(measures(i)).toEqual(expect.arrayContaining(["M-I-006", "M-I-UPD-001"]));
  });

  it("nothing explicit: S and I stay skipped", () => {
    const list = threats(element("Multiprocess", UPDATED));
    expect(slot(list, "S")).toBeUndefined();
    expect(slot(list, "I")).toBeUndefined();
  });

  it("without a confidentiality goal no I", () => {
    expect(slot(threats(element("Multiprocess", { ...UPDATED, updateEncryption: "none" }), ["I", "A"]), "I")).toBeUndefined();
  });

  it("multiTenant adds I back by itself: an ordinary slot, the gap is a further cause", () => {
    const i = slot(threats(element("Multiprocess", { ...UPDATED, ...KEYS, multiTenant: true, updateEncryption: "none" })), "I");
    expect(winner(i)).toBe("gap I-008");
    // an ordinary slot: the assumed key storage (I-001) is a further cause, unlike in a reclaimed one
    expect(further(i)).toEqual(["gap I-001"]);
    const strategy = new UnifiedStrategy();
    const el = element("Multiprocess", { ...UPDATED, multiTenant: true, updateEncryption: "none" });
    expect(strategy.getStrideCategories(el, ["I"], project(el), CONFIG).reclaimed).toEqual([]);
  });
});

describe("D7 — one place", () => {
  it("only functional_block and airGapped may be taken back", () => {
    expect(gapReclaimableSkips("Process", { processSemantic: "functional_block" })).toEqual(["S", "R"]);
    expect(gapReclaimableSkips("Multiprocess", { airGapped: true })).toEqual(["S", "I"]);
    expect(gapReclaimableSkips("Process", { processSemantic: "execution_unit" })).toEqual([]);
    expect(gapReclaimableSkips("Multiprocess", { airGapped: false })).toEqual([]);
    expect(gapReclaimableSkips("Process", { airGapped: true })).toEqual([]);
    expect(gapReclaimableSkips("Multiprocess", { processSemantic: "functional_block" })).toEqual([]);
    for (const type of ["Interface", "PhysicalInterface", "ChipBoundary", "DataFlow", "DataStore"]) {
      expect(gapReclaimableSkips(type, { processSemantic: "functional_block", airGapped: true })).toEqual([]);
    }
  });

  it("every category call agrees — the full list, the single slot and the sync check", () => {
    const el = element("Process", { ...WLAN_DRIVER, accountManagement: "local_only" });
    const strategy = new UnifiedStrategy();
    const full = strategy.getStrideCategories(el, ["S", "T", "R", "I", "D", "E"], project(el), CONFIG);
    expect(full.categories).toContain("S");
    expect(full.reclaimed).toEqual(["S"]);
    expect(strategy.getStrideCategories(el, ["S"], project(el), CONFIG).reclaimed).toEqual(["S"]);
    expect(strategy.getStrideCategories(el, ["R"], project(el), CONFIG)).toMatchObject({ categories: [], reclaimed: [] });
    expect(elementThreatGenerator.getEffectiveStrideCategories(el, project(el))).toContain("S");
    expect(strategy.getStrideCategories(el, ["S"], project(el), { ...CONFIG, forceClassicMode: true } as ThreatConfiguration).reclaimed).toEqual([]);
    // reclaimed, then dropped by the goals: not reported as reclaimed
    expect(strategy.getStrideCategories(el, ["S", "T"], project(el, ["C", "I", "A"]), CONFIG)).toMatchObject({ categories: ["T"], reclaimed: [] });
  });

  it("value removed: the threat is obsolete at the next regeneration", () => {
    const set = element("Process", { ...WLAN_DRIVER, accountManagement: "local_only" });
    const stored = elementThreatGenerator.generateThreatsForProject(project(set), CONFIG, { keepManual: false });
    const s = stored.flatMap((t) => t.threats).find((t) => t.strideCategory === "S")!;
    expect(s).toBeDefined();
    const cleared = element("Process", WLAN_DRIVER);
    const p = { ...project(cleared), threats: { perElementTables: stored } } as unknown as ThreatProjectData;
    const drift = detectGenerationDrift(p, {} as never, CONFIG, "per-element");
    expect(drift.obsolete.map((o) => o.threatId)).toEqual([s.id]);
  });
});

describe("D7 — a slot taken back is regenerated like any other", () => {
  it("airGapped, I-008 → key storage set to software only: I-001 wins, review reason template, id and note kept", () => {
    const before = element("Multiprocess", { ...UPDATED, ...KEYS, updateEncryption: "none" });
    const stored = elementThreatGenerator.generateThreatsForProject(
      { ...project(before), threats: { configuration: CONFIG } } as unknown as ThreatProjectData,
      CONFIG,
      { keepManual: false },
    );
    const i = stored.flatMap((t) => t.threats).find((t) => t.strideCategory === "I")!;
    expect(winner(i)).toBe("gap I-008");
    i.evalNote = "analyst note";

    const after = element("Multiprocess", { ...UPDATED, ...KEYS, updateEncryption: "none", authenticatorStorage: "software_only" });
    const regenerated = elementThreatGenerator
      .generateThreatsForProject(
        { ...project(after), threats: { configuration: CONFIG, perElementTables: stored } } as unknown as ThreatProjectData,
        CONFIG,
        { keepManual: false },
      )
      .flatMap((t) => t.threats)
      .find((t) => t.strideCategory === "I")!;
    expect(winner(regenerated)).toBe("gap I-001");
    expect(further(regenerated)).toEqual(["gap I-008"]);
    expect(regenerated.review?.reasons).toContain("template");
    expect(regenerated.id).toBe(i.id);
    expect(regenerated.displayId).toBe(i.displayId);
    expect(regenerated.evalNote).toBe("analyst note");
  });
});

describe("D7 — guard: the gap templates read no match scope", () => {
  // getStrideCategories takes a slot back by the gap facts matched with the
  // element type alone; the winner is chosen with the element's full match
  // scope. Both decide alike only while no gap template asks for a key the
  // scope answers — a flow's crossing (location), the safety context
  // (safetyFunction), a transducer's edge or a peer. A gap template that needs
  // one must pass the same scope to both steps first.
  const SCOPE_KEYS = ["location", "safetyFunction", "edge", "peer"];
  it.each(getAllElementTemplates().filter((t) => t.domain === "gap").map((t) => [t.id, t] as const))("gap %s", (_id, t) => {
    const used = Object.entries(t.context ?? {}).filter(
      ([k, v]) => SCOPE_KEYS.includes(k) && (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && (typeof v !== "object" || Object.keys(v).length > 0)),
    );
    expect(used.map(([k]) => k)).toEqual([]);
  });
});
