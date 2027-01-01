// ==================== UPDATE AND KEY RENEWAL (0.22 item 6) ====================
// What the threat matcher and the implemented-controls mapper read from the
// two stage-2 fields (update-key-credential-coverage.md §3.1):
//
//   updateEncryption  how an update package is protected (none / per type / per device)
//   keyRenewal        how the element's keys and certificates are renewed
//   updateDelivery    how an update reaches the element (item 8: automatic
//                     installation, gap D-002, EMB3D TID-217)
//
// All three are registered model fields: read through the predicate (R-3 / R-4),
// so a value left on an element where the field is hidden says nothing. Their
// conditions (`updatable`, `usesKeys`) read the element alone — the context
// holds the element only (guard: update-key-exposure.test.ts).
//
// With the element's context in the analysis graph (MatchScope.visibility,
// D9) the fields are read as the matrix reads them; without it, as the
// element alone shows them — the same for these three fields, whose
// conditions read the element only.
//
// Explicit values only (D2, R-2): an unset field matches no template and
// marks no measure.

import {
  modelField,
  offeredSecureChannels,
  readModelField,
  type ModelField,
  type VisibilityContext,
} from "shared/models/property-visibility";

const UPDATE_ENCRYPTION = modelField("updateEncryption") as ModelField;
const KEY_RENEWAL = modelField("keyRenewal") as ModelField;
const UPDATE_DELIVERY = modelField("updateDelivery") as ModelField;

/** The template context keys of this module — the matcher's MATCHED_CONTEXT_KEYS take them. */
export const UPDATE_KEY_CONTEXT_KEYS = ["updateEncryption", "keyRenewalExposed", "updateDelivery"] as const;

/** Encrypted update packages (per type or per device). */
const ENCRYPTED = ["per_type", "per_device"];

export interface UpdateKeyFacts {
  /** updateEncryption where shown. */
  updateEncryption?: string;
  /** keyRenewal where shown. */
  keyRenewal?: string;
  /** updateDelivery where shown (an updated element). */
  updateDelivery?: string;
  /** Renewal exposes the keys (gap I-009): in plain, or in an update that is explicitly not encrypted (D3). */
  renewalExposesKeys: boolean;
  /** The update package is encrypted (M-I-UPD-001 implemented). */
  updateEncrypted: boolean;
  /**
   * Renewal keeps the keys protected (M-I-KEY-001 implemented; the same rule
   * answers CR 1.8 in step 4): on site; over a secure channel the element
   * offers (none offered = the DFD warning, not protected); in an encrypted
   * update.
   */
  renewalProtected: boolean;
}

/**
 * The context a field is read in: the element's context in the analysis
 * graph when the caller has it (D9), with the properties the caller matches
 * — else the element alone.
 */
export function elementContext(
  elementType: string | undefined,
  props: Record<string, unknown> | null | undefined,
  visibility?: VisibilityContext,
): VisibilityContext {
  const element = { id: visibility?.element.id ?? "", type: elementType ?? visibility?.element.type ?? "", properties: props ?? {} };
  return visibility ? { ...visibility, element } : { element, incoming: [], outgoing: [] };
}

const asString = (v: unknown): string | undefined => (typeof v === "string" && v !== "" && v !== "not_specified" ? v : undefined);

/** The two fields of an element as the model shows them, and what follows from them. */
export function updateKeyFacts(
  elementType: string | undefined,
  props: Record<string, unknown> | null | undefined,
  visibility?: VisibilityContext,
): UpdateKeyFacts {
  const context = elementContext(elementType, props, visibility);
  const updateEncryption = asString(readModelField(UPDATE_ENCRYPTION, context));
  const keyRenewal = asString(readModelField(KEY_RENEWAL, context));
  const updateDelivery = asString(readModelField(UPDATE_DELIVERY, context));
  const updateEncrypted = !!updateEncryption && ENCRYPTED.includes(updateEncryption);
  return {
    updateEncryption,
    keyRenewal,
    updateDelivery,
    renewalExposesKeys: keyRenewal === "plaintext" || (keyRenewal === "encrypted_update" && updateEncryption === "none"),
    updateEncrypted,
    renewalProtected:
      keyRenewal === "on_site" ||
      (keyRenewal === "secure_channel" && offeredSecureChannels(context.element).length > 0) ||
      (keyRenewal === "encrypted_update" && updateEncrypted),
  };
}

/** A template's update / key context against the element; true when it asks for none of the keys. */
export function matchesUpdateKeyContext(
  ctx: { updateEncryption?: string[]; keyRenewalExposed?: boolean; updateDelivery?: string[] },
  elementType: string | undefined,
  props: Record<string, unknown> | null | undefined,
  visibility?: VisibilityContext,
): boolean {
  const wantsEncryption = !!ctx.updateEncryption?.length;
  const wantsExposure = ctx.keyRenewalExposed === true;
  const wantsDelivery = !!ctx.updateDelivery?.length;
  if (!wantsEncryption && !wantsExposure && !wantsDelivery) return true;
  const facts = updateKeyFacts(elementType, props, visibility);
  if (wantsEncryption && !(facts.updateEncryption && ctx.updateEncryption!.includes(facts.updateEncryption))) return false;
  if (wantsExposure && !facts.renewalExposesKeys) return false;
  if (wantsDelivery && !(facts.updateDelivery && ctx.updateDelivery!.includes(facts.updateDelivery))) return false;
  return true;
}

/** The measures the two fields mark implemented, for the I slot (D-29). */
export function updateKeyImplementedMarks(
  elementType: string,
  props: Record<string, unknown> | null,
): { id: string; property: string; value: string }[] {
  const facts = updateKeyFacts(elementType, props);
  const marks: { id: string; property: string; value: string }[] = [];
  if (facts.updateEncrypted) marks.push({ id: "M-I-UPD-001", property: UPDATE_ENCRYPTION.property, value: facts.updateEncryption! });
  if (facts.renewalProtected) marks.push({ id: "M-I-KEY-001", property: KEY_RENEWAL.property, value: facts.keyRenewal! });
  return marks;
}
