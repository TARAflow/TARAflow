// src/tests/unit/features/audit/services/audit-discard.test.ts
//
// 0.21 item 43: restoring the project file to HEAD (this file only) and the
// lines the confirmation names.

import { describe, expect, it, vi } from "vitest";
import { discardLines, restoreProjectFile } from "features/audit/services/audit-discard";
import type { PhaseChanges } from "features/audit/models/audit-types";

describe("restoreProjectFile", () => {
  const ok = { success: true, data: { stdout: "", stderr: "", code: 0 } };

  it("restores the file through the restore channel, path relative to the repository", async () => {
    const restore = vi.fn(async () => ok);
    await expect(restoreProjectFile(restore, "C:\\repo", "C:\\repo\\tara\\m.tara.json")).resolves.toEqual({ ok: true });
    expect(restore).toHaveBeenCalledWith("C:\\repo", "tara/m.tara.json");
  });

  it("reports git's error and a refusal (exit code, stderr)", async () => {
    const failed = vi.fn(async () => ({ success: false, error: "pathspec did not match" }));
    await expect(restoreProjectFile(failed, "/r", "/r/m.tara.json")).resolves.toEqual({ ok: false, error: "pathspec did not match" });
    const silent = vi.fn(async () => ({ success: false }));
    await expect(restoreProjectFile(silent, "/r", "/r/m.tara.json")).resolves.toEqual({ ok: false, error: "git checkout failed" });
    // git ran and said no: the channel answers success with git's exit code
    const refused = vi.fn(async () => ({ success: true, data: { stdout: "", stderr: "refused: only a project file\n", code: 128 } }));
    await expect(restoreProjectFile(refused, "/r", "/r/m.tara.json")).resolves.toEqual({ ok: false, error: "refused: only a project file" });
  });

  it("reports a thrown error", async () => {
    const restore = vi.fn(async () => {
      throw new Error("git missing");
    });
    await expect(restoreProjectFile(restore, "/r", "/r/m.tara.json")).resolves.toEqual({ ok: false, error: "git missing" });
  });

  it("refuses the repository root itself", async () => {
    const restore = vi.fn();
    const res = await restoreProjectFile(restore, "/r", "/r");
    expect(res.ok).toBe(false);
    expect(restore).not.toHaveBeenCalled();
  });
});

describe("discardLines", () => {
  it("one group per phase with changes, lines like the commit body", () => {
    const changes = [
      {
        phase: "threats",
        phaseLabel: "Threats",
        changeCount: 2,
        changes: [
          { type: "modified", id: "uuid-1", name: "P1-S-1 (S)", internalId: true, description: "" },
          { type: "added", id: "DF-9", name: "pull debug commands", description: "" },
        ],
      },
      { phase: "risks", phaseLabel: "Risks", changeCount: 0, changes: [] },
      {
        phase: "assets",
        phaseLabel: "Assets",
        changeCount: 1,
        changes: [{ type: "deleted", id: "a1", name: "DA-001 Sensor", internalId: true, description: "" }],
      },
    ] as PhaseChanges[];
    expect(discardLines(changes)).toEqual([
      { phase: "Threats", lines: ["~ P1-S-1 (S)", "+ DF-9: pull debug commands"] },
      { phase: "Assets", lines: ["- DA-001 Sensor"] },
    ]);
  });
});
