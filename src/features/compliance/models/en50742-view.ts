// ==================== EN 50742 VIEW ====================
// What the EN 50742 Approach A rows read outside the element properties
// (en-50742-rq-coverage.md §9.1, model coverage plan §8.1, CM-12): the risks
// with their SRSL and mandated controls, the safety functions, the exposed
// interfaces, hazards, WoO and the system definition. Plain data — the app
// layer builds it from the project (build-en50742-view.ts), so the compliance
// feature keeps importing `shared` only.

/** SRSL 0 … 3 (Table B.6). */
export type SrslLevel = 0 | 1 | 2 | 3;

/** A selected mandated control `en50742-<clause>` on a risk. */
export interface MandatedControl {
  clause: string;
  /** In a done status (DONE_MITIGATION_STATUSES) — what the achieved run counts. */
  done: boolean;
  /** Selected and not rejected — what the planned run counts. */
  planned: boolean;
}

export interface En50742Risk {
  id: string;
  /** "T-012" — how the tab and the report name the risk. */
  label: string;
  /** The Interface / DataFlow the threat is anchored to (the EL anchor). */
  anchorId?: string;
  /** Safety-function assets the risk is linked to. */
  safetyFunctionIds: readonly string[];
  /**
   * The SRSL of the risk; null = the gate applies (EL-bearing anchor) but it
   * is not rated yet (EL, AC or severity missing); undefined = no SRSL (the
   * anchor carries no EL — R = I × L only).
   */
  srsl: SrslLevel | null | undefined;
  /** The anchor's EL is above EL0; undefined = EL not rated. */
  exposed?: boolean;
  /**
   * Its safety functions are completely isolated — every interface on their
   * paths EL0 (patch 22, Table 2); undefined = no safety function linked.
   */
  functionIsolated?: boolean;
  /** Clauses mandated at its SRSL for its anchor and STRIDE (design §11.4). */
  mandated: readonly string[];
  /** Several clauses mandated (Interface × T): one of them done suffices. */
  anyOfMandated: boolean;
  controls: readonly MandatedControl[];
  /** Treatment "accept": the remaining risk is passed on in the information for use. */
  accepted: boolean;
  /**
   * MoSCoW "won't" with a justification. A prioritisation of the cyber risk
   * only (0.20 patch 28): it no longer takes the risk out of the SRSL rows —
   * a threat that does not apply is dismissed at the threat, with a reason.
   */
  excluded: boolean;
}

export interface En50742View {
  /** project.info.windowOfOpportunity; absent = not set. */
  windowOfOpportunity?: string;
  /** Item definition sections with text (`boundary`, `environment`). */
  systemDefinition: { boundary: boolean; environment: boolean };
  /** Number of hazards and the labels of in-scope ones without a contributes_to input. */
  hazards: { total: number; unlinked: readonly string[] };
  /**
   * The safety functions: function assets with a `mitigates` edge (barrier
   * design M2 / M5, 0.21); in a project without any `mitigates` edge the
   * assets with a physical impact (fallback S6, see safetyFunctionSource).
   */
  safetyFunctions: readonly En50742SafetyFunction[];
  /**
   * Where the safety functions come from (0.21): `mitigates` edges, or the
   * fallback on the physical impact — the compliance tab then warns "link
   * the hazards they mitigate". Absent = the fallback (views built before).
   */
  safetyFunctionSource?: En50742SafetyFunctionSource;
  /**
   * The fallback although the project has `mitigates` edges — none runs from
   * a function asset to a hazard of the project (dangling, or physical
   * guards only); the compliance tab says so (review of patch 39).
   */
  ignoredMitigates?: boolean;
  /**
   * On a path to a safety function (CM-12b): interfaces and flows with an EL
   * above EL0, and Interfaces whose EL is unset.
   */
  interfaces: { exposed: readonly string[]; unrated: readonly string[] };
  /**
   * Per relevant interface / flow its threats and their state (7.1, patch
   * 28): rated = a risk with an SRSL; pending = relevant or uncertain, its
   * risk without an SRSL yet; dismissed = "not relevant" with a reason;
   * unjustified = "not relevant" without one; unrated = not rated yet.
   */
  anchorThreats: ReadonlyMap<string, readonly { label: string; state: "rated" | "pending" | "dismissed" | "unjustified" | "unrated" }[]>;
  risks: readonly En50742Risk[];
  /**
   * O17 / O18: how the EN 50742 relevant interfaces and flows were found
   * and how many there are (0 = the model rows have no scope).
   */
  relevance?: { mode: "zone" | "path" | "none"; count: number };
}

/** M2 (`mitigates` edges) or the S6 fallback (physical impact), 0.21. */
export type En50742SafetyFunctionSource = "mitigates" | "physicalImpact";

export interface En50742SafetyFunction {
  id: string;
  name: string;
  /** The asset names DFD elements — without them no path can be found. */
  linked: boolean;
  /** Interface elements on a path to it (backwards along the flows, CM-12b). */
  interfaces: readonly string[];
  /** FR-S8 (0.21): its SF-IDs (externalRefs) — absent when none is recorded. */
  sfIds?: readonly string[];
  /** FR-S8: the hazards it mitigates (label, with the external id) — absent in the S6 fallback. */
  mitigates?: readonly string[];
  /** FR-S8: the assets implementing it (M3) — absent when none. */
  implementedBy?: readonly string[];
}

/** One line of the `srsl` header. */
export interface SrslSafetyFunction {
  id: string;
  name: string;
  srsl: SrslLevel | null;
  interfaces: readonly string[];
  sfIds?: readonly string[];
  mitigates?: readonly string[];
  implementedBy?: readonly string[];
}

/** The `srsl` header (coverage §9.3): highest SRSL per safety function, its interfaces, WoO. */
export interface SrslSummary {
  windowOfOpportunity?: string;
  /** "physicalImpact" = the S6 fallback, shown with a warning (0.21). */
  safetyFunctionSource?: En50742SafetyFunctionSource;
  /** See En50742View.ignoredMitigates. */
  ignoredMitigates?: boolean;
  safetyFunctions: SrslSafetyFunction[];
}
