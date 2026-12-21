import React, { useState, useCallback } from "react";
import { useTranslation } from 'react-i18next';
import {
  Box,
  Button,
  IconButton,
  Tooltip,
  Typography,
  Chip,
  Stack,
  CircularProgress,
  Divider,
  ToggleButtonGroup,
  ToggleButton,
  Menu,
  MenuItem,
} from "@mui/material";
import {
  Save as SaveIcon,
  Image as ImageIcon,
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
  Info as InfoIcon,
  Refresh as RefreshIcon,
  FormatListNumbered as AutoNumberIcon,
  Settings as SettingsIcon,
  DarkMode as DarkModeIcon,
  LightMode as LightModeIcon,
  ExitToApp as ImportIcon,
  Output as ExportIcon,
  Draw as DrawIcon,
  Description as DescriptionIcon,
  Hub as AssetGraphIcon,
  AddLink as InsertContextIcon,
  Widgets as ComponentImportIcon,
} from "@mui/icons-material";

import {
  DFDStats,
  DFDViewMode,
} from "../models/dfd-types";

import { ValidationResult } from "../services/dfd-validator";

interface DFDToolbarProps {
  viewMode: DFDViewMode;
  onViewModeChange: (
    event: React.MouseEvent<HTMLElement>,
    mode: DFDViewMode | null,
  ) => void;
  isDirty: boolean;
  validation: ValidationResult | null;
  stats: DFDStats | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onExportImage: () => void;
  onRefresh: () => void;
  onAutoNumber: () => void;
  onAutoNumberConfig: () => void;
  onExport: () => void;
  onImport: () => void;
  onSave: () => void;
  /** Leveled DFD (5h): "Insert as context…"; absent = not offered. */
  onInsertContext?: () => void;
  /** Multi-project TARA: "Import component TARA…"; absent = not offered. */
  onImportComponent?: () => void;
  /**
   * Leveled DFD (5l): renumber the page shown and its child pages. Present
   * = the numbering button opens a menu (all pages / this page).
   */
  onAutoNumberPage?: () => void;
  /** Name of the page shown, read when the menu opens. */
  getCurrentPageName?: () => string;
  /**
   * The multiprocess of the page shown that has no number yet (its name),
   * read when the menu opens; then "this page" is disabled — its parts
   * would get flat numbers.
   */
  getPageNumberingBlocker?: () => string | null;
}

// Disables Popper's window resize listener for all Tooltips in this toolbar.
// The toolbar is fixed-position — resize-based repositioning is unnecessary.
// Without this, every re-render of a Tooltip creates a new Popper instance
// that registers a debounced resize listener without removing the previous one,
// causing listener accumulation (242+ listeners after repeated renders).
const NO_RESIZE_POPPER_MODIFIERS = [
  { name: "eventListeners", options: { resize: false } },
];

export const DFDToolbar = React.memo<DFDToolbarProps>(
  ({
    viewMode,
    onViewModeChange,
    isDirty,
    validation,
    stats,
    darkMode,
    onToggleDarkMode,
    onExportImage,
    onRefresh,
    onAutoNumber,
    onAutoNumberConfig,
    onExport,
    onImport,
    onSave,
    onInsertContext,
    onImportComponent,
    onAutoNumberPage,
    getCurrentPageName,
    getPageNumberingBlocker,
  }) => {
    const { t } = useTranslation();
    // Leveled DFD (5l): numbering menu — all pages / this page.
    const [numberMenu, setNumberMenu] = useState<{
      anchor: HTMLElement;
      pageName: string;
      blocker: string | null;
    } | null>(null);
    React.useEffect(() => {
      console.log("🔥 DFDToolbar MOUNT");
      return () => console.log("❌ DFDToolbar UNMOUNT");
    }, []);

    return (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 2,
          py: 1,
          borderBottom: "1px solid",
          borderColor: "divider",
          backgroundColor: "background.paper",
          flexWrap: "wrap",
        }}
      >
        {/* View Mode Toggle */}
        <ToggleButtonGroup
          value={viewMode}
          exclusive
          onChange={onViewModeChange}
          size="small"
        >
          <Tooltip
            title={t("tabs.dfd.toolbar.draw", { defaultValue: "Draw DFD" })}
            arrow
            placement="bottom"
            slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
          >
            <ToggleButton value="draw">
              <DrawIcon fontSize="small" />
            </ToggleButton>
          </Tooltip>

          <Tooltip
            title={t("tabs.dfd.toolbar.describe", {
              defaultValue: "Describe DFD",
            })}
            arrow
            placement="bottom"
            slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
          >
            <ToggleButton value="describe">
              <DescriptionIcon fontSize="small" />
            </ToggleButton>
          </Tooltip>

          <Tooltip
            title={t("tabs.dfd.toolbar.assetGraph", {
              defaultValue: "Asset graph",
            })}
            arrow
            placement="bottom"
            slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
          >
            <ToggleButton value="graph" data-testid="dfd-view-graph">
              <AssetGraphIcon fontSize="small" />
            </ToggleButton>
          </Tooltip>
        </ToggleButtonGroup>

        <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />

        {/* Dark Mode Toggle - only in draw mode */}
        {viewMode === "draw" && (
          <>
            <Tooltip
              title={
                darkMode
                  ? t("tabs.dfd.toolbar.lightMode", {
                      defaultValue: "Switch to Light Mode",
                    })
                  : t("tabs.dfd.toolbar.darkMode", {
                      defaultValue: "Switch to Dark Mode",
                    })
              }
              slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
            >
              <IconButton size="small" onClick={onToggleDarkMode}>
                {darkMode ? (
                  <LightModeIcon fontSize="small" />
                ) : (
                  <DarkModeIcon fontSize="small" />
                )}
              </IconButton>
            </Tooltip>

            <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />
          </>
        )}

        {/* Export Image, Refresh & Auto-Number - only in draw mode */}
        {viewMode === "draw" && (
          <>
            <Tooltip
              title={t("tabs.dfd.toolbar.exportImage", {
                defaultValue: "Export as Image",
              })}
              slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
            >
              <IconButton size="small" onClick={onExportImage}>
                <ImageIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip
              title={t("tabs.dfd.toolbar.refresh", {
                defaultValue: "Refresh Validation",
              })}
              slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
            >
              <IconButton size="small" onClick={onRefresh}>
                <RefreshIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip
              title={t("tabs.dfd.toolbar.autoNumber", {
                defaultValue: "Auto-Number Labels",
              })}
              slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
            >
              <IconButton
                size="small"
                data-testid="toolbar-auto-number"
                onClick={(e) =>
                  onAutoNumberPage
                    ? setNumberMenu({
                        anchor: e.currentTarget,
                        pageName: getCurrentPageName?.() ?? "",
                        blocker: getPageNumberingBlocker?.() ?? null,
                      })
                    : onAutoNumber()
                }
              >
                <AutoNumberIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Menu
              anchorEl={numberMenu?.anchor}
              open={!!numberMenu}
              onClose={() => setNumberMenu(null)}
            >
              <MenuItem
                data-testid="auto-number-all"
                onClick={() => {
                  setNumberMenu(null);
                  onAutoNumber();
                }}
              >
                {t("tabs.dfd.toolbar.autoNumberAll", { defaultValue: "Renumber all pages" })}
              </MenuItem>
              <MenuItem
                data-testid="auto-number-page"
                disabled={!!numberMenu?.blocker}
                onClick={() => {
                  if (numberMenu?.blocker) return;
                  setNumberMenu(null);
                  onAutoNumberPage?.();
                }}
                sx={{ flexDirection: "column", alignItems: "flex-start" }}
              >
                {t("tabs.dfd.toolbar.autoNumberPage", {
                  defaultValue: 'Renumber "{{page}}" and its child pages',
                  page: numberMenu?.pageName ?? "",
                })}
                {numberMenu?.blocker && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    data-testid="auto-number-page-blocked"
                  >
                    {t("tabs.dfd.toolbar.autoNumberPageBlocked", {
                      defaultValue: '"{{mp}}" has no number yet — renumber all pages first',
                      mp: numberMenu.blocker,
                    })}
                  </Typography>
                )}
              </MenuItem>
            </Menu>
            {onInsertContext && (
              <Tooltip
                title={t("tabs.dfd.toolbar.insertContext", {
                  defaultValue: "Insert as context…",
                })}
                slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
              >
                <IconButton
                  size="small"
                  onClick={onInsertContext}
                  data-testid="toolbar-insert-context"
                >
                  <InsertContextIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {onImportComponent && (
              <Tooltip
                title={t("tabs.dfd.toolbar.importComponent", {
                  defaultValue: "Import component TARA…",
                })}
                slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
              >
                <IconButton
                  size="small"
                  onClick={onImportComponent}
                  data-testid="toolbar-import-component"
                >
                  <ComponentImportIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}

            <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />

            <Tooltip
              title={t("tabs.dfd.toolbar.settings", {
                defaultValue: "DFD Settings",
              })}
              slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
            >
              <IconButton size="small" onClick={onAutoNumberConfig}>
                <SettingsIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />
          </>
        )}

        {/* Export & Import */}
        <Tooltip
          title={t("tabs.dfd.toolbar.exportDFD", {
            defaultValue: "Export DFD",
          })}
          slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
        >
          <IconButton onClick={onExport} size="small">
            <ExportIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Tooltip
          title={t("tabs.dfd.toolbar.importDFD", {
            defaultValue: "Import DFD",
          })}
          slotProps={{ popper: { modifiers: NO_RESIZE_POPPER_MODIFIERS } }}
        >
          <IconButton onClick={onImport} size="small">
            <ImportIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        {/* Spacer */}
        <Box sx={{ flexGrow: 1 }} />

        {/* Stats */}
        {stats && <DFDStatsDisplay stats={stats} />}

        {/* Validation Status */}
        {validation && <ValidationChips validation={validation} />}

        {/* Action Buttons */}
        <Button
          variant="outlined"
          size="small"
          startIcon={<SaveIcon />}
          onClick={onSave}
          disabled={!isDirty}
          sx={{ mr: 1 }}
        >
          {t("common.save", { defaultValue: "Save" })}
          {isDirty && " *"}
        </Button>
      </Box>
    );
  },
);

DFDToolbar.displayName = "DFDToolbar";

interface DFDStatsDisplayProps {
  stats: DFDStats;
}

const DFDStatsDisplay: React.FC<DFDStatsDisplayProps> = ({ stats }) => {
  const { t } = useTranslation();

  const totalCountable = stats.totalElements - stats.dataFlows;
  const allDescribed =
    stats.describedElements === totalCountable &&
    stats.describedConnections === stats.dataFlows;

  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ mr: 2 }}>
      <Typography variant="caption" color="text.secondary">
        {stats.totalElements}{" "}
        {t("tabs.dfd.stats.elements", { defaultValue: "Elements" })}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        •
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {stats.dataFlows} {t("tabs.dfd.stats.flows", { defaultValue: "Flows" })}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        •
      </Typography>
      <Typography
        variant="caption"
        color={allDescribed ? "success.main" : "warning.main"}
      >
        {stats.describedElements + stats.describedConnections} /{" "}
        {totalCountable + stats.dataFlows}{" "}
        {t("tabs.dfd.stats.described", { defaultValue: "Described" })}
      </Typography>
    </Stack>
  );
};

interface ValidationChipsProps {
  validation: ValidationResult;
}

const ValidationChips: React.FC<ValidationChipsProps> = ({ validation }) => {
  const { t } = useTranslation();

  return (
    <Stack direction="row" spacing={0.5} sx={{ mr: 2 }}>
      {validation.isValid ? (
        <Chip
          icon={<CheckCircleIcon />}
          label={t("tabs.dfd.validation.valid", { defaultValue: "Valid" })}
          color="success"
          size="small"
          variant="outlined"
        />
      ) : (
        validation.errors.length > 0 && (
          <Chip
            icon={<WarningIcon />}
            label={`${validation.errors.length} ${t(
              "tabs.dfd.validation.errors",
              { defaultValue: "Errors" }
            )}`}
            color="error"
            size="small"
            variant="outlined"
          />
        )
      )}
      {validation.warnings.length > 0 && (
        <Chip
          icon={<InfoIcon />}
          label={`${validation.warnings.length}`}
          color="warning"
          size="small"
          variant="outlined"
        />
      )}
    </Stack>
  );
};

interface LoadingOverlayProps {
  darkMode?: boolean;
}

const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ darkMode }) => {
  const { t } = useTranslation();

  return (
    <Box
      sx={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: darkMode ? "#1a1a1a" : "background.default",
        zIndex: 10,
      }}
    >
      <CircularProgress
        size={40}
        sx={{ color: darkMode ? "#fff" : undefined }}
      />
      <Typography sx={{ mt: 2, color: darkMode ? "#fff" : "text.secondary" }}>
        {t("tabs.dfd.loading", { defaultValue: "Loading DFD Editor..." })}
      </Typography>
    </Box>
  );
};
