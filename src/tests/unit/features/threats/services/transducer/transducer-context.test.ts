// Transducer phase 1 (transducer-threat-catalogue-design.md §4.3): the facts
// both generators take about a sensor or actuator.
import { describe, expect, it } from "vitest";
import { buildTransducerContext } from "features/threats/services/transducer/transducer-context";
import { elementMatchScope } from "features/threats/services/per-element/element-generator";

type C = { id: string; from: string; to: string; properties?: Record<string, unknown> };
const graph = (elements: Record<string, { type: string; properties?: Record<string, unknown> }>, connections: C[]) => ({
  elementsById: new Map(Object.entries(elements)),
  connectionsById: new Map(connections.map((c) => [c.id, c])),
});
const physical = (id: string, from: string, to: string, extra: Record<string, unknown> = {}): C => ({ id, from, to, properties: { medium: "physical", ...extra } });

describe("buildTransducerContext", () => {
  it("not a transducer → null", () => {
    expect(buildTransducerContext(graph({ p: { type: "Process" } }, []), "p")).toBeNull();
  });

  it("Variant B: no inbound physical coupling — no edge", () => {
    const ctx = buildTransducerContext(graph({ se: { type: "Sensor" }, p: { type: "Process" } }, [{ id: "d", from: "se", to: "p" }]), "se")!;
    expect(ctx).toEqual({ role: "sensor", physicalInbound: [], physicalOutbound: [], unmodelledSecondaryChannels: [] });
  });

  it("Variant A: the worst case over the inbound couplings — union of coupling modes, worst injectability / controllability", () => {
    const g = graph({ w: { type: "ExternalEntity" }, v: { type: "ExternalEntity" }, se: { type: "Sensor" } }, [
      physical("a", "w", "se", { couplingMode: "passive_stimulus", injectability: "difficult", controllability: "controlled" }),
      physical("b", "v", "se", { couplingMode: "active_reflection", injectability: "feasible", controllability: "partially_controlled" }),
    ]);
    expect(buildTransducerContext(g, "se")!.inboundEdge).toEqual({
      medium: "physical",
      couplingMode: ["passive_stimulus", "active_reflection"],
      injectability: "feasible",
      controllability: "partially_controlled",
    });
  });

  it("a value unset on one coupling stays unset — the matcher takes the weak value as an assumption", () => {
    const g = graph({ w: { type: "ExternalEntity" }, v: { type: "ExternalEntity" }, se: { type: "Sensor" } }, [
      physical("a", "w", "se", { couplingMode: "passive_stimulus", injectability: "none" }),
      physical("b", "v", "se"),
    ]);
    expect(buildTransducerContext(g, "se")!.inboundEdge).toEqual({ medium: "physical" });
  });

  it("an actuator's outbound coupling; its inbound command flow is no physical coupling", () => {
    const g = graph({ p: { type: "Process" }, ac: { type: "Actuator" }, w: { type: "ExternalEntity" } }, [
      { id: "cmd", from: "p", to: "ac", properties: { messageType: "command" } },
      physical("move", "ac", "w"),
    ]);
    const ctx = buildTransducerContext(g, "ac")!;
    expect([ctx.role, ctx.physicalInbound, ctx.physicalOutbound.map((c) => c.connectionId), ctx.inboundEdge]).toEqual(["actuator", [], ["move"], undefined]);
  });

  it("secondary channels: modelled by a logical flow with the matching message type and direction", () => {
    const g = graph(
      { p: { type: "Process" }, se: { type: "Sensor", properties: { secondaryChannelCapabilities: ["firmware_update", "diagnostics", "config", "health_status"] } } },
      [
        { id: "fw", from: "p", to: "se", properties: { messageType: "firmware" } },
        { id: "st", from: "se", to: "p", properties: { messageType: "status" } },
        { id: "wrongDir", from: "se", to: "p", properties: { messageType: "config" } },
      ],
    );
    // config flows the wrong way; status models diagnostics and health_status
    expect(buildTransducerContext(g, "se")!.unmodelledSecondaryChannels).toEqual(["config"]);
  });
});

describe("elementMatchScope — the per-element edge", () => {
  it("a sensor with an inbound physical coupling gets it as edge; other elements get none", () => {
    const dfdGraph = graph({ w: { type: "ExternalEntity" }, se: { type: "Sensor" }, p: { type: "Process" } }, [physical("a", "w", "se", { couplingMode: "active_reflection" })]);
    expect(elementMatchScope({ id: "se", type: "Sensor" }, { dfdGraph } as never)).toEqual({ edge: { medium: "physical", couplingMode: ["active_reflection"] } });
    expect(elementMatchScope({ id: "p", type: "Process" }, { dfdGraph } as never)).toBeUndefined();
  });
});
