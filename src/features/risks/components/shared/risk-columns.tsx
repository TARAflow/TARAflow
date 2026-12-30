import React from "react";
// ==================== RISK COLUMNS ====================
// Column definitions for Risk MUI Table.
// Uses RiskColumn[] instead of GridColDef[] — no DataGrid dependency.

import { useSafetyMarks } from "../safety-marks-context";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useThreatTextDisplay } from "shared/hooks/threat-text-display";
import {
  Box,
  Chip,
  Stack,
  Typography,
  FormControl,
  Select,
  MenuItem,
  IconButton,
} from "@mui/material";
import { Edit as EditIcon, WarningAmber as WarningIcon } from "@mui/icons-material";
import { useCreditedOf, UncreditedMark } from "../credited-residual-context";
import { useConceptFindingsByRisk } from "../concept-findings-context";
import { conceptFindingText } from "../concept-finding-text";
import {
  MOSCOW_PRIORITIES,
  RISK_TREATMENTS,
  getLikelihoodColor,
} from "../../models/risk-scale-types";
import { RiskConfiguration } from "../../models/risk-config-types";
import {
  ISO_FEASIBILITY_FALLBACK,
  ISO_IMPACT_FALLBACK,
  isIsoRiskMode,
  isoFeasibilityI18nKey,
  isoImpactI18nKey,
  isoRiskValueColor,
  isoRiskValueFallback,
  isoRiskValueI18nKey,
} from "../../models/iso-risk-display";
import {
  isTreatmentToReview,
  offeredTreatments,
  treatmentFallbackLabel,
  treatmentI18nKey,
  treatmentVocabulary,
} from "../../models/risk-treatment-vocabulary";
import { Risk, getFactorDefinition } from "../../models/risk-assessment-types";
import {
  MITIGATION_STATUS_CONFIGS,
  ImplementationProgress,
  deriveImplementationProgress,
} from "../../models/risk-mitigation-types";
import {
  getFactorColor,
  getRiskColor,
  getRiskLabel,
} from "../../services/risk-calculation-service";
import { resolveMitigationDrafts } from "../../../threats/services/threat-catalog-service";
import { SRSL_COLORS } from "./srsl-badge";
import type { Srsl, AttackPotentialBand } from "../../models/en50742-approach-a-core";
import {
  formatMandatedControlLabel,
  clauseFromMandatedId,
} from "../../models/en50742-approach-a-core";
import type { StrideCategory, DataColumn, FeasibilityBandLevel } from "shared";
// ~10 tooltips per row: mount them on first hover only (see lazy-tooltip.tsx).
import { LazyTooltip as Tooltip, hasEn50742Overlay } from "shared";
import { textWidth } from "shared/utils/text-width";

// ==================== COLUMN TYPE ====================

// ── Implementation progress display config (UI-only) ──────────────────────
const IMPLEMENTATION_DISPLAY: Record<
  ImplementationProgress,
  { label: string; color: string; icon: string }
> = {
  open: { label: "Open", color: "#9ca3af", icon: "⚪" },
  not_started: { label: "Not Started", color: "#9ca3af", icon: "⚪" },
  in_progress: { label: "In Progress", color: "#3b82f6", icon: "🔵" },
  in_review: { label: "In Review", color: "#7c3aed", icon: "🟣" },
  partial: { label: "Partial", color: "#f97316", icon: "🟡" },
  implemented: { label: "Implemented", color: "#22c55e", icon: "🟢" },
  verified: { label: "Verified", color: "#16a34a", icon: "✅" },
  rejected: { label: "Rejected", color: "#ef4444", icon: "🔴" },
};

/**
 * A risk table column.
 *
 * The contract itself is generic and lives in shared (DataColumn<T>) so the
 * Attack Tree tab can define its own columns against the same table. This alias
 * keeps every existing reference to RiskColumn working.
 */
export type RiskColumn = DataColumn<Risk>;

// ==================== CONSTANTS ====================

const STRIDE_COLORS: Record<StrideCategory, string> = {
  S: "#ef4444",
  T: "#f97316",
  R: "#eab308",
  I: "#22c55e",
  D: "#3b82f6",
  E: "#a855f7",
};

const TREATMENT_MAP = new Map(RISK_TREATMENTS.map((tr) => [tr.value, tr]));

// ── Stable sub-components (defined outside hook to prevent re-mounting) ──────

interface FactorTooltipContentProps {
  lines: string;
  label: string | null;
  color: string | null;
}

const FactorTooltipContent: React.FC<FactorTooltipContentProps> = ({
  lines,
  label,
  color,
}) => {
  const { t } = useTranslation();
  return (
  <Box sx={{ whiteSpace: "pre-line" }}>
    <Typography variant="caption" fontWeight="bold" display="block" mb={0.5}>
      {t("tabs.risks.columns.factorBreakdown", {
        defaultValue: "Factor Breakdown",
      })}
    </Typography>
    {lines}
    {label && (
      <Box sx={{ mt: 1, pt: 1, borderTop: "1px solid rgba(255,255,255,0.3)" }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Box
            sx={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              bgcolor: color ?? "grey.400",
              border: "1px solid rgba(255,255,255,0.5)",
            }}
          />
          <Typography variant="caption" fontWeight="bold">
            {label}
          </Typography>
        </Stack>
      </Box>
    )}
  </Box>
  );
};

interface RiskChipProps {
  value: number;
  /** Chip color — the level on the axis the value belongs to (MT-3). */
  color: string;
  tooltipLines: string;
  tooltipLabel: string | null;
  tooltipColor: string | null;
}

const RiskChipCell: React.FC<RiskChipProps> = ({
  value,
  color,
  tooltipLines,
  tooltipLabel,
  tooltipColor,
}) => (
  <Tooltip
    title={
      <FactorTooltipContent
        lines={tooltipLines}
        label={tooltipLabel}
        color={tooltipColor}
      />
    }
    arrow
  >
    <Chip
      label={value > 0 ? value.toFixed(1) : "–"}
      size="small"
      sx={{
        bgcolor: color,
        color: "white",
        fontWeight: "bold",
        cursor: "help",
        minWidth: 40,
      }}
    />
  </Tooltip>
);

// ISO/SAE 21434 cells (conformance plan 3a-2): risk value 1–5 and the two
// level inputs of matrix H.8 instead of `I × L` (decision 20 E4).
const IsoValueCell: React.FC<{
  value?: number;
  explanation?: string;
  testId?: string;
}> = ({ value, explanation, testId }) => {
  const { t } = useTranslation();
  if (!value) {
    return (
      <Typography variant="body2" color="text.disabled" sx={{ fontSize: "0.8rem" }}>
        –
      </Typography>
    );
  }
  return (
    <Tooltip title={explanation ?? ""} arrow>
      <Chip
        data-testid={testId}
        label={`${value} · ${t(isoRiskValueI18nKey(value), { defaultValue: isoRiskValueFallback(value) })}`}
        size="small"
        sx={{
          bgcolor: isoRiskValueColor(value),
          color: "white",
          fontWeight: "bold",
          cursor: "help",
          minWidth: 32,
          fontSize: "0.7rem",
        }}
      />
    </Tooltip>
  );
};

const IsoLevelCell: React.FC<{ label?: string }> = ({ label }) =>
  label ? (
    <Typography variant="body2" sx={{ fontSize: "0.75rem" }}>
      {label}
    </Typography>
  ) : (
    <Typography variant="body2" color="text.disabled" sx={{ fontSize: "0.8rem" }}>
      –
    </Typography>
  );

// EN 50742 SRSL cell — categorical Table B.6 output (band × severity), shown
// only for en-50742-a projects. `null` (project is en-50742-a but SRSL not yet
// determined: no exposure anchor, EL/AC unrated, or no severity asset) renders
// a muted dash, never a fake SRSL0.
const SrslChipCell: React.FC<{
  srsl?: Srsl | null;
  apBand?: AttackPotentialBand | null;
}> = ({ srsl }) => {
  const { t } = useTranslation();
  if (!srsl) {
    return (
      <Tooltip
        title={t("tabs.risks.columns.srslPending", {
          defaultValue: "Not yet determined (no exposure anchor or severity)",
        })}
      >
        <Typography variant="body2" color="text.disabled">
          –
        </Typography>
      </Tooltip>
    );
  }
  return (
    <Chip
      label={srsl}
      size="small"
      sx={{
        bgcolor: SRSL_COLORS[srsl],
        color: "white",
        fontWeight: "bold",
        minWidth: 56,
      }}
    />
  );
};

// ==================== HOOK ====================

interface UseRiskColumnsProps {
  configuration: RiskConfiguration;
  onEdit: (risk: Risk, groupRisks?: Risk[]) => void;
  groupRisks?: Risk[];
  onPriorityChange: (
    riskId: string,
    priority: string,
    justification?: string,
  ) => void;
  onTreatmentChange: (riskId: string, treatment: string) => void;
  /** Opens the RiskMitigationStatusDialog for the clicked risk */
  onImplementationClick?: (risk: Risk) => void;
  readOnly?: boolean;
  showJustification?: boolean;
  /** Leveled DFD (6e): threats flagged for review after a regeneration. */
  reviewThreatIds?: ReadonlySet<string>;
}

export const useRiskColumns = ({
  configuration,
  onEdit,
  groupRisks,
  onPriorityChange,
  onTreatmentChange,
  onImplementationClick,
  readOnly = false,
  showJustification = false,
  reviewThreatIds,
}: UseRiskColumnsProps): RiskColumn[] => {
  const { t } = useTranslation();
  // 0.22 item 5b: catalogue texts in the UI language (display only)
  const show = useThreatTextDisplay();
  // ISO 21434 plan Phase 4 (P4-2): goal / claim warnings next to the treatment.
  const conceptFindings = useConceptFindingsByRisk();
  // The residual risk that counts (multi-project TARA I7 (4)).
  const creditedOf = useCreditedOf();
  // EN 50742 (patch 29): safety-relevant risks, A and B alike.
  const { relevantThreatIds } = useSafetyMarks();

  return useMemo(() => {
    // ── Factor breakdown tooltip helper ────────────────────────────────────
    // Risk level word of the configured scale ("High" …) in the UI language.
    const riskLevelWord = (label: string) =>
      label === "-"
        ? label
        : t(`risks.scales.impact.${label.toLowerCase().replace(/ /g, "_")}`, {
            defaultValue: label,
          });
    const factorTooltip = (risk: Risk, mitigated = false) => {
      const ratings = mitigated
        ? creditedOf(risk).mitigatedFactorRatings
        : risk.factorRatings;
      const value = mitigated
        ? creditedOf(risk).riskAfter
        : risk.calculatedRiskBeforeMitigation;
      if (!ratings?.length)
        return {
          lines: t("tabs.risks.dialog.notRated", { defaultValue: "Not rated" }),
          value,
          color: null,
          label: null,
        };
      const lines = ratings
        .map((r) => {
          const def = getFactorDefinition(
            r.factorId,
            configuration.customFactors,
          );
          if (!def) return null;
          const name = t(`risks.factors.${def.id}.name`, {
            defaultValue: def.name,
          });
          return `${name}: ${r.value > 0 ? r.value.toFixed(1) : "-"}`;
        })
        .filter(Boolean)
        .join("\n");
      return {
        lines,
        value,
        color: getRiskColor(value, configuration),
        label: riskLevelWord(getRiskLabel(value, configuration)),
      };
    };

    // ── Risk score chip — uses stable RiskChipCell defined outside hook ────────
    // (inline component definitions inside useMemo cause React to re-mount on every render)

    // ── Base columns ────────────────────────────────────────────────────────
    const cols: RiskColumn[] = [
      {
        id: "threatId",
        header: t("tabs.risks.columns.threatId", { defaultValue: "T-ID" }),
        // Imported threats carry the instance prefix ("SDC1:SB-DF7-D-IN-1",
        // manual test 2026-11-15) — wide enough for the whole id.
        width: 150,
        renderCell: (risk) => (
          <Tooltip
            title={
              reviewThreatIds?.has(risk.threatId)
                ? `${risk.threatDisplayId} — ${t("tabs.risks.threatReview", {
                    defaultValue: "threat changed by a regeneration: review the rating",
                  })}`
                : risk.threatDisplayId
            }
            placement="top"
          >
            <Chip
              label={risk.threatDisplayId}
              size="small"
              data-testid={reviewThreatIds?.has(risk.threatId) ? "risk-threat-review" : undefined}
              sx={{
                ...(reviewThreatIds?.has(risk.threatId)
                  ? { outline: "2px solid #d97706", outlineOffset: 1 }
                  : {}),
                bgcolor: STRIDE_COLORS[risk.strideCategory] ?? "#9ca3af",
                color: "white",
                fontWeight: "bold",
                fontSize: "0.7rem",
                maxWidth: 170,
                "& .MuiChip-label": {
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                },
              }}
            />
          </Tooltip>
        ),
      },
      {
        id: "threatDescription",
        header: t("tabs.risks.columns.threat", { defaultValue: "Threat" }),
        flex: 1,
        minWidth: 120,
        renderCell: (risk) => (
          <Tooltip title={show(risk.threatId, "threatDescription", risk.threatDescription)}>
            <Typography
              variant="body2"
              sx={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontSize: "0.8rem",
              }}
            >
              {show(risk.threatId, "threatDescription", risk.threatDescription) || "–"}
            </Typography>
          </Tooltip>
        ),
      },
    ];

    const iso = isIsoRiskMode(configuration);
    const isoImpact = (risk: Risk) =>
      risk.isoRisk
        ? t(isoImpactI18nKey(risk.isoRisk.impact), {
            defaultValue: ISO_IMPACT_FALLBACK[risk.isoRisk.impact],
          })
        : undefined;
    const isoFeas = (level?: FeasibilityBandLevel) =>
      level
        ? t(isoFeasibilityI18nKey(level), { defaultValue: ISO_FEASIBILITY_FALLBACK[level] })
        : undefined;
    const isoExplain = (risk: Risk, residual: boolean) => {
      const r = risk.isoRisk;
      if (!r) return undefined;
      const residualValue = residual ? creditedOf(risk).isoResidual : undefined;
      const f = residual ? residualValue?.feasibility : r.feasibility;
      const v = residual ? residualValue?.value : r.value;
      if (!f || !v) return undefined;
      const word = t(isoRiskValueI18nKey(v), { defaultValue: isoRiskValueFallback(v) });
      return t("tabs.risks.iso.explain", {
        impact: isoImpact(risk),
        feasibility: isoFeas(f),
        value: v,
        word,
        defaultValue: `Impact ${isoImpact(risk)} × feasibility ${isoFeas(f)} → risk ${v} · ${word} (ISO/SAE 21434 Annex H.8)`,
      });
    };

    if (iso) {
      cols.push(
        {
          id: "impact",
          header: t("tabs.risks.columns.impact", { defaultValue: "Impact" }),
          width: 90,
          align: "center",
          renderCell: (risk) => <IsoLevelCell label={isoImpact(risk)} />,
        },
        {
          id: "likelihood",
          header: t("tabs.risks.columns.feasibility", { defaultValue: "Feasibility" }),
          width: 90,
          align: "center",
          renderCell: (risk) => <IsoLevelCell label={isoFeas(risk.isoRisk?.feasibility)} />,
        },
        {
          id: "riskBefore",
          header: t("tabs.risks.columns.riskValue", { defaultValue: "Risk (1–5)" }),
          width: 100,
          align: "center",
          renderCell: (risk) => (
            <IsoValueCell
              value={risk.isoRisk?.value}
              explanation={isoExplain(risk, false)}
              testId="iso-risk-value"
            />
          ),
        },
      );
    } else cols.push(
      {
        id: "impact",
        header: t("tabs.risks.columns.impact", { defaultValue: "Impact" }),
        width: 80,
        align: "center",
        renderCell: (risk) => {
          const d = factorTooltip(risk, false);
          return (
            <RiskChipCell
              value={risk.calculatedImpact}
              color={getFactorColor(risk.calculatedImpact, configuration.scale)}
              tooltipLines={d.lines}
              tooltipLabel={d.label}
              tooltipColor={d.color}
            />
          );
        },
      },
      {
        id: "likelihood",
        header: t("tabs.risks.columns.likelihood", {
          defaultValue: "Likelihood",
        }),
        width: 80,
        align: "center",
        renderCell: (risk) => {
          const d = factorTooltip(risk, false);
          return (
            <RiskChipCell
              value={risk.calculatedLikelihood}
              color={getLikelihoodColor(
                risk.calculatedLikelihood,
                configuration.scale,
                configuration.roundingMethod,
              )}
              tooltipLines={d.lines}
              tooltipLabel={d.label}
              tooltipColor={d.color}
            />
          );
        },
      },
      {
        id: "riskBefore",
        header: t("tabs.risks.columns.riskBefore", { defaultValue: "Risk" }),
        width: 80,
        align: "center",
        renderCell: (risk) => {
          const d = factorTooltip(risk, false);
          return (
            <RiskChipCell
              value={risk.calculatedRiskBeforeMitigation}
              color={getRiskColor(risk.calculatedRiskBeforeMitigation, configuration)}
              tooltipLines={d.lines}
              tooltipLabel={d.label}
              tooltipColor={d.color}
            />
          );
        },
      },
    );
    //}

    // ── Safety-relevant (EN 50742, A and B; patch 29) — a mark, no calculation ─
    if (relevantThreatIds) {
      cols.push({
        id: "safetyRelevant",
        header: t("tabs.risks.columns.safetyRelevant", { defaultValue: "Safety" }),
        width: 70,
        align: "center",
        renderCell: (risk) =>
          relevantThreatIds.has(risk.threatId) ? (
            <Tooltip
              title={t("tabs.risks.columns.safetyRelevantTooltip", {
                defaultValue: "EN 50742 relevant: on an interface or data flow of the safety zone / on a path to a safety function",
              })}
            >
              <Chip
                size="small"
                color="warning"
                variant="outlined"
                label={t("tabs.risks.columns.safetyRelevantYes", { defaultValue: "safety" })}
                data-testid="risk-safety-relevant"
              />
            </Tooltip>
          ) : (
            <span
              aria-label={t("tabs.risks.columns.notSafetyRelevant", {
                defaultValue: "not safety-relevant",
              })}
            >
              –
            </span>
          ),
      });
    }

    // ── SRSL (EN 50742 Approach A) — categorical safety-security level ───────
    if (hasEn50742Overlay(configuration)) {
      cols.push({
        id: "srsl",
        header: t("tabs.risks.columns.srsl", { defaultValue: "SRSL" }),
        width: 70,
        align: "center",
        renderCell: (risk) => (
          <SrslChipCell
            srsl={risk.calculatedSrsl}
            apBand={risk.calculatedApBand}
          />
        ),
      });
    }

    // ── Mitigation ──────────────────────────────────────────────────────────
    cols.push({
      id: "mitigation",
      header: t("tabs.risks.columns.mitigation", {
        defaultValue: "Mitigation",
      }),
      flex: 0.5,
      minWidth: 100,
      renderCell: (risk) => {
        if (!risk.selectedMitigations.length)
          return (
            <Typography
              variant="body2"
              color="text.disabled"
              sx={{ fontSize: "0.8rem" }}
            >
              –
            </Typography>
          );

        // Resolve each selected mitigation to a display line. Catalogue entries
        // use their localized text; custom entries their notes; EN 50742
        // mandated controls (id "en50742-<clause>", not in the catalogue) are
        // recomposed from the SRSL profile at the risk's SRSL tier.
        const lines = risk.selectedMitigations.map((sel) => {
          const id = sel.id ?? "";
          const clause = clauseFromMandatedId(id);
          if (clause && risk.calculatedSrsl) {
            return (
              formatMandatedControlLabel(clause, risk.calculatedSrsl) ??
              `EN50742: ${clause}`
            );
          }
          if (!sel.id) return `[custom] ${sel.notes ?? ""}`;
          const [r] = resolveMitigationDrafts([
            { id: sel.id, notes: sel.notes },
          ]);
          return `${sel.id}: ${r?.text ?? ""}`;
        });

        const displayText = lines[0] ?? "";
        // Status is shown in its own table column — no need to repeat it here.
        const tooltipText = lines.join("\n");

        return (
          <Tooltip
            title={
              <Box sx={{ whiteSpace: "pre-line", maxWidth: 360 }}>
                {tooltipText}
              </Box>
            }
            placement="top"
          >
            <Typography
              variant="body2"
              sx={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontSize: "0.8rem",
              }}
            >
              {lines.length > 1
                ? `${displayText} (+${lines.length - 1})`
                : displayText}
            </Typography>
          </Tooltip>
        );
      },
    });

    // ── Risk after ──────────────────────────────────────────────────────────
    if (iso) cols.push({
      id: "riskAfter",
      header: t("tabs.risks.columns.riskValueAfter", { defaultValue: "Residual (1–5)" }),
      width: 100,
      align: "center",
      renderCell: (risk) => {
        const credited = creditedOf(risk);
        return (
          <Box sx={{ display: "inline-flex", alignItems: "center" }}>
            <IsoValueCell
              value={credited.isoResidual?.value}
              explanation={isoExplain(risk, true)}
              testId="iso-risk-residual"
            />
            <UncreditedMark credited={credited} />
          </Box>
        );
      },
    });
    else cols.push({
      id: "riskAfter",
      header: t("tabs.risks.columns.riskAfter", {
        defaultValue: "Risk (After)",
      }),
      width: 80,
      align: "center",
      renderCell: (risk) => {
        const credited = creditedOf(risk);
        if (!credited.riskAfter)
          return (
            <Typography
              variant="body2"
              color="text.disabled"
              sx={{ fontSize: "0.8rem" }}
            >
              –
            </Typography>
          );
        const d = factorTooltip(risk, true);
        return (
          <Box sx={{ display: "inline-flex", alignItems: "center" }}>
            <RiskChipCell
              value={credited.riskAfter}
              color={getRiskColor(credited.riskAfter, configuration)}
              tooltipLines={d.lines}
              tooltipLabel={d.label}
              tooltipColor={d.color}
            />
            <UncreditedMark credited={credited} />
          </Box>
        );
      },
    });

    // ── Treatment ────────────────────────────────────────────────────────────
    // As wide as its longest label (2026-11-27: as a flex column it took as
    // much room as the description): the chip of the longest treatment of the
    // vocabulary, the concept marker beside it and the cell padding.
    const treatmentVocab = treatmentVocabulary(configuration);
    const longestTreatment = Math.max(
      ...offeredTreatments(treatmentVocab, "transfer").map((tr) =>
        textWidth(
          t(`${treatmentI18nKey(tr.value, treatmentVocab)}.label`, {
            defaultValue: treatmentFallbackLabel(tr.value, treatmentVocab),
          }),
          0.65 * 16,
        ),
      ),
    );
    cols.push({
      id: "treatment",
      header: t("tabs.risks.columns.treatment", { defaultValue: "Treatment" }),
      // chip label padding 2 × 8, marker 16 + gap 4, cell padding 2 × 8, slack
      width: longestTreatment + 16 + 20 + 16 + 4,
      renderCell: (risk) => {
        const tr = TREATMENT_MAP.get(risk.treatment);
        if (!tr) return null;
        const vocabulary = treatmentVocabulary(configuration);
        const key = treatmentI18nKey(risk.treatment, vocabulary);
        const label = t(`${key}.label`, {
          defaultValue: treatmentFallbackLabel(risk.treatment, vocabulary),
        });
        // ISO: a stored "transfer" is a decision to review (dashed border).
        const toReview = isTreatmentToReview(risk.treatment, vocabulary);
        const chip = (
          <Tooltip
            title={t(`${key}.description`, {
              defaultValue: tr.description,
            })}
          >
            <Chip
              label={label}
              size="small"
              data-testid={toReview ? "treatment-to-review" : undefined}
              sx={{
                bgcolor: tr.color,
                color: "white",
                fontSize: "0.65rem",
                height: 20,
                cursor: "default",
                ...(toReview
                  ? { outline: "2px dashed #d97706", outlineOffset: 1 }
                  : {}),
              }}
            />
          </Tooltip>
        );
        const findings = conceptFindings?.get(risk.id) ?? [];
        if (findings.length === 0) return chip;
        return (
          <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
            {chip}
            <Tooltip
              title={findings
                .map((f) => conceptFindingText(f, t, () => risk.threatDisplayId))
                .join(" · ")}
            >
              <WarningIcon
                fontSize="small"
                sx={{ color: "#d97706", fontSize: 16 }}
                data-testid={`concept-marker-${risk.id}`}
              />
            </Tooltip>
          </Box>
        );
      },
    });

    // ── MoSCoW priority (inline select or read-only chip) ──────────────────
    cols.push({
      id: "moscowPriority",
      header: t("tabs.risks.columns.priority", { defaultValue: "Priority" }),
      width: 120,
      align: "center" as const,
      renderCell: (risk) => {
        const current = MOSCOW_PRIORITIES.find(
          (p) => p.value === risk.moscowPriority,
        );
        if (readOnly) {
          return (
            <Box sx={{ display: "flex", justifyContent: "center" }}>
              <Chip
                label={t(`risks.moscow.${risk.moscowPriority}.label`, {
                  defaultValue: current?.label ?? risk.moscowPriority,
                })}
                size="small"
                sx={{
                  bgcolor: current?.color ?? "#6b7280",
                  color: "white",
                  fontSize: "0.65rem",
                }}
              />
            </Box>
          );
        }
        return (
          <FormControl size="small" fullWidth>
            <Select
              value={risk.moscowPriority}
              onChange={(e) => onPriorityChange(risk.id, e.target.value)}
              size="small"
              sx={{ fontSize: "0.75rem", "& .MuiSelect-select": { py: 0.5 } }}
            >
              {MOSCOW_PRIORITIES.map((p) => (
                <MenuItem key={p.value} value={p.value}>
                  <Chip
                    label={t(`risks.moscow.${p.value}.label`, {
                      defaultValue: p.label,
                    })}
                    size="small"
                    sx={{
                      bgcolor: p.color,
                      color: "white",
                      fontSize: "0.65rem",
                    }}
                  />
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        );
      },
    });

    // ── Implementation Status (derived, clickable) ──────────────────────────
    cols.push({
      id: "implementation",
      header: t("tabs.risks.columns.implementation", {
        defaultValue: "Implementation",
      }),
      width: 140,
      align: "center" as const,
      stopRowClick: true,
      onCellClick:
        onImplementationClick && !readOnly ? onImplementationClick : undefined,
      renderCell: (risk) => {
        const impl = deriveImplementationProgress(risk.selectedMitigations);
        const config = IMPLEMENTATION_DISPLAY[impl];

        return (
          <Box sx={{ display: "flex", justifyContent: "center" }}>
            <Tooltip
              placement="top"
              slotProps={{ tooltip: { sx: { maxWidth: 500 } } }}
              title={
                <Box>
                  <Typography
                    variant="caption"
                    fontWeight="bold"
                    gutterBottom
                    display="block"
                  >
                    {t(`risks.implementation.${impl}.label`, {
                      defaultValue: config.label,
                    })}
                  </Typography>
                  <Stack spacing={0.5}>
                    {risk.selectedMitigations.map((m) => {
                      const draft = risk.proposedMitigations?.find(
                        (p) => p.id === m.id,
                      );
                      const id = m.id ?? "custom";
                      const text = draft?.isCustom
                        ? `[custom] ${draft.notes ?? ""}`
                        : (draft?.text ?? "");
                      const shortText =
                        text.length > 50 ? text.slice(0, 50) + "…" : text;
                      const statusConf = MITIGATION_STATUS_CONFIGS.find(
                        (s) => s.value === m.status,
                      );
                      const icon = statusConf?.icon ?? "⚪";
                      const statusColor = statusConf?.color ?? "#9ca3af";
                      return (
                        <Stack
                          key={id}
                          direction="row"
                          spacing={1}
                          alignItems="center"
                        >
                          <Typography
                            variant="caption"
                            sx={{
                              minWidth: 70,
                              fontWeight: 600,
                              flexShrink: 0,
                            }}
                          >
                            {id}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              flex: 1,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {shortText}
                          </Typography>
                          {/* Ticket key if linked */}
                          {m.ticketId && (
                            <Typography
                              variant="caption"
                              sx={{
                                fontFamily: "monospace",
                                fontSize: "0.65rem",
                                color: "#93c5fd",
                                flexShrink: 0,
                              }}
                            >
                              {m.ticketId}
                            </Typography>
                          )}
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 0.25,
                              flexShrink: 0,
                            }}
                          >
                            <Box
                              sx={{
                                width: 8,
                                height: 8,
                                borderRadius: "50%",
                                bgcolor: statusColor,
                                flexShrink: 0,
                              }}
                            />
                            <Typography
                              variant="caption"
                              sx={{ whiteSpace: "nowrap", color: statusColor }}
                            >
                              {icon} {m.status}
                            </Typography>
                          </Box>
                        </Stack>
                      );
                    })}
                  </Stack>
                </Box>
              }
            >
              <Chip
                label={`${config.icon} ${t(
                  `risks.implementation.${impl}.label`,
                  { defaultValue: config.label },
                )}`}
                size="small"
                sx={{
                  bgcolor: config.color,
                  color: "white",
                  fontSize: "0.65rem",
                  cursor:
                    onImplementationClick && !readOnly ? "pointer" : "default",
                  "&:hover":
                    onImplementationClick && !readOnly
                      ? { filter: "brightness(0.9)" }
                      : {},
                }}
              />
            </Tooltip>
          </Box>
        );
      },
    });

    // ── Justification (Won't table only) ───────────────────────────────────
    if (showJustification) {
      cols.push({
        id: "justification",
        header: t("tabs.risks.columns.justification", {
          defaultValue: "Justification",
        }),
        flex: 1,
        minWidth: 180,
        renderCell: (risk) => {
          const text = risk.wontJustification?.trim();
          const missing = !text;
          return (
            <Tooltip title={text ?? ""} placement="top">
              <Typography
                variant="body2"
                sx={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontSize: "0.8rem",
                  color: missing ? "error.main" : "text.primary",
                  fontStyle: missing ? "italic" : "normal",
                }}
              >
                {missing
                  ? t("tabs.risks.noJustification", {
                      defaultValue: "Missing justification!",
                    })
                  : text}
              </Typography>
            </Tooltip>
          );
        },
      });
    }

    // ── Assessment Rationale (Before / After chips; tooltip per chip) ───────
    cols.push({
      id: "assessmentRationale",
      header: t("tabs.risks.columns.assessmentRationale", {
        defaultValue: "Rationale",
      }),
      width: 130,
      align: "center",
      renderCell: (risk) => {
        const before = risk.riskBeforeRationale?.trim();
        const after = risk.riskAfterRationale?.trim();
        // Empty when neither rationale exists — no placeholder noise.
        if (!before && !after) return null;
        return (
          <Stack
            direction="row"
            spacing={0.5}
            justifyContent="center"
            flexWrap="wrap"
            useFlexGap
          >
            {before && (
              <Tooltip title={before} placement="top">
                <Chip
                  label={t("tabs.risks.rationaleBefore", {
                    defaultValue: "Before",
                  })}
                  size="small"
                  variant="outlined"
                  sx={{ fontSize: 10, height: 20 }}
                />
              </Tooltip>
            )}
            {after && (
              <Tooltip title={after} placement="top">
                <Chip
                  label={t("tabs.risks.rationaleAfter", {
                    defaultValue: "After",
                  })}
                  size="small"
                  variant="outlined"
                  sx={{ fontSize: 10, height: 20 }}
                />
              </Tooltip>
            )}
          </Stack>
        );
      },
    });

    // ── Actions ─────────────────────────────────────────────────────────────
    cols.push({
      id: "actions",
      header: "",
      width: 40,
      align: "center",
      renderCell: (risk) => (
        <Tooltip title={t("common.edit", { defaultValue: "Edit" })}>
          <IconButton size="small" onClick={() => onEdit(risk, groupRisks)}>
            <EditIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ),
    });

    return cols;
  }, [
    configuration,
    t,
    onEdit,
    groupRisks,
    onPriorityChange,
    onTreatmentChange,
    onImplementationClick,
    readOnly,
    showJustification,
    reviewThreatIds,
    conceptFindings,
    creditedOf,
    relevantThreatIds,
    show,
  ]);
};