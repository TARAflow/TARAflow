// Catalogue guard: a template that wins a slot proposes the measures of every
// more general template it displaces there (0.21 progress item 49, review of
// patch 30). The rule and the check: src/tests/template-displacement.ts.
//
// The case that started it: on a chip boundary the gap template T-005
// (cryptoStandard not assessed — matched by the worst-case assumption when
// the field is unset, FX-7) wins the T slot over embedded T-001, and debug
// lock, readback protection, bitstream encryption and supply-chain checks were
// no longer proposed. Every gap template did the same to the element's own
// template, and many specific templates to the general ones; patch 30's check
// (same keys only) saw none of it. The measures were merged into the winners
// (additions only).
//
// Not inherited on purpose — a measure of the general template that does not
// fit the narrower case. Each entry names its reason; keep the list short.
import { describe, expect, it } from "vitest";
import { ALL_ELEMENT_TEMPLATES, ALL_INTERACTION_TEMPLATES } from "features/threats/services/catalog/threats/index";
import { displacementLosses, generalises, type CatalogTemplate } from "../../../../template-displacement";

export const NOT_INHERITED_ELEMENT: Readonly<Record<string, readonly string[]>> = {
  // wireless / touchscreen: no cable — overcurrent protection and fuses are meaningless (D-006 / D-009
  // split). A touchscreen does need ESD (IEC 61000-4-2), which M-IF-D-001 bundles: roadmap §3.3, 0.22
  "interface:D-009": ["M-IF-D-001"],
  // sensor blinding is saturation, not flooding — rate limiting does not apply
  "embedded:D-009": ["M-D-012"],
  // the de-energized "safe" state releases the load — entering it on a timing violation is the hazard
  // (the timing monitoring in the same measure would fit — split it: roadmap §3.3, 0.22)
  "embedded:D-011": ["M-D-015"],
  // data in motion on board traces (SPI / I²C): neither at-rest encryption nor TLS
  "physical:I-017": ["M-I-001", "M-I-002"],
  // a portable device taken away — not a load problem
  "physical:D-008": ["M-D-001", "M-D-002"],
};

export const NOT_INHERITED_INTERACTION: Readonly<Record<string, readonly string[]>> = {
  // a debug / serial port: neither at-rest encryption nor TLS
  "embedded:I-002": ["M-I-001", "M-I-002"],
  // shared memory / MMIO: no network — no TLS
  "embedded:I-003": ["M-I-002"],
  // as per element (D-009 / D-011): blinding is not flooding; the de-energized state is the hazard
  "embedded:D-007": ["M-D-012"],
  "embedded:D-011": ["M-D-015"],
};

const T = (id: string, context: Record<string, unknown>, mitigations: string[], verifications: string[] = []): CatalogTemplate => ({
  id,
  domain: "x",
  strideCategory: "T",
  elementTypes: ["ChipBoundary"],
  context,
  mitigations,
  verifications,
});

describe("catalogue: the winner of a slot proposes the measures of the more general templates it displaces", () => {
  it("generalises: fewer constraints with at least the values; not a sibling", () => {
    expect(generalises(T("A", {}, []), T("B", { cryptoStandard: ["not_assessed"] }, []))).toBe(true);
    expect(generalises(T("A", { technology: ["a", "b"] }, []), T("B", { technology: ["a"] }, []))).toBe(true);
    expect(generalises(T("A", { technology: ["a"] }, []), T("B", { technology: ["a", "b"] }, []))).toBe(false);
    expect(generalises(T("A", { technology: ["a"] }, []), T("B", { protocol: ["x"] }, []))).toBe(false);
  });

  it("bites: a gap template that wins by the worst-case assumption and drops the element's measures", () => {
    // the ranking of the real matcher on the chip boundary T slot, as before patch 31
    const general = T("T-001", {}, ["M-CB-T-001", "M-CB-T-002"], ["V-CB-T-002"]);
    const gap = T("T-005", { cryptoStandard: ["not_assessed"] }, ["M-CB-T-001"]);
    const rank = (_s: string, _slot: string, sit: { props: Record<string, unknown> }) =>
      [undefined, "not_assessed"].includes(sit.props.cryptoStandard as string | undefined) ? [gap, general] : [general];
    expect(displacementLosses([general, gap], "element", {}, rank)).toEqual(["x:T-005 over x:T-001 (T ChipBoundary): M-CB-T-002, V-CB-T-002"]);
    expect(displacementLosses([general, gap], "element", { "x:T-005": ["M-CB-T-002", "V-CB-T-002"] }, rank)).toEqual([]);
  });

  it("element templates", () => {
    expect(displacementLosses(ALL_ELEMENT_TEMPLATES as unknown as CatalogTemplate[], "element", NOT_INHERITED_ELEMENT)).toEqual([]);
  });

  it("interaction templates", () => {
    expect(displacementLosses(ALL_INTERACTION_TEMPLATES as unknown as CatalogTemplate[], "interaction", NOT_INHERITED_INTERACTION)).toEqual([]);
  });

  it("every not-inherited entry is still needed (the template displaces one that names the measure, and lacks it)", () => {
    const stale = (templates: readonly CatalogTemplate[], kind: "element" | "interaction", map: Readonly<Record<string, readonly string[]>>) =>
      Object.entries(map).flatMap(([winner, ids]) => {
        const losses = displacementLosses(templates, kind).filter((l) => l.startsWith(`${winner} over `));
        return ids.filter((id) => !losses.some((l) => l.split(": ")[1].split(", ").includes(id))).map((id) => `${kind} ${winner}: ${id}`);
      });
    expect([
      ...stale(ALL_ELEMENT_TEMPLATES as unknown as CatalogTemplate[], "element", NOT_INHERITED_ELEMENT),
      ...stale(ALL_INTERACTION_TEMPLATES as unknown as CatalogTemplate[], "interaction", NOT_INHERITED_INTERACTION),
    ]).toEqual([]);
  });
});
