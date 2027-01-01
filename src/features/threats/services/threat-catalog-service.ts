// ==================== THREAT CATALOG SERVICE ====================
// Loads the four language-neutral catalog files and provides:
//   - Localized text via i18next (no isGerman, no locale === 'de')
//   - Context filtering by ProjectSettings (wired; activated in Step 4)
//   - Mitigation / verification ref resolution (MitigationDraft[] / VerificationDraft[])

import i18n from "i18next";
import type { ThreatFurtherCause, ThreatTemplateRef, ThreatTextLanguage } from "../models/threat-types";
import type { AttackVector, DismissedMarker, ProjectTags, StrideCategory } from "shared";
import type {
  ElementTemplate,
  InteractionTemplate,
  MitigationEntry,
  ProjectMitigation,
  VerificationEntry,
  MitigationDraft,
  VerificationDraft,
  TemplateContext,
  ThreatProjectData,
} from "../models/threat-types";

import {
  ALL_ELEMENT_TEMPLATES as CATALOG_EL,
  ALL_INTERACTION_TEMPLATES as CATALOG_INT,
} from "./catalog/threats/index";

import mitigationsSpoofingData from "./catalog/mitigations/mitigations-spoofing.json";
import mitigationsTamperingData from "./catalog/mitigations/mitigations-tampering.json";
import mitigationsRepudiationData from "./catalog/mitigations/mitigations-repudiation.json";
import mitigationsInformationData from "./catalog/mitigations/mitigations-information.json";
import mitigationsDenialData from "./catalog/mitigations/mitigations-denial.json";
import mitigationsElevationData from "./catalog/mitigations/mitigations-elevation.json";
import mitigationsInterfaceData from "./catalog/mitigations/mitigations-interface.json";
import mitigationsChipBoundaryData from "./catalog/mitigations/mitigations-chipboundary.json";
import mitigationsTransducerData from "./catalog/mitigations/mitigations-transducer.json";
import mitigationsPhysicalBoundaryData from "./catalog/mitigations/mitigations-physicalboundary.json";
import verificationsSpoofingData from "./catalog/verifications/verifications-spoofing.json";
import verificationsTamperingData from "./catalog/verifications/verifications-tampering.json";
import verificationsRepudiationData from "./catalog/verifications/verifications-repudiation.json";
import verificationsInformationData from "./catalog/verifications/verifications-information.json";
import verificationsDenialData from "./catalog/verifications/verifications-denial.json";
import verificationsElevationData from "./catalog/verifications/verifications-elevation.json";
import verificationsInterfaceData from "./catalog/verifications/verifications-interface.json";
import verificationsChipBoundaryData from "./catalog/verifications/verifications-chipboundary.json";
import verificationsTransducerData from "./catalog/verifications/verifications-transducer.json";
import verificationsPhysicalBoundaryData from "./catalog/verifications/verifications-physicalboundary.json";
import { getMitigationCatalogVersion, registeredProjectMitigations } from "shared/services/project-mitigation-registry";
import type { VisibilityContext } from "shared/models/property-visibility";
import { UPDATE_KEY_CONTEXT_KEYS, matchesUpdateKeyContext } from "./update-key-exposure";
import { CREDENTIAL_CONTEXT_KEYS, matchesCredentialContext } from "./credential-exposure";

// ==================== CATALOG SINGLETONS ====================

const ALL_ELEMENT_TEMPLATES: ElementTemplate[] = [...CATALOG_EL];
 
const ALL_INTERACTION_TEMPLATES: InteractionTemplate[] = [...CATALOG_INT];

const ALL_MITIGATIONS: MitigationEntry[] = [
  ...((mitigationsSpoofingData as any).mitigations ?? []),
  ...((mitigationsTamperingData as any).mitigations ?? []),
  ...((mitigationsRepudiationData as any).mitigations ?? []),
  ...((mitigationsInformationData as any).mitigations ?? []),
  ...((mitigationsDenialData as any).mitigations ?? []),
  ...((mitigationsElevationData as any).mitigations ?? []),
  ...((mitigationsInterfaceData as any).mitigations ?? []),
  ...((mitigationsChipBoundaryData as any).mitigations ?? []),
  ...((mitigationsTransducerData as any).mitigations ?? []),
  ...((mitigationsPhysicalBoundaryData as any).mitigations ?? []),
];

const ALL_VERIFICATIONS: VerificationEntry[] = [
  ...((verificationsSpoofingData as any).verifications ?? []),
  ...((verificationsTamperingData as any).verifications ?? []),
  ...((verificationsRepudiationData as any).verifications ?? []),
  ...((verificationsInformationData as any).verifications ?? []),
  ...((verificationsDenialData as any).verifications ?? []),
  ...((verificationsElevationData as any).verifications ?? []),
  ...((verificationsInterfaceData as any).verifications ?? []),
  ...((verificationsChipBoundaryData as any).verifications ?? []),
  ...((verificationsTransducerData as any).verifications ?? []),
  ...((verificationsPhysicalBoundaryData as any).verifications ?? []),
];

// ==================== CONTEXT FILTERING ====================

/**
 * Returns true when a template's context matches the project and/or element.
 *
 * Matching rules:
 *   systemClass  → element-level (elementProps.systemClass)
 *   chipType     → element-level (elementProps.chipType)
 *   regulation   → project-level (project.info.tags.regulation)
 *   platform     → project-level (project.info.tags.platform) — deprecated fallback
 *   domain       → project-level (project.info.tags.domain) — deprecated fallback
 *
 * AND logic across keys, OR logic within a key.
 * Missing or empty array = universal (always matches).
 */
/**
 * The context keys matchesContext reads (FX-7) — a catalog key outside this
 * list would be silently ignored; the guard test checks every catalog entry.
 */
export const MATCHED_CONTEXT_KEYS = [
  "systemClass", "chipType", "technology", "protocol", "entityType", "interfaceType", "regulation", "platform", "domain",
  "boundaryType", "serviceAccessPolicy", "physicalMobility", "accessibility", "monitoringType", "debugInterfaceAccessible", "debugInterfaceLocked",
  "removableMediaAccessible", "failSafeOutputState", "processSemantic", "accountManagement", "updateMechanism",
  "authenticatorStorage", "backupMechanism", "cryptoStandard", "location", "redundancy",
  "safetyFunction", "accessMode", "storeAccessModel", "physicalPathProtection", "encryptionInTransit",
  // transducer context (transducer design §4.1, §4.2 — phase 1)
  "stimulusDomain", "transductionPrinciple", "secondaryChannel", "actuatorClass", "signalAuthentication",
  "plausibilityCheck", "sensorRedundancy", "lossDetection", "commandAuthentication", "safeState",
  "feedbackVerification", "hardwareInterlock", "elementType", "edge", "peer",
  // update and key renewal (0.22 item 6), read through the predicate
  ...UPDATE_KEY_CONTEXT_KEYS,
  // credentials (0.22 item 8, D9), read through the predicate with the flows
  ...CREDENTIAL_CONTEXT_KEYS,
] as const;

// ==================== SCOPED CONTEXT (transducer design §4.1, §4.2) ====================

/** How a context key reads a property: identity (must be set) or a control with its weak value (FX-7). */
interface KeySpec {
  property: string;
  /** Control key: an unset property counts as this value (an assumption). */
  weak?: string;
}

/** Transducer keys, matched against the element itself (flat) or the peer. */
export const TRANSDUCER_CONTEXT_KEYS: Readonly<Record<string, KeySpec>> = {
  stimulusDomain: { property: "stimulusDomain" },
  transductionPrinciple: { property: "transductionPrinciple" },
  secondaryChannel: { property: "secondaryChannelCapabilities" },
  actuatorClass: { property: "actuatorClass" },
  signalAuthentication: { property: "signalAuthentication", weak: "none" },
  plausibilityCheck: { property: "plausibilityCheck", weak: "none" },
  sensorRedundancy: { property: "redundancy", weak: "none" },
  lossDetection: { property: "lossDetection", weak: "none" },
  commandAuthentication: { property: "commandAuthentication", weak: "none" },
  safeState: { property: "safeState", weak: "none_defined" },
  feedbackVerification: { property: "feedbackVerification", weak: "none" },
  hardwareInterlock: { property: "hardwareInterlock", weak: "none" },
};

/** Keys of the `edge` scope — the flow; the flow keys keep their flat semantics. */
export const EDGE_CONTEXT_KEYS: Readonly<Record<string, KeySpec>> = {
  medium: { property: "medium" },
  couplingMode: { property: "couplingMode", weak: "passive_stimulus" },
  injectability: { property: "injectability", weak: "feasible" },
  controllability: { property: "controllability", weak: "uncontrolled" },
  messageType: { property: "messageType" },
  location: { property: "location" },
  redundancy: { property: "redundancy", weak: "none" },
  protocol: { property: "protocol" },
  safetyFunction: { property: "safetyFunction" },
  accessMode: { property: "accessMode", weak: "read_write" },
  encryptionInTransit: { property: "encryptionInTransit", weak: "none" },
  physicalPathProtection: { property: "physicalPathProtection", weak: "none" },
};

/** Keys of the `peer` scope — the other end: its type and the transducer keys. */
export const PEER_CONTEXT_KEYS: readonly string[] = ["elementType", ...Object.keys(TRANSDUCER_CONTEXT_KEYS)];

/**
 * What a match can see besides the element's own properties (§4.2): the
 * element's type, the flow (`edge`) and the other end (`peer`). Absent scope
 * parts make a template that asks for them not match — a fact the matcher
 * does not have is never assumed.
 */
export interface MatchScope {
  elementType?: string;
  /**
   * A data flow whose ends are in different physical boundaries (R-4): it
   * leaves an enclosure, so its path is physically reachable. With `location`
   * unset the flow takes the medium its protocol implies
   * (`assumedCrossingLocation`) — an assumption (FX-7), ranked below a fact;
   * a set location is the analyst's fact and wins.
   */
  crossesPhysicalBoundary?: boolean;
  /**
   * Derived safety context (barrier design §4a, FR-S11): the element is
   * linked to a safety function or an asset serving one. A template asking
   * for `safetyFunction` matches it while the flow's own `safetyFunction` is
   * unset — an assumption (FX-7), ranked below a fact; a hand-set value wins
   * in both directions, "none" included (S11 (a)).
   */
  safetyContext?: boolean;
  /**
   * D7: the slot exists only because an explicitly set gap took it back from
   * functional_block / airGapped (`gapReclaimableSkips`). Only gap templates
   * matched by facts compete for it — no general, systemClass or technology
   * template and no assumed gap, nor their measures; among them D1 holds.
   */
  reclaimedGapSlot?: boolean;
  /**
   * D9: the element's visibility context in the analysis graph
   * (`graphVisibilityContexts`, set by `elementMatchScope` on a Process /
   * Multiprocess). Registered fields whose visibility depends on the flows
   * (the login lockout, the password rules) are read with it; without it a
   * field reads as the element alone shows it.
   */
  visibility?: VisibilityContext;
  edge?: Record<string, unknown> | null;
  peer?: { elementType?: string; props: Record<string, unknown> | null } | null;
}

/** The medium a flow out of an enclosure is assumed to take when its location is unset (R-4). */
export const CROSSING_LOCATION = "field_cable";

/**
 * Protocols without a transport medium — operator input, an in-process call:
 * no routing, so no medium to assume (mirror of the DFD's
 * NO_TRANSPORT_MEDIUM_PROTOCOLS; guard test physical-boundary-crossing).
 */
export const CROSSING_NO_MEDIUM_PROTOCOLS: readonly string[] = ["in_process_call", "human_input"];
/** Radio protocols (the DFD's protocol group "wireless"; same guard test). */
export const CROSSING_WIRELESS_PROTOCOLS: readonly string[] = ["wireless_hart", "isa100", "zigbee", "bluetooth"];

/**
 * R-4, refined (review of patch 36): the medium a flow out of an enclosure
 * is assumed to take while its location is unset — from its protocol, still
 * the worst case (FX-7) but for the right medium: no medium for operator
 * input / in-process calls, local wireless for a radio protocol, a field
 * cable otherwise (also when the protocol is unset).
 */
export function assumedCrossingLocation(protocol: unknown): string | undefined {
  if (typeof protocol === "string" && CROSSING_NO_MEDIUM_PROTOCOLS.includes(protocol)) return undefined;
  if (typeof protocol === "string" && CROSSING_WIRELESS_PROTOCOLS.includes(protocol)) return "wireless_local";
  return CROSSING_LOCATION;
}

const UNSET = (v: unknown) => v === undefined || v === null || v === "" || v === "not_specified";

/** The listed keys of `ctx` against `props`; `assume` counts each weak value taken for an unset property. */
function matchKeys(
  ctx: Readonly<Record<string, unknown>>,
  specs: Readonly<Record<string, KeySpec>>,
  props: Record<string, unknown> | null | undefined,
  assume: () => void,
): boolean {
  for (const [key, spec] of Object.entries(specs)) {
    const wanted = ctx[key];
    if (!Array.isArray(wanted) || wanted.length === 0) continue;
    const value = props?.[spec.property];
    if (UNSET(value) || (Array.isArray(value) && value.length === 0)) {
      if (spec.weak === undefined || !wanted.includes(spec.weak)) return false;
      assume();
      continue;
    }
    if (![value].flat().some((v) => wanted.includes(v as string))) return false;
  }
  return true;
}

/** Number of constraints in a scope object (edge / peer) — for the specificity. */
const scopeSize = (o: unknown) =>
  o && typeof o === "object" ? Object.values(o).filter((v) => Array.isArray(v) && v.length > 0).length : 0;

export function matchesContext(
  templateCtx: TemplateContext,
  project: ThreatProjectData,
  elementProps: Record<string, unknown> | null = null,
  scope?: MatchScope,
): boolean {
  return contextMatch(templateCtx, project, elementProps, scope).matches;
}

/**
 * The match and how many of its constraints rest on an assumed weak value
 * (FX-7): a template matched by facts is more specific than one matched by
 * an assumption about an unset property — it is chosen first.
 */
export function contextMatch(
  templateCtx: TemplateContext,
  project: ThreatProjectData,
  elementProps: Record<string, unknown> | null = null,
  scope?: MatchScope,
): { matches: boolean; assumed: number } {
  let assumed = 0;
  const no = { matches: false, assumed: 0 };
  const {
    systemClass,
    chipType,
    technology,
    protocol,
    entityType,
    interfaceType,
    regulation,
    platform,
    domain,
    boundaryType,
    serviceAccessPolicy,
    physicalMobility,
    accessibility,
    monitoringType,
    debugInterfaceAccessible,
    debugInterfaceLocked,
    removableMediaAccessible,
    failSafeOutputState,
    processSemantic,
    accountManagement,
    updateMechanism,
    authenticatorStorage,
    backupMechanism,
    cryptoStandard,
    location,
    redundancy,
    safetyFunction,
    accessMode,
    storeAccessModel,
    physicalPathProtection,
    encryptionInTransit,
  } = templateCtx;
  /**
   * FX-7: a key that names a missing or weak control matches an UNSET
   * property as that weak value — an unfinished model never looks safer than
   * a complete one (unset = unknown). Keys that say what an element IS
   * (systemClass, protocol, …) still need the value.
   */
  const weak = (wanted: string[], property: string, weakValue: string): boolean => {
    const value = elementProps?.[property];
    const unset = value === undefined || value === null || value === "" || value === "not_specified";
    const entries = (unset ? [weakValue] : [value].flat()) as string[];
    const hit = entries.some((v) => wanted.includes(v));
    if (hit && unset) assumed++;
    return hit;
  };
  // Login settings are weak when unset only where the element authenticates.
  const authenticates = ((): boolean => {
    const required = elementProps?.["authenticationRequired"];
    const boundary = elementProps?.["boundaryAuthentication"];
    const set = (v: unknown) => v !== undefined && v !== null && v !== "" && v !== "not_specified";
    return (set(required) && required !== "no") || (set(boundary) && boundary !== "none");
  })();
  const weakLogin = (wanted: string[], property: string, weakValue: string): boolean => {
    const value = elementProps?.[property];
    if ((value === undefined || value === "" || value === "not_specified") && !authenticates) return false;
    return weak(wanted, property, weakValue);
  };
  const tags = project.info?.tags;

  // ── Element-level checks ──────────────────────────────────────────────────

  if (systemClass?.length) {
    const v = elementProps?.["systemClass"] as string | undefined;
    if (!v || !systemClass.includes(v)) return no;
  }

  if (chipType?.length) {
    const v = elementProps?.["chipType"] as string | undefined;
    if (!v || !chipType.includes(v)) return no;
  }

  if (technology?.length) {
    const v = elementProps?.["technology"] as string | undefined;
    if (!v || !technology.includes(v)) return no;
  }

  if (storeAccessModel?.length) {
    const v = elementProps?.["accessModel"] as string | undefined;
    if (!v || !storeAccessModel.includes(v)) return no;
  }

  if (protocol?.length) {
    const v = elementProps?.["protocol"] as string | undefined;
    if (!v || !protocol.includes(v)) return no;
  }

  if (entityType?.length) {
    const v = elementProps?.["entityType"] as string | undefined;
    if (!v || !entityType.includes(v)) return no;
  }

  if (interfaceType?.length) {
    const v = elementProps?.["type"] as string | undefined;
    if (!v || !interfaceType.includes(v)) return no;
  }

  // ── Physical Boundary context ─────────────────────────────────────────────

  if (boundaryType?.length) {
    const v = elementProps?.["boundaryType"] as string | undefined;
    if (!v || !boundaryType.includes(v)) return no;
  }

  if (serviceAccessPolicy?.length) {
    const controls = elementProps?.["implementedControls"] as
      | Record<string, unknown>
      | undefined;
    const v = controls?.["serviceAccessPolicy"] as string | undefined;
    if (!v || !serviceAccessPolicy.includes(v)) return no;
  }

  if (physicalMobility?.length) {
    const v = elementProps?.["physicalMobility"] as string | undefined;
    if (!v || !physicalMobility.includes(v)) return no;
  }

  if (accessibility?.length) {
    const v = elementProps?.["accessibility"] as string | undefined;
    if (!v || !accessibility.includes(v)) return no;
  }

  if (monitoringType?.length) {
    if (!weak(monitoringType, "monitoringType", "none")) return no;
  }

  // Boolean flags — only match when explicitly true in context
  if (debugInterfaceAccessible === true) {
    if (elementProps?.["debugInterfaceAccessible"] !== true) return no;
  }

  if (removableMediaAccessible === true) {
    if (elementProps?.["removableMediaAccessible"] !== true) return no;
  }

  // A fact, not a control with a weak value: the locked debug port is what
  // leaves fault injection as the way in (EMB3D TID-105, 0.21 item 16)
  if (debugInterfaceLocked === true) {
    if (elementProps?.["debugInterfaceLocked"] !== true) return no;
  }

  // ── Process / Multiprocess context ───────────────────────────────────────

  if (failSafeOutputState?.length) {
    if (!weak(failSafeOutputState, "failSafeOutputState", "not_defined")) return no;
  }

  if (processSemantic?.length) {
    const v = elementProps?.["processSemantic"] as string | undefined;
    if (!v || !processSemantic.includes(v)) return no;
  }

  if (accountManagement?.length) {
    if (!weakLogin(accountManagement, "accountManagement", "local_only")) return no;
  }

  if (updateMechanism?.length) {
    // D6: unset is assumed a manual local update (T-004), never "none" — a
    // device without updates (gap T-006, EMB3D TID-210) only when set so
    if (!weak(updateMechanism, "updateMechanism", "manual_local")) return no;
  }

  if (authenticatorStorage?.length) {
    if (!weakLogin(authenticatorStorage, "authenticatorStorage", "software_only")) return no;
  }

  if (backupMechanism?.length) {
    if (!weak(backupMechanism, "backupMechanism", "none")) return no;
  }

  if (cryptoStandard?.length) {
    if (!weak(cryptoStandard, "cryptoStandard", "not_assessed")) return no;
  }

  // ── DataFlow context ──────────────────────────────────────────────────────

  if (location?.length) {
    const v = elementProps?.["location"] as string | undefined;
    const crossing = UNSET(v) && scope?.crossesPhysicalBoundary === true ? assumedCrossingLocation(elementProps?.["protocol"]) : undefined;
    if (crossing && location.includes(crossing)) assumed++;
    else if (!v || !location.includes(v)) return no;
  }

  if (redundancy?.length) {
    if (!weak(redundancy, "redundancy", "none")) return no;
  }

  if (safetyFunction?.length) {
    const v = elementProps?.["safetyFunction"] as string | undefined;
    if (UNSET(v) && scope?.safetyContext === true) assumed++;
    else if (!v || !safetyFunction.includes(v)) return no;
  }

  if (accessMode?.length) {
    if (!weak(accessMode, "accessMode", "read_write")) return no;
  }

  if (physicalPathProtection?.length) {
    if (!weak(physicalPathProtection, "physicalPathProtection", "none")) return no;
  }

  if (encryptionInTransit?.length) {
    if (!weak(encryptionInTransit, "encryptionInTransit", "none")) return no;
  }

  // ── Update and key renewal (0.22 item 6, update-key-credential-coverage.md §3.1) ──
  // Registered fields: read where shown, explicit values only (D2).

  if (!matchesUpdateKeyContext(templateCtx, scope?.elementType, elementProps, scope?.visibility)) return no;
  if (!matchesCredentialContext(templateCtx, scope?.elementType, elementProps, scope?.visibility)) return no;

  // ── Transducer context and scope (transducer design §4.1, §4.2) ───────────

  const assume = () => {
    assumed++;
  };
  if (!matchKeys(templateCtx as Record<string, unknown>, TRANSDUCER_CONTEXT_KEYS, elementProps, assume)) return no;

  if (templateCtx.elementType?.length) {
    if (!scope?.elementType || !templateCtx.elementType.includes(scope.elementType)) return no;
  }

  if (scopeSize(templateCtx.edge) > 0) {
    if (!scope?.edge) return no;
    if (!matchKeys(templateCtx.edge as Record<string, unknown>, EDGE_CONTEXT_KEYS, scope.edge, assume)) return no;
  }

  if (scopeSize(templateCtx.peer) > 0) {
    const peer = scope?.peer;
    if (!peer) return no;
    const wantedType = templateCtx.peer?.elementType;
    if (wantedType?.length && (!peer.elementType || !wantedType.includes(peer.elementType))) return no;
    if (!matchKeys(templateCtx.peer as Record<string, unknown>, TRANSDUCER_CONTEXT_KEYS, peer.props, assume)) return no;
  }

  // ── Project-level checks ──────────────────────────────────────────────────

  if (regulation?.length && tags) {
    if (!regulation.some((r) => tags.regulation.includes(r))) return no;
  }

  if (platform?.length && tags) {
    if (!platform.some((p) => tags.platform.includes(p))) return no;
  }

  if (domain?.length && tags) {
    if (!domain.some((d) => tags.domain.includes(d))) return no;
  }

  return { matches: true, assumed };
}

// ==================== ELEMENT TEMPLATE ACCESS ====================

export function getAllElementTemplates(): ElementTemplate[] {
  return ALL_ELEMENT_TEMPLATES;
}

/**
 * Returns element templates filtered by strideCategory, elementType,
 * and (when settings provided) project context.
 */
export function getApplicableElementTemplates(
  strideCategory: StrideCategory,
  elementType: string,
  project?: ThreatProjectData,
  elementProps: Record<string, unknown> | null = null,
  scope?: MatchScope,
): ElementTemplate[] {
  return bySpecificity(
    ALL_ELEMENT_TEMPLATES.filter((t) => t.strideCategory === strideCategory && t.elementTypes.includes(elementType)),
    project,
    elementProps,
    // the element's own type is known here — templates may ask for it
    { elementType, ...scope },
  );
}

/**
 * Specificity-first: a template that matched on more context constraints is
 * more specific than a context-free one; general (context:{}) scores 0 and
 * therefore acts as the fallback. FX-7: constraints met only by an assumed
 * weak value count after the facts — a fact (technology = rtos_task) beats an
 * assumption (fail-safe state unset), an assumption beats no constraint.
 * Stable sort preserves catalog order on ties.
 */
function bySpecificity<T extends { context: TemplateContext }>(
  templates: readonly T[],
  project: ThreatProjectData | undefined,
  elementProps: Record<string, unknown> | null,
  scope?: MatchScope,
): T[] {
  return templates
    .map((t) => ({ t, m: project ? contextMatch(t.context, project, elementProps, scope) : { matches: true, assumed: 0 } }))
    .filter((x) => x.m.matches)
    .sort((a, b) => {
      const facts = (x: typeof a) => contextSpecificity(x.t.context) - x.m.assumed;
      return facts(b) - facts(a) || b.m.assumed - a.m.assumed;
    })
    .map((x) => x.t);
}

/**
 * The winner of a slot (findElementTemplate / findInteractionTemplate). As
 * bySpecificity, with one narrow rule (reviews of patches 42 and 43): a
 * template asking for `safetyFunction` (T-010 / D-005, per interaction
 * T-007 / D-004) never loses its measures to a sibling — suppressing or
 * forging a safety signal is the weightier consequence (barrier design §4a),
 * whether the safety function is set or assumed:
 *   - when it matches, the winner proposes its measures (a set location
 *     makes T-009 win on a fact; it proposes M-T-011 of T-010 too);
 *   - when it ties with the first on facts, it wins and proposes the
 *     measures of the templates it ties with (a light-curtain cable out of
 *     its enclosure: T-010 with the cable protection of T-009 — location
 *     and safety function both assumed, or both set).
 * Every other tie stays as it is (catalogue order, siblings not merged —
 * roadmap "several threats per slot"); a fact still ranks above an
 * assumption for the choice of the template.
 *
 * Gap templates (0.22 item 6, D1 of update-key-credential-coverage.md): a
 * gap template names a missing control. Every gap template that matches the
 * element — fact or assumption, whatever wins the slot — gives the winner
 * its measures and is named as a further cause (`furtherCauses`, kind +
 * domain + id: the id repeats across domains), so no cause and no measure is
 * lost. A new further cause flags the threat for review (referenceChanges).
 */
function slotWinner<T extends { id: string; context: TemplateContext; mitigations: string[]; verifications?: string[]; domain?: string }>(
  templates: readonly T[],
  project: ThreatProjectData | undefined,
  elementProps: Record<string, unknown> | null,
  scope?: MatchScope,
  kind: ThreatTemplateRef["kind"] = "element",
): SlotWinner<T> | undefined {
  const ranked = bySpecificity(templates, project, elementProps, scope);
  if (!project || ranked.length < 2) return ranked[0];
  const isSafety = (t: T) => (t.context?.safetyFunction?.length ?? 0) > 0;
  const matched = ranked.map((t) => ({ t, m: contextMatch(t.context, project, elementProps, scope) }));
  const facts = (x: (typeof matched)[number]) => contextSpecificity(x.t.context) - x.m.assumed;
  const top = facts(matched[0]);
  const tied = matched.filter((x) => facts(x) === top);
  const tiedSafety = tied.map((x) => x.t).find(isSafety);
  const winner = tiedSafety ?? ranked[0];
  const carried = new Set<T>();
  if (tiedSafety) tied.forEach((x) => carried.add(x.t));
  ranked.filter(isSafety).forEach((t) => carried.add(t));
  const furtherGaps = ranked.filter((t) => t !== winner && t.domain === "gap");
  furtherGaps.forEach((t) => carried.add(t));
  carried.delete(winner);
  if (carried.size === 0) return winner;
  const union = (pick: (t: T) => readonly string[] | undefined) => [
    ...new Set([winner, ...ranked.filter((t) => carried.has(t))].flatMap((t) => pick(t) ?? [])),
  ];
  return {
    ...winner,
    mitigations: union((t) => t.mitigations),
    verifications: union((t) => t.verifications),
    ...(furtherGaps.length > 0
      ? { furtherCauses: furtherGaps.map((t) => ({ kind, domain: "gap", templateId: t.id })) }
      : {}),
  };
}

/** A slot's template as the generator gets it: the winner, with the gap causes it carries (D1). */
export type SlotWinner<T> = T & { furtherCauses?: ThreatFurtherCause[] };

/** Number of non-empty context constraints on a template. */
function contextSpecificity(ctx: TemplateContext): number {
  return (
    Object.values(ctx ?? {}).filter((v) => (Array.isArray(v) ? v.length > 0 : v === true)).length +
    scopeSize(ctx?.edge) +
    scopeSize(ctx?.peer)
  );
}

export function findElementTemplate(
  strideCategory: StrideCategory,
  elementType: string,
  project?: ThreatProjectData,
  elementProps?: Record<string, unknown>,
  scope?: MatchScope,
): SlotWinner<ElementTemplate> | undefined {
  const { reclaimedGapSlot, ...matchScope } = scope ?? {};
  if (reclaimedGapSlot && project) {
    return slotWinner(gapFactTemplates(strideCategory, elementType, project, elementProps ?? null, matchScope), project, elementProps ?? null, {
      elementType,
      ...matchScope,
    });
  }
  return slotWinner(
    ALL_ELEMENT_TEMPLATES.filter((t) => t.strideCategory === strideCategory && t.elementTypes.includes(elementType)),
    project,
    elementProps ?? null,
    { elementType, ...matchScope },
  );
}

/**
 * D7: the gap templates of a slot that match the element by facts alone — no
 * constraint met by an assumed weak value (FX-7). They take a slot back from
 * functional_block / airGapped and are the only candidates for it.
 */
export function gapFactTemplates(
  strideCategory: StrideCategory,
  elementType: string,
  project: ThreatProjectData,
  elementProps: Record<string, unknown> | null,
  scope?: MatchScope,
): ElementTemplate[] {
  return ALL_ELEMENT_TEMPLATES.filter(
    (t) => t.domain === "gap" && t.strideCategory === strideCategory && t.elementTypes.includes(elementType),
  ).filter((t) => {
    const m = contextMatch(t.context, project, elementProps, { elementType, ...scope });
    return m.matches && m.assumed === 0;
  });
}

/**
 * D10 (a): every gap template (domain, id) the element's settings match by
 * facts alone, all slots — what a decomposed multiprocess would raise if it
 * were analysed. The DFD notice reads the templates instead of a field list.
 */
export function gapFactTemplateRefs(
  elementType: string,
  project: ThreatProjectData,
  elementProps: Record<string, unknown> | null,
  scope?: MatchScope,
): { domain: string; id: string }[] {
  return (["S", "T", "R", "I", "D", "E"] as const).flatMap((c) =>
    gapFactTemplates(c, elementType, project, elementProps, scope).map((t) => ({ domain: t.domain, id: t.id })),
  );
}

// ==================== INTERACTION TEMPLATE ACCESS ====================

export function getAllInteractionTemplates(): InteractionTemplate[] {
  return ALL_INTERACTION_TEMPLATES;
}

// ==================== PROJECT MITIGATIONS ====================
// Custom mitigation catalog design CM-2: the project's own mitigations
// (M-C-nnn) join the built-in catalog for every reader — closed loop,
// dialogs, report — so they work wherever a catalog id works. The open
// project registers them in the shared registry (app: workspace layout; CLI:
// before generating); the derived lookups below follow its version. Readers
// that memoize the catalog depend on useMitigationCatalogVersion().
// Generation does not use them: a generated threat's controls come from the
// built-in catalog, project mitigations are chosen by the analyst.

let derivedVersion = -1;
let projectMitigationById = new Map<string, ProjectMitigation>();
let catalogWithProject: MitigationEntry[] = ALL_MITIGATIONS;

function derived(): void {
  const version = getMitigationCatalogVersion();
  if (version === derivedVersion) return;
  derivedVersion = version;
  const entries = registeredProjectMitigations<ProjectMitigation>();
  projectMitigationById = new Map(entries.map((m) => [m.id, m]));
  catalogWithProject = entries.length > 0 ? [...ALL_MITIGATIONS, ...entries] : ALL_MITIGATIONS;
}

export function getProjectMitigations(): readonly ProjectMitigation[] {
  return registeredProjectMitigations<ProjectMitigation>();
}

export function getProjectMitigation(id: string): ProjectMitigation | undefined {
  derived();
  return projectMitigationById.get(id);
}

/** Built-in catalog plus the open project's mitigations. */
export function getAllMitigations(): MitigationEntry[] {
  derived();
  return catalogWithProject;
}

export function getAllVerifications(): VerificationEntry[] {
  return ALL_VERIFICATIONS;
}

// ==================== CATEGORY CONTROL SELECTION ====================
// Mitigation catalog design D3 / D4 (doc/design/InProgress/Threat/mitigation-
// catalog-attack-vector.md): the controls a threat without template-specific
// controls is topped up with — the attack-path threats and the generic
// element fallback.

export interface CategoryControlSelection {
  /** Path's attack vector; absent = the vector plays no part (as before). */
  attackVector?: AttackVector;
  /** Project tags for the context filter; absent = no filter. */
  tags?: ProjectTags;
  /** Ids already proposed — never returned again. */
  exclude?: ReadonlySet<string>;
  /** How many to return at most. */
  limit: number;
}

/** A catalog context against the project tags only (no element at hand). */
function fitsProject(ctx: TemplateContext, tags: ProjectTags | undefined): boolean {
  return !tags || matchesContext(ctx, { info: { tags } } as ThreatProjectData, null);
}

/**
 * Controls of one STRIDE category that fit the project (context, D4) and,
 * for an attack path with a vector, the vector (D3): controls stating the
 * vector come first, then vector-free ones; controls for other vectors are
 * left out. Catalog order within each group.
 */
export function selectCategoryControls(
  strideCategory: StrideCategory,
  selection: CategoryControlSelection,
): MitigationEntry[] {
  const { attackVector, tags, exclude, limit } = selection;
  const fitting = ALL_MITIGATIONS.filter(
    (m) =>
      m.strideCategory === strideCategory &&
      !exclude?.has(m.id) &&
      fitsProject(m.context, tags) &&
      (!attackVector || !m.attackVectors || m.attackVectors.includes(attackVector)),
  );
  const ordered = attackVector
    ? [...fitting.filter((m) => m.attackVectors), ...fitting.filter((m) => !m.attackVectors)]
    : fitting;
  return ordered.slice(0, Math.max(0, limit));
}

/** Verifications of one STRIDE category that fit the project (context, D4). */
export function selectCategoryVerifications(
  strideCategory: StrideCategory,
  selection: Omit<CategoryControlSelection, "attackVector">,
): VerificationEntry[] {
  const { tags, exclude, limit } = selection;
  return ALL_VERIFICATIONS.filter(
    (v) => v.strideCategory === strideCategory && !exclude?.has(v.id) && fitsProject(v.context, tags),
  ).slice(0, Math.max(0, limit));
}

export function getApplicableInteractionTemplates(
  strideCategory: StrideCategory,
  perspective: "sender" | "receiver",
  threatData?: ThreatProjectData,
  elementProps: Record<string, unknown> | null = null,
  scope?: MatchScope,
): InteractionTemplate[] {
    // Specificity-first, facts before assumptions (same rule as element templates).
    return bySpecificity(
      ALL_INTERACTION_TEMPLATES.filter((t) => t.strideCategory === strideCategory && t.perspective === perspective),
      threatData,
      elementProps,
      scope,
    );
}

export function findInteractionTemplate(
  strideCategory: StrideCategory,
  perspective: "sender" | "receiver",
  threatData?: ThreatProjectData,
  elementProps: Record<string, unknown> | null = null,
  scope?: MatchScope,
): SlotWinner<InteractionTemplate> | undefined {
  return slotWinner(
    ALL_INTERACTION_TEMPLATES.filter((t) => t.strideCategory === strideCategory && t.perspective === perspective),
    threatData,
    elementProps,
    scope,
    "interaction",
  );
}

// ==================== LOCALIZATION ====================
//
// A missing text never comes back as its i18n key or as i18next's
// "__MISSING__" (0.20 patch 30, persisted-threat-text-fix.md): those strings
// were stored as threat text and shown as is. The resolvers give a detectable
// placeholder instead; loading repairs it once the text exists
// (threat-text-repair.ts). The completeness test of the catalog keeps the
// built-in templates from getting here.

/**
 * The language a stored threat text is written in (0.22 item 5a,
 * threat-text-language.md §4): the project's, else the UI's — and every
 * getter below takes it explicitly, never the global UI language.
 */
/**
 * The cause texts of a threat's further causes (0.22 item 6, D1) in `lang` —
 * resolved at display time, nothing composed is stored. Gap templates are
 * element templates; an unknown entry is left out.
 */
export function furtherCauseTexts(
  threat: { furtherCauses?: readonly ThreatFurtherCause[] },
  lang: ThreatTextLanguage,
): string[] {
  return (threat.furtherCauses ?? [])
    .filter((c) => c.kind === "element")
    .map((c) => getLocalizedElementCause(c.templateId, c.domain, lang))
    .filter((text) => !!text);
}

export function uiThreatTextLanguage(): ThreatTextLanguage {
  return (i18n.language ?? "").toLowerCase().startsWith("de") ? "de" : "en";
}

/** The project language of the threat texts; the UI language while the project has none. */
export function threatTextLanguageOf(project: { info?: { language?: ThreatTextLanguage } } | null | undefined): ThreatTextLanguage {
  return project?.info?.language ?? uiThreatTextLanguage();
}

/** The text a resolver gives when a template's text is missing — detectable, never a key. */
export function pendingTranslationText(templateId: string, kind: "threat" | "attack" | "cause"): string {
  return `[${templateId}] (${kind} text pending translation)`;
}

const MISSING = "__MISSING__";

export function getLocalizedElementThreat(
  templateId: string,
  domain: string,
  lang: ThreatTextLanguage,
): string {
  const key = `${domain}.${templateId}.threat`;
  const result = i18n.t(key, {
    ns: "element-threats-attacks",
    lng: lang,
    defaultValue: "__MISSING__",
  });
  if (result === "__MISSING__") {
    if (domain !== "general") {
      console.error(
        `[ThreatCatalog] Missing element threat text: domain="${domain}" id="${templateId}" — falling back to "general"`,
      );
      const general = i18n.t(`general.${templateId}.threat`, {
        ns: "element-threats-attacks",
        lng: lang,
        defaultValue: MISSING,
      });
      return general === MISSING ? pendingTranslationText(templateId, "threat") : general;
    }
    console.error(
      `[ThreatCatalog] Missing element threat text: domain="general" id="${templateId}"`,
    );
    return pendingTranslationText(templateId, "threat");
  }
  return result;
}

export function getLocalizedElementAttack(
  templateId: string,
  domain: string,
  lang: ThreatTextLanguage,
): string {
  const key = `${domain}.${templateId}.attack`;
  const result = i18n.t(key, {
    ns: "element-threats-attacks",
    lng: lang,
    defaultValue: "__MISSING__",
  });
  if (result === "__MISSING__") {
    if (domain !== "general") {
      console.error(
        `[ThreatCatalog] Missing element attack text: domain="${domain}" id="${templateId}" — falling back to "general"`,
      );
      const general = i18n.t(`general.${templateId}.attack`, {
        ns: "element-threats-attacks",
        lng: lang,
        defaultValue: MISSING,
      });
      return general === MISSING ? pendingTranslationText(templateId, "attack") : general;
    }
    console.error(
      `[ThreatCatalog] Missing element attack text: domain="general" id="${templateId}"`,
    );
    return pendingTranslationText(templateId, "attack");
  }
  return result;
}

export function getLocalizedElementCause(
  templateId: string,
  domain: string,
  lang: ThreatTextLanguage,
): string {
  const key = `${domain}.${templateId}.cause`;
  const result = i18n.t(key, {
    ns: "element-threats-attacks",
    lng: lang,
    defaultValue: "__MISSING__",
  });
  if (result === "__MISSING__") {
    if (domain !== "general") {
      return i18n.t(`general.${templateId}.cause`, {
        ns: "element-threats-attacks",
        lng: lang,
        defaultValue: "",
      });
    }
    return "";
  }
  return result;
}

type InteractionPlaceholders = {
  sourceName: string;
  targetName: string;
  dataFlowName: string;
  trustBoundaryName: string;
  sourceType?: string;
  targetType?: string;
};

export function getLocalizedInteractionThreat(
  templateId: string,
  placeholders: InteractionPlaceholders,
  domain: string,
  lang: ThreatTextLanguage,
): string {
  const key = `${domain}.${templateId}.threat`;
  const result = i18n.t(key, {
    ns: "interaction-threats-attacks",
    lng: lang,
    interpolation: { escapeValue: false },
    defaultValue: "__MISSING__",
    ...placeholders,
  });
  if (result === "__MISSING__") {
    if (domain !== "general") {
      console.error(
        `[ThreatCatalog] Missing interaction threat text: domain="${domain}" id="${templateId}" — falling back to "general"`,
      );
      const general = i18n.t(`general.${templateId}.threat`, {
        ns: "interaction-threats-attacks",
        lng: lang,
        interpolation: { escapeValue: false },
        defaultValue: MISSING,
        ...placeholders,
      });
      return general === MISSING ? pendingTranslationText(templateId, "threat") : general;
    }
    console.error(
      `[ThreatCatalog] Missing interaction threat text: domain="general" id="${templateId}"`,
    );
    return pendingTranslationText(templateId, "threat");
  }
  return result;
}

export function getLocalizedInteractionAttack(
  templateId: string,
  placeholders: InteractionPlaceholders,
  domain: string,
  lang: ThreatTextLanguage,
): string {
  const key = `${domain}.${templateId}.attack`;
  const result = i18n.t(key, {
    ns: "interaction-threats-attacks",
    lng: lang,
    interpolation: { escapeValue: false },
    defaultValue: "__MISSING__",
    ...placeholders,
  });
  if (result === "__MISSING__") {
    if (domain !== "general") {
      console.error(
        `[ThreatCatalog] Missing interaction attack text: domain="${domain}" id="${templateId}" — falling back to "general"`,
      );
      const general = i18n.t(`general.${templateId}.attack`, {
        ns: "interaction-threats-attacks",
        lng: lang,
        interpolation: { escapeValue: false },
        defaultValue: MISSING,
        ...placeholders,
      });
      return general === MISSING ? pendingTranslationText(templateId, "attack") : general;
    }
    console.error(
      `[ThreatCatalog] Missing interaction attack text: domain="general" id="${templateId}"`,
    );
    return pendingTranslationText(templateId, "attack");
  }
  return result;
}

export function getLocalizedInteractionCause(
  templateId: string,
  placeholders: InteractionPlaceholders,
  domain: string,
  lang: ThreatTextLanguage,
): string {
  const key = `${domain}.${templateId}.cause`;
  const result = i18n.t(key, {
    ns: "interaction-threats-attacks",
    lng: lang,
    interpolation: { escapeValue: false },
    defaultValue: "__MISSING__",
    ...placeholders,
  });
  if (result === "__MISSING__") {
    if (domain !== "general") {
      return i18n.t(`general.${templateId}.cause`, {
        ns: "interaction-threats-attacks",
        lng: lang,
        interpolation: { escapeValue: false },
        defaultValue: "",
        ...placeholders,
      });
    }
    return "";
  }
  return result;
}

export function getLocalizedMitigation(mitigationId: string): string {
  const own = getProjectMitigation(mitigationId);
  if (own) return own.text;
  return i18n.t(`${mitigationId}.mitigation`, { ns: "mitigations" });
}

export function getLocalizedVerification(verificationId: string): string {
  return i18n.t(`${verificationId}.verification`, { ns: "verifications" });
}

// ==================== RESOLVED TYPES ====================

/**
 * Resolved form of a MitigationDraft for display in the Threat Eval dialog.
 * Catalog entries: id + localized text + optional analyst notes.
 * Custom entries: no id, notes is the primary display text.
 */
export interface ResolvedMitigationDraft {
  /** Catalog ID — undefined for custom entries */
  id?: string;
  /** Localized catalog text — empty string for custom entries */
  text: string;
  /** Analyst annotation or custom entry description */
  notes?: string;
  /** True when no catalog id is present */
  isCustom: boolean;
  /** Marked not applicable on the threat (dismissal design D-M1) — only when set. */
  dismissed?: DismissedMarker;
  /**
   * Implemented according to the DFD when the threats were generated (an
   * element setting such as side-channel protection = certified,
   * implemented-controls-mapper.ts) — only when set.
   */
  implementedBy?: { property: string; value: unknown };
}

/** Resolved form of a VerificationDraft — same shape as ResolvedMitigationDraft */
export interface ResolvedVerificationDraft {
  id?: string;
  text: string;
  notes?: string;
  isCustom: boolean;
  dismissed?: DismissedMarker;
}

// ==================== REF RESOLUTION ====================

/**
 * Resolves a MitigationDraft[] into display-ready objects.
 *
 * Catalog entry (draft.id defined):
 *   text  = localized string from mitigations namespace
 *   notes = analyst annotation (may be undefined)
 *
 * Custom entry (draft.id undefined):
 *   text  = "" (no catalog entry)
 *   notes = analyst-supplied description (the primary display text)
 */
export function resolveMitigationDrafts(
  drafts: MitigationDraft[]
): ResolvedMitigationDraft[] {
  return drafts.map((draft) => ({
    id: draft.id,
    text: draft.id ? getLocalizedMitigation(draft.id) : "",
    notes: draft.notes,
    isCustom: !draft.id,
    ...(draft.dismissed ? { dismissed: draft.dismissed } : {}),
    ...(draft.alreadyImplemented && draft.implementedByProperty
      ? { implementedBy: { property: draft.implementedByProperty, value: draft.implementedByValue } }
      : {}),
  }));
}

/**
 * Resolves a VerificationDraft[] into display-ready objects.
 * Same logic as resolveMitigationDrafts.
 */
export function resolveVerificationDrafts(
  drafts: VerificationDraft[]
): ResolvedVerificationDraft[] {
  return drafts.map((draft) => ({
    id: draft.id,
    text: draft.id ? getLocalizedVerification(draft.id) : "",
    notes: draft.notes,
    isCustom: !draft.id,
    ...(draft.dismissed ? { dismissed: draft.dismissed } : {}),
  }));
}