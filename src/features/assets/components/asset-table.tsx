// ==================== ASSET TABLE ====================
// Displays assets in a MUI DataGrid
//
// Column order:
//   ID | Name | Type | [Factors] | Safety | Overall | Aggregated | HVA | Sec. Goals | Downstream | DFD Links | Actions
//
// Sec. Goals: SecurityGoalChips — level + state marker per goal from goalState().
//
// Fixes applied vs previous version:
//   - ASSET_GROUP_CONFIG imported from "shared" (asset-color-constants.ts)
//   - Category icons kept as local map (React elements cannot go in shared)
//   - getCategoryFromAsset(): derives category from ID prefix (DA/SY/PR/IN/HU)
//     → asset.category to survive any field-name variant
//   - ID chip width 95 so content is never clipped
//   - DFD Links tooltip uses JSX Box — plain "\n" strings are not rendered by MUI Tooltip
//   - columnVisibilityModel controlled via useState → user toggles persist across renders
//   - NO GridToolbar slot (causes "Component is not a function" crash in x-data-grid v7)
//   - All hardcoded strings replaced with t() — no more isGerman ternaries for UI text
//
// Compatible with @mui/x-data-grid v7

import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  DataGrid,
  GridColDef,
  GridActionsCellItem,
  GridRenderCellParams,
  useGridApiRef,
} from "@mui/x-data-grid";
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import type { AssetHazardSummary } from "shared/models/asset-hazard-reference-types"; // or barrel: "shared"
import { resolveAssetPhysicalImpact } from "app/utils/resolve-asset-physical-impact";
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Hub as ShowInGraphIcon,
  Star as StarIcon,
  LocalFireDepartment as FlameIcon,
  AccountTree as DerivedIcon,
  EditNote as ManualIcon,
  TableRows as ShowColumnsIcon,
  FilterAlt as ReviewFilterIcon,
  FilterList as FilterIcon,
  // Category icons — kept local, shared cannot hold React elements
  Article as DataIcon,
  Functions as FunctionIcon,
  Computer as SystemIcon,
  Settings as ProcessIcon,
  Dns as InfraIcon,
  Inventory2 as PhysicalIcon,
  Cloud as ServiceIcon,
  Person as HumanIcon,
  Nature as EnvironmentIcon,
} from "@mui/icons-material";

import type { Asset, AssetConfiguration, AssetToAssetRelationReference } from "../models/asset-types";
import type { DFDElementLink } from "../models/dfd-asset-link-types";
import { getDownstreamCount } from "../utils/asset-graph-utils";
import { buildAssetLinks } from "../utils/asset-links";
import {
  NO_ASSET_FILTER,
  getCategoryFromAsset,
  isAssetFilterActive,
  type AssetFilter,
} from "../utils/asset-filter";
import { AssetLinkChips } from "./asset-link-chips";
import { SecurityGoalChips } from "./security-goal-chips";
import {
  PREDEFINED_IMPACT_CRITERIA,
  IMPACT_SCALES,
  impactScaleFor,
  type ImpactLabelVocabulary,
  SAFETY_CRITERION_ID,
  IMPACT_CRITERION_KEY_PREFIX,
} from "../models/asset-impact-types";
import {
  getImpactLevel,
  calculateOverallImpact,
} from "../services/asset-impact-calculator";

// Import color config from shared — no dependency on dfd-types or relation-types
import {
  ASSET_GROUP_CONFIG,
  SAFETY_SEVERITY_COLOR,
  isOverrideSeverity,
  safetyImpactI18nKey,
  withSeverityClass,
  type AssetGroup,
  type SafetyImpact,
} from "shared";

// ==================== TYPES ====================

export interface AssetTableProps {
  assets: Asset[];
  configuration: AssetConfiguration;
  /** Names of the impact levels (ISO/SAE 21434 under iso-21434). */
  impactLabelVocabulary?: ImpactLabelVocabulary;
  a2aRelations?: AssetToAssetRelationReference[];
  /**
   * Canonical asset-to-asset relations (assets.relations) for the "Asset
   * Links" column. Separate from `a2aRelations`, which still feeds the
   * Downstream column (direction semantics open, see requirements B12).
   */
  assetLinkRelations?: readonly AssetToAssetRelationReference[];
  /** Per-asset hazard links (endangeredBy / contributesTo), projected by the app layer. */
  hazardLinks?: Record<string, AssetHazardSummary>;
  onEdit: (asset: Asset) => void;
  /** Request deletion (the parent confirms). Omitted → no delete action. */
  onDelete?: (asset: Asset) => void;
  /** "Show in graph" (FR-V13). Omitted → no action. */
  onShowInGraph?: (asset: Asset) => void;
  /**
   * "Show in table" from the asset graph (FR-V13, way back): a new object per
   * request. The row is brought into view and marked.
   */
  highlightRequest?: { readonly assetId: string } | null;
  /**
   * Ids of assets with errors or warnings in the findings. Given → the bar
   * offers the "Needs review only" filter.
   */
  needsReview?: ReadonlySet<string>;
  /**
   * Leveled DFD (Phase 6c): the table sits in a group accordion and takes
   * the height of its rows instead of filling the panel.
   */
  autoHeight?: boolean;
  /**
   * Leveled DFD (Phase 6c): "Show factors" and "Needs review only" set once
   * for all group tables (AssetTableToolbar above the groups). Given → the
   * table has no toolbar of its own and follows these settings.
   */
  view?: AssetTableView;
  /**
   * Grouping by system (asset-tab-system-grouping-design.md, G4): the rows
   * come in the order of the hierarchy (no initial sort) and the ID cell is
   * indented by `depth`; `shared` rows carry a mark (G3). Absent → as before.
   */
  rowLayout?: ReadonlyMap<string, AssetRowLayout>;
}

/** Indentation and shared mark of one row in the grouping by system. */
export interface AssetRowLayout {
  readonly depth: number;
  readonly shared: boolean;
}

/**
 * How the asset table is divided into sections. The toolbar offers every
 * entry of ASSET_GROUPINGS, so a further mode (e.g. "by process", process
 * assets orthogonal to the system) is one more entry, its texts and its
 * section builder — no change of the toolbar.
 */
export type AssetGrouping = "diagram" | "system";
export const ASSET_GROUPINGS: readonly AssetGrouping[] = ["diagram", "system"];

const GROUPING_TEXT: Record<AssetGrouping, { label: string; hint: string; fallback: string }> = {
  diagram: { label: "byDiagram", hint: "byDiagramHint", fallback: "By diagram" },
  system: { label: "bySystem", hint: "bySystemHint", fallback: "By system" },
};

/** Settings of the asset table toolbar. */
export interface AssetTableView {
  factorsVisible: boolean;
  reviewOnly: boolean;
  /** Section mode; given → the toolbar offers the switch (G1, G6: a view setting, not in the file). */
  grouping?: AssetGrouping;
}

// ==================== TOOLBAR ====================

export interface AssetTableToolbarProps {
  view: AssetTableView;
  onChange: (view: AssetTableView) => void;
  /** Ids of assets that need review; given → the review filter is offered. */
  needsReview?: ReadonlySet<string>;
  /** Assets counted for the review filter. */
  reviewCount: number;
  /** Asset type and criticality filter (AF-1); given → offered. */
  filter?: AssetTableFilterProps;
}

export interface AssetTableFilterProps {
  value: AssetFilter;
  onChange: (filter: AssetFilter) => void;
  /** The asset types present, with their count. */
  typeCounts: readonly { type: AssetGroup; count: number }[];
  /** Criticality levels of the project's impact scale, lowest first. */
  levels: readonly { value: number; labelKey: string; color?: string }[];
  /** Assets shown after every filter of the bar, and all assets. */
  shown: number;
  total: number;
}

/**
 * "Show factors", "Needs review only" and the type / criticality filter —
 * per table or once above the groups.
 */
export const AssetTableToolbar: React.FC<AssetTableToolbarProps> = ({
  view,
  onChange,
  needsReview,
  reviewCount,
  filter,
}) => {
  const { t, i18n } = useTranslation();
  const isGerman = i18n.language === "de";
  const filtered = !!filter && (isAssetFilterActive(filter.value) || (view.reviewOnly && !!needsReview));
  // AF-2: every present type is ticked by default; unticking hides the type
  // (as the relation filter of the asset graph). The filter keeps the shown
  // types — all ticked = no type filter (types: []). The last ticked type
  // cannot be unticked: the table would be empty without a filter to see.
  const presentTypes = filter?.typeCounts.map((c) => c.type) ?? [];
  const shownTypes = filter && filter.value.types.length > 0 ? presentTypes.filter((type) => filter.value.types.includes(type)) : presentTypes;
  const setShownTypes = (next: readonly AssetGroup[]) => {
    if (!filter || next.length === 0) return;
    const all = presentTypes.every((type) => next.includes(type));
    filter.onChange({ ...filter.value, types: all ? [] : presentTypes.filter((type) => next.includes(type)) });
  };
  const toggleType = (type: AssetGroup) =>
    setShownTypes(shownTypes.includes(type) ? shownTypes.filter((other) => other !== type) : [...shownTypes, type]);
  const typeLabel = (type: AssetGroup) => (isGerman ? ASSET_GROUP_CONFIG[type].labelDE : ASSET_GROUP_CONFIG[type].label);
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 2,
        px: 1,
        py: 1,
        borderBottom: "1px solid",
        borderColor: "divider",
        backgroundColor: "grey.50",
      }}
      data-testid="asset-table-toolbar"
    >
      {view.grouping && (
        <Stack direction="row" spacing={1} alignItems="center" data-testid="asset-grouping">
          <Typography variant="body2" color="text.secondary">
            {t("tabs.assets.groups.grouping", { defaultValue: "Grouping" })}
          </Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={view.grouping}
            onChange={(_, next: AssetGrouping | null) => {
              if (next) onChange({ ...view, grouping: next });
            }}
          >
            {ASSET_GROUPINGS.map((mode) => (
              <Tooltip key={mode} arrow title={t(`tabs.assets.groups.${GROUPING_TEXT[mode].hint}`)}>
                <ToggleButton
                  value={mode}
                  data-testid={`asset-grouping-${mode}`}
                  sx={{ textTransform: "none", py: 0.25 }}
                >
                  {t(`tabs.assets.groups.${GROUPING_TEXT[mode].label}`, { defaultValue: GROUPING_TEXT[mode].fallback })}
                </ToggleButton>
              </Tooltip>
            ))}
          </ToggleButtonGroup>
        </Stack>
      )}
      {/* AF-2b: the two filter dropdowns first, then the buttons. */}
      {filter && filter.typeCounts.length > 0 && (
        <FormControl size="small" sx={{ minWidth: 190 }} data-testid="asset-type-filter">
          <InputLabel id="asset-type-filter-label">{t("tabs.assets.filter.type", { defaultValue: "Asset type" })}</InputLabel>
          <Select
            multiple
            labelId="asset-type-filter-label"
            label={t("tabs.assets.filter.type", { defaultValue: "Asset type" })}
            value={[...shownTypes]}
            onChange={() => {
              /* the items toggle themselves (the last ticked one stays) */
            }}
            renderValue={() =>
              shownTypes.length === presentTypes.length
                ? t("tabs.assets.filter.allTypes", { defaultValue: "All types" })
                : shownTypes.length <= 2
                  ? shownTypes.map(typeLabel).join(", ")
                  : t("tabs.assets.filter.someTypes", {
                      shown: shownTypes.length,
                      total: presentTypes.length,
                      defaultValue: "{{shown}} of {{total}} types",
                    })
            }
            startAdornment={<FilterIcon fontSize="small" sx={{ mr: 1 }} />}
            SelectDisplayProps={{ "data-testid": "asset-type-filter-select" } as React.HTMLAttributes<HTMLDivElement>}
          >
            {filter.typeCounts.map(({ type, count }) => {
              const checked = shownTypes.includes(type);
              const last = checked && shownTypes.length === 1;
              return (
                <MenuItem
                  key={type}
                  value={type}
                  dense
                  disabled={last}
                  onClick={() => toggleType(type)}
                  aria-checked={checked}
                  data-testid={`asset-type-filter-${type}`}
                >
                  <Checkbox size="small" checked={checked} sx={{ p: 0.5, mr: 1 }} />
                  <Box component="span" sx={{ display: "inline-flex", mr: 1, color: ASSET_GROUP_CONFIG[type].color }}>
                    {ASSET_GROUP_ICONS[type]}
                  </Box>
                  <ListItemText primary={`${typeLabel(type)} (${count})`} />
                </MenuItem>
              );
            })}
            <Divider />
            <MenuItem
              dense
              disabled={shownTypes.length === presentTypes.length}
              onClick={() => setShownTypes(presentTypes)}
              data-testid="asset-type-filter-all"
            >
              <ListItemText primary={t("tabs.assets.filter.showAllTypes", { defaultValue: "Show all types" })} />
            </MenuItem>
          </Select>
        </FormControl>
      )}
      {filter && filter.levels.length > 0 && (
        <FormControl size="small" sx={{ minWidth: 170 }}>
          <InputLabel id="asset-criticality-filter-label">{t("tabs.assets.filter.criticality", { defaultValue: "Criticality" })}</InputLabel>
          <Select
            labelId="asset-criticality-filter-label"
            label={t("tabs.assets.filter.criticality", { defaultValue: "Criticality" })}
            value={filter.value.minLevel ?? ""}
            onChange={(e) => {
              const raw = e.target.value as string | number;
              filter.onChange({ ...filter.value, minLevel: raw === "" ? null : Number(raw) });
            }}
            displayEmpty
            startAdornment={<FilterIcon fontSize="small" sx={{ mr: 1 }} />}
            inputProps={{ "data-testid": "asset-criticality-filter" }}
            SelectDisplayProps={{ "data-testid": "asset-criticality-filter-select" } as React.HTMLAttributes<HTMLDivElement>}
          >
            <MenuItem value="">
              <em>{t("tabs.assets.filter.allLevels", { defaultValue: "All levels" })}</em>
            </MenuItem>
            {[...filter.levels].reverse().map((level, index) => (
              <MenuItem key={level.value} value={level.value}>
                <Stack direction="row" spacing={1} alignItems="center">
                  {level.color && (
                    <Box component="span" sx={{ width: 10, height: 10, borderRadius: "2px", bgcolor: level.color, flexShrink: 0 }} />
                  )}
                  <span>
                    {/* AF-2b: nothing is above the highest level — its name alone. */}
                    {index === 0
                      ? t(level.labelKey)
                      : t("tabs.assets.filter.fromLevel", {
                          level: t(level.labelKey),
                          defaultValue: "{{level}} or higher",
                        })}
                  </span>
                </Stack>
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}
      {filter && filter.value.minLevel !== null && (
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={filter.value.includeUnrated}
              onChange={(e) => filter.onChange({ ...filter.value, includeUnrated: e.target.checked })}
              inputProps={{ "aria-label": "include-unrated" }}
              data-testid="asset-unrated-filter"
            />
          }
          label={t("tabs.assets.filter.includeUnrated", { defaultValue: "also unrated" })}
          sx={{ "& .MuiFormControlLabel-label": { fontSize: "0.875rem" }, mr: 0 }}
        />
      )}
      <Button
        size="small"
        variant="outlined"
        startIcon={<ShowColumnsIcon />}
        onClick={() => onChange({ ...view, factorsVisible: !view.factorsVisible })}
        color={view.factorsVisible ? "primary" : "inherit"}
        sx={{ textTransform: "none" }}
      >
        {t(
          view.factorsVisible
            ? "tabs.assets.tooltips.hideFactors"
            : "tabs.assets.tooltips.showFactors",
        )}
      </Button>
      {needsReview && (
        <Tooltip
          arrow
          title={t("tabs.assets.reviewFilter.tooltip", {
            defaultValue:
              "Show only assets with errors or warnings in the findings",
          })}
        >
          <Button
            size="small"
            variant={view.reviewOnly ? "contained" : "outlined"}
            startIcon={<ReviewFilterIcon />}
            onClick={() => onChange({ ...view, reviewOnly: !view.reviewOnly })}
            color={view.reviewOnly ? "warning" : "inherit"}
            aria-pressed={view.reviewOnly}
            data-testid="asset-review-filter"
            sx={{ textTransform: "none" }}
          >
            {t("tabs.assets.reviewFilter.label", {
              count: reviewCount,
              defaultValue: "Needs review only ({{count}})",
            })}
          </Button>
        </Tooltip>
      )}
      {filtered && filter && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ ml: "auto" }}>
          <Typography variant="caption" color="text.secondary" data-testid="asset-filter-count">
            {t("tabs.assets.filter.shown", {
              shown: filter.shown,
              total: filter.total,
              defaultValue: "{{shown}} of {{total}} assets shown",
            })}
          </Typography>
          <Button
            size="small"
            onClick={() => {
              filter.onChange(NO_ASSET_FILTER);
              if (view.reviewOnly) onChange({ ...view, reviewOnly: false });
            }}
            data-testid="asset-filter-reset"
            sx={{ textTransform: "none" }}
          >
            {t("tabs.assets.filter.reset", { defaultValue: "Reset filter" })}
          </Button>
        </Stack>
      )}
    </Box>
  );
};

/** Indentation per hierarchy level in the grouping by system (G4). */
const INDENT_PX = 14;

// ==================== CATEGORY ICONS ====================
// Icons cannot live in shared (React elements) — kept local and merged with ASSET_GROUP_CONFIG

const ASSET_GROUP_ICONS: Record<AssetGroup, React.ReactElement> = {
  data: <DataIcon sx={{ fontSize: 14 }} />,
  function: <FunctionIcon sx={{ fontSize: 14 }} />,
  system: <SystemIcon sx={{ fontSize: 14 }} />,
  infrastructure: <InfraIcon sx={{ fontSize: 14 }} />,
  process: <ProcessIcon sx={{ fontSize: 14 }} />,
  physical: <PhysicalIcon sx={{ fontSize: 14 }} />,
  service: <ServiceIcon sx={{ fontSize: 14 }} />,
  human: <HumanIcon sx={{ fontSize: 14 }} />,
  environment: <EnvironmentIcon sx={{ fontSize: 14 }} />,
};

// ==================== IMPACT STYLES ====================

const AGGREGATED_IMPACT_STYLES: Record<
  string,
  { bg: string; color: string; labelKey: string }
> = {
  CRITICAL: { bg: "#ef4444", color: "#fff", labelKey: "tabs.assets.impactLabels.critical" },
  "HIGH+":  { bg: "#f97316", color: "#fff", labelKey: "tabs.assets.impactLabels.highPlus" },
  HIGH:     { bg: "#f59e0b", color: "#fff", labelKey: "tabs.assets.impactLabels.high" },
  "MED+":   { bg: "#eab308", color: "#fff", labelKey: "tabs.assets.impactLabels.medPlus" },
  MED:      { bg: "#64748b", color: "#fff", labelKey: "tabs.assets.impactLabels.med" },
  LOW:      { bg: "#94a3b8", color: "#1e293b", labelKey: "tabs.assets.impactLabels.low" },
};

// Severity-based colors and labels — the canonical safety scale (safety-types.ts).
function physicalImpactStyle(
  impact: SafetyImpact | undefined,
): { bg: string; color: string; severityKey: string } | undefined {
  if (!impact || impact === "none") return undefined;
  return {
    bg: SAFETY_SEVERITY_COLOR[impact],
    color: "#fff",
    severityKey: safetyImpactI18nKey(impact),
  };
}

function getBusinessImpactBg(level: number, maxLevels: number): string {
  const palettes: Record<number, string[]> = {
    3: ["#22c55e", "#eab308", "#ef4444"],
    4: ["#22c55e", "#eab308", "#f97316", "#ef4444"],
    5: ["#22c55e", "#eab308", "#f97316", "#ef4444", "#a855f7"],
  };
  const palette = palettes[maxLevels] ?? palettes[4];
  return palette[Math.min(level - 1, palette.length - 1)] ?? "#94a3b8";
}

// ==================== COMPONENT ====================

/** How long a row stays marked after "Show in table" (FR-V13). */
export const HIGHLIGHT_MS = 5000;

/**
 * Times (ms after a "Show in table" request) at which a table with
 * autoHeight scrolls the row into view: after the first paint, after the
 * accordion transition and after the row heights were measured.
 */
export const SCROLL_RETRY_MS = [50, 350, 800] as const;

export const AssetTable = React.memo<AssetTableProps>(
  ({
    assets,
    configuration,
    impactLabelVocabulary = "default",
    a2aRelations = [],
    assetLinkRelations,
    hazardLinks,
    onEdit,
    onDelete,
    onShowInGraph,
    highlightRequest,
    needsReview,
    autoHeight = false,
    view,
    rowLayout,
  }) => {
    const { t, i18n } = useTranslation();
    const apiRef = useGridApiRef();
    const [highlightedId, setHighlightedId] = useState<string | null>(null);
    const isGerman = i18n.language === "de";

    // ── "Needs review only" filter ────────────────────────────────────────
    const [ownReviewOnly, setReviewOnly] = useState(false);
    const reviewOnly = view ? view.reviewOnly : ownReviewOnly;
    const reviewCount = useMemo(
      () => (needsReview ? assets.filter((a) => needsReview.has(a.id)).length : 0),
      [assets, needsReview],
    );
    const filterActive = reviewOnly && !!needsReview;
    // ── "Show in table" from the asset graph (FR-V13) ─────────────────────
    useEffect(() => {
      if (!highlightRequest) return;
      const id = highlightRequest.assetId;
      setHighlightedId(id);
      // A row hidden by the review filter would stay invisible — lift it.
      if (needsReview && !needsReview.has(id)) setReviewOnly(false);
      const frame = requestAnimationFrame(() => {
        const api = apiRef.current;
        if (!api?.getSortedRowIds) return;
        const index = api.getSortedRowIds().indexOf(id);
        if (index < 0) return;
        const pageSize = api.state?.pagination?.paginationModel?.pageSize ?? 25;
        api.setPage(Math.floor(index / pageSize));
        api.scrollToIndexes({ rowIndex: index % pageSize });
      });
      // A grid with autoHeight (group accordions) has no scroll area of its
      // own: bring the row into view in the page. The page is not final yet
      // — the group accordion may still be opening and the grid measures
      // its row heights after the first paint — so a single scroll falls
      // short for a row further down. Repeat until the layout has settled.
      const scrollTimers = autoHeight
        ? SCROLL_RETRY_MS.map((ms) =>
            setTimeout(
              () => apiRef.current?.getRowElement?.(id)?.scrollIntoView?.({ block: "center" }),
              ms,
            ),
          )
        : [];
      // The mark is a pointer, not a state: it fades after a few seconds.
      const timer = setTimeout(() => setHighlightedId(null), HIGHLIGHT_MS);
      return () => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        scrollTimers.forEach(clearTimeout);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightRequest]);

    const rows = useMemo(
      () => (filterActive ? assets.filter((a) => needsReview!.has(a.id)) : assets),
      [assets, needsReview, filterActive],
    );

    // ── Column visibility ─────────────────────────────────────────────────
    const factorFields = useMemo(
      () => configuration.impactCriteria.map(({ id }) => `impact_${id}`),
      [configuration.impactCriteria],
    );

    const [columnVisibilityModel, setColumnVisibilityModel] = useState<
      Record<string, boolean>
    >(() => Object.fromEntries(factorFields.map((f) => [f, false])));

    const ownFactorsVisible = factorFields.some(
      (f) => columnVisibilityModel[f] !== false,
    );
    const factorsVisible = view ? view.factorsVisible : ownFactorsVisible;
    // Under the shared toolbar the factor columns follow its setting.
    const effectiveVisibilityModel = useMemo(
      () =>
        view
          ? {
              ...columnVisibilityModel,
              ...Object.fromEntries(factorFields.map((f) => [f, view.factorsVisible])),
            }
          : columnVisibilityModel,
      [view, columnVisibilityModel, factorFields],
    );

    const handleToggleFactors = () => {
      const next = !factorsVisible;
      setColumnVisibilityModel((prev) => ({
        ...prev,
        ...Object.fromEntries(factorFields.map((f) => [f, next])),
      }));
    };

    // ── Downstream counts (derived from Asset-to-Asset graph) ────────────
    const assetLinks = useMemo(
      () => buildAssetLinks(assets, assetLinkRelations ?? []),
      [assets, assetLinkRelations],
    );

    const downstreamCounts = useMemo(
      () =>
        Object.fromEntries(
          assets.map((a) => [a.id, getDownstreamCount(a.id, a2aRelations)]),
        ),
      [assets, a2aRelations],
    );

    // ── Columns ───────────────────────────────────────────────────────────

    // Length of the longest display id — sizes the ID column (a number, so
    // the columns are not rebuilt on every asset edit).
    const longestId = useMemo(
      () => Math.max(0, ...assets.map((a) => (a.displayId ?? a.id).length)),
      [assets],
    );

    const maxDepth = useMemo(
      () => (rowLayout ? Math.max(0, ...[...rowLayout.values()].map((l) => l.depth)) : 0),
      [rowLayout],
    );
    const columns = useMemo<GridColDef<Asset>[]>(() => {
      const scale = impactScaleFor(configuration.impactScale, impactLabelVocabulary);

      // ── ID — colored chip using category color ─────────────────────────
      // Wide enough for the longest display id (an imported component's
      // assets carry the instance prefix, "SDC1:DA-001" — cut in half at
      // 95 px, manual test 2026-11-08); the full id in a tooltip as well.
      const idColumn: GridColDef<Asset> = {
        field: "id",
        headerName: t("tabs.assets.columns.id"),
        width: Math.max(95, Math.min(180, 36 + 7.5 * longestId)) + INDENT_PX * maxDepth,
        sortable: true,
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const category = getCategoryFromAsset(params.row);
          const cfg = category ? ASSET_GROUP_CONFIG[category] : undefined;
          const depth = rowLayout?.get(params.row.id)?.depth ?? 0;
          return (
            <Box
              component="span"
              sx={{ pl: `${INDENT_PX * depth}px`, display: "inline-flex" }}
              data-testid={rowLayout ? `asset-row-depth-${depth}` : undefined}
            >
            <Tooltip title={params.row.displayId ?? String(params.value)}>
            <Chip
              label={params.row.displayId ?? params.value}
              size="small"
              variant="outlined"
              sx={{
                fontFamily: "monospace",
                fontSize: "0.72rem",
                height: 20,
                borderColor: cfg?.color ?? "#94a3b8",
                color: cfg?.color ?? "#64748b",
                "& .MuiChip-label": { px: 0.75 },
              }}
            />
            </Tooltip>
            </Box>
          );
        },
      };

      // ── Name ───────────────────────────────────────────────────────────
      const nameColumn: GridColDef<Asset> = {
        field: "name",
        headerName: t("tabs.assets.columns.name"),
        width: 160,
        minWidth: 100,
        sortable: true,
        renderCell: (params: GridRenderCellParams<Asset>) => (
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0 }}>
          <Tooltip title={params.value || ""}>
            <Typography
              variant="body2"
              sx={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {params.value || "-"}
            </Typography>
          </Tooltip>
          {rowLayout?.get(params.row.id)?.shared && (
            <Tooltip
              title={t("tabs.assets.groups.sharedMarkHint", {
                defaultValue: "Assigned to more than one system — also listed under Shared",
              })}
            >
              <Chip
                label={t("tabs.assets.groups.sharedMark", { defaultValue: "shared" })}
                size="small"
                variant="outlined"
                data-testid="asset-row-shared"
                sx={{ height: 18, fontSize: "0.68rem", flexShrink: 0 }}
              />
            </Tooltip>
          )}
          </Stack>
        ),
      };

      // ── Type — icon + colored badge from ASSET_GROUP_CONFIG ────────────
      const typeColumn: GridColDef<Asset> = {
        field: "assetType",
        headerName: t("tabs.assets.columns.type"),
        width: 115,
        sortable: true,
        valueGetter: (params: { row: Asset }) =>
          getCategoryFromAsset(params.row) ?? "",
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const category = getCategoryFromAsset(params.row);
          if (!category)
            return <Typography color="text.disabled">–</Typography>;

          const cfg = ASSET_GROUP_CONFIG[category];
          const icon = ASSET_GROUP_ICONS[category];
          // cfg.label / cfg.labelDE come from shared constants — not i18n strings
          const label = isGerman ? cfg.labelDE : cfg.label;

          return (
            <Stack direction="row" spacing={0.5} alignItems="center">
              <Box sx={{ color: cfg.color, display: "flex" }}>{icon}</Box>
              <Chip
                label={label}
                size="small"
                sx={{
                  backgroundColor: cfg.colorLight,
                  color: cfg.color,
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  height: 20,
                  border: `1px solid ${cfg.color}44`,
                  "& .MuiChip-label": { px: 0.75 },
                }}
              />
            </Stack>
          );
        },
      };

      // ── Individual Impact Factor Columns (hidden by default) ───────────
      const impactFactorColumns: GridColDef<Asset>[] =
        configuration.impactCriteria.map(({ id: criterionId }) => {
          const criterion = PREDEFINED_IMPACT_CRITERIA.find(
            (c) => c.id === criterionId,
          );
          const headerName = criterion
            ? t(`${IMPACT_CRITERION_KEY_PREFIX}.${criterionId}.name`, {
                defaultValue: criterionId,
              })
            : criterionId;
          const description = criterion
            ? t(`${IMPACT_CRITERION_KEY_PREFIX}.${criterionId}.description`, {
                defaultValue: "",
              })
            : "";

          return {
            field: `impact_${criterionId}`,
            headerName,
            width: 80,
            sortable: true,
            align: "center" as const,
            headerAlign: "center" as const,
            hideable: true,
            valueGetter: (params: { row: Asset }) =>
              params.row.impactRatings?.find(
                (r) => r.criterionId === criterionId,
              )?.value ?? null,
            renderCell: (params: GridRenderCellParams<Asset>) => {
              const value = params.value as number | "na" | null;
              if (value === "na") {
                return (
                  <Tooltip title={`${headerName}: N/A`}>
                    <Chip
                      label="N/A"
                      size="small"
                      sx={{
                        backgroundColor: "#94a3b8",
                        color: "#fff",
                        height: 20,
                        fontSize: "0.8rem",
                      }}
                    />
                  </Tooltip>
                );
              }
              if (!value || value === 0)
                return <Typography color="text.disabled">–</Typography>;

              const levelLabel = getImpactLevelLabel(value, scale, t);
              const bg = getImpactColorByLevel(value, scale.levels.length);

              return (
                <Tooltip
                  arrow
                  placement="top"
                  title={
                    <Box sx={{ p: 0.5 }}>
                      <Typography
                        variant="caption"
                        fontWeight="bold"
                        display="block"
                      >
                        {headerName}
                      </Typography>
                      <Typography variant="caption" display="block">
                        {description}
                      </Typography>
                      <Typography
                        variant="caption"
                        display="block"
                        sx={{ mt: 0.5 }}
                      >
                        {levelLabel} ({value})
                      </Typography>
                    </Box>
                  }
                >
                  <Chip
                    label={value}
                    size="small"
                    sx={{
                      backgroundColor: bg,
                      color: "#fff",
                      fontWeight: "bold",
                      minWidth: 28,
                      height: 20,
                      fontSize: "0.8rem",
                      cursor: "help",
                    }}
                  />
                </Tooltip>
              );
            },
          };
        });

      // ── Safety Impact ──────────────────────────────────────────────────
      const safetyImpactColumn: GridColDef<Asset> = {
        field: "physicalImpact",
        headerName: t("tabs.assets.columns.safetyImpact"),
        width: 115,
        sortable: true,
        align: "center",
        headerAlign: "center",
        renderHeader: () => (
          <Tooltip
            arrow
            placement="top"
            title={
              <Box sx={{ p: 0.5 }}>
                <Typography variant="caption" fontWeight="bold" display="block">
                  {t("tabs.assets.tooltips.safetyImpact.title")}
                </Typography>
                <Typography
                  variant="caption"
                  display="block"
                  color="rgba(255,255,255,0.8)"
                  sx={{ mt: 0.5, maxWidth: 220, whiteSpace: "normal" }}
                >
                  {t("tabs.assets.tooltips.safetyImpact.description")}
                </Typography>
              </Box>
            }
          >
            <Typography
              variant="caption"
              fontWeight={600}
              sx={{ cursor: "help" }}
            >
              {t("tabs.assets.columns.safetyImpact")}
            </Typography>
          </Tooltip>
        ),
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const row = params.row;
          // Resolve effective physical impact: manual > HazardItem chain > legacy annotation.
          const resolved = resolveAssetPhysicalImpact(
            row,
            hazardLinks?.[row.id],
          );
          const impact = resolved.level;
          const fromHazard = resolved.source === "hazard";
          const fromBarrier = resolved.source === "barrier";
          const source: "derived" | "manual" | undefined =
            resolved.source === "manual"
              ? "manual"
              : resolved.source
                ? "derived"
                : undefined;
          if (!impact) return <Typography color="text.disabled">–</Typography>;

          const style = physicalImpactStyle(impact) ?? {
            bg: "#94a3b8",
            color: "#1e293b",
            severityKey: safetyImpactI18nKey(impact),
          };
          const isManual = source === "manual";

          return (
            <Tooltip
              arrow
              placement="top"
              title={
                <Box sx={{ p: 0.5 }}>
                  <Typography
                    variant="caption"
                    fontWeight="bold"
                    display="block"
                  >
                    {t("tabs.assets.tooltips.safetyImpact.title")}
                  </Typography>
                  <Stack
                    direction="row"
                    spacing={0.5}
                    alignItems="center"
                    sx={{ mt: 0.5 }}
                  >
                    {isManual ? (
                      <ManualIcon sx={{ fontSize: 12, color: "#fbbf24" }} />
                    ) : (
                      <DerivedIcon sx={{ fontSize: 12, color: "#60a5fa" }} />
                    )}
                    <Typography variant="caption" color="rgba(255,255,255,0.8)">
                      {fromHazard
                        ? t("tabs.assets.tooltips.safetyImpact.hazard", {
                            defaultValue: "Derived from hazard",
                          })
                        : fromBarrier
                        ? t("tabs.assets.tooltips.safetyImpact.barrier")
                        : t(
                            isManual
                              ? "tabs.assets.tooltips.safetyImpact.manual"
                              : "tabs.assets.tooltips.safetyImpact.derived",
                          )}
                    </Typography>
                  </Stack>
                  {resolved.conflict && (
                    <Typography
                      variant="caption"
                      display="block"
                      color="rgba(255,180,120,0.95)"
                      sx={{ mt: 0.5, maxWidth: 220, whiteSpace: "normal" }}
                    >
                      ⚠ {t("tabs.assets.tooltips.safetyImpact.conflict")}
                    </Typography>
                  )}
                  {row.physicalImpactRationale && (
                    <Typography
                      variant="caption"
                      display="block"
                      color="rgba(255,220,0,0.9)"
                      sx={{ mt: 0.5, maxWidth: 220, whiteSpace: "normal" }}
                    >
                      ℹ {row.physicalImpactRationale}
                    </Typography>
                  )}
                </Box>
              }
            >
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Chip
                  label={t(style.severityKey, {
                    defaultValue: impact,
                  })}
                  size="small"
                  sx={{
                    backgroundColor: style.bg,
                    color: style.color,
                    fontWeight: 700,
                    fontSize: "0.8rem",
                    height: 20,
                    cursor: "help",
                  }}
                />
                <Box
                  sx={{
                    width: 14,
                    height: 14,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: isManual ? "#fbbf2422" : "#3b82f622",
                    border: `1px solid ${isManual ? "#fbbf24" : "#3b82f6"}`,
                  }}
                >
                  {isManual ? (
                    <ManualIcon sx={{ fontSize: 9, color: "#fbbf24" }} />
                  ) : (
                    <DerivedIcon sx={{ fontSize: 9, color: "#60a5fa" }} />
                  )}
                </Box>
              </Stack>
            </Tooltip>
          );
        },
      };

      // ── Business Impact (Overall) ──────────────────────────────────────
      const businessImpactColumn: GridColDef<Asset> = {
        field: "overallImpact",
        headerName: t("tabs.assets.columns.overallImpact"),
        width: 115,
        sortable: true,
        align: "center",
        headerAlign: "center",
        renderHeader: () => (
          <Tooltip
            arrow
            placement="top"
            title={
              <Box sx={{ p: 0.5 }}>
                <Typography variant="caption" fontWeight="bold" display="block">
                  {t("tabs.assets.tooltips.overallImpact.title")}
                </Typography>
                <Typography
                  variant="caption"
                  display="block"
                  color="rgba(255,255,255,0.8)"
                  sx={{ mt: 0.5, maxWidth: 220, whiteSpace: "normal" }}
                >
                  {t("tabs.assets.tooltips.overallImpact.description")}
                </Typography>
              </Box>
            }
          >
            <Typography
              variant="caption"
              fontWeight={600}
              sx={{ cursor: "help" }}
            >
              {t("tabs.assets.columns.overallImpact")}
            </Typography>
          </Tooltip>
        ),
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const value = params.value as number;
          if (!value || value === 0)
            return <Typography color="text.disabled">–</Typography>;

          const level = getImpactLevel(value, configuration.roundingMethod);
          const bg = getBusinessImpactBg(level, scale.levels.length);
          const scaleLevel = scale.levels.find(
            (l) => l.value === Math.round(level),
          );
          const label = scaleLevel ? t(scaleLevel.labelKey) : "-";

          // Weighted average — secondary signal for ranking among same-level assets.
          // Shown alongside the conservative (MAX) level when method = conservative.
          const avgValue =
            configuration.calculationMethod === "conservative"
              ? calculateOverallImpact(
                  params.row.impactRatings,
                  "average",
                  configuration.roundingMethod,
                  configuration.impactCriteria,
                )
              : null;

          const factorLines =
            params.row.impactRatings
              ?.filter(
                (r): r is typeof r & { value: number } =>
                  typeof r.value === "number",
              )
              .map(
                (r) =>
                  `${getCriterionLabel(r.criterionId, t)}: ${r.value.toFixed(1)}`,
              ) ?? [];

          const naLines =
            params.row.impactRatings
              ?.filter((r) => r.value === "na")
              .map((r) => `${getCriterionLabel(r.criterionId, t)}: N/A`) ?? [];

          const methodKey =
            configuration.calculationMethod === "conservative"
              ? "tabs.assets.tooltips.overallImpact.conservative"
              : "tabs.assets.tooltips.overallImpact.average";

          return (
            <Tooltip
              arrow
              title={
                <Box sx={{ whiteSpace: "pre-line" }}>
                  <Typography
                    variant="caption"
                    fontWeight="bold"
                    display="block"
                    gutterBottom
                  >
                    {t("tabs.assets.tooltips.overallImpact.title")}
                  </Typography>
                  <Typography
                    variant="caption"
                    display="block"
                    color="rgba(255,255,255,0.7)"
                    sx={{ mb: 0.5 }}
                  >
                    {t(methodKey)}
                  </Typography>
                  {factorLines.join("\n")}

                  {naLines.length > 0 && (
                    <Typography
                      variant="caption"
                      display="block"
                      sx={{ opacity: 0.6 }}
                    >
                      {naLines.join("\n")}
                    </Typography>
                  )}

                  <Box
                    sx={{
                      mt: 1,
                      pt: 1,
                      borderTop: "1px solid rgba(255,255,255,0.3)",
                    }}
                  >
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Box
                        sx={{
                          width: 12,
                          height: 12,
                          borderRadius: "50%",
                          backgroundColor: bg,
                          border: "1px solid rgba(255,255,255,0.5)",
                        }}
                      />
                      <Typography variant="caption" fontWeight="bold">
                        {label} ({value.toFixed(1)})
                        {avgValue !== null && avgValue !== value && (
                          <> &nbsp;·&nbsp; Ø {avgValue.toFixed(1)}</>
                        )}
                      </Typography>
                    </Stack>
                  </Box>
                </Box>
              }
            >
              <Chip
                label={
                  avgValue !== null && avgValue !== value
                    ? `${value.toFixed(1)} · Ø ${avgValue.toFixed(1)}`
                    : value.toFixed(1)
                }
                size="small"
                sx={{
                  backgroundColor: bg,
                  color: level >= 2 ? "#fff" : "#1e293b",
                  fontWeight: 700,
                  fontSize: "0.8rem",
                  height: 20,
                  cursor: "help",
                  maxWidth: "none",
                }}
              />
            </Tooltip>
          );
        },
      };

      // ── Aggregated Impact ──────────────────────────────────────────────
      const aggregatedImpactColumn: GridColDef<Asset> = {
        field: "aggregatedImpact",
        headerName: t("tabs.assets.columns.aggregatedImpact"),
        width: 115,
        sortable: true,
        align: "center",
        headerAlign: "center",
        renderHeader: () => (
          <Tooltip
            arrow
            placement="top"
            title={
              <Box sx={{ p: 0.5 }}>
                <Typography variant="caption" fontWeight="bold" display="block">
                  {t("tabs.assets.tooltips.aggregatedImpact.title")}
                </Typography>
                <Typography
                  variant="caption"
                  display="block"
                  color="rgba(255,255,255,0.8)"
                  sx={{ mt: 0.5, maxWidth: 220, whiteSpace: "normal" }}
                >
                  {t("tabs.assets.tooltips.aggregatedImpact.description")}
                </Typography>
              </Box>
            }
          >
            <Typography
              variant="caption"
              fontWeight={600}
              sx={{ cursor: "help" }}
            >
              {t("tabs.assets.columns.aggregatedImpact")}
            </Typography>
          </Tooltip>
        ),
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const row = params.row;
          const agg = row.aggregatedImpact as string | undefined;
          if (!agg) return <Typography color="text.disabled">–</Typography>;

          const style = AGGREGATED_IMPACT_STYLES[agg] ?? {
            bg: "#94a3b8",
            color: "#1e293b",
            labelKey: agg,
          };

          const safetyOverrideActive =
            (row as Asset & { safetyOverrideActive?: boolean })
              .safetyOverrideActive ??
            (isOverrideSeverity(row.physicalImpact) &&
              row.physicalImpactSource !== "manual" &&
              agg === "CRITICAL");

          const displayLabel = t(style.labelKey, { defaultValue: agg });

          return (
            <Tooltip
              arrow
              placement="top"
              title={
                <Box sx={{ p: 0.5 }}>
                  <Typography
                    variant="caption"
                    fontWeight="bold"
                    display="block"
                    gutterBottom
                  >
                    {t("tabs.assets.tooltips.aggregatedImpact.title")}
                  </Typography>
                  <Typography
                    variant="caption"
                    display="block"
                    color="rgba(255,255,255,0.7)"
                  >
                    {t("tabs.assets.tooltips.aggregatedImpact.description")}
                  </Typography>
                  {safetyOverrideActive && (
                    <Stack
                      direction="row"
                      spacing={0.5}
                      alignItems="center"
                      sx={{ mt: 0.5 }}
                    >
                      <FlameIcon sx={{ fontSize: 12, color: "#f87171" }} />
                      <Typography
                        variant="caption"
                        color="#f87171"
                        fontWeight="bold"
                      >
                        {t(
                          "tabs.assets.tooltips.aggregatedImpact.safetyOverride",
                        )}
                      </Typography>
                    </Stack>
                  )}
                  {agg === "HIGH+" && (
                    <Typography
                      variant="caption"
                      display="block"
                      color="rgba(255,220,0,0.9)"
                      sx={{ mt: 0.5 }}
                    >
                      {t("tabs.assets.tooltips.aggregatedImpact.highPlus")}
                    </Typography>
                  )}
                </Box>
              }
            >
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Chip
                  label={displayLabel}
                  size="small"
                  sx={{
                    backgroundColor: style.bg,
                    color: style.color,
                    fontWeight: 700,
                    fontSize: "0.8rem",
                    height: 20,
                    cursor: "help",
                    ...(agg === "CRITICAL" && {
                      boxShadow: "0 0 0 2px #ef444455",
                    }),
                  }}
                />
                {safetyOverrideActive && (
                  <FlameIcon sx={{ fontSize: 13, color: "#f87171" }} />
                )}
              </Stack>
            </Tooltip>
          );
        },
      };

      // ── HVA ────────────────────────────────────────────────────────────
      const hvaColumn: GridColDef<Asset> = {
        field: "hva",
        headerName: t("tabs.assets.columns.hva"),
        width: 115,
        sortable: true,
        align: "center",
        headerAlign: "center",
        valueGetter: (params: { row: Asset }) =>
          params.row.properties?.isHighValueAsset ? 1 : 0,
        renderHeader: () => (
          <Tooltip
            arrow
            placement="top"
            title={
              <Box sx={{ p: 0.5 }}>
                <Typography variant="caption" fontWeight="bold" display="block">
                  {t("tabs.assets.tooltips.hva.title")}
                </Typography>
                <Typography
                  variant="caption"
                  display="block"
                  color="rgba(255,255,255,0.8)"
                  sx={{ mt: 0.5, maxWidth: 240, whiteSpace: "normal" }}
                >
                  {t("tabs.assets.tooltips.hva.description")}
                </Typography>
                <Box sx={{ mt: 0.75 }}>
                  {(["critical", "high", "medium", "low"] as const).map(
                    (lvl) => (
                      <Typography
                        key={lvl}
                        variant="caption"
                        display="block"
                        sx={{ mt: 0.25 }}
                      >
                        {t(`tabs.assets.tooltips.hva.${lvl}`)}
                      </Typography>
                    ),
                  )}
                </Box>
              </Box>
            }
          >
            <Typography
              variant="caption"
              fontWeight={600}
              sx={{ cursor: "help" }}
            >
              {t("tabs.assets.columns.hva")}
            </Typography>
          </Tooltip>
        ),
        renderCell: (params: GridRenderCellParams<Asset>) => {
          if (!params.row.properties?.isHighValueAsset)
            return <Typography color="text.disabled">–</Typography>;
          return (
            <Tooltip
              arrow
              placement="top"
              title={t("tabs.assets.tooltips.hva.title")}
            >
              <StarIcon sx={{ fontSize: 16, color: "#f59e0b" }} />
            </Tooltip>
          );
        },
      };

      // ── Downstream ────────────────────────────────────────────────────
      const downstreamColumn: GridColDef<Asset> = {
        field: "downstream",
        width: 200,
        sortable: true,
        align: "center",
        headerAlign: "center",
        valueGetter: (params: { row: Asset }) =>
          downstreamCounts[params.row.id] ?? 0,
        renderHeader: () => (
          <Tooltip
            arrow
            placement="top"
            title={
              <Box sx={{ p: 0.5 }}>
                <Typography variant="caption" fontWeight="bold" display="block">
                  {t("tabs.assets.tooltips.downstream.title")}
                </Typography>
                <Typography
                  variant="caption"
                  display="block"
                  color="rgba(255,255,255,0.8)"
                  sx={{ mt: 0.5, maxWidth: 220, whiteSpace: "normal" }}
                >
                  {t("tabs.assets.tooltips.downstream.description")}
                </Typography>
              </Box>
            }
          >
            <Typography
              variant="caption"
              fontWeight={600}
              sx={{ cursor: "help" }}
            >
              {t("tabs.assets.columns.downstream")}
            </Typography>
          </Tooltip>
        ),
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const count = downstreamCounts[params.row.id] ?? 0;
          if (count === 0)
            return <Typography color="text.disabled">–</Typography>;
          return (
            <Tooltip
              arrow
              placement="top"
              title={t("tabs.assets.tooltips.downstream.count", { count })}
            >
              <Chip
                label={count}
                size="small"
                sx={{
                  backgroundColor: count >= 3 ? "#f97316" : "#64748b",
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: "0.8rem",
                  height: 20,
                  minWidth: 28,
                  cursor: "help",
                }}
              />
            </Tooltip>
          );
        },
      };

      // ── Security Goals (CIANAAA) ───────────────────────────────────────
      const securityGoalsColumn: GridColDef<Asset> = {
        field: "securityGoals",
        headerName: t("tabs.assets.columns.securityGoals"),
        width: 280,
        sortable: false,
        renderHeader: () => (
          <Tooltip
            arrow
            placement="top"
            title={
              <Box sx={{ p: 0.5 }}>
                <Typography variant="caption" fontWeight="bold" display="block">
                  {t("tabs.assets.tooltips.cianaaa.title")}
                </Typography>
                <Typography
                  variant="caption"
                  display="block"
                  color="rgba(255,255,255,0.8)"
                  sx={{ mt: 0.5, maxWidth: 220, whiteSpace: "normal" }}
                >
                  {t("tabs.assets.tooltips.cianaaa.description")}
                </Typography>
              </Box>
            }
          >
            <Typography
              variant="caption"
              fontWeight={600}
              sx={{ cursor: "help" }}
            >
              {t("tabs.assets.columns.securityGoals")}
            </Typography>
          </Tooltip>
        ),
        renderCell: (params: GridRenderCellParams<Asset>) => (
          <SecurityGoalChips
            asset={params.row}
            impactScale={configuration.impactScale}
          />
        ),
      };

      // ── DFD Links ─────────────────────────────────────────────────────
      const linkedElementsColumn: GridColDef<Asset> = {
        field: "linkedDFDElements",
        headerName: t("tabs.assets.columns.linkedElements"),
        width: 260,
        minWidth: 180,
        sortable: false,
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const row = params.row;
          if (!row?.linkedDFDElements)
            return <Typography color="text.disabled">–</Typography>;

          const links: DFDElementLink[] = row.linkedDFDElements;
          if (!Array.isArray(links) || links.length === 0) {
            return (
              <Chip
                label={t("tabs.assets.notLinked")}
                size="small"
                color="warning"
                variant="outlined"
                sx={{ fontSize: "0.65rem" }}
              />
            );
          }

          // Group multiple entries with same elementId into one chip
          const grouped = new Map<
            string,
            { link: DFDElementLink; relations: string[] }
          >();
          for (const link of links) {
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
                link,
                relations: link.relationType ? [link.relationType] : [],
              });
            }
          }

          const entries = Array.from(grouped.values());

          return (
            <Stack
              direction="row"
              spacing={0.5}
              flexWrap="wrap"
              useFlexGap
              sx={{ py: 0.5 }}
            >
              {entries.map(({ link, relations }) => {
                const displayId = link.displayId ?? link.elementId.slice(0, 8);
                const relStr =
                  relations.length > 0 ? relations.join("; ") : "–";
                const chipLabel = `${displayId}: ${relStr}`;

                const tooltipContent = (
                  <Box sx={{ p: 0.5 }}>
                    <Typography
                      variant="caption"
                      fontWeight="bold"
                      display="block"
                    >
                      {displayId}
                    </Typography>
                    <Typography
                      variant="caption"
                      display="block"
                      color="rgba(255,255,255,0.8)"
                    >
                      {link.elementName ?? ""}
                      {link.elementType ? ` [${link.elementType}]` : ""}
                    </Typography>
                    {link.qualifier && (
                      <Typography
                        variant="caption"
                        display="block"
                        color="rgba(255,220,0,0.9)"
                        sx={{ mt: 0.25 }}
                      >
                        {t("tabs.assets.linkQualifier", {
                          qualifier: link.qualifier,
                          defaultValue: "qualifier: {{qualifier}}",
                        })}
                      </Typography>
                    )}
                  </Box>
                );

                return (
                  <Tooltip
                    key={link.elementId}
                    title={tooltipContent}
                    placement="top"
                    arrow
                  >
                    <Chip
                      label={chipLabel}
                      size="small"
                      variant="outlined"
                      sx={{
                        fontSize: "0.65rem",
                        height: "auto",
                        py: 0.25,
                        cursor: "default",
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
          );
        },
      };

      // ── Actions ────────────────────────────────────────────────────────
      const actionsColumn: GridColDef<Asset> = {
        field: "actions",
        type: "actions",
        headerName: t("common.actions", { defaultValue: "Actions" }),
        width: 70 + (onDelete ? 20 : 0) + (onShowInGraph ? 20 : 0),
        getActions: (params) => [
          ...(onShowInGraph
            ? [
                <GridActionsCellItem
                  key="graph"
                  icon={<ShowInGraphIcon />}
                  label={t("tabs.assets.showInGraph", { defaultValue: "Show in graph" })}
                  onClick={(e) => {
                    e.stopPropagation();
                    onShowInGraph(params.row);
                  }}
                />,
              ]
            : []),
          <GridActionsCellItem
            key="edit"
            icon={<EditIcon />}
            label={t("common.edit", { defaultValue: "Edit" })}
            onClick={() => onEdit(params.row)}
          />,
          ...(onDelete
            ? [
                <GridActionsCellItem
                  key="delete"
                  icon={<DeleteIcon />}
                  label={
                    params.row.importedFrom
                      ? t("tabs.assets.deleteWithInstance", {
                          defaultValue: "Removed with its component instance (delete the instance in the DFD)",
                        })
                      : t("common.delete", { defaultValue: "Delete" })
                  }
                  // an imported asset goes with its component instance (phase 4a-2)
                  disabled={!!params.row.importedFrom}
                  data-testid="asset-delete"
                  onClick={(e) => {
                    // The grid opens the edit dialog on row click — don't
                    // stack it under the delete confirmation.
                    e.stopPropagation();
                    onDelete(params.row);
                  }}
                />,
              ]
            : []),
        ],
      };

      // ── Column visibility ──────────────────────────────────────────────
      // Safety: visible when safety criterion is in config
      const showSafetyColumn = configuration.impactCriteria.some(
        (c) => c.id === SAFETY_CRITERION_ID,
      );

      // HVA: visible when any infrastructure/physical asset has HVA fields set
      const showHVAColumn = assets.some(
        (a) =>
          (a.assetGroup === "infrastructure" || a.assetGroup === "physical") &&
          (a.properties?.replacementLeadTime ||
            a.properties?.vendorDependency ||
            a.properties?.spareAvailability),
      );

      // Aggregated: visible when safety or HVA is visible
      const showAggregatedColumn = showSafetyColumn || showHVAColumn;

      // ── Hazards (HazardItem links — §6) ─────────────────────────────────
      const showHazardColumn =
        !!hazardLinks && Object.keys(hazardLinks).length > 0;

      const hazardColumn: GridColDef<Asset> = {
        field: "hazardLinks",
        headerName: t("tabs.assets.columns.hazards", {
          defaultValue: "Hazards",
        }),
        width: 120,
        sortable: false,
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const summary = hazardLinks?.[params.row.id];
          const mitigated = summary?.mitigates ?? [];
          if (
            !summary ||
            (summary.endangeredBy.length === 0 &&
              summary.contributesTo.length === 0 &&
              mitigated.length === 0)
          ) {
            return <Typography color="text.disabled">–</Typography>;
          }

          const worst = summary.worstSeverity;
          const style = physicalImpactStyle(worst) ?? {
            bg: "#94a3b8",
            color: "#1e293b",
            severityKey: "",
          };

          const renderLink = (
            l: AssetHazardSummary["endangeredBy"][number],
          ) => (
            <Typography
              key={l.hazardId}
              variant="caption"
              display="block"
              color="rgba(255,255,255,0.85)"
              sx={{ whiteSpace: "normal" }}
            >
              {l.externalRef ? `${l.externalRef} · ` : ""}
              {l.label}
              {l.severity
                ? ` — ${withSeverityClass(l.severity, t(safetyImpactI18nKey(l.severity)), impactLabelVocabulary)}`
                : ""}
              {l.relevance ? ` [${l.relevance}]` : ""}
            </Typography>
          );

          return (
            <Tooltip
              arrow
              placement="top"
              title={
                <Box sx={{ p: 0.5, maxWidth: 280 }}>
                  {summary.endangeredBy.length > 0 && (
                    <>
                      <Typography
                        variant="caption"
                        fontWeight="bold"
                        display="block"
                      >
                        {t("tabs.assets.tooltips.hazards.endangeredBy", {
                          defaultValue: "Endangered by",
                        })}
                      </Typography>
                      {summary.endangeredBy.slice(0, 8).map(renderLink)}
                      {summary.endangeredBy.length > 8 && (
                        <Typography
                          variant="caption"
                          color="rgba(255,255,255,0.6)"
                        >
                          +{summary.endangeredBy.length - 8} …
                        </Typography>
                      )}
                    </>
                  )}
                  {summary.contributesTo.length > 0 && (
                    <>
                      <Typography
                        variant="caption"
                        fontWeight="bold"
                        display="block"
                        sx={{ mt: summary.endangeredBy.length ? 0.75 : 0 }}
                      >
                        {t("tabs.assets.tooltips.hazards.contributesTo", {
                          defaultValue: "Contributes to",
                        })}
                      </Typography>
                      {summary.contributesTo.slice(0, 8).map(renderLink)}
                    </>
                  )}
                  {mitigated.length > 0 && (
                    <>
                      <Typography
                        variant="caption"
                        fontWeight="bold"
                        display="block"
                        sx={{
                          mt:
                            summary.endangeredBy.length || summary.contributesTo.length
                              ? 0.75
                              : 0,
                        }}
                      >
                        {t("tabs.assets.tooltips.hazards.mitigates")}
                      </Typography>
                      {mitigated.slice(0, 8).map(renderLink)}
                    </>
                  )}
                </Box>
              }
            >
              <Stack direction="row" spacing={0.5} alignItems="center">
                {summary.endangeredBy.length > 0 && (
                  <Chip
                    label={summary.endangeredBy.length}
                    size="small"
                    sx={{
                      backgroundColor: style.bg,
                      color: style.color,
                      fontWeight: 700,
                      fontSize: "0.8rem",
                      height: 20,
                      cursor: "help",
                      "& .MuiChip-label": { px: 0.6 },
                    }}
                  />
                )}
                {summary.contributesTo.length > 0 && (
                  <Chip
                    label={
                      summary.contributesTo.length === 1 &&
                      summary.contributesTo[0].relevance
                        ? `→ ${summary.contributesTo[0].relevance}`
                        : `→ ${summary.contributesTo.length}`
                    }
                    size="small"
                    variant="outlined"
                    sx={{
                      fontWeight: 600,
                      fontSize: "0.75rem",
                      height: 20,
                      cursor: "help",
                      "& .MuiChip-label": { px: 0.6 },
                    }}
                  />
                )}
                {mitigated.length > 0 && (
                  <Chip
                    label={`⊣ ${mitigated.length}`}
                    size="small"
                    variant="outlined"
                    sx={{
                      fontWeight: 600,
                      fontSize: "0.75rem",
                      height: 20,
                      cursor: "help",
                      "& .MuiChip-label": { px: 0.6 },
                    }}
                  />
                )}
              </Stack>
            </Tooltip>
          );
        },
      };

      // ── Asset Links ───────────────────────────────────────────────────
      // Asset-to-asset relations, read-only. Sorts by number of links, so
      // isolated assets can be found.
      const assetLinksColumn: GridColDef<Asset> = {
        field: "assetLinks",
        headerName: t("tabs.assets.columns.assetLinks", {
          defaultValue: "Asset Links",
        }),
        width: 240,
        minWidth: 160,
        sortable: true,
        valueGetter: (params: { row: Asset }) =>
          assetLinks.get(params.row.id)?.length ?? 0,
        renderCell: (params: GridRenderCellParams<Asset>) => {
          const links = assetLinks.get(params.row.id) ?? [];
          if (links.length === 0)
            return <Typography color="text.disabled">–</Typography>;
          return <AssetLinkChips links={links} />;
        },
      };

      // ── Column order ───────────────────────────────────────────────────
      // ID | Name | Type | [Factors] | Safety | Overall | Aggregated | HVA | Sec. Goals | Downstream | DFD Links | Asset Links | Actions
      return [
        idColumn,
        nameColumn,
        typeColumn,
        ...impactFactorColumns,
        ...(showSafetyColumn ? [safetyImpactColumn] : []),
        businessImpactColumn,
        ...(showAggregatedColumn ? [aggregatedImpactColumn] : []),
        ...(showHVAColumn ? [hvaColumn] : []),
        securityGoalsColumn,
        downstreamColumn,
        ...(showHazardColumn ? [hazardColumn] : []),
        linkedElementsColumn,
        assetLinksColumn,
        actionsColumn,
      ];
    }, [
      longestId,
      configuration,
      impactLabelVocabulary,
      t,
      isGerman,
      onEdit,
      onDelete,
      onShowInGraph,
      downstreamCounts,
      hazardLinks,
      assetLinks,
      rowLayout,
      maxDepth,
    ]);

    // ==================== EMPTY STATE ====================

    if (assets.length === 0) {
      return (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            height: "100%",
            minHeight: 200,
            color: "text.secondary",
          }}
        >
          <Typography variant="h6" gutterBottom>
            {t("tabs.assets.noAssets")}
          </Typography>
          <Typography variant="body2">
            {t("tabs.assets.noAssetsHint")}
          </Typography>
        </Box>
      );
    }

    // ==================== RENDER ====================

    return (
      <Box
        sx={{
          height: autoHeight ? "auto" : "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          boxShadow: 1,
          borderRadius: 1,
          border: "1px solid",
          borderColor: "divider",
          overflow: "hidden",
        }}
      >
        {!view && (
          <AssetTableToolbar
            view={{ factorsVisible, reviewOnly }}
            onChange={(next) => {
              if (next.factorsVisible !== factorsVisible) handleToggleFactors();
              if (next.reviewOnly !== reviewOnly) setReviewOnly(next.reviewOnly);
            }}
            needsReview={needsReview}
            reviewCount={reviewCount}
          />
        )}

        {/* DataGrid */}
        <Box sx={{ flexGrow: 1, minHeight: 0 }}>
          {filterActive && rows.length === 0 ? (
            <Typography
              variant="body2"
              color="text.secondary"
              data-testid="asset-review-empty"
              sx={{ p: 2 }}
            >
              {t("tabs.assets.reviewFilter.none", {
                defaultValue: "No asset needs review.",
              })}
            </Typography>
          ) : (
          <DataGrid
            apiRef={apiRef}
            autoHeight={autoHeight}
            rows={rows}
            columns={columns}
            columnVisibilityModel={effectiveVisibilityModel}
            onColumnVisibilityModelChange={setColumnVisibilityModel}
            getRowHeight={() => "auto"}
            pageSizeOptions={[10, 25, 50]}
            initialState={{
              pagination: { paginationModel: { pageSize: 25 } },
              // by system: the hierarchy's order until the analyst sorts
              sorting: {
                sortModel: rowLayout ? [] : [{ field: "aggregatedImpact", sort: "desc" }],
              },
            }}
            onRowClick={(params) => {
              // Clicking another row ends the mark at once.
              if (params.id !== highlightedId) setHighlightedId(null);
              onEdit(params.row);
            }}
            disableRowSelectionOnClick
            density="compact"
            sx={{
              border: "none",
              "& .MuiDataGrid-cell": {
                borderBottom: "1px solid",
                borderColor: "divider",
                py: 0.5,
                alignItems: "center",
              },
              "& .MuiDataGrid-main": {
                backgroundColor: "background.paper",
              },
              "& .MuiDataGrid-columnHeaders": {
                borderBottom: "2px solid",
                borderColor: "divider",
                backgroundColor: "background.paper",
              },
              "& .MuiDataGrid-columnHeader": {
                fontSize: "0.75rem",
                fontWeight: 600,
              },
              "& .MuiDataGrid-row--criticalImpact": {
                backgroundColor: "rgba(239,68,68,0.04)",
              },
              "& .MuiDataGrid-row:hover": { cursor: "pointer" },
              "& .MuiDataGrid-row--highlighted": {
                outline: "2px solid",
                outlineColor: "primary.main",
                outlineOffset: "-2px",
                backgroundColor: "action.selected",
              },
              "& .MuiDataGrid-footerContainer": {
                borderTop: "1px solid",
                borderColor: "divider",
                minHeight: 40,
              },
            }}
            getRowClassName={(params) =>
              [
                params.row.aggregatedImpact === "CRITICAL"
                  ? "MuiDataGrid-row--criticalImpact"
                  : "",
                params.id === highlightedId ? "MuiDataGrid-row--highlighted" : "",
              ].join(" ")
            }
          />
          )}
        </Box>
      </Box>
    );
  },
);

AssetTable.displayName = "AssetTable";

export default AssetTable;

// ==================== PURE HELPERS ====================

function getImpactColorByLevel(value: number, maxLevels: number): string {
  const palettes: Record<number, string[]> = {
    3: ["#22c55e", "#eab308", "#ef4444"],
    4: ["#22c55e", "#eab308", "#f97316", "#ef4444"],
    5: ["#22c55e", "#eab308", "#f97316", "#ef4444", "#a855f7"],
  };
  const palette = palettes[maxLevels] ?? palettes[4];
  return palette[Math.min(value - 1, palette.length - 1)] ?? "#6b7280";
}

function getImpactLevelLabel(
  value: number | string,
  scale: (typeof IMPACT_SCALES)[keyof typeof IMPACT_SCALES],
  t: TFunction,
): string {
  const numericValue = typeof value === "number" ? value : Number(value);
  if (value === "na" || isNaN(numericValue)) return "N/A";
  if (numericValue === 0) return "-";
  const level = scale.levels.find((l) => l.value === Math.round(numericValue));
  if (!level) return numericValue.toString();
  return t(level.labelKey);
}

function getCriterionLabel(criterionId: string, t: TFunction): string {
  return t(`tabs.assets.criterionLabels.${criterionId}`, {
    defaultValue: criterionId,
  });
}