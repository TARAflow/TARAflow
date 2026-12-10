// ==================== BARRIER PROPOSALS FROM THE HAZARD IMPORT ====================
// Safety-function barrier design S7 (b), FR-S12: the ISO 12100 import keeps the
// column "Safety function" in importMeta.safetyFunction. Matched against the
// SF-ID (externalRefs, S3), the display id or the name of the project's function
// assets, it yields `mitigates` proposals — created only after the analyst
// confirms them (no guessing, S7 (c) rejected). Pure, no React.

import type { HazardData } from "../models/hazard-data-types";
import type { BarrierCandidate } from "../models/hazard-tab-types";
import { isMitigates, type HazardItemId } from "shared";


export type BarrierMatchKind = "sfId" | "displayId" | "name";

export interface BarrierProposal {
  readonly hazardId: HazardItemId;
  readonly assetId: string;
  /** The part of the cell that matched. */
  readonly token: string;
  readonly matchedBy: BarrierMatchKind;
  /** The token matched more than one asset — offered, not preselected. */
  readonly ambiguous: boolean;
}

export interface UnmatchedSafetyFunction {
  readonly hazardId: HazardItemId;
  readonly token: string;
}

export interface BarrierProposalResult {
  readonly proposals: readonly BarrierProposal[];
  /** Names in the column no function asset carries — shown, never created. */
  readonly unmatched: readonly UnmatchedSafetyFunction[];
}

/** The import column's meta key (ISO12100_META_FIELDS). */
export const SAFETY_FUNCTION_META_KEY = "safetyFunction";

const norm = (s: string): string => s.trim().replace(/\s+/g, " ").toLowerCase();

/** Several safety functions in one cell: "SF-01, SF-02", "SF-01 / SF-02", one per line. */
const SEPARATORS = /[,;\n/]+/;

function matchToken(
  token: string,
  candidates: readonly BarrierCandidate[],
): { assets: BarrierCandidate[]; kind: BarrierMatchKind } | null {
  const key = norm(token);
  if (!key) return null;
  const tiers: [BarrierMatchKind, (c: BarrierCandidate) => boolean][] = [
    ["sfId", (c) => c.sfIds.some((id) => norm(id) === key)],
    ["displayId", (c) => !!c.displayId && norm(c.displayId) === key],
    ["name", (c) => norm(c.name) === key],
  ];
  for (const [kind, hit] of tiers) {
    const assets = candidates.filter(hit);
    if (assets.length > 0) return { assets, kind };
  }
  return null;
}

/**
 * The `mitigates` proposals of the hazards' imported "Safety function" cells.
 * The whole cell is tried first (a name may contain a separator), then its
 * parts. An existing `mitigates` edge is not proposed again; a token no
 * function asset carries is reported as unmatched.
 */
export function proposeBarriersFromImport(
  data: HazardData,
  candidates: readonly BarrierCandidate[],
): BarrierProposalResult {
  const existing = new Set(
    data.relations.filter(isMitigates).map((r) => `${r.from}|${r.to}`),
  );
  const proposals: BarrierProposal[] = [];
  const unmatched: UnmatchedSafetyFunction[] = [];
  for (const hazard of data.hazards) {
    const cell = hazard.importMeta?.[SAFETY_FUNCTION_META_KEY]?.trim();
    if (!cell) continue;
    const whole = matchToken(cell, candidates);
    const parts = whole
      ? [{ token: cell, match: whole }]
      : cell
          .split(SEPARATORS)
          .map((t) => t.trim())
          .filter((t) => t.length > 0)
          .map((token) => ({ token, match: matchToken(token, candidates) }));
    const seen = new Set<string>();
    for (const { token, match } of parts) {
      if (!match) {
        unmatched.push({ hazardId: hazard.id, token });
        continue;
      }
      for (const asset of match.assets) {
        const key = `${asset.id}|${hazard.id}`;
        if (existing.has(key) || seen.has(key)) continue;
        seen.add(key);
        proposals.push({
          hazardId: hazard.id,
          assetId: asset.id,
          token,
          matchedBy: match.kind,
          ambiguous: match.assets.length > 1,
        });
      }
    }
  }
  return { proposals, unmatched };
}
