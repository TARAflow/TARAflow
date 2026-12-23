// ==================== ASSET DIALOG ====================
// Modal dialog for creating/editing an asset
//
// Two-tab layout:
//   Tab 0 — General & Rating: ID, Name, Description, DFD Links, Impact Ratings,
//            HVA (Infrastructure/Physical only); tab label shows Overall Impact chip
//   Tab 1 — Security Goals:   one card per goal (security-goal-card.tsx),
//            rendered from goalStates(); decisions only via asset-goal-state actions
//
// DFD Link chips: "P-1: creates; reads" — same format as asset-table.tsx
//
// Fix 2025-03: Security goal normalization
//   - All 7 CIANAAA types always initialized
//   - useEffect re-syncs when asset prop changes

import React, { useState, useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControlLabel,
  Button,
  TextField,
  Box,
  Typography,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Checkbox,
  Chip,
  Stack,
  Grid,
  Tooltip,
  Alert,
  Tabs,
  Tab,
  Paper,
  SelectChangeEvent,
} from "@mui/material";
import {
  Info as InfoIcon,
  HelpOutline as HelpOutlineIcon,
} from "@mui/icons-material";

import { Asset, AssetConfiguration } from "../models/asset-types";
import {
  PREDEFINED_IMPACT_CRITERIA,
  IMPACT_SCALES,
  impactScaleFor,
  type ImpactLabelVocabulary,
  SAFETY_CRITERION_ID,
  IMPACT_CRITERION_KEY_PREFIX,
} from "../models/asset-impact-types";
import {
  SecurityGoal,
  SecurityGoalType,
  CIANAAALevel,
  SECURITY_GOALS,
  SECURITY_GOAL_KEY_PREFIX,
} from "../models/asset-security-goals-types";
import { calculateOverallImpact } from "../services/asset-impact-calculator";
import { physicalLevelToSafetyRating } from "../services/asset-physical-impact-deriver";
import {
  SafetySeveritySelect,
  type SafetySeverityValue,
} from "./safety-severity-select";
import {
  deriveSecurityGoalSuggestions,
  explainLevel,
} from "../services/asset-cianaaa-deriver";
import {
  adjustGoal,
  currentSuggestion,
  excludeGoal,
  goalStates,
  initializeMissingSnapshots,
  keepDecision,
  resetToSuggestion,
  setGoalImpact,
  type GoalState,
} from "../services/asset-goal-state";
import { effectiveGoalRatings } from "../services/asset-impact-resolver";
import { SecurityGoalCard } from "./security-goal-card";
import { threatsForGoal } from "../services/asset-threat-crosscheck";
import {
  compareDisplayIds,
  safetySeverityToFactor,
  type ThreatGoalLink,
} from "shared";
import { ASSET_GROUP_CONFIG, type AssetGroup } from "shared";
import type { AssetLink } from "../utils/asset-links";
import { AssetLinkChips } from "./asset-link-chips";


// ==================== TYPES ====================

/**
 * A rating row for every configured impact criterion (missing ones unrated,
 * as on a new asset), the asset's own values kept. An asset that came
 * without ratings — e.g. the assets of an imported component, whose impact
 * the machine rates (multi-project TARA E5) — showed no criterion to rate
 * (manual test 2026-11-08). Ratings of criteria no longer configured stay.
 */
export function withAllCriteria(
  ratings: readonly Asset["impactRatings"][number][] | undefined,
  configuration: Pick<AssetConfiguration, "impactCriteria">,
): Asset["impactRatings"] {
  const own = ratings ?? [];
  const configured = configuration.impactCriteria.map(
    (c) => own.find((r) => r.criterionId === c.id) ?? { criterionId: c.id, value: null },
  );
  const ids = new Set(configuration.impactCriteria.map((c) => c.id));
  return [...configured, ...own.filter((r) => !ids.has(r.criterionId))];
}

/** Asset groups whose harm is what safety is about — the safety card always shows. */
const SAFETY_CENTRAL_GROUPS: ReadonlySet<string> = new Set(["human", "physical", "infrastructure"]);

interface AssetDialogProps {
  open: boolean;
  asset: Asset;
  configuration: AssetConfiguration;
  onSave: (asset: Asset) => void;
  onClose: () => void;
  /**
   * ISO/SAE 21434 mode flag. No longer gates the consequence field — the
   * goal cards show it in every mode (security-goal rework design §4.2).
   * Kept for API compatibility with callers.
   */
  damageScenarioMode?: boolean;
  /** Names of the impact levels (ISO/SAE 21434 under iso-21434). */
  impactLabelVocabulary?: ImpactLabelVocabulary;
  /** Tab to open on (0 = General, 1 = Security Goals) — e.g. from a finding. */
  initialTab?: 0 | 1;
  /** Goal card to open and scroll to — e.g. from a finding. */
  focusGoal?: SecurityGoalType;
  /** Threats with their linked assets (app layer) — card back-references. */
  threatLinks?: ThreatGoalLink[];
  /** Asset-to-asset links of this asset (read-only display). */
  assetLinks?: readonly AssetLink[];
  /**
   * Identical units the asset stands for (I5); above 1 a hint asks whether
   * the impact covers all of them failing together — the same weakness hits
   * every unit at once (review 2026-11-08).
   */
  units?: number;
  /**
   * The security goal types the asset's component has active — only for an
   * imported asset (phase 4a-2): those cannot be removed and keep the
   * component's requirement text; the machine may add others (rationale
   * required, as for any manual goal).
   */
  componentGoals?: readonly string[];
}

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel({ children, value, index }: TabPanelProps) {
  return (
    <div role="tabpanel" hidden={value !== index}>
      {value === index && (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3, pt: 2 }}>
          {children}
        </Box>
      )}
    </div>
  );
}

// ==================== HELPERS ====================

function normalizeSecurityGoals(goals: SecurityGoal[]): SecurityGoal[] {
  return SECURITY_GOALS.map((def) => {
    const existing = goals.find((g) => g.type === def.type);
    if (existing) return existing;
    return {
      type: def.type,
      level: "none" as CIANAAALevel,
      formalDescription: "",
      source: undefined,
      rationale: undefined,
    };
  });
}

// ==================== COMPONENT ====================

export const AssetDialog: React.FC<AssetDialogProps> = ({
  open,
  asset,
  configuration,
  onSave,
  onClose,
  damageScenarioMode = false,
  impactLabelVocabulary = "default",
  initialTab = 0,
  focusGoal,
  threatLinks,
  assetLinks,
  units,
  componentGoals,
}) => {
  const { t } = useTranslation();

  const scale = impactScaleFor(configuration.impactScale, impactLabelVocabulary);
  const isNew = asset.name === "";

  // ==================== STATE ====================

  const [tabValue, setTabValue] = useState<number>(initialTab);

  const [editedAsset, setEditedAsset] = useState<Asset>(() => {
    const base = {
      ...asset,
      impactRatings: withAllCriteria(asset.impactRatings, configuration),
      securityGoals: normalizeSecurityGoals(asset.securityGoals ?? []),
    };
    // Apply graph suggestions immediately so pre-suggested goals open as checked
    return {
      ...base,
      securityGoals: deriveSecurityGoalSuggestions(
        base,
        base.securityGoals,
        configuration.impactScale,
      ),
    };
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Re-sync when asset prop changes
  useEffect(() => {
    const base = {
      ...asset,
      impactRatings: withAllCriteria(asset.impactRatings, configuration),
      securityGoals: normalizeSecurityGoals(asset.securityGoals ?? []),
    };
    setEditedAsset({
      ...base,
      securityGoals: deriveSecurityGoalSuggestions(
        base,
        base.securityGoals,
        configuration.impactScale,
      ),
    });
    setErrors({});
    setTabValue(initialTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset]);

  // Live CIANAAA refresh: when impact ratings change, re-derive levels for suggested goals.
  // Preserves source: "manual" entries.
  useEffect(() => {
    setEditedAsset((prev) => {
      const refreshed = deriveSecurityGoalSuggestions(
        prev,
        prev.securityGoals,
        configuration.impactScale,
      );
      const hasChanges = refreshed.some(
        (sg, i) => sg.level !== prev.securityGoals[i]?.level,
      );
      return hasChanges ? { ...prev, securityGoals: refreshed } : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editedAsset.impactRatings, configuration.impactScale]);

  // ==================== VALIDATION ====================

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!editedAsset.name.trim()) {
      newErrors.name = t("validation.required", { defaultValue: "Required" });
    }

    const hasActiveGoal = editedAsset.securityGoals.some(
      (sg) => sg.level !== "none",
    );
    if (!hasActiveGoal) {
      newErrors.securityGoals = t("validation.atLeastOneSecurityGoal", {
        defaultValue: "At least one security goal required",
      });
    }

    // Every manual security-goal decision needs a rationale (design §4.2)
    const missingRationale = goalStates(editedAsset, configuration.impactScale)
      .filter(
        (st, i) =>
          st.rationaleRequired &&
          st.visibility !== "hidden" &&
          !editedAsset.securityGoals[i]?.rationale?.trim(),
      )
      .map((st) => st.type);
    if (missingRationale.length > 0) {
      newErrors.goalRationale = missingRationale.join(",");
    }

    // Manual safety override requires rationale
    if (
      editedAsset.physicalImpactSource === "manual" &&
      !editedAsset.physicalImpactRationale?.trim()
    ) {
      newErrors.physicalImpactRationale = t("validation.required", {
        defaultValue: "Required",
      });
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // ==================== HANDLERS ====================

  const handleSave = () => {
    if (!validate()) return;

    const overallImpact = calculateOverallImpact(
      editedAsset.impactRatings,
      configuration.calculationMethod,
      configuration.roundingMethod,
      configuration.impactCriteria,
    );

    onSave({
      ...editedAsset,
      securityGoals: initializeMissingSnapshots(
        editedAsset,
        configuration.impactScale,
      ),
      overallImpact,
      lastModified: new Date().toISOString(),
    });
  };

  const handleImpactChange = (
    criterionId: string,
    event: SelectChangeEvent<string | number>,
  ) => {
    const raw = event.target.value;
    const value = raw === "" ? null : raw === "na" ? "na" : Number(raw);
    setEditedAsset((prev) => ({
      ...prev,
      impactRatings: prev.impactRatings.map((r) =>
        r.criterionId === criterionId ? { ...r, value } : r,
      ),
    }));
  };

  // Safety severity (manual mode): the categorical severity is the source of
  // truth (physicalImpact); the rating stores the derived 4-level factor.
  const handleSafetySeverityChange = (value: SafetySeverityValue) => {
    const rating =
      value === null ? null : value === "na" ? "na" : safetySeverityToFactor(value);
    setEditedAsset((prev) => ({
      ...prev,
      impactRatings: prev.impactRatings.map((r) =>
        r.criterionId === SAFETY_CRITERION_ID ? { ...r, value: rating } : r,
      ),
      ...(isPhysicalManual
        ? {
            physicalImpact:
              value === null || value === "na" ? undefined : value,
          }
        : {}),
    }));
  };

  // ── Security goals: explicit analyst actions only (asset-goal-state) ──
  // Every decision change goes through adjustGoal / excludeGoal / keepDecision
  // / resetToSuggestion, which record the snapshot of the suggestion the
  // decision was made against. Nothing here changes a decision implicitly.
  const scaleType = configuration.impactScale;

  const applyGoal = (
    type: SecurityGoalType,
    action: (asset: Asset, goal: SecurityGoal) => SecurityGoal,
  ) => {
    setEditedAsset((prev) => ({
      ...prev,
      securityGoals: prev.securityGoals.map((sg) =>
        sg.type === type ? action(prev, sg) : sg,
      ),
    }));
    if (errors.securityGoals) {
      setErrors((prev) => ({ ...prev, securityGoals: "" }));
    }
  };

  /**
   * Picking a level. The suggested level on a suggested goal is not a
   * decision — it returns the goal to the suggestion (rationale and snapshot
   * go); any other level is an adjustment.
   */
  const handleGoalLevel = (
    type: SecurityGoalType,
    level: Exclude<CIANAAALevel, "none">,
  ) =>
    applyGoal(type, (a, g) => {
      const s = currentSuggestion(a, type, scaleType);
      return s.suggested && s.level === level
        ? resetToSuggestion(a, g, scaleType)
        : adjustGoal(a, g, level, g.rationale ?? "", scaleType);
    });

  const handleGoalExclude = (type: SecurityGoalType) =>
    applyGoal(type, (a, g) => excludeGoal(a, g, g.rationale ?? "", scaleType));

  const handleGoalKeep = (type: SecurityGoalType) =>
    applyGoal(type, (a, g) => keepDecision(a, g, scaleType));

  const handleGoalReset = (type: SecurityGoalType) =>
    applyGoal(type, (a, g) => resetToSuggestion(a, g, scaleType));

  /** Add a goal the graph does not suggest: starts at its derived level. */
  const handleAddGoal = (type: SecurityGoalType) =>
    applyGoal(type, (a, g) => {
      const lvl = explainLevel(type, a.impactRatings, scaleType).level;
      return adjustGoal(a, g, lvl === "none" ? "low" : lvl, "", scaleType);
    });

  /** Per-goal impact: rate a criterion for this goal, or inherit (undefined). */
  const handleGoalImpact = (
    type: SecurityGoalType,
    criterionId: string,
    value: number | "na" | undefined,
  ) =>
    setEditedAsset((prev) => {
      const next = {
        ...prev,
        securityGoals: prev.securityGoals.map((sg) =>
          sg.type === type ? setGoalImpact(sg, criterionId, value) : sg,
        ),
      };
      // the goal's suggested level follows its effective ratings
      return {
        ...next,
        securityGoals: deriveSecurityGoalSuggestions(next, next.securityGoals, scaleType),
      };
    });

  /** Resolve an override conflict by raising the asset value (explicit action). */
  const handleRaiseAssetImpact = (criterionId: string, value: number) =>
    setEditedAsset((prev) => ({
      ...prev,
      impactRatings: prev.impactRatings.map((r) =>
        r.criterionId === criterionId ? { ...r, value } : r,
      ),
    }));

  const handleGoalRationale = (type: SecurityGoalType, rationale: string) =>
    setEditedAsset((prev) => ({
      ...prev,
      securityGoals: prev.securityGoals.map((sg) =>
        sg.type === type ? { ...sg, rationale } : sg,
      ),
    }));

  const handleSecurityGoalDescription = (
    type: SecurityGoalType,
    description: string,
  ) => {
    setEditedAsset((prev) => ({
      ...prev,
      securityGoals: prev.securityGoals.map((sg) =>
        sg.type === type ? { ...sg, formalDescription: description } : sg,
      ),
    }));
  };

  const handleSecurityGoalConsequence = (
    type: SecurityGoalType,
    consequence: string,
  ) => {
    setEditedAsset((prev) => ({
      ...prev,
      securityGoals: prev.securityGoals.map((sg) =>
        sg.type === type ? { ...sg, consequence } : sg,
      ),
    }));
  };

  const assetDisplayName =
    editedAsset.name && editedAsset.displayId
      ? `${editedAsset.name} [${editedAsset.displayId}]`
      : editedAsset.name || editedAsset.displayId || "";

  const handleUseTemplate = (type: SecurityGoalType) => {
    const goalDef = SECURITY_GOALS.find((g) => g.type === type);
    if (goalDef) {
      const template = t(`${SECURITY_GOAL_KEY_PREFIX}.${type}.template`, {
        assetName: assetDisplayName,
      });
      handleSecurityGoalDescription(type, template);
    }
  };

  // ==================== COMPUTED ====================

  const currentOverallImpact = useMemo(
    () =>
      calculateOverallImpact(
        editedAsset.impactRatings,
        configuration.calculationMethod,
        configuration.roundingMethod,
        configuration.impactCriteria,
      ),
    [
      editedAsset.impactRatings,
      configuration.calculationMethod,
      configuration.roundingMethod,
      configuration.impactCriteria,
    ],
  );

  // Weighted average — secondary signal for ranking among same-level assets.
  // Shown alongside the conservative (MAX) level when method = conservative.
  const currentAverageImpact = useMemo(
    () =>
      calculateOverallImpact(
        editedAsset.impactRatings,
        "average",
        configuration.roundingMethod,
        configuration.impactCriteria,
      ),
    [
      editedAsset.impactRatings,
      configuration.roundingMethod,
      configuration.impactCriteria,
    ],
  );

  const getImpactColor = (value: number): string => {
    const colors: Record<number, string[]> = {
      3: ["#22c55e", "#eab308", "#ef4444"],
      4: ["#22c55e", "#eab308", "#f97316", "#ef4444"],
      5: ["#22c55e", "#eab308", "#f97316", "#ef4444", "#a855f7"],
    };
    const palette = colors[scale.levels.length] ?? colors[4];
    return palette[Math.min(value - 1, palette.length - 1)] ?? "#6b7280";
  };

  // Group DFD links by elementId
  const groupedDFDLinks = useMemo(() => {
    const grouped = new Map<
      string,
      {
        displayId: string;
        elementName: string;
        elementType: string;
        assetGroup?: AssetGroup;
        relations: string[];
      }
    >();
    for (const link of editedAsset.linkedDFDElements ?? []) {
      if (!link?.elementId) continue;
      const existing = grouped.get(link.elementId);
      if (existing) {
        if (
          link.relationType &&
          !existing.relations.includes(link.relationType)
        ) {
          existing.relations.push(link.relationType);
        }
      } else {
        grouped.set(link.elementId, {
          displayId: link.displayId ?? link.elementId.slice(0, 8),
          elementName: link.elementName ?? "",
          elementType: link.elementType ?? "",
          relations: link.relationType ? [link.relationType] : [],
        });
      }
    }
    return Array.from(grouped.values());
  }, [editedAsset.linkedDFDElements]);

  // ── Goal states — the single domain truth the cards render ─────────────
  const goalCards = useMemo(() => {
    const states = goalStates(editedAsset, configuration.impactScale);
    const rows = editedAsset.securityGoals.map((goal, i) => ({
      goal,
      state: states[i],
    }));
    const order = SECURITY_GOALS.map((g) => g.type);
    const byOrder = (a: { goal: SecurityGoal }, b: { goal: SecurityGoal }) =>
      order.indexOf(a.goal.type) - order.indexOf(b.goal.type);
    return {
      card: rows.filter((r) => r.state.visibility === "card").sort(byOrder),
      excluded: rows.filter((r) => r.state.visibility === "excluded").sort(byOrder),
      hidden: rows.filter((r) => r.state.visibility === "hidden").sort(byOrder),
    };
  }, [editedAsset, configuration.impactScale]);

  const goalErrorTypes = errors.goalRationale
    ? errors.goalRationale.split(",")
    : [];

  const criterionName = (id: string): string => {
    const predefined = PREDEFINED_IMPACT_CRITERIA.find((c) => c.id === id);
    return predefined ? t(`${IMPACT_CRITERION_KEY_PREFIX}.${id}.name`) : id;
  };

  const renderGoalCard = (goal: SecurityGoal, state: GoalState) => (
    <SecurityGoalCard
      key={`${editedAsset.id}-${goal.type}`}
      goal={goal}
      state={state}
      impactRatings={effectiveGoalRatings(editedAsset, goal)}
      assetRatings={editedAsset.impactRatings}
      scaleMax={parseInt(configuration.impactScale.split("-")[0], 10)}
      onGoalImpact={(c, v) => handleGoalImpact(goal.type, c, v)}
      onRaiseAsset={handleRaiseAssetImpact}
      criterionName={criterionName}
      assetDisplayName={assetDisplayName}
      rationaleError={goalErrorTypes.includes(goal.type)}
      focused={goal.type === focusGoal}
      onRateImpact={() => setTabValue(0)}
      violatingThreats={
        threatLinks && threatLinks.length > 0
          ? threatsForGoal(editedAsset.id, goal.type, threatLinks)
              .map((x) => x.displayId)
              .sort(compareDisplayIds)
          : undefined
      }
      onLevel={(lvl) => handleGoalLevel(goal.type, lvl)}
      onExclude={() => handleGoalExclude(goal.type)}
      onKeep={() => handleGoalKeep(goal.type)}
      onReset={() => handleGoalReset(goal.type)}
      onRationale={(text) => handleGoalRationale(goal.type, text)}
      onDescription={(text) => handleSecurityGoalDescription(goal.type, text)}
      onConsequence={(text) => handleSecurityGoalConsequence(goal.type, text)}
      onUseTemplate={() => handleUseTemplate(goal.type)}
      lockedBy={editedAsset.importedFrom && componentGoals?.includes(goal.type) ? editedAsset.importedFrom : undefined}
    />
  );

  const hasSecurityGoalError = !!errors.securityGoals;

  // Active goals (level !== "none") — was: sg.enabled
  const activeGoalCount = editedAsset.securityGoals.filter(
    (sg) => sg.level !== "none",
  ).length;

  // Overall Impact chip on Tab 0 label
  const overallImpactBadge =
    currentOverallImpact > 0 ? Math.round(currentOverallImpact) : 0;

  const overallImpactTooltip = useMemo(() => {
    if (currentOverallImpact <= 0) return "";
    const level = scale.levels.find(
      (l) => l.value === Math.round(currentOverallImpact),
    );
    const label = level ? t(level.labelKey) : "";
    return t("tabs.assets.dialog.overallImpactTooltip", {
      label,
      defaultValue: `Overall: ${label}`,
    });
  }, [currentOverallImpact, scale]);

  // Physical Impact Override — manual override allowed with rationale
  const physicalImpactDerived = editedAsset.physicalImpact;
  const isPhysicalManual = editedAsset.physicalImpactSource === "manual";

  // HVA block — only for Infrastructure and Physical assets
  // Uses top-level assetGroup field — set by asset-sync-service from DFD.
  const showHVA =
    editedAsset.assetGroup === "infrastructure" ||
    editedAsset.assetGroup === "physical";

  // ==================== RENDER ====================

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{ sx: { height: 780, maxHeight: "92vh" } }}
    >
      <DialogTitle>
        {isNew
          ? t("tabs.assets.dialog.createTitle", {
              defaultValue: "Create Asset",
            })
          : t("tabs.assets.dialog.editTitle", {
              id: editedAsset.displayId ?? editedAsset.id,
              defaultValue: `Edit Asset ${editedAsset.displayId ?? editedAsset.id}`,
            })}
      </DialogTitle>

      <DialogContent
        dividers
        sx={{
          display: "flex",
          flexDirection: "column",
          p: 0,
          overflow: "hidden",
        }}
      >
        {/* Imported from a component (phase 4a-2): what is read-only here */}
        {editedAsset.importedFrom && (
          <Alert severity="info" sx={{ borderRadius: 0 }} data-testid="asset-imported-from">
            {t("tabs.assets.dialog.importedFrom", {
              component: editedAsset.importedFrom,
              defaultValue:
                "From {{component}}: name, description, DFD links and the component's security goals are read-only here. Impact, damage scenarios and further goals are rated by this machine.",
            })}
          </Alert>
        )}
        {/* Tabs */}
        <Tabs
          value={tabValue}
          onChange={(_, v) => setTabValue(v)}
          sx={{ borderBottom: 1, borderColor: "divider", px: 2, flexShrink: 0 }}
        >
          {/* Tab 0 — General & Rating with Overall Impact chip */}
          <Tab
            label={
              <Stack direction="row" spacing={0.75} alignItems="center">
                <span>
                  {t("tabs.assets.dialog.tabGeneral", {
                    defaultValue: "Impact Assessment",
                  })}
                </span>
                {overallImpactBadge > 0 && (
                  <Tooltip title={overallImpactTooltip} placement="top">
                    <Chip
                      label={overallImpactBadge}
                      size="small"
                      sx={{
                        height: 16,
                        fontSize: 10,
                        backgroundColor: getImpactColor(overallImpactBadge),
                        color: "white",
                        "& .MuiChip-label": { px: 0.75 },
                      }}
                    />
                  </Tooltip>
                )}
              </Stack>
            }
          />
          {/* Tab 1 — Security Goals */}
          <Tab
            label={
              <Stack direction="row" spacing={0.75} alignItems="center">
                <span>
                  {t("tabs.assets.dialog.tabSecurityGoals", {
                    defaultValue: "Derived Protection Requirements",
                  })}
                </span>
                {activeGoalCount > 0 && (
                  <Chip
                    label={activeGoalCount}
                    size="small"
                    color={hasSecurityGoalError ? "error" : "primary"}
                    sx={{
                      height: 16,
                      fontSize: 10,
                      "& .MuiChip-label": { px: 0.75 },
                    }}
                  />
                )}
                {hasSecurityGoalError && activeGoalCount === 0 && (
                  <Chip
                    label="!"
                    size="small"
                    color="error"
                    sx={{
                      height: 16,
                      fontSize: 10,
                      "& .MuiChip-label": { px: 0.75 },
                    }}
                  />
                )}
              </Stack>
            }
          />
        </Tabs>

        {/* Scrollable content area */}
        <Box sx={{ flexGrow: 1, overflow: "auto", px: 3 }}>
          {/* ── Tab 0: General & Rating ─────────────────────────────────── */}
          <TabPanel value={tabValue} index={0}>
            {/* Basic Info */}
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                {t("tabs.assets.dialog.basicInfo", {
                  defaultValue: "Basic Information",
                })}
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={3}>
                  <TextField
                    label={t("tabs.assets.columns.id", { defaultValue: "ID" })}
                    value={editedAsset.id}
                    disabled
                    fullWidth
                    size="small"
                  />
                </Grid>
                <Grid item xs={9}>
                  <TextField
                    label={t("tabs.assets.columns.name", {
                      defaultValue: "Name",
                    })}
                    value={editedAsset.name}
                    onChange={(e) =>
                      setEditedAsset({ ...editedAsset, name: e.target.value })
                    }
                    error={!!errors.name}
                    helperText={errors.name}
                    fullWidth
                    size="small"
                    required
                    autoFocus={!editedAsset.importedFrom}
                    disabled={!!editedAsset.importedFrom}
                    inputProps={{ "data-testid": "asset-name" }}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    label={t("tabs.assets.columns.description", {
                      defaultValue: "Description",
                    })}
                    value={editedAsset.properties?.description ?? ""}
                    onChange={(e) =>
                      setEditedAsset({
                        ...editedAsset,
                        properties: {
                          ...editedAsset.properties,
                          description: e.target.value,
                        },
                      })
                    }
                    disabled={!!editedAsset.importedFrom}
                    inputProps={{ "data-testid": "asset-description" }}
                    fullWidth
                    multiline
                    rows={2}
                    size="small"
                  />
                </Grid>
                {/* Notes (manual test 0.21: the conversion keeps retired
                    values and the safety-function task as lines here — the
                    dialog showed no notes, so they were invisible) */}
                <Grid item xs={12}>
                  <TextField
                    label={t("tabs.assets.dialog.notes", { defaultValue: "Notes" })}
                    value={editedAsset.properties?.notes ?? ""}
                    onChange={(e) =>
                      setEditedAsset({
                        ...editedAsset,
                        properties: {
                          ...editedAsset.properties,
                          notes: e.target.value,
                        },
                      })
                    }
                    disabled={!!editedAsset.importedFrom}
                    inputProps={{ "data-testid": "asset-notes" }}
                    fullWidth
                    multiline
                    minRows={2}
                    maxRows={8}
                    size="small"
                  />
                </Grid>
              </Grid>
            </Box>

            {/* DFD Links */}
            {groupedDFDLinks.length > 0 && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  {t("tabs.assets.dialog.linkedElements", {
                    defaultValue: "Linked DFD Elements",
                  })}
                </Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                  {groupedDFDLinks.map((link) => {
                    const relStr =
                      link.relations.length > 0
                        ? link.relations.join("; ")
                        : "–";
                    const chipLabel = `${link.displayId}: ${relStr}`;
                    return (
                      <Tooltip
                        key={link.displayId}
                        arrow
                        placement="top"
                        title={
                          <Box sx={{ p: 0.5 }}>
                            <Typography
                              variant="caption"
                              fontWeight="bold"
                              display="block"
                            >
                              {link.displayId}
                            </Typography>
                            <Typography
                              variant="caption"
                              display="block"
                              color="rgba(255,255,255,0.8)"
                            >
                              {link.elementName}
                              {link.elementType ? ` [${link.elementType}]` : ""}
                            </Typography>
                          </Box>
                        }
                      >
                        <Chip
                          label={chipLabel}
                          size="small"
                          variant="outlined"
                          sx={{
                            fontSize: "0.65rem",
                            height: "auto",
                            py: 0.25,
                            fontFamily: "monospace",
                            "& .MuiChip-label": {
                              whiteSpace: "normal",
                              lineHeight: 1.3,
                            },
                          }}
                        />
                      </Tooltip>
                    );
                  })}
                </Stack>
              </Box>
            )}

            {/* Asset Links (A2A, read-only — edited in the DFD asset panel) */}
            {assetLinks && assetLinks.length > 0 && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  {t("tabs.assets.dialog.assetLinks", {
                    defaultValue: "Asset Links",
                  })}
                </Typography>
                <AssetLinkChips links={assetLinks} />
              </Box>
            )}

            {/* Safety Impact Manual Override — above ratings */}
            <Box>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={isPhysicalManual}
                      onChange={(e) => {
                        if (!e.target.checked) {
                          setEditedAsset((prev) => ({
                            ...prev,
                            physicalImpactSource: "derived",
                            physicalImpact: undefined,
                            physicalImpactRationale: undefined,
                            impactRatings: prev.impactRatings.map((r) =>
                              r.criterionId === SAFETY_CRITERION_ID
                                ? { ...r, value: null }
                                : r,
                            ),
                          }));
                        } else {
                          // Pre-fill safety rating from current derived value
                          const currentDerived = editedAsset.physicalImpact;
                          const prefilledRating =
                            physicalLevelToSafetyRating(currentDerived);
                          setEditedAsset((prev) => ({
                            ...prev,
                            physicalImpactSource: "manual",
                            physicalImpact: currentDerived,
                          }));
                          if (prefilledRating) {
                            handleImpactChange(SAFETY_CRITERION_ID, {
                              target: { value: prefilledRating },
                            } as unknown as SelectChangeEvent<number>);
                          }
                        }
                      }}
                    />
                  }
                  label={t("tabs.assets.dialog.physicalImpactOverride", {
                    defaultValue: "Manual Safety Impact Override",
                  })}
                />
                {isPhysicalManual && (
                  <TextField
                    size="small"
                    sx={{ flexGrow: 1 }}
                    required
                    label={t("tabs.assets.dialog.physicalImpactRationale", {
                      defaultValue: "Override Rationale (required)",
                    })}
                    value={editedAsset.physicalImpactRationale ?? ""}
                    onChange={(e) =>
                      setEditedAsset((prev) => ({
                        ...prev,
                        physicalImpactRationale: e.target.value || undefined,
                      }))
                    }
                    error={!!errors.physicalImpactRationale}
                    helperText={
                      errors.physicalImpactRationale ??
                      t("tabs.assets.dialog.physicalImpactRationaleHint", {
                        defaultValue: "IEC 62443-4-1 audit trail",
                      })
                    }
                    placeholder={t(
                      "tabs.assets.dialog.physicalImpactRationalePlaceholder",
                    )}
                  />
                )}
              </Stack>
              {/* Provenance of a hazard-chain value (cause or barrier, FR-S2) */}
              {!isPhysicalManual &&
                editedAsset.physicalImpactSource === "hazard" &&
                editedAsset.physicalImpactRationale && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    display="block"
                    data-testid="physical-impact-provenance"
                  >
                    {editedAsset.physicalImpactRationale}
                  </Typography>
                )}
            </Box>

            {/* Overall Impact — compact summary bar above factors */}
            <Paper
              variant="outlined"
              sx={{
                px: 2,
                py: 2,
                mb: 2,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                backgroundColor:
                  currentOverallImpact > 0
                    ? getImpactColor(Math.round(currentOverallImpact))
                    : "grey.100",
                borderColor:
                  currentOverallImpact > 0
                    ? getImpactColor(Math.round(currentOverallImpact))
                    : "divider",
                color: currentOverallImpact > 0 ? "white" : "text.secondary",
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="body2" fontWeight="bold">
                  {t("tabs.assets.dialog.overall", {
                    defaultValue: "Overall Impact",
                  })}
                </Typography>
                <Typography variant="caption" sx={{ opacity: 0.7 }}>
                  {configuration.calculationMethod === "conservative"
                    ? t("tabs.assets.dialog.methodConservative", {
                        defaultValue: "MAX",
                      })
                    : t("tabs.assets.dialog.methodAverage", {
                        defaultValue: "AVG",
                      })}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center">
                {configuration.calculationMethod === "conservative" &&
                  currentAverageImpact > 0 &&
                  currentAverageImpact !== currentOverallImpact && (
                    <Typography variant="caption" sx={{ opacity: 0.8 }}>
                      {t("tabs.assets.dialog.averageImpact", {
                        defaultValue: "Ø {{value}}",
                        value: currentAverageImpact.toFixed(1),
                      })}
                    </Typography>
                  )}
                <Chip
                  label={
                    currentOverallImpact > 0
                      ? (() => {
                          const l = scale.levels.find(
                            (l) => l.value === Math.round(currentOverallImpact),
                          );
                          return l
                            ? `${currentOverallImpact.toFixed(1)} – ${t(l.labelKey)}`
                            : currentOverallImpact.toFixed(1);
                        })()
                      : t("tabs.assets.dialog.notRated", {
                          defaultValue: "Not rated",
                        })
                  }
                  size="small"
                  sx={{
                    backgroundColor: "rgba(255,255,255,0.25)",
                    color:
                      currentOverallImpact > 0 ? "white" : "text.secondary",
                    fontWeight: "bold",
                    fontSize: "0.8rem",
                    border: "1px solid rgba(255,255,255,0.4)",
                  }}
                />
              </Stack>
            </Paper>

            {/* Impact Ratings */}
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                {t("tabs.assets.dialog.impactRatings", {
                  defaultValue: "Impact Ratings",
                })}
              </Typography>
              {(units ?? 1) > 1 && (
                <Alert severity="info" sx={{ mb: 1.5 }} data-testid="asset-units-hint">
                  {t("tabs.assets.dialog.unitsHint", {
                    count: units,
                    defaultValue:
                      "×{{count}}: this asset stands for {{count}} identical units. The same weakness hits all of them at once — does the impact cover all units failing together?",
                  })}
                </Alert>
              )}
              <Grid container spacing={2}>
                {editedAsset.impactRatings.map((rating) => {
                  // Safety without a value and not settable (no derived
                  // safety impact, no manual override) only confused —
                  // hidden until there is something to show or set
                  // (manual test 2026-11-08); the override checkbox above
                  // brings it back. People, physical and infrastructure
                  // assets always show it: harm to them is what safety is
                  // about — with where the value comes from.
                  const safetyCentral = SAFETY_CENTRAL_GROUPS.has(editedAsset.assetGroup);
                  if (
                    rating.criterionId === SAFETY_CRITERION_ID &&
                    !isPhysicalManual &&
                    !editedAsset.physicalImpact &&
                    rating.value !== "na" &&
                    !safetyCentral
                  ) {
                    return null;
                  }
                  const criterion = PREDEFINED_IMPACT_CRITERIA.find(
                    (c) => c.id === rating.criterionId,
                  );
                  const name = criterion
                    ? t(`${IMPACT_CRITERION_KEY_PREFIX}.${criterion.id}.name`)
                    : "";
                  const description = criterion
                    ? t(
                        `${IMPACT_CRITERION_KEY_PREFIX}.${criterion.id}.description`,
                      )
                    : "";
                  return (
                    <Grid item xs={12} sm={6} md={4} key={rating.criterionId}>
                      <Paper variant="outlined" sx={{ p: 1.5 }}>
                        <Stack
                          direction="row"
                          spacing={1}
                          alignItems="center"
                          sx={{ mb: 1 }}
                        >
                          <Typography
                            variant="body2"
                            fontWeight="medium"
                            sx={{ flexGrow: 1 }}
                          >
                            {name}
                          </Typography>
                          <Tooltip title={description ?? ""} placement="top">
                            <InfoIcon fontSize="small" color="action" />
                          </Tooltip>
                        </Stack>
                        {rating.criterionId === SAFETY_CRITERION_ID ? (
                          <>
                          <SafetySeveritySelect
                            manual={isPhysicalManual}
                            value={
                              rating.value === "na"
                                ? "na"
                                : (editedAsset.physicalImpact ?? null)
                            }
                            derived={editedAsset.physicalImpact}
                            onChange={handleSafetySeverityChange}
                          />
                          {!isPhysicalManual && !editedAsset.physicalImpact && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              display="block"
                              sx={{ mt: 0.5 }}
                              data-testid="asset-safety-source-hint"
                            >
                              {t("tabs.assets.dialog.safetySourceHint", {
                                defaultValue:
                                  "Derived from safety annotations in the DFD or from hazard items (safety-relevant projects). Without either: set it with the manual safety impact override above.",
                              })}
                            </Typography>
                          )}
                          </>
                        ) : (
                        <Select
                          value={
                            rating.value === null ||
                            rating.value === undefined ||
                            rating.value === 0
                              ? ""
                              : rating.value
                          }
                          onChange={(e) =>
                            handleImpactChange(
                              rating.criterionId,
                              e as SelectChangeEvent<number>,
                            )
                          }
                          size="small"
                          fullWidth
                          displayEmpty
                          renderValue={(val) => {
                            if (!val && val !== 0) {
                              return (
                                <em style={{ color: "#9e9e9e" }}>
                                  {t("tabs.assets.dialog.notRated", {
                                    defaultValue: "Not rated",
                                  })}
                                </em>
                              );
                            }
                            if (val === "na") {
                              return (
                                <Stack
                                  direction="row"
                                  spacing={1}
                                  alignItems="center"
                                >
                                  <Box
                                    sx={{
                                      width: 12,
                                      height: 12,
                                      borderRadius: "50%",
                                      backgroundColor: "#94a3b8",
                                      flexShrink: 0,
                                    }}
                                  />
                                  <span>
                                    {t("common.notApplicable", {
                                      defaultValue: "N/A – Not applicable",
                                    })}
                                  </span>
                                </Stack>
                              );
                            }
                            // Standard impact scale: show color dot + label
                            const level = scale.levels.find(
                              (l) => l.value === Number(val),
                            );
                            if (!level) return String(val);
                            return (
                              <Stack
                                direction="row"
                                spacing={1}
                                alignItems="center"
                              >
                                <Box
                                  sx={{
                                    width: 12,
                                    height: 12,
                                    borderRadius: "50%",
                                    backgroundColor: getImpactColor(
                                      level.value,
                                    ),
                                    flexShrink: 0,
                                  }}
                                />
                                <span>
                                  {level.value} – {t(level.labelKey)}
                                </span>
                              </Stack>
                            );
                          }}
                        >
                          <MenuItem value="">
                            <em>
                              {t("tabs.assets.dialog.notRated", {
                                defaultValue: "Not rated",
                              })}
                            </em>
                          </MenuItem>
                          <MenuItem value="na">
                            <Stack
                              direction="row"
                              spacing={1}
                              alignItems="center"
                            >
                              <Box
                                sx={{
                                  width: 12,
                                  height: 12,
                                  borderRadius: "50%",
                                  backgroundColor: "#94a3b8",
                                  flexShrink: 0,
                                }}
                              />
                              <span>
                                {t("common.notApplicable", {
                                  defaultValue: "N/A – Not applicable",
                                })}
                              </span>
                            </Stack>
                          </MenuItem>
                          {scale.levels.map((level) => (
                                <MenuItem key={level.value} value={level.value}>
                                  <Stack
                                    direction="row"
                                    spacing={1}
                                    alignItems="center"
                                  >
                                    <Box
                                      sx={{
                                        width: 12,
                                        height: 12,
                                        borderRadius: "50%",
                                        backgroundColor: getImpactColor(
                                          level.value,
                                        ),
                                        flexShrink: 0,
                                      }}
                                    />
                                    <span>
                                      {level.value} - {t(level.labelKey)}
                                    </span>
                                  </Stack>
                                </MenuItem>
                              ))}
                        </Select>
                        )}
                      </Paper>
                    </Grid>
                  );
                })}
              </Grid>
            </Box>

            {/* HVA — High-Value Asset Assessment (Infrastructure / Physical only) */}
            {showHVA && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  {t("tabs.assets.dialog.hvaTitle", {
                    defaultValue: "High-Value Asset Assessment",
                  })}
                </Typography>
                <Grid container spacing={2}>
                  <Grid item xs={12} sm={6}>
                    <FormControl size="small" fullWidth>
                      <InputLabel>
                        {t("tabs.assets.dialog.hvaReplacementLeadTime", {
                          defaultValue: "Replacement Lead Time",
                        })}
                      </InputLabel>
                      <Select
                        value={
                          editedAsset.properties?.replacementLeadTime ?? ""
                        }
                        label={t("tabs.assets.dialog.hvaReplacementLeadTime", {
                          defaultValue: "Replacement Lead Time",
                        })}
                        onChange={(e) =>
                          setEditedAsset((prev) => ({
                            ...prev,
                            properties: {
                              ...prev.properties,
                              replacementLeadTime: (e.target.value ||
                                undefined) as
                                | "<3m (low)"
                                | "3-6m (medium)"
                                | "6-12m (high)"
                                | ">12m (critical)"
                                | undefined,
                            },
                          }))
                        }
                      >
                        <MenuItem value="">
                          <em>
                            {t("tabs.assets.dialog.notSet", {
                              defaultValue: "Not set",
                            })}
                          </em>
                        </MenuItem>
                        <MenuItem value="<3m (low)">
                          {t("tabs.assets.dialog.leadTimeOption.lt3m", {
                            defaultValue: "<3 months — low",
                          })}
                        </MenuItem>
                        <MenuItem value="3-6m (medium)">
                          {t("tabs.assets.dialog.leadTimeOption.m3to6", {
                            defaultValue: "3–6 months — medium",
                          })}
                        </MenuItem>
                        <MenuItem value="6-12m (high)">
                          {t("tabs.assets.dialog.leadTimeOption.m6to12", {
                            defaultValue: "6–12 months — high",
                          })}
                        </MenuItem>
                        <MenuItem value=">12m (critical)">
                          {t("tabs.assets.dialog.leadTimeOption.gt12m", {
                            defaultValue: ">12 months — critical",
                          })}
                        </MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <FormControl size="small" fullWidth>
                      <InputLabel>
                        {t("tabs.assets.dialog.hvaVendorDependency", {
                          defaultValue: "Vendor Dependency",
                        })}
                      </InputLabel>
                      <Select
                        value={editedAsset.properties?.vendorDependency ?? ""}
                        label={t("tabs.assets.dialog.hvaVendorDependency", {
                          defaultValue: "Vendor Dependency",
                        })}
                        onChange={(e) =>
                          setEditedAsset((prev) => ({
                            ...prev,
                            properties: {
                              ...prev.properties,
                              vendorDependency: (e.target.value ||
                                undefined) as
                                | "multi_vendor"
                                | "limited"
                                | "single_source"
                                | undefined,
                            },
                          }))
                        }
                      >
                        <MenuItem value="">
                          <em>
                            {t("tabs.assets.dialog.notSet", {
                              defaultValue: "Not set",
                            })}
                          </em>
                        </MenuItem>
                        <MenuItem value="multi_vendor">
                          {t("tabs.assets.dialog.vendorOption.multiVendor", {
                            defaultValue: "Multi-vendor",
                          })}
                        </MenuItem>
                        <MenuItem value="limited">
                          {t("tabs.assets.dialog.vendorOption.limited", {
                            defaultValue: "Limited suppliers",
                          })}
                        </MenuItem>
                        <MenuItem value="single_source">
                          {t("tabs.assets.dialog.vendorOption.singleSource", {
                            defaultValue: "Single source",
                          })}
                        </MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <FormControl size="small" fullWidth>
                      <InputLabel>
                        {t("tabs.assets.dialog.hvaSpareAvailability", {
                          defaultValue: "Spare Availability",
                        })}
                      </InputLabel>
                      <Select
                        value={editedAsset.properties?.spareAvailability ?? ""}
                        label={t("tabs.assets.dialog.hvaSpareAvailability", {
                          defaultValue: "Spare Availability",
                        })}
                        onChange={(e) =>
                          setEditedAsset((prev) => ({
                            ...prev,
                            properties: {
                              ...prev.properties,
                              spareAvailability: (e.target.value ||
                                undefined) as
                                | "on_site"
                                | "supplier"
                                | "none"
                                | undefined,
                            },
                          }))
                        }
                      >
                        <MenuItem value="">
                          <em>
                            {t("tabs.assets.dialog.notSet", {
                              defaultValue: "Not set",
                            })}
                          </em>
                        </MenuItem>
                        <MenuItem value="on_site">
                          {t("tabs.assets.dialog.spareOption.onSite", {
                            defaultValue: "On-site spare",
                          })}
                        </MenuItem>
                        <MenuItem value="supplier">
                          {t("tabs.assets.dialog.spareOption.supplier", {
                            defaultValue: "Orderable from supplier",
                          })}
                        </MenuItem>
                        <MenuItem value="none">
                          {t("tabs.assets.dialog.spareOption.none", {
                            defaultValue: "No spare available",
                          })}
                        </MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <TextField
                      size="small"
                      fullWidth
                      label={t("tabs.assets.dialog.hvaLeadTimeNote", {
                        defaultValue: "Lead Time Note (optional)",
                      })}
                      value={
                        editedAsset.properties?.replacementLeadTimeNote ?? ""
                      }
                      onChange={(e) =>
                        setEditedAsset((prev) => ({
                          ...prev,
                          properties: {
                            ...prev.properties,
                            replacementLeadTimeNote:
                              e.target.value || undefined,
                          },
                        }))
                      }
                      placeholder={t("tabs.assets.dialog.hvaLeadTimeNotePlaceholder", {
                        defaultValue: "e.g. 18–24 months, ASML allocation queue",
                      })}
                    />
                  </Grid>

                  <Grid item xs={12}>
                    <TextField
                      size="small"
                      fullWidth
                      multiline
                      rows={2}
                      label={t("tabs.assets.dialog.hvaRationale", {
                        defaultValue: "HVA Rationale",
                      })}
                      value={editedAsset.properties?.highValueRationale ?? ""}
                      onChange={(e) =>
                        setEditedAsset((prev) => ({
                          ...prev,
                          properties: {
                            ...prev.properties,
                            highValueRationale: e.target.value || undefined,
                          },
                        }))
                      }
                      placeholder={t(
                        "tabs.assets.dialog.hvaRationalePlaceholder",
                      )}
                    />
                  </Grid>
                </Grid>
              </Box>
            )}
          </TabPanel>

          {/* ── Tab 1: Security Goals ───────────────────────────────────── */}
          <TabPanel value={tabValue} index={1}>
            {errors.securityGoals && (
              <Alert severity="error">{errors.securityGoals}</Alert>
            )}

            {goalErrorTypes.length > 0 && (
              <Alert severity="error" sx={{ mb: 1 }}>
                {t("tabs.assets.goalCards.rationaleAlert", {
                  goals: goalErrorTypes.join(", "),
                  defaultValue:
                    "Manual decisions need a rationale: {{goals}}",
                })}
              </Alert>
            )}

            {/* ── Security goal cards (design doc §4.2) ─────────────────── */}
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.5 }}>
              <Typography variant="subtitle2">
                {t("tabs.assets.goalCards.heading", {
                  defaultValue: "Security goals",
                })}
              </Typography>
              <Tooltip
                arrow
                placement="right"
                title={t("tabs.assets.goalCards.help", {
                  defaultValue:
                    "Goals are suggested from the asset's DFD relations; their level follows the impact criteria of the goal's violation. Adjust or exclude a suggestion only with a rationale.",
                })}
              >
                <HelpOutlineIcon sx={{ fontSize: 15, color: "text.secondary", cursor: "help" }} />
              </Tooltip>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
              {t("tabs.assets.goalCards.subheading", {
                defaultValue:
                  "The damage potential (tab 1) is the upper bound. Each card shows why the goal applies and what drives its level.",
              })}
            </Typography>

            {goalCards.card.map(({ goal, state }) => renderGoalCard(goal, state))}

            {goalCards.card.length === 0 && (
              <Box sx={{ py: 2, textAlign: "center", color: "text.secondary" }}>
                <Typography variant="body2">
                  {t("tabs.assets.goalCards.empty", {
                    defaultValue:
                      "No security goal suggested — link the asset to DFD elements or add a goal below.",
                  })}
                </Typography>
              </Box>
            )}

            {goalCards.excluded.length > 0 && (
              <Box sx={{ mt: 1.5 }}>
                <Typography variant="caption" fontWeight="bold" color="text.secondary">
                  {t("tabs.assets.goalCards.excludedHeading", {
                    defaultValue: "Excluded goals",
                  })}
                </Typography>
                {goalCards.excluded.map(({ goal, state }) => renderGoalCard(goal, state))}
              </Box>
            )}

            {goalCards.hidden.length > 0 && (
              <Box sx={{ mt: 1.5 }}>
                <Typography variant="caption" fontWeight="bold" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
                  {t("tabs.assets.goalCards.addHeading", {
                    defaultValue: "Add a security goal",
                  })}
                </Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  {goalCards.hidden.map(({ state }) => (
                    <Chip
                      key={state.type}
                      label={`+ ${t(`${SECURITY_GOAL_KEY_PREFIX}.${state.type}.name`)} (${state.type})`}
                      size="small"
                      variant="outlined"
                      onClick={() => handleAddGoal(state.type)}
                      data-testid={`add-goal-${state.type}`}
                    />
                  ))}
                </Stack>
              </Box>
            )}
          </TabPanel>
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>
          {t("common.cancel", { defaultValue: "Cancel" })}
        </Button>
        <Button onClick={handleSave} variant="contained">
          {t("common.save", { defaultValue: "Save" })}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default AssetDialog;