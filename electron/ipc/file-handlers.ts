// electron/ipc/file-handlers.ts
// ==================== FILE I/O SERVICE ====================

import {
  ipcMain,
  BrowserWindow,
  dialog,
  type OpenDialogOptions,
} from "electron";
import fs from "fs/promises";
import path from "path";
import { homedir } from "os";
import { inspectSshKey } from "../services/ssh-key-inspect";
import { pathGrants } from "../services/path-grants-main";

// A file the user chooses in one of these dialogs is granted (path-grants.ts,
// 0.22 item 35a): git may then run in its directory and its repository.
const PROJECT_FILE = /\.tara\.json$/i;

export function registerFileHandlers() {
  // Save Dialog
  ipcMain.handle("file:saveDialog", async (event, defaultName: string) => {
    try {
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const options = {
        title: "Save Project",
        defaultPath: `${defaultName}.tara.json`,
        filters: [
          { name: "TARAflow Projects", extensions: ["tara.json"] },
          { name: "All Files", extensions: ["*"] },
        ],
      };
      const result = parentWindow
        ? await dialog.showSaveDialog(parentWindow, options)
        : await dialog.showSaveDialog(options);

      if (result.canceled || !result.filePath) {
        return { success: false, error: "Save canceled" };
      }

      await pathGrants().grant(result.filePath);
      return { success: true, data: result.filePath };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // Generic single-file picker (SSH keys, allowed_signers pubkeys, …).
  // Distinct from file:openDialog on purpose: that one is project-specific
  // (title, tara.json filter, no hidden files). Key files live in ~/.ssh — a
  // DOT-dir you can't enter without showHiddenFiles. `~` is expanded here
  // since the renderer has no homedir.
  ipcMain.handle("file:pickFile", async (event, options) => {
    try {
      const expandHome = (p: string | undefined) =>
        p && p.startsWith("~") ? homedir() + p.slice(1) : p;

      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const dialogOptions: OpenDialogOptions = {
        title: options?.title ?? "Select file",
        defaultPath: expandHome(options?.defaultPath),
        buttonLabel: options?.buttonLabel,
        filters: options?.filters,
        properties: ["openFile", "showHiddenFiles", "dontAddToRecent"],
      };
      const result = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: "canceled" };
      }
      // a component (a project file) is granted; a key file never is. Until
      // the picker is split by use (item 35b), the extension decides.
      if (PROJECT_FILE.test(result.filePaths[0])) await pathGrants().grant(result.filePaths[0]);
      return { success: true, data: result.filePaths[0] };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // What an SSH key path names (0.20.1, ssh-key-inspect.ts): a classification
  // only — the renderer never gets key content.
  ipcMain.handle("file:inspectSshKey", async (_event, keyPath: unknown) => {
    if (typeof keyPath !== "string" || keyPath.trim() === "") return { success: false, error: "no path" };
    try {
      return { success: true, data: await inspectSshKey(keyPath) };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // The renderer may drop a grant (remove from recent), never add one.
  ipcMain.handle("file:forget", async (_, filePath: unknown) => {
    await pathGrants().forget(filePath);
    return { success: true };
  });

  // Open Dialog — starts in the folder of the open project, else in the
  // home directory (user 2026-11-14: it always opened in the same place).
  ipcMain.handle("file:openDialog", async (event, defaultDir?: string) => {
    try {
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const options: OpenDialogOptions = {
        title: "Open Project",
        defaultPath: typeof defaultDir === "string" && defaultDir ? defaultDir : homedir(),
        filters: [
          { name: "TARAflow Projects", extensions: ["tara.json"] },
          { name: "All Files", extensions: ["*"] },
        ],
        properties: ["openFile"],
      };
      const result = parentWindow
        ? await dialog.showOpenDialog(parentWindow, options)
        : await dialog.showOpenDialog(options);

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: "Open canceled" };
      }

      await pathGrants().grant(result.filePaths[0]);
      return { success: true, data: result.filePaths[0] };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // Write Project
  ipcMain.handle(
    "file:writeProject",
    async (_, filePath: string, projectData: string) => {
      try {
        await fs.writeFile(filePath, projectData, "utf-8");
        return { success: true, data: filePath };
      } catch (error: any) {
        return { success: false, error: error.message };
      }
    },
  );

  // Read Project
  ipcMain.handle("file:readProject", async (_, filePath: string) => {
    try {
      const data = await fs.readFile(filePath, "utf-8");
      return { success: true, data };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // Generic text read — used by the audit feature for .gitattributes (and
  // later allowed_signers / hook files). A MISSING file is not an error: it
  // returns { success:true, data:null } so callers can distinguish "absent"
  // (→ create it) from a real read failure (→ { success:false }).
  ipcMain.handle("file:readText", async (_, filePath: string) => {
    try {
      const data = await fs.readFile(filePath, "utf-8");
      return { success: true, data };
    } catch (error: any) {
      if (error?.code === "ENOENT") {
        return { success: true, data: null };
      }
      return { success: false, error: error.message };
    }
  });

  // Generic text write — counterpart to file:readText.
  ipcMain.handle(
    "file:writeText",
    async (_, filePath: string, content: string) => {
      try {
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(filePath, content, "utf-8");
        return { success: true, data: filePath };
      } catch (error: any) {
        return { success: false, error: error.message };
      }
    },
  );

  // Make a file executable (git hooks need +x on Unix; harmless on Windows).
  ipcMain.handle("file:makeExecutable", async (_, filePath: string) => {
    try {
      await fs.chmod(filePath, 0o755);
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });
}