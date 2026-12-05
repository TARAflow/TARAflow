// Catalogue consistency: hardware-only mitigations only on hardware-gated
// templates (proposed-mitigation-dismissal-design.md §5, FR-D1; 0.21 progress
// item 24). The case that started it: the shared gap template I-001 (Process /
// Multiprocess, every domain) proposed the chip side-channel countermeasure
// M-CB-I-001 — a mobile-app process got a chip countermeasure (customer
// project, user 2026-11-27).
//
//   hardware-only mitigation   all its affectsProperties target ChipBoundary /
//                              PhysicalBoundary, or its context.platform is
//                              ["Embedded"] alone
//   hardware-only verification listed only by hardware-only mitigations
//   hardware-gated template    domain "embedded", or a ChipBoundary /
//                              PhysicalBoundary element type, or a context
//                              that requires a chip property (chipType,
//                              tamperProtection, sideChannelProtection)
//
// The cruder rule "the mitigation's target type must be one of the template's
// element types" flags correct defence in depth (an embedded process protected
// by the chip's secure boot) — this one flags only leaks.
import { describe, expect, it } from "vitest";
import { ALL_ELEMENT_TEMPLATES, ALL_INTERACTION_TEMPLATES } from "features/threats/services/catalog/threats/index";
import { getAllMitigations } from "features/threats/services/threat-catalog-service";

type Template = { id: string; domain?: string; elementTypes?: string[]; context?: Record<string, unknown>; mitigations?: string[]; verifications?: string[] };
type Mitigation = { id: string; context?: { platform?: string[] }; affectsProperties?: { targetType: string }[]; verifications?: string[] };

const HARDWARE_TYPES = new Set(["ChipBoundary", "PhysicalBoundary"]);
const CHIP_CONTEXT_KEYS = ["chipType", "tamperProtection", "sideChannelProtection"];

const mitigations = getAllMitigations() as unknown as Mitigation[];
const isHardwareOnly = (m: Mitigation) => {
  const effects = m.affectsProperties ?? [];
  if (effects.length > 0 && effects.every((e) => HARDWARE_TYPES.has(e.targetType))) return true;
  const platform = m.context?.platform;
  return !!platform && platform.length === 1 && platform[0] === "Embedded";
};
const hardwareMitigations = new Set(mitigations.filter(isHardwareOnly).map((m) => m.id));
const softwareVerifications = new Set(mitigations.filter((m) => !hardwareMitigations.has(m.id)).flatMap((m) => m.verifications ?? []));
const hardwareVerifications = new Set(
  mitigations.filter((m) => hardwareMitigations.has(m.id)).flatMap((m) => m.verifications ?? []).filter((v) => !softwareVerifications.has(v)),
);

const isGated = (t: Template) =>
  t.domain === "embedded" ||
  (t.elementTypes ?? []).some((type) => HARDWARE_TYPES.has(type)) ||
  CHIP_CONTEXT_KEYS.some((key) => key in (t.context ?? {}));

/** The hardware-only entries a template proposes although it is not hardware-gated. */
function hardwareLeaks(templates: readonly Template[]): string[] {
  return templates
    .filter((t) => !isGated(t))
    .flatMap((t) => [
      ...(t.mitigations ?? []).filter((m) => hardwareMitigations.has(m)).map((m) => `${t.domain ?? "?"}:${t.id} → ${m}`),
      ...(t.verifications ?? []).filter((v) => hardwareVerifications.has(v)).map((v) => `${t.domain ?? "?"}:${t.id} → ${v}`),
    ]);
}

describe("catalogue: hardware-only mitigations only on hardware-gated templates", () => {
  it("the rule finds the hardware-only entries (the chip side-channel countermeasure and its verification among them)", () => {
    expect(hardwareMitigations.has("M-CB-I-001")).toBe(true);
    expect(hardwareVerifications.has("V-CB-I-001")).toBe(true);
    // a generic verification shared with software mitigations is not hardware-only
    expect(hardwareVerifications.has("V-T-001")).toBe(false);
  });

  it("bites: the gap template I-001 as it was before 0.21 is a leak", () => {
    const before: Template = { id: "I-001", domain: "gap", elementTypes: ["Process", "Multiprocess"], context: { authenticatorStorage: ["software_only"] }, mitigations: ["M-I-006", "M-CB-I-001"], verifications: ["V-I-001", "V-CB-I-001"] };
    expect(hardwareLeaks([before])).toEqual(["gap:I-001 → M-CB-I-001", "gap:I-001 → V-CB-I-001"]);
  });

  it("no element or interaction template leaks a hardware-only mitigation or verification", () => {
    expect(hardwareLeaks([...ALL_ELEMENT_TEMPLATES, ...ALL_INTERACTION_TEMPLATES] as unknown as Template[])).toEqual([]);
  });
});
