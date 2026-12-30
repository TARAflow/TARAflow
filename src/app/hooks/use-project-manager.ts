// ==================== USE PROJECT MANAGER ====================
// Single Responsibility: manage the full project list state and all
// project lifecycle operations.
//
// Renamed from use-projects.ts (Phase D). The old file had the right
// structure but was never wired into main-layout. This version is
// the authoritative state owner consumed by ProjectShell via Context.
//
// Key design decisions:
//   - projectsRef keeps a current copy of projects[] so callbacks
//     can read the latest state without closing over stale values.
//   - updateProject uses functional setProjects() — safe for concurrent
//     updates (DFD autosave + bidirectional asset sync firing together).
//   - syncProjectToStorage is the single write path for all saves.

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { Project, ProjectMetadata } from "../models/project-types";
import { projectService } from "../services/project-service";
import { projectRepository } from "../services/project-repository";
import {
  settleMigrationOnOpen,
  type ConfirmMigration,
} from "../services/project-migration-open";
import { sameIdConflict, type ConfirmSameId } from "../services/same-project-id";
import { convertThreatTextLanguage, threatTextConversionNotice } from "../services/threat-text-conversion";
import { folderOfPath, isRefusedPath } from "../services/refused-path";
import { projectRegistry } from "../services/project-registry";
import storageService from "../services/storage-service";
import { useProjectPersistence } from "./use-project-persistence";
import { useAutoSave } from "./use-auto-save";
import { useProjectFileDownload } from "./use-project-file-download";
import { useToast } from "shared";
import { commitAssetSync } from "../utils/commit-asset-sync";
import {
  commitProjectSafety,
  ensureProjectGraph as ensureProjectGraphPure,
  mergeProjectPatch,
} from "../services/project-commit";

// ==================== TYPES ====================

export interface UseProjectManagerReturn {
  // State
  projects: Project[];
  activeProjectId: string | null;
  activeProject: Project | undefined;
  openProjects: Project[];
  recentProjectsMetadata: ProjectMetadata[];
  isLoading: boolean;
  activePhase: number;

  // Setters needed by ProjectShell
  setActivePhase: (phase: number) => void;

  // Project operations
  updateProject: (patch: Partial<Project> & { id: string }) => Promise<void>;
  syncProjectToStorage: (project: Project) => Promise<boolean>;
  switchProject: (projectId: string) => void;
  saveProject: (projectId: string) => Promise<void>;
  closeProject: (projectId: string) => Promise<void>;
  deleteProject: (projectId: string) => Promise<boolean>;
  activateProject: (project: Project) => void;

  // File operations (used by ProjectShell dialogs)
  loadProjects: () => Promise<void>;
  loadRecentProjects: () => Promise<void>;
  handleOpenFromFile: (
    filePath: string,
    confirmMigration?: ConfirmMigration,
    confirmSameId?: ConfirmSameId,
  ) => Promise<void>;
  handleImportFile: (project: any) => Promise<void>;

  // Persistence (passed through to dialogs)
  persistence: ReturnType<typeof useProjectPersistence>;
  downloadProject: ReturnType<typeof useProjectFileDownload>["downloadProject"];
}

// ==================== HOOK ====================

export function useProjectManager(): UseProjectManagerReturn {
  const toast = useToast();
  const persistence = useProjectPersistence();
  const { downloadProject } = useProjectFileDownload();

  // ── Core state ────────────────────────────────────────────────────────────

  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [recentProjectsMetadata, setRecentProjectsMetadata] = useState<
    ProjectMetadata[]
  >([]);

  // ── Derived state ─────────────────────────────────────────────────────────

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId),
    [projects, activeProjectId],
  );

  const openProjects = useMemo(
    () => projects.filter((p) => p.isOpen),
    [projects],
  );

  // ── Stable ref — always current projects array ────────────────────────────
  // Callbacks that need the latest projects without closing over state
  // read from this ref instead.

  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  const activeProjectRef = useRef(activeProject);
  activeProjectRef.current = activeProject;

  // ── Graph helper ──────────────────────────────────────────────────────────

  const ensureProjectGraph = useCallback(
    (p: Project): Project => ensureProjectGraphPure(p),
    [],
  );

  // ── Storage sync ──────────────────────────────────────────────────────────

  // Stable ref to toast.error so syncProjectToStorage never needs to
  // be recreated when toast changes identity between renders.
  const toastRef = useRef(toast);
  toastRef.current = toast;
  // Same for the texts: a language switch must not recreate the callbacks.
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;

  const syncProjectToStorage = useCallback(
    async (project: Project): Promise<boolean> => {
      const result = await persistence.saveExistingProject(project);
      if (!result.success) {
        toastRef.current.error(tRef.current("messages.saveFailed", { error: result.error }));
        return false;
      }
      await projectRegistry.upsert(project);
      return true;
    },
    // persistence is stable (useProjectPersistence uses useCallback internally).
    // toastRef is a ref — never changes identity.
    [persistence],
  );

  // ── Core write channel ────────────────────────────────────────────────────
  // All feature tab handlers call this. Accepts a PARTIAL patch (not a full
  // Project) and merges it against the freshest state inside setProjects'
  // functional updater — this is the fix for a real lost-update race:
  //
  //   Previously, updateProject took a full Project object that each caller
  //   built by spreading their OWN snapshot (`{...activeProjectRef.current,
  //   someField: ...}`) and then REPLACED the project entry wholesale. If two
  //   callers fired close together (e.g. AssetsTab's 1s debounced save, and
  //   useBidirectionalAssetSync reacting to that very save), each built its
  //   full replacement from a snapshot that didn't yet see the other's
  //   change — whichever replacement landed last in setProjects won
  //   COMPLETELY, silently discarding the other caller's edit (e.g. a
  //   just-typed asset description).
  //
  //   Merging the patch onto `p` (the freshest entry from React's own state
  //   queue, not a caller-side ref) inside the functional updater removes
  //   the race: every top-level field NOT included in the patch is always
  //   taken from the latest known state, regardless of how many callers
  //   fire concurrently.
  //
  //   Residual scope note: this fixes races on TOP-LEVEL Project fields
  //   (assets, dfd, threats, ...). A caller that patches a NESTED object
  //   (e.g. `dfd: {...current.dfd, ...updates.dfd}`) can still build that
  //   sub-object from a stale `current.dfd` — the same class of race one
  //   level deeper. None of today's callers do this for `assets`, which is
  //   what mattered here; revisit with a deeper merge if a similar bug
  //   surfaces for a nested field.

  const updateProject = useCallback(
    async (patch: Partial<Project> & { id: string }): Promise<void> => {
      const now = new Date().toISOString();

      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== patch.id) return p;

          return mergeProjectPatch(p, patch, now);
        }),
      );

      // Autosave decision + content: recompute the merge from
      // projectsRef.current (kept current every render) rather than trying
      // to read a value out of the setProjects updater above — an earlier
      // version used flushSync for that, which React refuses to run when
      // called from inside a lifecycle context (confirmed in production:
      // "flushSync was called from inside a lifecycle method", triggered by
      // useBidirectionalAssetSync's effect firing on mount). This redundant
      // merge can, in the rare case of two truly simultaneous updateProject
      // calls, lag one render behind for THIS immediate extra disk-write —
      // the next autosave interval or manual save captures the latest state
      // regardless. The in-memory state set above stays as it is: after the
      // write only the saved flag changes (below), never the content.
      const latest = projectsRef.current.find((p) => p.id === patch.id);
      if (!latest) return;

      const mergedForAutoSave = mergeProjectPatch(latest, patch, now);

      if (mergedForAutoSave.settings?.autoSave) {
        const savedProject: Project = {
          ...mergedForAutoSave,
          hasUnsavedChanges: false,
        };
        const success = await syncProjectToStorage(savedProject);
        if (success) {
          // Only the saved flag — never the copy: a change that arrived
          // while the write ran (e.g. the DFD tab's commit after a component
          // import) would be replaced by the state from before it
          // (2026-11-14). Unsaved stays set when something changed since.
          setProjects((prev) =>
            prev.map((p) =>
              // the written copy's revision: built on a base one render
              // behind (two updates in one tick), it lacks a change that is
              // in memory — then the flag stays set (review 2026-11-14)
              p.id === patch.id && p.revision === savedProject.revision
                ? { ...p, hasUnsavedChanges: false }
                : p,
            ),
          );
        }
      }
    },
    // syncProjectToStorage is now stable (no toast in deps)
    [syncProjectToStorage],
  );

  // ── Auto-save ─────────────────────────────────────────────────────────────

  useAutoSave(
    activeProject ?? null,
    {
      enabled: activeProject?.settings?.autoSave ?? true,
      interval: activeProject?.settings?.autoSaveInterval ?? 2,
      // Stable callbacks via ref — prevent useAutoSave from re-running
      // its interval setup on every render when toast changes identity.
      // Written: only the saved flag, and only when the written state is
      // still the one in memory (same revision) — as updateProject does.
      onSuccess: useCallback((projectId: string, revision: number | undefined) => {
        setProjects((prev) =>
          prev.map((p) => (p.id === projectId && p.hasUnsavedChanges && p.revision === revision ? { ...p, hasUnsavedChanges: false } : p)),
        );
      }, []),
      onError: useCallback((_projectId: string, error: string) => {
        toastRef.current.error(tRef.current("messages.autoSaveFailed", { error }));
      }, []),
    },
    persistence,
  );

  // ── Load ──────────────────────────────────────────────────────────────────

  const loadRecentProjects = useCallback(async () => {
    await projectRegistry.migrateFromLegacyKey();
    const metadata = await projectRegistry.getAll();
    setRecentProjectsMetadata(metadata);
  }, []);

  const loadProjects = useCallback(async () => {
    setIsLoading(true);
    try {
      const result = await projectService.getAllProjects();

      if (result.success && result.data) {
        const validProjects = result.data.filter((p) => {
          const isValid = p && p.id && p.info && p.phaseStatus;
          if (!isValid) {
            console.warn(
              "[useProjectManager] Skipping invalid project:",
              p?.id ?? "unknown",
            );
          }
          return isValid;
        });

        // Phase 2 — backfill: repair pre-existing store drift (stale
        // linkedDFDElements, stranded hazard targets) on load. Idempotent: a
        // no-op for already-consistent projects. In-memory only; persists on the
        // next write.
        // A project that needs a migration is never restored as open: it is
        // only migrated in memory, and converting the file needs the user's
        // consent when it is opened (settleMigrationOnOpen).
        // The threat texts into the project language (0.22 item 5a,
        // threat-text-language.md §5) — in memory like the backfill, written
        // with the next save; the projects restored as open say so.
        const restoreNotices: string[] = [];
        const projectsWithGraph = validProjects
          .map((p: any) => {
            const { _migrated, _fromVersion, _originalText, ...plain } = p;
            return (_migrated ? { ...plain, isOpen: false } : plain) as Project;
          })
          .map((p) => {
            if (!p.isOpen) return p;
            const conversion = convertThreatTextLanguage(p);
            const notice = threatTextConversionNotice(conversion, p.info?.name ?? "", tRef.current);
            if (notice) restoreNotices.push(notice);
            return conversion.project;
          })
          .map(ensureProjectGraph)
          .map((p) => commitAssetSync(undefined, p))
          .map(commitProjectSafety);
        setProjects(projectsWithGraph);
        for (const notice of restoreNotices) toastRef.current.info(notice, 8000);

        const firstOpen = projectsWithGraph.find((p) => p.isOpen);
        if (firstOpen) {
          setActiveProjectId(firstOpen.id);
          setActivePhase(firstOpen.currentPhase ?? 0);
        }

        if (validProjects.length < result.data.length) {
          toastRef.current.warning(
            tRef.current("messages.invalidProjectsSkipped", { count: result.data.length - validProjects.length }),
          );
        }
      }

      await loadRecentProjects();
    } catch (error) {
      toastRef.current.error(tRef.current("messages.loadProjectsFailed", { error: String(error) }));
    } finally {
      setIsLoading(false);
    }
  }, [ensureProjectGraph, loadRecentProjects]);

  // Load on mount
  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  // ── Project navigation ────────────────────────────────────────────────────

  const switchProject = useCallback((projectId: string) => {
    const project = projectsRef.current.find((p) => p.id === projectId);
    if (!project?.isOpen) return;
    setActiveProjectId(projectId);
    setActivePhase(project.currentPhase ?? 0);
  }, []);

  const saveProject = useCallback(
    async (projectId: string): Promise<void> => {
      const project = projectsRef.current.find((p) => p.id === projectId);
      if (!project) return;

      const now = new Date().toISOString();
      const savedProject: Project = {
        ...project,
        hasUnsavedChanges: false,
        info: { ...project.info, lastModified: now },
      };

      const success = await syncProjectToStorage(savedProject);
      if (success) {
        // The saved copy only where nothing changed during the write — a
        // change meanwhile (e.g. the DFD tab saving on the same Ctrl+S)
        // stays, and the project stays unsaved (2026-11-14).
        setProjects((prev) =>
          prev.map((p) => (p.id === projectId && p === project ? savedProject : p)),
        );
        toastRef.current.success(tRef.current("messages.projectSaved", { name: project.info.name }));
      }
    },
    [syncProjectToStorage],
  );

  // ── Close ─────────────────────────────────────────────────────────────────
  // Single writer for "close a project": persists the current in-memory
  // content with isOpen:false AND hasUnsavedChanges:false in ONE write —
  // no separate pre-save step (see project-shell.tsx's confirmProjectClose,
  // which used to write twice: once to clear hasUnsavedChanges, once more
  // here to also set isOpen:false).
  //
  // Used by BOTH the manual close button/dialog AND handleProjectOpen's
  // auto-close-oldest-at-MAX_OPEN path. Previously auto-close had its own,
  // simpler inline duplicate that never touched activeProjectId at all —
  // if the oldest project being auto-closed happened to be the active one,
  // activeProjectId briefly kept pointing at a now-closed project (harmless
  // before only because the caller immediately overwrote it with the
  // newly-opened project's id). This unifies both paths onto one writer.
  const closeProject = useCallback(
    async (projectId: string): Promise<void> => {
      const project = projectsRef.current.find((p) => p.id === projectId);
      if (!project) return;

      const closedProject: Project = {
        ...project,
        isOpen: false,
        hasUnsavedChanges: false,
      };

      const success = await syncProjectToStorage(closedProject);
      if (!success) return;

      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? closedProject : p)),
      );

      if (activeProjectRef.current?.id === projectId) {
        const remaining = projectsRef.current.filter(
          (p) => p.isOpen && p.id !== projectId,
        );
        setActiveProjectId(remaining[0]?.id ?? null);
        setActivePhase(remaining[0]?.currentPhase ?? 0);
        persistence.clearCurrentFile();
      }
    },
    [persistence, syncProjectToStorage],
  );

  // ── Delete ────────────────────────────────────────────────────────────────
  // Same discipline as closeProject: reads from projectsRef (freshest
  // state) rather than closing over the `projects` render snapshot the way
  // project-shell's original confirmDeleteProject did. If the deleted
  // project was active, reassigns activeProjectId to the first remaining
  // OPEN project — identical selection rule to closeProject, computed from
  // the PRE-delete list filtered by id, matching the characterization
  // tests pinned before this refactor.
  //
  // Owns its own toast feedback (like saveProject/handleImportFile do),
  // unlike closeProject which stays silent and lets project-shell decide
  // when to toast (closeProject has no single "success" message — it's
  // used both for a user-visible close AND a background auto-close with a
  // different message). Delete only ever has one message, so it lives here.
  const deleteProject = useCallback(
    async (projectId: string): Promise<boolean> => {
      const project = projectsRef.current.find((p) => p.id === projectId);
      if (!project) return false;

      const result = await projectService.deleteProject(projectId);
      if (!result.success) {
        toastRef.current.error(tRef.current("messages.deleteFailed", { error: result.error }));
        return false;
      }

      setProjects((prev) => prev.filter((p) => p.id !== projectId));

      if (activeProjectRef.current?.id === projectId) {
        const remaining = projectsRef.current.filter(
          (p) => p.isOpen && p.id !== projectId,
        );
        setActiveProjectId(remaining[0]?.id ?? null);
        setActivePhase(remaining[0]?.currentPhase ?? 0);
      }

      toastRef.current.success(tRef.current("messages.projectDeleted", { name: project.info?.name }));
      return true;
    },
    [],
  );

  // ── Activate (open or create) ───────────────────────────────────────────
  // Shared tail for "put this project in the list and make it current" —
  // the pattern handleOpenFromFile already used internally (append-or-
  // replace, then activate). Used by project-shell for:
  //   - the normal (non-early-return, non-auto-close) branch of
  //     handleProjectOpen, where a freshly loaded project may or may not
  //     already be in the list;
  //   - NewProjectDialog.onCreate, where the project is always new (the
  //     append branch always runs, but the exists-check is harmless).
  // Does NOT own persistence — callers persist first (loadById + sync, or
  // saveNewProject) and pass in the already-saved project.
  const activateProject = useCallback((project: Project): void => {
    setProjects((prev) => {
      const exists = prev.find((p) => p.id === project.id);
      return exists
        ? prev.map((p) => (p.id === project.id ? project : p))
        : [...prev, project];
    });
    setActiveProjectId(project.id);
    setActivePhase(project.currentPhase ?? 0);
  }, []);

  // ── File open / import ────────────────────────────────────────────────────

  const openFromFile = useCallback(
    async (
      filePath: string,
      confirmMigration?: ConfirmMigration,
      confirmSameId?: ConfirmSameId,
    ): Promise<void> => {
      let result = await projectRepository.loadFromPath(filePath);

      // Outside the projects opened in this TARAflow (0.22 item 35b — moved,
      // or a recent entry the main process does not know): choose the file
      // once in the open dialog, which grants it.
      if (!result.success && isRefusedPath(result.error)) {
        toastRef.current.info(tRef.current("messages.chooseProjectFile"), 6000);
        const folder = folderOfPath(filePath);
        const picked = await window.electron?.file?.openDialog(folder);
        if (!picked?.success || !picked.data) return;
        filePath = picked.data;
        result = await projectRepository.loadFromPath(filePath);
      }

      if (!result.success || !result.data) {
        toastRef.current.error(tRef.current("messages.readFileFailed", { error: result.error }));
        return;
      }

      // 0.21 item 42: another file with the id of an open project would
      // replace it — ask first (before a conversion writes anything).
      const conflict = sameIdConflict(projectsRef.current, (result.data as { id?: string }).id, filePath);
      if (conflict && confirmSameId && !(await confirmSameId(conflict))) return;

      const settled = await settleMigrationOnOpen(
        result.data,
        (...args) => projectRepository.commitMigration(...args),
        confirmMigration,
      );
      if (settled.status === "cancelled") return;
      if (settled.status === "failed") {
        toastRef.current.error(tRef.current("messages.cannotConvertProject", { error: settled.error }));
        return;
      }
      // The threat texts into the project language (0.22 item 5a, §5): after
      // the migration, outside parseAndRepair; written right away so the
      // Audit tab sees it as a tool change.
      const conversion = convertThreatTextLanguage(settled.project);
      const rawProject = conversion.project;
      let project = commitProjectSafety(
        commitAssetSync(
          undefined,
          ensureProjectGraph({
            ...rawProject,
            isOpen: true,
            lastOpened: new Date().toISOString(),
            hasUnsavedChanges: false,
          }),
        ),
      );

      await projectRegistry.upsert(project);
      if (conversion.project !== settled.project) {
        const notice = threatTextConversionNotice(conversion, project.info.name, tRef.current);
        const saved = await persistence.saveExistingProject(project);
        if (!saved.success) {
          // A read-only file (review of 3e1638a8): open it anyway, unsaved —
          // the conversion is written when the file can be.
          project = { ...project, hasUnsavedChanges: true };
          toastRef.current.error(tRef.current("messages.saveFailed", { error: saved.error }));
          toastRef.current.warning(tRef.current("messages.threatTextsNotSaved"), 10000);
        }
        if (notice) toastRef.current.info(notice, 8000);
      }

      if (settled.status === "migrated") {
        toastRef.current.success(
          tRef.current("messages.projectConverted", { name: project.info.name, from: settled.fromVersion, backup: settled.backupPath }),
        );
      }

      setProjects((prev) => {
        const exists = prev.find((p) => p.id === project.id);
        return exists
          ? prev.map((p) => (p.id === project.id ? project : p))
          : [...prev, project];
      });
      setActiveProjectId(project.id);
      setActivePhase(project.currentPhase ?? 0);

      toastRef.current.success(tRef.current("messages.projectOpened", { name: project.info.name }));
      await loadRecentProjects();
    },
    [ensureProjectGraph, loadRecentProjects, persistence],
  );

  // Anything that fails after the file was read (a conversion, the asset or
  // safety commit, the registry) ended in an unhandled rejection: the project
  // did not open and nothing said why (manual test 0.21, B3 — a file with
  // `"assets": []`).
  const handleOpenFromFile = useCallback(
    async (
      filePath: string,
      confirmMigration?: ConfirmMigration,
      confirmSameId?: ConfirmSameId,
    ): Promise<void> => {
      try {
        await openFromFile(filePath, confirmMigration, confirmSameId);
      } catch (error) {
        console.error("[useProjectManager] Open failed:", error);
        toastRef.current.error(
          tRef.current("messages.openFailed", { error: error instanceof Error ? error.message : String(error) }),
        );
      }
    },
    [openFromFile],
  );

  const handleImportFile = useCallback(
    async (rawProject: any): Promise<void> => {
      try {
        if (!rawProject.id || !rawProject.info) {
          throw new Error("Invalid project structure");
        }

        const project = commitProjectSafety(
          commitAssetSync(
            undefined,
            ensureProjectGraph({
              ...rawProject,
              isOpen: true,
              lastOpened: new Date().toISOString(),
            }),
          ),
        );

        await persistence.saveExistingProject(project);
        await projectRegistry.upsert(project);

        setProjects((prev) => [...prev, project]);
        setActiveProjectId(project.id);
        setActivePhase(project.currentPhase || 0);

        await loadRecentProjects();
        toastRef.current.success(tRef.current("messages.projectImported", { name: project.info.name }));
      } catch (error: any) {
        toastRef.current.error(tRef.current("messages.importFailed", { error: error.message }));
      }
    },
    [ensureProjectGraph, loadRecentProjects, persistence],
  );

  // ── Return ────────────────────────────────────────────────────────────────

  return {
    projects,
    activeProjectId,
    activeProject,
    openProjects,
    recentProjectsMetadata,
    isLoading,
    activePhase,

    setActivePhase,

    updateProject,
    syncProjectToStorage,
    switchProject,
    saveProject,
    closeProject,
    deleteProject,
    activateProject,

    loadProjects,
    loadRecentProjects,
    handleOpenFromFile,
    handleImportFile,

    persistence,
    downloadProject,
  };
}