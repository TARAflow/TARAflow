// Transducer phase 1 — the context model (transducer-threat-catalogue-design.md
// §4.1, §4.2): transducer keys on the element itself, the element type, and the
// scopes `edge` (the flow) and `peer` (the other end). Infrastructure only: no
// template uses these keys yet (phases 3 – 5), so no result changes — the
// golden tests stay as they are.
import { describe, expect, it } from "vitest";
import { contextMatch } from "features/threats/services/threat-catalog-service";
import type { TemplateContext, ThreatProjectData } from "features/threats/models/threat-types";

const project = { info: { tags: { regulation: [], platform: [], domain: [], custom: [] } } } as unknown as ThreatProjectData;
const m = (ctx: TemplateContext, props: Record<string, unknown> | null, scope?: Parameters<typeof contextMatch>[3]) => contextMatch(ctx, project, props, scope);

describe("transducer keys on the element (§4.1)", () => {
  it("identity keys need the value", () => {
    expect(m({ stimulusDomain: ["optical"] }, { stimulusDomain: "optical" })).toEqual({ matches: true, assumed: 0 });
    expect(m({ stimulusDomain: ["optical"] }, { stimulusDomain: "acoustic" }).matches).toBe(false);
    expect(m({ stimulusDomain: ["optical"] }, {}).matches).toBe(false);
    expect(m({ actuatorClass: ["motion"] }, { actuatorClass: "motion" }).matches).toBe(true);
  });

  it("secondaryChannel: any of the declared capabilities", () => {
    expect(m({ secondaryChannel: ["diagnostics", "config"] }, { secondaryChannelCapabilities: ["firmware_update", "config"] }).matches).toBe(true);
    expect(m({ secondaryChannel: ["diagnostics"] }, { secondaryChannelCapabilities: ["firmware_update"] }).matches).toBe(false);
    expect(m({ secondaryChannel: ["diagnostics"] }, { secondaryChannelCapabilities: [] }).matches).toBe(false);
  });

  it("control keys: an unset property is the weak value — counted as an assumption (FX-7)", () => {
    expect(m({ plausibilityCheck: ["none"] }, {})).toEqual({ matches: true, assumed: 1 });
    expect(m({ plausibilityCheck: ["none"] }, { plausibilityCheck: "range" }).matches).toBe(false);
    expect(m({ safeState: ["none_defined"] }, {})).toEqual({ matches: true, assumed: 1 });
    expect(m({ commandAuthentication: ["none", "integrity_checked"] }, { commandAuthentication: "integrity_checked" })).toEqual({ matches: true, assumed: 0 });
  });

  it("sensorRedundancy reads the sensor's redundancy; the flat `redundancy` keeps its data-flow meaning", () => {
    expect(m({ sensorRedundancy: ["none"] }, { redundancy: "diverse" }).matches).toBe(false);
    expect(m({ sensorRedundancy: ["diverse"] }, { redundancy: "diverse" }).matches).toBe(true);
  });
});

describe("scope: element type, edge, peer (§4.2)", () => {
  it("elementType matches the scope's type; without it no match", () => {
    expect(m({ elementType: ["Sensor"] }, {}, { elementType: "Sensor" }).matches).toBe(true);
    expect(m({ elementType: ["Sensor"] }, {}, { elementType: "Actuator" }).matches).toBe(false);
    expect(m({ elementType: ["Sensor"] }, {}).matches).toBe(false);
  });

  it("edge: the flow's facts, with the weak values of the coupling", () => {
    const ctx: TemplateContext = { edge: { medium: ["physical"], couplingMode: ["active_reflection"] } };
    expect(m(ctx, {}, { edge: { medium: "physical", couplingMode: "active_reflection" } })).toEqual({ matches: true, assumed: 0 });
    expect(m(ctx, {}, { edge: { medium: "physical" } }).matches).toBe(false); // unset couplingMode = passive_stimulus
    expect(m({ edge: { injectability: ["feasible"] } }, {}, { edge: {} })).toEqual({ matches: true, assumed: 1 });
    expect(m(ctx, {}).matches).toBe(false); // no edge known — never assumed
  });

  it("peer: the other end's type and transducer keys", () => {
    const ctx: TemplateContext = { peer: { elementType: ["Sensor"], plausibilityCheck: ["none", "range"] } };
    expect(m(ctx, {}, { peer: { elementType: "Sensor", props: { plausibilityCheck: "range" } } }).matches).toBe(true);
    expect(m(ctx, {}, { peer: { elementType: "Sensor", props: {} } })).toEqual({ matches: true, assumed: 1 });
    expect(m(ctx, {}, { peer: { elementType: "Process", props: {} } }).matches).toBe(false);
    expect(m(ctx, {}).matches).toBe(false);
  });

  it("a template without the new keys ignores the scope (no result change)", () => {
    expect(m({ protocol: ["modbus"] }, { protocol: "modbus" }, { elementType: "Process", edge: { medium: "wired" } })).toEqual({ matches: true, assumed: 0 });
  });
});
