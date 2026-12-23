// ==================== TRANSDUCER INTERACTION KINDS ====================
// Transducer phase 4 (transducer-threat-catalogue-design.md §7.1, §7.2): what
// a flow at a sensor or actuator is, and which STRIDE categories and
// perspectives the per-interaction method gives it. Pure — the generator and
// the sync check read the same answer.
//
// Logical transducer flows keep the full STRIDE set and both perspectives:
// the line underneath (Modbus, 4–20 mA + HART, SPI, …) still has its cyber
// threats, the transducer templates win on specificity where they apply. Only
// the physical edges are narrowed: the stimulus into a sensor is an attack
// entry seen from the sensor alone, the actuation into the world is the
// consequence, not an attack surface (P4).

import { isPhysicalCoupling } from "../physical-coupling-scope";
import type { StrideCategory } from "shared/models/common-types";

export type TransducerInteractionKind =
  | "physical-stimulus"
  | "physical-actuation"
  | "transducer-readout"
  | "actuation-command"
  | "actuator-feedback"
  | "secondary-channel"
  | "transducer-coupling";

interface End {
  type: string;
}
interface Flow {
  properties?: unknown;
}

const LOGIC = new Set(["Process", "Multiprocess", "Interface", "PhysicalInterface"]);
const SECONDARY_MESSAGES = new Set(["firmware", "config"]);

/** The kind of a flow at a transducer, or null for an ordinary flow (unchanged behaviour). */
export function classifyTransducerInteraction(from: End, to: End, flow: Flow | undefined): TransducerInteractionKind | null {
  const transducer = (t: string) => t === "Sensor" || t === "Actuator";
  if (!transducer(from.type) && !transducer(to.type)) return null;
  if (transducer(from.type) && transducer(to.type)) return "transducer-coupling";
  const props = (flow?.properties ?? {}) as Record<string, unknown>;
  if (isPhysicalCoupling({ properties: props })) {
    if (from.type === "ExternalEntity" && to.type === "Sensor") return "physical-stimulus";
    if (from.type === "Actuator" && to.type === "ExternalEntity") return "physical-actuation";
    return null;
  }
  const messageType = props.messageType as string | undefined;
  if (from.type === "Sensor" && LOGIC.has(to.type)) return "transducer-readout";
  if (from.type === "Actuator" && LOGIC.has(to.type)) return "actuator-feedback";
  if (LOGIC.has(from.type) && to.type === "Actuator")
    return messageType && SECONDARY_MESSAGES.has(messageType) ? "secondary-channel" : "actuation-command";
  if (LOGIC.has(from.type) && to.type === "Sensor") return "secondary-channel";
  return null;
}

/**
 * The receiver-side STRIDE set of a physical stimulus edge (§7.2): tampering
 * with and denial of the measured quantity; spoofing only for an active
 * sensor whose own probe signal can be answered by a forged echo.
 */
export function physicalStimulusStride(flow: Flow | undefined): StrideCategory[] {
  const props = (flow?.properties ?? {}) as Record<string, unknown>;
  return props.couplingMode === "active_reflection" ? ["S", "T", "D"] : ["T", "D"];
}
