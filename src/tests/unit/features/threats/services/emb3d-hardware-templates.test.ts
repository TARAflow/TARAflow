// EMB3D hardware templates (0.21 progress item 16, EMB-2a;
// embedrisk-input-emb3d-slc-design.md §4.5, Appendix A). Written in TARAflow's
// own wording; the TID is recorded in the design document, the emb3dRefs come
// after 1.0 (EMB-1). One threat per slot — each template takes its slot only
// where it is the fitting threat:
//
//   physical:I-018  TID-103 microarchitectural side channel — a system-on-module
//                   (cores that share caches and speculate); one side-channel
//                   template per chip type, as I-013 – I-015
//   physical:E-012  TID-105 fault injection — a chip whose debug port is
//                   locked: the debug escalation (embedded E-003) is then
//                   mitigated, the glitch is what bypasses the lock and
//                   secure boot; with the port open E-003 keeps the slot
//   interface:D-010 TID-118 electrical damage through a USB port ("USB
//                   killer") — instead of the generic interface D-006
//
// Active tamper detection (CB.tamperProtection = active) marks the
// fault-injection detection implemented; the threat stays (P7).
import { describe, expect, it } from "vitest";
import { findElementTemplate } from "features/threats/services/threat-catalog-service";
import { getImplementedMitigationHints } from "features/threats/services/implemented-controls-mapper";
import type { ThreatProjectData } from "features/threats/models/threat-types";

const project = {} as unknown as ThreatProjectData;
const chip = (stride: "T" | "I" | "E", props: Record<string, unknown>) => {
  const t = findElementTemplate(stride, "ChipBoundary", project, props);
  return t ? `${t.domain}:${t.id}` : undefined;
};

describe("EMB3D hardware templates (EMB-2a)", () => {
  it("TID-103: a system-on-module gets the microarchitectural side channel; the other chip types keep theirs", () => {
    expect(chip("I", { chipType: "som" })).toBe("physical:I-018");
    expect(chip("I", { chipType: "mcu" })).toBe("physical:I-015");
    expect(chip("I", { chipType: "fpga" })).toBe("physical:I-014");
    expect(chip("I", { chipType: "se" })).toBe("physical:I-013");
  });

  it("TID-105: fault injection only where the debug port is locked — open or unset keeps the debug escalation", () => {
    expect(chip("E", { debugInterfaceLocked: true })).toBe("physical:E-012");
    expect(chip("E", { debugInterfaceLocked: false })).toBe("embedded:E-003");
    expect(chip("E", {})).toBe("embedded:E-003");
  });

  it("TID-118: a USB interface gets the electrical overstress threat; other cabled interfaces keep D-006", () => {
    expect(findElementTemplate("D", "Interface", project, { type: "usb" })?.id).toBe("D-010");
    expect(findElementTemplate("D", "PhysicalInterface", project, { type: "usb" })?.id).toBe("D-010");
    expect(findElementTemplate("D", "Interface", project, { type: "ethernet" })?.id).toBe("D-006");
  });

  it("the new templates propose their own countermeasures first", () => {
    expect(findElementTemplate("E", "ChipBoundary", project, { debugInterfaceLocked: true })?.mitigations.slice(0, 2)).toEqual(["M-CB-FI-001", "M-CB-FI-002"]);
    expect(findElementTemplate("I", "ChipBoundary", project, { chipType: "som" })?.mitigations[0]).toBe("M-CB-MA-001");
    expect(findElementTemplate("D", "Interface", project, { type: "usb" })?.mitigations[0]).toBe("M-IF-D-005");
  });

  it("active tamper detection marks the fault-injection detection implemented — for E only, the threat stays", () => {
    const ids = (props: Record<string, unknown>, stride: "E" | "T") => getImplementedMitigationHints("ChipBoundary", props, stride).map((h) => h.id);
    expect(ids({ tamperProtection: "active" }, "E")).toEqual(["M-CB-FI-001"]);
    expect(ids({ tamperProtection: "basic" }, "E")).toEqual([]);
    expect(ids({ tamperProtection: "active" }, "T")).toEqual([]);
  });
});
