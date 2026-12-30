// ==================== PROJECT SHELL ====================
// Single Responsibility: manage the project list, provide ProjectContext,
// render the sidebar and all project-level dialogs.
//
// What lives here:
//   - useProjectManager (all project state + operations)
//   - ProjectContext.Provider
//   - ProjectSidebar
//   - All project dialogs (New, Open, Import, Delete, Close, Unsaved)
//   - Project lifecycle: open, close, switch, delete, export
//
// What does NOT live here:
//   - Feature tab rendering (WorkspaceLayout)
//   - Tab-specific handlers (WorkspaceLayout)
//   - DFD / Asset / Threat data (feature tabs)

import React, { useState, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { threatTextLanguageOfUi } from "../../services/shown-threat-texts";
import { Toast, ToastContainer, useToast } from "shared";
import type { Project } from "../../models/project-types";
import { applyRegulationFromTags } from "app/services/regulation-preset-orchestrator";
import { commitLoadedProject } from "app/services/project-commit";

import { ProjectContext } from "../../contexts/project-context";
import { useProjectManager } from "../../hooks/use-project-manager";

import { ProjectSidebar } from "../project-sidebar";
import { WorkspaceLayout } from "./workspace-layout";
import { EmptyState } from "./empty-state-layout";

import {
  NewProjectDialog,
  NewProjectData,
} from "../dialogs/new-project-dialog";
import {
  ImportProjectDialog,
  ImportOptions,
  ImportResult,
} from "../dialogs/import-project-dialog";
import { DeleteProjectDialog } from "../dialogs/delete-project-dialog";
import { OpenProjectDialog } from "../dialogs/open-project-dialog";
import { UnsavedChangesDialog } from "../dialogs/unsaved-changes-dialog";
import { CloseProjectDialog } from "../dialogs/close-project-dialog";

import { projectService } from "../../services/project-service";
import { projectRegistry } from "../../services/project-registry";
import storageService from "../../services/storage-service";
import { projectRepository } from "../../services/project-repository";
import { isRefusedPath } from "../../services/refused-path";
import { convertThreatTextLanguage, threatTextConversionNotice } from "../../services/threat-text-conversion";
import {
  settleMigrationOnOpen,
  type MigrationPrompt,
} from "../../services/project-migration-open";
import { MigrateProjectDialog } from "../dialogs/migrate-project-dialog";
import { SameProjectIdDialog } from "../dialogs/same-project-id-dialog";
import type { SameIdPrompt } from "../../services/same-project-id";

// ==================== COMPONENT ====================


/** The folder of a file path (either separator). */
const folderOf = (filePath: string): string => {
  const i = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  return i > 0 ? filePath.slice(0, i) : filePath;
};
export const ProjectShell: React.FC = () => {
  const { t, i18n } = useTranslation();
  const toast = useToast();

  const manager = useProjectManager();

  const {
    projects,
    activeProject,
    activeProjectId,
    openProjects,
    recentProjectsMetadata,
    isLoading,
    activePhase,
    setActivePhase,
    updateProject,
    closeProject,
    deleteProject,
    activateProject,
    syncProjectToStorage,
    switchProject,
    saveProject,
    loadRecentProjects,
    handleOpenFromFile,
    handleImportFile,
    persistence,
    downloadProject,
  } = manager;

  // ── Dialog state ──────────────────────────────────────────────────────────

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showOpenDialog, setShowOpenDialog] = useState(false);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);

  // Conversion consent: settleMigrationOnOpen awaits this promise; the
  // dialog below resolves it.
  const [migrationRequest, setMigrationRequest] = useState<{
    prompt: MigrationPrompt;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const confirmMigration = useCallback(
    (prompt: MigrationPrompt) =>
      new Promise<boolean>((resolve) =>
        setMigrationRequest({ prompt, resolve }),
      ),
    [],
  );
  const answerMigration = useCallback(
    (ok: boolean) => {
      migrationRequest?.resolve(ok);
      setMigrationRequest(null);
    },
    [migrationRequest],
  );
  // 0.21 item 42: a file with the id of an open project — same pattern.
  const [sameIdRequest, setSameIdRequest] = useState<{
    prompt: SameIdPrompt;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const confirmSameId = useCallback(
    (prompt: SameIdPrompt) =>
      new Promise<boolean>((resolve) => setSameIdRequest({ prompt, resolve })),
    [],
  );
  const answerSameId = useCallback(
    (ok: boolean) => {
      sameIdRequest?.resolve(ok);
      setSameIdRequest(null);
    },
    [sameIdRequest],
  );
  const [showCloseDialog, setShowCloseDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<string | null>(null);
  const [pendingProjectId, setPendingProjectId] = useState<string | null>(null);
  const [projectToClose, setProjectToClose] = useState<string | null>(null);

  // ── Project switch with unsaved check ────────────────────────────────────

  const handleProjectSwitch = useCallback(
    (projectId: string) => {
      if (activeProject?.hasUnsavedChanges) {
        setPendingProjectId(projectId);
        setShowUnsavedDialog(true);
      } else {
        switchProject(projectId);
      }
    },
    [activeProject?.hasUnsavedChanges, switchProject],
  );

  const confirmProjectSwitch = useCallback(
    async (save: boolean) => {
      if (save && activeProject) {
        await saveProject(activeProject.id);
      }
      if (pendingProjectId) {
        // NOTE: switchProject no-ops if the target isn't isOpen (a guard
        // the old inline version didn't have). Every pendingProjectId here
        // comes from handleProjectSwitch, which is only ever invoked with
        // ids from the currently-open sidebar list — so this is stricter
        // in theory, not in observed practice. Flagging in case a future
        // caller of handleProjectSwitch passes a closed project's id.
        switchProject(pendingProjectId);
      }
      setShowUnsavedDialog(false);
      setPendingProjectId(null);
    },
    [activeProject, pendingProjectId, saveProject, switchProject],
  );

  // ── Project open (from recent list) ──────────────────────────────────────

  const handleProjectOpen = useCallback(
    async (projectId: string) => {
      const existing = projects.find((p) => p.id === projectId);
      if (existing?.isOpen) {
        switchProject(projectId);
        return;
      }

      const loadResult = await projectRepository.loadById(projectId);
      // outside the projects opened (0.22 item 35b): the file open offers the dialog
      if (!loadResult.success && isRefusedPath(loadResult.error)) {
        const filePath = await projectRegistry.getFilePath(projectId);
        if (filePath) {
          await handleOpenFromFile(filePath, confirmMigration, confirmSameId);
          return;
        }
      }
      if (!loadResult.success || !loadResult.data) {
        toast.error(
          t("messages.cannotOpenProject", {
            error: loadResult.error,
            defaultValue: "Cannot open project: {{error}}",
          }),
        );
        return;
      }

      try {
        const now = new Date().toISOString();
        // Backup + write the conversion BEFORE syncProjectToStorage below
        // overwrites the file with the current schema.
        const settled = await settleMigrationOnOpen(
          loadResult.data,
          (...args) => projectRepository.commitMigration(...args),
          confirmMigration,
        );
        if (settled.status === "cancelled") return;
        if (settled.status === "failed") {
          toast.error(
            t("messages.cannotConvertProject", {
              error: settled.error,
              defaultValue: "Cannot convert project: {{error}}",
            }),
          );
          return;
        }
        // The threat texts into the project language (0.22 item 5a, §5):
        // after the migration, outside parseAndRepair; written below with
        // syncProjectToStorage, so the Audit tab sees it as a tool change.
        const conversion = convertThreatTextLanguage(settled.project);
        const rawLoaded = conversion.project;
        const conversionNotice = threatTextConversionNotice(conversion, rawLoaded.info?.name ?? "", t);

        // Same load-side commit as every other open path (file open, import,
        // restore on start): graph, asset mirror re-derived from the store
        // (incl. the asset links), safety. Without it the DFD tab mounted on
        // the on-disk DFD whose asset mirror is empty; its persistence kept
        // that snapshot as the base for the first edit (same lastModified as
        // the derived one), and the first asset change was dropped (B11).
        const fullProject = commitLoadedProject({
          ...rawLoaded,
          isOpen: true,
          lastOpened: now,
          hasUnsavedChanges: false,
        });

        if (settled.status === "migrated") {
          toast.success(
            t("messages.projectConverted", {
              name: fullProject.info.name,
              from: settled.fromVersion,
              backup: settled.backupPath,
              defaultValue:
                'Project "{{name}}" was converted from schema v{{from}}. Backup: {{backup}}',
            }),
          );
        }

        // Auto-close oldest if at limit
        const MAX_OPEN = 10;
        if (openProjects.length >= MAX_OPEN) {
          const oldest = [...openProjects].sort(
            (a, b) =>
              new Date(a.lastOpened || a.info?.lastModified || 0).getTime() -
              new Date(b.lastOpened || b.info?.lastModified || 0).getTime(),
          )[0];

          if (oldest) {
            await closeProject(oldest.id);
            toast.warning(
              t("messages.autoClosed", {
                name: oldest.info?.name,
                defaultValue: 'Auto-closed "{{name}}"',
              }),
            );
          }
        }

        // syncProjectToStorage already toasts on failure internally (see
        // use-project-manager.ts) — gate activation on its result so a
        // failed write doesn't leave the UI showing an "opened" project
        // that never actually landed on disk. Matches the discipline
        // closeProject/deleteProject/saveProject already follow; this was
        // the one inconsistent holdout (see
        // project-shell.lifecycle-characterization.test.tsx, "Gap #3").
        // Reconcile the regulation preset on open: exclusive-mode presets
        // (ISO 21434) mandate their full SFOP impact-factor set, so a project
        // saved before a factor became mandatory (or that drifted) gets it
        // enabled here. Idempotent — returns the same project when nothing
        // changes, so already-correct projects incur no extra write.
        const { project: reconciled } = applyRegulationFromTags(
          fullProject,
          fullProject.info.windowOfOpportunity,
        );

        const success = await syncProjectToStorage(reconciled);
        if (!success) {
          // Only the conversion needed the write (an unchanged file is not
          // written): a read-only 0.21 file still opens, unsaved, and says
          // so (review of 3e1638a8). Any other failed write stays a refusal.
          if (conversion.project === settled.project) return;
          activateProject({ ...reconciled, hasUnsavedChanges: true });
          toast.warning(
            t("messages.threatTextsNotSaved", {
              defaultValue: "The threat text conversion could not be saved — the project is open with unsaved changes",
            }),
            10000,
          );
          if (conversionNotice) toast.info(conversionNotice, 8000);
          return;
        }
        activateProject(reconciled);
        if (conversionNotice) toast.info(conversionNotice, 8000);
      } catch (error: any) {
        toast.error(
          t("messages.openFailed", {
            error: error.message,
            defaultValue: "Failed to open project: {{error}}",
          }),
        );
      }
    },
    [
      activateProject,
      closeProject,
      confirmMigration,
      confirmSameId,
      handleOpenFromFile,
      openProjects,
      projects,
      switchProject,
      syncProjectToStorage,
      t,
      toast,
    ],
  );

  // ── Project close ─────────────────────────────────────────────────────────

  const closeProjectAndRefresh = useCallback(
    async (projectId: string) => {
      await closeProject(projectId);
      await loadRecentProjects();
    },
    [closeProject, loadRecentProjects],
  );

  const handleProjectClose = useCallback(
    (projectId: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project) return;

      if (project.hasUnsavedChanges) {
        setProjectToClose(projectId);
        setShowCloseDialog(true);
      } else {
        void closeProjectAndRefresh(projectId);
      }
    },
    [closeProjectAndRefresh, projects],
  );

  const confirmProjectClose = useCallback(
    async (save: boolean) => {
      if (!projectToClose) return;
      // closeProject persists hasUnsavedChanges:false in its own single
      // write now — nothing left to save separately here.
      if (save) {
        const project = projects.find((p) => p.id === projectToClose);
        toast.success(
          t("messages.projectSaved", {
            name: project?.info?.name,
            defaultValue: 'Project "{{name}}" saved',
          }),
        );
      }
      await closeProjectAndRefresh(projectToClose);
      setShowCloseDialog(false);
      setProjectToClose(null);
    },
    [closeProjectAndRefresh, projectToClose, projects, toast, t],
  );

  // ── Delete ────────────────────────────────────────────────────────────────

  const handleDeleteRequest = useCallback((projectId: string) => {
    setProjectToDelete(projectId);
    setShowDeleteDialog(true);
  }, []);

  const confirmDeleteProject = useCallback(async () => {
    if (!projectToDelete) return;
    await deleteProject(projectToDelete);
    setShowDeleteDialog(false);
    setProjectToDelete(null);
  }, [deleteProject, projectToDelete]);

  // ── Export ────────────────────────────────────────────────────────────────

  const handleExportProject = useCallback(
    (projectId: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project) {
        toast.warning(
          t("messages.projectNotFound", { defaultValue: "Project not found" }),
        );
        return;
      }
      try {
        storageService.exportProjectAsJSON(project);
        toast.success(
          t("messages.projectExported", {
            name: project.info?.name,
            defaultValue: 'Project "{{name}}" exported',
          }),
        );
      } catch (error) {
        toast.error(
          t("messages.exportFailed", {
            error: String(error),
            defaultValue: "Export failed: {{error}}",
          }),
        );
      }
    },
    [projects, toast, t],
  );

  // ── Context value ─────────────────────────────────────────────────────────
  // Memoized so WorkspaceLayout and other consumers only re-render when
  // values they actually use change — not on every ProjectShell render.

  const contextValue = React.useMemo(
    () => ({
      projects,
      activeProject,
      activeProjectId,
      openProjects,
      recentProjectsMetadata,
      isLoading,
      activePhase,
      setActivePhase,
      updateProject,
      switchProject: handleProjectSwitch,
      saveProject,
      openProjectFile: (filePath: string) => handleOpenFromFile(filePath, confirmMigration, confirmSameId),
    }),
    [
      projects,
      activeProject,
      activeProjectId,
      openProjects,
      recentProjectsMetadata,
      isLoading,
      activePhase,
      setActivePhase,
      updateProject,
      handleProjectSwitch,
      saveProject,
      handleOpenFromFile,
      confirmMigration,
      confirmSameId,
    ],
  );

  // ── Loading screen ────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50">
        <div className="text-gray-500">
          {t("messages.loadingProjects", { defaultValue: "Loading projects..." })}
        </div>
      </div>
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <ProjectContext.Provider value={contextValue}>
      <div className="flex h-screen bg-gray-50">
        <style>
          {`
            @keyframes slide-in {
              from { transform: translateX(100%); opacity: 0; }
              to { transform: translateX(0); opacity: 1; }
            }
            .animate-slide-in {
              animation: slide-in 0.3s ease-out;
            }
          `}
        </style>

        <ToastContainer toasts={toast.toasts} onRemove={toast.removeToast} />

        <ProjectSidebar
          projects={projects}
          activeProjectId={activeProjectId}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onProjectSelect={handleProjectSwitch}
          onProjectClose={handleProjectClose}
          onProjectOpen={handleProjectOpen}
          onProjectDelete={handleDeleteRequest}
          onProjectExport={handleExportProject}
          onProjectSave={saveProject}
          onNewProject={() => setShowNewDialog(true)}
          onImportProject={() => setShowImportDialog(true)}
          onOpenDialog={() => setShowOpenDialog(true)}
        />

        <div className="flex-1 flex flex-col overflow-hidden">
          {activeProject ? (
            <WorkspaceLayout />
          ) : (
            <EmptyState onOpenProject={() => setShowOpenDialog(true)} />
          )}
        </div>

        {/* ── Dialogs ──────────────────────────────────────────────────── */}

        {showOpenDialog && (
          <OpenProjectDialog
            recentProjects={recentProjectsMetadata}
            onOpen={handleProjectOpen}
            onOpenFile={(path: string) =>
              handleOpenFromFile(path, confirmMigration, confirmSameId)
            }
            onImportFile={
              persistence.mode === "localStorage" ? handleImportFile : undefined
            }
            // the dialog starts in the open project's folder, else at home
            {...(activeProject?.filePath ? { defaultDir: folderOf(activeProject.filePath) } : {})}
            onClose={() => setShowOpenDialog(false)}
          />
        )}

        {migrationRequest && (
          <MigrateProjectDialog
            prompt={migrationRequest.prompt}
            onConfirm={() => answerMigration(true)}
            onCancel={() => answerMigration(false)}
          />
        )}

        {sameIdRequest && (
          <SameProjectIdDialog
            prompt={sameIdRequest.prompt}
            onConfirm={() => answerSameId(true)}
            onCancel={() => answerSameId(false)}
          />
        )}

        {showUnsavedDialog && activeProject && (
          <UnsavedChangesDialog
            projectName={activeProject.info?.name || ""}
            onSave={() => confirmProjectSwitch(true)}
            onDiscard={() => confirmProjectSwitch(false)}
            onCancel={() => setShowUnsavedDialog(false)}
          />
        )}

        {showCloseDialog && projectToClose && (
          <CloseProjectDialog
            projectName={
              projects.find((p) => p.id === projectToClose)?.info?.name || ""
            }
            onSave={() => confirmProjectClose(true)}
            onDiscard={() => confirmProjectClose(false)}
            onCancel={() => setShowCloseDialog(false)}
          />
        )}

        {showDeleteDialog && projectToDelete && (
          <DeleteProjectDialog
            itemName={
              projects.find((p) => p.id === projectToDelete)?.info?.name || ""
            }
            itemType="project"
            onConfirm={confirmDeleteProject}
            onCancel={() => {
              setShowDeleteDialog(false);
              setProjectToDelete(null);
            }}
          />
        )}

        {showNewDialog && (
          <NewProjectDialog
            onCreate={async (data: NewProjectData) => {
              const result = projectService.createProject({
                name: data.name,
                description: data.description,
                version: data.version,
                responsible: data.responsible,
              });

              if (!result.success || !result.data) {
                toast.error(
                  t("messages.createFailed", {
                    error: result.error,
                    defaultValue: "Failed to create project: {{error}}",
                  }),
                );
                setShowNewDialog(false);
                return;
              }

              const projectWithTags: Project = {
                ...result.data,
                info: {
                  ...result.data.info,
                  tags: data.tags,
                  // 0.22 item 5b: catalogue threat texts in the UI language
                  language: threatTextLanguageOfUi(i18n.language),
                  safetyRelevant: data.safetyRelevant ?? false,
                  // Set in the dialog when the EN 50742-A tag is chosen;
                  // otherwise stays undefined (as for a fresh ProjectInfo).
                  ...(data.windowOfOpportunity
                    ? { windowOfOpportunity: data.windowOfOpportunity }
                    : {}),
                },
              };

              const saveResult =
                await persistence.saveNewProject(projectWithTags);

              if (!saveResult.success) {
                if (saveResult.error !== "Save canceled") {
                  toast.error(
                    t("messages.saveFailed", {
                      error: saveResult.error,
                      defaultValue: "Failed to save: {{error}}",
                    }),
                  );
                  setShowNewDialog(false);
                }
                return;
              }

              const savedProject: Project = {
                ...projectWithTags,
                filePath: saveResult.data?.filePath ?? projectWithTags.filePath,
              };

              await projectRegistry.upsert(savedProject);

              activateProject(savedProject);
              setShowNewDialog(false);
              toast.success(
                t("messages.projectCreated", {
                  name: savedProject.info.name,
                  defaultValue: 'Project "{{name}}" created!',
                }),
              );
            }}
            onClose={() => setShowNewDialog(false)}
          />
        )}

        {showImportDialog && (
          <ImportProjectDialog
            onImport={async (
              file: File,
              _options: ImportOptions,
            ): Promise<ImportResult> => {
              const result = await projectService.importProjectAsCopy(file);
              if (result.success && result.data) {
                // Route through the SAME pipeline handleOpenFromFile and
                // direct-file imports use — ensureProjectGraph,
                // commitAssetSync, commitProjectSafety — which
                // importProjectAsCopy alone never applied (see
                // import-path-parity.test.ts). handleImportFile also owns
                // persistence (saveExistingProject + registry upsert) and
                // its own success toast now, so this handler no longer
                // duplicates either.
                const { id, info } = result.data;
                await handleImportFile(result.data);
                return {
                  success: true,
                  projectId: id,
                  projectName: info?.name || "",
                };
              } else {
                toast.error(
                  t("messages.importFailed", {
                    error: result.error,
                    defaultValue: "Import failed: {{error}}",
                  }),
                );
                return {
                  success: false,
                  errors: [
                    result.error ||
                      t("messages.unknownError", { defaultValue: "Unknown error" }),
                  ],
                };
              }
            }}
            onClose={() => setShowImportDialog(false)}
          />
        )}

        {persistence.mode === "file-system-access" &&
          persistence.hasFileReference && (
            <div className="fixed bottom-4 left-4 px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700 flex items-center gap-2">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              {t("messages.linkedToLocalFile", {
                defaultValue: "Linked to local file — auto-save enabled",
              })}
            </div>
          )}
      </div>
    </ProjectContext.Provider>
  );
};
