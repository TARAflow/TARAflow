// ==================== RISK FINDINGS ====================
// What the Risk-tab validation reports, as codes with parameters (FX-4):
// the toolbar chip and the phase indicators translate them into the UI
// language. The file keeps the English sentences it always held
// (`risks.validation` — schema 13 is closed for 0.18): riskService.validate
// renders them from the same findings with the English text below, so the
// stored sentences do not change.

import type { RiskData } from "../models/risk-assessment-types";
import { isTreatmentToReview, treatmentVocabulary } from "../models/risk-treatment-vocabulary";
import type { MoSCoWPriority } from "../models/risk-scale-types";
import { needsStatusEvidence } from "./mitigation-evidence";
import { openRiskReason } from "../utils/risk-progress";
import { compareDisplayIds } from "shared";

export type RiskFindingCode =
  | "unrated"
  | "wontNoJustification"
  | "treatmentNoJustification"
  | "transferToReview"
  | "reduceUnmitigated"
  | "residualMissing"
  | "uncertainThreats"
  | "doneWithoutEvidence"
  | "selectedDismissed"
  | "mitigationsOpen"
  | "doneWithoutEvidenceOffline";

export interface RiskFinding {
  code: RiskFindingCode;
  /** "info": open work, not a defect — shown in the panel, never stored (0.21 item 30). */
  severity: "error" | "warning" | "info";
  /** Number of risks concerned. */
  count: number;
  /** Their display ids where the message names them (first five, then "…"). */
  ids?: readonly string[];
  /** The risks concerned (risk ids) — the findings panel opens them (manual test 2026-11-15). */
  riskIds?: readonly string[];
}

/**
 * i18n key (under tabs.risks.findings) and the English sentence — the
 * stored form and the fallback. `{{count}}` and `{{list}}` (", …" past five).
 */
export const RISK_FINDING_TEXT: Record<RiskFindingCode, string> = {
  unrated: "{{count}} risk(s) have not been rated",
  wontNoJustification: '{{count}} "Won\'t" risk(s) missing justification',
  treatmentNoJustification: "{{count}} risk(s) with accept/transfer/share treatment require a justification",
  transferToReview:
    '{{count}} risk(s) with treatment "transfer" — ISO/SAE 21434 offers no transfer option; confirm as share',
  reduceUnmitigated: "{{count}} risk(s) to reduce have no mitigation ({{list}})",
  residualMissing: "{{count}} risk(s) to reduce have no residual risk rating ({{list}})",
  uncertainThreats: "{{count}} risk(s) based on uncertain threats — confirm relevance in Threat Eval",
  doneWithoutEvidence: "{{count}} risk(s) with a mitigation done without ticket or evidence ({{list}})",
  selectedDismissed:
    "{{count}} risk(s) with a selected measure the threat marks not applicable ({{list}}) — deselect it or restore the proposal",
  mitigationsOpen: "{{count}} risk(s) with mitigations not implemented yet ({{list}})",
  doneWithoutEvidenceOffline: "{{count}} risk(s) with a mitigation done without ticket, evidence or reference ({{list}})",
};

const LIST_MAX = 5;

/** The ids a message names: the first five, then "…". */
function idList(ids: readonly string[] | undefined): string {
  if (!ids) return "";
  return ids.slice(0, LIST_MAX).join(", ") + (ids.length > LIST_MAX ? ", …" : "");
}

/**
 * The findings of the current risk data, errors and warnings in the order the
 * tab shows them. `trackerConnected`: the project has an issue tracker — a
 * mitigation done by hand then needs a ticket or evidence (user 2026-11-10).
 */
/**
 * The risk dialog's tab where a finding is fixed — a click on the finding
 * opens it there (manual test 2026-11-18): the rating on "Risk Before", the
 * treatment, its justification and the mitigations on "Mitigations", the
 * residual rating on "Risk After".
 */
export type RiskFindingTarget =
  | { kind: "riskDialog"; tab: "before" | "mitigations" | "after" }
  /**
   * The implementation dialog (status, ticket, evidence — 0.21 item 30): the
   * finding's risks to browse, on each the first open mitigation or the first
   * done without evidence.
   */
  | { kind: "implementation"; focus: "firstOpen" | "firstWithoutEvidence" };

const dialogTab = (tab: "before" | "mitigations" | "after"): RiskFindingTarget => ({ kind: "riskDialog", tab });

export const RISK_FINDING_TARGET: Record<RiskFindingCode, RiskFindingTarget> = {
  unrated: dialogTab("before"),
  uncertainThreats: dialogTab("before"),
  wontNoJustification: dialogTab("mitigations"),
  treatmentNoJustification: dialogTab("mitigations"),
  transferToReview: dialogTab("mitigations"),
  reduceUnmitigated: dialogTab("mitigations"),
  selectedDismissed: dialogTab("mitigations"),
  residualMissing: dialogTab("after"),
  // Evidence is set in the implementation dialog only — the risk dialog has
  // no field for it, so the tracker warning goes there too (0.21 item 30).
  doneWithoutEvidence: { kind: "implementation", focus: "firstWithoutEvidence" },
  mitigationsOpen: { kind: "implementation", focus: "firstOpen" },
  doneWithoutEvidenceOffline: { kind: "implementation", focus: "firstWithoutEvidence" },
};

const MOSCOW_ORDER: Record<MoSCoWPriority, number> = { must: 0, should: 1, could: 2, wont: 3 };

/** Open work in the order it is done: MoSCoW first (must → should → could), then threat id. */
function byMoscowThenThreat<R extends { moscowPriority: MoSCoWPriority; threatDisplayId: string }>(risks: readonly R[]): R[] {
  return [...risks].sort(
    (a, b) =>
      (MOSCOW_ORDER[a.moscowPriority] ?? 9) - (MOSCOW_ORDER[b.moscowPriority] ?? 9) ||
      compareDisplayIds(a.threatDisplayId, b.threatDisplayId),
  );
}

export function riskFindings(
  riskData: RiskData,
  options: {
    trackerConnected?: boolean;
    /**
     * The relevance of each threat now (threat id → relevance). The stored copy
     * on the risk changes only with a risk sync; with this map a threat
     * confirmed in the Threats tab stops counting as uncertain at once.
     */
    currentRelevance?: ReadonlyMap<string, string | undefined>;
  } = {},
): RiskFinding[] {
  const risks = riskData.risks;
  const out: RiskFinding[] = [];
  const add = (code: RiskFindingCode, severity: RiskFinding["severity"], hits: typeof risks, named = false) => {
    if (hits.length === 0) return;
    out.push({
      code,
      severity,
      count: hits.length,
      ...(named && { ids: hits.map((r) => r.threatDisplayId) }),
      riskIds: hits.map((r) => r.id),
    });
  };

  add("unrated", "warning", risks.filter((r) => r.calculatedRiskBeforeMitigation === 0));
  add("wontNoJustification", "error", risks.filter((r) => r.moscowPriority === "wont" && !r.wontJustification.trim()));

  // Treatment justification is mandatory for accept / transfer / share
  const passiveTreatments = ["accept", "transfer", "share"] as const;
  add(
    "treatmentNoJustification",
    "error",
    risks.filter(
      (r) =>
        passiveTreatments.includes(r.treatment as (typeof passiveTreatments)[number]) &&
        !r.treatmentJustification?.trim(),
    ),
  );

  // ISO/SAE 21434 15.9 has no "transfer" option: a stored transfer is a
  // decision to review (confirm as share), never changed automatically.
  const vocabulary = treatmentVocabulary(riskData.configuration);
  add("transferToReview", "warning", risks.filter((r) => isTreatmentToReview(r.treatment, vocabulary)));

  // A risk to reduce needs a mitigation, at any risk value (user
  // 2026-10-30). Accept / transfer / share need none — their justification
  // is checked above; the former "high risk without mitigation" rule
  // flagged exactly those accepted risks.
  add(
    "reduceUnmitigated",
    "warning",
    risks.filter(
      (r) =>
        r.treatment === "reduce" &&
        r.selectedMitigations.filter((m) => m.status !== "rejected").length === 0 &&
        r.moscowPriority !== "wont",
    ),
    true,
  );

  // A risk to reduce needs its residual rated — the factors after
  // mitigation (user 2026-10-30, Smoke Detector SHE-D-1). Not under
  // ISO/SAE 21434: there the residual is isoRisk.residual and its absence
  // is the RESIDUAL_MISSING finding; the classic after-value stays 0.
  if (riskData.configuration?.likelihoodMethod !== "iso-21434") {
    add(
      "residualMissing",
      "warning",
      risks.filter(
        (r) =>
          r.treatment === "reduce" &&
          r.calculatedRiskBeforeMitigation > 0 &&
          !(r.calculatedRiskAfterMitigation > 0) &&
          r.moscowPriority !== "wont",
      ),
      true,
    );
  }

  add(
    "uncertainThreats",
    "warning",
    risks.filter((r) => (options.currentRelevance?.get(r.threatId) ?? r.threatRelevance) === "uncertain"),
  );
  // Dismissal design D1: a measure selected on the risk that the threat marks
  // "Not applicable" is a contradiction — reported, never deselected silently.
  // Read from the risk's copy of the proposals (the flag reaches it by sync).
  add("selectedDismissed", "warning", risks.filter(selectsDismissed), true);
  // A done status without ticket, evidence note or reference: with a tracker
  // a warning (user 2026-11-10), without one open work to see (0.21 item 30)
  // — offline a status set from an assumption stayed invisible.
  const withoutEvidence = byMoscowThenThreat(
    risks.filter((r) => r.selectedMitigations.some((m) => needsStatusEvidence(m, true))),
  );
  if (options.trackerConnected) add("doneWithoutEvidence", "warning", withoutEvidence, true);

  // Open work (0.21 item 30): selected mitigations not done yet — the rule of
  // the status tooltip (openRiskReasons). "No mitigation" stays reduceUnmitigated.
  add("mitigationsOpen", "info", byMoscowThenThreat(risks.filter((r) => openRiskReason(r) === "mitigationsOpen")), true);
  if (!options.trackerConnected) add("doneWithoutEvidenceOffline", "info", withoutEvidence, true);
  return out;
}

/** Whether the risk selects a mitigation or verification its proposals mark "Not applicable". */
export function selectsDismissed(risk: RiskData["risks"][number]): boolean {
  const dismissed = (drafts: readonly { id?: string; dismissed?: unknown }[] | undefined) =>
    new Set((drafts ?? []).flatMap((d) => (d.id && d.dismissed ? [d.id] : [])));
  const mits = dismissed(risk.proposedMitigations);
  const vers = dismissed(risk.proposedVerifications);
  return (
    risk.selectedMitigations.some((m) => !!m.id && mits.has(m.id)) ||
    (risk.selectedVerifications ?? []).some((id) => vers.has(id))
  );
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** One finding as a sentence: in the UI language with `t`, the stored English form without. */
export function riskFindingText(finding: RiskFinding, t?: Translate): string {
  const params = { count: finding.count, list: idList(finding.ids) };
  const english = RISK_FINDING_TEXT[finding.code];
  if (t) return t(`tabs.risks.findings.${finding.code}`, { ...params, defaultValue: english });
  return english.replace(/\{\{(\w+)\}\}/g, (_m, name: keyof typeof params) => String(params[name]));
}

/** Errors and warnings as sentences — for the toolbar chip and the phase indicators (open work, "info", is not among them). */
export function riskFindingLines(
  findings: readonly RiskFinding[],
  t?: Translate,
): { errors: string[]; warnings: string[] } {
  const lines = (severity: RiskFinding["severity"]) =>
    findings.filter((f) => f.severity === severity).map((f) => riskFindingText(f, t));
  return { errors: lines("error"), warnings: lines("warning") };
}
