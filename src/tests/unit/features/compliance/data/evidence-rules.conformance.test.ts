// Conformance of the IEC 62443-4-2 evidence rules with the DFD element
// property types (iec-62443-4-2-cra-coverage.md D-15, D-18) — checked by the
// compiler: `tsc` in `npm run build` type-checks src/tests too. Every
// property path a rule reads must exist on each element type it names, and
// every `in` / `notIn` value must be assignable to that property's type. A
// renamed property or a changed enum breaks the build instead of making a
// rule silently stop matching.
//
// Lives in the tests so the compliance feature itself never imports the dfd
// feature (feature boundary); the rules are declared `as const satisfies`, so
// their literal paths and values are visible here.
import { describe, it, expect } from "vitest";
import type {
  ChipBoundaryProperties,
  DataFlowProperties,
  DataStoreProperties,
  ExternalEntityProperties,
  InterfaceProperties,
  MultiprocessProperties,
  PhysicalBoundaryProperties,
  ProcessProperties,
  TrustBoundaryProperties,
} from "features/dfd/models/element-properties";
import type { EvidenceRuleLiterals } from "features/compliance/data/evidence-rules";
import type { En50742RuleLiterals } from "features/compliance/data/en50742-a-rules";
import { ALL_EVIDENCE_RULES, EN50742_A_RULES } from "features/compliance";

// ==================== TYPE MACHINERY ====================

interface PropsByType {
  Process: ProcessProperties;
  Multiprocess: MultiprocessProperties;
  DataStore: DataStoreProperties;
  DataFlow: DataFlowProperties;
  ExternalEntity: ExternalEntityProperties;
  Interface: InterfaceProperties;
  TrustBoundary: TrustBoundaryProperties;
  ChipBoundary: ChipBoundaryProperties;
  PhysicalBoundary: PhysicalBoundaryProperties;
}
type ElementType = keyof PropsByType;

/** Element of a multi-select property, else the value itself. */
type Elem<V> = V extends readonly (infer U)[] ? U : V;

/** Dot paths into a properties interface (nested objects up to three levels). */
type Paths<T, Depth extends unknown[] = []> = Depth["length"] extends 3
  ? never
  : {
      [K in keyof T & string]-?: NonNullable<T[K]> extends readonly unknown[]
        ? K
        : NonNullable<T[K]> extends object
          ? K | `${K}.${Paths<NonNullable<T[K]>, [...Depth, 0]>}`
          : K;
    }[keyof T & string];

type PathValue<T, P extends string> = P extends `${infer K}.${infer Rest}`
  ? K extends keyof T
    ? PathValue<NonNullable<T[K]>, Rest>
    : never
  : P extends keyof T
    ? NonNullable<T[P]>
    : never;

/**
 * A value list is checkable only against a literal type: a property typed as
 * plain `string` would accept any value, so it is reported as unchecked.
 */
type ValueViolation<E extends ElementType, P extends string, Values, Kind extends string> =
  string extends Elem<PathValue<PropsByType[E], P>>
    ? { element: E; property: P; uncheckedValues: "the property is typed as string" }
    : [Values] extends [Elem<PathValue<PropsByType[E], P>>]
      ? never
      : { element: E; property: P; [k: string]: unknown } & Record<Kind, Exclude<Values, Elem<PathValue<PropsByType[E], P>>>>;

/** Violations of one check on one element type (distributes over the checks). */
type CheckViolation<E extends ElementType, C> = C extends { readonly property: infer P extends string }
  ? P extends Paths<PropsByType[E]>
    ?
        | (C extends { readonly in: readonly (infer V)[] } ? ValueViolation<E, P, V, "badInValues"> : never)
        | (C extends { readonly notIn: readonly (infer V)[] } ? ValueViolation<E, P, V, "badNotInValues"> : never)
    : { element: E; unknownPath: P }
  : never;

type ForEachType<E, C> = E extends ElementType ? CheckViolation<E, C> : never;

type ChecksOf<T> =
  | (T extends { readonly appliesIf: readonly (infer C)[] } ? C : never)
  | (T extends { readonly satisfiedIf: readonly (infer C)[] } ? C : never)
  | (T extends { readonly satisfiedIfAll: readonly (infer C)[] } ? C : never);

type TargetViolation<T> =
  | (T extends { readonly elementTypes: readonly (infer E)[] } ? ForEachType<E, ChecksOf<T>> : never)
  | (T extends { readonly endpointIf: { readonly elementTypes: readonly (infer E)[]; readonly checks: readonly (infer C)[] } }
      ? ForEachType<E, C>
      : never)
  | (T extends { readonly connectedIf: { readonly elementTypes: readonly (infer E)[]; readonly checks: readonly (infer C)[] } }
      ? ForEachType<E, C>
      : never);

/** Checks of the checklist answers (CM-5b), read on the rule's target elements. */
type AnswerChecks<A> =
  | (A extends { readonly yesIf: readonly (infer C)[] } ? C : never)
  | (A extends { readonly yesIfAll: readonly (readonly (infer C)[])[] } ? C : never)
  | (A extends { readonly noIf: readonly (infer C)[] } ? C : never);

/** An answer with its own element types is checked on those, else on the rule's target types. */
type AnswerViolation<T, A> = A extends { readonly elementTypes: readonly (infer E)[] }
  ? ForEachType<E, AnswerChecks<A>>
  : T extends { readonly elementTypes: readonly (infer E)[] }
    ? ForEachType<E, AnswerChecks<A>>
    : never;

type RuleViolation<R> = R extends { readonly targets: readonly (infer T)[] }
  ?
      | TargetViolation<T>
      | (R extends { readonly appliesWhen: readonly (infer W)[] } ? TargetViolation<W> : never)
      | (R extends { readonly answers: readonly (infer A)[] } ? AnswerViolation<T, A> : never)
  : never;

/** Compiles only for `never`; the error message shows the offending check. */
type AssertNone<V extends never> = V;

// ==================== THE CHECK ====================

/** Every rule: no unknown path, no value outside its property's type. */
export type RulesConform = AssertNone<RuleViolation<EvidenceRuleLiterals[number]>>;

/** The EN 50742 A model rules read the same properties (CM-11, E-4). */
export type En50742RulesConform = AssertNone<RuleViolation<En50742RuleLiterals[number]>>;

/**
 * D-30c: every black-box "inside" field takes only values of the Process /
 * DataStore property it stands for (BLACK_BOX_FIELDS) — the rules check it
 * under that property's name.
 */
type InsideMap = typeof import("shared").BLACK_BOX_FIELDS;
type InsideViolation<T extends "Process" | "DataStore"> = {
  [P in keyof InsideMap[T]]: Exclude<
    NonNullable<MultiprocessProperties[InsideMap[T][P] & keyof MultiprocessProperties]>,
    NonNullable<PropsByType[T][P & keyof PropsByType[T]]> | "not_specified"
  >;
}[keyof InsideMap[T]];
export type InsideFieldsConform = AssertNone<InsideViolation<"Process"> | InsideViolation<"DataStore">>;

// ==================== NEGATIVE CASES ====================
// The machinery must reject broken rules — otherwise the check above proves
// nothing (D-18: `satisfies` without `as const` widened every path to string).

type ProbeRule<Check> = { readonly targets: readonly [{ readonly elementTypes: readonly ["Process"]; readonly satisfiedIf: readonly [Check] }] };

/** A correct rule passes. */
export type AcceptsValid = AssertNone<RuleViolation<ProbeRule<{ readonly property: "inputValidation"; readonly in: readonly ["strict"] }>>>;

/** A correct nested path passes. */
export type AcceptsNested = AssertNone<RuleViolation<ProbeRule<{ readonly property: "sessionControl.sessionLockEnabled"; readonly in: readonly [true] }>>>;

// @ts-expect-error — a property that does not exist on the element type
export type RejectsUnknownPath = AssertNone<RuleViolation<ProbeRule<{ readonly property: "noSuchProperty" }>>>;

// @ts-expect-error — a nested path that does not exist
export type RejectsUnknownNestedPath = AssertNone<RuleViolation<ProbeRule<{ readonly property: "sessionControl.noSuchFlag" }>>>;

// @ts-expect-error — a value outside the property's enum
export type RejectsUnknownValue = AssertNone<RuleViolation<ProbeRule<{ readonly property: "inputValidation"; readonly in: readonly ["very_strict"] }>>>;

// @ts-expect-error — a notIn value outside the property's enum
export type RejectsUnknownNotInValue = AssertNone<RuleViolation<ProbeRule<{ readonly property: "inputValidation"; readonly notIn: readonly ["nope"] }>>>;

// @ts-expect-error — a value list on a property typed as plain string cannot be checked
export type RejectsStringTypedProperty = AssertNone<RuleViolation<ProbeRule<{ readonly property: "securityControls"; readonly in: readonly ["x"] }>>>;

// @ts-expect-error — a connectedIf check on the neighbour's type is checked too
export type RejectsUnknownNeighbourPath = AssertNone<RuleViolation<{ readonly targets: readonly [{ readonly elementTypes: readonly ["Process"]; readonly connectedIf: { readonly elementTypes: readonly ["ExternalEntity"]; readonly checks: readonly [{ readonly property: "noSuchProperty" }] } }] }>>;

// @ts-expect-error — a checklist answer reads a property the target type does not have
export type RejectsUnknownAnswerPath = AssertNone<RuleViolation<{ readonly targets: readonly [{ readonly elementTypes: readonly ["Process"] }]; readonly answers: readonly [{ readonly item: 0; readonly yesIf: readonly [{ readonly property: "noSuchProperty" }] }] }>>;

// @ts-expect-error — an unknown property in an AND group of an answer (yesIfAll, 0.22 item 6)
export type RejectsUnknownAnswerAllPath = AssertNone<RuleViolation<{ readonly targets: readonly [{ readonly elementTypes: readonly ["Process"] }]; readonly answers: readonly [{ readonly item: 0; readonly yesIf: readonly []; readonly yesIfAll: readonly [readonly [{ readonly property: "noSuchProperty" }]] }] }>>;

// @ts-expect-error — a property of another element type (DataFlow) on a Process
export type RejectsWrongElementType = AssertNone<RuleViolation<ProbeRule<{ readonly property: "encryptionInTransit" }>>>;

// ==================== RUNTIME PART ====================
// The check is type-level; this keeps the file a regular test and guards the
// shape the type check relies on.

describe("evidence rules conformance", () => {
  it("is checked by the compiler (npm run build); every check names a property", () => {
    for (const rule of [...ALL_EVIDENCE_RULES, ...EN50742_A_RULES]) {
      for (const target of [...rule.targets, ...(rule.appliesWhen ?? [])]) {
        expect(target.elementTypes.length, rule.id).toBeGreaterThan(0);
        const checks = [
          ...(target.appliesIf ?? []),
          ...(target.satisfiedIf ?? []),
          ...(target.satisfiedIfAll ?? []),
          ...(target.endpointIf?.checks ?? []),
          ...(target.connectedIf?.checks ?? []),
        ];
        for (const check of checks) {
          expect(check.property, rule.id).toMatch(/^[a-zA-Z]+(\.[a-zA-Z]+)*$/);
        }
      }
      for (const answer of rule.answers ?? []) {
        expect(rule.type, rule.id).toBe("B");
        expect(answer.item, rule.id).toBeLessThan(rule.checklist?.length ?? 0);
        for (const check of [...answer.yesIf, ...(answer.yesIfAll ?? []).flat(), ...(answer.noIf ?? [])]) expect(check.property, rule.id).toMatch(/^[a-zA-Z]+(\.[a-zA-Z]+)*$/);
      }
    }
  });
});
