// 0.22 items 9a / 9b (catalogue-pass-0-22.md D13): the OT protocol templates.
//   9b — one protocol list for all of them: the DFD's fieldbus group without
//        OPC DA (DCOM — authentication is a Windows setting, not absent by
//        design), plus Modbus RTU / TCP (the embedded group); not Modbus
//        Security, OPC UA (secure OT) or the buses of T-014 / T-002.
//   9a — per element, an OT flow whatever its access mode gets an OT threat:
//        T-011 (unauthorised write) where read-write is set or assumed,
//        T-031 (message tampering, without the read-only measure M-T-010)
//        for read-only and write-only flows.
import { describe, expect, it } from "vitest";
import { ALL_ELEMENT_TEMPLATES, ALL_INTERACTION_TEMPLATES } from "features/threats/services/catalog/threats/index";
import { findElementTemplate, findInteractionTemplate } from "features/threats/services/threat-catalog-service";
import { PROTOCOL_META } from "features/dfd/models/protocol-registry";
import type { ThreatProjectData } from "features/threats/models/threat-types";

const EXPECTED = [
  ...Object.entries(PROTOCOL_META)
    .filter(([id, meta]) => meta.group === "fieldbus" && id !== "opc_da")
    .map(([id]) => id),
  "modbus_rtu",
  "modbus_tcp",
].sort();

const project = { info: { tags: { domain: [], regulation: [], platform: [] } } } as unknown as ThreatProjectData;

type T = { id: string; domain?: string; context?: { protocol?: string[] } };
const otTemplates = (templates: readonly T[]) => templates.filter((t) => t.context?.protocol?.includes("modbus_rtu"));

describe("9b: one OT protocol list", () => {
  it("every OT protocol template (element T-011 / T-031; interaction S-003, T-001, T-008, D-002, E-002) asks for the same list", () => {
    const element = otTemplates(ALL_ELEMENT_TEMPLATES as unknown as T[]);
    const interaction = otTemplates(ALL_INTERACTION_TEMPLATES as unknown as T[]);
    expect(element.map((t) => t.id).sort()).toEqual(["T-011", "T-031"]);
    expect(interaction.map((t) => t.id).sort()).toEqual(["D-002", "E-002", "S-003", "T-001", "T-008"]);
    for (const t of [...element, ...interaction]) expect([...t.context!.protocol!].sort(), t.id).toEqual(EXPECTED);
  });

  it("the list: 17 protocols, OPC DA, Modbus Security and OPC UA left out", () => {
    expect(EXPECTED).toHaveLength(17);
    expect(EXPECTED).toEqual(expect.arrayContaining(["ethernet_ip", "bacnet", "bacnet_ip", "hart_ip", "devicenet", "controlnet", "foundation_fieldbus", "hart", "lontalk"]));
    expect(EXPECTED).not.toEqual(expect.arrayContaining(["opc_da"]));
    expect(EXPECTED.some((p) => ["opc_da", "modbus_sec", "opc_ua", "can", "lin"].includes(p))).toBe(false);
  });

  it("a newly listed protocol gets the OT threats (per element and per interaction)", () => {
    expect(findElementTemplate("T", "DataFlow", project, { protocol: "bacnet_ip" })?.id).toBe("T-011");
    expect(findInteractionTemplate("T", "receiver", project, { protocol: "ethernet_ip" })?.id).toBe("T-008");
    // per interaction a write-only OT flow was covered already (T-001, any access mode)
    expect(findInteractionTemplate("T", "receiver", project, { protocol: "ethernet_ip", accessMode: "write_only" })?.id).toBe("T-001");
    expect(findElementTemplate("T", "DataFlow", project, { protocol: "opc_da" })?.id).not.toMatch(/^T-0(11|31)$/);
  });
});

describe("9a: an OT flow whatever its access mode", () => {
  const t = (props: Record<string, unknown>) => findElementTemplate("T", "DataFlow", project, props);

  it.each(["write_only", "read_only"])("modbus_rtu %s → T-031 without the read-only measure", (accessMode) => {
    const w = t({ protocol: "modbus_rtu", accessMode });
    expect(w?.id).toBe("T-031");
    expect(w?.mitigations).not.toContain("M-T-010");
    expect(w?.mitigations).toEqual(expect.arrayContaining(["M-T-001", "M-T-002", "M-I-007"]));
  });

  it("read-write set or assumed (unset): T-011 with M-T-010, as before", () => {
    expect(t({ protocol: "modbus_rtu", accessMode: "read_write" })?.id).toBe("T-011");
    expect(t({ protocol: "modbus_rtu" })?.id).toBe("T-011");
    expect(t({ protocol: "modbus_rtu" })?.mitigations).toContain("M-T-010");
  });

  it("no OT protocol: not T-031", () => {
    expect(t({ protocol: "modbus_sec", accessMode: "write_only" })?.id).not.toBe("T-031");
    expect(t({ protocol: "https", accessMode: "write_only" })?.id).not.toBe("T-031");
  });
});
