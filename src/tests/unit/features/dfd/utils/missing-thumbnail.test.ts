// src/tests/unit/features/dfd/utils/missing-thumbnail.test.ts
//
// 0.21 item 41 (0.20 manual test): a missing DFD image is rendered once the
// DFD tab is shown, however long after opening; not when an edit made it in
// the meantime, not after the editor is gone.

import { describe, expect, it, vi } from "vitest";
import { renderMissingThumbnail, type MissingThumbnailDeps } from "features/dfd/utils/missing-thumbnail";

function deps(patch: Partial<MissingThumbnailDeps> = {}) {
  const d = {
    missing: vi.fn(() => true),
    waitUntilShown: vi.fn(async () => true),
    exportImage: vi.fn(async () => "data:image/svg+xml;base64,AAA"),
    save: vi.fn(async () => ({ ok: true })),
    gone: vi.fn(() => false),
    ...patch,
  };
  return d;
}

describe("renderMissingThumbnail", () => {
  it("renders and saves the image once the DFD is shown", async () => {
    const d = deps();
    await expect(renderMissingThumbnail(d)).resolves.toBe(true);
    expect(d.save).toHaveBeenCalledWith("data:image/svg+xml;base64,AAA");
  });

  it("does not wait when the image exists", async () => {
    const d = deps({ missing: vi.fn(() => false) });
    await expect(renderMissingThumbnail(d)).resolves.toBe(false);
    expect(d.waitUntilShown).not.toHaveBeenCalled();
  });

  it("saves nothing when the DFD was never shown (project closed)", async () => {
    const d = deps({ waitUntilShown: vi.fn(async () => false) });
    await expect(renderMissingThumbnail(d)).resolves.toBe(false);
    expect(d.exportImage).not.toHaveBeenCalled();
  });

  it("saves nothing when an edit made the image while the tab was hidden", async () => {
    const missing = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    const d = deps({ missing });
    await expect(renderMissingThumbnail(d)).resolves.toBe(false);
    expect(d.exportImage).not.toHaveBeenCalled();
  });

  it("saves nothing when the editor is gone before or after the export", async () => {
    const before = deps({ gone: vi.fn(() => true) });
    await expect(renderMissingThumbnail(before)).resolves.toBe(false);
    expect(before.exportImage).not.toHaveBeenCalled();
    const after = deps({ gone: vi.fn().mockReturnValueOnce(false).mockReturnValue(true) });
    await expect(renderMissingThumbnail(after)).resolves.toBe(false);
    expect(after.exportImage).toHaveBeenCalled();
    expect(after.save).not.toHaveBeenCalled();
  });

  it("saves nothing for an empty export", async () => {
    const d = deps({ exportImage: vi.fn(async () => null) });
    await expect(renderMissingThumbnail(d)).resolves.toBe(false);
    expect(d.save).not.toHaveBeenCalled();
  });

  it("reports a save that did not happen", async () => {
    const d = deps({ save: vi.fn(async () => null) });
    await expect(renderMissingThumbnail(d)).resolves.toBe(false);
  });
});
