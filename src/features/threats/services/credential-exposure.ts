// ==================== CREDENTIALS (0.22 item 8, D9) ====================
// What the threat matcher reads from the credential fields
// (update-key-credential-coverage.md §5, D9):
//
//   loginLockout      what the verifier does after failed logins (CR 1.11)
//   passwordStrength  the password rules (CR 1.7)
//
// Both are registered model fields, shown only where a guessable login / a
// password reaches the element — a question of the incoming flows. They are
// read through the predicate with the element's context in the analysis
// graph (MatchScope.visibility); without it a Process reads them as hidden.
//
// Explicit values only (D9, as D2 / D8): an unset field matches nothing.

import { modelField, readModelField, type ModelField, type VisibilityContext } from "shared/models/property-visibility";
import { elementContext } from "./update-key-exposure";

const LOGIN_LOCKOUT = modelField("loginLockout") as ModelField;
const PASSWORD_STRENGTH = modelField("passwordStrength") as ModelField;

/** The template context keys of this module — the matcher's MATCHED_CONTEXT_KEYS take them. */
export const CREDENTIAL_CONTEXT_KEYS = ["bruteForceExposed"] as const;

export interface CredentialFacts {
  /** loginLockout where shown. */
  loginLockout?: string;
  /** passwordStrength where shown. */
  passwordStrength?: string;
  /** Logins can be guessed without a limit: no lockout, or no password rules (TID-314). */
  bruteForceExposed: boolean;
}

const asString = (v: unknown): string | undefined => (typeof v === "string" && v !== "" && v !== "not_specified" ? v : undefined);

/** The credential fields of an element as the model shows them, and what follows from them. */
export function credentialFacts(
  elementType: string | undefined,
  props: Record<string, unknown> | null | undefined,
  visibility?: VisibilityContext,
): CredentialFacts {
  const context = elementContext(elementType, props, visibility);
  const loginLockout = asString(readModelField(LOGIN_LOCKOUT, context));
  const passwordStrength = asString(readModelField(PASSWORD_STRENGTH, context));
  return { loginLockout, passwordStrength, bruteForceExposed: loginLockout === "none" || passwordStrength === "none" };
}

/** A template's credential context against the element; true when it asks for none of the keys. */
export function matchesCredentialContext(
  ctx: { bruteForceExposed?: boolean },
  elementType: string | undefined,
  props: Record<string, unknown> | null | undefined,
  visibility?: VisibilityContext,
): boolean {
  if (ctx.bruteForceExposed !== true) return true;
  return credentialFacts(elementType, props, visibility).bruteForceExposed;
}
