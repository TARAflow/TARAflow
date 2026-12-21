// features/hazards/components/hazard-tab.tsx
//
// Phase 1: Hazard identification (Bowtie). Orchestrator in the same shape as
// AssetsTab: a local working copy of HazardData, dirty tracking, a debounced
// auto-save that emits HazardUpdateResult, and toolbar + master list + Bowtie
// dialog + settings dialog wired to the tested services.
//
// Inline-created assets (Bowtie quick-capture) are buffered here and emitted in
// the update result's createdAssets; the app layer folds them into dfd.assets.
// Until the persist/sync round-trip completes, they are also merged into the
// `assets` passed to table/dialog so ids stay collision-free and names resolve.

import React, {
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useTranslation } from "react-i18next";
import { Alert, Box, Button } from "@mui/material";

import type {
  AssetReference,
  CreatedAsset,
  HazardItem,
  HazardItemId,
} from "shared";
import type { HazardProjectData, HazardUpdateResult } from "../models/hazard-tab-types";
import {
  createEmptyHazardData,
  DEFAULT_HAZARD_CONFIGURATION,
  type HazardConfiguration,
  type HazardData,
} from "../models/hazard-data-types";
import { hazardService } from "../services/hazard-service";
import { hazardValidator, type HazardValidation } from "../services/hazard-validator";
import { hazardFindingText } from "../services/hazard-findings";
import { recordProfileUse, saveProfile } from "../services/import-profile-store";
import { findMatchingProfile, trackProfileColumns } from "../services/import-profile-tracking";
import { applyReimport, planReimport, type ReimportPlan } from "../services/hazard-reimport";
import { HazardReimportDialog, type ReimportMode } from "./hazard-reimport-dialog";
import { proposeBarriersFromImport, type BarrierProposal } from "../services/barrier-import-proposals";
import { hazardRelationService } from "../services/hazard-relation-service";
import { BarrierProposalDialog, proposalKey } from "./barrier-proposal-dialog";

import { HazardToolbar } from "./hazard-toolbar";
import { HazardTable } from "./hazard-table";
import { HazardDialog } from "./hazard-dialog";
import { HazardConfigDialog } from "./hazard-config-dialog";
import { useHazardImport, type HazardImportOutcome } from "../hooks/use-hazard-import";
import { createAsset, FindingsPanel, type PanelFinding } from "shared";

import { HazardImportProfileDialog } from "./hazard-import-profile-dialog";
import type { ImportProfile } from "../models/import-profile-types";
import type { ImportProfileRequest } from "../hooks/use-hazard-import";

import { registerHazardImportAdapters } from "../services/register-hazard-adapters";

// ==================== PROPS ====================

export interface HazardTabProps {
  project: HazardProjectData;
  onUpdate: (updates: HazardUpdateResult) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  /** "Open in Hazard tab" from the asset graph: open this item's dialog. */
  openRequest?: { readonly hazardId: string } | null;
}

// ==================== COMPONENT ====================

/**
 * One tab instance per project. The tab keeps a local working copy of the
 * hazards with a debounced auto-save, and its re-sync from the project skips a
 * project without hazards (project.hazards === null): on a prop-only project
 * swap the outgoing project's hazards stayed in the tab and the next save wrote
 * them into the incoming project. Keying by project id makes a switch an
 * unmount/mount, so project identity never changes inside the view.
 */
export const HazardsTab: React.FC<HazardTabProps> = (props) => (
  <HazardsTabView key={props.project.id} {...props} />
);

const HazardsTabView: React.FC<HazardTabProps> = ({
  project,
  onUpdate,
  onDirtyChange,
  openRequest,
}) => {
  const { t } = useTranslation();

  registerHazardImportAdapters();

  // promise-bridged dialog request
  // HI-10: a re-import waiting for the analyst's choice in the preview.
  const [reimportRequest, setReimportRequest] = useState<{
    outcome: HazardImportOutcome;
    plan: ReimportPlan;
    defaultMode: ReimportMode;
  } | null>(null);

  const [profileRequest, setProfileRequest] = useState<{
    req: ImportProfileRequest;
    resolve: (p: ImportProfile | null) => void;
  } | null>(null);

  const requestImportProfile = useCallback(
    (req: ImportProfileRequest) =>
      new Promise<ImportProfile | null>((resolve) =>
        setProfileRequest({ req, resolve }),
      ),
    [],
  );

  // Assets created in the Bowtie but not yet folded back via persist + sync.
  const [pendingCreatedAssets, setPendingCreatedAssets] = useState<
    CreatedAsset[]
  >([]);

  const assets = useMemo<AssetReference[]>(
    () => [...(project.assetDataRef?.assets ?? []), ...pendingCreatedAssets],
    [project.assetDataRef, pendingCreatedAssets],
  );

  // mint a Human protection-target asset; dedup happens in the bridge
  const mintHumanAsset = useCallback(
    (name: string, existingIds: string[]) =>
      createAsset(existingIds, name, "human"),
    [],
  );

  // ── id factory + Human-target resolver ──────────────────────────────────────
  // Imported hazards get the same readable H-<n> ids as manually created ones.
  // Ids minted earlier in this session are remembered, so a batch import (all
  // items minted before the merge) never hands out the same id twice.
  const hazardIdsRef = useRef<readonly string[]>([]);
  const mintedHazardIdsRef = useRef<string[]>([]);
  const makeHazardItemId = useCallback((): HazardItemId => {
    const id = hazardService.generateNextHazardIdFromIds([
      ...hazardIdsRef.current,
      ...mintedHazardIdsRef.current,
    ]);
    mintedHazardIdsRef.current.push(id);
    return id;
  }, []);

  const { importHazards } = useHazardImport({
    makeHazardItemId,
    existingAssets: assets, // AssetReference[] hat id/name/assetGroup
    mintHumanAsset,
    requestImportProfile,
  });

  // ── State ────────────────────────────────────────────────────────────────
  const [hazardData, setHazardData] = useState<HazardData>(
    () => project.hazards ?? createEmptyHazardData(),
  );
  hazardIdsRef.current = hazardData.hazards.map((h) => h.id);

  // HI-10: a stored profile for the file the dialog is about to map, already
  // following the sheet's column changes.
  const recognizedProfile = useMemo(() => {
    if (!profileRequest) return null;
    const match = findMatchingProfile(
      hazardData.importProfiles,
      profileRequest.req.workbook,
      profileRequest.req.fileName,
    );
    if (!match) return null;
    const tracked = trackProfileColumns(match.profile, profileRequest.req.workbook);
    return { ...tracked, name: match.profile.name, reason: match.reason };
    // only when a request opens — not on every edit of the hazard data
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileRequest]);
  const [isDirty, setIsDirty] = useState(false);
  const [validation, setValidation] = useState<HazardValidation | null>(() =>
    project.hazards ? hazardValidator.validate(project.hazards, assets) : null,
  );

  // Dialog state
  const [showDialog, setShowDialog] = useState(false);
  const [editingHazardId, setEditingHazardId] = useState<HazardItemId | null>(
    null,
  );

  // "Open in Hazard tab" from the asset graph (asset graph design G9).
  useEffect(() => {
    if (!openRequest) return;
    const item = hazardData.hazards.find((h) => h.id === openRequest.hazardId);
    if (!item) return;
    setEditingHazardId(item.id);
    setShowDialog(true);
    // once per request, not on every edit of the hazard data
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest]);

  // Config dialog state
  const [showConfigDialog, setShowConfigDialog] = useState(false);
  const [tempConfig, setTempConfig] = useState<HazardConfiguration | null>(
    null,
  );

  // ── Effects ──────────────────────────────────────────────────────────────

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Re-sync from project when it changes upstream.
  useEffect(() => {
    if (project.hazards) {
      setHazardData(project.hazards);
      setValidation(hazardValidator.validate(project.hazards, assets));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.hazards]);

  // Once newly created assets have arrived in the synced project assets, drop
  // them from the pending buffer to avoid showing them twice.
  useEffect(() => {
    if (pendingCreatedAssets.length === 0) return;
    const synced = new Set(
      (project.assetDataRef?.assets ?? []).map((a) => a.id),
    );
    const stillPending = pendingCreatedAssets.filter((a) => !synced.has(a.id));
    if (stillPending.length !== pendingCreatedAssets.length) {
      setPendingCreatedAssets(stillPending);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.assetDataRef]);

  // Debounced auto-save.
  useEffect(() => {
    if (!isDirty) return;
    const timeoutId = setTimeout(() => {
      const stamped = hazardService.toUpdateResult(hazardData);
      const result: HazardUpdateResult = {
        hazards: stamped.hazards,
        lastModified: stamped.lastModified,
        createdAssets: pendingCreatedAssets.length
          ? pendingCreatedAssets
          : undefined,
      };
      setHazardData(result.hazards);
      setValidation(hazardValidator.validate(result.hazards, assets));
      setIsDirty(false);
      onUpdate(result);
    }, 1000);
    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDirty, hazardData, pendingCreatedAssets, onUpdate]);

  // ── Flush-on-unmount ───────────────────────────────────────────────────
  // A project switch unmounts this view (keyed by project id). A change still
  // inside the debounce window would be dropped with the cleared timer, so it
  // is saved here through the handler the app pinned to this view's project.
  // Refs, because the cleanup is registered once.
  const flushRef = useRef({ isDirty, hazardData, pendingCreatedAssets, onUpdate });
  flushRef.current = { isDirty, hazardData, pendingCreatedAssets, onUpdate };
  useEffect(
    () => () => {
      const pending = flushRef.current;
      if (!pending.isDirty) return;
      const stamped = hazardService.toUpdateResult(pending.hazardData);
      pending.onUpdate({
        hazards: stamped.hazards,
        lastModified: stamped.lastModified,
        createdAssets: pending.pendingCreatedAssets.length ? pending.pendingCreatedAssets : undefined,
      });
    },
    [],
  );

  const markDirty = useCallback(() => {
    setIsDirty((prev) => (prev ? prev : true));
  }, []);

  // ── Hazard handlers ────────────────────────────────────────────────────

  const handleAdd = useCallback(() => {
    setEditingHazardId(null);
    setShowDialog(true);
  }, []);

  const handleEdit = useCallback((hazard: HazardItem) => {
    setEditingHazardId(hazard.id);
    setShowDialog(true);
  }, []);

  const handleSaveHazard = useCallback(
    (data: HazardData, createdAssets: CreatedAsset[]) => {
      setHazardData(data);
      setValidation(hazardValidator.validate(data, assets));
      if (createdAssets.length) {
        setPendingCreatedAssets((prev) => [...prev, ...createdAssets]);
      }
      setShowDialog(false);
      setEditingHazardId(null);
      markDirty();
    },
    [assets, markDirty],
  );

  const handleCloseDialog = useCallback(() => {
    setShowDialog(false);
    setEditingHazardId(null);
  }, []);

  const handleDeleteHazard = useCallback(
    (id: HazardItemId) => {
      const refs = hazardService.getReferencingRelations(hazardData, id);
      if (refs.length > 0) {
        const ok = window.confirm(
          t("tabs.hazards.deleteConfirm", {
            count: refs.length,
            defaultValue: `This hazard has ${refs.length} linked edge(s). Delete anyway?`,
          }),
        );
        if (!ok) return;
      }
      const updated = hazardService.deleteHazard(hazardData, id);
      setHazardData(updated);
      setValidation(hazardValidator.validate(updated, assets));
      markDirty();
    },
    [hazardData, assets, markDirty, t],
  );

  const handleQuickAdd = useCallback(
    (label: string) => {
      const item = hazardService.createHazardItem(hazardData, {
        label,
        combinationType: hazardData.configuration?.defaultCombinationType,
      });
      const updated = hazardService.addHazard(hazardData, item);
      setHazardData(updated);
      setValidation(hazardValidator.validate(updated, assets));
      markDirty();
    },
    [hazardData, assets, markDirty],
  );

  // ── Config handlers ──────────────────────────────────────────────────────

  const handleOpenConfig = useCallback(() => {
    setTempConfig({
      ...(hazardData.configuration ?? DEFAULT_HAZARD_CONFIGURATION),
    });
    setShowConfigDialog(true);
  }, [hazardData.configuration]);

  const handleConfigChange = useCallback((config: HazardConfiguration) => {
    setTempConfig(config);
  }, []);

  const handleSaveConfig = useCallback(() => {
    if (!tempConfig) return;
    setHazardData((d) => ({ ...d, configuration: tempConfig }));
    setShowConfigDialog(false);
    setTempConfig(null);
    markDirty();
  }, [tempConfig, markDirty]);

  const handleCloseConfig = useCallback(() => {
    setTempConfig(null);
    setShowConfigDialog(false);
  }, []);

  /** Fold an import into the hazard data — appended, or reconciled (HI-10). */
  const finishImport = useCallback(
    (outcome: HazardImportOutcome, plan: ReimportPlan | null) => {
      if (outcome.createdAssets.length > 0) {
        setPendingCreatedAssets((prev) => [...prev, ...outcome.createdAssets]);
      }
      if (outcome.items.length === 0 && !outcome.profileUse && !plan) return;
      const now = new Date().toISOString();
      const base: HazardData = plan
        ? applyReimport(hazardData, outcome, plan, now)
        : {
            ...hazardData,
            hazards: [...hazardData.hazards, ...outcome.items],
            relations: [...hazardData.relations, ...outcome.relations],
          };
      const merged: HazardData = {
        ...base,
        // The profile goes with the project, with the file it read (HI-9).
        ...(outcome.profileUse
          ? {
              importProfiles: recordProfileUse(
                hazardData.importProfiles,
                outcome.profileUse.profile,
                outcome.profileUse.source,
                now,
              ),
            }
          : {}),
      };
      setHazardData(merged);
      setValidation(hazardValidator.validate(merged, assets));
      markDirty();
    },
    [hazardData, assets, markDirty],
  );

  const handleImport = useCallback(async () => {
    try {
      const outcome = await importHazards();
      if (outcome.cancelled) return;
      if (outcome.warnings.length > 0) {
        console.warn("Hazard import warnings:", outcome.warnings);
      }

      // HI-10: hazards of an earlier import with this profile → preview first.
      const use = outcome.profileUse;
      if (use) {
        const plan = planReimport(hazardData, outcome, use.profile.id, use.source.fileName);
        if (plan.changed.length + plan.unchanged.length + plan.removed.length > 0) {
          const stored = hazardData.importProfiles?.find((p) => p.id === use.profile.id);
          setReimportRequest({
            outcome,
            plan,
            defaultMode:
              stored?.source?.fileName?.toLowerCase() === use.source.fileName.toLowerCase()
                ? "update"
                : "additional",
          });
          return;
        }
      }
      finishImport(outcome, null);
    } catch (err) {
      console.error("Hazard import failed:", err);
    }
  }, [importHazards, hazardData, finishImport]);

  // ── Barrier proposals from the import (barrier design S7 (b), FR-S12) ─────
  // The imported "Safety function" cells matched against the function assets.
  // Shown as a notice while there is something to decide; "Not now" hides
  // this set until it changes (a new import, a new function asset) — for the
  // session, nothing is stored.
  const barrierProposals = useMemo(
    () => proposeBarriersFromImport(hazardData, project.barrierCandidates ?? []),
    [hazardData, project.barrierCandidates],
  );
  const barrierSignature = useMemo(
    () =>
      [
        ...barrierProposals.proposals.map(proposalKey),
        ...barrierProposals.unmatched.map((u) => `?${u.hazardId}|${u.token}`),
      ].join(","),
    [barrierProposals],
  );
  const [dismissedBarrierSignature, setDismissedBarrierSignature] = useState<string | null>(null);
  const [showBarrierDialog, setShowBarrierDialog] = useState(false);
  const showBarrierNotice = barrierSignature !== "" && barrierSignature !== dismissedBarrierSignature;

  const hazardName = useCallback(
    (id: string) => {
      const h = hazardData.hazards.find((x) => x.id === id);
      return h ? [h.externalRef?.trim() || h.id, h.label].filter(Boolean).join(" ") : id;
    },
    [hazardData.hazards],
  );
  const candidateName = useCallback(
    (id: string) => {
      const a = project.barrierCandidates?.find((x) => x.id === id);
      return a ? [a.displayId, a.name].filter(Boolean).join(" ") : id;
    },
    [project.barrierCandidates],
  );

  const handleConfirmBarriers = useCallback(
    (accepted: readonly BarrierProposal[]) => {
      // provenance "derived": proposed by the tool from the import, confirmed here
      const updated = accepted.reduce(
        (d, p) => hazardRelationService.addMitigates(d, { assetId: p.assetId, hazardId: p.hazardId, provenance: "derived" }),
        hazardData,
      );
      setShowBarrierDialog(false);
      setHazardData(updated);
      setValidation(hazardValidator.validate(updated, assets));
      markDirty();
    },
    [hazardData, assets, markDirty],
  );

  // ── Findings panel (FX-1) ─────────────────────────────────────────────────
  // The validation's findings in the UI language below the table; a click
  // opens the hazard in its dialog.
  const findingItems = useMemo<PanelFinding[]>(
    () =>
      (validation?.findings ?? []).map((f, i) => ({
        id: String(i),
        severity: f.severity,
        text: hazardFindingText(f, t),
        clickable: !!f.hazardId && hazardData.hazards.some((h) => h.id === f.hazardId),
      })),
    [validation, hazardData.hazards, t],
  );
  const handleOpenFinding = useCallback(
    (id: string) => {
      const hazardId = validation?.findings[Number(id)]?.hazardId;
      const item = hazardData.hazards.find((h) => h.id === hazardId);
      if (!item) return;
      setEditingHazardId(item.id);
      setShowDialog(true);
    },
    [validation, hazardData.hazards],
  );

  // ==================== RENDER ====================

  return (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <HazardToolbar
        isDirty={isDirty}
        validation={validation}
        hazardCount={hazardData.hazards.length}
        onAdd={handleAdd}
        onOpenConfig={handleOpenConfig}
        onImport={handleImport}
      />

      {showBarrierNotice && (
        <Alert
          severity="info"
          sx={{ mx: 2, mt: 1 }}
          data-testid="barrier-proposal-notice"
          action={
            <>
              <Button color="inherit" size="small" onClick={() => setShowBarrierDialog(true)} data-testid="barrier-proposal-review">
                {t("tabs.hazards.barrierProposals.review", { defaultValue: "Review" })}
              </Button>
              <Button color="inherit" size="small" onClick={() => setDismissedBarrierSignature(barrierSignature)}>
                {t("tabs.hazards.barrierProposals.cancel", { defaultValue: "Not now" })}
              </Button>
            </>
          }
        >
          {barrierProposals.proposals.length > 0
            ? t("tabs.hazards.barrierProposals.notice", {
                count: barrierProposals.proposals.length,
                defaultValue: "{{count}} barrier proposal(s) from the imported column “Safety function”.",
              })
            : t("tabs.hazards.barrierProposals.noticeUnmatched", {
                count: barrierProposals.unmatched.length,
                defaultValue: "{{count}} safety function(s) named in the import have no function asset yet.",
              })}
        </Alert>
      )}

      <Box sx={{ flexGrow: 1, overflow: "auto", p: 2, minHeight: 0 }}>
        <HazardTable
          data={hazardData}
          assets={assets}
          onEdit={handleEdit}
          onDelete={handleDeleteHazard}
          onQuickAdd={handleQuickAdd}
          labelVocabulary={project.labelVocabulary}
        />
      </Box>

      {/* Findings — below the table, like the Asset and DFD tabs */}
      <FindingsPanel
        findings={findingItems}
        onOpen={handleOpenFinding}
        testIdPrefix="hazard-notification"
        labels={{
          title: (count) => t("tabs.hazards.notifications.title", { count, defaultValue: "{{count}} finding(s)" }),
          open: t("tabs.hazards.notifications.open", { defaultValue: "Open the hazard where this is fixed" }),
          showInfos: t("tabs.hazards.notifications.showInfos", { defaultValue: "Show infos" }),
          hideInfos: t("tabs.hazards.notifications.hideInfos", { defaultValue: "Hide infos" }),
          onlyInfos: t("tabs.hazards.notifications.onlyInfos", {
            defaultValue: "No errors or warnings — infos are hidden.",
          }),
        }}
      />

      {showDialog && (
        <HazardDialog
          open={showDialog}
          data={hazardData}
          hazardId={editingHazardId}
          assets={assets}
          onSave={handleSaveHazard}
          onClose={handleCloseDialog}
          labelVocabulary={project.labelVocabulary}
        />
      )}

      {showBarrierDialog && (
        <BarrierProposalDialog
          open
          result={barrierProposals}
          hazardName={hazardName}
          assetName={candidateName}
          onConfirm={handleConfirmBarriers}
          onCancel={() => setShowBarrierDialog(false)}
        />
      )}

      {reimportRequest && (
        <HazardReimportDialog
          open
          plan={reimportRequest.plan}
          fileName={reimportRequest.outcome.profileUse?.source.fileName ?? ""}
          profileName={reimportRequest.outcome.profileUse?.profile.name ?? ""}
          defaultMode={reimportRequest.defaultMode}
          onConfirm={(mode) => {
            finishImport(reimportRequest.outcome, mode === "update" ? reimportRequest.plan : null);
            setReimportRequest(null);
          }}
          onCancel={() => setReimportRequest(null)}
        />
      )}

      {profileRequest && (
        <HazardImportProfileDialog
          open
          workbook={profileRequest.req.workbook}
          fileName={profileRequest.req.fileName}
          onConfirm={(p) => {
            profileRequest.resolve(p);
            setProfileRequest(null);
          }}
          onCancel={() => {
            profileRequest.resolve(null);
            setProfileRequest(null);
          }}
          savedProfiles={hazardData.importProfiles}
          recognized={recognizedProfile ?? undefined}
          onSaveProfile={(p) => {
            setHazardData((d) => ({ ...d, importProfiles: saveProfile(d.importProfiles, p) }));
            markDirty();
          }}
        />
      )}

      <HazardConfigDialog
        open={showConfigDialog}
        configuration={
          tempConfig ?? hazardData.configuration ?? DEFAULT_HAZARD_CONFIGURATION
        }
        onChange={handleConfigChange}
        onSave={handleSaveConfig}
        onClose={handleCloseConfig}
      />
    </Box>
  );
};;;;;;;;

export default HazardsTab;