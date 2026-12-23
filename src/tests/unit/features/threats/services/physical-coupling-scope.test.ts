// Transducer phase 0, F3 + F4: which flows are physical couplings and which
// external entity is the physical world (physical-coupling-scope.ts).
import { describe, expect, it } from "vitest";
import { isPhysicalCoupling, isPhysicalWorld } from "features/threats/services/physical-coupling-scope";

const graph = (connections: { id: string; from: string; to: string; medium?: string }[]) => ({
  elementsById: new Map([
    ["world", { type: "ExternalEntity" }],
    ["operator", { type: "ExternalEntity" }],
    ["lonely", { type: "ExternalEntity" }],
    ["se", { type: "Sensor" }],
    ["p", { type: "Process" }],
  ]),
  connectionsById: new Map(connections.map((c) => [c.id, { from: c.from, to: c.to, properties: c.medium ? { medium: c.medium } : {} }])),
});

describe("physical coupling scope", () => {
  it("a flow is a physical coupling only with medium physical", () => {
    expect(isPhysicalCoupling({ properties: { medium: "physical" } })).toBe(true);
    expect(isPhysicalCoupling({ properties: { medium: "wired" } })).toBe(false);
    expect(isPhysicalCoupling({ properties: {} })).toBe(false);
    expect(isPhysicalCoupling(undefined)).toBe(false);
  });

  it("the physical world: an external entity with only physical couplings", () => {
    const g = graph([
      { id: "a", from: "world", to: "se", medium: "physical" },
      { id: "b", from: "se", to: "world", medium: "physical" },
      { id: "c", from: "operator", to: "p" },
      { id: "d", from: "se", to: "p" },
    ]);
    expect(isPhysicalWorld("world", g)).toBe(true);
    expect(isPhysicalWorld("operator", g)).toBe(false);
  });

  it("one cyber flow makes it an actor again; no flow at all is no physical world; only external entities", () => {
    const g = graph([
      { id: "a", from: "world", to: "se", medium: "physical" },
      { id: "b", from: "world", to: "p" },
      { id: "c", from: "se", to: "p", medium: "physical" },
    ]);
    expect(isPhysicalWorld("world", g)).toBe(false);
    expect(isPhysicalWorld("lonely", g)).toBe(false);
    expect(isPhysicalWorld("se", g)).toBe(false);
  });
});
