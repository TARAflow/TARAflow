// 0.21 progress item 50 (found in patch 42): the safety-function templates
// T-010 / T-007 tested `overspeed_protection` and `fire_suppression`, values
// the flow's `safetyFunction` does not have, and no template listed
// `limit_switch`, `fire_gas` or `motor_protection` — a fire-alarm flow
// (fire_gas, the examples' SmokeDetector) never got a safety threat. Every
// safetyFunction a catalogue context names must be a model value; every
// model value except "none" must reach the integrity template (a manipulated
// safety signal is a threat whatever the function); the disruption template
// follows the flow's documentation (emergency stop / safety gate / fire &
// gas: DoS critical) and takes "custom" as the worst case.
import { describe, expect, it } from "vitest";
import { ALL_ELEMENT_TEMPLATES, ALL_INTERACTION_TEMPLATES } from "features/threats/services/catalog/threats/index";
import type { DataFlowProperties } from "features/dfd/models/element-properties";

type SafetyFunction = NonNullable<DataFlowProperties["safetyFunction"]>;
/** Every value of the model type — the record makes the type check fail when one is missing or unknown. */
const VALUES: Record<SafetyFunction, true> = {
  none: true,
  emergency_stop: true,
  safety_gate: true,
  pressure_relief: true,
  limit_switch: true,
  fire_gas: true,
  motor_protection: true,
  custom: true,
};

const templates = [...ALL_ELEMENT_TEMPLATES, ...ALL_INTERACTION_TEMPLATES] as {
  id: string;
  domain?: string;
  strideCategory: string;
  context?: { safetyFunction?: string[] };
}[];
const listOf = (id: string, domain = "embedded") =>
  templates.filter((t) => t.id === id && t.domain === domain && t.context?.safetyFunction).map((t) => [...t.context!.safetyFunction!].sort());

describe("catalogue safetyFunction values", () => {
  it("every safetyFunction in a template context is a model value; none is ever asked for", () => {
    const unknown = templates.flatMap((t) =>
      (t.context?.safetyFunction ?? []).filter((v) => !(v in VALUES) || v === "none").map((v) => `${t.domain}:${t.id} → ${v}`),
    );
    expect(unknown).toEqual([]);
  });

  it("integrity (T-010 per element, T-007 per interaction): every safety function", () => {
    const all = Object.keys(VALUES).filter((v) => v !== "none").sort();
    expect(listOf("T-010")).toEqual([all]);
    expect(listOf("T-007")).toEqual([all]);
  });

  it("disruption (D-005 per element, D-004 per interaction): emergency stop, safety gate, fire & gas, custom", () => {
    const expected = ["custom", "emergency_stop", "fire_gas", "safety_gate"];
    expect(listOf("D-005")).toEqual([expected]);
    expect(listOf("D-004")).toEqual([expected]);
  });
});
