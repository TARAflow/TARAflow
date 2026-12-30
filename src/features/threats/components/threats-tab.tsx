// ==================== THREATS TAB ====================
// Main orchestrator for threat management
// FIXED: Split view, toolbar connections, export/import, dialog management

import type { ImportedRelevanceDecision } from "../models/threat-types";
import { useImportedThreatSections } from "./shared/imported-threats-section";
import { withThreatPhaseStatus } from "../services/threat-phase-status";
import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from "react";
import { useTranslation } from "react-i18next";
import { useThreatTextDisplay } from "shared/hooks/threat-text-display";
import { Alert, Box, Collapse } from "@mui/material";
import type {
  Threat,
  ThreatData,
  ThreatConfiguration,
  ThreatProjectData,
  ThreatUpdateResult,
  StrideMethod,
} from "../models/threat-types";
import type { PhaseStatusMap } from "shared";
import { createDefaultThreatData } from "../models/threat-types";
import { ThreatToolbar } from "./shared/threat-toolbar";
import { ThreatEvalDialog } from "./shared/threat-dialog";
import { ThreatConfigDialog } from "./shared/threat-config-dialog";
import { ThreatSyncBanner } from "./shared/threat-sync-banner";
import { ThreatDriftBanner } from "./shared/threat-drift-banner";
import { unsupportedDfdLayoutError } from "../services/dfd-page-layout-guard";
import { ThreatDriftDialog } from "./shared/threat-drift-dialog";
import { threatFindings, type ThreatFindingKind } from "./shared/threat-findings";
import {
  detectGenerationDrift,
  hasDrift,
  keepThreatsAsManual,
  removeThreats,
  NO_DRIFT,
} from "../services/threat-generation-drift";
import { THREAT_CATALOG_VERSION, isCatalogOutdated } from "../services/threat-catalog-version";
import { ElementThreatsView } from "./per-element/element-threats-view";
import { InteractionThreatsView } from "./per-interaction/interaction-threats-view";
import { DFDPreviewPanel, FindingsPanel, type PanelFinding } from "shared";
import { useThreatValidation } from "../hooks/shared/use-threat-validation";
import { useThreatsExportImport } from "../hooks/shared/use-threat-export-import";
import { useElementThreats } from "../hooks/per-element/use-element-threats";
import { useInteractionThreats } from "../hooks/per-interaction/use-interaction-threats";
import { ConfirmDialog } from "shared";
import type { DFDAnalysisContext } from "shared";
import {
  getDisabledThreatGenerators,
  regulationPresetFromTags,
  storedCatalogVersion,
  EMPTY_PROJECT_TAGS,
} from "shared";
import { StrategyIndicator } from "./shared/strategy-indicator";
import {
  ProjectMitigationsProvider,
  type ProjectMitigationsApi,
} from "./shared/project-mitigations-context";
import { ThreatTextLanguageProvider } from "./shared/threat-text-language-context";
import { ElementInfoProvider } from "shared/components/element-info-context";
import {
  addProjectMitigation,
  removeProjectMitigation,
  updateProjectMitigation,
} from "../services/project-mitigations";
import type { ProjectMitigationRefs } from "./shared/project-mitigation-list";
import { ParentLevelFlowsBanner } from "./parent-level-flows-banner";
import { ThreatReconciliationSummary } from "./shared/threat-reconciliation-summary";
import {
  reconcileForProject,
  type ThreatReconciliation,
} from "../services/threat-reconciliation";

// ==================== HELPER ====================

function ensureValidThreatData(
  data: ThreatData | null | undefined
): ThreatData {
  const defaultData = createDefaultThreatData();
  if (!data) return defaultData;

  return {
    configuration: data.configuration ?? defaultData.configuration,
    perElementTables: data.perElementTables ?? [],
    perInteractionTables: data.perInteractionTables ?? [],
    ...(data.catalogStamp ? { catalogStamp: data.catalogStamp } : {}),
    lastModified: data.lastModified ?? new Date().toISOString(),
  };
}

// ==================== CONSTANTS ====================

const MIN_PANEL_HEIGHT = 100;
const DEFAULT_DFD_HEIGHT = 250;

// ==================== TAB PROPS ====================

export interface ThreatTabProps {
  project: ThreatProjectData;
  dfdContext: DFDAnalysisContext;
  onUpdate: (updates: ThreatUpdateResult) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  /**
   * Project mitigations M-C-nnn (custom mitigation catalog CM-3): where an
   * entry is used and merging two — both span risks and attack trees, so the
   * app supplies them.
   */
  projectMitigationRefs?: Pick<ProjectMitigationRefs, "usage" | "mergeConflicts" | "merge">;
  /** Multi-project TARA (I3): relevance override on an imported boundary-flow threat. */
  onOverrideImportedRelevance?: (instanceKey: string, threatKey: string, decision: ImportedRelevanceDecision) => void;
}

// ==================== COMPONENT ====================

/** Browser-storage key prefix (+ ":<project id>") for the method the Threats tab shows. */
export const THREATS_TAB_METHOD_KEY = "threats-tab-method";

export const ThreatsTab: React.FC<ThreatTabProps> = ({
  project,
  dfdContext,
  onUpdate,
  onDirtyChange,
  projectMitigationRefs,
  onOverrideImportedRelevance,
}) => {
  const { t } = useTranslation();
  // 0.22 item 5b: catalogue texts in the UI language (display only)
  const showThreatText = useThreatTextDisplay();
  // ==================== STATE ====================

  // STRIDE methods the active regulation preset disables (derived live from the
  // project tags — never persisted, so it can't go stale). Drives the toolbar
  // toggle-disable and coerces a stale persisted activeMethod on open.
  const disabledMethods = useMemo(
    () =>
      getDisabledThreatGenerators(
        regulationPresetFromTags(project.info?.tags ?? EMPTY_PROJECT_TAGS),
      ),
    [project.info?.tags],
  );

  // The method the tab shows is a view choice, per project and viewer: kept in
  // the browser storage, never written to the file by the switch (user
  // 2026-12-23). The file value (set by generation) is the default.
  const methodKey = `${THREATS_TAB_METHOD_KEY}:${project.id}`;
  const [activeMethod, setActiveMethod] = useState<StrideMethod>(() => {
    let viewed: string | null = null;
    try {
      viewed = localStorage.getItem(methodKey);
    } catch {
      // no storage
    }
    const initial: StrideMethod =
      viewed === "per-element" || viewed === "per-interaction"
        ? viewed
        : project.threats?.configuration?.activeMethod ?? "per-element";
    // A legacy/imported project may carry a now-disabled method — fall back to
    // per-element for display (view-only; no write forced here).
    return disabledMethods.includes(initial) ? "per-element" : initial;
  });

  const threatData = useMemo(
    () => ensureValidThreatData(project.threats),
    [project.threats],
  );

  const configuration: ThreatConfiguration = useMemo(
    () => ({
      ...threatData.configuration,
      activeMethod,
    }),
    [threatData.configuration, activeMethod],
  );

  const [isDirty, setIsDirty] = useState(false);
  const [showDFDPreview, setShowDFDPreview] = useState(true);
  const [showFilters, setShowFilters] = useState(true);
  const [showStrategyIndicator, setShowStrategyIndicator] = useState(true);
  const [showSyncWarning, setShowSyncWarning] = useState(true);
  const [showDriftWarning, setShowDriftWarning] = useState(true);
  const [showDriftDialog, setShowDriftDialog] = useState(false);
  const [dfdPanelHeight, setDfdPanelHeight] = useState(DEFAULT_DFD_HEIGHT);
  const [isResizing, setIsResizing] = useState(false);
  const isResizingRef = useRef(false);

  // Refs
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef<number>(0);
  const startHeightRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dialog state
  const [selectedThreat, setSelectedThreat] = useState<{
    tableIndex: number;
    threatId: string;
  } | null>(null);
  const [showThreatDialog, setShowThreatDialog] = useState(false);
  const [showConfigDialog, setShowConfigDialog] = useState(false);
  // Open "Regenerate" confirmation with the reconciliation of that moment
  // (6e, §10); null while closed.
  const [generateConfirm, setGenerateConfirm] = useState<{
    reconciliation: ThreatReconciliation | null;
  } | null>(null);
  const showGenerateConfirm = generateConfirm !== null;
  const [deleteManualThreats, setDeleteManualThreats] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  // One threat to delete, after the analyst confirmed (manual test 2026-11-19:
  // the trash icon deleted at once).
  const [pendingDelete, setPendingDelete] = useState<{ tableIndex: number; threatId: string } | null>(null);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [pendingImportData, setPendingImportData] = useState<{
    perElementTables: any[];
    perInteractionTables: any[];
  } | null>(null);

  // ==================== HOOKS ====================

  const handleUpdate = useCallback(
    (updatedData: ThreatData) => {
      onUpdate({
        threats: updatedData,
        // Only the threat phase changes — the rest of the map is the project's.
        phaseStatus: withThreatPhaseStatus(project.phaseStatus, updatedData),
        lastModified: new Date().toISOString(),
      });
      onDirtyChange?.(true);
      setIsDirty(true);
    },
    [activeMethod, onUpdate, onDirtyChange, project.phaseStatus],
  );

  // ── Project mitigation catalog M-C-nnn (custom mitigation catalog CM-3) ──
  // The dialogs add / edit entries through context; the latest threat data is
  // read from a ref so two quick adds do not overwrite each other. The app
  // registers the entries with the catalog once the project has them (one
  // writer, shared/services/project-mitigation-registry.ts).
  const threatDataRef = useRef(threatData);
  threatDataRef.current = threatData;
  const projectMitigationsApi = useMemo<ProjectMitigationsApi>(
    () => ({
      entries: threatData.configuration.customMitigations ?? [],
      add: (input) => {
        const current = threatDataRef.current;
        const { configuration: nextConfig, id } = addProjectMitigation(current.configuration, input);
        const next = { ...current, configuration: nextConfig };
        threatDataRef.current = next;
        handleUpdate(next);
        return id;
      },
      update: (id, input) => {
        const current = threatDataRef.current;
        const nextConfig = updateProjectMitigation(current.configuration, id, {
          ...input,
          description: input.description,
          attackVectors: input.attackVectors,
          // IEC-8b: an emptied list removes the references; absent (no 62443 edition) keeps them.
          ...("iec62443" in input ? { iec62443: input.iec62443?.length ? input.iec62443 : undefined } : {}),
        });
        const next = { ...current, configuration: nextConfig };
        threatDataRef.current = next;
        handleUpdate(next);
      },
    }),
    [threatData.configuration.customMitigations, handleUpdate],
  );

  const configMitigationRefs = useMemo<ProjectMitigationRefs | undefined>(
    () =>
      projectMitigationRefs && {
        ...projectMitigationRefs,
        remove: (id) => {
          const current = threatDataRef.current;
          const nextConfig = removeProjectMitigation(current.configuration, id);
          const next = { ...current, configuration: nextConfig };
          threatDataRef.current = next;
            handleUpdate(next);
        },
      },
    [projectMitigationRefs, handleUpdate],
  );

  // Element threats hook
  const elementHook = useElementThreats({
    project,
    dfdContext,
    configuration,
    onUpdate: handleUpdate,
  });

  // Interaction threats hook

  const interactionHook = useInteractionThreats({
    project,
    dfdContext,
    configuration,
    onUpdate: handleUpdate,
  });

  // Active hook based on method
  const activeHook =
    activeMethod === "per-element" ? elementHook : interactionHook;

  useEffect(() => {
    if (activeHook.syncStatus && !activeHook.syncStatus.inSync) {
      setShowSyncWarning(true);
    }
  }, [activeHook.syncStatus?.inSync, activeHook.syncStatus?.lastChecked]);

  // Methods whose threats no longer match the DFD — a dot on their toolbar
  // button, the inactive one included (manual test 2026-11-16).
  const methodsOutOfSync = useMemo(
    () =>
      (
        [
          ["per-element", elementHook],
          ["per-interaction", interactionHook],
        ] as const
      )
        .filter(([, hook]) => hook.tables.some((tb) => tb.threats.length > 0) && hook.syncStatus !== null && !hook.syncStatus.inSync)
        .map(([method]) => method as StrideMethod),
    [elementHook.tables, elementHook.syncStatus, interactionHook.tables, interactionHook.syncStatus],
  );

  // Validation
  const validation = useThreatValidation(activeHook.tables);

  // Export/Import
  const { exportThreats, validateImportData } = useThreatsExportImport({
    projectId: project.id,
    projectName: project.name,
    activeMethod,
    threatData,
  });

  // Follow the file value only when it changes (e.g. a generation of the other
  // method) — not on mount, where the viewer's remembered choice wins.
  const fileMethod = project.threats?.configuration?.activeMethod;
  const fileMethodRef = useRef(fileMethod);
  useEffect(() => {
    if (fileMethodRef.current === fileMethod) return;
    fileMethodRef.current = fileMethod;
    if (fileMethod && fileMethod !== activeMethod && !disabledMethods.includes(fileMethod)) {
      setActiveMethod(fileMethod);
    }
  }, [fileMethod]);

  // Reset showSyncWarning whenever the sync status flips back to out-of-sync.
  // Without this, a dismissed banner never reappears after a new DFD change.
  useEffect(() => {
    if (activeHook.syncStatus && !activeHook.syncStatus.inSync) {
      setShowSyncWarning(true);
    }
  }, [activeHook.syncStatus?.inSync, activeHook.syncStatus?.lastChecked]);

  // ==================== HANDLERS ====================

  const handleMethodChange = useCallback(
    (method: StrideMethod) => {
      setActiveMethod(method);
      try {
        localStorage.setItem(methodKey, method);
      } catch {
        // storage unavailable: the choice holds for this session only
      }
    },
    [methodKey],
  );

  const handleGenerateConfirm = useCallback(async () => {
    setGenerateConfirm(null);
    const keepManual = !deleteManualThreats;

    let success = false;

    if (activeMethod === "per-element") {
      success = await elementHook.generateThreats({ keepManual });
    } else {
      success = await interactionHook.generateThreats({ keepManual });
    }

    if (success) {
      setShowSyncWarning(false);
    }
    setDeleteManualThreats(false);
  }, [activeMethod, elementHook, interactionHook, deleteManualThreats]);

  const handleDeleteAllConfirm = useCallback(() => {
    activeHook.deleteAllThreats({ keepManual: !deleteManualThreats });
    setShowDeleteAllConfirm(false);
    setDeleteManualThreats(false);
  }, [activeHook, deleteManualThreats]);

  // Imported component threats open read-only (design §7.1; manual test
  // 2026-11-07: a click on an imported threat opened nothing).
  const [importedView, setImportedView] = useState<{
    label: string;
    threats: Threat[];
    index: number;
  } | null>(null);
  const openImportedThreat = useCallback(
    (group: { key: string; label: string }, threats: Threat[], index: number) =>
      setImportedView({ label: group.label, threats, index }),
    [],
  );
  const noSave = useCallback(() => {}, []);
  // Threats of imported components: groups of the threat list under the
  // filter bar, after the multiprocess groups (manual test 2026-11-15).
  const imported = useImportedThreatSections({
    groups: project.importedThreatGroups,
    onOverrideRelevance: onOverrideImportedRelevance,
    method: activeMethod,
    onOpenThreat: openImportedThreat,
    headings: false,
    perInstance: true,
  });

  const handleOpenEditDialog = useCallback(
    (tableIndex: number, threat: Threat) => {
      // Store threatId — initialIndex is computed live at render time
      // to avoid stale closure bug when tables change after hook mount
      setSelectedThreat({ tableIndex, threatId: threat.id });
      setShowThreatDialog(true);
    },
    [],
  );

  const handleSaveThreat = useCallback(
    (threatId: string, updates: Partial<Threat>) => {
      if (!selectedThreat) return;
      const source = activeHook.tables[selectedThreat.tableIndex]?.threats.find(
        (t) => t.id === threatId,
      );
      if (!source) return;
      activeHook.updateThreat(selectedThreat.tableIndex, {
        ...source,
        ...updates,
        // Saving is the analyst's review (6e): the flag ends here.
        review: undefined,
      });
    },
    [selectedThreat, activeHook],
  );

  const handleCloseThreatDialog = useCallback(() => {
    setShowThreatDialog(false);
    setSelectedThreat(null);
  }, []);

  const handleSaveConfig = useCallback(
    (newConfig: ThreatConfiguration) => {
      handleUpdate({
        ...threatData,
        configuration: newConfig,
      });
      setShowConfigDialog(false);
    },
    [threatData, handleUpdate],
  );

  const handleImportClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelect = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        const result = validateImportData(content);

        if (result.success && result.data) {
          const hasExisting =
            threatData.perElementTables.some((t) => t.threats.length > 0) ||
            threatData.perInteractionTables.some((t) => t.threats.length > 0);

          if (hasExisting) {
            setPendingImportData(result.data);
            setShowImportConfirm(true);
          } else {
            applyImport(result.data);
          }
        } else {
          console.error("Import failed:", result.message);
        }
      };
      reader.readAsText(file);
      event.target.value = "";
    },
    [threatData, validateImportData],
  );

  const applyImport = useCallback(
    (importData: { perElementTables: any[]; perInteractionTables: any[] }) => {
      handleUpdate({
        ...threatData,
        perElementTables: importData.perElementTables,
        perInteractionTables: importData.perInteractionTables,
      });
      setShowImportConfirm(false);
      setPendingImportData(null);
    },
    [threatData, handleUpdate],
  );

  const handleConfirmImport = useCallback(() => {
    if (pendingImportData) {
      applyImport(pendingImportData);
    }
  }, [pendingImportData, applyImport]);

  // ==================== SPLIT VIEW RESIZE ====================

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      startYRef.current = e.clientY;
      startHeightRef.current = dfdPanelHeight;
      isResizingRef.current = true;
      setIsResizing(true);

      // Attach listeners directly — avoids useEffect re-register on every
      // setDfdPanelHeight call which drops events during slow re-renders.
      const onMove = (ev: MouseEvent) => {
        if (!splitContainerRef.current) {
          return;
        }
        const deltaY = ev.clientY - startYRef.current;
        const containerHeight = splitContainerRef.current.clientHeight;
        const maxHeight = containerHeight - MIN_PANEL_HEIGHT - 8;
        const newHeight = Math.max(
          MIN_PANEL_HEIGHT,
          Math.min(maxHeight, startHeightRef.current + deltaY),
        );
        setDfdPanelHeight(newHeight);
      };

      const onUp = () => {
        isResizingRef.current = false;
        setIsResizing(false);
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        document.body.style.userSelect = "";
        document.body.style.cursor = "";
      };

      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
      document.body.style.userSelect = "none";
      document.body.style.cursor = "row-resize";
    },
    [dfdPanelHeight],
  );

  // ==================== COMPUTED VALUES ====================

  const hasThreats = useMemo(() => {
    return activeHook.tables.some((t) => t.threats.length > 0);
  }, [activeHook.tables]);

  const hasDFD = !!project.dfdElements && project.dfdElements.length > 0;

  // Phase 0 guard (leveled-DFD design §13): a multi-page or compressed DFD
  // layout blocks generation and sync. The services refuse as well; this only
  // makes the block visible and disables the toolbar actions.
  const dfdLayoutBlocked = useMemo(
    () =>
      unsupportedDfdLayoutError({
        dfdXml: project.dfdXml,
        dfdPageIds: project.dfdPageIds,
      }) !== null,
    [project.dfdXml, project.dfdPageIds],
  );

  // ── Reconciliation (6e, §10): what "Regenerate" would do ─────────────────
  // Computed once when the confirmation opens (it runs the generator).
  const openGenerateConfirm = useCallback(
    () =>
      setGenerateConfirm({
        reconciliation: hasDFD
          ? reconcileForProject(project, dfdContext, configuration, activeMethod)
          : null,
      }),
    [hasDFD, project, dfdContext, configuration, activeMethod],
  );
  const reconciliation = generateConfirm?.reconciliation ?? null;

  // ── Findings panel (manual test 2026-11-18) ─────────────────────────────
  // One row per threat not rated, uncertain or to review — a click opens
  // exactly that threat in the dialog — and the drift as an info (its dialog).
  const orphanedThreatIds = activeHook.syncStatus?.orphanedThreats.threatIds;
  const tableFindings = useMemo(
    () => threatFindings(activeHook.tables, orphanedThreatIds ?? [], project.en50742RelevantAnchorIds, showThreatText),
    [activeHook.tables, orphanedThreatIds, project.en50742RelevantAnchorIds, showThreatText],
  );
  const FINDING_TEXT: Record<ThreatFindingKind, string> = {
    unrated: "{{id}}: not rated yet — {{description}}",
    uncertain: "{{id}}: relevance uncertain — confirm or dismiss it — {{description}}",
    review: "{{id}}: to review after a change of the DFD or a component — {{description}}",
    noDescription: "{{id}}: no threat description",
    orphaned: "{{id}}: its element or flow is no longer in the DFD — keep it as a manual threat or delete it — {{description}}",
    en50742Unjustified:
      "{{id}}: dismissed without a justification, but it sits on an EN 50742 relevant interface or flow — note why it does not apply — {{description}}",
  };

  // ── Generation drift ────────────────────────────────────────────────────
  // Stored threats vs. what the current rules / security goals would produce.
  // Only evaluated while the DFD sync is clean: threats for new or deleted
  // elements are the sync banner's job, not drift.
  const dfdInSync = activeHook.syncStatus?.inSync ?? true;
  const drift = useMemo(
    () =>
      hasDFD && hasThreats && dfdInSync
        ? detectGenerationDrift(project, dfdContext, configuration, activeMethod)
        : NO_DRIFT,
    // project is rebuilt inline by the caller on every render — depend on the
    // fields the generator actually reads, not on the object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      hasDFD,
      hasThreats,
      dfdInSync,
      project.threats,
      project.dfdGraph,
      project.assetDataRef,
      project.dfd,
      project.info?.tags,
      dfdContext,
      configuration,
      activeMethod,
    ],
  );

  // Drift of the method NOT shown (manual test 2026-11-16: per interaction
  // would have produced 5 new threats while per element was shown — nothing
  // said so). Only while that method has threats and its DFD sync is clean,
  // as for the shown one; a light-blue dot on its toolbar button.
  const otherMethod: StrideMethod = activeMethod === "per-element" ? "per-interaction" : "per-element";
  const otherHook = activeMethod === "per-element" ? interactionHook : elementHook;
  const otherHasThreats = otherHook.tables.some((tb) => tb.threats.length > 0);
  const otherInSync = otherHook.syncStatus?.inSync ?? true;
  // Its stored threats as the drift sees them — id and owner (generated /
  // manual); a rating changes neither (review 2026-11-20: rating a relevance
  // re-ran a full generation of the other method on every click).
  const otherThreatKey = useMemo(
    () =>
      otherHook.tables
        .flatMap((tb) => tb.threats.map((x) => `${x.id}:${x.source ?? ""}`))
        .join("|"),
    [otherHook.tables],
  );
  const otherDrift = useMemo(
    () =>
      hasDFD && otherHasThreats && otherInSync && !disabledMethods.includes(otherMethod)
        ? detectGenerationDrift(project, dfdContext, configuration, otherMethod)
        : NO_DRIFT,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      hasDFD,
      otherHasThreats,
      otherInSync,
      otherThreatKey,
      project.dfdGraph,
      project.assetDataRef,
      project.dfd,
      project.info?.tags,
      dfdContext,
      configuration,
      otherMethod,
    ],
  );
  // ── Threat catalogue (catalogue divergence phase A) ─────────────────────
  // The shown method's generated threats come from an older catalogue: the
  // same key can carry other content today (texts, actor, mitigations) —
  // invisible to the drift above. Re-evaluated by the regeneration with
  // preview, which keeps the analyst's data. Manual threats alone: nothing
  // to re-evaluate.
  const hasGeneratedThreats = useMemo(
    () => activeHook.tables.some((tb) => tb.threats.some((x) => x.source !== "manual")),
    [activeHook.tables],
  );
  const catalog = useMemo(
    () =>
      hasGeneratedThreats && isCatalogOutdated(project.threats, activeMethod)
        ? { stored: storedCatalogVersion(project.threats, activeMethod), current: THREAT_CATALOG_VERSION }
        : null,
    [hasGeneratedThreats, project.threats, activeMethod],
  );

  const methodsDrifting = useMemo(
    () => [...(hasDrift(drift) ? [activeMethod] : []), ...(hasDrift(otherDrift) ? [otherMethod] : [])],
    [drift, otherDrift, activeMethod, otherMethod],
  );

  const panelFindings: PanelFinding[] = useMemo(() => {
    const rows: PanelFinding[] = tableFindings.map((f) => ({
      id: f.id,
      severity: f.severity,
      text: t(`tabs.threats.notifications.${f.kind}`, {
        id: f.displayId,
        description: f.description,
        defaultValue: FINDING_TEXT[f.kind],
      }),
      clickable: true,
    }));
    if (drift.obsolete.length > 0 || drift.addedCount > 0) {
      rows.push({
        id: "threat-drift",
        severity: "info",
        text: t("tabs.threats.notifications.drift", {
          obsolete: drift.obsolete.length,
          added: drift.addedCount,
          defaultValue: "Generation rules changed: {{obsolete}} stored threat(s) would no longer be generated, {{added}} would be added",
        }),
        clickable: true,
      });
    }
    // Same key, another template / endpoint / boundary (manual test 0.21, B2):
    // nothing to keep or remove — a regeneration updates them.
    if (drift.changed.length > 0) {
      rows.push({
        id: "threat-drift-changed",
        severity: "info",
        text: t("tabs.threats.notifications.driftChanged", {
          count: drift.changed.length,
          defaultValue: "Model changed: a regeneration would update {{count}} threat(s) — relevance and notes are kept, they are marked for review",
        }),
        clickable: true,
      });
    }
    if (catalog) {
      rows.push({
        id: "threat-catalog",
        severity: "info",
        text: t("tabs.threats.notifications.catalog", {
          stored: catalog.stored,
          current: catalog.current,
          defaultValue:
            "Threat catalogue changed (v{{stored}} → v{{current}}): regenerate to re-evaluate the threats — relevance and notes are kept",
        }),
        clickable: true,
      });
    }
    return rows;
    // FINDING_TEXT is a constant of the render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableFindings, drift, catalog, t]);
  const openFinding = useCallback(
    (id: string) => {
      if (id === "threat-drift") {
        setShowDriftDialog(true);
        return;
      }
      if (id === "threat-catalog" || id === "threat-drift-changed") {
        openGenerateConfirm();
        return;
      }
      const f = tableFindings.find((x) => x.id === id);
      if (!f) return;
      setSelectedThreat({ tableIndex: f.tableIndex, threatId: f.threatId });
      setShowThreatDialog(true);
    },
    [tableFindings, openGenerateConfirm],
  );

  // A new drift (different counts) or catalogue state re-shows a dismissed banner.
  useEffect(() => {
    if (hasDrift(drift) || catalog) setShowDriftWarning(true);
  }, [drift.obsolete.length, drift.addedCount, drift.changed.length, catalog?.stored, catalog?.current]);

  const handleDriftApply = useCallback(
    (keepIds: Set<string>, removeIds: Set<string>) => {
      activeHook.replaceTables(
        removeThreats(keepThreatsAsManual(activeHook.tables, keepIds), removeIds),
      );
      setShowDriftDialog(false);
    },
    [activeHook],
  );

  const obsoleteWithRisk = drift.obsolete.filter(
    (o) => project.riskAttachments?.[o.threatId],
  ).length;

  // ==================== RENDER ====================

  return (
    <ProjectMitigationsProvider value={projectMitigationsApi}>
    <ThreatTextLanguageProvider value={project.info?.language}>
    <ElementInfoProvider graph={project.dfdGraph}>
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      {/* Hidden file input */}
      <Box
        component="input"
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileSelect}
        sx={{ display: "none" }}
      />

      {/* Toolbar */}
      <ThreatToolbar
        isGenerating={activeHook.isGenerating}
        isSyncing={activeHook.isSyncing}
        validation={validation}
        activeMethod={activeMethod}
        disabledMethods={disabledMethods}
        methodsOutOfSync={methodsOutOfSync}
        methodsDrifting={methodsDrifting}
        hasThreats={hasThreats}
        hasDFD={hasDFD && !dfdLayoutBlocked}
        syncStatus={activeHook.syncStatus}
        showDFDPreview={showDFDPreview}
        showFilters={showFilters}
        showStrategyIndicator={showStrategyIndicator}
        forceClassicMode={
          project.threats?.configuration?.forceClassicMode ?? false
        }
        onToggleDFDPreview={() => setShowDFDPreview((v) => !v)}
        onToggleFilters={() => setShowFilters((v) => !v)}
        onToggleStrategyIndicator={() => setShowStrategyIndicator((v) => !v)}
        onMethodChange={(_, method) => {
          if (method) handleMethodChange(method);
        }}
        onGenerate={openGenerateConfirm}
        onSync={() =>
          activeHook.synchronizeThreats({
            updateReferences: true,
            removeOrphaned: true,
          })
        }
        onDeleteAll={() => setShowDeleteAllConfirm(true)}
        onOpenConfig={() => setShowConfigDialog(true)}
        onExport={exportThreats}
        onImport={handleImportClick}
      />

      {/* Unsupported DFD page layout — generation and sync blocked */}
      {dfdLayoutBlocked && (
        <Box sx={{ px: 2, py: 1 }}>
          <Alert severity="error">
            {t("tabs.threats.dfdPageLayoutUnsupported", {
              defaultValue:
                "The DFD has pages that are not adopted into the page tree yet, or a compressed page. Threat generation and synchronisation are disabled until the pages are adopted (\"Adopt pages…\" in the DFD tab).",
            })}
          </Alert>
        </Box>
      )}

      {/* Leveled DFD: flows analysed on a parent level (§6.5, 5j) */}
      {!dfdLayoutBlocked && <ParentLevelFlowsBanner flows={project.dfdParentLevelFlows} />}

      {/* Sync Warning Banner */}
      <Collapse
        in={
          hasDFD &&
          !dfdLayoutBlocked &&
          hasThreats &&
          activeHook.syncStatus !== null &&
          !activeHook.syncStatus.inSync &&
          showSyncWarning
        }
      >
        <Box sx={{ px: 2, py: 1 }}>
          <ThreatSyncBanner
            syncStatus={activeHook.syncStatus}
            onSync={() =>
              activeHook.synchronizeThreats({
                updateReferences: true,
                removeOrphaned: true,
              })
            }
            onDismiss={() => setShowSyncWarning(false)}
            isSyncing={activeHook.isSyncing}
          />
        </Box>
      </Collapse>

      {/* Generation drift — stored threats vs. current rules */}
      <Collapse in={(hasDrift(drift) || catalog !== null) && showDriftWarning}>
        <Box sx={{ px: 2, py: 1 }}>
          <ThreatDriftBanner
            drift={drift}
            catalog={catalog}
            riskAttachments={project.riskAttachments}
            onReview={() => setShowDriftDialog(true)}
            onRegenerate={openGenerateConfirm}
            onDismiss={() => setShowDriftWarning(false)}
          />
        </Box>
      </Collapse>

      {/* Strategy Indicator — toggleable from toolbar */}
      {showStrategyIndicator && <StrategyIndicator project={project} />}

      {/* Main Content - Split View */}
      <Box
        ref={splitContainerRef}
        sx={{
          flexGrow: 1,
          flexShrink: 1,
          height: 0, // forces container to exactly its flex-allocated space
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          position: "relative",
        }}
      >
        {/* DFD Preview Panel */}
        {showDFDPreview && (
          <>
            <Box
              sx={{
                height: dfdPanelHeight,
                minHeight: MIN_PANEL_HEIGHT,
                borderBottom: 1,
                borderColor: "divider",
                bgcolor: "background.default",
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
                position: "relative",
                zIndex: 20,
                backgroundColor: isResizing ? "primary.light" : "grey.200",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: isResizing ? "none" : "background-color 0.2s",
                "&:hover": {
                  backgroundColor: "primary.light",
                },
                "&:active": {
                  backgroundColor: "primary.main",
                },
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

        {/* Threats View */}

        <Box
          sx={{
            flexGrow: 1,
            flexShrink: 1,
            height: 0,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            px: 2,
            pt: 2,
          }}
        >
          {imported.dialog}
          {activeMethod === "per-element" ? (
            <ElementThreatsView
              tables={elementHook.tables}
              isGenerating={elementHook.isGenerating}
              hasDFD={hasDFD}
              configuration={configuration}
              assetDataRef={project.assetDataRef}
              showThreatActor={configuration.showThreatActor ?? false}
              onGenerate={() => {
                setShowSyncWarning(false);
                void elementHook.generateThreats();
              }}
              onOpenEditDialog={handleOpenEditDialog}
              onDelete={(tableIndex, threatId) => setPendingDelete({ tableIndex, threatId })}
              onAdd={elementHook.addThreat}
              showFilters={showFilters}
              reviewedCount={validation.stats.reviewed}
              groups={project.dfdTableGroups}
              importedSections={imported.sections}
            />
          ) : (
            <InteractionThreatsView
              tables={interactionHook.tables}
              isGenerating={interactionHook.isGenerating}
              hasDFD={hasDFD}
              configuration={configuration}
              assetDataRef={project.assetDataRef}
              showThreatActor={configuration.showThreatActor ?? false}
              onGenerate={() => {
                setShowSyncWarning(false);
                void interactionHook.generateThreats();
              }}
              onOpenEditDialog={handleOpenEditDialog}
              onDelete={(tableIndex, threatId) => setPendingDelete({ tableIndex, threatId })}
              onAdd={interactionHook.addThreat}
              showFilters={showFilters}
              reviewedCount={validation.stats.reviewed}
              groups={project.dfdTableGroups}
              importedSections={imported.sections}
            />
          )}
        </Box>
      </Box>

      {/* Findings — below the list, like the DFD, Asset and Risk tabs (manual test 2026-11-18) */}
      <FindingsPanel
        findings={panelFindings}
        onOpen={openFinding}
        testIdPrefix="threat-notification"
        labels={{
          title: (count) => t("tabs.threats.notifications.title", { count, defaultValue: "{{count}} finding(s)" }),
          open: t("tabs.threats.notifications.open", { defaultValue: "Open the threat where this is fixed" }),
          showInfos: t("tabs.threats.notifications.showInfos", { defaultValue: "Show infos" }),
          hideInfos: t("tabs.threats.notifications.hideInfos", { defaultValue: "Hide infos" }),
          onlyInfos: t("tabs.threats.notifications.onlyInfos", { defaultValue: "No errors or warnings — infos are hidden." }),
        }}
      />

      {/* Threat Dialog */}
      {showThreatDialog &&
        selectedThreat &&
        (() => {
          const liveThreatList =
            activeHook.tables[selectedThreat.tableIndex]?.threats ?? [];
          const liveIndex = Math.max(
            0,
            liveThreatList.findIndex((t) => t.id === selectedThreat.threatId),
          );
          return (
            <ThreatEvalDialog
              open={showThreatDialog}
              threats={liveThreatList}
              initialIndex={liveIndex}
              configuration={configuration}
              assetDataRef={project.assetDataRef}
              dfdData={project.dfd ?? null}
              onSave={handleSaveThreat}
              onClose={handleCloseThreatDialog}
              riskAttachments={project.riskAttachments}
              {...(project.en50742RelevantAnchorIds ? { en50742RelevantAnchorIds: project.en50742RelevantAnchorIds } : {})}
              isoMode={
                regulationPresetFromTags(
                  project.info?.tags ?? EMPTY_PROJECT_TAGS,
                ) === "iso-21434"
              }
            />
          );
        })()}

      {/* Imported threat — read-only */}
      {importedView && (
        <ThreatEvalDialog
          open
          threats={importedView.threats}
          initialIndex={importedView.index}
          configuration={configuration}
          assetDataRef={project.assetDataRef}
          dfdData={project.dfd ?? null}
          onSave={noSave}
          onClose={() => setImportedView(null)}
          readOnly
          readOnlyNote={t("tabs.threats.dialog.importedReadOnly", {
            source: importedView.label,
            defaultValue:
              "Imported from {{source}} — read-only. The component TARA decides text, STRIDE and relevance; a boundary-flow threat's relevance can be overridden in the list.",
          })}
          isoMode={
            regulationPresetFromTags(project.info?.tags ?? EMPTY_PROJECT_TAGS) ===
            "iso-21434"
          }
        />
      )}

      {/* Config Dialog */}
      {showConfigDialog && (
        <ThreatConfigDialog
          open={showConfigDialog}
          configuration={configuration}
          hasExistingThreats={hasThreats}
          onSave={handleSaveConfig}
          projectMitigations={projectMitigationsApi}
          projectMitigationRefs={configMitigationRefs}
          onClose={() => setShowConfigDialog(false)}
        />
      )}

      {/* Generate Confirmation */}
      {showGenerateConfirm && (
        <ConfirmDialog
          title={t("tabs.threats.generateConfirmTitle", {
            defaultValue: "Regenerate Threats?",
          })}
          message={t("tabs.threats.generateConfirmMessage", {
            defaultValue:
              "Threats generated again keep their rating; threats whose references changed are flagged for review. Continue?",
          })}
          variant="warning"
          confirmLabel={t("tabs.threats.regenerate", {
            defaultValue: "Regenerate",
          })}
          cancelLabel={t("common.cancel", { defaultValue: "Cancel" })}
          onConfirm={handleGenerateConfirm}
          onCancel={() => {
            setGenerateConfirm(null);
            setDeleteManualThreats(false);
          }}
        >
          {reconciliation && (
            <ThreatReconciliationSummary reconciliation={reconciliation} />
          )}
          {drift.obsolete.length > 0 && (
            <div className="mb-3 text-sm text-amber-800">
              <p>
                {t("tabs.threats.drift.regenerate.warning", {
                  count: drift.obsolete.length,
                  withRisk: obsoleteWithRisk,
                  defaultValue:
                    "{{count}} threats are no longer generated by the current rules and will be removed ({{withRisk}} with a risk assessment).",
                })}
              </p>
              <button
                type="button"
                className="mt-1 underline"
                onClick={() => {
                  setGenerateConfirm(null);
                  setDeleteManualThreats(false);
                  setShowDriftDialog(true);
                }}
              >
                {t("tabs.threats.drift.regenerate.reviewFirst", {
                  defaultValue: "Review them first",
                })}
              </button>
            </div>
          )}
          <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={deleteManualThreats}
              onChange={(e) => setDeleteManualThreats(e.target.checked)}
            />
            <span>
              {t("tabs.threats.deleteManualOnRegenerate", {
                defaultValue:
                  "Also delete manually created threats (otherwise they are kept)",
              })}
            </span>
          </label>
        </ConfirmDialog>
      )}

      {/* Generation drift review */}
      <ThreatDriftDialog
        open={showDriftDialog}
        obsolete={drift.obsolete}
        riskAttachments={project.riskAttachments}
        onApply={handleDriftApply}
        onClose={() => setShowDriftDialog(false)}
      />

      {/* Import Confirmation */}
      {showImportConfirm && (
        <ConfirmDialog
          title={t("tabs.threats.importConfirmTitle", {
            defaultValue: "Import Threats",
          })}
          message={t("tabs.threats.importConfirmMessage", {
            defaultValue:
              "This will replace all existing threats. Are you sure?",
          })}
          variant="warning"
          confirmLabel={t("common.import", { defaultValue: "Import" })}
          cancelLabel={t("common.cancel", { defaultValue: "Cancel" })}
          onConfirm={handleConfirmImport}
          onCancel={() => setShowImportConfirm(false)}
        />
      )}

      {/* Delete one threat — confirmation */}
      {pendingDelete &&
        (() => {
          const threat = activeHook.tables[pendingDelete.tableIndex]?.threats.find((x) => x.id === pendingDelete.threatId);
          const close = () => setPendingDelete(null);
          if (!threat) return null;
          const withRisk = !!project.riskAttachments?.[threat.id];
          return (
            <ConfirmDialog
              title={t("tabs.threats.deleteConfirmTitle", { id: threat.displayId ?? "", defaultValue: "Delete threat {{id}}?" })}
              message={[
                t("tabs.threats.deleteConfirmMessage", {
                  description: threat.threatDescription ?? "",
                  defaultValue: "\"{{description}}\" is deleted. This cannot be undone.",
                }),
                ...(withRisk
                  ? [
                      t("tabs.threats.deleteConfirmRisk", {
                        defaultValue: "Its risk, with the ratings and mitigations chosen there, goes with the next risk sync.",
                      }),
                    ]
                  : []),
                ...(threat.source !== "manual"
                  ? [
                      t("tabs.threats.deleteConfirmGenerated", {
                        defaultValue: "A generated threat comes back with the next regeneration — mark it \"not relevant\" instead to keep the decision.",
                      }),
                    ]
                  : []),
              ].join(" ")}
              variant="danger"
              confirmLabel={t("common.delete", { defaultValue: "Delete" })}
              cancelLabel={t("common.cancel", { defaultValue: "Cancel" })}
              onConfirm={() => {
                activeHook.deleteThreat(pendingDelete.tableIndex, pendingDelete.threatId);
                close();
              }}
              onCancel={close}
            />
          );
        })()}

      {/* Delete All Confirmation */}
      {showDeleteAllConfirm && (
        <ConfirmDialog
          title={t("tabs.threats.deleteAllConfirmTitle", {
            defaultValue: "Delete All Threats?",
          })}
          message={t("tabs.threats.deleteAllConfirmMessage", {
            method: activeMethod,
            defaultValue:
              "This will delete all threats for the current method. This action cannot be undone.",
          })}
          variant="danger"
          confirmLabel={t("common.deleteAll", { defaultValue: "Delete All" })}
          cancelLabel={t("common.cancel", { defaultValue: "Cancel" })}
          onConfirm={handleDeleteAllConfirm}
          onCancel={() => {
            setShowDeleteAllConfirm(false);
            setDeleteManualThreats(false);
          }}
        >
          <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={deleteManualThreats}
              onChange={(e) => setDeleteManualThreats(e.target.checked)}
            />
            <span>
              {t("tabs.threats.deleteManualOnRegenerate", {
                defaultValue:
                  "Also delete manually created threats (otherwise they are kept)",
              })}
            </span>
          </label>
        </ConfirmDialog>
      )}
    </Box>
    </ElementInfoProvider>
    </ThreatTextLanguageProvider>
    </ProjectMitigationsProvider>
  );
};;;

export default ThreatsTab;
