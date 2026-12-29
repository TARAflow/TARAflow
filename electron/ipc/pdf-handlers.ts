// electron/ipc/pdf-handlers.ts
// ==================== PDF GENERATION ====================

import { ipcMain } from "electron";
import { generatePdfBuffer } from "../services/pdf-generator-main";

// pdf:generateFile is gone (0.22 item 35b): it wrote to any path the renderer
// named, and nothing called it — the report saves through the save dialog.
export function registerPdfHandlers() {
  // Generate PDF buffer from HTML
  ipcMain.handle(
    "pdf:generateBuffer",
    async (_, html: string, puppeteerOptions: object) => {
      try {
        const buffer = await generatePdfBuffer(html, puppeteerOptions);
        return { success: true, data: buffer };
      } catch (error: any) {
        return { success: false, error: error.message };
      }
    },
  );
}
