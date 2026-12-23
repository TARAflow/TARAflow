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

/**
 * "ID: name" / "ID – name" / "ID - name", as safety analyses often write the
 * column (review of patch 57). A hyphen splits only with spaces around it —
 * "SF-01" and "Not-Halt" contain one.
 */
const ID_NAME = /^(.+?)\s*(?::|\s[–—-]\s|[–—])\s*(.+)$/;

type Match = { assets: BarrierCandidate[]; kind: BarrierMatchKind };

function firstTier(key: string, candidates: readonly BarrierCandidate[], kinds: readonly BarrierMatchKind[]): Match | null {
  const hit: Record<BarrierMatchKind, (c: BarrierCandidate) => boolean> = {
    sfId: (c) => c.sfIds.some((id) => norm(id) === key),
    displayId: (c) => !!c.displayId && norm(c.displayId) === key,
    name: (c) => norm(c.name) === key,
  };
  for (const kind of kinds) {
    const assets = candidates.filter(hit[kind]);
    if (assets.length > 0) return { assets, kind };
  }
  return null;
}

function matchToken(token: string, candidates: readonly BarrierCandidate[], idName = true): Match | null {
  const key = norm(token);
  if (!key) return null;
  const whole = firstTier(key, candidates, ["sfId", "displayId", "name"]);
  if (whole || !idName) return whole;
  // "SF-01: Not-Halt": the part before the separator as an id (SF-ID, then
  // display id), else the rest as a name. The id wins — it is the more
  // specific of the two.
  const m = ID_NAME.exec(token.trim());
  if (!m) return null;
  return firstTier(norm(m[1]), candidates, ["sfId", "displayId"]) ?? firstTier(norm(m[2]), candidates, ["name"]);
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
    // the whole cell exactly (a name may contain a separator); "ID: name" only
    // per part — on the whole cell it would swallow "SF-01: A; SF-02: B"
    const whole = matchToken(cell, candidates, false);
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
