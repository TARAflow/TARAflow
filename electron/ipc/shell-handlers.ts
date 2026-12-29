// electron/ipc/shell-handlers.ts
// ==================== SHELL ====================

import { ipcMain, shell } from "electron";
import { externalUrlAllowed } from "../services/external-url";

export function registerShellHandlers() {
  // https / http / mailto only (0.22 item 35b); anything else is ignored
  ipcMain.handle("shell:openExternal", async (_, url: unknown) => {
    if (!externalUrlAllowed(url)) return;
    await shell.openExternal(url);
  });
}
