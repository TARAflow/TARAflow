// ChipBoundary F-1 (embedrisk-input-emb3d-slc-design.md §5; 0.21 progress
// item 17): the templates I-013 / I-016 tested chipType "secure_element"; the
// model value is "se", so a secure element never matched. Every chipType a
// catalogue context names must be a value of ChipBoundaryProperties.chipType.
import { describe, expect, it } from "vitest";
import { ALL_ELEMENT_TEMPLATES, ALL_INTERACTION_TEMPLATES } from "features/threats/services/catalog/threats/index";
import type { ChipBoundaryProperties } from "features/dfd/models/element-properties";

type ChipType = NonNullable<ChipBoundaryProperties["chipType"]>;
/** Every value of the model type — the record makes the type check fail when one is missing or unknown. */
const CHIP_TYPES: Record<ChipType, true> = { mcu: true, som: true, fpga: true, se: true, hsm: true, dsp: true };

describe("catalogue chipType values", () => {
  it("every chipType in a template context is a model value", () => {
    const unknown = [...ALL_ELEMENT_TEMPLATES, ...ALL_INTERACTION_TEMPLATES].flatMap((t) => {
      const values = ((t as { context?: { chipType?: string[] } }).context?.chipType ?? []) as string[];
      return values.filter((v) => !(v in CHIP_TYPES)).map((v) => `${(t as { domain?: string }).domain}:${t.id} → ${v}`);
    });
    expect(unknown).toEqual([]);
  });
});
