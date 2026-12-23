// src/tests/unit/app/hooks/graph-hazard-linking.test.ts
//
// Safety-function barrier design step 2 (0.21): a barrier drawn in the asset
// graph is written by the app layer into the hazard data — through the Hazard
// tab's update path (phase status follows), idempotent, and removed again.

// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { usePinnedTabHandlers } from "app/hooks/workspace/use-pinned-tab-handlers";
import type { Project } from "app/models/project-types";

const hazards = {
  hazards: [{ id: "H1", label: "Crushing", combinationType: "ANY", source: "manual", systemRelevance: "in_scope" }],
  relations: [{ type: "contributes_to", from: "pl", to: "H1", relevance: "direct" }],
  lastModified: "2026-12-01T00:00:00.000Z",
};

const setup = (project: Project) => {
  const updateProject = vi.fn().mockResolvedValue(undefined);
  const { result } = renderHook(() =>
    usePinnedTabHandlers({
      projectId: project.id,
      activeProjectRef: { current: project },
      projectsRef: { current: [project] },
      updateProject,
      toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } as never,
      t: ((k: string) => k) as never,
    }),
  );
  return { linking: result.current.graphHazardLinking, updateProject };
};

describe("graphHazardLinking (barrier design step 2)", () => {
  it("adds the mitigates edge to the hazard data and updates the hazard phase", async () => {
    const project = { id: "p1", info: { name: "M" }, hazards, phaseStatus: {} } as unknown as Project;
    const { linking, updateProject } = setup(project);
    linking.addMitigates("sf", "H1");
    await vi.waitFor(() => expect(updateProject).toHaveBeenCalledTimes(1));
    const patch = updateProject.mock.calls[0]![0];
    expect(patch.id).toBe("p1");
    expect(patch.hazards.relations).toEqual([...hazards.relations, { type: "mitigates", from: "sf", to: "H1" }]);
    expect(Object.keys(patch.phaseStatus)).toHaveLength(1); // the Hazard phase, derived again
  });

  it("removes it again; other edges stay", async () => {
    const withBarrier = { ...hazards, relations: [...hazards.relations, { type: "mitigates", from: "sf", to: "H1" }] };
    const project = { id: "p1", info: { name: "M" }, hazards: withBarrier, phaseStatus: {} } as unknown as Project;
    const { linking, updateProject } = setup(project);
    linking.removeMitigates("sf", "H1");
    await vi.waitFor(() => expect(updateProject).toHaveBeenCalledTimes(1));
    expect(updateProject.mock.calls[0]![0].hazards.relations).toEqual(hazards.relations);
  });

  it("a project without hazard data: nothing is written", async () => {
    const project = { id: "p1", info: { name: "M" }, phaseStatus: {} } as unknown as Project;
    const { linking, updateProject } = setup(project);
    linking.addMitigates("sf", "H1");
    await new Promise((r) => setTimeout(r, 10));
    expect(updateProject).not.toHaveBeenCalled();
  });
});
