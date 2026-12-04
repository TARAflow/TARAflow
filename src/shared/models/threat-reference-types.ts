// ==================== THREAT REFERENCE TYPES ====================
// Minimal threat snapshot consumed by the Risk feature.
// No dependency on threat feature types — Dependency Inversion.
//
// Consumers import directly from this file.

import type { StrideCategory, StrideMethod } from "shared";
import type { LinkedDFDElement, DataFlowReference } from "./dfd-reference-types";
import type { CIANAAALevel } from "./cianaaa-reference-types";
import type { AttackVector } from "./attack-vector";

// ==================== THREAT RELEVANCE ====================

/**
 * Relevance values — mirrored from threat-types.ts.
 * Keep in sync with ThreatRelevance there.
 */
export type ThreatRelevanceRef =
  | "unrated"
  | "relevant"
  | "not_relevant"
  | "uncertain";

/**
 * The colour each relevance state is drawn in — green / red / orange for
 * confirmed / dismissed / uncertain, grey for undecided. Lives beside the type
 * (as STRIDE_COLORS lives beside StrideCategory) so every tab renders relevance
 * identically. The Threat tab's own copy in features/threats/models is being
 * replaced by an import of this.
 */
export const RELEVANCE_COLORS: Record<ThreatRelevanceRef, string> = {
  unrated: "#9ca3af", // grey
  relevant: "#16a34a", // green
  not_relevant: "#dc2626", // red
  uncertain: "#d97706", // orange
};

// ==================== DISMISSED PROPOSAL ====================

/**
 * A catalogue proposal the analyst marked as not applicable to this threat
 * (proposed-mitigation-dismissal-design.md D-M1 … D-M7): the reason (required,
 * not empty) and when it was given (ISO timestamp; an edit of the reason
 * sets it again, D3). Only on catalogue entries, never on custom entries or
 * project mitigations (D-M3), never set by the generator (D-M4); absent =
 * not dismissed, never written as false / null (D-M7, roadmap rule 5).
 */
export interface DismissedMarker {
  reason: string;
  at: string;
}

// ==================== MITIGATION DRAFT REF ====================

/**
 * Resolved mitigation draft — display text populated at sync time from catalog.
 * Mirrors MitigationDraft without circular import.
 */
export interface MitigationDraftRef {
  id?: string;
  text?: string;
  notes?: string;
  isCustom?: boolean;
  /** Marked not applicable on the threat (D-M2) — the risks feature reads it here. */
  dismissed?: DismissedMarker;
}

// ==================== THREAT REFERENCE ====================

/**
 * Minimal threat snapshot consumed by the Risk feature.
 * Populated by app layer (extractThreatReferences in main-layout.tsx).
 *
 * Phase 3: initialImpact added for CIANAAA → Risk factor prefill (Phase 3b).
 */
export interface ThreatReference {
  /** Stable threat identity (Threat.id, a UUID). */
  id: string;
  /** Regenerable display label (Threat.displayId, e.g. "P1-S-1"). */
  displayId: string;
  strideCategory: StrideCategory;
  threatDescription: string;
  attackDescription: string;
  sourceStrideMethod: StrideMethod;
  relevance: ThreatRelevanceRef;
  proposedMitigations: MitigationDraftRef[];
  proposedVerifications: MitigationDraftRef[];
  causeDescription?: string;
  linkedAssetIds?: string[];
  elementName?: string;
  dataFlowName?: string;
  trustBoundaryId: string | null;
  trustBoundaryName: string | null;
  linkedElement?: LinkedDFDElement | null;
  dataFlow?: DataFlowReference | null;
  /**
   * Per-interaction threat: which flow end it attacks (IN → target, OUT →
   * source). Decides its table group for a flow between two multiprocesses
   * (D20, revised 2026-10-21).
   */
  interactionContext?: { victimRole?: "source" | "target" } | null;
  /** Threat of an imported component: the multiprocess of its instance (its table group). */
  componentMultiprocessId?: string;
  /**
   * EN 50742 (O17 / O18): whether the threat's anchor — an interface or a
   * data flow crossing into the safety zone / on a path to a safety
   * function — is EN 50742 relevant, with the reason as display text. Only
   * a relevant risk gets EL, attacker capability, WoO and an SRSL. Set by the
   * app layer (en50742-relevance.ts) for EN 50742 projects; absent = no
   * decision (other projects, imported component threats): the risk is
   * calculated as before.
   *
   * functionIsolated (0.20 patch 22): whether every safety function the
   * threat is linked to is completely isolated (all interfaces on its paths
   * EL0) — only then may its SRSL be SRSL0 (Table 2). isolationReason names
   * what makes it reachable. Absent = no linked safety function: the SRSL0
   * guard falls back to the risk's own interface.
   */
  en50742?: {
    relevant: boolean;
    reason?: string;
    functionIsolated?: boolean;
    isolationReason?: string;
    /**
     * An attack-path threat has no DFD anchor of its own: the EL its risk is
     * prefilled with — the MIN over the ELs of the path's anchored leaves
     * (AND = MIN, as the EN 50742 aggregation; 0.20, review 2026-11-21).
     * Absent = no leaf with an EL: no prefill.
     */
    exposureLevel?: string;
  };
  /**
   * Attack-path threat: the leaves of its path and the DFD element each names
   * (DSL [IF-1], a display id) — the anchors its EN 50742 relevance is read
   * from (app layer). Absent on STRIDE threats.
   */
  attackPathLeaves?: { name: string; dfdRef?: string }[];
  /**
   * Derived CIANAAA impact level from UnifiedStrategy.getInitialImpact().
   * Phase 3b: used to pre-fill matching Risk impact factor.
   */
  initialImpact?: CIANAAALevel;
  /**
   * Leveled DFD Phase 6e: a regeneration changed the threat's references
   * (flow endpoint, trust boundary, template); its rating is kept but needs
   * a review. Absent = nothing to review.
   */
  review?: { reasons: string[]; since: string };
  /**
   * Attack-path threat: the path's attack vector (`av=` in the tree), used to
   * propose controls that fit how the path attacks. Absent elsewhere.
   */
  attackVector?: AttackVector;
  /**
   * Attack-path threat: the DFD elements / flows its tree's anchor asset is
   * linked to — where its controls go (closed-loop review CL-3/CL-4). Set by
   * the app; the coverage badge checks every target. Absent elsewhere.
   */
  controlTargets?: {
    linkedElement: { elementId: string; elementType: string } | null;
    dataFlow: {
      connectionId?: string;
      sourceId: string;
      sourceType: string;
      targetId: string;
      targetType: string;
    } | null;
  }[];
  /**
   * Factor values taken over from elsewhere — the intrinsic likelihood
   * factors of an imported component's risk, where the methodologies allow
   * it (multi-project TARA §7.2, patch 16). The risk sync prefills them as
   * derived values; an analyst override wins. Absent: none.
   */
  factorPrefill?: { factorId: string; value: number }[];
}

// ==================== THREAT → GOAL LINK ====================

/**
 * What the asset feature needs to know about a threat for the threat ↔ goal
 * cross-checks (security-goal rework, Phase 6): which assets it is linked to
 * and which STRIDE category it is. Projected by the app layer from all
 * enabled threat generators; threats the analyst dismissed (not_relevant) are
 * not projected. The assets feature never imports features/threats.
 */
export interface ThreatGoalLink {
  id: string;
  /** Display id, e.g. "P1-S-1" or "AT-1.2". */
  displayId: string;
  strideCategory: StrideCategory;
  linkedAssetIds: string[];
}
