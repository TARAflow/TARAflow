import React, { useEffect, useMemo } from "react";
import {
  isIsoRiskMode,
  isoRiskValueFallback,
  isoRiskValueI18nKey,
  isoValueCounts,
} from "../models/iso-risk-display";
import { useTranslation } from "react-i18next";
import { Stack, Chip, Tooltip } from "@mui/material";
import {
  Security as TrustBoundaryIcon,
  SwapHoriz as DataFlowIcon,
  SettingsInputComponent as InterfaceIcon,
} from "@mui/icons-material";
import { Risk } from "../models/risk-assessment-types";
import { RiskConfiguration } from "../models/risk-config-types";
import { MoSCoWPriority } from "../models/risk-scale-types";
import { RiskFilters } from "./risk-filters";
import { useAccordionState } from "../hooks/shared/use-accordion-state";
import { useRiskGrouping } from "../hooks/use-risk-grouping";
import { useRiskColumns } from "./shared/risk-columns";
import {
  GenericAccordion,
  InnerHeader,
  OuterHeader,
  ThreatReference,
} from "shared";
import { RiskTable } from "./shared/risk-table";
import { ProgressChip } from "./shared/progress-chip";
import { RISK_SCALES } from "../models/risk-scale-types";
import { formatElementId } from "../utils/risk-formatting";

interface InteractionRiskViewProps {
  risks: Risk[];
  threats: ThreatReference[];
  configuration: RiskConfiguration;

  showFilters?: boolean;
  filters: {
    searchText: string;
    priorityFilter: MoSCoWPriority | "";
    treatmentFilter: string;
    riskLevelFilter: number | "";
  };
  onSearchTextChange: (text: string) => void;
  onPriorityFilterChange: (priority: MoSCoWPriority | "") => void;
  onRiskLevelFilterChange: (level: number | "") => void;
  onClearFilters: () => void;
  filteredCount: number;
  /** All risks the tab can show, filters aside (incl. attack-path risks). */
  totalCount?: number;

  onEdit: (risk: Risk) => void;
  onPriorityChange: (
    riskId: string,
    priority: string,
    justification?: string,
  ) => void;
  onTreatmentChange: (riskId: string, treatment: string) => void;
  onImplementationClick?: (risk: Risk) => void;
}

export const InteractionRiskView: React.FC<InteractionRiskViewProps> = ({
  risks,
  threats,
  configuration,
  showFilters = false,
  filters,
  onSearchTextChange,
  onPriorityFilterChange,
  onRiskLevelFilterChange,
  onClearFilters,
  filteredCount,
  totalCount,
  onEdit,
  onPriorityChange,
  onTreatmentChange,
  onImplementationClick,
}) => {
  const { t } = useTranslation();

  const {
    expanded: expandedTables,
    toggle: toggleTable,
    ensureKeys: ensureTableKeys,
  } = useAccordionState({
    storageKey: "risk-table-expanded-tables",
    defaultExpanded: true,
  });

  const { expanded: expandedElements, toggle: toggleElement } =
    useAccordionState({
      storageKey: "risk-table-expanded-elements",
      defaultExpanded: false,
    });

  useEffect(() => {
    const tableKeys = risks.map((risk) => {
      const threat = threats.find((t) => t.id === risk.threatId);
      return threat?.trustBoundaryId || "external";
    });

    const keys = [...tableKeys];
    if (interfaceRisks && interfaceRisks.length > 0) {
      keys.push("interfaces");
    }

    ensureTableKeys([...tableKeys, "interfaces"]);
  }, [risks.length, threats.length, ensureTableKeys]);

  const { groupedByTrustBoundary, interfaceRisks } = useRiskGrouping(
    risks,
    threats,
    false,
  );

  // ── Accordion header helpers (same as element view) ──────────────────
  const scale = configuration.scale;
  const rounding = configuration.roundingMethod;

  const getTopRiskLevels = (risks: Risk[]) => {
    // ISO/SAE 21434 (3a-2/136): counts per risk value 1–5 with its word.
    if (isIsoRiskMode(configuration)) {
      return isoValueCounts(risks, (v) =>
        t(isoRiskValueI18nKey(v), { defaultValue: isoRiskValueFallback(v) }),
      );
    }
    const scaleConfig = RISK_SCALES[scale];
    const counts = new Array(scaleConfig.levels.length).fill(0);
    for (const r of risks) {
      if (r.calculatedRiskBeforeMitigation <= 0) continue;
      const v = r.calculatedRiskBeforeMitigation;
      const idx =
        rounding === "ceil"
          ? Math.min(Math.max(Math.ceil(v) - 1, 0), counts.length - 1)
          : Math.min(Math.max(Math.round(v) - 1, 0), counts.length - 1);
      counts[idx]++;
    }
    return scaleConfig.levels
      .map((lvl, i) => ({
        label: lvl.label,
        color: lvl.color,
        count: counts[i],
      }))
      .filter((l) => l.count > 0)
      .reverse()
      .slice(0, 2);
  };

  const getBorderColor = (risks: Risk[]) => {
    const assessed = risks.filter(
      (r) => r.calculatedRiskBeforeMitigation > 0,
    ).length;
    if (!risks.length) return "#9ca3af";
    if (assessed === risks.length) return "#16a34a";
    if (assessed > 0) return "#d97706";
    return "#9ca3af";
  };

  const getProgressTooltip = (risks: Risk[]) => {
    const assessed = risks.filter(
      (r) => r.calculatedRiskBeforeMitigation > 0,
    ).length;
    const implemented = risks.filter((r) =>
      r.selectedMitigations.some(
        (m) => m.status === "implemented" || m.status === "verified",
      ),
    ).length;
    return `${assessed} assessed  ·  ${implemented} with implemented mitigations`;
  };

  const riskHeaderSlot = (risks: Risk[]) => (
    <Stack direction="row" spacing={0.5} alignItems="center">
      {getTopRiskLevels(risks).map((lvl) => (
        <Chip
          key={lvl.label}
          label={`${t(
                        `risks.scales.impact.${lvl.label.toLowerCase().replace(/ /g, "_")}`,
                        { defaultValue: lvl.label },
                      )} ×${lvl.count}`}
          size="small"
          sx={{
            height: 18,
            fontSize: "0.65rem",
            bgcolor: `${lvl.color}20`,
            color: lvl.color,
            border: `1px solid ${lvl.color}`,
            cursor: "default",
          }}
        />
      ))}
      <Tooltip title={getProgressTooltip(risks)} placement="top">
        <Chip
          label={`${risks.filter((r) => r.calculatedRiskBeforeMitigation > 0).length}/${risks.length}`}
          size="small"
          sx={{
            height: 18,
            fontSize: "0.65rem",
            cursor: "default",
            bgcolor:
              getBorderColor(risks) === "#16a34a" ? "#f0fdf4" : "#f9fafb",
            color: getBorderColor(risks) === "#16a34a" ? "#16a34a" : "#6b7280",
            border: `1px solid ${getBorderColor(risks)}`,
          }}
        />
      </Tooltip>
    </Stack>
  );

  // Leveled DFD (6e): risks whose threat a regeneration flagged for review.
  const reviewThreatIds = useMemo(
    () => new Set(threats.filter((th) => th.review).map((th) => th.id)),
    [threats],
  );
  const columns = useRiskColumns({
    reviewThreatIds,
    configuration,
    onEdit,
    onPriorityChange,
    onTreatmentChange,
    onImplementationClick,
  });

  return (
    <>
      {/* Filters */}
      <RiskFilters
        searchText={filters.searchText}
        priorityFilter={filters.priorityFilter}
        riskLevelFilter={filters.riskLevelFilter}
        scale={configuration.scale}
        onSearchTextChange={onSearchTextChange}
        onPriorityFilterChange={onPriorityFilterChange}
        onRiskLevelFilterChange={onRiskLevelFilterChange}
        onClear={onClearFilters}
        show={showFilters}
        filteredCount={filteredCount}
        totalCount={totalCount ?? risks.length}
      />

      {/* Trust Boundary Groups */}
      {groupedByTrustBoundary.map((group) => (
        <GenericAccordion
          key={group.id}
          id={group.id}
          expanded={expandedTables[group.id] ?? false}
          onToggle={toggleTable}
          level="outer"
          sx={{ borderLeft: `4px solid ${getBorderColor(group.risks)}` }}
          title={
            <OuterHeader
              icon={<TrustBoundaryIcon color="primary" />}
              code={group.displayIdentifier}
              title={group.name}
              rightSlot={riskHeaderSlot(group.risks)}
            />
          }
        >
          {/* Only render content when expanded */}
          {expandedTables[group.id] && (
            <>
              {/* DataFlow Groups */}
              {group.dataFlows && group.dataFlows.length > 0 ? (
                group.dataFlows.map((dataFlow) => {
                  const flowKey = `${group.id}-${dataFlow.dataFlowId}`;

                  return (
                    <GenericAccordion
                      key={flowKey}
                      id={flowKey}
                      expanded={expandedElements[flowKey] ?? false}
                      onToggle={toggleElement}
                      level="inner"
                      title={
                        <InnerHeader
                          icon={
                            <DataFlowIcon fontSize="small" color="action" />
                          }
                          code={dataFlow.dataFlowId}
                          title={dataFlow.dataFlowName}
                          rightSlot={<ProgressChip risks={dataFlow.risks} />}
                        />
                      }
                    >
                      <RiskTable
                        risks={dataFlow.risks}
                        columns={columns}
                        configuration={configuration}
                        onEdit={onEdit}
                        groupRisks={group.risks}
                      />
                    </GenericAccordion>
                  );
                })
              ) : (
                <RiskTable
                  risks={group.risks}
                  columns={columns}
                  configuration={configuration}
                  onEdit={onEdit}
                />
              )}
            </>
          )}
        </GenericAccordion>
      ))}

      {/* Interface Risks */}
      {interfaceRisks && interfaceRisks.length > 0 && (
        <GenericAccordion
          key="interfaces"
          id="interfaces"
          expanded={expandedTables["interfaces"] ?? true}
          onToggle={toggleTable}
          level="outer"
          headerBackgroundColor="warning.50"
          headerHoverColor="warning.100"
          sx={{
            mt: 0,
            mb: 1,
          }}
          title={
            <OuterHeader
              icon={<InterfaceIcon color="warning" />}
              code="IF"
              title={t("tabs.risks.physicalInterfaces", {
                defaultValue: "Physical Interfaces",
              })}
              rightSlot={
                <ProgressChip risks={interfaceRisks.flatMap((g) => g.risks)} />
              }
            />
          }
        >
          {expandedTables["interfaces"] && (
            <>
              {interfaceRisks.map((interfaceGroup) => {
                const groupKey = `interfaces-${interfaceGroup.id}`;

                return (
                  <GenericAccordion
                    key={groupKey}
                    id={groupKey}
                    expanded={expandedElements[groupKey] ?? false}
                    onToggle={toggleElement}
                    level="inner"
                    title={
                      <InnerHeader
                        icon={<InterfaceIcon fontSize="small" color="action" />}
                        code={formatElementId(interfaceGroup.id)}
                        title={interfaceGroup.name}
                        rightSlot={
                          <ProgressChip risks={interfaceGroup.risks} />
                        }
                      />
                    }
                  >
                    <RiskTable
                      risks={interfaceGroup.risks}
                      columns={columns}
                      configuration={configuration}
                      onEdit={onEdit}
                    />
                  </GenericAccordion>
                );
              })}
            </>
          )}
        </GenericAccordion>
      )}
    </>
  );
};;

export default InteractionRiskView;