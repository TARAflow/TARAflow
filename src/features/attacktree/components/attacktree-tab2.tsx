// ==================== ATTACK TREE TAB (PHASE 5) - REFACTORED ====================
// Main component for attack tree modeling
// Refactored to use custom hooks for better maintainability
//
// Architecture:
// - useAttackTreeData: Data management and CRUD
// - useAttackTreeEditor: DSL editing with debouncing
// - useAttackTreeUI: UI state and dialogs
// - attackTreeOperations: Pure helper functions

import React, { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Box,
  Typography,
  Stack,
  Paper,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Chip,
  IconButton,
  TextField,
  Tooltip,
  Badge,
  Alert,
  AlertTitle,
  CircularProgress,
  Button,
} from "@mui/material";
import {
  ExpandMore as ExpandMoreIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  CheckCircle as ValidIcon,
  Error as InvalidIcon,
  Sync as SyncIcon,
} from "@mui/icons-material";

import {
  AttackTree,
  AttackTreeProjectData,
  AttackTreeUpdateResult,
  AttackTreeTabProps,
  SecurityGoalType,
  AssetReference,
  ThreatReference,
  checkAssetAttackTreeCoverage,
  getAnchorDisplayName,
  getRiskScoreEmoji,
  resolveFeasibilityConfiguration,
} from "../models/attacktree-types";

// Custom Hooks
import { useAttackTreeData } from "../hooks/use-attacktree-data";
import { useAttackTreeEditor } from "../hooks/use-attacktree-editor";
import { useAttackTreeUI, MainView } from "../hooks/use-attacktree-ui";

// Components
import { AttackTreeToolbar } from "./attacktree-toolbar";
import { AttackTreeCreateDialog } from "./attacktree-create-dialog";
import { AttackTreeConfigDialog } from "./attacktree-config-dialog";
import {
  AttackTreeTableView,
  AttackTreeFilterToggle,
} from "./attacktree-tableview";
import { AttackTreeDetailView } from "./attacktree-detail-view";
import {
  securityGoalList,
  treeDisplayId,
  treeDisplaySubtitle,
  treeDisplayTitle,
  treeNumberOf,
} from "../utils/attacktree-labels";
import type { AttackPathAssessment } from "../models/attacktree-types";
import { computeDeletionImpact } from "../services/attacktree-threat-sync";
import { DFDPreviewPanel, ConfirmDialog } from "shared";
import { useSplitViewResize, MIN_PANEL_HEIGHT } from "shared";

import {
  getAllMitigations,
  getAllVerifications,
  getLocalizedMitigation,
  getLocalizedVerification,
} from "../../threats/services/threat-catalog-service";
import { useMitigationCatalogVersion } from "shared/hooks/use-mitigation-catalog-version";
import type { CatalogItem } from "./attacktree-path-dialog";

// ==================== CONSTANTS ====================


// ==================== HELPER FUNCTIONS ====================

interface TreeGroup {
  id: string;
  type: "asset" | "threat" | "standalone";
  name: string;
  icon: string;
  trees: AttackTree[];
  isComplete?: boolean;
  missingGoals?: SecurityGoalType[];
}

function groupTrees(
  trees: AttackTree[],
  assets: AssetReference[],
  threats: ThreatReference[],
): TreeGroup[] {
  const groups: TreeGroup[] = [];
  const assetGroups: { [key: string]: AttackTree[] } = {};
  const threatGroups: { [key: string]: AttackTree[] } = {};
  const standaloneTree: AttackTree[] = [];

  // Group trees by anchor type
  trees.forEach((tree) => {
    switch (tree.anchor.type) {
      case "asset":
        const assetId = tree.anchor.assetId || "unknown";
        if (!assetGroups[assetId]) assetGroups[assetId] = [];
        assetGroups[assetId].push(tree);
        break;
      case "threat":
      case "risk":
        const threatId =
          tree.anchor.threatId || tree.anchor.riskId || "unknown";
        if (!threatGroups[threatId]) threatGroups[threatId] = [];
        threatGroups[threatId].push(tree);
        break;
      case "standalone":
      default:
        standaloneTree.push(tree);
        break;
    }
  });

  // Create asset groups
  Object.keys(assetGroups).forEach((assetId) => {
    const asset = assets.find((a) => a.id === assetId);
    const assetTrees = assetGroups[assetId];

    const enabledGoals =
      asset?.securityGoals.filter((sg) => sg.enabled).map((sg) => sg.type) ||
      [];
    const coveredGoals = assetTrees
      .filter((t) => t.anchor.securityGoal)
      .map((t) => t.anchor.securityGoal as SecurityGoalType);
    const missingGoals = enabledGoals.filter((g) => !coveredGoals.includes(g));

    groups.push({
      id: assetId,
      type: "asset",
      // Resolve the display id at render from the (stable) asset uuid — never
      // bake the uuid into the label, and never trust a stored displayId (it
      // changes on renumber). asset.id remains the group key below.
      name: asset ? `${asset.displayId ?? asset.id}: ${asset.name}` : assetId,
      icon: "📦",
      trees: assetTrees,
      isComplete: missingGoals.length === 0,
      missingGoals: missingGoals,
    });
  });

  // Create threat groups
  Object.keys(threatGroups).forEach((threatId) => {
    const threat = threats.find((t) => t.id === threatId);
    groups.push({
      id: threatId,
      type: "threat",
      name: threat
        ? `${threat.displayId}: ${
            threat.threatDescription?.substring(0, 40) || "Threat"
          }`
        : threatId,
      icon: "⚠️",
      trees: threatGroups[threatId],
    });
  });

  // Create standalone group
  if (standaloneTree.length > 0) {
    groups.push({
      id: "standalone",
      type: "standalone",
      name: "Standalone Trees",
      icon: "🔍",
      trees: standaloneTree,
    });
  }

  return groups;
}

// ==================== MEMOIZED EDITOR VIEW ====================


// ==================== COMPONENT ====================

export const AttackTreeTab: React.FC<AttackTreeTabProps> = ({
  project,
  onUpdate,
  onDirtyChange,
  extraSection,
}) => {
  const { t, i18n } = useTranslation();

  // ==================== CUSTOM HOOKS ====================

  // Data Management
  const {
    attackTreeData,
    selectedTree,
    isDirty,
    hasTrees,
    validTreeCount,
    setSelectedTreeId,
    createTree,
    updateTree,
    deleteTree,
    deleteTrees,
    syncFromAssets,
    updateConfiguration,
    importTree,
  } = useAttackTreeData(project, onUpdate, onDirtyChange);

  // Editor Logic (with debounced parsing)
  const { localDsl, handleDslChange } = useAttackTreeEditor(
    selectedTree,
    project,
    updateTree,
  );

  // UI State
  const {
    showDfdPreview,
    mainView,
    editorCollapsed,
    editorWidthPercent,
    threatPanelPercent,
    topPanelHeight,
    showConfigDialog,
    showCreateDialog,
    showDeleteConfirm,
    showSyncConfirm,
    expandedGroups,
    treeToDelete,
    renamingTreeId,
    renameDraft,
    setShowDfdPreview,
    setMainView,
    setEditorCollapsed,
    setEditorWidthPercent,
    setThreatPanelPercent,
    setTopPanelHeight,
    setShowConfigDialog,
    setShowCreateDialog,
    setShowDeleteConfirm,
    setShowSyncConfirm,
    toggleGroupExpanded,
    startDeleteTree,
    cancelDelete,
    startRename,
    setRenameDraft,
    cancelRename,
  } = useAttackTreeUI();

  // Toggle editor collapsed
  const toggleEditorCollapsed = useCallback(() => {
    setEditorCollapsed(!editorCollapsed);
  }, [editorCollapsed, setEditorCollapsed]);

  // ==================== REFS ====================

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ==================== DERIVED STATE ====================

  const treeGroups = useMemo(() => {
    return groupTrees(attackTreeData.trees, project.assets, project.threats);
  }, [attackTreeData.trees, project.assets, project.threats]);

  // Overview cards: the path-table filter row is collapsible, and the
  // toggle lives in the card's icon row (next to Delete) rather than inside
  // AttackTreeTableView itself — several cards are open at once, each needs
  // its own visibility. Defaults to shown; not persisted (session UI state,
  // like the other overview toggles).
  const [tableFiltersVisible, setTableFiltersVisible] = useState<
    Record<string, boolean>
  >({});
  const isTreeFiltersVisible = useCallback(
    (treeId: string) => tableFiltersVisible[treeId] ?? true,
    [tableFiltersVisible],
  );
  const toggleTreeFilters = useCallback((treeId: string) => {
    setTableFiltersVisible((prev) => ({
      ...prev,
      [treeId]: !(prev[treeId] ?? true),
    }));
  }, []);

  // Case-insensitive lookup of mitigation id → reference (status/ticket/text),
  // mirrored from the Risk tab. Passed down to the table so it can show
  // verification per M-xxx. Built once here rather than per-row.
  const mitigationLookup = useMemo(() => {
    const map = new Map<string, (typeof project.mitigations)[number]>();
    project.mitigations.forEach((m) => {
      map.set(m.id.toUpperCase(), m);
    });
    return map;
  }, [project.mitigations]);

  // SINGLE contained features/threats boundary crossing (see design doc): the
  // full STRIDE mitigation/verification catalogue for the path dialog's pickers.
  // Resolved to plain CatalogItem[] here and passed down as data — no
  // features/threats import appears anywhere else in features/attacktree.
  const catalogVersion = useMitigationCatalogVersion();
  const mitigationCatalog = useMemo<CatalogItem[]>(
    () =>
      getAllMitigations()
        .map((m) => ({
          id: m.id,
          strideCategory: m.strideCategory,
          text: getLocalizedMitigation(m.id),
        }))
        .filter((m) => !!m.text),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language, catalogVersion], // re-resolve on language change and project mitigations
  );
  const verificationCatalog = useMemo<CatalogItem[]>(
    () =>
      getAllVerifications()
        .map((v) => ({
          id: v.id,
          strideCategory: v.strideCategory,
          text: getLocalizedVerification(v.id),
        }))
        .filter((v) => !!v.text),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language],
  );

  const feasibilityConfig = useMemo(
    () => resolveFeasibilityConfiguration(project.attackTrees?.configuration),
    [project.attackTrees?.configuration],
  );

  const isCriticalWorkflow = project.isHighImpact;

  const criticalCoverage = useMemo(() => {
    if (!isCriticalWorkflow) return null;

    const assetCoverage: {
      assetId: string;
      assetName: string;
      enabledGoals: SecurityGoalType[];
      coveredGoals: SecurityGoalType[];
      missingGoals: SecurityGoalType[];
      isComplete: boolean;
    }[] = [];

    project.assets.forEach((asset) => {
      const enabledGoals = asset.securityGoals
        .filter((sg) => sg.enabled)
        .map((sg) => sg.type);

      if (enabledGoals.length === 0) return;

      const coverage = checkAssetAttackTreeCoverage(
        attackTreeData,
        asset.id,
        enabledGoals,
      );

      assetCoverage.push({
        assetId: asset.id,
        assetName: asset.name,
        enabledGoals,
        coveredGoals: coverage.covered,
        missingGoals: coverage.missing,
        isComplete: coverage.isComplete,
      });
    });

    const totalAssets = assetCoverage.length;
    const completeAssets = assetCoverage.filter((a) => a.isComplete).length;
    const isAllComplete = totalAssets > 0 && completeAssets === totalAssets;

    return {
      assets: assetCoverage,
      totalAssets,
      completeAssets,
      isAllComplete,
    };
  }, [isCriticalWorkflow, project.assets, attackTreeData]);

  const needsSync = useMemo(() => {
    if (!isCriticalWorkflow) return false;
    return (
      criticalCoverage?.assets.some((a) => a.missingGoals.length > 0) || false
    );
  }, [isCriticalWorkflow, criticalCoverage]);

  // ==================== SPLIT VIEW RESIZE ====================

  const {
    topPanelHeight: resizedHeight,
    isResizing,
    handleMouseDown,
    splitContainerRef,
  } = useSplitViewResize({
    defaultHeight: topPanelHeight,
    minHeight: MIN_PANEL_HEIGHT,
  });

  // Sync resized height to state
  React.useEffect(() => {
    if (!isResizing && resizedHeight !== topPanelHeight) {
      setTopPanelHeight(resizedHeight);
    }
  }, [isResizing, resizedHeight, topPanelHeight, setTopPanelHeight]);

  // ==================== HANDLERS ====================

  const handleTreeSelect = useCallback(
    (treeId: string) => {
      setSelectedTreeId(treeId);
      setMainView("editor");
    },
    [setSelectedTreeId, setMainView],
  );

  const handleSyncConfirmed = useCallback(() => {
    syncFromAssets();
    setShowSyncConfirm(false);
  }, [syncFromAssets, setShowSyncConfirm]);

  const handleDeleteConfirmed = useCallback(() => {
    if (treeToDelete) {
      deleteTree(treeToDelete);
    }
    cancelDelete();
  }, [treeToDelete, deleteTree, cancelDelete]);

  // Trees whose anchor asset/threat no longer exists — self-contained tree-only
  // orphan check from the tab's own projections (asset ids + threat ids).
  const orphanedTreeIds = useMemo(() => {
    const assetIds = new Set(project.assets.map((a) => a.id));
    const threatIds = new Set(project.threats.map((th) => th.id));
    return attackTreeData.trees
      .filter((tree) => {
        const a = tree.anchor;
        if (a?.type === "asset")
          return !a.assetId || !assetIds.has(a.assetId);
        if (a?.type === "threat")
          return !a.threatId || !threatIds.has(a.threatId);
        return false;
      })
      .map((t) => t.id);
  }, [attackTreeData.trees, project.assets, project.threats]);

  // Bulk delete (all / orphaned) with a confirm step.
  const [bulkDelete, setBulkDelete] = useState<"all" | "orphaned" | null>(null);
  const confirmBulkDelete = useCallback(() => {
    if (bulkDelete === "all") {
      deleteTrees(attackTreeData.trees.map((t) => t.id));
    } else if (bulkDelete === "orphaned") {
      deleteTrees(orphanedTreeIds);
    }
    setBulkDelete(null);
  }, [bulkDelete, deleteTrees, attackTreeData.trees, orphanedTreeIds]);

  /**
   * What deleting the tree currently pending confirmation would cost — feeds
   * the guarded-delete dialog's message. null while no delete is pending.
   */
  const treeToDeleteImpact = useMemo(() => {
    if (!treeToDelete) return null;
    const tree = attackTreeData.trees.find((t) => t.id === treeToDelete);
    return tree ? computeDeletionImpact(tree, project.risks) : null;
  }, [treeToDelete, attackTreeData.trees, project.risks]);

  /**
   * Save an in-progress rename as the tree's customTitle. An empty draft
   * clears the override, falling back to the derived title (or `name`) —
   * see utils/attacktree-labels.ts.
   */
  const handleRenameSave = useCallback(
    (tree: AttackTree) => {
      const trimmed = renameDraft.trim();
      const nextCustomTitle = trimmed.length > 0 ? trimmed : undefined;
      if (nextCustomTitle !== tree.customTitle) {
        updateTree({ ...tree, customTitle: nextCustomTitle });
      }
      cancelRename();
    },
    [renameDraft, updateTree, cancelRename],
  );

  const handleExport = useCallback(() => {
    const exportData = JSON.stringify(attackTreeData, null, 2);
    const blob = new Blob([exportData], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attack-trees-${project.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [attackTreeData, project.id]);

  const handleImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  /**
   * Persist a relevance decision from the attack-path threat table.
   *
   * The decision itself is the only state — the threats are re-derived from the
   * tree (see applyAssessmentsToThreats). Writing through updateTree keeps this
   * on the same auto-save path as every other tree edit.
   */
  const handleAssessmentsChange = useCallback(
    (next: AttackPathAssessment[]) => {
      if (!selectedTree) return;
      updateTree({ ...selectedTree, pathAssessments: next });
    },
    [selectedTree, updateTree],
  );

  /**
   * Persist which path feeds the anchor threat's likelihood on a
   * threat-anchored tree — see AttackTree.primaryPathKey. Same auto-save
   * path as every other tree edit.
   */
  const handleSetPrimaryPath = useCallback(
    (pathKey: string) => {
      if (!selectedTree) return;
      updateTree({ ...selectedTree, primaryPathKey: pathKey });
    },
    [selectedTree, updateTree],
  );

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        const success = importTree(content);
        if (success) {
          setMainView("editor");
        }
      };
      reader.readAsText(file);
      event.target.value = "";
    },
    [importTree, setMainView],
  );

  const handleSaveConfig = useCallback(
    (config: { evaluationMethod: "simple" | "extended" }) => {
      updateConfiguration({
        ...attackTreeData.configuration,
        defaultEvaluationMethod: config.evaluationMethod,
      });
      setShowConfigDialog(false);
    },
    [attackTreeData.configuration, updateConfiguration, setShowConfigDialog],
  );

  // ==================== RENDER HELPERS ====================

  const renderToolbar = () => (
    <AttackTreeToolbar
      mainView={mainView}
      onMainViewChange={setMainView}
      showDfdPreview={showDfdPreview}
      onToggleDfdPreview={() => setShowDfdPreview(!showDfdPreview)}
      onOpenConfig={() => setShowConfigDialog(true)}
      onCreateTree={() => setShowCreateDialog(true)}
      onExport={handleExport}
      onImport={handleImport}
      hasTrees={hasTrees}
      isDirty={isDirty}
      isCriticalWorkflow={isCriticalWorkflow}
      isSyncing={false}
      needsSync={needsSync}
      validTreeCount={validTreeCount}
      totalTreeCount={attackTreeData.trees.length}
      orphanedTreeCount={orphanedTreeIds.length}
      onDeleteAll={() => setBulkDelete("all")}
      onDeleteOrphaned={() => setBulkDelete("orphaned")}
    />
  );

  const OverviewView = () => (
    <Box sx={{ p: 2, overflowY: "auto", height: "100%" }}>
      {!hasTrees ? (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            height: "100%",
            gap: 2,
          }}
        >
          <Typography variant="h6" color="text.secondary">
            {t("attacktree:tabs.attacktree.tab.noAttackTreesYet")}
          </Typography>
          <Typography color="text.secondary">
            {isCriticalWorkflow
              ? t(
                  "attacktree:tabs.attacktree.tab.clickSyncToCreateTreesForAllAsse",
                )
              : t("attacktree:tabs.attacktree.tab.clickToCreateANewTree")}
          </Typography>
          {isCriticalWorkflow && (
            <Button
              variant="contained"
              startIcon={<SyncIcon />}
              onClick={() => setShowSyncConfirm(true)}
            >
              {t("attacktree:tabs.attacktree.tab.syncFromAssets2")}
            </Button>
          )}
        </Box>
      ) : (
        <Stack spacing={2}>
          {/* Critical Workflow Status */}
          {isCriticalWorkflow && criticalCoverage && (
            <Alert
              severity={criticalCoverage.isAllComplete ? "success" : "warning"}
              action={
                !criticalCoverage.isAllComplete && needsSync ? (
                  <Button
                    color="inherit"
                    size="small"
                    startIcon={<SyncIcon />}
                    onClick={() => setShowSyncConfirm(true)}
                  >
                    {t("attacktree:tabs.attacktree.tab.sync2")}
                  </Button>
                ) : undefined
              }
            >
              <AlertTitle>
                {t("attacktree:tabs.attacktree.tab.coverage")}:{" "}
                {criticalCoverage.completeAssets} /{" "}
                {criticalCoverage.totalAssets}
              </AlertTitle>
              {!criticalCoverage.isAllComplete && (
                <Typography variant="body2">
                  {t(
                    "attacktree:tabs.attacktree.tab.someAssetsHaveMissingSecurityGoa",
                  )}
                </Typography>
              )}
            </Alert>
          )}

          {/* Grouped Trees */}
          {treeGroups.map((group) => (
            <Accordion
              key={group.id}
              expanded={expandedGroups.includes(group.id)}
              onChange={() => toggleGroupExpanded(group.id)}
              // MUI v5 keeps collapsed AccordionDetails mounted: with many trees
              // every path table rendered (hidden) on each workspace render.
              TransitionProps={{ unmountOnExit: true }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                    width: "100%",
                  }}
                >
                  <span>{group.icon}</span>
                  <Typography sx={{ flexGrow: 1 }}>
                    {group.type === "standalone"
                      ? t("attacktree:tabs.attacktree.tab.standaloneTrees", {
                          defaultValue: group.name,
                        })
                      : group.name}
                  </Typography>
                  <Chip
                    label={t("attacktree:tabs.attacktree.tab.treeCountChip", {
                      n: group.trees.length,
                      defaultValue: "{{n}} Trees",
                    })}
                    size="small"
                  />
                  {group.isComplete !== undefined && (
                    // "Incomplete" on its own says nothing actionable — the
                    // group already knows WHICH enabled security goals have no
                    // tree yet, so name them instead of making the analyst
                    // compare the asset's goals against the trees by hand.
                    <Tooltip
                      title={
                        group.isComplete
                          ? t(
                              "attacktree:tabs.attacktree.tab.completeTooltip",
                              {
                                defaultValue:
                                  "Every enabled security goal of this asset has an attack tree.",
                              },
                            )
                          : t(
                              // "Sync from Assets" only exists in the critical
                              // workflow, so pointing at it elsewhere sends the
                              // analyst looking for a button that isn't there.
                              isCriticalWorkflow
                                ? "attacktree:tabs.attacktree.tab.incompleteTooltipSync"
                                : "attacktree:tabs.attacktree.tab.incompleteTooltip",
                              {
                                goals: securityGoalList(
                                  group.missingGoals ?? [],
                                  t,
                                ),
                                defaultValue: isCriticalWorkflow
                                  ? 'No attack tree yet for: {{goals}}. Use "Sync from Assets" to create the missing ones, or add one with "＋".'
                                  : 'No attack tree yet for: {{goals}}. Add one with "＋" — anchor it to this asset and pick that security goal.',
                              },
                            )
                      }
                    >
                      <Chip
                        icon={
                          group.isComplete ? <ValidIcon /> : <InvalidIcon />
                        }
                        label={
                          group.isComplete
                            ? t("attacktree:tabs.attacktree.tab.complete")
                            : t("attacktree:tabs.attacktree.tab.incomplete")
                        }
                        color={group.isComplete ? "success" : "warning"}
                        size="small"
                      />
                    </Tooltip>
                  )}
                </Box>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={2}>
                  {group.trees.map((tree) => (
                    <Paper key={tree.id} sx={{ p: 2 }}>
                      <Box
                        sx={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          mb: 2,
                        }}
                      >
                        <Box sx={{ flexGrow: 1, mr: 2 }}>
                          {/* AT-n, as threats, risks and the report name the tree (user 2026-10-30) */}
                          <Typography
                            component="span"
                            variant="subtitle1"
                            sx={{ fontWeight: 600, mr: 1 }}
                            data-testid={`tree-id-${tree.id}`}
                          >
                            {treeDisplayId(attackTreeData.trees, tree.id)}
                          </Typography>
                          {renamingTreeId === tree.id ? (
                            <TextField
                              autoFocus
                              size="small"
                              variant="standard"
                              fullWidth
                              placeholder={treeDisplayTitle(tree, t)}
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onBlur={() => handleRenameSave(tree)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleRenameSave(tree);
                                if (e.key === "Escape") cancelRename();
                              }}
                            />
                          ) : (
                            /* Derived from the anchor, not from tree.name —
                                see utils/attacktree-labels.ts — unless
                                customTitle overrides it. Click-to-rename
                                (Confluence-style) instead of a separate icon —
                                two pens next to Edit read as redundant. */
                            <Tooltip
                              title={t(
                                "attacktree:tabs.attacktree.tab.clickToRename",
                                { defaultValue: "Click to rename" },
                              )}
                            >
                              <Typography
                                variant="subtitle1"
                                onClick={() =>
                                  startRename(tree.id, tree.customTitle ?? "")
                                }
                                sx={{
                                  cursor: "text",
                                  display: "inline-block",
                                  "&:hover": { textDecoration: "underline" },
                                }}
                              >
                                {treeDisplayTitle(tree, t)}
                              </Typography>
                            </Tooltip>
                          )}
                          <Typography variant="body2" color="text.secondary">
                            {treeDisplaySubtitle(tree, t)}
                          </Typography>
                        </Box>
                        <Box sx={{ display: "flex", gap: 1 }}>
                          {tree.validation?.isValid ? (
                            <Chip
                              icon={<ValidIcon />}
                              label={t("attacktree:tabs.attacktree.tab.validChip", {
                                defaultValue: "Valid",
                              })}
                              color="success"
                              size="small"
                            />
                          ) : (
                            <Chip
                              icon={<InvalidIcon />}
                              label={t("attacktree:tabs.attacktree.tab.errorCountChip", {
                                n: tree.validation?.errors.length || 0,
                                defaultValue: "{{n}} Errors",
                              })}
                              color="error"
                              size="small"
                            />
                          )}
                          <Tooltip
                            title={t("attacktree:tabs.attacktree.tab.edit")}
                          >
                            <IconButton
                              size="small"
                              onClick={() => handleTreeSelect(tree.id)}
                            >
                              <EditIcon />
                            </IconButton>
                          </Tooltip>
                          <Tooltip
                            title={t("attacktree:tabs.attacktree.tab.delete")}
                          >
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => startDeleteTree(tree.id)}
                            >
                              <DeleteIcon />
                            </IconButton>
                          </Tooltip>
                          {tree.pathAnalysis &&
                            tree.pathAnalysis.paths.length > 0 && (
                              <AttackTreeFilterToggle
                                showFilters={isTreeFiltersVisible(tree.id)}
                                onToggle={() => toggleTreeFilters(tree.id)}
                              />
                            )}
                        </Box>
                      </Box>

                      {tree.pathAnalysis &&
                      tree.pathAnalysis.paths.length > 0 ? (
                        <AttackTreeTableView
                          pathAnalysis={tree.pathAnalysis}
                          evaluationMethod={tree.configuration.evaluationMethod}
                          treeNumber={treeNumberOf(attackTreeData.trees, tree.id)}
                          mitigationLookup={mitigationLookup}
                          likelihoodModel={feasibilityConfig.likelihoodModel}
                          treeId={tree.id}
                          assessments={tree.pathAssessments ?? []}
                          // No onAssessmentsChange / onSetPrimaryPath on
                          // purpose: the overview shows decisions (relevance,
                          // primary path), but deciding belongs in the
                          // detail view.
                          anchorStrideCategory={tree.anchor.strideCategory}
                          primaryPathKey={tree.primaryPathKey}
                          showFilters={isTreeFiltersVisible(tree.id)}
                          onToggleFilters={() => toggleTreeFilters(tree.id)}
                          filterTogglePlacement="external"
                        />
                      ) : (
                        <Typography color="text.secondary" sx={{ py: 2 }}>
                          {t(
                            "attacktree:tabs.attacktree.tab.noPathAnalysisAvailable",
                          )}
                        </Typography>
                      )}
                    </Paper>
                  ))}
                </Stack>
              </AccordionDetails>
            </Accordion>
          ))}
        </Stack>
      )}
    </Box>
  );

  // ==================== MAIN RENDER ====================

  return (
    <Box
      ref={containerRef}
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        overflow: "hidden",
      }}
    >
      {/* Toolbar */}
      {renderToolbar()}
      {extraSection}

      {/* DFD Preview Panel */}
      {showDfdPreview && (
        <>
          <Box
            sx={{
              height: resizedHeight,
              minHeight: MIN_PANEL_HEIGHT,
              flexShrink: 0,
              borderBottom: "1px solid",
              borderColor: "divider",
              overflow: "hidden",
            }}
          >
            <DFDPreviewPanel
              imageSrc={project.dfdPreviewImage}
              pages={project.dfdPreviewPages}
            />
          </Box>

          {/* Resize Handle */}
          <Box
            onMouseDown={handleMouseDown}
            sx={{
              height: 8,
              flexShrink: 0,
              cursor: "row-resize",
              backgroundColor: isResizing ? "primary.light" : "grey.200",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: isResizing ? "none" : "background-color 0.2s",
              "&:hover": { backgroundColor: "primary.light" },
            }}
          >
            <Box
              sx={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: isResizing
                  ? "primary.contrastText"
                  : "grey.400",
              }}
            />
          </Box>
        </>
      )}

      {/* Main Content */}
      <Box ref={splitContainerRef} sx={{ flexGrow: 1, overflow: "hidden" }}>
        {mainView === "overview" ? (
          <OverviewView />
        ) : !selectedTree ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
            }}
          >
            <Typography color="text.secondary">
              {t("attacktree:tabs.attacktree.tab.noTreeSelected")}
            </Typography>
          </Box>
        ) : (
          <AttackTreeDetailView
            selectedTree={selectedTree}
            trees={attackTreeData.trees}
            assets={project.assets}
            onSelectTree={setSelectedTreeId}
            localDsl={localDsl}
            handleDslChange={handleDslChange}
            editorCollapsed={editorCollapsed}
            toggleEditorCollapsed={toggleEditorCollapsed}
            editorWidthPercent={editorWidthPercent}
            onEditorWidthPercentChange={setEditorWidthPercent}
            threatPanelPercent={threatPanelPercent}
            onThreatPanelPercentChange={setThreatPanelPercent}
            mitigationLookup={mitigationLookup}
            mitigationCatalog={mitigationCatalog}
            verificationCatalog={verificationCatalog}
            likelihoodModel={feasibilityConfig.likelihoodModel}
            onAssessmentsChange={handleAssessmentsChange}
            onSetPrimaryPath={handleSetPrimaryPath}
          />
        )}
      </Box>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        style={{ display: "none" }}
        onChange={handleFileChange}
        aria-label={t("attacktree:tabs.attacktree.tab.importFile", {
          defaultValue: "Import attack tree file",
        })}
      />

      {/* Dialogs */}
      <AttackTreeCreateDialog
        project={project}
        isCriticalWorkflow={isCriticalWorkflow}
        onCreate={createTree}
        open={showCreateDialog}
        onClose={() => setShowCreateDialog(false)}
      />

      {showConfigDialog && (
        <AttackTreeConfigDialog
          open={showConfigDialog}
          configuration={{
            evaluationMethod:
              attackTreeData.configuration.defaultEvaluationMethod,
            autoSave: true,
            showLineNumbers: true,
            fontSize: 14,
            highlightCriticalPath: true,
          }}
          onSave={handleSaveConfig}
          onClose={() => setShowConfigDialog(false)}
        />
      )}

      {bulkDelete && (
        <ConfirmDialog
          title={
            bulkDelete === "all"
              ? t("attacktree:tabs.attacktree.tab.deleteAllTrees", {
                  defaultValue: "Delete all attack trees",
                })
              : t("attacktree:tabs.attacktree.tab.deleteOrphanedTrees", {
                  defaultValue: "Delete orphaned attack trees",
                })
          }
          message={
            bulkDelete === "all"
              ? t("attacktree:tabs.attacktree.tab.deleteAllTreesMessage", {
                  count: attackTreeData.trees.length,
                  defaultValue:
                    "Delete all {{count}} attack tree(s)? Their assessed paths and the risks they produced are removed too. This cannot be undone.",
                })
              : t("attacktree:tabs.attacktree.tab.deleteOrphanedTreesMessage", {
                  count: orphanedTreeIds.length,
                  defaultValue:
                    "Delete {{count}} orphaned attack tree(s) whose anchor asset or threat no longer exists? This cannot be undone.",
                })
          }
          variant="danger"
          confirmLabel={t("attacktree:tabs.attacktree.tab.delete")}
          cancelLabel={t("attacktree:tabs.attacktree.tab.cancel")}
          onConfirm={confirmBulkDelete}
          onCancel={() => setBulkDelete(null)}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmDialog
          title={t("attacktree:tabs.attacktree.tab.deleteTree")}
          message={
            treeToDeleteImpact && treeToDeleteImpact.assessedPathCount > 0
              ? t("attacktree:tabs.attacktree.tab.deleteTreeGuardedMessage", {
                  pathCount: treeToDeleteImpact.assessedPathCount,
                  riskCount: treeToDeleteImpact.riskCount,
                  defaultValue:
                    "This tree has {{pathCount}} assessed path(s), which produced {{riskCount}} risk(s) in the Risk tab. Deleting the tree removes those decisions and risks. This cannot be undone.",
                })
              : t(
                  "attacktree:tabs.attacktree.tab.areYouSureYouWantToDeleteThisAtt",
                )
          }
          variant={
            treeToDeleteImpact && treeToDeleteImpact.assessedPathCount > 0
              ? "danger"
              : "warning"
          }
          confirmLabel={t("attacktree:tabs.attacktree.tab.delete")}
          cancelLabel={t("attacktree:tabs.attacktree.tab.cancel")}
          onConfirm={handleDeleteConfirmed}
          onCancel={cancelDelete}
        />
      )}

      {showSyncConfirm && (
        <ConfirmDialog
          title={t("attacktree:tabs.attacktree.tab.syncFromAssets2")}
          message={t("attacktree:tabs.attacktree.tab.syncConfirmMessage", {
            count:
              criticalCoverage?.assets.reduce(
                (acc, a) => acc + a.missingGoals.length,
                0,
              ) || 0,
          })}
          confirmLabel={t("attacktree:tabs.attacktree.tab.sync2")}
          cancelLabel={t("attacktree:tabs.attacktree.tab.cancel")}
          onConfirm={handleSyncConfirmed}
          onCancel={() => setShowSyncConfirm(false)}
        />
      )}
    </Box>
  );
};;;

export default AttackTreeTab;