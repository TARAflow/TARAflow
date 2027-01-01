// ==================== COMPLIANCE TYPES ====================
// IEC 62443-4-2 requirement matrices — classic 2019 edition and the CRA
// edition EN IEC 62443-4-2/prAA (iec-62443-4-2-cra-coverage.md §9,
// iec-62443-4-2-2019-coverage.md).
//
// Two kinds of data (D-11):
//   evidence rules  one per stable RequirementId — how the model shows that a
//                   requirement applies and is met; shared by both editions
//   edition rows    per edition — the rows the standard lists, their lowest
//                   SL-C and the requirement ids they consist of; a content
//                   difference between editions is a separate id, never a
//                   silent fallback to the other edition

// ==================== FOUNDATIONAL REQUIREMENTS ====================
// The primitives the project stores (FRs, device categories, edition ids)
// live in shared (compliance-data-types.ts, schema 12); re-exported here.

import type { ComplianceEditionId, DeviceCategory, FoundationalRequirement, ModelConditionId, StandardFamilyId } from "shared";
export { FOUNDATIONAL_REQUIREMENTS } from "shared";
export type { DeviceCategory, FoundationalRequirement, StandardFamilyId };

/** Capability security level; 0 = no level reached. */
export type SecurityLevel = 0 | 1 | 2 | 3 | 4;

/** Value per FR (D-2). */
export type SlVector = Record<FoundationalRequirement, SecurityLevel>;

// ==================== EVIDENCE RULES ====================

/** Element types of the analysis graph; "DataFlow" = a connection. */
export type EvidenceElementType =
  | "Process"
  | "Multiprocess"
  | "DataStore"
  | "DataFlow"
  | "ExternalEntity"
  | "Interface"
  | "TrustBoundary"
  | "ChipBoundary"
  | "PhysicalBoundary";

/**
 * One property check. With `in` the value must be one of them, with `notIn`
 * it must be set and none of them, with neither it must be set. Array values
 * (multi-select properties) match when any entry matches. An unset property
 * makes the check `unknown` (D-12). Paths and values are checked against the
 * element property types by the conformance test in src/tests (D-15, D-18).
 */
export interface PropertyCheck {
  /** Dot path into the element's properties, e.g. "implementedControls.debugProtection". */
  property: string;
  in?: readonly unknown[];
  notIn?: readonly unknown[];
}

/**
 * Elements a rule looks at (D-13). An element of `elementTypes` is applicable
 * when every `appliesIf` check holds (absent = every element of the types),
 * for data flows when the source or the target passes `endpointIf`, for other
 * elements when a connected element passes `connectedIf`. It satisfies the
 * requirement when any `satisfiedIf` check holds.
 */
export interface EvidenceTarget {
  elementTypes: readonly EvidenceElementType[];
  appliesIf?: readonly PropertyCheck[];
  /** DataFlow targets: the source or the target element passes the checks. */
  endpointIf?: NeighbourCheck;
  /** Element targets: some flow connects the element to one that passes the checks. */
  connectedIf?: NeighbourCheck;
  /**
   * Named conditions of the model (shared/models/property-visibility.ts) the
   * element must meet — the same facts that show the model fields (R-3), e.g.
   * "passwordInUse". Plain yes / no: a condition reads unset drivers as "no".
   */
  when?: readonly ModelConditionId[];
  /**
   * DataFlow targets: only flows that transmit information across the
   * component's border — an endpoint is an ExternalEntity or outside the
   * scope; key presses on the component's own panel (protocol human_input)
   * and transducer couplings (medium physical) carry none (D-28).
   */
  crossesComponent?: true;
  satisfiedIf?: readonly PropertyCheck[];
  /** Every one of these checks must hold (and with `satisfiedIf` when both are given). */
  satisfiedIfAll?: readonly PropertyCheck[];
}

/** Checks on the element at the other end of a flow. */
export interface NeighbourCheck {
  elementTypes: readonly EvidenceElementType[];
  checks: readonly PropertyCheck[];
}

/**
 * A = derivable from properties · B = partly (the property shows the
 * mechanism, the unmodelled criteria are a checklist) · C = analyst statement,
 * mitigation reference or claim needed.
 */
export type EvidenceType = "A" | "B" | "C";

/**
 * "all" (default): every applicable element in scope must satisfy (D-13).
 * "any": a capability of the component as a whole — one element suffices;
 * only these rules get automatic supporting measures (D-20). Allowed only for
 * the requirement ids listed with their reason in the design doc (D-22); the
 * completeness test enforces the list.
 */
export type EvidenceQuantifier = "all" | "any";

/**
 * A checklist item of a type B rule that model fields can answer (model
 * coverage plan CM-5b): on the rule's applicable elements, `yesIf` answers it
 * (the item leaves the checklist), `noIf` fails the row; otherwise it stays
 * on the checklist. Combined like the rule (quantifier any / all).
 */
export interface ChecklistAnswer {
  /** Index into the rule's checklist. */
  item: number;
  /** Read only on these of the applicable elements; absent = all of them. */
  elementTypes?: readonly EvidenceElementType[];
  /** Yes where one of these checks holds… */
  yesIf: readonly PropertyCheck[];
  /** …or every check of one of these groups (0.22 item 6: "in an encrypted update" and "the update encrypted"). */
  yesIfAll?: readonly (readonly PropertyCheck[])[];
  noIf?: readonly PropertyCheck[];
  /**
   * The applicable flows answer through their endpoints in scope of
   * `elementTypes` — every one must answer yes; none: the item stays open
   * (0.22 item 6, §3.2: a certificate flow's renewal is its endpoints').
   * The flow says the endpoint takes part (a certificate flow: both ends hold
   * certificates), so an endpoint whose own fields do not show it — the
   * field hidden there — reads unset and keeps the item open; it is not
   * skipped (review of 489fb5c5).
   */
  viaEndpoints?: true;
}

/**
 * Evidence an EN 50742 A rule reads outside the element properties
 * (en-50742-rq-coverage.md §9.1), from the En50742View (CM-12):
 *   risk "mandated"      every risk that mandates `clause` at its SRSL has the
 *                        mandated control (done; planned in the planned run)
 *   risk "all-mandated"  every risk has all its mandated controls (7.4.3.1)
 *   risk "remaining"     risks with a remaining requirement are passed on (9)
 *   project              a named check over hazards, risks, safety functions,
 *                        WoO and system definition
 * Without a view (a project that is not evaluated for EN 50742) such a row
 * needs a statement.
 */
export type ExternalEvidence =
  | { kind: "risk"; check: "mandated"; clause: string }
  | { kind: "risk"; check: "all-mandated" | "remaining" }
  | { kind: "project"; check: ProjectCheckId };

/** The project checks of EN 50742 A (coverage §9.2, evidence P). */
export type ProjectCheckId =
  | "hazards-linked"
  | "system-definition"
  | "interfaces-assessed"
  | "srsl-complete"
  | "srsl-consistent";

export interface EvidenceRule<R extends string = RequirementId> {
  id: R;
  type: EvidenceType;
  /**
   * Component-level precondition: the row applies only if some element in
   * scope is applicable for one of these targets (e.g. "public-key
   * authentication is used"); none → n/a, only unknowns → unknown. Absent =
   * applicability comes from `targets` alone.
   */
  appliesWhen?: readonly EvidenceTarget[];
  /** Empty = the component as a whole (always applicable). */
  targets: readonly EvidenceTarget[];
  quantifier?: EvidenceQuantifier;
  /**
   * No element in scope is a target: by default the row does not apply
   * (n/a). "gap" when the requirement holds anyway and the model just shows
   * nothing that meets it (EN 50742 7.3.4 / 8.5: the audit records must be
   * kept somewhere) — with this reason; a statement can close it.
   */
  withoutTarget?: { status: "gap"; reason: "noAuditRecordStore" };
  /** Criteria the model cannot show (type B); paraphrased, i18n in IEC-2b. */
  checklist?: readonly string[];
  /** Checklist items model fields answer (type B). */
  answers?: readonly ChecklistAnswer[];
  /** Risk or project evidence (EN 50742 A); the element targets add to it. */
  external?: ExternalEvidence;
  /** Applies only where some risk reaches this SRSL (EN 50742 A, from the risks). */
  minSrsl?: 1 | 2 | 3;
}

// ==================== REQUIREMENT IDS ====================
// Stable ids of the requirement concepts. An id is never reused: changed
// content gets a new id (e.g. 2019 CR 4.1 = cr-4.1-transit + cr-4.1-rest).

export const REQUIREMENT_IDS = [
  // FR 1
  "cr-1.1", "cr-1.1-re1", "cr-1.1-re2",
  "cr-1.2", "cr-1.2-re1",
  "cr-1.3", "cr-1.4",
  "cr-1.5", "cr-1.5-re1",
  "cr-1.6", "cr-1.6-re1",
  "cr-1.7", "cr-1.7-re1-human", "cr-1.7-re2-all-users", "cr-1.7-re2-machines",
  "cr-1.8", "cr-1.9", "cr-1.9-re1",
  "cr-1.10", "cr-1.11", "cr-1.12",
  "cr-1.13", "cr-1.13-re1",
  "cr-1.14", "cr-1.14-re1",
  // FR 2
  "cr-2.1", "cr-2.1-re1", "cr-2.1-re2", "cr-2.1-re3", "cr-2.1-re4",
  "cr-2.2",
  "cr-2.4", "cr-2.4-re1",
  "cr-2.5", "cr-2.6", "cr-2.7",
  "cr-2.8", "cr-2.8-re1",
  "cr-2.9", "cr-2.9-re1",
  "cr-2.10",
  "cr-2.11", "cr-2.11-re1", "cr-2.11-re2",
  "cr-2.12", "cr-2.12-re1",
  "cr-2.13", "cr-2.13-re1",
  // FR 3
  "cr-3.1", "cr-3.1-re1",
  "cr-3.2", "cr-3.2-re1", "sar-3.2-qualify", "edr-3.2-unauthorized-software", "hdr-3.2-re1-report-version",
  "cr-3.3", "cr-3.3-re1",
  "cr-3.4", "cr-3.4-re1", "cr-3.4-re2",
  "cr-3.5", "cr-3.6", "cr-3.7", "cr-3.8",
  "cr-3.9", "cr-3.9-re1",
  "cr-3.10", "cr-3.10-re1", "cr-3.10-re2",
  "cr-3.11", "cr-3.11-re1",
  "cr-3.12", "cr-3.13",
  "cr-3.14", "cr-3.14-re1",
  // FR 4
  "cr-4.1-transit", "cr-4.1-rest",
  "cr-4.2", "cr-4.2-re1", "cr-4.2-re2",
  "cr-4.3",
  // FR 5
  "cr-5.1",
  "cr-5.2", "cr-5.2-re1", "cr-5.2-re2", "cr-5.2-re3",
  "ndr-5.3",
  // FR 6
  "cr-6.1", "cr-6.1-re1", "cr-6.2",
  // FR 7
  "cr-7.1", "cr-7.1-re1",
  "cr-7.2",
  "cr-7.3", "cr-7.3-re1",
  "cr-7.4",
  "cr-7.6", "cr-7.6-re1",
  "cr-7.7", "cr-7.8", "cr-7.9",
] as const;

export type RequirementId = (typeof REQUIREMENT_IDS)[number];

/**
 * EN 50742 Approach A (en-50742-rq-coverage.md §9.2): clause and draft line
 * of the requirement heading, "en-" first — disjoint from the IEC 62443 ids,
 * so one lookup serves every family (completeness test).
 */
export const EN50742_A_REQUIREMENT_IDS = [
  // threat assessment
  "en-4.3-217", "en-4.3-220", "en-4.3-238", "en-7.1-260", "en-7.4.2-334", "en-7.4.2-344",
  // information collection (7.3)
  "en-7.3.1-281", "en-7.3.2-295", "en-7.3.3-304", "en-7.3.4-317", "en-7.3.5-321",
  // identification of software versions and configuration (7.5)
  "en-7.5-444",
  // protection measures against corruption (7.4.3)
  "en-7.4.3.1-347", "en-7.4.3.2.1-356", "en-7.4.3.3.1-370", "en-7.4.3.4.1-380", "en-7.4.3.4.2-392",
  "en-7.4.3.4.3-402", "en-7.4.3.4.4-412", "en-7.4.3.4.5-426", "en-7.4.3.5.1-438",
  // information for use (9)
  "en-9-491", "en-4.3-229",
] as const;

/**
 * EN 50742 Approach B (en-50742-rq-coverage.md §6.2): the rows of Clauses 6
 * and 8 that Approach A has not — 8.4 shares the requirement of 7.5
 * (en-7.5-444, O9), the common clauses 4 and 9 share theirs.
 */
export const EN50742_B_REQUIREMENT_IDS = [
  "en-6-257", // development process per IEC 62443-4-1
  "en-8.2-458", // system role: Table 3 per IEC 62443-3-3 (statement, O13)
  "en-8.3-471", // CCSC 1 and CCSC 3
  "en-8.3-473", // CCSC 2: compensating countermeasures of the system
  "en-8.3-479", // mixed components in full
  "en-8.5-487", // audit records persist ≥ 5 years
] as const;

export type En50742RequirementId =
  | (typeof EN50742_A_REQUIREMENT_IDS)[number]
  | (typeof EN50742_B_REQUIREMENT_IDS)[number];

/** A requirement id of any family. */
export type AnyRequirementId = RequirementId | En50742RequirementId;

// ==================== REQUIREMENT NAMESPACES ====================
// Requirement ids are unique inside their family; a family's namespace makes
// them unique across families (model coverage plan §2.3, K-4) — e.g.
// "iec62443:cr-1.1", later "en303645:5.1-1". Inside a family, and wherever
// the family is implied (statements in the family's block, the catalog's
// `iec62443` references, evidence rules), ids stay unqualified: stored keys
// do not change. Qualified ids are for places that mix families.

/** Namespace per family; for IEC 62443-4-2 also the mitigation catalog's reference field. */
export const REQUIREMENT_NAMESPACES = {
  "iec-62443-4-2": "iec62443",
  "en-50742": "en50742",
} as const satisfies Record<StandardFamilyId, string>;

export type RequirementNamespace = (typeof REQUIREMENT_NAMESPACES)[StandardFamilyId];

/** A requirement id with its family's namespace, e.g. "iec62443:cr-1.1". */
export type QualifiedRequirementId = `${RequirementNamespace}:${string}`;

export function qualifyRequirementId(family: StandardFamilyId, id: string): QualifiedRequirementId {
  return `${REQUIREMENT_NAMESPACES[family]}:${id}`;
}

/** The family and the unqualified id; undefined for an unknown namespace or an unqualified id. */
export function parseRequirementId(qualified: string): { family: StandardFamilyId; id: string } | undefined {
  const colon = qualified.indexOf(":");
  if (colon <= 0) return undefined;
  const namespace = qualified.slice(0, colon);
  const family = (Object.keys(REQUIREMENT_NAMESPACES) as StandardFamilyId[]).find((f) => REQUIREMENT_NAMESPACES[f] === namespace);
  return family ? { family, id: qualified.slice(colon + 1) } : undefined;
}

// ==================== EDITIONS ====================

export type EditionId = ComplianceEditionId;

/** CRA Annex I Part I: "1" or a letter of (2). */
export type CraEssentialRequirement =
  | "1" | "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l" | "m";

/**
 * One row of an edition. `G` is the edition's grouping — for IEC 62443-4-2
 * the foundational requirement (the SL-C vector is per group), for other
 * standards e.g. the provision group (model coverage plan §2.3).
 */
export interface EditionRow<G extends string = FoundationalRequirement, R extends string = RequirementId> {
  /** Row label as the standard numbers it, e.g. "CR 1.1 RE(1)", "EDR 3.10". */
  label: string;
  /** The group the row belongs to; one of the edition's `groups`. */
  group: G;
  /** Lowest SL-C at which the row is selected (x.y.4); null for void rows and standards without levels. */
  minSl: Exclude<SecurityLevel, 0> | null;
  /** Requirement ids the row consists of — all must be met. Empty only for void rows. */
  requirementIds: readonly R[];
  /** Void / "no component requirement" in this edition, with the reason. */
  void?: string;
  /**
   * The requirement text lets the component meet it directly or by
   * supporting measures (prAA) / integrated into a system (2019) — then a
   * supporting measure counts for SL-C (component) (D-14).
   */
  supportingMeasuresAllowed: boolean;
  /** 2019 device rows: the categories the row applies to; absent = every component. */
  deviceCategories?: readonly DeviceCategory[];
  /** prAA: CRA Annex I Part I requirements (Annex ZZ). */
  cra?: readonly CraEssentialRequirement[];
  /** prAA draft line number of the requirement heading. */
  sourceLine?: number;
  /**
   * The family whose statements the row shares, when it is not the
   * edition's (EN 50742 B: the IEC 62443-4-2 rows share with
   * `iec-62443-4-2`, K-6); absent = the edition's family.
   */
  family?: StandardFamilyId;
  /**
   * Shown and evaluated, but outside the met / open summary and the SL-C —
   * with the reason (EN 50742 B: the HDR / NDR / SAR variants of the
   * EDR-only rows of Table 4, O14).
   */
  recommended?: string;
}

export interface Edition<G extends string = FoundationalRequirement, R extends string = RequirementId> {
  id: EditionId;
  /** The standard the edition belongs to — statements are shared inside it (D-31). */
  family: StandardFamilyId;
  /** Shown in the report header. */
  title: string;
  /** True while the edition is a draft (prAA enquiry draft). */
  draft: boolean;
  /** Name of CCSC 2 in this edition. */
  ccsc2Label: string;
  /** The row groups in display order; every row's `group` is one of them. */
  groups: readonly G[];
  rows: readonly EditionRow<G, R>[];
  /**
   * The SL-T the standard fixes per foundational requirement — nothing to
   * enter (EN 50742 B, Table 4, B-F5); absent = the analyst's SL-T.
   */
  fixedSlTarget?: Readonly<Record<FoundationalRequirement, SecurityLevel>>;
}

/** An edition of any standard — what the evaluator, the tab and the report take. */
export type AnyEdition = Edition<string, AnyRequirementId>;
export type AnyEditionRow = EditionRow<string, AnyRequirementId>;
