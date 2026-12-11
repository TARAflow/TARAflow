// ==================== SAME PROJECT ID ====================
// 0.21 item 42 (0.20 manual test): the app knows a project by the id in its
// file. Opening a copied .tara.json (same id, other path) replaced the open
// original in the project list, and the values kept locally per id (tracker
// status, audit settings) are shared by both files. Before that happens the
// user is told and can cancel.
//
// "Open as a copy with a new id" is not offered: the id is also the
// componentId machines import a component by (roadmap, noted for 0.22).

import type { Project } from "../models/project-types";

export interface SameIdPrompt {
  /** Name and file of the open project that would be replaced. */
  openName: string;
  openPath: string;
  /** The file being opened. */
  newPath: string;
  /** The open project has changes not saved yet — they would be lost. */
  unsaved: boolean;
}

/** Path for comparison: one separator; case-insensitive (Windows, macOS). */
function samePath(a: string, b: string): boolean {
  const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return norm(a) === norm(b);
}

/**
 * The open project another file with the same id would replace, or `null`:
 * no open project with that id, or it is the same file (opened again).
 */
export function sameIdConflict(
  projects: readonly Pick<Project, "id" | "isOpen" | "filePath" | "info" | "hasUnsavedChanges">[],
  loadedId: string | undefined,
  newPath: string,
): SameIdPrompt | null {
  if (!loadedId) return null;
  const open = projects.find((p) => p.isOpen && p.id === loadedId);
  if (!open?.filePath || samePath(open.filePath, newPath)) return null;
  return {
    openName: open.info?.name || open.id,
    openPath: open.filePath,
    newPath,
    unsaved: !!open.hasUnsavedChanges,
  };
}

export type ConfirmSameId = (prompt: SameIdPrompt) => Promise<boolean>;
