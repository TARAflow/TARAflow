// ==================== ARGUMENTS OF THE STATEFUL GIT CALLS ====================
// 0.22 item 35a (main-process-path-scope.md §2.2): stage, commit, branch,
// remote and push take names and paths from the renderer. Each is checked
// here so it can never be read as an option, a pathspec with magic, a path
// outside the repository, or a remote helper (`ext::`). Pure.

/**
 * Why a repo-relative path may not be staged or committed; null when it may:
 * relative, inside the repository, no option, no pathspec magic, no control
 * character. Passed on as a literal pathspec (`:(literal)<path>`).
 */
export function relPathRefusal(relPath: unknown): string | null {
  if (typeof relPath !== "string" || relPath.length === 0) return "no path";
  if (/[\u0000-\u001f]/.test(relPath)) return "the path contains a control character";
  if (relPath.startsWith("-") || relPath.startsWith(":")) return "the path may not start with - or :";
  if (/^([a-zA-Z]:)?[\\/]/.test(relPath)) return "the path must be relative to the repository";
  if (relPath.split(/[\\/]/).includes("..")) return "the path must lie inside the repository";
  return null;
}

/** Literal pathspecs of checked paths, or the first refusal. */
export function literalPaths(relPaths: unknown): { paths: string[] } | { refused: string } {
  if (!Array.isArray(relPaths) || relPaths.length === 0) return { refused: "no paths" };
  const paths: string[] = [];
  for (const p of relPaths) {
    const refused = relPathRefusal(p);
    if (refused) return { refused: `${refused}: ${String(p)}` };
    paths.push(`:(literal)${p as string}`);
  }
  return { paths };
}

/**
 * Why a branch name may not be used; null when it may. The form of
 * `git check-ref-format --branch` for a plain name, and never an option.
 */
export function branchNameRefusal(name: unknown): string | null {
  if (typeof name !== "string" || name.length === 0) return "no branch name";
  if (name.startsWith("-")) return "a branch name may not start with -";
  if (name === "@" || name === "HEAD") return `"${name}" is not a branch name`;
  if (/[\u0000-\u0020\u007f~^:?*[\\]/.test(name)) return "the branch name contains a character git does not allow";
  if (name.includes("..") || name.includes("@{") || name.includes("//")) return "the branch name contains a sequence git does not allow";
  if (name.startsWith("/") || name.endsWith("/") || name.endsWith(".") || name.endsWith(".lock")) return "the branch name has a form git does not allow";
  if (name.split("/").some((part) => part.startsWith("."))) return "a part of the branch name may not start with .";
  return null;
}

/** Why a remote name may not be used; null when it may. */
export function remoteNameRefusal(name: unknown): string | null {
  if (typeof name !== "string" || name.length === 0) return "no remote name";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) return "a remote name is letters, digits, . _ - (not starting with - or .)";
  return null;
}

/**
 * Why a remote URL may not be added; null when it may: `https:`, `http:`,
 * `ssh:` or scp form (`user@host:path`). No option, no remote helper
 * (`ext::`, `fd::`, `<transport>::`), no `file:` URL, no local path — a local
 * or UNC path needs the confirmation of patch 18.
 */
export function remoteUrlRefusal(url: unknown): string | null {
  if (typeof url !== "string" || url.trim() === "") return "no remote URL";
  if (/[\u0000-\u001f\u007f]/.test(url)) return "the URL contains a control character";
  if (url.startsWith("-")) return "the URL may not start with -";
  if (url.includes("::")) return "remote helpers (<transport>::) are not allowed";
  if (/^file:/i.test(url)) return "file: URLs are not allowed";
  if (/^(https?|ssh):\/\/[^\s/]+/i.test(url)) return null;
  // scp form: [user@]host:path — host without a slash before the colon, not a drive letter
  if (/^[^\s/:@]+@[^\s/:]+:[^\s]/.test(url) || /^[A-Za-z0-9.-]{2,}:[^\s/\\]/.test(url)) return null;
  return "only https, http and ssh remotes can be added here";
}

/**
 * Why a remote URL the user confirmed in the main-process dialog may not be
 * added; null when it may (0.22 item 35a step 2b): everything
 * `remoteUrlRefusal` allows, and after the confirmation also an absolute
 * local or UNC path (a bare repository on a network drive). Still no option,
 * no remote helper, no `file:` URL.
 */
export function confirmedRemoteUrlRefusal(url: unknown): string | null {
  const plain = remoteUrlRefusal(url);
  if (plain === null) return null;
  if (typeof url !== "string") return plain;
  if (/[\u0000-\u001f\u007f]/.test(url) || url.startsWith("-") || url.includes("::") || /^file:/i.test(url)) return plain;
  if (/^\//.test(url) || /^[A-Za-z]:[\\/]/.test(url) || /^\\\\[^\\]+\\[^\\]+/.test(url)) return null;
  return "a remote is an https, http or ssh URL, or an absolute local or network path";
}
