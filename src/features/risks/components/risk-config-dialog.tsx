// ==================== RISK CONFIG DIALOG ====================
// Configuration dialog for risk assessment method, scale, and factors.
// Likelihood × Impact method (OWASP / ETSI / EN 50742 / TARAflow)
//
// Phase 3 changes:
// - OWASP_IMPACT_FACTORS → ALL_PREDEFINED_FACTORS filtered by category "impact"
//   (includes new aligned factors: affected_users, operational, safety, etc.)
// - Safety factor shows "Auto" badge when autoEnabled === true
// - handleToggleFactor sets autoEnabled: false on manual toggle
// - useAssetImpact description updated to reflect per-criterion prefill

import {
  isIsoRiskMode,
  isoRiskValueColor,
  isoRiskValueFallback,
  isoRiskValueI18nKey,
} from "../models/iso-risk-display";
import React, { useState, useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Box,
  Typography,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  Tabs,
  Tab,
  Checkbox,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Slider,
  Divider,
  Alert,
  Chip,
  Stack,
  IconButton,
  TextField,
  Select,
  MenuItem,
  InputLabel,
  Paper,
  Tooltip,
} from "@mui/material";
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Info as InfoIcon,
  Lock as LockIcon,
  RestartAlt as RestartAltIcon,
} from "@mui/icons-material";

import {
  ActiveFactor,
  RiskFactorDefinition,
  RiskFactorCategory,
  AssetImpactMapping,
  AssetImpactLevel,
  STANDARD_LIKELIHOOD_FACTORS,
  EN50742_FACTORS,
  ETSI_FACTORS,
  ALL_PREDEFINED_FACTORS,
  DEFAULT_ASSET_IMPACT_MAPPINGS,
  ISO21434_FACTORS,
  TARAFLOW_FACTORS,
  ATTACK_TREE_LIKELIHOOD_FACTOR_ID,
} from "../models/risk-factor-types";
import {
  RiskScaleType,
  RiskRoundingMethod,
  RISK_SCALES,
} from "../models/risk-scale-types";
import {
  RiskConfiguration,
  DEFAULT_CONFIGURATION,
} from "../models/risk-config-types";
import {
  presetFactorLock,
  factorLockState,
  type PresetFactorLock,
} from "../services/regulation-preset-service";
import type { RegulationPresetId, LikelihoodMethod, ImpactAggregation } from "shared";
import type { RiskData } from "../models/risk-assessment-types";
import type { ImpactWeightSource } from "../models/risk-config-types";
import { effectiveImpactAggregation } from "../services/impact-aggregation";
import { previewRiskDataChange } from "../services/impact-aggregation-preview";
import {
  applyAssetImpactWeights,
  effectiveImpactWeightSource,
} from "../services/impact-weight-source";
import { ImpactAggregationSection } from "./impact-aggregation-section";
import { IMPACT_FACTOR_IDS } from "../services/risk-sync-service";

// Derive impact factors directly from ALL_PREDEFINED_FACTORS — always in sync.
const ALL_IMPACT_FACTORS = ALL_PREDEFINED_FACTORS.filter(
  (f) => f.category === "impact",
);

const ASSET_IMPACT_LEVELS: AssetImpactLevel[] = [
  "LOW",
  "MED",
  "MED+",
  "HIGH",
  "HIGH+",
  "CRITICAL",
];

// ==================== TYPES ====================

interface RiskConfigDialogProps {
  open: boolean;
  configuration: RiskConfiguration;
  onSave: (config: RiskConfiguration) => void;
  onClose: () => void;
  /** The risks — for the preview of an impact aggregation change. */
  riskData?: RiskData;
  /** Impact aggregation the active regulation preset recommends (app layer). */
  recommendedImpactAggregation?: ImpactAggregation;
  /** Asset criterion weights — the one weight source for impact (§5.3). */
  assetImpactWeights?: Record<string, number>;
  /**
   * Impact criteria configured in the Asset Tab (the project-wide impact
   * factor set, see updateImpactFactorsAutoEnable) — "reset to default" for
   * impact restores this set instead of switching everything off.
   */
  configuredImpactCriteria?: readonly string[];
}

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel({ children, value, index, ...other }: TabPanelProps) {
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ py: 2 }}>{children}</Box>}
    </div>
  );
}

// ==================== COMPONENT ====================

/**
 * The dialog edits a local copy of the configuration. It is mounted only while
 * open, so every opening starts from the stored configuration and Cancel
 * really discards — before, the copy outlived Cancel and a cancelled edit
 * (e.g. "reset to default") showed up again on the next opening.
 */
export const RiskConfigDialog: React.FC<RiskConfigDialogProps> = (props) =>
  props.open ? <RiskConfigDialogBody {...props} /> : null;

const RiskConfigDialogBody: React.FC<RiskConfigDialogProps> = ({
  open,
  configuration,
  onSave,
  onClose,
  riskData,
  recommendedImpactAggregation,
  assetImpactWeights,
  configuredImpactCriteria,
}) => {
  const { t } = useTranslation();

  // ── Impact aggregation (risk-impact-aggregation design §5/§6) ────────────
  const currentAggregation = effectiveImpactAggregation(configuration.impactAggregation);
  const [impactAggregation, setImpactAggregation] =
    useState<ImpactAggregation>(currentAggregation);
  // One weight source for impact (§5.3): "asset" = asset criterion weights.
  const currentWeightSource = effectiveImpactWeightSource(configuration.impactWeightSource);
  const [impactWeightSource, setImpactWeightSource] =
    useState<ImpactWeightSource>(currentWeightSource);
  // The dialog stays mounted: start every opening from the stored settings.
  useEffect(() => {
    if (!open) return;
    setImpactAggregation(effectiveImpactAggregation(configuration.impactAggregation));
    setImpactWeightSource(effectiveImpactWeightSource(configuration.impactWeightSource));
  }, [open, configuration.impactAggregation, configuration.impactWeightSource]);
  const weightsFromAsset = impactWeightSource === "asset" && !!assetImpactWeights;
  const impactChangePending =
    impactAggregation !== currentAggregation || impactWeightSource !== currentWeightSource;
  // Preview of what Save changes in the risk values: aggregation and weight
  // source together (design §6: explicit decision, no silent change).
  const aggregationChanges = useMemo(() => {
    if (!riskData || !impactChangePending) return [];
    let next: RiskData = {
      ...riskData,
      configuration: { ...riskData.configuration, impactAggregation },
    };
    if (impactWeightSource === "asset" && currentWeightSource !== "asset") {
      next = applyAssetImpactWeights(next, assetImpactWeights) ?? next;
    }
    return previewRiskDataChange(riskData, next);
  }, [
    riskData,
    impactChangePending,
    impactAggregation,
    impactWeightSource,
    currentWeightSource,
    assetImpactWeights,
  ]);

  /**
   * Weight control of an impact factor, when it is not the slider: under
   * "max" no weight applies.
   */
  /**
   * Impact factor weight under the asset source (§5.3): the asset criterion
   * weight is the default; a weight the analyst moves here overrides it
   * (weightManual) until reset. Null → plain own weight.
   */
  const assetWeightView = (
    factorId: string,
    category: string,
  ): { weight: number; manual: boolean } | null => {
    if (category !== "impact" || !weightsFromAsset || !(factorId in assetImpactWeights!)) {
      return null;
    }
    const af = activeFactors.find((f) => f.factorId === factorId);
    return af?.weightManual
      ? { weight: af.weight, manual: true }
      : { weight: assetImpactWeights![factorId], manual: false };
  };
  const setImpactWeightOverride = (factorId: string, weight: number) =>
    setActiveFactors((prev) =>
      prev.map((f) => (f.factorId === factorId ? { ...f, weight, weightManual: true } : f)),
    );
  const resetImpactWeight = (factorId: string) =>
    setActiveFactors((prev) =>
      prev.map((f) =>
        f.factorId === factorId
          ? { ...f, weight: assetImpactWeights?.[factorId] ?? f.weight, weightManual: false }
          : f,
      ),
    );
  const weightSourceTag = (factorId: string, manual: boolean) =>
    manual ? (
      <Tooltip
        title={t("tabs.risks.config.impactWeights.resetHint", {
          defaultValue: "Adjusted here — back to the asset weight",
        })}
      >
        <IconButton
          size="small"
          data-testid={`impact-weight-reset-${factorId}`}
          onClick={() => resetImpactWeight(factorId)}
        >
          <RestartAltIcon sx={{ fontSize: 14 }} />
        </IconButton>
      </Tooltip>
    ) : (
      <Tooltip
        title={t("tabs.risks.config.impactWeights.fromAssetHint", {
          defaultValue: "From the asset configuration — moving the slider overrides it here",
        })}
      >
        <Typography
          variant="caption"
          color="text.secondary"
          data-testid={`impact-weight-asset-${factorId}`}
        >
          {t("tabs.risks.config.impactWeights.assetTag", { defaultValue: "(asset)" })}
        </Typography>
      </Tooltip>
    );

  const impactWeightNote = (factorId: string, category: string): React.ReactNode | null => {
    if (category !== "impact") return null;
    if (impactAggregation === "max") {
      return (
        <Typography variant="caption" color="text.secondary" sx={{ px: 2, mr: 4 }}>
          {t("tabs.risks.config.impactWeights.notApplied", {
            defaultValue: "No weight (maximum)",
          })}
        </Typography>
      );
    }
    return null;
  };

  // ── Local state ───────────────────────────────────────────────────────────
  const [tabValue, setTabValue] = useState(0);
  const [scale, setScale] = useState<RiskScaleType>(configuration.scale);
  const [roundingMethod, setRoundingMethod] = useState<RiskRoundingMethod>(
    configuration.roundingMethod || "round",
  );
  const [activeFactors, setActiveFactors] = useState<ActiveFactor[]>(
    configuration.activeFactors,
  );
  const [showIndividualFactors, setShowIndividualFactors] = useState(
    configuration.showIndividualFactors,
  );
  const [customFactors, setCustomFactors] = useState<RiskFactorDefinition[]>(
    configuration.customFactors,
  );
  const [useAssetImpact, setUseAssetImpact] = useState(
    configuration.useAssetImpact ?? true,
  );
  const [treeLikelihoodContribution, setTreeLikelihoodContribution] = useState<
    "factor" | "advisory"
  >(configuration.treeLikelihoodContribution ?? "factor");
  const [assetImpactMapping, setAssetImpactMapping] =
    useState<AssetImpactMapping>(
      configuration.assetImpactMapping ??
        DEFAULT_ASSET_IMPACT_MAPPINGS[configuration.scale],
    );
  const [severityThresholds, setSeverityThresholds] = useState<
    Record<number, number>
  >(
    configuration.severityThresholds ??
      Object.fromEntries(
        RISK_SCALES[configuration.scale].levels.map((l) => [
          l.value,
          l.threshold,
        ]),
      ),
  );

  // New custom factor form state
  const [newFactorName, setNewFactorName] = useState("");
  const [newFactorDescription, setNewFactorDescription] = useState("");
  const [newFactorCategory, setNewFactorCategory] =
    useState<RiskFactorCategory>("likelihood");

  // ── Factor groups ─────────────────────────────────────────────────────────

  const factorGroups = useMemo(
    () => ({
      likelihood: [
        ...STANDARD_LIKELIHOOD_FACTORS,
        ...ETSI_FACTORS,
        ...ISO21434_FACTORS,
        // TARAFLOW_FACTORS minus attack_tree_likelihood: deployment_scope is
        // an ordinary analyst-toggleable likelihood factor (was missing from
        // this list entirely — pre-existing gap, unrelated to the EN50742
        // change above — DEFAULT_CONFIGURATION enables it by default so it
        // still showed up in RiskDialog, just could never be toggled here).
        // attack_tree_likelihood is intentionally excluded: sole owner is
        // syncRisksFromAttackTrees (§5b-2), never analyst-toggled.
        ...TARAFLOW_FACTORS.filter(
          (f) => f.id !== ATTACK_TREE_LIKELIHOOD_FACTOR_ID,
        ),
        // EN50742_FACTORS (window_of_opportunity, attacker_capability,
        // exposure_level) intentionally excluded — these are the EN 50742
        // Approach A inputs, shown/rated exclusively in the SRSL section of
        // RiskDialog once the en-50742-a tag is active. They are never
        // toggled here; applyRegulationPreset() auto-enables them in
        // activeFactors when the tag is applied, independent of this dialog.
      ],
      // Phase 3: derived from ALL_PREDEFINED_FACTORS — includes all aligned
      // impact factors (financial_damage, operational, affected_users, safety, etc.)
      impact: ALL_IMPACT_FACTORS,
    }),
    [],
  );

  // ── Regulation preset factor lock (design §3.11, A2) ──────────────────────
  // The tag-derived likelihood method decides which factors are norm-locked.
  //   "method" (EN 50742-a): norm factors locked, impact/custom editable.
  //   "exclusive" (ISO 21434 / ETSI TVRA): only norm factors active, rest locked.
  //   "none" (weighted-mean): nothing locked.
  const factorLock = useMemo<PresetFactorLock>(() => {
    const method = (configuration.likelihoodMethod ??
      "weighted-mean") as LikelihoodMethod;
    const presetId: RegulationPresetId =
      method === "weighted-mean" ? "standard" : (method as RegulationPresetId);
    return presetFactorLock(presetId);
  }, [configuration.likelihoodMethod]);
  // ISO/SAE 21434: the risk value is 1–5 from matrix H.8 (3a); the I × L
  // scale settings are locked / hidden, no RISK_SCALES label appears.
  const isoScale = isIsoRiskMode(configuration);

  // Exclusive-mode presets (ISO 21434 / ETSI TVRA) lock all impact factors off,
  // so impact MUST come from asset-impact — the toggle is forced on and locked
  // (design DS-4). The orchestrator (threadUseAssetImpact) is the non-interactive
  // backstop for import / legacy / tag-change.
  const impactMandatory = factorLock.mode === "exclusive";

  const handleToggleFactor = (factorId: string) => {
    // Norm-locked factors cannot be toggled (design §3.11, A2). The backstop
    // (detectPresetFactorDrift) handles any drift reaching config non-interactively.
    if (factorLockState(factorId, factorLock) !== "editable") return;
    setActiveFactors((prev) => {
      const existing = prev.find((f) => f.factorId === factorId);
      if (existing) {
        return prev.map((f) =>
          f.factorId === factorId
            ? {
                ...f,
                enabled: !f.enabled,
                // Analyst explicitly toggled → clear auto-enabled flag
                autoEnabled: false,
              }
            : f,
        );
      } else {
        const def = [...ALL_PREDEFINED_FACTORS, ...customFactors].find(
          (f) => f.id === factorId,
        );
        return [
          ...prev,
          {
            factorId,
            enabled: true,
            weight: def?.defaultWeight ?? 1.0,
            autoEnabled: false,
          },
        ];
      }
    });
  };

  const handleWeightChange = (factorId: string, weight: number) => {
    setActiveFactors((prev) =>
      prev.map((f) => (f.factorId === factorId ? { ...f, weight } : f)),
    );
  };

  /**
   * Resets one category's PREDEFINED factors (per factorGroups[category]) back
   * to their default. Scoped to that category only — the other category and
   * custom factors are untouched. Locked (non-editable) factors are skipped:
   * their state comes from the preset, and resetting them here would fight
   * factorLockState.
   *
   * Likelihood: DEFAULT_CONFIGURATION's enabled/weight state.
   * Impact: the default IS the project's impact set — the criteria configured
   * in the Asset Tab are enabled (autoEnabled, as the risk sync does), the
   * others off; weights = the asset weights under the asset weight source,
   * else the ship default. Without any configured criteria (no assets yet)
   * the ship default applies.
   */
  const resetCategoryToDefault = (category: "likelihood" | "impact") => {
    const categoryIds = new Set(factorGroups[category].map((f) => f.id));
    const configured =
      category === "impact" && configuredImpactCriteria && configuredImpactCriteria.length > 0
        ? new Set(configuredImpactCriteria)
        : null;
    setActiveFactors((prev) =>
      prev.map((f) => {
        if (!categoryIds.has(f.factorId)) return f;
        if (factorLockState(f.factorId, factorLock) !== "editable") return f;
        const defaultFactor = DEFAULT_CONFIGURATION.activeFactors.find(
          (df) => df.factorId === f.factorId,
        );
        const weight =
          category === "impact" && weightsFromAsset && f.factorId in assetImpactWeights!
            ? assetImpactWeights![f.factorId]
            : (defaultFactor?.weight ?? f.weight);
        if (configured) {
          // Safety has its own auto-enable rule (hazard links) — not ours to reset.
          if (!(IMPACT_FACTOR_IDS as readonly string[]).includes(f.factorId)) return f;
          const on = configured.has(f.factorId);
          return { ...f, enabled: on, autoEnabled: on ? true : undefined, weight, weightManual: false };
        }
        return {
          ...f,
          enabled: defaultFactor?.enabled ?? false,
          weight,
          weightManual: false,
          autoEnabled: undefined,
        };
      }),
    );
  };

  const handleAddCustomFactor = () => {
    if (!newFactorName.trim()) return;
    const id = `custom-${Date.now()}`;
    const newFactor: RiskFactorDefinition = {
      id,
      category: newFactorCategory,
      name: newFactorName,
      description: newFactorDescription,
      defaultWeight: 1.0,
      source: "custom",
    };
    setCustomFactors((prev) => [...prev, newFactor]);
    setActiveFactors((prev) => [
      ...prev,
      { factorId: id, enabled: true, weight: 1.0, autoEnabled: false },
    ]);
    setNewFactorName("");
    setNewFactorDescription("");
  };

  const handleRemoveCustomFactor = (factorId: string) => {
    setCustomFactors((prev) => prev.filter((f) => f.id !== factorId));
    setActiveFactors((prev) => prev.filter((f) => f.factorId !== factorId));
  };

  const handleSave = () => {
    // Persist what the lock displays: locked-on → enabled, locked-off → disabled
    // (so an interactive save never leaves visible drift for the backstop).
    const normalizedFactors =
      factorLock.mode === "none"
        ? activeFactors
        : activeFactors.map((f) => {
            const state = factorLockState(f.factorId, factorLock);
            if (state === "locked-on") return { ...f, enabled: true };
            if (state === "locked-off") return { ...f, enabled: false };
            return f;
          });
    // Asset weights as default (§5.3): impact factors the analyst did not
    // override carry the asset criterion weight.
    const weightedFactors = weightsFromAsset
      ? normalizedFactors.map((f) =>
          !f.weightManual &&
          factorGroups.impact.some((d) => d.id === f.factorId) &&
          f.factorId in assetImpactWeights!
            ? { ...f, weight: assetImpactWeights![f.factorId] }
            : f,
        )
      : normalizedFactors;

    onSave({
      ...configuration,
      method: "complex",
      scale,
      roundingMethod,
      activeFactors: weightedFactors,
      showIndividualFactors,
      customFactors,
      useAssetImpact: impactMandatory || useAssetImpact,
      assetImpactMapping,
      severityThresholds,
      treeLikelihoodContribution,
      // Store the choice only when it says something: an unchanged legacy
      // project stays without the field (= weighted mean, unchanged values).
      ...(configuration.impactAggregation !== undefined || impactAggregation !== currentAggregation
        ? { impactAggregation }
        : {}),
      ...(configuration.impactWeightSource !== undefined ||
      impactWeightSource !== currentWeightSource
        ? { impactWeightSource }
        : {}),
    });
  };

  // ── Render factor list ────────────────────────────────────────────────────

  const renderFactorList = (
    factors: RiskFactorDefinition[],
    title: string,
    category: "likelihood" | "impact",
  ) => {
    if (factors.length === 0) return null;
    return (
      <Box sx={{ mb: 3 }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
        >
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            {title}
          </Typography>
          <Tooltip
            title={t("tabs.risks.config.resetToDefault", {
              defaultValue: "Reset to default",
            })}
          >
            <IconButton
              size="small"
              data-testid={`reset-factors-${category}`}
              onClick={() => resetCategoryToDefault(category)}
            >
              <RestartAltIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
        <List dense disablePadding>
          {factors.map((factor) => {
            const activeFactor = activeFactors.find(
              (af) => af.factorId === factor.id,
            );
            const isEnabled = activeFactor?.enabled ?? false;
            const weight = activeFactor?.weight ?? factor.defaultWeight;
            const isAutoEnabled =
              factor.id === "safety" && activeFactor?.autoEnabled === true;
            const lockState = factorLockState(factor.id, factorLock);
            const isLocked = lockState !== "editable";
            const checked =
              lockState === "locked-on"
                ? true
                : lockState === "locked-off"
                  ? false
                  : isEnabled;

            return (
              <ListItem
                key={factor.id}
                disablePadding
                sx={{
                  mb: 1,
                  border: "1px solid",
                  borderColor: isEnabled ? "primary.light" : "divider",
                  borderRadius: 1,
                  backgroundColor: isEnabled
                    ? "action.selected"
                    : "transparent",
                }}
              >
                <ListItemButton
                  onClick={() => handleToggleFactor(factor.id)}
                  dense
                  disabled={isLocked}
                  sx={{ py: 0.5 }}
                >
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <Checkbox
                      edge="start"
                      checked={checked}
                      disabled={isLocked}
                      tabIndex={-1}
                      inputProps={{ "data-testid": `factor-check-${factor.id}` } as never}
                    />
                  </ListItemIcon>
                  <ListItemText
                    primary={
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="body2">
                          {t(`risks.factors.${factor.id}.name`, {
                            defaultValue: factor.name,
                          })}
                        </Typography>
                        {isLocked && (
                          <Tooltip
                            title={t("tabs.risks.config.factorLocked", {
                              defaultValue:
                                "Locked by the active regulation — remove the norm tag in the Overview to edit factors.",
                            })}
                          >
                            <LockIcon fontSize="small" color="warning" />
                          </Tooltip>
                        )}
                        <Chip
                          label={factor.source}
                          size="small"
                          variant="outlined"
                          sx={{ fontSize: "0.6rem", height: 18 }}
                        />
                        {/* Safety auto-enabled badge */}
                        {isAutoEnabled && (
                          <Tooltip
                            title={t(
                              "tabs.risks.config.safetyAutoEnabledTooltip",
                              {
                                defaultValue:
                                  "Automatically enabled — safety annotations detected in DFD or Asset Tab. Disable manually to exclude safety impact from risk scoring.",
                              },
                            )}
                          >
                            <Chip
                              label={t("tabs.risks.config.autoEnabled", {
                                defaultValue: "Auto",
                              })}
                              size="small"
                              color="info"
                              sx={{ fontSize: "0.6rem", height: 18 }}
                            />
                          </Tooltip>
                        )}
                      </Stack>
                    }
                    secondary={t(`risks.factors.${factor.id}.description`, {
                      defaultValue: factor.description,
                    })}
                  />
                </ListItemButton>
                {checked && impactWeightNote(factor.id, category)}
                {checked && !impactWeightNote(factor.id, category) && (
                  <Box sx={{ px: 2, minWidth: 150 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="caption" color="text.secondary">
                        {t("tabs.risks.config.weight", {
                          defaultValue: "Weight",
                        })}
                        :
                      </Typography>
                      {(() => {
                        const av = assetWeightView(factor.id, category);
                        const w = av ? av.weight : weight;
                        return (
                          <>
                            <Slider
                              value={w}
                              onChange={(_, v) =>
                                av
                                  ? setImpactWeightOverride(factor.id, v as number)
                                  : handleWeightChange(factor.id, v as number)
                              }
                              min={0}
                              max={1}
                              step={av ? 0.05 : 0.1}
                              size="small"
                              disabled={lockState === "locked-on"}
                              sx={{ width: 80 }}
                            />
                            <Typography variant="caption" sx={{ minWidth: 30 }}>
                              {av ? w.toFixed(2) : w.toFixed(1)}
                            </Typography>
                            {av && weightSourceTag(factor.id, av.manual)}
                          </>
                        );
                      })()}
                    </Stack>
                  </Box>
                )}
              </ListItem>
            );
          })}
        </List>
      </Box>
    );
  };

  // ── Render custom factor list ─────────────────────────────────────────────

  const renderCustomFactorList = () => {
    const relevant = customFactors.filter(
      (f) => f.category === "likelihood" || f.category === "impact",
    );
    if (relevant.length === 0) return null;

    return (
      <Box sx={{ mb: 3 }}>
        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
          {t("tabs.risks.config.customFactors", {
            defaultValue: "Custom Factors",
          })}
        </Typography>
        <List dense disablePadding>
          {relevant.map((factor) => {
            const activeFactor = activeFactors.find(
              (af) => af.factorId === factor.id,
            );
            const isEnabled = activeFactor?.enabled ?? false;
            const weight = activeFactor?.weight ?? factor.defaultWeight;
            const lockState = factorLockState(factor.id, factorLock);
            const isLocked = lockState !== "editable";
            const checked =
              lockState === "locked-on"
                ? true
                : lockState === "locked-off"
                  ? false
                  : isEnabled;

            return (
              <ListItem
                key={factor.id}
                disablePadding
                secondaryAction={
                  <IconButton
                    edge="end"
                    size="small"
                    onClick={() => handleRemoveCustomFactor(factor.id)}
                    color="error"
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                }
                sx={{
                  mb: 1,
                  border: "1px solid",
                  borderColor: isEnabled ? "primary.light" : "divider",
                  borderRadius: 1,
                  backgroundColor: isEnabled
                    ? "action.selected"
                    : "transparent",
                }}
              >
                <ListItemButton
                  onClick={() => handleToggleFactor(factor.id)}
                  dense
                  disabled={isLocked}
                  sx={{ py: 0.5 }}
                >
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <Checkbox
                      edge="start"
                      checked={checked}
                      disabled={isLocked}
                      tabIndex={-1}
                    />
                  </ListItemIcon>
                  <ListItemText
                    primary={
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="body2">
                          {t(`risks.factors.${factor.id}.name`, {
                            defaultValue: factor.name,
                          })}
                        </Typography>
                        {isLocked && (
                          <Tooltip
                            title={t("tabs.risks.config.factorLocked", {
                              defaultValue:
                                "Locked by the active regulation — remove the norm tag in the Overview to edit factors.",
                            })}
                          >
                            <LockIcon fontSize="small" color="warning" />
                          </Tooltip>
                        )}
                        <Chip
                          label={factor.category}
                          size="small"
                          variant="outlined"
                          color={
                            factor.category === "impact" ? "error" : "info"
                          }
                          sx={{ fontSize: "0.6rem", height: 18 }}
                        />
                      </Stack>
                    }
                    secondary={t(`risks.factors.${factor.id}.description`, {
                      defaultValue: factor.description,
                    })}
                  />
                </ListItemButton>
                {checked && impactWeightNote(factor.id, factor.category)}
                {checked && !impactWeightNote(factor.id, factor.category) && (
                  <Box sx={{ px: 2, minWidth: 150, mr: 4 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="caption" color="text.secondary">
                        {t("tabs.risks.config.weight", {
                          defaultValue: "Weight",
                        })}
                        :
                      </Typography>
                      {(() => {
                        const av = assetWeightView(factor.id, factor.category);
                        const w = av ? av.weight : weight;
                        return (
                          <>
                            <Slider
                              value={w}
                              onChange={(_, v) =>
                                av
                                  ? setImpactWeightOverride(factor.id, v as number)
                                  : handleWeightChange(factor.id, v as number)
                              }
                              min={0}
                              max={1}
                              step={av ? 0.05 : 0.1}
                              size="small"
                              sx={{ width: 80 }}
                            />
                            <Typography variant="caption" sx={{ minWidth: 30 }}>
                              {av ? w.toFixed(2) : w.toFixed(1)}
                            </Typography>
                            {av && weightSourceTag(factor.id, av.manual)}
                          </>
                        );
                      })()}
                    </Stack>
                  </Box>
                )}
              </ListItem>
            );
          })}
        </List>
      </Box>
    );
  };

  // ── Derived stats ─────────────────────────────────────────────────────────

  // Count the EFFECTIVE enabled factors (what the lock displays), not the raw
  // state — otherwise locked-off-but-still-enabled factors inflate the count.
  // EN50742's own factors (WoO/AC/EL) are excluded: applyRegulationPreset()
  // keeps them enabled in activeFactors, but this dialog no longer shows or
  // manages them (factorGroups.likelihood excludes EN50742_FACTORS) — they
  // must not silently count toward (or block) the 3–10 recommendation for a
  // set the analyst can't even see here.
  const EN50742_OWN_FACTOR_IDS = new Set(EN50742_FACTORS.map((f) => f.id));
  const enabledCount = activeFactors.filter((f) => {
    if (EN50742_OWN_FACTOR_IDS.has(f.factorId)) return false;
    const s = factorLockState(f.factorId, factorLock);
    return s === "locked-on" ? true : s === "locked-off" ? false : f.enabled;
  }).length;
  const minFactors = 3;
  const maxFactors = 10;
  // The 3–10 recommendation only applies to the free (weighted-mean) method; a
  // regulation preset dictates its own factor set, so it never blocks save.
  const isValidCount =
    factorLock.mode !== "none" ||
    (enabledCount >= minFactors && enabledCount <= maxFactors);
  // A regulation preset defines the factor set — no ad-hoc custom factors.
  const factorsLocked = factorLock.mode !== "none";

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      PaperProps={{ sx: { height: 600, maxHeight: "90vh" } }}
    >
      <DialogTitle>
        {t("tabs.risks.config.title", {
          defaultValue: "Risk Assessment Configuration",
        })}
      </DialogTitle>

      <DialogContent dividers sx={{ display: "flex", flexDirection: "column" }}>
        <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)}>
          <Tab
            label={t("tabs.risks.config.methodTab", {
              defaultValue: "Method & Display",
            })}
          />
          <Tab
            label={t("tabs.risks.config.factorsTab", {
              defaultValue: "Factors",
            })}
          />
        </Tabs>

        {/* ══ TAB 0: Method & Display ══════════════════════════════════════ */}
        <TabPanel value={tabValue} index={0}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {/* Scale Selection */}
            <FormControl component="fieldset">
              <FormLabel sx={{ mb: 1.5 }}>
                {t("tabs.risks.config.ratingScale", {
                  defaultValue: "Rating Scale",
                })}
              </FormLabel>
              {isoScale && (
                <Alert severity="info" sx={{ mb: 1 }} data-testid="iso-scale-locked">
                  {t("tabs.risks.iso.scaleLocked", {
                    defaultValue:
                      "ISO/SAE 21434: the risk value is 1–5 from the matrix of Annex H.8; this scale only feeds the internal I × L, which is not shown.",
                  })}
                </Alert>
              )}
              {!isoScale && (
              <RadioGroup
                row
                value={scale}
                onChange={(e) => {
                  if (isoScale) return;
                  const s = e.target.value as RiskScaleType;
                  setScale(s);
                  setSeverityThresholds(
                    Object.fromEntries(
                      RISK_SCALES[s].levels.map((l) => [l.value, l.threshold]),
                    ),
                  );
                }}
              >
                <FormControlLabel
                  value="3-level"
                  disabled={isoScale}
                  control={<Radio />}
                  label={t("tabs.risks.config.scale3", {
                    defaultValue: "3-Level (Low, Medium, High)",
                  })}
                />
                <FormControlLabel
                  value="4-level"
                  disabled={isoScale}
                  control={<Radio />}
                  label={t("tabs.risks.config.scale4", {
                    defaultValue: "4-Level (+ Critical)",
                  })}
                />
                <FormControlLabel
                  value="5-level"
                  disabled={isoScale}
                  control={<Radio />}
                  label={t("tabs.risks.config.scale5", {
                    defaultValue: "5-Level (+ Very High)",
                  })}
                />
              </RadioGroup>
              )}
              <Box sx={{ mt: 1, display: "flex", gap: 1 }}>
                {isoScale
                  ? [1, 2, 3, 4, 5].map((v) => (
                      <Chip
                        key={v}
                        label={`${v}: ${t(isoRiskValueI18nKey(v), { defaultValue: isoRiskValueFallback(v) })}`}
                        size="small"
                        sx={{ backgroundColor: isoRiskValueColor(v), color: "white" }}
                      />
                    ))
                  : RISK_SCALES[scale].levels.map((level) => (
                  <Chip
                    key={level.value}
                    label={`${level.value}: ${t(
                      `risks.scales.impact.${level.label
                        .toLowerCase()
                        .replace(/ /g, "_")}`,
                      { defaultValue: level.label },
                    )}`}
                    size="small"
                    sx={{ backgroundColor: level.color, color: "white" }}
                  />
                    ))}
              </Box>
            </FormControl>

            <Divider />

            {/* Severity Thresholds + Matrix — two columns (not under ISO:
                they describe the hidden I × L, decision 23) */}
            {!isoScale && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 3,
                alignItems: "start",
              }}
            >
              {/* LEFT: Severity Thresholds */}
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  {t("tabs.risks.config.severityThresholds", {
                    defaultValue: "Severity Thresholds (R = I × L)",
                  })}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                  mb={1.5}
                >
                  {t("tabs.risks.config.severityThresholdsHint", {
                    defaultValue:
                      "Scores above the highest threshold always map to the last level.",
                  })}
                </Typography>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  {RISK_SCALES[scale].levels.map((level, idx) => {
                    const isLast = idx === RISK_SCALES[scale].levels.length - 1;
                    return (
                      <Stack
                        key={level.value}
                        direction="row"
                        spacing={1.5}
                        alignItems="center"
                      >
                        <Chip
                          label={t(
                            `risks.scales.impact.${level.label.toLowerCase().replace(/ /g, "_")}`,
                            { defaultValue: level.label },
                          )}
                          size="small"
                          sx={{
                            bgcolor: level.color,
                            color: "white",
                            minWidth: 80,
                          }}
                        />
                        {isLast ? (
                          <Typography variant="caption" color="text.secondary">
                            {t("tabs.risks.config.noUpperBound", {
                              defaultValue: "R > prev (no upper bound)",
                            })}
                          </Typography>
                        ) : (
                          <>
                            <Typography variant="body2" color="text.secondary">
                              {"R ≤"}
                            </Typography>
                            <TextField
                              type="number"
                              size="small"
                              value={
                                severityThresholds[level.value] ??
                                level.threshold
                              }
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (v > 0)
                                  setSeverityThresholds((prev) => ({
                                    ...prev,
                                    [level.value]: v,
                                  }));
                              }}
                              inputProps={{
                                min: 1,
                                max:
                                  scale === "3-level"
                                    ? 9
                                    : scale === "4-level"
                                      ? 16
                                      : 25,
                                step: 1,
                              }}
                              sx={{ width: 72 }}
                            />
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {`(def: ${level.threshold})`}
                            </Typography>
                          </>
                        )}
                      </Stack>
                    );
                  })}
                </Box>
              </Box>

              {/* RIGHT: Severity Matrix */}
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  {t("tabs.risks.config.severityMatrix", {
                    defaultValue: "Severity Matrix",
                  })}
                </Typography>
                {(() => {
                  const levels = RISK_SCALES[scale].levels;
                  const cellSize = Math.min(
                    40,
                    Math.floor(200 / levels.length),
                  );
                  const getColor = (i: number, l: number): string => {
                    const severity = i * l;
                    for (const lvl of levels) {
                      if (
                        severity <=
                        (severityThresholds[lvl.value] ?? lvl.threshold)
                      )
                        return lvl.color;
                    }
                    return levels[levels.length - 1].color;
                  };
                  return (
                    <Box sx={{ display: "flex", alignItems: "flex-end" }}>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{
                          writingMode: "vertical-rl",
                          transform: "rotate(180deg)",
                          mr: 0.5,
                          alignSelf: "center",
                        }}
                      >
                        {t("tabs.risks.matrix.impact", { defaultValue: "Impact" })} →
                      </Typography>
                      <Box>
                        <Box sx={{ display: "flex", ml: `${cellSize}px` }}>
                          {levels.map((l) => (
                            <Box
                              key={l.value}
                              sx={{ width: cellSize, textAlign: "center" }}
                            >
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                {l.value}
                              </Typography>
                            </Box>
                          ))}
                        </Box>
                        {[...levels].reverse().map((impact) => (
                          <Box
                            key={impact.value}
                            sx={{ display: "flex", alignItems: "center" }}
                          >
                            <Box sx={{ width: cellSize, textAlign: "center" }}>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                {impact.value}
                              </Typography>
                            </Box>
                            {levels.map((likelihood) => {
                              const severity = impact.value * likelihood.value;
                              const color = getColor(
                                impact.value,
                                likelihood.value,
                              );
                              return (
                                <Tooltip
                                  key={likelihood.value}
                                  title={`I=${impact.value} × L=${likelihood.value} = ${severity}`}
                                  arrow
                                >
                                  <Box
                                    sx={{
                                      width: cellSize,
                                      height: cellSize,
                                      bgcolor: color,
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      border: "1px solid rgba(255,255,255,0.3)",
                                      cursor: "default",
                                    }}
                                  >
                                    <Typography
                                      variant="caption"
                                      sx={{
                                        color: "white",
                                        fontWeight: "bold",
                                        fontSize: 10,
                                      }}
                                    >
                                      {severity}
                                    </Typography>
                                  </Box>
                                </Tooltip>
                              );
                            })}
                          </Box>
                        ))}
                        <Box
                          sx={{ display: "flex", ml: `${cellSize}px`, mt: 0.5 }}
                        >
                          <Typography variant="caption" color="text.secondary">
                            {t("tabs.risks.matrix.likelihood", {
                              defaultValue: "Likelihood",
                            })}{" "}
                            →
                          </Typography>
                        </Box>
                      </Box>
                    </Box>
                  );
                })()}
              </Box>
            </Box>
            )}

            <Divider />

            {/* Impact aggregation */}
            <ImpactAggregationSection
              value={impactAggregation}
              onChange={setImpactAggregation}
              current={currentAggregation}
              recommended={recommendedImpactAggregation}
              pending={impactChangePending}
              changes={aggregationChanges}
              weightSource={
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={impactWeightSource === "asset"}
                      disabled={!assetImpactWeights}
                      onChange={(e) => setImpactWeightSource(e.target.checked ? "asset" : "risk")}
                      inputProps={{ "data-testid": "impact-weights-from-asset" } as never}
                    />
                  }
                  label={
                    <Typography variant="body2">
                      {t("tabs.risks.config.impactWeights.useAsset", {
                        defaultValue:
                          "Impact weights: asset configuration as default, adjustable here",
                      })}
                    </Typography>
                  }
                />
              }
            />

            <Divider />

            {/* Rounding Method */}
            <FormControl component="fieldset">
              <FormLabel sx={{ mb: 1.5 }}>
                {t("tabs.risks.config.roundingMethod", {
                  defaultValue: "Level Threshold Calculation",
                })}
              </FormLabel>
              <RadioGroup
                value={roundingMethod}
                onChange={(e) =>
                  setRoundingMethod(e.target.value as RiskRoundingMethod)
                }
              >
                <FormControlLabel
                  value="round"
                  control={<Radio />}
                  label={
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography>
                        {t("tabs.risks.config.roundingRound", {
                          defaultValue: "Standard",
                        })}
                      </Typography>
                      <Tooltip
                        title={
                          <Box sx={{ p: 0.5 }}>
                            <Typography
                              variant="body2"
                              fontWeight="bold"
                              gutterBottom
                            >
                              {t("tabs.risks.config.roundingRoundTitle", {
                                defaultValue: "Standard Rounding (Math.round)",
                              })}
                            </Typography>
                            <Typography variant="body2">
                              {t("tabs.risks.config.roundingRoundDesc", {
                                defaultValue:
                                  "Symmetric thresholds at .5 boundaries",
                              })}
                            </Typography>
                            <Box
                              sx={{
                                mt: 1,
                                fontFamily: "monospace",
                                fontSize: "0.8rem",
                              }}
                            >
                              <div>
                                {"0.5 - 1.49 → "}
                                {t("risks.scales.impact.low", { defaultValue: "Low" })}
                              </div>
                              <div>
                                {"1.5 - 2.49 → "}
                                {t("risks.scales.impact.medium", { defaultValue: "Medium" })}
                              </div>
                              <div>
                                {"2.5 - 3.49 → "}
                                {t("risks.scales.impact.high", { defaultValue: "High" })}
                              </div>
                              <div>
                                {"3.5 - 4.00 → "}
                                {t("risks.scales.impact.critical", { defaultValue: "Critical" })}
                              </div>
                            </Box>
                          </Box>
                        }
                        arrow
                        placement="right"
                      >
                        <InfoIcon
                          fontSize="small"
                          color="action"
                          sx={{ cursor: "help" }}
                        />
                      </Tooltip>
                    </Stack>
                  }
                />
                <FormControlLabel
                  value="ceil"
                  control={<Radio />}
                  label={
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography>
                        {t("tabs.risks.config.roundingCeil", {
                          defaultValue: "Conservative",
                        })}
                      </Typography>
                      <Tooltip
                        title={
                          <Box sx={{ p: 0.5 }}>
                            <Typography
                              variant="body2"
                              fontWeight="bold"
                              gutterBottom
                            >
                              {t("tabs.risks.config.roundingCeilTitle", {
                                defaultValue:
                                  "Conservative Rounding (Math.ceil)",
                              })}
                            </Typography>
                            <Typography variant="body2">
                              {t("tabs.risks.config.roundingCeilDesc", {
                                defaultValue:
                                  "Always rounds up to higher risk level",
                              })}
                            </Typography>
                            <Box
                              sx={{
                                mt: 1,
                                fontFamily: "monospace",
                                fontSize: "0.8rem",
                              }}
                            >
                              <div>
                                {"0.01 - 1.00 → "}
                                {t("risks.scales.impact.low", { defaultValue: "Low" })}
                              </div>
                              <div>
                                {"1.01 - 2.00 → "}
                                {t("risks.scales.impact.medium", { defaultValue: "Medium" })}
                              </div>
                              <div>
                                {"2.01 - 3.00 → "}
                                {t("risks.scales.impact.high", { defaultValue: "High" })}
                              </div>
                              <div>
                                {"3.01 - 4.00 → "}
                                {t("risks.scales.impact.critical", { defaultValue: "Critical" })}
                              </div>
                            </Box>
                          </Box>
                        }
                        arrow
                        placement="right"
                      >
                        <InfoIcon
                          fontSize="small"
                          color="action"
                          sx={{ cursor: "help" }}
                        />
                      </Tooltip>
                    </Stack>
                  }
                />
              </RadioGroup>
            </FormControl>

            <Divider />

            {/* Display Options */}
            <FormControl component="fieldset">
              <FormLabel sx={{ mb: 1 }}>
                {t("tabs.risks.config.displayOptions", {
                  defaultValue: "Display Options",
                })}
              </FormLabel>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={showIndividualFactors}
                    onChange={(e) => setShowIndividualFactors(e.target.checked)}
                  />
                }
                label={
                  <Box>
                    <Typography>
                      {t("tabs.risks.config.showIndividualFactors", {
                        defaultValue: "Show Individual Factors in Table",
                      })}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t("tabs.risks.config.showIndividualFactorsDesc", {
                        defaultValue:
                          "When disabled, only aggregated Impact/Likelihood values are shown.",
                      })}
                    </Typography>
                  </Box>
                }
              />
            </FormControl>

            <Divider />

            {/* Attack Tree Likelihood Contribution (5b) */}
            <FormControl component="fieldset">
              <FormLabel sx={{ mb: 1 }}>
                {t("tabs.risks.config.treeLikelihoodContribution", {
                  defaultValue: "Attack Tree Likelihood Contribution",
                })}
              </FormLabel>
              <RadioGroup
                value={treeLikelihoodContribution}
                onChange={(e) =>
                  setTreeLikelihoodContribution(
                    e.target.value as "factor" | "advisory",
                  )
                }
              >
                <FormControlLabel
                  value="factor"
                  control={<Radio />}
                  label={
                    <Box>
                      <Typography>
                        {t("tabs.risks.config.treeContributionFactor", {
                          defaultValue:
                            "Factor — averages in with other likelihood factors",
                        })}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {t("tabs.risks.config.treeContributionFactorDesc", {
                          defaultValue:
                            "The tree's likelihood is written as the Attack Tree Likelihood " +
                            "factor and averages in like any other likelihood factor. It " +
                            "supplements the OWASP factors, never overrides them.",
                        })}
                      </Typography>
                    </Box>
                  }
                />
                <FormControlLabel
                  value="advisory"
                  control={<Radio />}
                  label={
                    <Box>
                      <Typography>
                        {t("tabs.risks.config.treeContributionAdvisory", {
                          defaultValue: "Advisory — shown as a hint only",
                        })}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {t("tabs.risks.config.treeContributionAdvisoryDesc", {
                          defaultValue:
                            "The tree's likelihood is shown for reference but not written as " +
                            "an active factor; the analyst adjusts the OWASP factors themselves.",
                        })}
                      </Typography>
                    </Box>
                  }
                />
              </RadioGroup>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ mt: 1, display: "block" }}
              >
                {t("tabs.risks.config.treeContributionHint", {
                  defaultValue:
                    "Applies only when a threat-anchored tree refines a risk that also has " +
                    "other likelihood factors. Asset-anchored and ISO feasibility-only risks " +
                    "are unaffected — the tree drives the number regardless.",
                })}
              </Typography>
            </FormControl>

            <Divider />

            {/* Asset Impact Prefill */}
            <FormControl component="fieldset">
              <FormLabel sx={{ mb: 1 }}>
                {t("tabs.risks.config.assetImpact", {
                  defaultValue: "Asset Impact",
                })}
              </FormLabel>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={impactMandatory || useAssetImpact}
                    disabled={impactMandatory}
                    onChange={(e) => {
                      setUseAssetImpact(e.target.checked);
                      if (e.target.checked) {
                        setAssetImpactMapping(
                          DEFAULT_ASSET_IMPACT_MAPPINGS[scale],
                        );
                      }
                    }}
                  />
                }
                label={
                  <Box>
                    <Typography>
                      {t("tabs.risks.config.useAssetImpact", {
                        defaultValue: "Pre-fill Impact from Asset Tab data",
                      })}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t("tabs.risks.config.useAssetImpactDesc", {
                        defaultValue:
                          "Impact factors are pre-filled from linked asset criteria " +
                          "(1:1 match by ID). The analyst can override any value — " +
                          "an 'Overridden' chip marks values that differ from the derived value.",
                      })}
                    </Typography>
                    {impactMandatory && (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 0.5, fontStyle: "italic" }}
                      >
                        {t("tabs.risks.config.useAssetImpactLocked", {
                          defaultValue:
                            "Required by the active regulation preset (ISO/SAE 21434) — impact must come from Asset Tab data.",
                        })}
                      </Typography>
                    )}
                  </Box>
                }
              />

              {useAssetImpact && !isoScale && (
                <Box sx={{ mt: 2, ml: 4 }}>
                  <Typography
                    variant="subtitle2"
                    color="text.secondary"
                    gutterBottom
                  >
                    {t("tabs.risks.config.assetImpactMapping", {
                      defaultValue:
                        "Aggregated Asset Impact → Risk Scale (fallback)",
                    })}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    display="block"
                    mb={1}
                  >
                    {t("tabs.risks.config.assetImpactMappingDesc", {
                      defaultValue:
                        "Used when no per-criterion data is available for a factor.",
                    })}
                  </Typography>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "repeat(6, 1fr)",
                      gap: 1,
                      mt: 1,
                    }}
                  >
                    {ASSET_IMPACT_LEVELS.map((level) => (
                      <Box key={level} sx={{ textAlign: "center" }}>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          display="block"
                          mb={0.5}
                        >
                          {level}
                        </Typography>
                        <Select
                          size="small"
                          value={
                            assetImpactMapping[level] ??
                            DEFAULT_ASSET_IMPACT_MAPPINGS[scale][level]
                          }
                          onChange={(e) =>
                            setAssetImpactMapping((prev) => ({
                              ...prev,
                              [level]: Number(e.target.value),
                            }))
                          }
                          sx={{ fontSize: "0.75rem", width: "100%" }}
                        >
                          {RISK_SCALES[scale].levels.map((lvl) => (
                            <MenuItem key={lvl.value} value={lvl.value}>
                              <Chip
                                label={t(
                                  `risks.scales.impact.${lvl.label
                                    .toLowerCase()
                                    .replace(/ /g, "_")}`,
                                  { defaultValue: lvl.label },
                                )}
                                size="small"
                                sx={{
                                  bgcolor: lvl.color,
                                  color: "white",
                                  fontSize: "0.65rem",
                                  height: 18,
                                }}
                              />
                            </MenuItem>
                          ))}
                        </Select>
                      </Box>
                    ))}
                  </Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ mt: 1, display: "block" }}
                  >
                    {t("tabs.risks.config.assetImpactMappingHint", {
                      defaultValue:
                        "Default mapping resets when scale changes.",
                    })}
                  </Typography>
                </Box>
              )}
            </FormControl>
          </Box>
        </TabPanel>

        {/* ══ TAB 1: Factors ═══════════════════════════════════════════════ */}
        <TabPanel value={tabValue} index={1}>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
              overflow: "auto",
              flexGrow: 1,
            }}
          >
            <Alert severity={isValidCount ? "info" : "warning"}>
              {factorLock.mode !== "none"
                ? t("tabs.risks.config.factorCountLocked", {
                    count: enabledCount,
                    defaultValue: `${enabledCount} factors active — defined by the regulation`,
                  })
                : t("tabs.risks.config.factorCountInfo", {
                    count: enabledCount,
                    min: minFactors,
                    max: maxFactors,
                    defaultValue: `${enabledCount} factors selected (recommended: ${minFactors}–${maxFactors})`,
                  })}
            </Alert>

            {factorLock.mode !== "none" && (
              <Alert
                severity="info"
                icon={<LockIcon fontSize="small" />}
                sx={{ mb: 2 }}
              >
                {factorLock.mode === "exclusive"
                  ? t("tabs.risks.config.lockExclusive", {
                      defaultValue:
                        "This regulation defines the risk method. Only its factors are active; all others (impact included) are locked — impact comes from asset impact. Remove the norm tag in the Overview to edit factors; the current likelihood ratings will be cleared.",
                    })
                  : t("tabs.risks.config.lockMethod", {
                      defaultValue:
                        "This regulation defines the likelihood factors (locked). Impact factors stay editable. Remove the norm tag in the Overview to change the method; the current likelihood ratings will be cleared.",
                    })}
              </Alert>
            )}

            {/* Predefined Factors — side by side */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 3,
                alignItems: "start",
              }}
            >
              {renderFactorList(
                factorGroups.likelihood,
                t("tabs.risks.config.likelihoodFactors", {
                  defaultValue: "Likelihood Factors",
                }),
                "likelihood",
              )}
              {renderFactorList(
                factorGroups.impact,
                t("tabs.risks.config.impactFactors", {
                  defaultValue: "Impact Factors",
                }),
                "impact",
              )}
            </Box>

            <Divider />

            {renderCustomFactorList()}

            {/* Add Custom Factor Form */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                {t("tabs.risks.config.addCustomFactor", {
                  defaultValue: "Add Custom Factor",
                })}
              </Typography>
              {factorsLocked && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", mb: 1 }}
                >
                  {t("tabs.risks.config.addFactorLocked", {
                    defaultValue:
                      "The active regulation defines the factor set — remove the norm tag in the Overview to add custom factors.",
                  })}
                </Typography>
              )}
              <Stack spacing={2}>
                <TextField
                  size="small"
                  label={t("tabs.risks.config.factorName", {
                    defaultValue: "Factor Name",
                  })}
                  value={newFactorName}
                  onChange={(e) => setNewFactorName(e.target.value)}
                  fullWidth
                  disabled={factorsLocked}
                />
                <TextField
                  size="small"
                  label={t("tabs.risks.config.factorDescription", {
                    defaultValue: "Description",
                  })}
                  value={newFactorDescription}
                  onChange={(e) => setNewFactorDescription(e.target.value)}
                  fullWidth
                  multiline
                  rows={2}
                  disabled={factorsLocked}
                />
                <Stack direction="row" spacing={2} alignItems="center">
                  <FormControl
                    size="small"
                    sx={{ minWidth: 150 }}
                    disabled={factorsLocked}
                  >
                    <InputLabel>
                      {t("tabs.risks.config.category", {
                        defaultValue: "Category",
                      })}
                    </InputLabel>
                    <Select
                      value={newFactorCategory}
                      label={t("tabs.risks.config.category", {
                        defaultValue: "Category",
                      })}
                      onChange={(e) =>
                        setNewFactorCategory(
                          e.target.value as RiskFactorCategory,
                        )
                      }
                    >
                      <MenuItem value="likelihood">
                        {t("tabs.risks.matrix.likelihood", {
                          defaultValue: "Likelihood",
                        })}
                      </MenuItem>
                      <MenuItem value="impact">
                        {t("tabs.risks.matrix.impact", { defaultValue: "Impact" })}
                      </MenuItem>
                    </Select>
                  </FormControl>
                  <Box sx={{ flexGrow: 1 }} />
                  <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={handleAddCustomFactor}
                    disabled={factorsLocked || !newFactorName.trim()}
                  >
                    {t("tabs.risks.config.addFactor", {
                      defaultValue: "Add Factor",
                    })}
                  </Button>
                </Stack>
              </Stack>
            </Paper>
          </Box>
        </TabPanel>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>
          {t("common.cancel", { defaultValue: "Cancel" })}
        </Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={!isValidCount}
        >
          {t("common.save", { defaultValue: "Save" })}
        </Button>
      </DialogActions>
    </Dialog>
  );
};;;

export default RiskConfigDialog;