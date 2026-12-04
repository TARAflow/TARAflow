// ==================== Sensor / Actuator STRIDE scope ====================
// Transducer phase 0, F1 (transducer-threat-catalogue-design.md §2, §6.1): the
// former modifiers only re-added categories of the base [S, T, D] (no-ops) and
// read properties the transducer model does not have. They now return the base
// set as it is — whatever the properties say. Controls and safety marks never
// change the scope (P7, safety-function-barrier-design.md S10); phase 3 adds I
// for a diagnostics / health / config channel.

import { describe, it, expect } from "vitest";
import {
  modifySensorStride,
  modifyActuatorStride,
} from "../../../../../features/threats/utils/stride-modifier";
import type { StrideCategory } from "shared";

const BASE: StrideCategory[] = ["S", "T", "D"];

/** What the old rules read — none of it changes the scope. */
const FORMER_PROPS = [
  {},
  { safetyRelevant: true },
  { physicalImpact: "fatal", isHazardTarget: true, safetyClassification: "catastrophic" },
  { plausibilityCheck: "none", redundancy: "none", signalAuthentication: "none" },
  { commandAuthentication: "none", failSafeState: "none", redundancy: "dual" },
];

describe("modifySensorStride / modifyActuatorStride (F1)", () => {
  it.each(FORMER_PROPS)("the base set, unchanged: %o", (props) => {
    expect(modifySensorStride(BASE, props)).toEqual(BASE);
    expect(modifyActuatorStride(BASE, props)).toEqual(BASE);
  });

  it("returns a copy, never the caller's array", () => {
    expect(modifySensorStride(BASE, {})).not.toBe(BASE);
    expect(modifyActuatorStride(BASE, {})).not.toBe(BASE);
  });
});
