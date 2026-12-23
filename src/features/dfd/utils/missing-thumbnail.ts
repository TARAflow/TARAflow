// ==================== MISSING THUMBNAIL ====================
// 0.21 item 41 (0.20 manual test): a file whose DFD has no image (the report
// shows no diagram) gets it rendered once the DFD tab is shown — however long
// after opening. Before, the wait for the hidden tab ended after 10 s and the
// image stayed missing until the next edit of the diagram.
//
// The flow of useDFDEditor's plugin-ready callback, testable without draw.io.

export interface MissingThumbnailDeps {
  /** The DFD still has no image (classic DFD; leveled pages have their own). */
  missing: () => boolean;
  /** Resolves true once the DFD can be exported faithfully; false = gave up. */
  waitUntilShown: () => Promise<boolean>;
  exportImage: () => Promise<string | null | undefined>;
  save: (image: string) => Promise<unknown>;
  /** The editor was unmounted (project closed / switched). */
  gone: () => boolean;
}

/** Renders and saves the missing DFD image; true when it was saved. */
export async function renderMissingThumbnail(deps: MissingThumbnailDeps): Promise<boolean> {
  if (!deps.missing()) return false;
  if (!(await deps.waitUntilShown())) return false;
  // An edit's autosave may have made the image while the tab was hidden.
  if (!deps.missing() || deps.gone()) return false;
  const image = await deps.exportImage();
  if (!image || deps.gone()) return false;
  return !!(await deps.save(image));
}
