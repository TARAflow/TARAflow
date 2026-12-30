// ==================== WORKSPACE LAYOUT ====================
// Single Responsibility: render the active project's feature tabs
// and coordinate all tab-level updates back to ProjectContext.
//
// What lives here:
//   - Phase tab bar + tab routing (rendering)
//   - The project mitigation registry assignment (before anything reads it)
//   - activeProjectRef / projectsRef (stale-closure protection)
//
// The wiring is split into hooks per strand (MT-1, app/hooks/workspace/):
//   - useWorkspaceNavigation   phase change, jump requests, safety gate
//   - usePinnedTabHandlers     writing handlers pinned to their project
//   - useLocalProjectSettings  machine-local audit / tracker values
//   - useDfdDerivedData        DFD tab project, graph, leveled analysis
//   - useAssetDerivedData      asset data reference, hazard/threat links
//   - useOverviewData          item model, methodology, verification
//   - usePhaseIndicators       phase bar badges, audit hints
//   - useClosedLoopData        control instances, security drift
//   - useComplianceView        requirement matrices
//
// What does NOT live here:
//   - Project list state (ProjectShell / useProjectManager)
//   - Dialogs (ProjectShell)
//   - Sidebar (ProjectShell)
//
// All project writes go through context.updateProject() — a single,
// stable, ref-based write channel. No stale-closure risk.

import { projectWindowTitle } from "app/utils/project-window-title";
import { ratingLossOfTagChange } from "../../services/rating-loss";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  PHASES,
  getPhaseStatusIcon,
  getPhaseStatusColor,
  useToast,
  dfdPreviewPagesOf,
  ThreatReference,
  getRequiredImpactScale,
  EMPTY_PROJECT_TAGS,
  getDisabledThreatGenerators,
  getRegulationPreset,
  regulationPresetFromTags,
} from "shared";
import { PhaseId, getProgressPhaseIds } from "../../models/phase-types";
import type { Project } from "../../models/project-types";

import { useProjectContext } from "../../contexts/project-context";
import { PhaseTabs } from "../navigation/phase-tab-bar";

import { GeneralTab, type GeneralTabData } from "features/overview";
import { HazardsTab } from "features/hazards";
import { COMPONENT_TAB, DFDTab } from "features/dfd";
import { AssetsTab } from "features/assets";
import {
  StrideMethod,
  ThreatData,
  ThreatsTab,
  getAllMitigations,
} from "features/threats";
import { RisksTab } from "features/risks";
import { getMandatoryAssetCriteriaIds } from "features/risks/services/regulation-preset-service";
import {
  AttackTreeTab,
  extractAssetReferences,
  extractThreatReferencesForAttackTree,
  extractRiskReferences,
  extractDFDElementReferences,
  extractMitigationReferences,
} from "features/attacktree";
import { DocTab } from "features/documentation";
import { IntegrationTab } from "features/integration";
import { AuditTab } from "features/audit";
import { ComplianceFrame, suggestMitigations } from "features/compliance";

import { notifyProjectMitigations, setProjectMitigations } from "shared/services/project-mitigation-registry";
import { MatrixRequirementsContext } from "shared/hooks/matrix-requirements";
import { FurtherCausesContext, ThreatTextDisplayContext } from "shared/hooks/threat-text-display";
import { useShowFurtherCauses, useShowThreatText } from "../../hooks/use-show-threat-text";
import { transformProjectToDocData } from "app/services/doc-transform";
import { migrateCommitPair } from "app/services/history-migration";
import { buildAttackPathThreatReferences } from "app/utils/build-attack-path-threat-references";
import { extractThreatReferences as extractThreatReferencesOf } from "app/utils/extract-threat-references";
import { withComponentPrefill, withComponentThreats } from "app/utils/component-threats";
import { componentAttackPathThreatReferences, componentAttackTreeData } from "app/utils/component-attack-trees";
import { instanceAssetUnits } from "app/services/component-import/instance-quantity";
import { componentTreatments, machineDecided, uncreditedResiduals } from "app/utils/component-treatments";
import { projectMeasureOptions } from "app/services/component-import/assumption-status";
import { ComponentAttackPathsSection, ComponentTreatmentSection } from "features/components";
import { buildAttackTreeLikelihoodReferences } from "app/utils/build-attack-tree-likelihood-references";

import { useWorkspaceNavigation } from "app/hooks/workspace/use-workspace-navigation";
import { usePinnedTabHandlers } from "app/hooks/workspace/use-pinned-tab-handlers";
import { useLocalProjectSettings } from "app/hooks/workspace/use-local-project-settings";
import { useEn50742Relevance } from "app/hooks/workspace/use-en50742-relevance";
import { useRiskRegisterFollow } from "app/hooks/workspace/use-risk-register-follow";
import { useDfdDerivedData } from "app/hooks/workspace/use-dfd-derived-data";
import { useAssetDerivedData } from "app/hooks/workspace/use-asset-derived-data";
import { useOverviewData } from "app/hooks/workspace/use-overview-data";
import { usePhaseIndicators } from "app/hooks/workspace/use-phase-indicators";
import { useClosedLoopData } from "app/hooks/workspace/use-closed-loop-data";
import { useComplianceView } from "app/hooks/workspace/use-compliance-view";
import { driftView, useComponentImport } from "app/hooks/workspace/use-component-import";
import { componentOverviewItems } from "app/services/component-import/component-overview";
import { useComponentDrift } from "app/hooks/workspace/use-component-drift";
import { componentDriftFindings, outdatedInstanceIds, updateTargetOf } from "app/services/component-import/component-drift";
import { componentImportAvailable } from "app/services/component-import/component-source-electron";
import { componentAssetGoals, componentLockedIds, findingOwner } from "app/services/component-import/component-scope";
import { instanceClaims } from "app/services/component-import/cited-claims";
import type { ComponentClaimChoice } from "features/compliance";

// ==================== COMPONENT ====================

export const WorkspaceLayout: React.FC = () => {
  const { t, i18n } = useTranslation();
  const toast = useToast();

  const {
    projects,
    activeProject,
    activePhase,
    setActivePhase,
    updateProject,
    openProjectFile,
  } = useProjectContext();

  // ── Stable ref — stale-closure protection ─────────────────────────────────
  // Async handlers (DFD autosave, thumbnail) read the CURRENT activeProject
  // at call time, not the one captured when the callback was created.
  const activeProjectRef = useRef<Project | undefined>(undefined);
  activeProjectRef.current = activeProject;

  // Project mitigation catalog M-C-nnn (custom mitigation catalog CM-2): the
  // one writer of the shared registry. Registered before anything below reads
  // the catalog — a plain assignment, like activeProjectRef above; the
  // subscribers (useMitigationCatalogVersion) are told after the render.
  const customMitigations = activeProject?.threats?.configuration?.customMitigations;
  setProjectMitigations(customMitigations);
  useEffect(() => notifyProjectMitigations(), [customMitigations]);
  // 0.22 item 5b: catalogue threat texts shown in the UI language (Threats, Risks)
  const showThreatText = useShowThreatText(activeProject?.threats, i18n.language);
  // 0.22 item 6 (D1): the further gap causes, for the risk dialog and a ticket (project language)
  const showFurtherCauses = useShowFurtherCauses(activeProject?.threats, i18n.language, activeProject?.info?.language);
  // …and in the report language in a document (built when the report is generated)
  const docProjectIn = useCallback(
    (language: "en" | "de") => transformProjectToDocData(activeProject!, language),
    [activeProject],
  );

  // ── Projects-by-id ref — target-project lookup for late-firing handlers ────
  // activeProjectRef always points at whatever is active NOW. That is wrong
  // for a handler that fires AFTER a project switch — most importantly the
  // Assets flush-on-unmount: when AssetsTab (keyed by project id) unmounts on
  // switch, its pending-edit flush calls onUpdate with the OUTGOING project's
  // assets, but by then activeProject is already the incoming one. The
  // pinned handlers (usePinnedTabHandlers) resolve their target project by
  // its explicit id against this ref.
  const projectsRef = useRef<Project[]>(projects);
  projectsRef.current = projects;

  // Name and description edits between the Asset tab and the DFD are
  // mirrored synchronously, in the SAME updateProject call as the edit
  // itself (see usePinnedTabHandlers / useProjectUpdateHandlers): the
  // handler that receives the edit IS the source of truth for it. The former
  // debounced bidirectional sync guessed across the gap between two writes
  // and caused every description-loss bug of that investigation.

  const navigation = useWorkspaceNavigation({
    activeProject,
    activeProjectRef,
    activePhase,
    setActivePhase,
    updateProject,
    toast,
  });
  const { handlePhaseChange } = navigation;

  const handlers = usePinnedTabHandlers({
    projectId: activeProject?.id ?? "",
    activeProjectRef,
    projectsRef,
    updateProject,
    toast,
    t,
  });

  const { localAudit, localIntegration, ticketPort } = useLocalProjectSettings(
    activeProject?.id,
    activeProject?.audit ?? null,
    activeProject?.integration ?? null,
  );

  const dfdData = useDfdDerivedData(activeProject);
  // EN 50742 (O18): which risks get EL / AC / WoO / SRSL, with the reason.
  // The window title names the open project and its file (0.20 item 17).
  useEffect(() => {
    document.title = projectWindowTitle(activeProject);
  }, [activeProject?.info?.name, activeProject?.filePath]); // eslint-disable-line react-hooks/exhaustive-deps

  const {
    withRelevance: withEn50742Relevance,
    relevantAnchorIds: en50742RelevantAnchorIds,
    srslOpenRiskIds: en50742SrslOpenRiskIds,
  } = useEn50742Relevance(activeProject, t);
  // Identical units per instance asset (I5) — the asset dialog's hint.
  const instanceComponents = activeProject?.components;
  const assetUnits = useMemo(() => instanceAssetUnits(instanceComponents), [instanceComponents]);
  // The goal types an imported asset's component has active (phase 4a-2): not removable here.
  const componentGoals = useMemo(() => componentAssetGoals({ components: instanceComponents }), [instanceComponents]);
  // Supporting claims of the components, citable in the matrix (phase 4c): for
  // a row, those the component links to its requirements or the machine cites.
  const claimRisks = activeProject?.risks;
  const allInstanceClaims = useMemo(
    () => instanceClaims({ components: instanceComponents, risks: claimRisks ?? null }),
    [instanceComponents, claimRisks],
  );
  const componentClaimsFor = useCallback(
    (requirements: readonly string[]): ComponentClaimChoice[] => {
      const covers = (list: readonly string[]) => requirements.length > 0 && requirements.every((r) => list.includes(r));
      return allInstanceClaims
        .filter((c) => covers(c.componentRequirements) || covers(c.citedRequirements))
        .map((c) => ({
          key: `${c.instanceId}|${c.claimId}`,
          displayId: c.displayId,
          statement: c.statement,
          ...(c.responsibleParty ? { responsibleParty: c.responsibleParty } : {}),
          source: c.instanceLabel,
          state: c.state,
          cited: covers(c.citedRequirements),
        }));
    },
    [allInstanceClaims],
  );
  // What a component owns — locked in the asset graph's edit mode (phase 4a-3).
  const componentLocked = useMemo(() => componentLockedIds({ components: instanceComponents }), [instanceComponents]);
  const lockedBy = useCallback((id: string) => componentLocked.get(id), [componentLocked]);
  // The project's measures (phase 3c) — what an assumption can name as relying on it.
  const measureRisks = activeProject?.risks;
  const measureThreats = activeProject?.threats;
  const projectMeasures = useMemo(
    () => projectMeasureOptions({ risks: measureRisks ?? null, threats: measureThreats ?? null }),
    [measureRisks, measureThreats],
  );
  // The component's treatment per imported risk (phase 3a) — the risk dialog's section.
  // The machine's risks tell which evidence measures are implemented (2026-11-09).
  const componentTreatmentMap = useMemo(
    () => componentTreatments({ components: instanceComponents, risks: measureRisks ?? null }),
    [instanceComponents, measureRisks],
  );
  // Owner chip of a finding on an imported component's cell (phase 4a, §8.1).
  const cellOwners = dfdData.componentCellOwners;
  const findingOwnerOf = useCallback(
    (cellId: string, key?: string) => {
      const owner = findingOwner(cellOwners, cellId, key);
      return owner
        ? {
            label: t("components.owner.label", { prefix: owner.prefix, defaultValue: "Component {{prefix}}" }),
            tooltip: t("components.owner.tooltip", {
              component: owner.label,
              defaultValue: "Belongs to {{component}} — read-only here, fixed in the component's TARA.",
            }),
          }
        : undefined;
    },
    [cellOwners, t],
  );
  // Residual risks not credited (phase 3d-2a, I7 (4)) — the Risk tab shows the values before treatment.
  const uncreditedMap = useMemo(
    () => uncreditedResiduals({ components: instanceComponents, risks: measureRisks ?? null }, componentTreatmentMap),
    [instanceComponents, measureRisks, componentTreatmentMap],
  );
  const assetData = useAssetDerivedData(activeProject);
  const overview = useOverviewData(activeProject);

  const phase = usePhaseIndicators({
    activeProject,
    activePhase,
    dfdTabProject: dfdData.dfdTabProject,
    dfdContext: dfdData.dfdContext,
    dfdGraphRef: dfdData.dfdGraphRef,
    dfdReference: dfdData.dfdReference,
    excludedElementIds: dfdData.componentExcluded,
    componentFindings: dfdData.componentDfdFindings,
    assetDataRef: assetData.assetDataRef,
    verificationStatus: overview.verificationStatus,
    ...(en50742SrslOpenRiskIds ? { srslOpenRiskIds: en50742SrslOpenRiskIds } : {}),
    t,
  });

  const { anchorTargets, controlInstances, securityDrifts } = useClosedLoopData(
    activeProject,
    customMitigations,
  );

  // Multi-project TARA: "Import component TARA…" in the DFD tab (design v3 §5).
  // Is a newer state of an imported component available (phase 5a, read-only)?
  const componentDrift = useComponentDrift(activeProject);
  const componentImport = useComponentImport({
    activeProject,
    // "Open component TARA" shows the component's DFD (user 2026-11-14)
    ...(openProjectFile
      ? {
          openProjectFile: async (filePath: string) => {
            await openProjectFile(filePath);
            navigation.handlePhaseChange(PhaseId.DFD);
          },
        }
      : {}),
    projectsRef,
    activeProjectRef,
    updateProject,
    toast,
    drift: componentDrift,
  });
  const dfdExternalFindings = useMemo(() => {
    const drift = componentDriftFindings(activeProject ?? {}, componentDrift.drift);
    const base = dfdData.componentDfdFindings;
    if (drift.length === 0) return base;
    return { errors: base?.errors ?? [], warnings: base?.warnings ?? [], infos: [...(base?.infos ?? []), ...drift] };
  }, [activeProject, componentDrift.drift, dfdData.componentDfdFindings]);

  // Overview, tab "Components" (user 2026-11-11): the imports with their drift status.
  const componentOverview = useMemo(
    () =>
      componentOverviewItems({
        components: activeProject?.components,
        risks: activeProject?.risks ?? null,
        dfd: activeProject?.dfd ?? null,
        threats: activeProject?.threats ?? null,
        assets: activeProject?.assets ?? null,
        attackTrees: activeProject?.attackTrees ?? null,
      }).map((item) => {
        const status = componentDrift.drift.get(item.importId);
        // the same condition as the DFD's "Update…" (updateActionOf on click)
        const imported = activeProject?.components?.imports.find((i) => i.id === item.importId);
        const target =
          imported && componentImportAvailable()
            ? updateTargetOf(imported, status, outdatedInstanceIds(activeProject ?? {}, imported.id).length > 0)
            : undefined;
        return {
          ...item,
          ...(status ? { drift: driftView(status, t) } : {}),
          ...(target ? { update: { refresh: target.refresh } } : {}),
          ...(status?.kind === "up_to_date" && status.otherBranch ? { followBranch: status.otherBranch.branch } : {}),
        };
      }),
    [
      activeProject?.components,
      activeProject?.risks,
      activeProject?.dfd,
      activeProject?.threats,
      activeProject?.assets,
      activeProject?.attackTrees,
      componentDrift.drift,
      t,
    ],
  );

  const { complianceStandards, matrixRequirements, complianceView } = useComplianceView(
    activeProject,
    activePhase,
  );

  // The regulation preset of the project's tags, read by several tabs.
  const presetId = regulationPresetFromTags(activeProject?.info?.tags ?? EMPTY_PROJECT_TAGS);
  const isoMode = presetId === "iso-21434";
  // Label vocabulary of the preset: under iso-21434 person-harm severities
  // show their ISO 26262 class (S0–S3, conformance plan 1H-S).
  const labelVocabulary: "default" | "iso-21434" = isoMode ? "iso-21434" : "default";

  // ── Threat reference extraction ───────────────────────────────────────────

  const extractThreatReferences = (
    threatData: ThreatData | null | undefined,
    strideMethod: StrideMethod,
  ): ThreatReference[] => {
    const refs = extractThreatReferencesOf(
      // Stored threats plus those of imported components (patch 14).
      activeProject ? withComponentThreats(threatData, activeProject) : threatData,
      strideMethod,
      activeProject?.assets?.assets,
      (activeProject?.dfd as any)?.elements,
    );
    // The component's intrinsic factor values for their risks (patch 16).
    return activeProject ? withComponentPrefill(refs, activeProject) : refs;
  };

  // The threat references the risk register is built from — read by the
  // Risks tab and by the register follow (item 40). A function, so they are
  // built only where needed (Risks tab render, a due follow).
  const buildRiskThreatRefs = () => {
    const tags = activeProject?.info?.tags ?? EMPTY_PROJECT_TAGS;
    return {
      perElementThreats: withEn50742Relevance(
        extractThreatReferences(activeProject?.threats, "per-element"),
      ),
      perInteractionThreats: withEn50742Relevance(
        extractThreatReferences(activeProject?.threats, "per-interaction"),
      ),
      // EN 50742 (review 2026-11-21): the relevance of an attack path
      // comes from its leaves' DFD refs, like the STRIDE threats'.
      perAttackPathThreats: withEn50742Relevance(
        buildAttackPathThreatReferences(
          activeProject?.attackTrees,
          // ISO 21434: a relevant path reaches the Risk tab without a
          // mitigation (risk is assessed before treatment is decided).
          !isoMode,
          // Controls are proposed only when their context fits the
          // project (mitigation catalog design D4).
          tags,
        ),
      ).map((ref): ThreatReference => ({
        ...ref,
        // Where the path's controls go, for the coverage badge
        // (closed-loop review CL-4).
        controlTargets: anchorTargets(ref.id),
      })).concat(
        // The attack paths of imported components (patch 17).
        activeProject ? componentAttackPathThreatReferences(activeProject, !isoMode, tags) : [],
      ),
      attackTreeLikelihoods: [
        ...buildAttackTreeLikelihoodReferences(
          activeProject?.attackTrees,
          activeProject?.risks?.configuration?.scale,
        ),
        ...(activeProject
          ? buildAttackTreeLikelihoodReferences(
              componentAttackTreeData(activeProject),
              activeProject.risks?.configuration?.scale,
            )
          : []),
      ],
    };
  };

  // The tabs' key: the project, and when it was opened (a reload, item 43).
  const viewKey = `${activeProject?.id}#${activeProject?.lastOpened ?? ""}`;

  // ── Risk register follow (item 40) ────────────────────────────────────────
  // A threat / DFD / asset change syncs the register in the same save; not at
  // opening, and deferred while the Risks tab (own working copy) is open.
  useRiskRegisterFollow({
    // a reload (item 43) is an opening: its values are the new baseline
    projectId: activeProject ? viewKey : undefined,
    sources: {
      threats: activeProject?.threats,
      dfd: activeProject?.dfd,
      assets: activeProject?.assets,
      hazards: activeProject?.hazards,
      attackTrees: activeProject?.attackTrees,
      components: activeProject?.components,
      tags: activeProject?.info?.tags,
    },
    risks: activeProject?.risks,
    input: () =>
      activeProject
        ? {
            ...buildRiskThreatRefs(),
            isoMode,
            dfd: dfdData.dfdReference,
            assetDataRef: assetData.assetDataRef,
            phaseStatus: activeProject.phaseStatus,
          }
        : null,
    suspended: activePhase === PhaseId.Risk,
    onFollow: (update) => void handlers.handleRisksUpdate(update),
  });

  // ── Reload from disk (0.21 item 43) ───────────────────────────────────────
  // "Discard changes" in the Audit tab restores the file to its commit; the
  // project is loaded again from it. Same id, so the tabs would keep their
  // working copies (the DFD editor its diagram, loaded once per mount): their
  // keys carry the time the project was opened (set by every open, never by
  // an edit), so they mount on the reloaded project in the same render.
  const reloadFromDisk =
    activeProject?.filePath && openProjectFile
      ? async () => {
          await openProjectFile(activeProject.filePath!);
          // opening sets the phase stored in the file — stay on the Audit tab
          setActivePhase(PhaseId.Audit);
        }
      : undefined;

  // ── Guard ─────────────────────────────────────────────────────────────────

  if (!activeProject?.info) return null;

  const generalTabData: GeneralTabData = {
    info: activeProject.info,
    settings: activeProject.settings,
    phaseStatus: activeProject.phaseStatus,
    sourceBindings: activeProject.sourceBindings,
    itemDefinition: activeProject.itemDefinition,
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <ThreatTextDisplayContext.Provider value={showThreatText}>
    <FurtherCausesContext.Provider value={showFurtherCauses}>
    <MatrixRequirementsContext.Provider value={matrixRequirements}>
      <PhaseTabs
        project={activeProject}
        activePhase={activePhase}
        onPhaseChange={handlePhaseChange}
        threatDrift={phase.threatDriftCounts}
        indicators={phase.indicators ?? undefined}
        auditHints={phase.auditHintLines}
        complianceAvailable={complianceStandards.length > 0}
      />

      <div className="flex-1 overflow-y-auto">
        {activePhase === PhaseId.General && (
          <GeneralTab
            key={viewKey}
            data={generalTabData}
            phases={PHASES}
            progressPhaseIds={getProgressPhaseIds(activeProject.info?.safetyRelevant ?? false, isoMode)}
            getStatusIcon={getPhaseStatusIcon}
            getStatusColor={getPhaseStatusColor}
            phaseIndicators={phase.indicators ?? undefined}
            onOpenPhase={handlePhaseChange}
            onUpdate={handlers.handleGeneralTabUpdate}
            ratingLossOf={(tags) => ratingLossOfTagChange(activeProject, tags)}
            projectId={activeProject.id}
            modelItems={overview.itemModelItems}
            assumptionUsage={overview.assumptionUsage}
            measureOptions={projectMeasures}
            methodology={overview.methodologySummary}
            verification={overview.verificationStatus}
            onOpenAuditTab={() => handlePhaseChange(PhaseId.Audit)}
            onOpenRiskTab={() => handlePhaseChange(PhaseId.Risk)}
            components={componentOverview}
            onShowComponentInDfd={(multiprocessTfId) => navigation.showElement(multiprocessTfId, COMPONENT_TAB)}
            {...(componentImportAvailable()
              ? { onCheckComponents: componentDrift.recheck, componentsChecking: componentDrift.checking }
              : {})}
            onUpdateComponent={(importId) => {
              const action = componentImport.updateActionOf(importId);
              if (action) navigation.runInDfd(action.runner);
            }}
            {...(componentImport.openComponentTara ? { onOpenComponent: componentImport.openComponentTara } : {})}
            renameComponentPrefixOf={(instanceId) => {
              const rename = componentImport.renamePrefixOf(instanceId);
              return { check: rename.check, onConfirm: (prefix) => navigation.runInDfd(rename.runnerFor(prefix)) };
            }}
            onFollowComponentBranch={(importId, branch) => {
              // the import follows the checked-out branch; the drift check runs again
              const components = activeProject.components;
              if (!components) return;
              void updateProject({
                id: activeProject.id,
                components: {
                  ...components,
                  imports: components.imports.map((i) => (i.id === importId ? { ...i, source: { ...i.source, branch } } : i)),
                },
              });
            }}
          />
        )}

        {activePhase === PhaseId.Hazard &&
          (activeProject.info?.safetyRelevant ?? false) && (
            <HazardsTab
              key={viewKey}
              project={{
                id: activeProject.id,
                name: activeProject.info?.name || "",
                hazards: activeProject.hazards ?? null,
                phaseStatus: activeProject.phaseStatus,
                assetDataRef: assetData.assetDataRef,
                lastModified: activeProject.info?.lastModified || "",
                labelVocabulary,
                barrierCandidates: assetData.barrierCandidates,
              }}
              onUpdate={handlers.handleHazardsUpdate}
              openRequest={navigation.hazardOpenRequest}
            />
          )}

        {/* DFDTab: always mounted within a project to prevent iframe reload
            on tab switch. The key={dfdTabProject.id} forces a full remount
            on project switch — ensuring draw.io loads the correct project's
            DFD and doesn't show stale data from a previous project.
            The outer div's display:none hides the tab without unmounting. */}
        {dfdData.dfdTabProject && (
          <div
            style={{
              display: activePhase === PhaseId.DFD ? "flex" : "none",
              flexDirection: "column",
              height: "100%",
            }}
          >
            <DFDTab
              key={`${dfdData.dfdTabProject.id}#${activeProject.lastOpened ?? ""}`}
              project={dfdData.dfdTabProject}
              complianceComponentId={activeProject.compliance?.componentId}
              onUpdate={handlers.handleDFDUpdate}
              assetUsage={handlers.assetUsageLookup}
              threatCountOf={handlers.threatCountLookup}
              onImportComponent={componentImport.runner}
              importedMultiprocessIds={dfdData.componentMultiprocessIds}
              externalFindings={dfdExternalFindings}
              componentInfoOf={componentImport.componentInfoOf}
              findingOwnerOf={findingOwnerOf}
              lockedBy={lockedBy}
              graphFocusRequest={navigation.graphFocusRequest}
              elementFocusRequest={navigation.elementFocusRequest}
              componentRunRequest={navigation.componentRunRequest}
              hazards={assetData.graphHazards}
              hazardLinking={activeProject.info?.safetyRelevant ? handlers.graphHazardLinking : undefined}
              assetRegistry={assetData.graphRegistry}
              labelVocabulary={labelVocabulary}
              assumptions={activeProject.itemDefinition?.assumptions}
              onCreateAssumption={handlers.handleCreateAssumption}
              assumptionsNeutral={!isoMode}
              onShowInTable={navigation.showInTable}
              onOpenHazard={activeProject.info?.safetyRelevant ? navigation.openHazard : undefined}
              controlInstances={controlInstances}
              securityDrifts={securityDrifts}
            />
          </div>
        )}

        {activePhase === PhaseId.Assets && (
          <AssetsTab
            key={viewKey}
            project={{
              id: activeProject.id,
              name: activeProject.info?.name || "",
              assets: activeProject.assets ?? null,
              phaseStatus: activeProject.phaseStatus,
              dfdAssets: dfdData.dfdAssets,
              dfdElements: dfdData.dfdElements,
              dfdConnections: dfdData.dfdConnections,
              dfdPreviewImage: activeProject.dfd?.thumbnail,
              dfdPreviewPages: dfdPreviewPagesOf(activeProject.dfd),
              dfdTableGroups: dfdData.tableGroups,
              lastModified: activeProject.info?.lastModified || "",
              damageScenarioMode: isoMode,
              mandatoryImpactCriteriaIds: getMandatoryAssetCriteriaIds(presetId),
              requiredImpactScale: getRequiredImpactScale(presetId),
              impactLabelVocabulary: labelVocabulary,
            }}
            onUpdate={handlers.makeAssetsUpdateHandler(activeProject.id)}
            onDeleteAsset={handlers.makeAssetDeleteHandler(activeProject.id)}
            tableHighlightRequest={navigation.tableHighlightRequest}
            onShowInGraph={navigation.showInGraph}
            assetUsage={handlers.assetUsageLookup}
            hazardLinks={assetData.hazardRef}
            threatLinks={assetData.threatGoalLinks}
            unitsOf={(id) => assetUnits.get(id) ?? 1}
            componentGoalsOf={(id) => componentGoals.get(id)}
          />
        )}

        {activePhase === PhaseId.Threats && dfdData.dfdContext && (
          <ThreatsTab
            // One instance per project (FX-8): its local threat tables never
            // carry over into the next project.
            key={viewKey}
            project={{
              id: activeProject.id,
              name: activeProject.info?.name || "",
              threats: activeProject.threats ?? null,
              phaseStatus: activeProject.phaseStatus,
              dfdXml: activeProject.dfd?.xml,
              dfdPageIds: activeProject.dfd?.pages?.map((p) => p.pageId),
              dfdParentLevelFlows: dfdData.parentLevelFlows,
              dfdTableGroups: dfdData.tableGroups,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              dfdElements: (activeProject.dfd?.elements || []) as any[],
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              dfdConnections: activeProject.dfd?.connections as any,
              dfdPreviewImage: activeProject.dfd?.thumbnail,
              dfdPreviewPages: dfdPreviewPagesOf(activeProject.dfd),
              assetIds: activeProject.assets?.assets?.map((a) => a.id),
              lastModified: activeProject.info?.lastModified || "",
              dfdGraph: dfdData.dfdGraphRef,
              assetDataRef: assetData.assetDataRef,
              dfd: dfdData.dfdReference,
              riskAttachments: assetData.riskAttachments,
              ...(en50742RelevantAnchorIds ? { en50742RelevantAnchorIds } : {}),
              excludedElementIds: dfdData.componentExcluded,
              importedThreatGroups: dfdData.componentThreatGroups,
              info: {
                tags: activeProject.info?.tags ?? EMPTY_PROJECT_TAGS,
                // the language of the threat texts (0.22 item 5a)
                ...(activeProject.info?.language ? { language: activeProject.info.language } : {}),
              },
            }}
            dfdContext={dfdData.dfdContext}
            onUpdate={handlers.handleThreatsUpdate}
            projectMitigationRefs={handlers.projectMitigationRefs}
            onOverrideImportedRelevance={componentImport.overrideRelevance}
          />
        )}

        {activePhase === PhaseId.Risk && (
          <RisksTab
            key={viewKey}
            project={{
              // Component findings about risks — the Risks tab's panel (manual test 2026-11-15).
              externalFindings: (dfdData.componentDfdFindings?.risks ?? []).map((f, index) => ({
                id: `component-${index}`,
                severity: f.severity,
                text: t(f.key, f.params),
                threatIds: f.threatIds,
                tab: f.tab,
              })),
              id: activeProject.id,
              name: activeProject.info?.name || "",
              risks: activeProject.risks ?? null,
              phaseStatus: activeProject.phaseStatus,
              // the same threat references as the register follow (item 40)
              ...buildRiskThreatRefs(),
              // EN 50742 A (patch 29): risks whose SRSL controls are open stay open in the progress
              ...(en50742SrslOpenRiskIds ? { en50742SrslOpenRiskIds } : {}),
              recommendedImpactAggregation: getRegulationPreset(presetId).impactAggregation,
              disabledStrideMethods: getDisabledThreatGenerators(presetId),
              isoMode,
              assetDataRef: assetData.assetDataRef,
              dfd: dfdData.dfdReference,
              // the risk dialog's DFD info of the threat's element / flow
              dfdGraph: dfdData.dfdGraphRef,
              dfdPreviewImage: activeProject.dfd?.thumbnail,
              dfdPreviewPages: dfdPreviewPagesOf(activeProject.dfd),
              dfdTableGroups: dfdData.tableGroups,
              integration: localIntegration
                ? {
                    connection: {
                      tool: localIntegration.connection?.tool ?? "jira",
                      status: localIntegration.connection?.status ?? "disconnected",
                      projectName: localIntegration.connection?.projectName,
                      issueTypes: localIntegration.connection?.issueTypes,
                      credentials: localIntegration.connection?.credentials as any,
                    },
                  }
                : null,
              cybersecurityConcept: activeProject.cybersecurityConcept,
              assumptions: activeProject.itemDefinition?.assumptions,
              lastModified: activeProject.info?.lastModified || "",
            }}
            ticketPort={ticketPort}
            onUpdate={handlers.handleRisksUpdate}
            onConceptChange={handlers.handleConceptChange}
            uncreditedResiduals={uncreditedMap}
            riskExtraSection={(risk) => {
              // The component's treatment of an imported risk (phase 3a, §7.4).
              const tr = componentTreatmentMap.get(risk.threatId);
              return tr ? (
                <ComponentTreatmentSection
                  view={{ ...tr, decided: machineDecided(risk) }}
                  // "Not effective here" (phase 3d-2b) — per instance, for every risk relying on the measure.
                  onOverride={(measureId, rationale) => componentImport.overrideMeasure(tr.instanceId, measureId, rationale)}
                />
              ) : null;
            }}
          />
        )}

        {/* AttackTreeTab always mounted — prevents resize listener accumulation */}
        <div
          style={{
            display: activePhase === PhaseId.AttackTree ? "flex" : "none",
            flexDirection: "column",
            height: "100%",
          }}
        >
          <AttackTreeTab
            key={viewKey}
            project={{
              id: activeProject.id,
              name: activeProject.info?.name || "",
              phaseStatus: activeProject.phaseStatus,
              isHighImpact: activeProject.info?.isHighImpact || false,
              isoMode,
              attackTrees: activeProject.attackTrees,
              assets: extractAssetReferences(activeProject),
              threats: extractThreatReferencesForAttackTree(activeProject),
              risks: extractRiskReferences(activeProject),
              dfdElements: extractDFDElementReferences(activeProject),
              mitigations: extractMitigationReferences(activeProject),
              dfdPreviewImage: activeProject.dfd?.thumbnail,
              dfdPreviewPages: dfdPreviewPagesOf(activeProject.dfd),
              lastModified: activeProject.info?.lastModified || "",
            }}
            onUpdate={handlers.handleAttackTreeUpdate}
            extraSection={
              isoMode && componentImport.attackPathGroups.length > 0 ? (
                <ComponentAttackPathsSection
                  groups={componentImport.attackPathGroups}
                  onSetWindow={componentImport.setPathWindow}
                />
              ) : undefined
            }
          />
        </div>

        {activePhase === PhaseId.Documentation && (
          <DocTab
            project={transformProjectToDocData(
              activeProject,
              i18n.language === "de" ? "de" : "en",
            )}
            projectIn={docProjectIn}
            onUpdate={handlers.handleDocUpdate}
          />
        )}

        {activePhase === PhaseId.Audit && (
          <AuditTab
            key={viewKey}
            project={{
              id: activeProject.id,
              name: activeProject.info?.name || "",
              filePath: activeProject.filePath,
              audit: localAudit,
              phaseStatus: activeProject.phaseStatus,
              info: activeProject.info,
              hazards: activeProject.hazards,
              dfd: activeProject.dfd,
              assets: activeProject.assets,
              threats: activeProject.threats,
              risks: activeProject.risks,
              attackTrees: activeProject.attackTrees,
              components: activeProject.components,
              itemDefinition: activeProject.itemDefinition,
              cybersecurityConcept: activeProject.cybersecurityConcept,
              verification: overview.verificationInput,
              lastModified: activeProject.info?.lastModified || "",
            }}
            onUpdate={handlers.auditHandlers.onUpdate}
            onVerificationsChange={handlers.auditHandlers.onVerificationsChange}
            onDirtyChange={handlers.auditHandlers.onDirtyChange}
            {...(reloadFromDisk ? { onReloadFromDisk: reloadFromDisk } : {})}
            migrateProjectFile={migrateCommitPair}
          />
        )}

        {activePhase === PhaseId.Compliance && complianceStandards.length > 0 && (
          complianceView ? (
            <ComplianceFrame
              standards={complianceStandards}
              evaluate={complianceView.evaluate}
              data={activeProject.compliance}
              componentOptions={complianceView.componentOptions}
              deviceProposal={complianceView.deviceProposal}
              nameOf={complianceView.nameOf}
              typeOf={complianceView.typeOf}
              en50742Scope={complianceView.en50742Scope}
              today={new Date().toISOString().slice(0, 10)}
              onChange={handlers.handleComplianceChange}
              concept={activeProject.cybersecurityConcept}
              onConceptChange={handlers.handleConceptChange}
              componentClaims={componentClaimsFor}
              onCiteComponentClaim={componentImport.citeClaim}
              onShowElement={navigation.showElement}
              mitigationSuggestions={(ids, openElementIds) =>
                suggestMitigations(
                  getAllMitigations(),
                  ids,
                  new Set(openElementIds.map(complianceView.typeOf).filter((type): type is string => !!type)),
                )
                  .map((m) => ({
                    id: m.id,
                    // Project mitigations carry their text; catalog ones are i18n keys.
                    text: (m as { text?: string }).text ?? t(`${m.id}.mitigation`, { ns: "mitigations", defaultValue: m.id }),
                  }))
              }
            />
          ) : (
            <div className="p-6 text-gray-600">
              {t("compliance.noModel", { defaultValue: "The requirement matrix needs a data flow diagram — model the system in the DFD tab first." })}
            </div>
          )
        )}

        {componentImport.dialog}

        {activePhase === PhaseId.Integration && (
          <IntegrationTab
            data={{ integration: localIntegration }}
            onUpdate={handlers.handleIntegrationUpdate}
          />
        )}
      </div>
    </MatrixRequirementsContext.Provider>
    </FurtherCausesContext.Provider>
    </ThreatTextDisplayContext.Provider>
  );
}
