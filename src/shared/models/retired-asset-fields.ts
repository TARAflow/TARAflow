// ==================== RETIRED ASSET FIELDS ====================
// Asset fields taken out of the model (design: model-field-purpose-and-
// rating-context-design.md). Older files may still carry them — on the
// asset record or in its `properties`, in the asset store and in the DFD's
// asset mirror. One list, read by the load (they are dropped before every
// other step, app/services/drop-retired-asset-fields.ts), by the commit
// diff (the previous state is read raw from git, so each drop shows once,
// features/audit/services/diff-service.ts) and by the audit register.
//
// 0.21 (roadmap §3.2 R-5, doc/design/InProgress/Release/field-retirement-
// 0-21-plan.md): the last batch before 1.0 (rule 4) — after it, a field
// carried in component snapshots is not retired before 2.0. From 0.21 on a
// text or enum value is kept as a line in the notes before it is dropped
// (RETIRED_FIELD_NOTE); plain booleans go without a line. The two element
// fields of 0.21 are in RETIRED_ELEMENT_FIELDS.
//
// Retire only with this list — never by deleting a field from the type
// alone: a field no code writes can still hold data in older files, and its
// silent disappearance would change a committed file without a diff line.

export const RETIRED_ASSET_FIELDS = [
  // 0.19 — a rating entered as a field (P5): the impact rating is the truth
  "protectionNeed",
  "criticality",
  // 0.19 — dead model fields: no input, no reader (§2.2 C). The live
  // physical hazard potential is on the hazard / safety annotation.
  "physicalHazardPotential",
  "businessImpact",
  "businessImpactCategory",
  "aggregatedCriticality",
  "strideDepth",
  // 0.19 — the legacy asset-tab strings (never written since the
  // canonical flat AssetProperties)
  "dataClassification",
  "retentionPeriod",
  "systemType",
  "backupInterval",
  "infrastructureType",
  "redundancy",
  "processType",
  "updateFrequency",
  "dependencies",
  "clearanceLevel",
  "trainingRequired",
  // 0.21 — D2: the asset's copies of the attack-surface context; the
  // context comes from the elements
  "exposure",
  "physicalAccessControl",
  "location",
  "portability",
  "serviceType",
  "role",
  // 0.21 — a safety function is a function asset with a `mitigates` edge
  // (safety-function-barrier-design.md S2)
  "isSafetyFunction",
  // 0.21 — marked "retire" in the field purpose register
  "domain",
  "environmentalHazard",
  "securityRelevant",
  "isProtectionTarget",
  "isUnique",
  "uniquenessRationale",
] as const;

export type RetiredAssetField = (typeof RETIRED_ASSET_FIELDS)[number];

/**
 * How a retired value is kept (0.21, R-5): `value` — a text or enum value
 * becomes a line in the notes; `task` — `true` becomes a task line. A field
 * not listed here (the fields of 0.19, the plain booleans of 0.21) is
 * dropped without a line.
 */
export const RETIRED_FIELD_NOTE: Readonly<Partial<Record<RetiredAssetField, "value" | "task">>> = {
  exposure: "value",
  physicalAccessControl: "value",
  location: "value",
  portability: "value",
  serviceType: "value",
  role: "value",
  isSafetyFunction: "task",
  domain: "value",
  environmentalHazard: "value",
  uniquenessRationale: "value",
};

/**
 * Element fields taken out of the model (0.21, plan RC-3): the property path
 * under `properties` of an element of `elementType`. A value with text is
 * kept as a line in the element's notes.
 */
export const RETIRED_ELEMENT_FIELDS = [
  // never built (phase 3 F-scoring), not in the form
  { elementType: "ExternalEntity", path: ["threatProfile"] },
  // model only, no form sets it
  { elementType: "Interface", path: ["implementedControls", "mechanismDetail"] },
] as const satisfies readonly { elementType: string; path: readonly string[] }[];

export type RetiredElementField = (typeof RETIRED_ELEMENT_FIELDS)[number];

const NOTE_PREFIX = "Retired in 0.21: ";

/** The task line of `isSafetyFunction: true` (S2: no edge is guessed). */
export const SAFETY_FUNCTION_TASK = `${NOTE_PREFIX}marked as safety function — link the hazard it mitigates (mitigates edge)`;

const hasText = (v: unknown): v is string | number => (typeof v === "string" && v.trim() !== "") || typeof v === "number";

/** A value as note text: text and numbers as they are, a list joined, an object as its set parts; undefined when there is no text. */
function noteText(value: unknown): string | undefined {
  if (hasText(value)) return String(value).trim();
  if (Array.isArray(value)) {
    const parts = value.map(noteText).filter((p): p is string => p !== undefined);
    return parts.length > 0 ? parts.join(", ") : undefined;
  }
  if (typeof value === "object" && value !== null) {
    const { rationale, ...rest } = value as Record<string, unknown>;
    const head = noteText(Object.values(rest));
    const why = noteText(rationale);
    return head && why ? `${head} — ${why}` : (head ?? why);
  }
  return undefined;
}

/** The note line of a retired asset field's value, or undefined (dropped without a line). */
export function retiredAssetNoteLine(field: RetiredAssetField, value: unknown): string | undefined {
  const kind = RETIRED_FIELD_NOTE[field];
  if (kind === "task") return value === true ? SAFETY_FUNCTION_TASK : undefined;
  if (kind !== "value") return undefined;
  const text = noteText(value);
  return text === undefined ? undefined : `${NOTE_PREFIX}${field} = ${text}`;
}

/** The note line of a retired element field's value, or undefined. */
export function retiredElementNoteLine(field: RetiredElementField, value: unknown): string | undefined {
  const text = noteText(value);
  return text === undefined ? undefined : `${NOTE_PREFIX}${field.path[field.path.length - 1]} = ${text}`;
}

/** `notes` with the lines appended after a blank line; `notes` itself when there are none. */
export function withNoteLines(notes: unknown, lines: readonly string[]): string | undefined {
  const before = typeof notes === "string" ? notes : undefined;
  if (lines.length === 0) return before;
  const block = lines.join("\n");
  return before && before.trim() !== "" ? `${before.replace(/\s+$/, "")}\n\n${block}` : block;
}
