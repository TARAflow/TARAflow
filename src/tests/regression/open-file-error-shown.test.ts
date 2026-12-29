// src/tests/regression/open-file-error-shown.test.ts
//
// Manual test 0.21, B3: a project file the asset sync could not take
// (`"assets": []`) did not open, and nothing said why — the error after the
// file was read ended in an unhandled rejection. Now it is caught and shown.
// Mocks as in open-same-project-id.test.ts (I/O of the manager).

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { Project } from "app/models/project-types";

// ==================== MOCKS ====================
// Only the exports use-project-manager.ts actually imports from each module.
// vi.mock paths use the "app/" alias (vitest.config.ts) so they resolve to
// the same absolute files regardless of relative imports inside the SUT.

vi.mock("app/services/project-service", () => ({
  projectService: {
    getAllProjects: vi.fn(),
  },
}));

vi.mock("app/services/project-repository", () => ({
  projectRepository: {
    loadAll: vi.fn(),
    loadById: vi.fn(),
    save: vi.fn(),
    loadFromPath: vi.fn(),
    createEmpty: vi.fn(),
    unregister: vi.fn(),
  },
}));

vi.mock("app/services/project-registry", () => ({
  projectRegistry: {
    migrateFromLegacyKey: vi.fn().mockResolvedValue(undefined),
    getAll: vi.fn().mockResolvedValue([]),
    upsert: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("app/services/storage-service", () => ({
  default: {
    getAllProjects: vi.fn(),
    getProject: vi.fn(),
    saveProject: vi.fn(),
    deleteProject: vi.fn(),
  },
}));

vi.mock("app/hooks/use-project-persistence", () => ({
  useProjectPersistence: () => ({
    saveExistingProject: vi.fn().mockResolvedValue({ success: true }),
  }),
}));

vi.mock("app/hooks/use-auto-save", () => ({
  useAutoSave: vi.fn(),
}));

vi.mock("app/hooks/use-project-file-download", () => ({
  useProjectFileDownload: () => ({ downloadProject: vi.fn() }),
}));

vi.mock("features/dfd", () => ({
  // The one graph entry point (leveled DFD Phase 2c).
  buildDfdGraph: vi.fn(),
}));

const toast = vi.hoisted(() => ({ error: vi.fn(), warning: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock("shared", () => ({
  useToast: () => toast,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => `${key} ${JSON.stringify(o ?? {})}` }),
}));

// commitAssetSync/commitHazardSafety are passthroughs here — their own
// correctness is covered by asset-sync-service.safety.test.ts and
// commit-hazard-safety.test.ts. Here we only need to observe HOW/WHEN
// use-project-manager calls them, not re-verify their internal logic.
vi.mock("app/utils/commit-asset-sync", () => ({
  commitAssetSync: vi.fn((_prev: unknown, next: unknown) => next),
}));

vi.mock("app/utils/build-asset-hazard-links", () => ({
  buildAssetHazardLinks: vi.fn(() => ({})),
}));

vi.mock("app/utils/commit-hazard-safety", () => ({
  // Must return the SAME assets reference to keep commitProjectSafety's
  // reference-guard a true no-op — returning a new object here would make
  // every updateProject call look like it changed assets.
  commitHazardSafety: vi.fn((assets: unknown) => assets),
}));

// ISO calculation stamps (conformance plan 0c) — passthrough like the other
// commit steps; covered by commit-calc-stamps.test.ts. The real module pulls
// in feature models that need the full "shared", which is mocked here.
vi.mock("app/utils/commit-calc-stamps", () => ({
  commitCalcStamps: vi.fn((_prev: unknown, next: unknown) => next),
}));

// ISO risk values 1–5 (conformance plan 3a) — passthrough, covered by
// commit-iso-risk-values.test.ts.
vi.mock("app/utils/commit-iso-risk-values", () => ({
  commitIsoRiskValues: vi.fn((_prev: unknown, next: unknown) => next),
}));

vi.mock("app/services/project-migration-open", () => ({
  settleMigrationOnOpen: vi.fn(async (project: unknown) => ({ status: "unchanged", project })),
}));

// ==================== IMPORTS (after mocks) ====================

import { useProjectManager } from "app/hooks/use-project-manager";
import { projectService } from "app/services/project-service";
import { projectRepository } from "app/services/project-repository";
import { commitAssetSync } from "app/utils/commit-asset-sync";

const project = (id: string, name: string, filePath: string) =>
  ({
    id,
    info: { name, lastModified: "2020-01-01T00:00:00.000Z" },
    settings: { autoSave: false, strictMode: false, autoSaveInterval: 2 },
    phaseStatus: {},
    currentPhase: 0,
    isOpen: true,
    hasUnsavedChanges: false,
    filePath,
    dfd: null,
    assets: null,
    threats: null,
    risks: null,
    attackTrees: null,
    hazards: null,
  }) as unknown as Project;

describe("opening a file that fails after it was read", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows why it did not open and keeps the open projects", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [project("p-1", "Open", "/work/open.tara.json")] });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.projects).toHaveLength(1));

    (projectRepository.loadFromPath as any).mockResolvedValue({ success: true, data: project("p-2", "Broken", "/work/broken.tara.json") });
    (commitAssetSync as any).mockImplementationOnce(() => {
      throw new TypeError("assetData.assets is not iterable");
    });
    await act(async () => {
      await expect(result.current.handleOpenFromFile("/work/broken.tara.json")).resolves.toBeUndefined();
    });

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error.mock.calls[0]![0]).toContain("messages.openFailed");
    expect(toast.error.mock.calls[0]![0]).toContain("assetData.assets is not iterable");
    expect(result.current.projects.map((p) => p.info.name)).toEqual(["Open"]);
    expect(result.current.activeProjectId).toBe("p-1");
  });

  it("a file that opens says so in the UI language", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [] });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    (projectRepository.loadFromPath as any).mockResolvedValue({ success: true, data: project("p-3", "Fine", "/work/fine.tara.json") });
    await act(async () => {
      await result.current.handleOpenFromFile("/work/fine.tara.json");
    });
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success.mock.calls.at(-1)![0]).toContain("messages.projectOpened");
    expect(result.current.activeProjectId).toBe("p-3");
  });
});

// 0.22 item 35b: a path outside the projects opened (a moved project, a recent
// entry the main process does not know) offers the open dialog; its pick is
// what opens.
describe("opening a file the main process refuses", () => {
  const REFUSED = { success: false, error: "refused: outside the projects you opened" };
  let openDialog: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.clearAllMocks();
    openDialog = vi.fn();
    (window as unknown as { electron: unknown }).electron = { file: { openDialog } };
  });

  it("offers the open dialog in the file's folder and opens the pick", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [] });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    (projectRepository.loadFromPath as any)
      .mockResolvedValueOnce(REFUSED)
      .mockResolvedValueOnce({ success: true, data: project("p-4", "Moved", "/new/moved.tara.json") });
    openDialog.mockResolvedValue({ success: true, data: "/new/moved.tara.json" });
    await act(async () => {
      await result.current.handleOpenFromFile("/old/place/moved.tara.json");
    });
    expect(toast.info.mock.calls[0]![0]).toContain("messages.chooseProjectFile");
    expect(openDialog).toHaveBeenCalledWith("/old/place");
    expect((projectRepository.loadFromPath as any).mock.calls.map((c: unknown[]) => c[0])).toEqual(["/old/place/moved.tara.json", "/new/moved.tara.json"]);
    expect(toast.error).not.toHaveBeenCalled();
    expect(result.current.activeProjectId).toBe("p-4");
  });

  it("a cancelled dialog opens nothing and shows no error", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [] });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    (projectRepository.loadFromPath as any).mockResolvedValueOnce(REFUSED);
    openDialog.mockResolvedValue({ success: false, error: "Open canceled" });
    await act(async () => {
      await result.current.handleOpenFromFile("/old/moved.tara.json");
    });
    expect(projectRepository.loadFromPath).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
    expect(result.current.activeProjectId).toBeNull();
  });

  it("another read failure is shown as before, without a dialog", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [] });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    (projectRepository.loadFromPath as any).mockResolvedValueOnce({ success: false, error: "ENOENT: no such file" });
    await act(async () => {
      await result.current.handleOpenFromFile("/work/gone.tara.json");
    });
    expect(openDialog).not.toHaveBeenCalled();
    expect(toast.error.mock.calls[0]![0]).toContain("messages.readFileFailed");
  });
});
