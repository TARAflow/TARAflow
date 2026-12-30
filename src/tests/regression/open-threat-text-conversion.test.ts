// src/tests/regression/open-threat-text-conversion.test.ts
//
// 0.22 item 5a (threat-text-language.md §5): the threat texts are converted
// into the project language when a project is opened — after the migration,
// outside parseAndRepair — written right away (the Audit tab sees a tool
// change) and said in a notice; a project restored as open at start is
// converted in memory and says so too. The conversion itself is tested in
// threat-text-conversion.test.ts; here only the wiring. Mocks as in
// open-file-error-shown.test.ts.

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

const saveExistingProject = vi.hoisted(() => vi.fn());
vi.mock("app/hooks/use-project-persistence", () => ({
  useProjectPersistence: () => ({ saveExistingProject }),
}));

// The conversion: a project named "Old" is converted (language de, 3 rewritten); others stay.
vi.mock("app/services/threat-text-conversion", () => ({
  convertThreatTextLanguage: vi.fn((p: { info: { name: string } }) =>
    p.info.name === "Old"
      ? { project: { ...p, info: { ...p.info, language: "de" } }, language: "de", firstConversion: true, rewritten: 3, referenced: 3, unmatched: 0, risksUpdated: 3 }
      : { project: p, language: undefined, firstConversion: true, rewritten: 0, referenced: 0, unmatched: 0, risksUpdated: 0 },
  ),
  threatTextConversionNotice: vi.fn((r: { rewritten: number }, name: string) => (r.rewritten > 0 ? `converted ${name} ${r.rewritten}` : undefined)),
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

const project = (id: string, name: string, filePath: string, isOpen = true) =>
  ({
    id,
    info: { name, lastModified: "2020-01-01T00:00:00.000Z" },
    settings: { autoSave: false, strictMode: false, autoSaveInterval: 2 },
    phaseStatus: {},
    currentPhase: 0,
    isOpen,
    hasUnsavedChanges: false,
    filePath,
    dfd: null,
    assets: null,
    threats: null,
    risks: null,
    attackTrees: null,
    hazards: null,
  }) as unknown as Project;

describe("threat texts converted on open (0.22 item 5a)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    saveExistingProject.mockResolvedValue({ success: true });
  });

  it("a file opened: converted, written right away, the notice shown", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [] });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    (projectRepository.loadFromPath as any).mockResolvedValue({ success: true, data: project("p-1", "Old", "/work/old.tara.json") });
    await act(async () => {
      await result.current.handleOpenFromFile("/work/old.tara.json");
    });
    expect(saveExistingProject).toHaveBeenCalledTimes(1);
    expect(saveExistingProject.mock.calls[0]![0].info.language).toBe("de");
    expect(toast.info).toHaveBeenCalledWith("converted Old 3", 8000);
    expect(result.current.projects.find((p) => p.id === "p-1")!.info.language).toBe("de");
    expect(result.current.projects.find((p) => p.id === "p-1")!.hasUnsavedChanges).toBe(false);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("a read-only file (review of 3e1638a8): opens anyway, unsaved, says so — not as saved", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [] });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    saveExistingProject.mockResolvedValue({ success: false, error: "EACCES" });
    (projectRepository.loadFromPath as any).mockResolvedValue({ success: true, data: project("p-5", "Old", "/ro/old.tara.json") });
    await act(async () => {
      await result.current.handleOpenFromFile("/ro/old.tara.json");
    });
    const opened = result.current.projects.find((p) => p.id === "p-5")!;
    expect(opened.info.language).toBe("de");
    expect(opened.hasUnsavedChanges).toBe(true);
    expect(result.current.activeProjectId).toBe("p-5");
    expect(toast.error.mock.calls[0]![0]).toContain("EACCES");
    expect(toast.warning.mock.calls[0]![0]).toContain("messages.threatTextsNotSaved");
  });

  it("nothing to convert: no write, no notice", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({ success: true, data: [] });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    (projectRepository.loadFromPath as any).mockResolvedValue({ success: true, data: project("p-2", "Fine", "/work/fine.tara.json") });
    await act(async () => {
      await result.current.handleOpenFromFile("/work/fine.tara.json");
    });
    expect(saveExistingProject).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("restored as open at start: converted in memory, the notice shown; a closed project is left for its open", async () => {
    (projectService.getAllProjects as any).mockResolvedValue({
      success: true,
      data: [project("p-3", "Old", "/work/old.tara.json"), { ...project("p-4", "Old", "/work/closed.tara.json", false) }],
    });
    const { result } = renderHook(() => useProjectManager());
    await waitFor(() => expect(result.current.projects).toHaveLength(2));
    expect(result.current.projects.find((p) => p.id === "p-3")!.info.language).toBe("de");
    expect(result.current.projects.find((p) => p.id === "p-4")!.info.language).toBeUndefined();
    expect(toast.info).toHaveBeenCalledTimes(1);
    expect(saveExistingProject).not.toHaveBeenCalled();
  });
});
