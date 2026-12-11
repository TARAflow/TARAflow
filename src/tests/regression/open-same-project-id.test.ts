// src/tests/regression/open-same-project-id.test.ts
//
// 0.21 item 42 (0.20 manual test): a copied .tara.json has the id of the
// open original. Opening it replaced the original in the project list
// without a word. Now the user is asked first; cancel keeps the original.
// Mocks as in update-project-lost-update.test.ts (I/O of the manager).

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

vi.mock("shared", () => ({
  useToast: () => ({
    error: vi.fn(),
    warning: vi.fn(),
    success: vi.fn(),
  }),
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

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj-1",
    info: { name: "Original", lastModified: "2020-01-01T00:00:00.000Z" },
    settings: { autoSave: false, strictMode: false, autoSaveInterval: 2 },
    phaseStatus: {},
    currentPhase: 0,
    isOpen: true,
    hasUnsavedChanges: false,
    filePath: "/work/original.tara.json",
    dfd: null,
    assets: null,
    threats: null,
    risks: null,
    attackTrees: null,
    hazards: null,
    ...overrides,
  } as unknown as Project;
}

async function renderLoaded(initial: Project) {
  (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [initial] });
  const view = renderHook(() => useProjectManager());
  await waitFor(() => expect(view.result.current.isLoading).toBe(false));
  await waitFor(() => expect(view.result.current.projects).toHaveLength(1));
  return view;
}

const copy = (path: string) =>
  makeProject({ info: { name: "Copy", lastModified: "2021-01-01T00:00:00.000Z" } as any, filePath: path });

describe("opening a file with the id of an open project", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("asks first; cancel keeps the open project", async () => {
    const { result } = await renderLoaded(makeProject({ hasUnsavedChanges: true }));
    (projectRepository.loadFromPath as any).mockResolvedValue({ success: true, data: copy("/work/copy.tara.json") });
    const confirm = vi.fn(async () => false);
    await act(async () => {
      await result.current.handleOpenFromFile("/work/copy.tara.json", undefined, confirm);
    });
    expect(confirm).toHaveBeenCalledWith({
      openName: "Original",
      openPath: "/work/original.tara.json",
      newPath: "/work/copy.tara.json",
      unsaved: true,
    });
    expect(result.current.projects).toHaveLength(1);
    expect(result.current.projects[0]!.info.name).toBe("Original");
  });

  it("replaces the open project when confirmed (as before)", async () => {
    const { result } = await renderLoaded(makeProject());
    (projectRepository.loadFromPath as any).mockResolvedValue({ success: true, data: copy("/work/copy.tara.json") });
    const confirm = vi.fn(async () => true);
    await act(async () => {
      await result.current.handleOpenFromFile("/work/copy.tara.json", undefined, confirm);
    });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(result.current.projects).toHaveLength(1);
    expect(result.current.projects[0]!.info.name).toBe("Copy");
  });

  it("does not ask when the same file is opened again", async () => {
    const { result } = await renderLoaded(makeProject());
    (projectRepository.loadFromPath as any).mockResolvedValue({ success: true, data: copy("/work/original.tara.json") });
    const confirm = vi.fn(async () => false);
    await act(async () => {
      await result.current.handleOpenFromFile("/work/original.tara.json", undefined, confirm);
    });
    expect(confirm).not.toHaveBeenCalled();
    expect(result.current.projects[0]!.info.name).toBe("Copy");
  });

  it("does not ask for a file of another project", async () => {
    const { result } = await renderLoaded(makeProject());
    (projectRepository.loadFromPath as any).mockResolvedValue({
      success: true,
      data: makeProject({ id: "proj-2", filePath: "/work/other.tara.json" }),
    });
    const confirm = vi.fn(async () => false);
    await act(async () => {
      await result.current.handleOpenFromFile("/work/other.tara.json", undefined, confirm);
    });
    expect(confirm).not.toHaveBeenCalled();
    expect(result.current.projects).toHaveLength(2);
  });
});
