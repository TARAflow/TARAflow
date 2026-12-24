// ==================== ASSET VALIDATOR ====================
// Pure validation logic for AssetData.
// Returns structured AssetValidation — no side effects, no service deps.

import type { AssetData, AssetValidation } from "../models/asset-types";
import type {
  SecurityGoalType,
  StaleReason,
} from "../models/asset-security-goals-types";
import { assetImpactFindings, goalFindings, goalStates } from "./asset-goal-state";
import type { GoalFindingCode } from "./asset-goal-state";
import type { PhaseStatus, ThreatGoalLink } from "shared";
import type { AssetHazardSummary } from "shared/models/asset-hazard-reference-types";
import {
  a2aRelationName,
  compareDisplayIds,
  goalTypesFor,
  validateA2ARelations,
  type AssetGroup,
} from "shared";
import { threatGoalFindings } from "./asset-threat-crosscheck";
import { hasDoubleSafetyModelling } from "./asset-physical-impact-deriver";
import { CIANAAA_APPLICABLE } from "../models/asset-security-goals-types";
import { IMPACT_SCALES, type ImpactScaleType } from "../models/asset-impact-types";

/**
 * How a validation message names an asset: display id plus name, e.g.
 * "DA-001 (Calibration data)". Never the internal UUID — the analyst cannot
 * find an asset by it. Colons are stripped from the name because the message
 * key uses ":" as separator (key:asset:goal).
 */
export function assetLabel(asset: {
  id: string;
  displayId?: string;
  name?: string;
}): string {
  const name = asset.name?.trim().replace(/\s*:\s*/g, " ");
  const id = asset.displayId || asset.id;
  return name ? `${id} (${name})` : id;
}

/** Asset dialog tab a finding is fixed in: 0 = General, 1 = Security Goals. */
export type AssetDialogTab = 0 | 1;

/**
 * One validation finding, structured — for the notification panel below the
 * asset table (click → open the asset in the right dialog tab). The string
 * form in AssetValidation is derived from these, so both always agree.
 */
export interface AssetFinding {
  severity: "error" | "warning" | "info";
  /** i18n key, e.g. tabs.assets.validation.goalOverrideStale.levelRaised */
  key: string;
  /** Asset the finding is about; absent for project-level findings. */
  assetId?: string;
  assetLabel?: string;
  goal?: SecurityGoalType;
  /** Impact criterion the finding is about (per-goal impact findings). */
  criterionId?: string;
  /** Extra message parameters (threat ↔ goal cross-checks: count, threats …). */
  params?: Record<string, string | number>;
  dialogTab: AssetDialogTab;
}

const GENERAL: AssetDialogTab = 0;
const GOALS: AssetDialogTab = 1;

/** How many threat ids a message lists before it says "…". */
const MAX_LISTED_THREATS = 5;

/** Per-asset hazard links, projected by the app layer (buildAssetHazardLinks). */
export type AssetHazardLinks = Readonly<Record<string, AssetHazardSummary>>;

/**
 * A pure protection target: a hazard endangers the asset, but the asset is no
 * cause of any hazard (bowtie right side only — people, environment, the
 * building). Such an asset is reached through the HazardItem chain, not through
 * the DFD, and has no CIANAAA property of its own to protect: the safety goal is
 * the hazard's, the security goals belong to the cause assets. So neither a
 * security goal nor a DFD link is required.
 */
export function isPureProtectionTarget(summary: AssetHazardSummary | undefined): boolean {
  return !!summary?.isHazardTarget && summary.contributesTo.length === 0;
}

/**
 * @param hazardLinks  hazard projection per asset (app layer). Given → pure
 *                     protection targets are exempt from the security-goal and
 *                     DFD-link checks.
 * @param threatLinks  threats of the enabled generators, projected by the app
 *                     layer. Given → the threat ↔ goal cross-checks run
 *                     (Phase 6). They live only in the findings panel and the
 *                     review filter, not in the persisted AssetValidation —
 *                     that is built without the threat data.
 */
export function collectAssetFindings(
  assetData: AssetData,
  threatLinks?: readonly ThreatGoalLink[],
  hazardLinks?: AssetHazardLinks,
  /** Impact scale the regulation prescribes (iso-21434 → 4-level); derived by
   * the app layer from the preset. Absent → any scale is fine. */
  requiredImpactScale?: ImpactScaleType,
  /** ISO/SAE 21434: report a numeric safety 4 without categorical severity
   * (the ISO risk value reads it as severe, Table F.1 — plan decision 22). */
  isoSafetyLevels?: boolean,
): AssetFinding[] {
  const out: AssetFinding[] = [];
  const impactScale = assetData.configuration?.impactScale ?? "4-level";

  if (assetData.assets.length === 0) {
    out.push({ severity: "error", key: "tabs.assets.validation.noAssets", dialogTab: GENERAL });
  }

  out.push(...impactScaleFindings(assetData, impactScale, requiredImpactScale));
  if (isoSafetyLevels) out.push(...ambiguousSafetyFindings(assetData));

  for (const asset of assetData.assets) {
    const at = {
      assetId: asset.id,
      assetLabel: assetLabel(asset),
    };
    const push = (
      severity: AssetFinding["severity"],
      key: string,
      dialogTab: AssetDialogTab,
      goal?: SecurityGoalType,
      criterionId?: string,
    ) =>
      out.push({
        severity,
        key,
        dialogTab,
        ...at,
        ...(goal ? { goal } : {}),
        ...(criterionId ? { criterionId } : {}),
      });

    if (!asset.name.trim()) push("error", "tabs.assets.validation.noName", GENERAL);

    const protectionTarget = isPureProtectionTarget(hazardLinks?.[asset.id]);

    // At least one CIANAAA dimension must be active (level !== "none")
    if (!protectionTarget && !asset.securityGoals.some((sg) => sg.level !== "none")) {
      push("error", "tabs.assets.validation.noSecurityGoal", GOALS);
    }

    // Active goals without a formal requirement text — INFO: the text matters
    // for the report, not for the analysis (one per goal would drown the
    // findings that do matter).
    for (const sg of asset.securityGoals.filter(
      (sg) => sg.level !== "none" && !sg.formalDescription.trim(),
    )) {
      push("info", "tabs.assets.validation.noSecurityGoalDescription", GOALS, sg.type);
    }

    // Manual physicalImpact override requires rationale (IEC 62443-4-1)
    if (
      asset.physicalImpactSource === "manual" &&
      !asset.physicalImpactRationale?.trim()
    ) {
      push("warning", "tabs.assets.validation.noPhysicalImpactRationale", GENERAL);
    }

    // Safety rated by both paths (annotation AND hazard item) — model it in
    // one place. The resolver takes the worst of both meanwhile.
    if (hasDoubleSafetyModelling(asset, hazardLinks?.[asset.id])) {
      push("warning", "tabs.assets.validation.safetyDoubleModelling", GENERAL);
    }

    if (!protectionTarget && asset.linkedDFDElements.length === 0) {
      push("warning", "tabs.assets.validation.notLinkedToDFD", GENERAL);
    }

    if (asset.impactRatings.some((r) => r.value === 0)) {
      push("warning", "tabs.assets.validation.unratedImpact", GENERAL);
    }

    // Security-goal findings — from the single domain truth (goalStates).
    const states = goalStates(asset, impactScale);
    asset.securityGoals.forEach((goal, i) => {
      for (const f of goalFindings(states[i], goal)) {
        const key = `${GOAL_FINDING_KEY[f.code]}${f.reason ? `.${STALE_KEY[f.reason]}` : ""}`;
        // Assessment missing → open the impact ratings: rating them is the fix,
        // not a rationale or an exclusion on the goal card.
        push(f.severity, key, f.code === "GOAL_UNASSESSED" ? GENERAL : GOALS, f.goal, f.criterionId);
      }
    });
    for (const f of assetImpactFindings(asset)) {
      push(f.severity, GOAL_FINDING_KEY[f.code], GOALS, undefined, f.criterionId);
    }
  }

  // Asset-to-asset relations the rules no longer allow — typically after an
  // asset's group changed (B5). Reported at the source asset, never deleted:
  // fixing or removing the edge is the analyst's decision.
  if (assetData.relations?.length) {
    const byId = new Map(assetData.assets.map((a) => [a.id, a]));
    const byRelationId = new Map(assetData.relations.map((r) => [r.id, r]));
    const groupOf = (id: string) => byId.get(id)?.assetGroup as AssetGroup | undefined;
    for (const f of validateA2ARelations(assetData.relations, groupOf)) {
      const r = byRelationId.get(f.relationId)!;
      const source = byId.get(r.sourceAssetId);
      const target = byId.get(r.targetAssetId);
      if (!source) continue; // dangling source: no asset to show it at
      out.push({
        severity: "warning",
        key: `tabs.assets.validation.a2a.${f.reason}`,
        dialogTab: GENERAL,
        assetId: source.id,
        assetLabel: assetLabel(source),
        params: {
          relation: `${a2aRelationName(r.relationType, "out")} ${
            target?.displayId ?? r.targetAssetId.slice(0, 8)
          }`,
          sourceGroup: source.assetGroup,
          targetGroup: target?.assetGroup ?? "–",
        },
      });
    }
  }

  // Threat ↔ goal cross-checks (only with the app layer's threat projection).
  if (threatLinks) {
    const byId = new Map(assetData.assets.map((a) => [a.id, a]));
    for (const f of threatGoalFindings(assetData.assets, threatLinks)) {
      const asset = byId.get(f.assetId)!;
      const ids = f.threats.map((x) => x.displayId).sort(compareDisplayIds);
      // Only suggest goals the asset's group can carry: AuthN/AuthZ do not
      // apply to data assets (CIANAAA_APPLICABLE). There the fix is linking a
      // function/system asset that carries the goal to the element — adding
      // the goal is impossible, so the hint must not ask for it.
      const needed = f.strideCategory ? goalTypesFor(f.strideCategory) : [];
      const applicable = needed.filter(
        (g) => CIANAAA_APPLICABLE[asset.assetGroup]?.[g] !== false,
      );
      const notApplicable =
        f.code === "THREAT_WITHOUT_GOAL" && needed.length > 0 && applicable.length === 0;
      out.push({
        severity: f.severity,
        key:
          f.code === "THREAT_WITHOUT_GOAL"
            ? notApplicable
              ? "tabs.assets.validation.threatWithoutGoalNotApplicable"
              : "tabs.assets.validation.threatWithoutGoal"
            : "tabs.assets.validation.goalWithoutThreat",
        dialogTab: GOALS,
        assetId: asset.id,
        assetLabel: assetLabel(asset),
        goal: f.goal,
        ...(f.strideCategory
          ? {
              params: {
                count: f.threats.length,
                stride: f.strideCategory,
                goals: (notApplicable ? needed : applicable).join(" / "),
                group: asset.assetGroup,
                threats:
                  ids.slice(0, MAX_LISTED_THREATS).join(", ") +
                  (ids.length > MAX_LISTED_THREATS ? ", …" : ""),
              },
            }
          : {}),
      });
    }
  }
  return out;
}

/**
 * Impact values on the scale that an asset carries — asset ratings and
 * per-goal ratings above 0. "na" / null / 0 are no values on a scale.
 */
export function ratedImpactValues(asset: AssetData["assets"][number]): number[] {
  const onScale = (v: unknown): number[] =>
    typeof v === "number" && v > 0 ? [v] : [];
  return [
    ...asset.impactRatings.flatMap((r) => onScale(r.value)),
    ...(asset.securityGoals ?? []).flatMap((g) =>
      (g.impactRatings ?? []).flatMap((r) => onScale(r.value)),
    ),
  ];
}

/** True once any asset carries an impact value on the scale. */
export function hasImpactRatings(assetData: AssetData): boolean {
  return assetData.assets.some((a) => ratedImpactValues(a).length > 0);
}

/**
 * The project's impact scale differs from the one the regulation prescribes
 * (ISO/SAE 21434 RQ-15-05: four ratings). Nothing is remapped (conformance
 * plan 0b): one project-level warning with the number of rated assets to
 * re-rate, plus one warning per asset whose ratings lie outside the required
 * scale (e.g. a 5 after 5-level → 4-level; updateConfiguration does not clamp).
 */
function impactScaleFindings(
  assetData: AssetData,
  impactScale: ImpactScaleType,
  required: ImpactScaleType | undefined,
): AssetFinding[] {
  const out: AssetFinding[] = [];
  const max = required
    ? Math.max(...IMPACT_SCALES[required].levels.map((l) => l.value))
    : Infinity;
  const rated = assetData.assets.filter((a) => ratedImpactValues(a).length > 0);

  if (required && impactScale !== required) {
    out.push({
      severity: "warning",
      key: "tabs.assets.validation.impactScaleRequired",
      dialogTab: GENERAL,
      params: { required, current: impactScale, count: rated.length },
    });
  }
  for (const asset of rated) {
    const outside = ratedImpactValues(asset).filter((v) => v > max);
    if (outside.length === 0) continue;
    out.push({
      severity: "warning",
      key: "tabs.assets.validation.impactOutsideScale",
      dialogTab: GENERAL,
      assetId: asset.id,
      assetLabel: assetLabel(asset),
      params: { values: [...new Set(outside)].join(", "), max },
    });
  }
  return out;
}

/**
 * ISO/SAE 21434: safety rated as the number 4 (the Se factor) without a
 * categorical severity is ambiguous — irreversible major (Table F.1: major)
 * or fatal (severe). The ISO risk value reads it as severe; the analyst
 * should rate the severity categorically.
 */
function ambiguousSafetyFindings(assetData: AssetData): AssetFinding[] {
  return assetData.assets
    .filter(
      (a) =>
        !a.physicalImpact &&
        a.impactRatings.some(
          (r) => r.criterionId === "safety" && typeof r.value === "number" && r.value >= 4,
        ),
    )
    .map((a) => ({
      severity: "warning" as const,
      key: "tabs.assets.validation.safetyAmbiguous",
      dialogTab: GENERAL,
      assetId: a.id,
      assetLabel: assetLabel(a),
    }));
}

/**
 * Assets the analyst still has to look at: at least one error or warning in
 * the findings ("Needs review only" filter of the asset table, design §4.4).
 * Infos never count — they describe legitimate states.
 */
export function assetIdsNeedingReview(findings: AssetFinding[]): Set<string> {
  const ids = new Set<string>();
  for (const f of findings) {
    if (f.assetId && (f.severity === "error" || f.severity === "warning")) ids.add(f.assetId);
  }
  return ids;
}

/** String form "key[:asset[:goal]]" — persisted in AssetValidation. */
function findingToString(f: AssetFinding): string {
  return [f.key, f.assetLabel, f.goal, f.criterionId].filter(Boolean).join(":");
}

export function validateAssetData(
  assetData: AssetData,
  hazardLinks?: AssetHazardLinks,
): AssetValidation {
  const findings = collectAssetFindings(assetData, undefined, hazardLinks);
  const by = (sev: AssetFinding["severity"]) =>
    findings.filter((f) => f.severity === sev).map(findingToString);
  const errors = by("error");
  const warnings = by("warning");
  return {
    // Warnings keep the phase from complete, as in the DFD — a green check
    // next to four open rationale warnings (Headlamp, 0.21 examples,
    // user 2026-12-24). Infos do not count.
    isComplete: errors.length === 0 && warnings.length === 0 && assetData.assets.length > 0,
    errors,
    warnings,
    infos: by("info"),
    lastValidated: new Date().toISOString(),
  };
}

const GOAL_FINDING_KEY: Record<GoalFindingCode, string> = {
  GOAL_OVERRIDE_EXCEEDS_ASSET: "tabs.assets.validation.goalOverrideExceedsAsset",
  GOAL_ENVELOPE_SLACK: "tabs.assets.validation.goalEnvelopeSlack",
  GOAL_RATIONALE_MISSING: "tabs.assets.validation.goalRationaleMissing",
  GOAL_OVERRIDE_STALE: "tabs.assets.validation.goalOverrideStale",
  GOAL_UNASSESSED: "tabs.assets.validation.goalUnassessed",
  GOAL_PROVISIONAL: "tabs.assets.validation.goalProvisional",
  GOAL_NO_APPLICABLE_IMPACT: "tabs.assets.validation.goalNoApplicableImpact",
};

const STALE_KEY: Record<StaleReason, string> = {
  "suggestion-removed": "suggestionRemoved",
  "suggestion-added": "suggestionAdded",
  "level-raised": "levelRaised",
  "level-lowered": "levelLowered",
  "basis-changed": "basisChanged",
};

/**
 * The findings as text lines, the way the Asset tab's panel words them — for
 * the phase tooltips (errors and warnings; infos left out).
 */
export function assetFindingLines(
  findings: readonly AssetFinding[],
  t: (key: string, options?: Record<string, unknown>) => string,
): { errors: string[]; warnings: string[] } {
  const line = (f: AssetFinding) =>
    t(f.key, {
      component: "",
      id: f.assetLabel ?? "",
      type: f.goal ?? "",
      criterion: f.criterionId
        ? t(`tabs.assets.impactCriteria.${f.criterionId}.name`, { defaultValue: f.criterionId })
        : "",
      ...f.params,
    });
  return {
    errors: findings.filter((f) => f.severity === "error").map(line),
    warnings: findings.filter((f) => f.severity === "warning").map(line),
  };
}

export function derivePhaseStatus(validation: AssetValidation): PhaseStatus {
  if (validation.isComplete) return "complete";
  if (validation.errors.length > 0) return "incomplete";
  return "in-progress";
}