// ==================== PATH GRANTS ====================
// 0.22 item 35a (main-process-path-scope.md §2.1 / §2.2): git runs only in a
// granted file's directory or inside the repository of one; the repository is
// derived here, never taken from the renderer. Real file system and real git;
// the store in memory.
import { mkdir, mkdtemp, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OUTSIDE_GRANTS, PathGrants, type PathGrantsDeps } from "../services/path-grants";

const hasGit = spawnSync("git", ["--version"]).status === 0;

let root: string;
let store: string | null;
let setAside: number;
let recent: unknown;

function grants(overrides: Partial<PathGrantsDeps> = {}): PathGrants {
  return new PathGrants({
    readStore: async () => store,
    writeStore: async (t) => {
      store = t;
    },
    setAsideStore: async () => {
      setAside++;
    },
    readRecent: async () => recent,
    realpath: (p) => realpath(p),
    isFile: async (p) => (await stat(p)).isFile(),
    toplevel: async (dir) => {
      const r = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: dir, encoding: "utf8" });
      return r.status === 0 ? r.stdout.trim() : null;
    },
    platform: "linux",
    ...overrides,
  });
}

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "taraflow-grants-")));
  store = null;
  setAside = 0;
  recent = null;
  // repo/ (a repository) with sub/p.tara.json; loose/ (no repository) with q.tara.json; other/ (a repository, never granted)
  for (const d of ["repo/sub", "loose", "other"]) await mkdir(join(root, d), { recursive: true });
  await writeFile(join(root, "repo/sub/p.tara.json"), "{}");
  await writeFile(join(root, "loose/q.tara.json"), "{}");
  await writeFile(join(root, "other/x.tara.json"), "{}");
  if (hasGit) for (const d of ["repo", "other"]) spawnSync("git", ["init", "-q", join(root, d)]);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe.skipIf(!hasGit)("path grants", () => {
  it("nothing is in scope before a file is granted", async () => {
    const g = grants();
    expect(await g.dirRefusal(join(root, "repo"))).toBe(OUTSIDE_GRANTS);
    expect(await g.repositoryOf(join(root, "repo/sub/p.tara.json"))).toBeNull();
  });

  it("a granted file: its directory and its whole repository, derived here — not another repository", async () => {
    const g = grants();
    await g.grant(join(root, "repo/sub/p.tara.json"));
    expect(await g.dirRefusal(join(root, "repo/sub"))).toBeNull();
    expect(await g.dirRefusal(join(root, "repo"))).toBeNull();
    expect(await g.dirRefusal(join(root, "repo/.tara"))).toBe(OUTSIDE_GRANTS); // does not exist
    expect(await g.dirRefusal(join(root, "other"))).toBe(OUTSIDE_GRANTS);
    expect(await g.dirRefusal(root)).toBe(OUTSIDE_GRANTS);
    expect(await g.repositoryOf(join(root, "repo/sub/p.tara.json"))).toEqual({ file: join(root, "repo/sub/p.tara.json"), root: join(root, "repo") });
  });

  it("`..` and a symlink out of the repository are resolved before the check", async () => {
    const g = grants();
    await g.grant(join(root, "repo/sub/p.tara.json"));
    expect(await g.dirRefusal(join(root, "repo/sub/../../other"))).toBe(OUTSIDE_GRANTS);
    await symlink(join(root, "other"), join(root, "repo/link"));
    expect(await g.dirRefusal(join(root, "repo/link"))).toBe(OUTSIDE_GRANTS);
    expect(await g.dirRefusal("relative/dir")).toBe(OUTSIDE_GRANTS);
    expect(await g.dirRefusal(undefined)).toBe(OUTSIDE_GRANTS);
  });

  it("a file in no repository: its directory only; git init only there, and the root is derived anew after it", async () => {
    const g = grants();
    await g.grant(join(root, "loose/q.tara.json"));
    expect(await g.repositoryOf(join(root, "loose/q.tara.json"))).toEqual({ file: join(root, "loose/q.tara.json"), root: null });
    expect(await g.initRefusal(join(root, "loose"))).toBeNull();
    expect(await g.initRefusal(root)).toBe(OUTSIDE_GRANTS);
    spawnSync("git", ["init", "-q", join(root, "loose")]);
    g.forgetRoots();
    expect((await g.repositoryOf(join(root, "loose/q.tara.json")))?.root).toBe(join(root, "loose"));
  });

  it("a new file (first save) is granted by its real directory and its name", async () => {
    const g = grants();
    await g.grant(join(root, "repo/new.tara.json"));
    expect(await g.granted(join(root, "repo/new.tara.json"))).toBe(join(root, "repo/new.tara.json"));
    expect(await g.dirRefusal(join(root, "repo"))).toBeNull();
  });

  it("persisted; forget drops a grant; the renderer cannot add one", async () => {
    const g = grants();
    await g.grant(join(root, "repo/sub/p.tara.json"));
    expect(JSON.parse(store as string).files).toEqual([join(root, "repo/sub/p.tara.json")]);
    const again = grants();
    expect(await again.granted(join(root, "repo/sub/p.tara.json"))).not.toBeNull();
    await again.forget(join(root, "repo/sub/p.tara.json"));
    expect(await again.dirRefusal(join(root, "repo"))).toBe(OUTSIDE_GRANTS);
    expect(JSON.parse(store as string).files).toEqual([]);
  });
});

describe("path grants — upgrade import", () => {
  it("first start: the recent list once — existing .tara.json files only", async () => {
    recent = [
      { filePath: join(root, "repo/sub/p.tara.json") },
      { filePath: join(root, "gone.tara.json") },
      { filePath: join(root, "loose") },
      { filePath: "relative.tara.json" },
      { id: "no path" },
    ];
    const g = grants();
    expect(await g.granted(join(root, "repo/sub/p.tara.json"))).not.toBeNull();
    expect(JSON.parse(store as string).files).toEqual([join(root, "repo/sub/p.tara.json")]);
    // later additions to the recent list are not taken
    recent = [{ filePath: join(root, "other/x.tara.json") }];
    expect(await grants().granted(join(root, "other/x.tara.json"))).toBeNull();
  });

  it("a damaged store is set aside and nothing is imported (review 2026-12-29)", async () => {
    store = "{ not json";
    recent = [{ filePath: join(root, "other/x.tara.json") }];
    const g = grants();
    expect(await g.granted(join(root, "other/x.tara.json"))).toBeNull();
    expect(setAside).toBe(1);
    expect(JSON.parse(store as string).files).toEqual([]);
    store = '{"version":1,"files":[1,2]}';
    expect(await grants().granted(join(root, "other/x.tara.json"))).toBeNull();
    expect(setAside).toBe(2);
  });

  it("Windows and macOS compare without case; Linux does not", async () => {
    const asIs = { realpath: async (p: string) => p, isFile: async () => true };
    const mac = grants({ ...asIs, platform: "darwin" });
    await mac.grant("/Users/a/Repo/P.tara.json");
    expect(await mac.granted("/users/a/repo/p.TARA.json")).not.toBeNull();
    const win = grants({ ...asIs, platform: "win32" });
    await win.grant("C:\\Work\\Repo\\P.tara.json");
    expect(await win.granted("c:\\work\\repo\\p.tara.json")).not.toBeNull();
    expect(await win.granted("D:\\Work\\Repo\\P.tara.json")).toBeNull();
    store = null;
    const linux = grants({ ...asIs, platform: "linux" });
    await linux.grant("/home/a/Repo/P.tara.json");
    expect(await linux.granted("/home/a/repo/p.tara.json")).toBeNull();
  });

});
