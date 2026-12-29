// electron/ipc/audit-handlers.ts
// ==================== AUDIT VERIFICATION ====================
// Engine runs here in main (it spawns git); renderer gets only the result.
// Falls back to the bound audit repo (git:bindProject, tracked in
// git-handlers.ts) when no repoPath is passed. A repoPath of the renderer must
// lie in scope (path-grants.ts, 0.22 item 35a).

import { ipcMain } from "electron";
import { runAuditVerify } from "../services/audit-verify-main";
import { getGitService } from "./git-handlers";
import { pathGrants } from "../services/path-grants-main";

export function registerAuditHandlers() {
  ipcMain.handle("audit:verify", async (_e, params) => {
    const repoPath: unknown = params?.repoPath;
    if (repoPath !== undefined) {
      const refused = await pathGrants().dirRefusal(repoPath);
      if (refused) return { success: false, error: `refused: ${refused}` };
    }
    return runAuditVerify(params, getGitService()?.getRepoPath());
  });
}
