import React, { useMemo } from "react";
import { Project } from "../../models/project-types";
import { PHASES, PhaseStatus, PhaseDefinition } from "shared";
import { Tooltip } from "@mui/material";
import { useTranslation } from "react-i18next";
import { PhaseTab } from "./phase-tab";
import { LanguageSwitcher } from "i18n";
import { PhaseId } from "../../models/phase-types";
import type { PhaseIndicators } from "../../utils/phase-indicators";

/** i18n keys of the phase tab names (phases.tab.*); PHASES' labels are the English defaults. */
const PHASE_TAB_KEY: Partial<Record<number, string>> = {
  [PhaseId.General]: "general",
  [PhaseId.Hazard]: "hazard",
  [PhaseId.DFD]: "dfd",
  [PhaseId.Assets]: "assets",
  [PhaseId.Threats]: "threats",
  [PhaseId.AttackTree]: "attackTree",
  [PhaseId.Risk]: "risk",
  [PhaseId.Documentation]: "docs",
};

// ==================== DEFAULT PHASE STATUS ====================

const DEFAULT_PHASE_STATUS: Record<number, PhaseStatus> = {
  0: "not-started",
  1: "not-started",
  2: "not-started",
  3: "not-started",
  4: "not-started",
  5: "not-started",
  6: "not-started",
  7: "not-started",
  8: "not-started",
  9: "not-started",
};

// ==================== PHASE TABS CONTAINER ====================

interface PhaseTabsProps {
  project: Project;
  activePhase: number;
  onPhaseChange: (phaseId: number) => void;
  /**
   * Stored threats that differ from what the current generation rules /
   * security goals would produce. Shown as a warning on the Threats tab so the
   * analyst notices it right after changing goals, without opening the tab.
   */
  threatDrift?: { obsolete: number; added: number; changed?: number };
  /**
   * Status and error / warning count per phase (app/utils/phase-indicators.ts;
   * the DFD's from its current validation). Without it: the stored status.
   */
  indicators?: PhaseIndicators;
  /** What the Audit entry points out (repo missing, uncommitted verifications) — chip + tooltip. */
  auditHints?: readonly string[];
  /** The project's tags select an IEC 62443-4-2 matrix → the Compliance entry (D-9). */
  complianceAvailable?: boolean;
}

export const PhaseTabs: React.FC<PhaseTabsProps> = ({
  project,
  activePhase,
  onPhaseChange,
  threatDrift,
  indicators,
  auditHints = [],
  complianceAvailable = false,
}) => {
  const { t } = useTranslation();
  const phaseStatus = indicators?.status ?? project?.phaseStatus ?? DEFAULT_PHASE_STATUS;
  // Safety gating: the Hazard phase only appears when safety relevance is on
  const safetyRelevant = project?.info?.safetyRelevant ?? false;

  // Phase labels, in PHASES' own order (already canonical — see
  // phase-types.ts PHASE_ORDER; sorting by workflow mode used to matter here
  // when Attack Tree's position depended on isHighImpact, it no longer does).
  // Audit is excluded here — it renders on the right, next to Integration,
  // unnumbered, same as Integration always has.
  const sortedPhases = useMemo(() => {
    const sorted = PHASES.filter(
      (phase) =>
        // Hide the Hazard phase unless safety analysis is enabled.
        (safetyRelevant || phase.id !== PhaseId.Hazard) &&
        phase.id !== PhaseId.Audit,
    );

    return sorted.map(
      (phase, index): PhaseDefinition & { displayLabel: string } => {
        // the names in the UI language (manual test 0.21: they stayed English)
        const key = PHASE_TAB_KEY[phase.id];
        if (phase.id === 0) {
          return { ...phase, displayLabel: key ? t(`phases.tab.${key}`, { defaultValue: phase.label }) : phase.label };
        }
        const name = key ? t(`phases.tab.${key}`, { defaultValue: phase.shortLabel }) : phase.shortLabel;
        return { ...phase, displayLabel: `${index} - ${name}` };
      },
    );
  }, [safetyRelevant, t]);

  // Badges on the tabs: General (missing project information, the TARA
  // verification under ISO/SAE 21434), the Hazard validation (user 2026-10-30), the DFD's
  // current validation and the threat generation drift; the tooltip of every
  // tab says what is behind its status (phase indicators — the same lines the
  // Overview's phase cards show).
  const BADGE_PHASES: readonly number[] = [PhaseId.General, PhaseId.Hazard, PhaseId.DFD, PhaseId.Threats, PhaseId.Risk];
  const getPhaseValidationCounts = (phaseId: number) => {
    const hints = indicators?.details[phaseId];
    if (BADGE_PHASES.includes(phaseId)) {
      const fallback =
        phaseId === PhaseId.Threats
          ? { errors: 0, warnings: (threatDrift?.obsolete ?? 0) + (threatDrift?.added ?? 0) + (threatDrift?.changed ?? 0) }
          : { errors: 0, warnings: 0 };
      return { ...(indicators?.counts[phaseId] ?? fallback), hints };
    }
    return { errors: 0, warnings: 0, hints };
  };

  return (
    <div className="bg-white border-b border-gray-200 px-6 pt-4">
      <div className="flex items-center justify-between">
        {/* Phase Tabs */}
        <div className="flex gap-1">
          {sortedPhases.map((phase) => {
            const status =
              phaseStatus[phase.id as keyof typeof phaseStatus] ??
              "not-started";
            const counts = getPhaseValidationCounts(phase.id);
            const { errors, warnings } = counts;
            const hints = counts.hints;

            return (
              <PhaseTab
                key={phase.id}
                phaseId={phase.id}
                label={phase.displayLabel}
                status={status}
                isActive={activePhase === phase.id}
                onClick={() => onPhaseChange(phase.id)}
                errorCount={errors}
                warningCount={warnings}
                warningHints={hints}
              />
            );
          })}
        </div>

        {/* Right Side: Compliance + Audit + Integration + Language Switcher */}
        <div className="flex items-center gap-3">
          {complianceAvailable && (
            <button
              onClick={() => onPhaseChange(PhaseId.Compliance)}
              data-testid="compliance-entry"
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                activePhase === PhaseId.Compliance
                  ? "bg-blue-50 text-blue-600 border border-blue-200"
                  : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
              }`}
            >
              🛡 {t("phases.entry.compliance", { defaultValue: "Compliance" })}
            </button>
          )}
          <button
            onClick={() => onPhaseChange(PhaseId.Audit)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
              activePhase === PhaseId.Audit
                ? "bg-blue-50 text-blue-600 border border-blue-200"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
            }`}
          >
            🔍 {t("phases.entry.audit", { defaultValue: "Audit" })}
            {auditHints.length > 0 && (
              <Tooltip
                title={auditHints.join("\n")}
                arrow
                placement="bottom"
                slotProps={{ tooltip: { sx: { whiteSpace: "pre-line" } } }}
              >
                <span
                  className="inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-yellow-500 rounded-full"
                  data-testid="audit-hints"
                >
                  {auditHints.length}
                </span>
              </Tooltip>
            )}
          </button>

          <button
            onClick={() => onPhaseChange(PhaseId.Integration)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
              activePhase === PhaseId.Integration
                ? "bg-blue-50 text-blue-600 border border-blue-200"
                : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
            }`}
          >
            🔗 {t("phases.entry.integration", { defaultValue: "Integration" })}
          </button>

          <LanguageSwitcher variant="dropdown" />
        </div>
      </div>
    </div>
  );
}