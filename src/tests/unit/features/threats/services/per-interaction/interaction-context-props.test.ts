// Transducer phase 0, F2 (transducer-threat-catalogue-design.md §2, §4.2): the
// template context of a perspective — flow-scoped keys come from the flow alone,
// everything else from the endpoint on top of the flow.
import { describe, expect, it } from "vitest";
import { FLOW_SCOPED_FLAT_KEYS, interactionContextProps } from "features/threats/services/per-interaction/interaction-generator";

describe("interactionContextProps (F2)", () => {
  it("a flow-scoped key: the flow's value wins over the endpoint's", () => {
    const ctx = interactionContextProps({ location: "field_cable", redundancy: "none" }, { location: "external", redundancy: "diverse", systemClass: "plc" });
    expect(ctx).toEqual({ location: "field_cable", redundancy: "none", systemClass: "plc" });
  });

  it("a flow-scoped key the flow does not set is absent — never the endpoint's value", () => {
    expect(interactionContextProps({}, { location: "internal", protocol: "modbus" })).toEqual({});
  });

  it("other keys: the endpoint's on top of the flow's, the flow's when the endpoint has none", () => {
    expect(interactionContextProps({ exposureLevel: "EL2", technology: "api" }, { technology: "plc_runtime" })).toEqual({ exposureLevel: "EL2", technology: "plc_runtime" });
    expect(interactionContextProps({ exposureLevel: "EL2" }, null)).toEqual({ exposureLevel: "EL2" });
  });

  it("the scoped keys are the flow fields of design §4.2", () => {
    expect([...FLOW_SCOPED_FLAT_KEYS].sort()).toEqual(["accessMode", "encryptionInTransit", "location", "physicalPathProtection", "protocol", "redundancy", "safetyFunction"]);
  });
});
