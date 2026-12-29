// ==================== REFUSED PATH ====================
// 0.22 item 35b (main-process-path-scope.md §2.4): the main process refuses a
// path outside the projects the user opened with an ordinary failure,
// "refused: outside the projects you opened". The app offers its file dialog
// then — a pick there grants the file (a moved project, a component of
// another repository remembered before 0.22).

const OUTSIDE = /^refused: outside the projects you opened/;

/** Is this failure (an error text or an Error) the main process's path refusal? */
export function isRefusedPath(error: unknown): boolean {
  const text = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return OUTSIDE.test(text);
}

/** The folder of a file path (either separator); undefined without one. */
export function folderOfPath(filePath: string): string | undefined {
  const i = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  return i > 0 ? filePath.slice(0, i) : undefined;
}
