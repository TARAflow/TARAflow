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
import { PUBLIC_KEY_FILE_LIMIT, publicKeyLine } from "../services/public-key-line";

// A file the user chooses in one of these dialogs is granted (path-grants.ts,
// 0.22 item 35a): git may then run in its directory and its repository. The
// file channels read and write only there (item 35b): a granted project, its
// migration backup, a .tara.json in its repository, and the few repository
// files of TARAflow's own (TEXT_WRITE_ALLOWLIST) — never through a symlink.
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

  // The pickers, split by use (0.22 item 35b): a component is granted, a key
  // path is not, and of a public key file the renderer gets one key line only.
  // Key files live in ~/.ssh — a DOT-dir you can't enter without
  // showHiddenFiles. `~` is expanded here since the renderer has no homedir.
  const pick = async (event: Electron.IpcMainInvokeEvent, options: unknown, filters?: OpenDialogOptions["filters"]) => {
    const o = (options && typeof options === "object" ? options : {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" && v !== "" ? v : undefined);
    const defaultPath = str(o.defaultPath);
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const dialogOptions: OpenDialogOptions = {
      title: str(o.title) ?? "Select file",
      defaultPath: defaultPath?.startsWith("~") ? homedir() + defaultPath.slice(1) : defaultPath,
      buttonLabel: str(o.buttonLabel),
      filters: filters ?? (Array.isArray(o.filters) ? (o.filters as OpenDialogOptions["filters"]) : undefined),
      properties: ["openFile", "showHiddenFiles", "dontAddToRecent"],
    };
    const result = parentWindow
      ? await dialog.showOpenDialog(parentWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  };

  // A component TARA: a .tara.json, granted like an opened project.
  ipcMain.handle("file:pickComponent", async (event, options) => {
    try {
      const file = await pick(event, options, [{ name: "TARAflow project", extensions: ["tara.json"] }]);
      if (!file) return { success: false, error: "canceled" };
      if (!PROJECT_FILE.test(file)) return { success: false, error: "not a TARAflow project (.tara.json)" };
      await pathGrants().grant(file);
      return { success: true, data: file };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // An SSH key path (signing or push key): the path only — never granted,
  // never read here (file:inspectSshKey classifies it).
  ipcMain.handle("file:pickKeyPath", async (event, options) => {
    try {
      const file = await pick(event, options);
      return file ? { success: true, data: file } : { success: false, error: "canceled" };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  // A signer's public key: one OpenSSH public key line of the picked file.
  ipcMain.handle("file:pickPublicKey", async (event, options) => {
    try {
      const file = await pick(event, options);
      if (!file) return { success: false, error: "canceled" };
      const st = await fs.stat(file);
      const line = st.isFile() && st.size <= PUBLIC_KEY_FILE_LIMIT ? publicKeyLine(await fs.readFile(file, "utf-8")) : null;
      return line ? { success: true, data: line } : { success: false, error: "no OpenSSH public key in this file" };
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
        const refused = await pathGrants().projectWriteRefusal(filePath);
        if (refused) return { success: false, error: `refused: ${refused}` };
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
      const refused = await pathGrants().projectReadRefusal(filePath);
      if (refused) return { success: false, error: `refused: ${refused}` };
      const data = await fs.readFile(filePath, "utf-8");
      // Opened as a project — a component of the same repository ("Open
      // component TARA") included: granted, so it can be saved. The scope does
      // not grow: its repository is already that of a granted file.
      await pathGrants().grant(filePath);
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
      const refused = await pathGrants().textReadRefusal(filePath);
      if (refused) return { success: false, error: `refused: ${refused}` };
      const data = await fs.readFile(filePath, "utf-8");
      return { success: true, data };
    } catch (error: any) {
      if (error?.code === "ENOENT") {
        return { success: true, data: null };
      }
      return { success: false, error: error.message };
    }
  });

  // Text write — counterpart to file:readText; TEXT_WRITE_ALLOWLIST only (no
  // hook: git:installHooks writes those, so no file is made executable here).
  ipcMain.handle(
    "file:writeText",
    async (_, filePath: string, content: string) => {
      try {
        // checked before the folder is created (.tara/ may not exist yet)
        const refused = await pathGrants().textWriteRefusal(filePath);
        if (refused) return { success: false, error: `refused: ${refused}` };
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(filePath, content, "utf-8");
        return { success: true, data: filePath };
      } catch (error: any) {
        return { success: false, error: error.message };
      }
    },
  );
}
