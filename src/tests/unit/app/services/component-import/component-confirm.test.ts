// 0.22 item 35b: a component TARA remembered outside the projects opened
// (another repository, before 0.22) is "not confirmed" in the drift check —
// confirmed once with "Open component TARA" (the component picker grants it).
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkComponentDriftOnDisk,
  componentFileConfirmed,
  confirmComponentFile,
} from "app/services/component-import/component-source-electron";
import { rememberComponentPath } from "app/services/component-import/component-paths";
import { isRefusedPath } from "app/services/refused-path";
import type { ComponentImport } from "shared";

const REFUSED = { success: false, error: "refused: outside the projects you opened" };

afterEach(() => {
  delete (window as { electron?: unknown }).electron;
  delete (window as { git?: unknown }).git;
  localStorage.clear();
});

function stubMain(readText: (p: string) => unknown) {
  (window as { electron?: unknown }).electron = { file: { readText: vi.fn(async (p: string) => readText(p)), pickComponent: vi.fn() } };
  (window as { git?: unknown }).git = { rawInDir: vi.fn(async () => ({ success: true, data: { stdout: "", stderr: "", code: 1 } })) };
}

describe("component confirmation", () => {
  it("isRefusedPath: the main process's refusal only", () => {
    expect(isRefusedPath(REFUSED.error)).toBe(true);
    expect(isRefusedPath(new Error(REFUSED.error))).toBe(true);
    expect(isRefusedPath("refused: not a file TARAflow writes")).toBe(false);
    expect(isRefusedPath("ENOENT")).toBe(false);
    expect(isRefusedPath(undefined)).toBe(false);
  });

  it("componentFileConfirmed: false only for the refusal; a missing file is left to the read", async () => {
    stubMain(() => REFUSED);
    expect(await componentFileConfirmed("/other/c.tara.json")).toBe(false);
    stubMain(() => ({ success: true, data: null }));
    expect(await componentFileConfirmed("/repo/c.tara.json")).toBe(true);
    stubMain(() => ({ success: false, error: "EACCES" }));
    expect(await componentFileConfirmed("/repo/c.tara.json")).toBe(true);
  });

  it("the drift check of a refused remembered path: not_confirmed, no git call", async () => {
    stubMain(() => REFUSED);
    rememberComponentPath("comp-1", "/other/c.tara.json");
    const imported = { id: "i-1", componentId: "comp-1", contentHash: "h", source: { unpinned: "not_committed" } } as unknown as ComponentImport;
    expect(await checkComponentDriftOnDisk(imported, "/repo/m.tara.json")).toEqual({ kind: "unreachable", reason: "not_confirmed" });
    expect((window as unknown as { git: { rawInDir: ReturnType<typeof vi.fn> } }).git.rawInDir).not.toHaveBeenCalled();
  });

  it("confirmComponentFile starts the component picker at the remembered file", async () => {
    stubMain(() => null);
    const pick = (window as unknown as { electron: { file: { pickComponent: ReturnType<typeof vi.fn> } } }).electron.file.pickComponent;
    pick.mockResolvedValueOnce({ success: true, data: "/other/c.tara.json" });
    expect(await confirmComponentFile("Confirm", "/other/c.tara.json")).toBe("/other/c.tara.json");
    expect(pick).toHaveBeenCalledWith({ title: "Confirm", defaultPath: "/other/c.tara.json" });
    pick.mockResolvedValueOnce({ success: false, error: "canceled" });
    expect(await confirmComponentFile("Confirm", "/other/c.tara.json")).toBeUndefined();
  });
});
