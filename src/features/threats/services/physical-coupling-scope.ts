// ==================== PHYSICAL COUPLINGS ARE NO CYBER INTERFACE ====================
// Transducer phase 0, F3 + F4 (transducer-threat-catalogue-design.md §2, §6.1):
//
//   F3  a data flow with `medium: "physical"` (heat on a temperature sensor, a
//       valve moving the process) is a physical coupling, not a message: no
//       cyber threat in either method — eavesdropping, sender repudiation and
//       the generic T / I / D of a data flow mean nothing there. The physical
//       attack on the coupling is owned by the transducer (per element, P3)
//       and, from phase 4, by the receiver end of a stimulus edge.
//   F4  an external entity reached only over physical couplings is the
//       physical world, not an actor: no S / R threats ("the world repudiates
//       …").
//
// A fact of the model, not a generation module: it holds in classic mode too
// (like excludeFromThreatGen), in both generators and in both sync checks — a
// flow the generator never covers must not be reported as "without threats".

type Props = Record<string, unknown> | undefined;
interface Connection {
  from?: string;
  to?: string;
  properties?: Props;
}
interface Graph {
  connectionsById: ReadonlyMap<string, Connection>;
  elementsById: ReadonlyMap<string, { type: string }>;
}

/** A data flow that is a physical coupling (F3). */
export function isPhysicalCoupling(connection: { properties?: Props } | undefined): boolean {
  return connection?.properties?.medium === "physical";
}

/** An external entity whose every flow is a physical coupling — the physical world (F4). */
export function isPhysicalWorld(elementId: string, graph: Graph): boolean {
  if (graph.elementsById.get(elementId)?.type !== "ExternalEntity") return false;
  let touched = false;
  for (const c of graph.connectionsById.values()) {
    if (c.from !== elementId && c.to !== elementId) continue;
    if (!isPhysicalCoupling(c)) return false;
    touched = true;
  }
  return touched;
}
