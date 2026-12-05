// Catalogue guard: no template that can never win (0.21 progress item 47,
// review of patch 21). The generators take exactly one template per element /
// flow end and STRIDE category — the first of `bySpecificity` (most context
// constraints met by facts first, catalogue order on ties). A template is
// unreachable for an element type (element templates) or a perspective
// (interaction templates) when an earlier template of the same category
//
//   - covers it (the element type, or the perspective),
//   - has the same constraint keys (so the same specificity — fewer keys would
//     lose to it, more keys would not match where it matches), and
//   - allows at least its values for every key (so it matches wherever the
//     later one matches, by fact or by the same assumed weak value).
//
// Then the earlier template ties and wins on catalogue order every time. A
// sufficient condition, not a complete one: a template shadowed only by a
// combination of others is not found. The case that started it: the chip
// side-channel templates I-014 – I-016 lost to I-013 for every chip type, so
// their countermeasures M-CB-SCA-002 / -004 were never proposed.
//
// An unreachable template is not dead: the "create threat" dialog
// (create-threat-dialog.tsx) offers every applicable template as an
// alternative, not only the first. So the known ones stay — "manual
// alternative, not generated" — but none may lose a measure: the template that
// wins in its place must propose every mitigation and verification it names
// (0.21 progress item 48, patch 30 — the losses found then were merged into
// the winners, which adds proposals and removes none).
import { describe, expect, it } from "vitest";
import { ALL_ELEMENT_TEMPLATES, ALL_INTERACTION_TEMPLATES } from "features/threats/services/catalog/threats/index";

type Ctx = Record<string, unknown>;
type Template = { id: string; domain?: string; strideCategory: string; elementTypes?: string[]; perspective?: string; context?: Ctx; mitigations?: string[]; verifications?: string[] };

/** The constraints of a context as "key" / "edge.key" / "peer.key" → allowed values (true for a flag). */
function constraints(ctx: Ctx | undefined): Map<string, Set<unknown> | true> {
  const out = new Map<string, Set<unknown> | true>();
  for (const [key, value] of Object.entries(ctx ?? {})) {
    if (Array.isArray(value)) {
      if (value.length > 0) out.set(key, new Set(value));
    } else if (value === true) {
      out.set(key, true);
    } else if ((key === "edge" || key === "peer") && value && typeof value === "object") {
      for (const [k, v] of Object.entries(value as Ctx)) if (Array.isArray(v) && v.length > 0) out.set(`${key}.${k}`, new Set(v));
    }
  }
  return out;
}

/** Does `earlier` match wherever `later` matches, with the same specificity? */
function shadows(earlier: Template, later: Template): boolean {
  const e = constraints(earlier.context);
  const l = constraints(later.context);
  if (e.size !== l.size) return false;
  for (const [key, values] of l) {
    const allowed = e.get(key);
    if (allowed === undefined) return false;
    if (values === true || allowed === true) {
      if (values !== allowed) return false;
    } else if (![...values].every((v) => allowed.has(v))) return false;
  }
  return true;
}

const label = (t: Template) => `${t.domain ?? "?"}:${t.id}`;

/** Every slot a template can never win, with the template that wins there. */
function shadowed(templates: readonly Template[], slotsOf: (t: Template) => string[]) {
  const out: { t: Template; slot: string; winner: Template }[] = [];
  templates.forEach((t, i) => {
    for (const slot of slotsOf(t)) {
      const winner = templates.slice(0, i).find((u) => u.strideCategory === t.strideCategory && slotsOf(u).includes(slot) && shadows(u, t));
      if (winner) out.push({ t, slot, winner });
    }
  });
  return out;
}

/** "<template> (<type>) ← <winner>" for every slot a template can never win. */
const unreachable = (templates: readonly Template[], slotsOf: (t: Template) => string[]) =>
  shadowed(templates, slotsOf).map(({ t, slot, winner }) => `${label(t)} (${slot}) ← ${label(winner)}`);

/** "<template> (<type>) ← <winner>: <ids>" — the measures an unreachable template names and its winner does not. */
const lostMeasures = (templates: readonly Template[], slotsOf: (t: Template) => string[]) =>
  shadowed(templates, slotsOf).flatMap(({ t, slot, winner }) => {
    const missing = [
      ...(t.mitigations ?? []).filter((m) => !(winner.mitigations ?? []).includes(m)),
      ...(t.verifications ?? []).filter((v) => !(winner.verifications ?? []).includes(v)),
    ];
    return missing.length > 0 ? [`${label(t)} (${slot}) ← ${label(winner)}: ${missing.join(", ")}`] : [];
  });

/**
 * Manual alternatives, not generated (found when the guard came in, 0.21
 * patch 29): mostly general templates with an empty context behind the first
 * one of their category, four embedded chip-boundary templates, two embedded
 * templates whose context equals the winner's. Their measures are in the
 * winner (patch 30). A template that later gets a context of its own (a
 * genuinely different case — after the RC) leaves this list; a new
 * unreachable one fails the test.
 */
const KNOWN_UNREACHABLE_ELEMENT = [
  "general:S-003 (Process) ← general:S-002",
  "general:S-003 (Multiprocess) ← general:S-002",
  "general:S-004 (Process) ← general:S-002",
  "general:S-004 (Multiprocess) ← general:S-002",
  "general:S-005 (Multiprocess) ← general:S-002",
  "general:T-002 (Process) ← general:T-001",
  "general:T-002 (Multiprocess) ← general:T-001",
  "general:T-004 (DataFlow) ← general:T-003",
  "general:T-006 (DataStore) ← general:T-005",
  "general:T-007 (Multiprocess) ← general:T-001",
  "general:R-003 (Process) ← general:R-002",
  "general:R-003 (Multiprocess) ← general:R-002",
  "general:R-006 (Multiprocess) ← general:R-002",
  "general:I-002 (Process) ← general:I-001",
  "general:I-002 (Multiprocess) ← general:I-001",
  "general:I-004 (DataFlow) ← general:I-003",
  "general:I-006 (DataStore) ← general:I-005",
  "general:D-002 (Process) ← general:D-001",
  "general:D-002 (Multiprocess) ← general:D-001",
  "general:D-005 (DataStore) ← general:D-004",
  "general:D-007 (Multiprocess) ← general:D-001",
  "general:E-002 (Process) ← general:E-001",
  "general:E-002 (Multiprocess) ← general:E-001",
  "general:E-003 (Process) ← general:E-001",
  "general:E-003 (Multiprocess) ← general:E-001",
  "general:E-006 (Multiprocess) ← general:E-001",
  "embedded:T-002 (ChipBoundary) ← embedded:T-001",
  "embedded:T-003 (ChipBoundary) ← embedded:T-001",
  "embedded:T-006 (Process) ← embedded:T-004",
  "embedded:T-006 (Multiprocess) ← embedded:T-004",
  "embedded:T-013 (DataStore) ← embedded:T-012",
  "embedded:I-002 (ChipBoundary) ← embedded:I-001",
  "embedded:E-004 (ChipBoundary) ← embedded:E-003",
];

const elementSlots = (t: Template) => t.elementTypes ?? [];
const interactionSlots = (t: Template) => (t.perspective ? [t.perspective] : []);

describe("catalogue: templates that can never win", () => {
  it("bites: the chip side-channel templates as they were before 0.21 patch 29", () => {
    const sc = (id: string, chipType: string[]): Template => ({ id, domain: "physical", strideCategory: "I", elementTypes: ["ChipBoundary"], context: { chipType } });
    const before = [sc("I-013", ["mcu", "fpga", "se"]), sc("I-014", ["mcu", "fpga"]), sc("I-015", ["mcu"]), sc("I-016", ["mcu", "fpga", "se"])];
    expect(unreachable(before, elementSlots)).toEqual([
      "physical:I-014 (ChipBoundary) ← physical:I-013",
      "physical:I-015 (ChipBoundary) ← physical:I-013",
      "physical:I-016 (ChipBoundary) ← physical:I-013",
    ]);
  });

  it("does not flag a more specific template, disjoint values, or another category", () => {
    const t = (id: string, context: Ctx, strideCategory = "I"): Template => ({ id, strideCategory, elementTypes: ["Process"], context });
    expect(unreachable([t("A", {}), t("B", { technology: ["rtos_task"] })], elementSlots)).toEqual([]);
    expect(unreachable([t("A", { technology: ["rtos_task"] }), t("B", { technology: ["bare_metal"] })], elementSlots)).toEqual([]);
    expect(unreachable([t("A", {}), t("B", {}, "T")], elementSlots)).toEqual([]);
    expect(unreachable([t("A", { edge: { medium: ["physical"] } }), t("B", { edge: { couplingMode: ["active_reflection"] } })], elementSlots)).toEqual([]);
    expect(unreachable([t("A", { edge: { medium: ["physical"] } }), t("B", { edge: { medium: ["physical"] } })], elementSlots)).toEqual(["?:B (Process) ← ?:A"]);
  });

  it("bites: an unreachable template whose winner lacks one of its measures", () => {
    const t = (id: string, mitigations: string[], verifications: string[]): Template => ({ id, strideCategory: "T", elementTypes: ["ChipBoundary"], context: {}, mitigations, verifications });
    expect(lostMeasures([t("T-001", ["M-1"], ["V-1"]), t("T-002", ["M-1", "M-2"], ["V-1", "V-2"])], elementSlots)).toEqual(["?:T-002 (ChipBoundary) ← ?:T-001: M-2, V-2"]);
  });

  it("no unreachable template loses a measure — its winner proposes all of them (manual alternatives only)", () => {
    expect(lostMeasures(ALL_ELEMENT_TEMPLATES as unknown as Template[], elementSlots)).toEqual([]);
    expect(lostMeasures(ALL_INTERACTION_TEMPLATES as unknown as Template[], interactionSlots)).toEqual([]);
  });

  it("no element template is unreachable beyond the known list", () => {
    expect(unreachable(ALL_ELEMENT_TEMPLATES as unknown as Template[], elementSlots)).toEqual(KNOWN_UNREACHABLE_ELEMENT);
  });

  it("no interaction template is unreachable", () => {
    expect(unreachable(ALL_INTERACTION_TEMPLATES as unknown as Template[], interactionSlots)).toEqual([]);
  });
});
