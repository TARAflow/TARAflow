// ==================== TRANSDUCER CONTEXT ====================
// Transducer phase 1 (transducer-threat-catalogue-design.md §4.3): the facts
// both generators take about a sensor or actuator — its physical couplings,
// their worst case as the per-element `edge` scope, and the secondary channels
// it declares but no logical flow models. One pure function, so per element
// and per interaction see the same facts (P2). Infrastructure only in phase 1:
// no template reads these facts yet.

import { isPhysicalCoupling } from "../physical-coupling-scope";

type Props = Record<string, unknown>;
interface GraphLike {
  elementsById: ReadonlyMap<string, { type: string; properties?: unknown }>;
  connectionsById: ReadonlyMap<string, { id?: string; from?: string; to?: string; properties?: unknown }>;
}

export interface PhysicalCoupling {
  connectionId: string;
  props: Props;
}

export interface TransducerContext {
  role: "sensor" | "actuator";
  /** Inbound physical couplings (the world → the sensor) — Variant A; empty = Variant B. */
  physicalInbound: PhysicalCoupling[];
  /** Outbound physical couplings (the actuator → the world). */
  physicalOutbound: PhysicalCoupling[];
  /**
   * Worst case over the inbound couplings — the per-element `edge` scope.
   * couplingMode is the union (one active reflection enables the false-echo
   * variant); injectability and controllability the worst value; a value left
   * unset on any coupling stays unset, so the matcher takes the weak value
   * as an assumption (FX-7). Absent without an inbound physical coupling.
   */
  inboundEdge?: Props;
  /** Declared secondary channels no logical flow models. */
  unmodelledSecondaryChannels: string[];
}

const INJECTABILITY = ["none", "difficult", "feasible"]; // worst last
const CONTROLLABILITY = ["controlled", "partially_controlled", "uncontrolled"]; // worst last

/** Which logical flow models a secondary channel: its message types and direction. */
const CHANNEL_FLOWS: Record<string, { direction: "in" | "out"; messageTypes: string[] }> = {
  firmware_update: { direction: "in", messageTypes: ["firmware"] },
  config: { direction: "in", messageTypes: ["config"] },
  calibration: { direction: "in", messageTypes: ["config"] },
  diagnostics: { direction: "out", messageTypes: ["status", "telemetry"] },
  health_status: { direction: "out", messageTypes: ["status", "telemetry"] },
};

const propsOf = (x: { properties?: unknown } | undefined): Props => (x?.properties ?? {}) as Props;

/** The worst value of `values` on `scale` (worst last); undefined when one of them is unset. */
function worst(values: unknown[], scale: string[]): string | undefined {
  if (values.length === 0 || values.some((v) => typeof v !== "string" || !scale.includes(v))) return undefined;
  return scale[Math.max(...values.map((v) => scale.indexOf(v as string)))];
}

/** The transducer facts of a sensor or actuator; null for any other element. */
export function buildTransducerContext(graph: GraphLike, elementId: string): TransducerContext | null {
  const element = graph.elementsById.get(elementId);
  if (element?.type !== "Sensor" && element?.type !== "Actuator") return null;

  const connections = [...graph.connectionsById.entries()].map(([id, c]) => ({ id: c.id ?? id, from: c.from, to: c.to, props: propsOf(c) }));
  const physicalInbound = connections
    .filter((c) => c.to === elementId && isPhysicalCoupling({ properties: c.props }))
    .map((c) => ({ connectionId: c.id, props: c.props }));
  const physicalOutbound = connections
    .filter((c) => c.from === elementId && isPhysicalCoupling({ properties: c.props }))
    .map((c) => ({ connectionId: c.id, props: c.props }));

  let inboundEdge: Props | undefined;
  if (physicalInbound.length > 0) {
    const modes = [...new Set(physicalInbound.map((c) => c.props.couplingMode).filter((v): v is string => typeof v === "string" && v !== ""))];
    const allModesSet = physicalInbound.every((c) => typeof c.props.couplingMode === "string" && c.props.couplingMode !== "");
    const injectability = worst(physicalInbound.map((c) => c.props.injectability), INJECTABILITY);
    const controllability = worst(physicalInbound.map((c) => c.props.controllability), CONTROLLABILITY);
    inboundEdge = {
      medium: "physical",
      ...(allModesSet ? { couplingMode: modes } : {}),
      ...(injectability ? { injectability } : {}),
      ...(controllability ? { controllability } : {}),
    };
  }

  const declared = [propsOf(element).secondaryChannelCapabilities].flat().filter((v): v is string => typeof v === "string");
  const logical = connections.filter((c) => !isPhysicalCoupling({ properties: c.props }));
  const unmodelledSecondaryChannels = declared.filter((capability) => {
    const spec = CHANNEL_FLOWS[capability];
    if (!spec) return true;
    return !logical.some(
      (c) => (spec.direction === "in" ? c.to === elementId : c.from === elementId) && spec.messageTypes.includes(c.props.messageType as string),
    );
  });

  return {
    role: element.type === "Sensor" ? "sensor" : "actuator",
    physicalInbound,
    physicalOutbound,
    ...(inboundEdge ? { inboundEdge } : {}),
    unmodelledSecondaryChannels,
  };
}

/** The secondary channels that disclose what the transducer holds (phase 3, §6.1). */
const DISCLOSING_CHANNELS = new Set(["diagnostics", "health_status", "config"]);

/**
 * The STRIDE base set of an element (transducer design §6.1, phase 3): the
 * per-type set, plus I for a sensor or actuator that declares a diagnostics,
 * health or configuration channel — its configuration, calibration and process
 * state can be read out. An identity fact of the element, not a control, so it
 * extends the base set (which the strategy never widens and classic mode keeps)
 * rather than the STRIDE modifier. Controls never remove scope (P7).
 */
export function strideBaseFor(
  element: { type: string; properties?: unknown },
  perType: readonly string[],
): string[] {
  const base = [...perType];
  if ((element.type !== "Sensor" && element.type !== "Actuator") || base.includes("I")) return base;
  const declared = [(element.properties as Props | undefined)?.secondaryChannelCapabilities].flat();
  if (!declared.some((v) => typeof v === "string" && DISCLOSING_CHANNELS.has(v))) return base;
  // keep the STRIDE order
  return ["S", "T", "R", "I", "D", "E"].filter((c) => c === "I" || base.includes(c));
}
