// ==================== PATH GRANTS — THE APP'S INSTANCE ====================
// path-grants.ts with the real store (userData/path-grants.json, written only
// here), the renderer's recent list (read once, on upgrade), the file system
// and git. Created on first use: app.getPath("userData") is available before
// the app is ready.

import { app } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import { PathGrants } from "./path-grants";
import { runGitInDir } from "../ipc/git-raw-in-dir";

let instance: PathGrants | null = null;

const userData = (name: string) => path.join(app.getPath("userData"), name);

export function pathGrants(): PathGrants {
  if (!instance) {
    instance = new PathGrants({
      readStore: async () => {
        try {
          return await fs.readFile(userData("path-grants.json"), "utf8");
        } catch (e) {
          if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return null;
          throw e;
        }
      },
      writeStore: async (text) => {
        await fs.mkdir(app.getPath("userData"), { recursive: true });
        await fs.writeFile(userData("path-grants.json"), text, "utf8");
      },
      setAsideStore: () => fs.rename(userData("path-grants.json"), userData("path-grants.damaged.json")),
      readRecent: async () => {
        try {
          return JSON.parse(await fs.readFile(userData("recent-projects.json"), "utf8"));
        } catch {
          return null;
        }
      },
      realpath: (p) => fs.realpath(p),
      isFile: async (p) => (await fs.stat(p)).isFile(),
      toplevel: async (dir) => {
        const r = await runGitInDir(dir, ["rev-parse", "--show-toplevel"]);
        const top = r.code === 0 ? r.stdout.trim() : "";
        return top === "" ? null : top;
      },
      lstatKind: async (p) => {
        try {
          const st = await fs.lstat(p);
          return st.isSymbolicLink() ? "symlink" : st.isFile() ? "file" : st.isDirectory() ? "dir" : "other";
        } catch {
          return null;
        }
      },
      platform: process.platform,
    });
  }
  return instance;
}
