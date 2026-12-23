// ==================== RISK REGISTER FOLLOW ====================
// 0.21 item 40 (0.20 manual test): the risk register follows a threat, DFD or
// asset change in the same save. Before, a risk removed for a threat set to
// "not relevant", or an EL dropped because a flow left the safety zone,
// reached the file only with the next risk sync in the Risks tab — and with
// the commit of a later, unrelated change.
//
// Pure decision + sync; the app hook use-risk-register-follow calls it after
// a change of the inputs. Runs the same two passes as the Risks tab's sync
// button (use-risk-sync): threats first, then attack-tree likelihoods.

import {
  collectAllThreats,
  riskService,
  syncRisksFromAttackTrees,
  syncRisksFromThreats,
  type RiskData,
  type RiskUpdateResult,
} from "features/risks";
import type {
  AssetDataReference,
  AttackTreeLikelihoodReference,
  DFDReference,
  ThreatReference,
} from "shared";

export interface RiskFollowInput {
  perElementThreats: ThreatReference[];
  perInteractionThreats: ThreatReference[];
  perAttackPathThreats: ThreatReference[];
  attackTreeLikelihoods: AttackTreeLikelihoodReference[];
  isoMode: boolean;
  dfd?: DFDReference | null;
  assetDataRef?: AssetDataReference;
  /** The project's phase status; the Risk phase is re-derived like a tab save. */
  phaseStatus: RiskUpdateResult["phaseStatus"];
}

/**
 * The register after following the current threats — saved like a Risks tab
 * change (validation, Risk phase status) — or `null` when nothing is to
 * write: no register yet (the Risks tab creates it on first open, with its
 * own sync), or the register is already in step.
 */
export function followRiskRegister(
  riskData: RiskData | null | undefined,
  input: RiskFollowInput,
): RiskUpdateResult | null {
  if (!riskData || riskData.risks.length === 0) return null;
  const threats = syncRisksFromThreats(
    riskData,
    collectAllThreats(input),
    input.dfd,
    input.assetDataRef,
  );
  const next = syncRisksFromAttackTrees(
    threats.riskData,
    input.attackTreeLikelihoods,
    riskData.configuration.treeLikelihoodContribution ?? "factor",
  );
  if (next === riskData) return null;
  const saved = riskService.saveRiskData({ phaseStatus: input.phaseStatus }, next);
  return { risks: saved.risks, phaseStatus: saved.phaseStatus, lastModified: saved.lastModified };
}

/** The project parts the register follows; a change of one triggers the follow. */
export interface RiskFollowSources {
  threats?: unknown;
  dfd?: unknown;
  assets?: unknown;
  hazards?: unknown;
  attackTrees?: unknown;
  components?: unknown;
  tags?: unknown;
}

const SOURCE_KEYS: (keyof RiskFollowSources)[] = [
  "threats",
  "dfd",
  "assets",
  "hazards",
  "attackTrees",
  "components",
  "tags",
];

/** Whether one of the followed project parts changed (by identity). */
export function riskSourcesChanged(prev: RiskFollowSources, next: RiskFollowSources): boolean {
  return SOURCE_KEYS.some((key) => prev[key] !== next[key]);
}
