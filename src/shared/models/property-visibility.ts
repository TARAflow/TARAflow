// shared/models/property-visibility.ts
//
// Model coverage fields and when they are shown (model-coverage-implementation-
// plan.md §3, CM-4). One registry entry per field; every consumer — the DFD
// form, the compliance evaluator, threat generation, the closed loop and the
// report — asks the same predicate (R-3), so "shown when" has one truth.
//
//   R-1  every field starts at "not_specified"; a yes/no field is three-valued
//        (not_specified / yes / no) — an unfinished model never looks better
//        than a complete one
//   R-2  nothing is written on load: unset stays unset
//   R-3  one predicate per field, here (pure, shared: the evaluator may not
//        import features/dfd)
//   R-4  a hidden field is ignored everywhere but kept in the file (K-7):
//        readers get it as unset (readModelField, withoutHiddenFields); when
//        the driver changes back, the value returns
//
// The fields of stage 1 (§4.2) join the registry with CM-5 … CM-7. The
// guard test src/tests/unit/shared/models/property-visibility.guard.test.ts
// checks that no consumer reads a registered field around the predicate.
// Labels, help texts and values: dfd.json, tabs.dfd.modelFields.<property>
// (R-7); "not specified" uses the common key.

// ==================== CONTEXT ====================

/** What a predicate sees of an element or a flow. */
export interface VisibilityElement {
  id: string;
  /** Element type; flows are "DataFlow". */
  type: string;
  properties?: Readonly<Record<string, unknown>>;
}

/** A flow at the element and the element at its other end. */
export interface VisibilityLink {
  flow: VisibilityElement;
  /** Absent when the other end is not in the model (dangling flow). */
  other?: VisibilityElement;
}

export interface VisibilityContext {
  element: VisibilityElement;
  /** Flows into the element (none for a flow). */
  incoming: readonly VisibilityLink[];
  /** Flows out of the element (none for a flow). */
  outgoing: readonly VisibilityLink[];
  /** For a flow: its source and target. */
  endpoints?: { from?: VisibilityElement; to?: VisibilityElement };
  /** Facts about the whole model (absent when the caller has none). */
  model?: VisibilityModel;
}

/** What a predicate knows about the model beyond the element's neighbours. */
export interface VisibilityModel {
  /** Some element of the model is a Multiprocess. */
  hasMultiprocess: boolean;
  /** The component under evaluation (Compliance tab), if one is chosen. */
  componentId?: string;
  /** Some data store holds user data: personal data, credentials, keys or configuration (EN 303 645 5.11-1). */
  storesUserData?: boolean;
  /** The project follows EN 50742 (A or B). */
  en50742?: boolean;
  /** Multiprocesses with a child page; the others are black boxes (D-30). Absent = none known. */
  decomposed?: ReadonlySet<string>;
}

/** Options for building the contexts of a whole model. */
export interface VisibilityOptions {
  /** The component under evaluation — its settings are asked on it (CM-6). */
  componentId?: string;
  /** Multiprocesses with a child page (leveled DFD); the others are black boxes. */
  decomposed?: ReadonlySet<string>;
  /** The project follows EN 50742 (A or B) — its tags (O18). */
  en50742?: boolean;
}

/** A flow as the DFD and the property view store it. */
export interface VisibilityFlowInput {
  id: string;
  from: string;
  to: string;
  properties?: Readonly<Record<string, unknown>>;
}

// ==================== REGISTRY ====================

export const NOT_SPECIFIED = "not_specified";

/** Sub-tab of the Security section an element form shows a field in (CM-5d). */
/**
 * Security sub-tab of a field. A black box's "inside" fields sit in the tab of
 * their topic (user 2026-11-06): process fields under robustness like on the
 * process, deletion under operation, the stored-data fields in "data" (a tab
 * only black boxes have).
 */
export type SecurityGroup =
  | "login"
  | "authorization"
  | "communication"
  | "robustness"
  | "sessions"
  | "operation"
  | "data";

export interface ModelField {
  /** Property key on the element (top level of `properties`). */
  property: string;
  /** Sub-tab of the form's Security section. */
  group: SecurityGroup;
  /** Element types that carry the field (R-6). */
  elementTypes: readonly string[];
  /** Values in display order; the first is "not_specified" (R-1). */
  values: readonly string[];
  /** Multi-select: the stored value is an array of `values` (without "not_specified"). */
  multiple?: boolean;
  /**
   * When the field is shown (R-3) — only asked for elements of `elementTypes`.
   * A driver that is itself a registered field is read with readModelField.
   */
  shownWhen: (context: VisibilityContext) => boolean;
  /**
   * The values that fit the element (without "not_specified"); absent = all.
   * A stored value outside them stays and is still listed by the form.
   */
  valuesFor?: (context: VisibilityContext) => readonly string[];
}

// ==================== CONDITIONS ====================
// Named facts about an element that drivers and evidence rules share
// (EvidenceTarget.when): one truth for "the element authenticates", "a
// password reaches it", … The settings they read are the ones the analyst
// makes before the new fields (user 2026-11-02: a field appears only where
// the earlier settings make it meaningful).

/** External-entity types that are humans (external-entity-type-registry). */
export const HUMAN_ENTITY_TYPES = ["user", "admin_user", "operator", "maintenance", "contractor", "device_owner"] as const;

const prop = (element: VisibilityElement | undefined, key: string): unknown => element?.properties?.[key];

/** Secure channels that run on certificates (F-7): TLS server / mutual, application level (e.g. OPC UA). */
const CERTIFICATE_CHANNELS = ["server", "mutual", "application"];

/**
 * The secure channels the element offers (`tlsTermination`, "none" left
 * out). One reading for every consumer (review of 46abd2bc): the `usesKeys`
 * condition, the DFD warning for a key renewal over a channel the element
 * does not offer, and the threat marks / matrix answer for a protected
 * renewal.
 */
export function offeredSecureChannels(element: VisibilityElement | undefined): string[] {
  return [prop(element, "tlsTermination")].flat().filter((v): v is string => typeof v === "string" && v !== "" && v !== "none");
}

const isHuman = (element: VisibilityElement | undefined): boolean =>
  element?.type === "ExternalEntity" && (HUMAN_ENTITY_TYPES as readonly unknown[]).includes(prop(element, "entityType"));

const links = (c: VisibilityContext): readonly VisibilityLink[] => [...c.incoming, ...c.outgoing];

/** Authenticators an attacker can guess online — what a lockout protects (CR 1.11). */
const GUESSABLE_AUTHENTICATION: readonly unknown[] = ["password", "pairing", "mfa", "biometric"];

/** A flow's endpoint authentication an attacker can guess online (password, pairing, MFA, biometrics). */
export const isGuessableAuthentication = (value: unknown): boolean => GUESSABLE_AUTHENTICATION.includes(value);

/** Flows into the element whose endpoint authentication is a password. */
const passwordFlows = (c: VisibilityContext): readonly VisibilityLink[] =>
  c.incoming.filter((l) => prop(l.flow, "endpointAuthentication") === "password");

/** The element states that it does not authenticate (an explicit "no" / "none"). */
export function deniesAuthentication(c: VisibilityContext): boolean {
  if (c.element.type === "Process") return prop(c.element, "authenticationRequired") === "no";
  if (c.element.type === "Multiprocess") return prop(c.element, "boundaryAuthentication") === "none";
  return false;
}

/** The Multiprocess authenticates with passwords at its boundary. */
const boundaryPassword = (c: VisibilityContext): boolean =>
  c.element.type === "Multiprocess" && prop(c.element, "boundaryAuthentication") === "password";

export const MODEL_CONDITIONS = {
  /** Process: authenticationRequired set and not "no"; Multiprocess: boundaryAuthentication set and not "none". */
  authenticates: (c: VisibilityContext): boolean => {
    const value =
      c.element.type === "Process"
        ? prop(c.element, "authenticationRequired")
        : c.element.type === "Multiprocess"
          ? prop(c.element, "boundaryAuthentication")
          : undefined;
    return !isUnset(value) && !deniesAuthentication(c);
  },
  /** A flow connects the element to a human external entity (D-24). */
  humanUsers: (c: VisibilityContext): boolean => links(c).some((l) => isHuman(l.other)),
  /** A password reaches the element: an incoming password flow, or a Multiprocess's boundary password; never where the element states it does not authenticate. */
  passwordInUse: (c: VisibilityContext): boolean =>
    !deniesAuthentication(c) && (boundaryPassword(c) || passwordFlows(c).length > 0),
  /** Humans log in with a password: a password flow from a human, or a boundary password with human users. */
  humanPasswordUse: (c: VisibilityContext): boolean =>
    !deniesAuthentication(c) &&
    (passwordFlows(c).some((l) => isHuman(l.other)) || (boundaryPassword(c) && links(c).some((l) => isHuman(l.other)))),
  /**
   * Logins with a guessable authenticator reach the element (CR 1.11): an
   * incoming flow with password, pairing, MFA or biometrics, or a
   * Multiprocess's boundary password / MFA; never where the element states it
   * does not authenticate. The element verifies them — it counts failed attempts.
   */
  guessableLogin: (c: VisibilityContext): boolean =>
    !deniesAuthentication(c) &&
    (c.incoming.some((l) => GUESSABLE_AUTHENTICATION.includes(prop(l.flow, "endpointAuthentication"))) ||
      (c.element.type === "Multiprocess" && ["password", "mfa"].includes(prop(c.element, "boundaryAuthentication") as string))),
  /** Permissions are granted by role (authorizationModel = rbac); never where the element states it does not authenticate. */
  roleBasedAuthorization: (c: VisibilityContext): boolean =>
    !deniesAuthentication(c) && prop(c.element, "authorizationModel") === "rbac",
  /**
   * The element stands for the component as a whole: every Multiprocess; a
   * Process when it is the component under evaluation or the model has no
   * Multiprocess (the component is drawn as processes). Settings of the whole
   * component (secure-by-default configuration, CR 7.6) are asked here — not
   * on every process inside a system.
   */
  componentLevel: (c: VisibilityContext): boolean =>
    c.element.type === "Multiprocess" ||
    (c.element.type === "Process" && (!c.model?.hasMultiprocess || c.model.componentId === c.element.id)),
  /** The element is updated: updateMechanism set and not "none" (CR 3.10). */
  updatable: (c: VisibilityContext): boolean => {
    const mechanism = prop(c.element, "updateMechanism");
    return !isUnset(mechanism) && mechanism !== "none";
  },
  /**
   * The element holds keys to renew: it terminates a secure channel, or it
   * or its peers authenticate by certificate (user 2026-11-06).
   */
  usesKeys: (c: VisibilityContext): boolean => {
    const channels = offeredSecureChannels(c.element);
    const certificate = (v: unknown) => v === "certificate" || v === "mtls" || v === "mutual_tls";
    return channels.length > 0 || certificate(prop(c.element, "boundaryAuthentication")) || certificate(prop(c.element, "authenticationRequired"));
  },
  /**
   * The element uses certificates (F-7, 0.22 item 7): it authenticates by
   * certificate / mTLS, or it terminates a TLS channel (server or mutual) or
   * an application-level secure channel (e.g. OPC UA, certificate-based).
   * VPN / IPsec, SSH and other methods may run on pre-shared or raw keys —
   * they hold keys (usesKeys), not necessarily certificates.
   */
  usesCertificates: (c: VisibilityContext): boolean => {
    const certificate = (v: unknown) => v === "certificate" || v === "mtls" || v === "mutual_tls";
    return (
      offeredSecureChannels(c.element).some((ch) => CERTIFICATE_CHANNELS.includes(ch)) ||
      certificate(prop(c.element, "boundaryAuthentication")) ||
      certificate(prop(c.element, "authenticationRequired"))
    );
  },
  /**
   * A trust boundary can be the EN 50742 safety zone: asked in EN 50742
   * projects — and wherever it is marked, so a mark stays visible (and can
   * be taken back) after the tag is removed.
   */
  safetyZoneAsked: (c: VisibilityContext): boolean =>
    c.element.type === "TrustBoundary" && (!!c.model?.en50742 || prop(c.element, "safetyZone") === "yes"),
  /** The data store holds audit logs (storedDataTypes contains audit_logs). */
  storesAuditRecords: (c: VisibilityContext): boolean => {
    const types = prop(c.element, "storedDataTypes");
    return c.element.type === "DataStore" && Array.isArray(types) && types.includes("audit_logs");
  },
  /** Updates are installed automatically (F-27 updateDelivery = automatic on an updatable element). */
  automaticUpdates: (c: VisibilityContext): boolean =>
    MODEL_CONDITIONS.updatable(c) && prop(c.element, "updateDelivery") === "automatic",
  /**
   * A Multiprocess without child page (D-30): it contains processes and data
   * the model does not show — e.g. a supplier's communication module whose
   * software stack is not known. Its "inside" fields summarise them (D-30c).
   */
  blackBox: (c: VisibilityContext): boolean => c.element.type === "Multiprocess" && !c.model?.decomposed?.has(c.element.id),
  /** Software processes or devices log in with a password: a password flow from a non-human source, or a boundary password with non-human external neighbours. */
  machinePasswordUse: (c: VisibilityContext): boolean =>
    !deniesAuthentication(c) &&
    (passwordFlows(c).some((l) => !!l.other && !isHuman(l.other)) ||
      (boundaryPassword(c) && links(c).some((l) => l.other?.type === "ExternalEntity" && !isHuman(l.other)))),
} as const;

export type ModelConditionId = keyof typeof MODEL_CONDITIONS;

export const MODEL_CONDITION_IDS = Object.keys(MODEL_CONDITIONS) as ModelConditionId[];

// ==================== FIELDS ====================
// Stage 1 (model-coverage-implementation-plan.md §4.2). Values as const
// arrays: element-properties.ts derives its types from them (one source).

/**
 * F-1 — how human users log in: an account per person, one login per role
 * (operator / maintenance / admin — usual in industrial devices) or one
 * shared login. CR 1.1 allows role- or group-based identification; CR 1.1
 * RE(1) asks for unique identification of every human user.
 */
export const USER_ACCOUNTS_VALUES = ["not_specified", "individual", "per_role", "shared"] as const;

/** F-2a — CR 1.7: password strength rules. */
export const PASSWORD_STRENGTH_VALUES = ["not_specified", "none", "fixed_rules", "configurable_policy"] as const;

/**
 * F-2b — CR 1.7 RE(1) / RE(2): which accounts have password lifetime limits
 * (2019 RE(1): lifetime and reuse for human users; RE(2): for all users;
 * prAA: RE(1) void, RE(2) software processes and devices).
 */
export const PASSWORD_LIFETIME_VALUES = ["not_specified", "none", "human_accounts", "machine_accounts", "all_accounts"] as const;

/**
 * F-3 — CR 1.5 items a / b: how the first authenticators come into being —
 * none pre-installed (set at commissioning), unique per device (random, not
 * derived from serial number or MAC), a default whose change is enforced at
 * first use, or one universal default for every device.
 */
export const DEFAULT_CREDENTIALS_VALUES = ["not_specified", "none_preinstalled", "unique_per_device", "change_enforced", "universal"] as const;

/**
 * F-5 (back, CM-8b) — CR 1.11: what the element that verifies the login does
 * after failed attempts — nothing, a delay / rate limit, a lock for a period,
 * a lock until an administrator unlocks. The verifier counts the attempts; a
 * port does not see logins (user 2026-11-02).
 */
export const LOGIN_LOCKOUT_VALUES = ["not_specified", "none", "delay", "timed_lockout", "admin_unlock"] as const;

/** F-3b — CR 1.5 item c: the authenticators can be changed / refreshed. */
export const AUTHENTICATOR_CHANGEABLE_VALUES = ["not_specified", "yes", "no"] as const;

/**
 * F-27 — prAA CR 3.10 RE(2): how updates reach the element — manual only,
 * notification of an available update, on request or scheduled, automatic.
 */
export const UPDATE_DELIVERY_VALUES = ["not_specified", "manual_only", "notification", "on_request_or_scheduled", "automatic"] as const;

/**
 * Update package confidentiality (user 2026-11-06): the signature proves origin
 * and integrity; encryption keeps the firmware and what it carries from being
 * read — per device type or per device.
 */
export const UPDATE_ENCRYPTION_VALUES = ["not_specified", "none", "per_type", "per_device"] as const;

/**
 * How the element's keys and certificates are renewed (user 2026-11-06; EN
 * 18031 CCK, IEC 62443-4-2 CR 1.8 / 4.3) — new keys must not travel in plain.
 */
export const KEY_RENEWAL_VALUES = [
  "not_specified",
  "not_possible",
  "encrypted_update",
  "secure_channel",
  "on_site",
  "plaintext",
] as const;

/**
 * F-7 (0.22 item 7, update-key-credential-coverage.md §4): who issues the
 * element's certificates. IEC 62443-4-2 CR 1.9 allows self-signed ones when
 * they are deployed to every peer that validates them (trust list).
 */
export const CERTIFICATE_ISSUER_VALUES = ["not_specified", "self_signed", "own_ca", "external_pki"] as const;

/**
 * F-7: whether a revoked certificate is recognised — a revocation list, an
 * online status check, or a short lifetime where revocation cannot be
 * checked (CR 1.9 names it as the compensation).
 */
export const CERTIFICATE_REVOCATION_VALUES = ["not_specified", "none", "crl", "ocsp", "short_lifetime"] as const;

/** F-27b — CRA Annex I (2)(c), EN 303 645 5.3-6: automatic updates on by default, can be switched off, postponed. */
export const UPDATE_DEFAULTS_VALUES = ["not_specified", "enabled_by_default", "user_can_disable", "user_can_postpone"] as const;

/** F-25a — CR 7.6 a): the component is configured to its secure-by-default network and security settings. */
export const SECURE_BY_DEFAULT_VALUES = ["not_specified", "yes", "no"] as const;

/** F-25b — CR 7.6 b) / RE(1): an interface to the deployed settings; machine-readable report. */
export const SECURITY_CONFIG_REPORTING_VALUES = ["not_specified", "none", "readable_interface", "machine_readable"] as const;

/**
 * F-22 — EN 303 645 5.11-1, CRA (m), prAA CR 7.9: how the user's data leaves
 * the component — not at all, by a delete function for the user, by a reset
 * to the supplier state, or both. Which store is wiped how stays with
 * DataStore.deletionMechanism (CR 4.2).
 */
export const USER_DATA_DELETION_VALUES = ["not_specified", "none", "by_user", "factory_reset", "both"] as const;

/**
 * EN 50742 (B-F6, O8, 0.20): how long the audit records a store holds are
 * kept — 8.5 (Approach B: CR 2.8 records ≥ 5 years) and 7.3.4 (Approach A:
 * the last intervention per type ≥ 5 years). Steps, not a number (user
 * 2026-11-20); only on stores that hold audit logs.
 */
/**
 * O18 (user 2026-11-21): a trust boundary marked as the safety zone — the
 * yellow, safety-related area of a machine (grey / yellow separation). A
 * mark, not a boundary type: the zone keeps its type (network, device …).
 */
export const SAFETY_ZONE_VALUES = ["not_specified", "yes", "no"] as const;

/** The trust boundaries marked as the EN 50742 safety zone. */
export function safetyZoneIds(elements: readonly VisibilityElement[]): string[] {
  return elements.filter((e) => e.type === "TrustBoundary" && prop(e, "safetyZone") === "yes").map((e) => e.id);
}

export const AUDIT_RECORD_RETENTION_VALUES = ["not_specified", "under_1_year", "1_to_5_years", "at_least_5_years", "unlimited"] as const;

/** Stored data types that count as user data (EN 303 645 5.11-1: personal data, user configuration, keys and passwords). */
const USER_DATA_TYPES: readonly unknown[] = ["pii", "credentials", "keys_certificates", "config"];

/** Update mechanisms that need physical access — they cannot fetch or install on their own. */
const LOCAL_UPDATE_MECHANISMS: readonly unknown[] = ["manual_local", "signed_local"];

/**
 * F-29 — CR 2.1 RE(2): with role-based authorization, whether an authorised
 * role can define and change which permissions a role has, or the roles are
 * fixed in the product.
 */
export const ROLE_MAPPING_VALUES = ["not_specified", "fixed_roles", "configurable"] as const;

// D-30c (user 2026-11-03): what a black-box Multiprocess contains, in the
// values of the Process / DataStore fields they stand for. A value is the
// weakest case over everything inside ("strict" = every contained process
// validates strictly; the classification of the most sensitive data).

export const INNER_INPUT_VALIDATION_VALUES = ["not_specified", "none", "basic", "strict", "schema"] as const;
export const INNER_ERROR_HANDLING_VALUES = ["not_specified", "silent", "verbose", "sanitized"] as const;
export const INNER_FAIL_SAFE_OUTPUT_STATE_VALUES = ["not_specified", "not_defined", "unpowered", "hold_last_value", "fixed_value", "dynamic"] as const;
export const INNER_ENCRYPTION_AT_REST_VALUES = ["not_specified", "none", "aes256", "tde", "kms", "custom"] as const;
export const INNER_DATA_CLASSIFICATION_VALUES = ["not_specified", "public", "internal", "confidential", "restricted", "secret"] as const;
export const INNER_INTEGRITY_PROTECTION_VALUES = ["not_specified", "none", "crc", "hash", "hmac", "signature", "custom"] as const;
export const INNER_DELETION_MECHANISM_VALUES = ["not_specified", "none", "overwrite", "factory_reset", "crypto_erase", "physical", "retention_period", "custom"] as const;

/**
 * Which black-box field stands for which property of a contained Process /
 * DataStore — the evaluator checks the black box with the Process /
 * DataStore rules through this map (D-30c).
 */
export const BLACK_BOX_FIELDS = {
  Process: {
    inputValidation: "innerInputValidation",
    errorHandling: "innerErrorHandling",
    failSafeOutputState: "innerFailSafeOutputState",
  },
  DataStore: {
    encryptionAtRest: "innerEncryptionAtRest",
    dataClassification: "innerDataClassification",
    integrityProtection: "innerIntegrityProtection",
    deletionMechanism: "innerDeletionMechanism",
  },
} as const;

const inside = (property: string, values: readonly string[], group: SecurityGroup): ModelField => ({
  property,
  group,
  elementTypes: ["Multiprocess"],
  values,
  shownWhen: MODEL_CONDITIONS.blackBox,
});

/** The registered fields; further stage-1 fields join with CM-5b … CM-7. */
export const MODEL_FIELDS: readonly ModelField[] = [
  {
    property: "userAccounts",
    group: "login",
    elementTypes: ["Process", "Multiprocess"],
    values: USER_ACCOUNTS_VALUES,
    // Accounts only mean something where the element authenticates human users.
    shownWhen: (c) => MODEL_CONDITIONS.authenticates(c) && MODEL_CONDITIONS.humanUsers(c),
  },
  {
    property: "passwordStrength",
    group: "login",
    elementTypes: ["Process", "Multiprocess"],
    values: PASSWORD_STRENGTH_VALUES,
    shownWhen: MODEL_CONDITIONS.passwordInUse,
  },
  {
    property: "passwordLifetime",
    group: "login",
    elementTypes: ["Process", "Multiprocess"],
    values: PASSWORD_LIFETIME_VALUES,
    shownWhen: MODEL_CONDITIONS.passwordInUse,
    // Only the kinds of accounts that log in with a password here; "all" only when both do.
    valuesFor: (c) => {
      const human = MODEL_CONDITIONS.humanPasswordUse(c);
      const machine = MODEL_CONDITIONS.machinePasswordUse(c);
      if (human && machine) return ["none", "human_accounts", "machine_accounts", "all_accounts"];
      if (human) return ["none", "human_accounts"];
      if (machine) return ["none", "machine_accounts"];
      return PASSWORD_LIFETIME_VALUES.slice(1);
    },
  },
  {
    property: "defaultCredentials",
    group: "login",
    elementTypes: ["Process", "Multiprocess"],
    values: DEFAULT_CREDENTIALS_VALUES,
    shownWhen: MODEL_CONDITIONS.authenticates,
  },
  {
    property: "authenticatorChangeable",
    group: "login",
    elementTypes: ["Process", "Multiprocess"],
    values: AUTHENTICATOR_CHANGEABLE_VALUES,
    shownWhen: MODEL_CONDITIONS.authenticates,
  },
  {
    property: "updateDelivery",
    group: "operation",
    elementTypes: ["Process", "Multiprocess"],
    values: UPDATE_DELIVERY_VALUES,
    shownWhen: MODEL_CONDITIONS.updatable,
    // A mechanism that needs physical access cannot fetch or install by itself.
    valuesFor: (c) =>
      LOCAL_UPDATE_MECHANISMS.includes(prop(c.element, "updateMechanism"))
        ? ["manual_only", "notification"]
        : UPDATE_DELIVERY_VALUES.slice(1),
  },
  {
    property: "updateEncryption",
    group: "operation",
    elementTypes: ["Process", "Multiprocess"],
    values: UPDATE_ENCRYPTION_VALUES,
    shownWhen: MODEL_CONDITIONS.updatable,
  },
  {
    property: "keyRenewal",
    group: "communication",
    elementTypes: ["Process", "Multiprocess"],
    values: KEY_RENEWAL_VALUES,
    shownWhen: MODEL_CONDITIONS.usesKeys,
  },
  {
    property: "certificateIssuer",
    group: "communication",
    elementTypes: ["Process", "Multiprocess"],
    values: CERTIFICATE_ISSUER_VALUES,
    shownWhen: MODEL_CONDITIONS.usesCertificates,
  },
  {
    property: "certificateRevocation",
    group: "communication",
    elementTypes: ["Process", "Multiprocess"],
    values: CERTIFICATE_REVOCATION_VALUES,
    shownWhen: MODEL_CONDITIONS.usesCertificates,
  },
  {
    property: "updateDefaults",
    group: "operation",
    elementTypes: ["Process", "Multiprocess"],
    values: UPDATE_DEFAULTS_VALUES,
    multiple: true,
    shownWhen: MODEL_CONDITIONS.automaticUpdates,
  },
  {
    property: "secureByDefault",
    group: "operation",
    elementTypes: ["Process", "Multiprocess"],
    values: SECURE_BY_DEFAULT_VALUES,
    shownWhen: MODEL_CONDITIONS.componentLevel,
  },
  {
    property: "securityConfigReporting",
    group: "operation",
    elementTypes: ["Process", "Multiprocess"],
    values: SECURITY_CONFIG_REPORTING_VALUES,
    shownWhen: MODEL_CONDITIONS.componentLevel,
  },
  {
    property: "userDataDeletion",
    group: "operation",
    elementTypes: ["Process", "Multiprocess"],
    values: USER_DATA_DELETION_VALUES,
    shownWhen: MODEL_CONDITIONS.componentLevel,
    // A delete function for the user only where user data is stored.
    valuesFor: (c) => (c.model?.storesUserData ? USER_DATA_DELETION_VALUES.slice(1) : ["none", "factory_reset"]),
  },
  {
    property: "loginLockout",
    group: "login",
    elementTypes: ["Process", "Multiprocess"],
    values: LOGIN_LOCKOUT_VALUES,
    shownWhen: MODEL_CONDITIONS.guessableLogin,
  },
  {
    property: "roleMapping",
    group: "authorization",
    elementTypes: ["Process", "Multiprocess"],
    values: ROLE_MAPPING_VALUES,
    shownWhen: MODEL_CONDITIONS.roleBasedAuthorization,
  },
  {
    property: "safetyZone",
    group: "communication",
    elementTypes: ["TrustBoundary"],
    values: SAFETY_ZONE_VALUES,
    shownWhen: MODEL_CONDITIONS.safetyZoneAsked,
  },
  {
    property: "auditRecordRetention",
    group: "data",
    elementTypes: ["DataStore"],
    values: AUDIT_RECORD_RETENTION_VALUES,
    shownWhen: MODEL_CONDITIONS.storesAuditRecords,
  },
  inside("innerInputValidation", INNER_INPUT_VALIDATION_VALUES, "robustness"),
  inside("innerErrorHandling", INNER_ERROR_HANDLING_VALUES, "robustness"),
  inside("innerFailSafeOutputState", INNER_FAIL_SAFE_OUTPUT_STATE_VALUES, "robustness"),
  inside("innerDataClassification", INNER_DATA_CLASSIFICATION_VALUES, "data"),
  inside("innerEncryptionAtRest", INNER_ENCRYPTION_AT_REST_VALUES, "data"),
  inside("innerIntegrityProtection", INNER_INTEGRITY_PROTECTION_VALUES, "data"),
  inside("innerDeletionMechanism", INNER_DELETION_MECHANISM_VALUES, "operation"),
];

export function modelField(property: string, fields: readonly ModelField[] = MODEL_FIELDS): ModelField | undefined {
  return fields.find((f) => f.property === property);
}

// ==================== PREDICATES ====================

/** Unset: absent, empty, "not_specified" or an empty selection (R-1). */
export function isUnset(value: unknown): boolean {
  return value === undefined || value === null || value === "" || value === NOT_SPECIFIED || (Array.isArray(value) && value.length === 0);
}

/** The field belongs to the element's type and its driver shows it. */
export function isFieldShown(field: ModelField, context: VisibilityContext): boolean {
  return field.elementTypes.includes(context.element.type) && field.shownWhen(context);
}

/** The value every consumer reads (R-4): unset while the field is hidden. */
export function readModelField(field: ModelField, context: VisibilityContext): unknown {
  return isFieldShown(field, context) ? context.element.properties?.[field.property] : undefined;
}

// ==================== WHOLE MODEL ====================

/** Context per element and flow id, for consumers that see the whole model. */
export function visibilityContexts(
  elements: readonly VisibilityElement[],
  flows: readonly VisibilityFlowInput[],
  options: VisibilityOptions = {},
): (id: string) => VisibilityContext | undefined {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const model: VisibilityModel = {
    hasMultiprocess: elements.some((e) => e.type === "Multiprocess"),
    storesUserData: elements.some(
      (e) => e.type === "DataStore" && [prop(e, "storedDataTypes")].flat().some((t) => USER_DATA_TYPES.includes(t)),
    ),
    ...(options.componentId ? { componentId: options.componentId } : {}),
    ...(options.decomposed ? { decomposed: options.decomposed } : {}),
    ...(options.en50742 ? { en50742: true } : {}),
  };
  const flowElement = (f: VisibilityFlowInput): VisibilityElement => ({ id: f.id, type: "DataFlow", properties: f.properties });
  const incoming = new Map<string, VisibilityLink[]>();
  const outgoing = new Map<string, VisibilityLink[]>();
  const push = (map: Map<string, VisibilityLink[]>, id: string, link: VisibilityLink) => {
    if (!map.has(id)) map.set(id, []);
    map.get(id)!.push(link);
  };
  const flowsById = new Map<string, VisibilityFlowInput>();
  for (const f of flows) {
    flowsById.set(f.id, f);
    push(incoming, f.to, { flow: flowElement(f), other: byId.get(f.from) });
    push(outgoing, f.from, { flow: flowElement(f), other: byId.get(f.to) });
  }
  return (id) => {
    const element = byId.get(id);
    if (element) return { element, incoming: incoming.get(id) ?? [], outgoing: outgoing.get(id) ?? [], model };
    const flow = flowsById.get(id);
    if (!flow) return undefined;
    return { element: flowElement(flow), incoming: [], outgoing: [], endpoints: { from: byId.get(flow.from), to: byId.get(flow.to) }, model };
  };
}

/** A graph as the threat generation holds it (`DFDGraphReference`): elements and flows by id. */
export interface VisibilityGraph {
  elementsById: ReadonlyMap<string, VisibilityElement>;
  connectionsById: ReadonlyMap<string, VisibilityFlowInput>;
}

const GRAPH_CONTEXTS = new WeakMap<VisibilityGraph, (id: string) => VisibilityContext | undefined>();

/**
 * The contexts of the analysis graph the threat generation works on (D9,
 * update-key-credential-coverage.md §7) — the same builder as the DFD form
 * and the matrix (`visibilityContexts`), fed with the graph's elements and
 * flows: on a leveled DFD the leaves, a flow at its resolved endpoints (a
 * flow drawn to a decomposed multiprocess on Top reaches the process inside,
 * as in the matrix). Cached per graph. Model facts the graph does not hold —
 * the component under evaluation, the decomposed multiprocesses, EN 50742 —
 * are absent: no field the threat matcher reads depends on them.
 */
export function graphVisibilityContexts(graph: VisibilityGraph): (id: string) => VisibilityContext | undefined {
  let contextOf = GRAPH_CONTEXTS.get(graph);
  if (!contextOf) {
    contextOf = visibilityContexts([...graph.elementsById.values()], [...graph.connectionsById.values()]);
    GRAPH_CONTEXTS.set(graph, contextOf);
  }
  return contextOf;
}

/** Properties without the registered fields that are hidden; the same object when none is. */
function maskProperties(
  context: VisibilityContext,
  fields: readonly ModelField[],
): Readonly<Record<string, unknown>> | undefined {
  const properties = context.element.properties;
  if (!properties) return properties;
  const hidden = fields.filter((f) => f.property in properties && !isUnset(properties[f.property]) && !isFieldShown(f, context));
  if (hidden.length === 0) return properties;
  const masked: Record<string, unknown> = { ...properties };
  for (const f of hidden) delete masked[f.property];
  return masked;
}

/**
 * The model as every reader should see it (R-4): registered fields that are
 * hidden are removed from the copies; the stored model is not touched.
 * Elements and flows without a hidden field are returned as they are.
 */
export function withoutHiddenFields<E extends VisibilityElement, F extends VisibilityFlowInput>(
  elements: readonly E[],
  flows: readonly F[],
  fields: readonly ModelField[] = MODEL_FIELDS,
  options: VisibilityOptions = {},
): { elements: E[]; flows: F[] } {
  if (fields.length === 0) return { elements: [...elements], flows: [...flows] };
  const contextOf = visibilityContexts(elements, flows, options);
  const mask = <T extends { id: string; properties?: Readonly<Record<string, unknown>> }>(item: T): T => {
    const context = contextOf(item.id);
    if (!context) return item;
    const properties = maskProperties(context, fields);
    return properties === item.properties ? item : { ...item, properties };
  };
  return { elements: elements.map(mask), flows: flows.map(mask) };
}
