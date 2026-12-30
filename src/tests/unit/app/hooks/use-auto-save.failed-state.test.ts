// A write that failed (a read-only file — since 0.22 a 0.21 project opened
// read-only is unsaved after the threat text conversion) was tried again by
// the interval every two seconds, each time with an error (review of
// c130659a: 30 errors in 60 s). Now the failed state is not tried again and
// reported once; a new change or a manual save tries again.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { Project } from "app/models/project-types";
import { useAutoSave } from "app/hooks/use-auto-save";

const project = (name: string) => ({ id: "p", info: { name }, hasUnsavedChanges: true }) as unknown as Project;

describe("useAutoSave — a failed write is not tried again", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = (saveResults: { success: boolean; error?: string }[]) => {
    const save = vi.fn();
    for (const r of saveResults) save.mockResolvedValueOnce(r);
    save.mockResolvedValue({ success: false, error: "EACCES" });
    const onError = vi.fn();
    const onSuccess = vi.fn();
    const hook = renderHook(({ p }) => useAutoSave(p, { enabled: true, interval: 2, onError, onSuccess }, { saveExistingProject: save }), {
      initialProps: { p: project("A") },
    });
    return { save, onError, onSuccess, hook };
  };
  const tick = async (seconds: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(seconds * 1000);
    });
  };

  it("60 s on a read-only file: one write, one error", async () => {
    const { save, onError } = setup([]);
    await tick(60);
    expect(save).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("a new change tries again (once)", async () => {
    const { save, onError, hook } = setup([]);
    await tick(10);
    hook.rerender({ p: project("B") });
    await tick(10);
    expect(save).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("a manual save tries the same state again; when the file is writable again it is written", async () => {
    const { save, onSuccess, hook } = setup([{ success: false, error: "EACCES" }, { success: true }]);
    await tick(10);
    expect(save).toHaveBeenCalledTimes(1);
    let ok = false;
    await act(async () => {
      ok = await hook.result.current.saveNow();
    });
    expect(ok).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("a successful write is not repeated either (as before)", async () => {
    const { save } = setup([{ success: true }]);
    await tick(20);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
