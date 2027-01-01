// ==================== CREDENTIALS (0.22 item 8, D9) ====================
// What the threat matcher reads from the credential fields
// (update-key-credential-coverage.md §5, D9):
//
//   defaultCredentials       how the first authenticators come into being (CR 1.5)
//   authenticatorChangeable  whether they can be changed (CR 1.5)
//   loginLockout             what the verifier does after failed logins (CR 1.11)
//   passwordStrength         the password rules (CR 1.7)
//
// All are registered model fields, read through the predicate. The first two
// are shown wherever the element authenticates (the element alone says so);
// the lockout and the password rules only where a guessable login / a
// password reaches the element — a question of the incoming flows, read with
// the element's context in the analysis graph (MatchScope.visibility);
// without it a Process reads them as hidden.
//
// Explicit values only (D9, as D2 / D8): an unset field matches nothing.

import { modelField, readModelField, type ModelField, type VisibilityContext } from "shared/models/property-visibility";
import { elementContext } from "./update-key-exposure";

const DEFAULT_CREDENTIALS = modelField("defaultCredentials") as ModelField;
const AUTHENTICATOR_CHANGEABLE = modelField("authenticatorChangeable") as ModelField;
const LOGIN_LOCKOUT = modelField("loginLockout") as ModelField;
const PASSWORD_STRENGTH = modelField("passwordStrength") as ModelField;

/** The template context keys of this module — the matcher's MATCHED_CONTEXT_KEYS take them. */
export const CREDENTIAL_CONTEXT_KEYS = ["defaultCredentials", "authenticatorChangeable", "bruteForceExposed"] as const;

export interface CredentialFacts {
  /** defaultCredentials where shown. */
  defaultCredentials?: string;
  /** authenticatorChangeable where shown. */
  authenticatorChangeable?: string;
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
  return {
    defaultCredentials: asString(readModelField(DEFAULT_CREDENTIALS, context)),
    authenticatorChangeable: asString(readModelField(AUTHENTICATOR_CHANGEABLE, context)),
    loginLockout,
    passwordStrength,
    bruteForceExposed: loginLockout === "none" || passwordStrength === "none",
  };
}

/** A template's credential context against the element; true when it asks for none of the keys. */
export function matchesCredentialContext(
  ctx: { defaultCredentials?: string[]; authenticatorChangeable?: string[]; bruteForceExposed?: boolean },
  elementType: string | undefined,
  props: Record<string, unknown> | null | undefined,
  visibility?: VisibilityContext,
): boolean {
  const wantsDefault = !!ctx.defaultCredentials?.length;
  const wantsChangeable = !!ctx.authenticatorChangeable?.length;
  const wantsBruteForce = ctx.bruteForceExposed === true;
  if (!wantsDefault && !wantsChangeable && !wantsBruteForce) return true;
  const facts = credentialFacts(elementType, props, visibility);
  const has = (wanted: string[] | undefined, value: string | undefined) => !!value && wanted!.includes(value);
  if (wantsDefault && !has(ctx.defaultCredentials, facts.defaultCredentials)) return false;
  if (wantsChangeable && !has(ctx.authenticatorChangeable, facts.authenticatorChangeable)) return false;
  if (wantsBruteForce && !facts.bruteForceExposed) return false;
  return true;
}

/** A limit on failed logins (CR 1.11) — not "none". */
const LOGIN_LIMITS = ["delay", "timed_lockout", "admin_unlock"];
/** Password rules (CR 1.7) — not "none". */
const PASSWORD_RULES = ["fixed_rules", "configurable_policy"];

/**
 * The measures of gap S-004 the model shows implemented (D-29): a login
 * limit (M-S-LOCK-001), password rules (M-S-PWD-001) — read where shown,
 * with the flows when the caller has the context.
 */
export function credentialImplementedMarks(
  elementType: string,
  props: Record<string, unknown> | null,
  visibility?: VisibilityContext,
): { id: string; property: string; value: string }[] {
  const facts = credentialFacts(elementType, props, visibility);
  const marks: { id: string; property: string; value: string }[] = [];
  if (facts.loginLockout && LOGIN_LIMITS.includes(facts.loginLockout)) {
    marks.push({ id: "M-S-LOCK-001", property: LOGIN_LOCKOUT.property, value: facts.loginLockout });
  }
  if (facts.passwordStrength && PASSWORD_RULES.includes(facts.passwordStrength)) {
    marks.push({ id: "M-S-PWD-001", property: PASSWORD_STRENGTH.property, value: facts.passwordStrength });
  }
  return marks;
}
