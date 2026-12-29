// ==================== PATH GRANTS — WHAT THE RENDERER MAY NAME ====================
// 0.22 item 35a (doc/design/InProgress/Security/main-process-path-scope.md):
// the main process decides which paths the renderer may name. A project file
// is granted when the user chose it in a dialog the main process showed (open,
// save, a component); the repository of a granted file is derived here
// (`git rev-parse --show-toplevel`), never taken from the renderer. git runs
// only in a granted file's directory or inside the repository of one.
//
// Pure: the store, the file system and git are injected (tests without
// Electron); path-grants-main.ts wires the real ones.

import path from "node:path";

export interface PathGrantsDeps {
  /** The persisted store (path-grants.json); null when it does not exist. */
  readStore(): Promise<string | null>;
  writeStore(text: string): Promise<void>;
  /** Move a damaged store aside (path-grants.damaged.json). */
  setAsideStore(): Promise<void>;
  /** The renderer's recent list (recent-projects.json), parsed; null when absent. Read once, on upgrade. */
  readRecent(): Promise<unknown>;
  /** The real path (symlinks resolved); throws when it does not exist. */
  realpath(p: string): Promise<string>;
  isFile(p: string): Promise<boolean>;
  /** `git rev-parse --show-toplevel` in `dir`; null when it is no repository. */
  toplevel(dir: string): Promise<string | null>;
  platform: NodeJS.Platform;
}

export const OUTSIDE_GRANTS = "outside the projects you opened";

const STORE_VERSION = 1;
const PROJECT_FILE = /\.tara\.json$/i;

export class PathGrants {
  private readonly p: typeof path.posix;
  /** Comparison key → real path. */
  private files = new Map<string, string>();
  /** Directory key → repository root (real path) or null — per session; cleared after git init. */
  private roots = new Map<string, string | null>();
  private loading: Promise<void> | null = null;

  constructor(private readonly deps: PathGrantsDeps) {
    this.p = deps.platform === "win32" ? path.win32 : path.posix;
  }

  /** Windows and macOS compare paths without case. */
  private key(real: string): string {
    const n = this.p.normalize(real).replace(/[\\/]+$/, "") || real;
    return this.deps.platform === "win32" || this.deps.platform === "darwin" ? n.toLowerCase() : n;
  }

  private ready(): Promise<void> {
    if (!this.loading) this.loading = this.load();
    return this.loading;
  }

  private async load(): Promise<void> {
    const text = await this.deps.readStore().catch(() => null);
    if (text !== null) {
      const files = parseStore(text);
      if (files) {
        for (const f of files) this.files.set(this.key(f), f);
        return;
      }
      // damaged: set aside, start empty — and never import again, or a path
      // planted in the renderer's recent list would come in through a broken store
      await this.deps.setAsideStore().catch(() => undefined);
      await this.save();
      return;
    }
    // first start with grants (upgrade): the recent list once — existing
    // project files only (trust on first use)
    for (const candidate of recentPaths(await this.deps.readRecent().catch(() => null))) {
      if (!PROJECT_FILE.test(candidate) || !this.p.isAbsolute(candidate)) continue;
      try {
        if (!(await this.deps.isFile(candidate))) continue;
        const real = await this.deps.realpath(candidate);
        this.files.set(this.key(real), real);
      } catch {
        // gone — not granted
      }
    }
    await this.save();
  }

  private async save(): Promise<void> {
    const text = JSON.stringify({ version: STORE_VERSION, files: [...this.files.values()].sort() }, null, 2);
    await this.deps.writeStore(text).catch(() => undefined);
  }

  /**
   * The real path of `p`; for a file that does not exist yet (the first
   * save) the real directory with the name appended. Null when neither
   * resolves or `p` is not an absolute path.
   */
  async resolve(p: unknown): Promise<string | null> {
    if (typeof p !== "string" || p === "" || /[\0]/.test(p) || !this.p.isAbsolute(p)) return null;
    try {
      return await this.deps.realpath(p);
    } catch {
      try {
        return this.p.join(await this.deps.realpath(this.p.dirname(p)), this.p.basename(p));
      } catch {
        return null;
      }
    }
  }

  /** The user chose `p` in a dialog of the main process. */
  async grant(p: unknown): Promise<void> {
    await this.ready();
    const real = await this.resolve(p);
    if (!real) return;
    this.files.set(this.key(real), real);
    await this.save();
  }

  /** The renderer may drop a grant (remove from recent), never add one. */
  async forget(p: unknown): Promise<void> {
    await this.ready();
    const real = await this.resolve(p);
    if (!real || !this.files.delete(this.key(real))) return;
    await this.save();
  }

  /** The real path of a granted file, or null. */
  async granted(p: unknown): Promise<string | null> {
    await this.ready();
    const real = await this.resolve(p);
    return real && this.files.has(this.key(real)) ? real : null;
  }

  /** The repository root of a directory (real path), cached for the session. */
  private async rootOf(dir: string): Promise<string | null> {
    const k = this.key(dir);
    if (this.roots.has(k)) return this.roots.get(k) ?? null;
    let root: string | null = null;
    try {
      const top = await this.deps.toplevel(dir);
      root = top ? await this.deps.realpath(top) : null;
    } catch {
      root = null;
    }
    this.roots.set(k, root);
    return root;
  }

  /** A repository was created or removed (git init): derive the roots again. */
  forgetRoots(): void {
    this.roots.clear();
  }

  /** The repository of a granted file — derived here; null when it is not granted or in no repository. */
  async repositoryOf(file: unknown): Promise<{ file: string; root: string | null } | null> {
    const real = await this.granted(file);
    if (!real) return null;
    return { file: real, root: await this.rootOf(this.p.dirname(real)) };
  }

  private inside(child: string, parent: string): boolean {
    const rel = this.p.relative(this.key(parent), this.key(child));
    return rel === "" || (!rel.startsWith("..") && !this.p.isAbsolute(rel));
  }

  /**
   * Why git may not run in `dir`; null when it may: `dir` is a granted file's
   * directory or lies inside the repository of a granted file (after `..` and
   * symlinks are resolved).
   */
  async dirRefusal(dir: unknown): Promise<string | null> {
    await this.ready();
    if (typeof dir !== "string" || dir === "") return OUTSIDE_GRANTS;
    let real: string;
    try {
      real = await this.deps.realpath(dir);
    } catch {
      return OUTSIDE_GRANTS;
    }
    for (const file of this.files.values()) {
      const fileDir = this.p.dirname(file);
      if (this.key(fileDir) === this.key(real)) return null;
    }
    for (const file of this.files.values()) {
      const root = await this.rootOf(this.p.dirname(file));
      if (root && this.inside(real, root)) return null;
    }
    return OUTSIDE_GRANTS;
  }

  /** Why `git init` may not run in `dir`: only in the directory of a granted file. */
  async initRefusal(dir: unknown): Promise<string | null> {
    await this.ready();
    if (typeof dir !== "string" || dir === "") return OUTSIDE_GRANTS;
    let real: string;
    try {
      real = await this.deps.realpath(dir);
    } catch {
      return OUTSIDE_GRANTS;
    }
    for (const file of this.files.values()) if (this.key(this.p.dirname(file)) === this.key(real)) return null;
    return OUTSIDE_GRANTS;
  }
}

function parseStore(text: string): string[] | null {
  try {
    const data = JSON.parse(text) as unknown;
    if (!data || typeof data !== "object") return null;
    const files = (data as { files?: unknown }).files;
    if (!Array.isArray(files) || !files.every((f) => typeof f === "string")) return null;
    return files as string[];
  } catch {
    return null;
  }
}

/** The file paths of the renderer's recent list (recent-projects.json: [{ filePath, … }]). */
function recentPaths(recent: unknown): string[] {
  if (!Array.isArray(recent)) return [];
  const out: string[] = [];
  for (const r of recent) {
    const fp = r && typeof r === "object" ? (r as { filePath?: unknown }).filePath : undefined;
    if (typeof fp === "string") out.push(fp);
  }
  return out;
}
