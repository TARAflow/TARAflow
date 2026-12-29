import { contextBridge, ipcRenderer, webFrame } from "electron";
import { type AuditConfig } from "audit/models/audit-types";
import { type UpdateCheckOptions } from "shared/models/update-types";

type PickOptions = {
  title?: string;
  defaultPath?: string;
  buttonLabel?: string;
  filters?: { name: string; extensions: string[] }[];
};

// Security: this preload runs once per frame, including the embedded draw.io
// iframe. Bail out for anything that isn't the main (top-level) frame so
// third-party content never gets window.electron/git/credentials/etc.
if (!process.isMainFrame) {
  console.log("=== PRELOAD SKIPPED (subframe) ===");
} else {
  runPreload();
}

function runPreload() {

console.log("=== PRELOAD LOADED ===");

// ==================== DISABLE BROWSER ZOOM ====================

// Disable pinch-to-zoom
webFrame.setVisualZoomLevelLimits(1, 1);

// Lock zoom level to 0 (100%)
webFrame.setZoomLevel(0);

console.log("Browser zoom disabled, draw.io can handle its own zoom");

// ==================== EXPOSE ELECTRON APIs ====================

// NOTE: window.electron carries only shell / file / metadata — exactly
// the shape declared in global.d.ts. Git and credentials moved to their own
// bridges below (window.git / window.credentials) so they match the renderer
// services (git-service-renderer.ts, credential-service-renderer.ts). Before
// this fix they were partly under window.electron and window.credentials was
// missing entirely, so every renderer git/credential call failed silently.
contextBridge.exposeInMainWorld("electron", {
  // Shell API (für externe Links)
  shell: {
    openExternal: (url: string) =>
      ipcRenderer.invoke("shell:openExternal", url),
  },


  // File I/O API
  file: {
    saveDialog: (defaultName: string) =>
      ipcRenderer.invoke("file:saveDialog", defaultName),
    openDialog: (defaultDir?: string) => ipcRenderer.invoke("file:openDialog", defaultDir),
    // The pickers, split by use (0.22 item 35b) — showHiddenFiles for ~/.ssh:
    // a component (granted), a key path (not granted), a public key (one line).
    pickComponent: (options?: { title?: string; defaultPath?: string }) =>
      ipcRenderer.invoke("file:pickComponent", options),
    pickKeyPath: (options?: PickOptions) => ipcRenderer.invoke("file:pickKeyPath", options),
    pickPublicKey: (options?: PickOptions) => ipcRenderer.invoke("file:pickPublicKey", options),
    // What an SSH key path names — a classification, never key content (0.20.1)
    inspectSshKey: (keyPath: string) => ipcRenderer.invoke("file:inspectSshKey", keyPath),
    writeProject: (filePath: string, projectData: string) =>
      ipcRenderer.invoke("file:writeProject", filePath, projectData),
    readProject: (filePath: string) =>
      ipcRenderer.invoke("file:readProject", filePath),
    // Generic text I/O (audit feature: .gitattributes, allowed_signers, hooks)
    readText: (filePath: string) =>
      ipcRenderer.invoke("file:readText", filePath),
    writeText: (filePath: string, content: string) =>
      ipcRenderer.invoke("file:writeText", filePath, content),
    /** Drop the main process's grant of a project file (remove from recent, 0.22 item 35a). */
    forget: (filePath: string) => ipcRenderer.invoke("file:forget", filePath),
  },

  // Metadata API (Recent Projects)
  metadata: {
    getRecentProjects: () => ipcRenderer.invoke("metadata:getRecentProjects"),
    saveRecentProjects: (metadata: any[]) =>
      ipcRenderer.invoke("metadata:saveRecentProjects", metadata),
    removeProject: (projectId: string) =>
      ipcRenderer.invoke("metadata:removeProject", projectId),
  },
});

// ==================== GIT API (window.git) ====================
// Full surface, matching global.d.ts and git-service-renderer.ts, backed 1:1
// by the git:* ipcMain handlers in main.ts.
contextBridge.exposeInMainWorld("git", {
  // Repository
  isRepository: () => ipcRenderer.invoke("git:isRepository"),
  initRepository: () => ipcRenderer.invoke("git:initRepository"),

  // Status
  getStatus: () => ipcRenderer.invoke("git:getStatus"),
  isClean: () => ipcRenderer.invoke("git:isClean"),

  // Commit
  stage: (relPaths: string[]) => ipcRenderer.invoke("git:stage", relPaths),
  commit: (
    message: string,
    config: AuditConfig,
    signCommit: boolean,
    relPaths: string[],
  ) => ipcRenderer.invoke("git:commit", message, config, signCommit, relPaths),

  // Branches
  getBranches: () => ipcRenderer.invoke("git:getBranches"),
  getCurrentBranch: () => ipcRenderer.invoke("git:getCurrentBranch"),
  createBranch: (name: string, checkout: boolean) =>
    ipcRenderer.invoke("git:createBranch", name, checkout),
  checkoutBranch: (name: string) =>
    ipcRenderer.invoke("git:checkoutBranch", name),
  branchExists: (name: string) => ipcRenderer.invoke("git:branchExists", name),

  // Remote
  // origin only after the user confirmed the URL in a main-process dialog (0.22 item 35a)
  confirmRemote: (url: string) => ipcRenderer.invoke("git:confirmRemote", url),
  getRemotes: () => ipcRenderer.invoke("git:getRemotes"),
  remoteExists: (name: string) => ipcRenderer.invoke("git:remoteExists", name),
  push: (remote: string, branch: string, config: any) =>
    ipcRenderer.invoke("git:push", remote, branch, config),

  // Log
  getLog: (maxCount: number) => ipcRenderer.invoke("git:getLog", maxCount),
  getLatestCommit: () => ipcRenderer.invoke("git:getLatestCommit"),

  // Raw
  raw: (command: string[]) => ipcRenderer.invoke("git:raw", command),
  rawInDir: (dir: string, args: string[]) =>
    ipcRenderer.invoke("git:rawInDir", dir, args),
  fixedOp: (op: string, dir: string) => ipcRenderer.invoke("git:fixedOp", op, dir),
  restoreFile: (dir: string, relPath: string) => ipcRenderer.invoke("git:restoreFile", dir, relPath),
  // both managed hooks + core.hooksPath, written by the main process (0.22 item 35b)
  installHooks: (dir: string) => ipcRenderer.invoke("git:installHooks", dir),

  // the repository of a granted project file, derived in the main process (0.22 item 35a)
  bindProject: (filePath: string) => ipcRenderer.invoke("git:bindProject", filePath),

  // Source Version Binding (Phase 2)
  resolveRemoteRef: (repoUrl: string, refLabel: string) =>
    ipcRenderer.invoke("git:resolveRemoteRef", repoUrl, refLabel),
});

// ==================== CREDENTIALS API (window.credentials) ====================
// Backed by the credentials:* ipcMain handlers. Was entirely missing before.
contextBridge.exposeInMainWorld("credentials", {
  // Git PAT
  saveGitToken: (account: string, token: string) =>
    ipcRenderer.invoke("credentials:saveGitToken", account, token),
  getGitToken: (account: string) =>
    ipcRenderer.invoke("credentials:getGitToken", account),
  deleteGitToken: (account: string) =>
    ipcRenderer.invoke("credentials:deleteGitToken", account),

  // GPG keys
  saveGPGKey: (keyId: string, privateKey: string) =>
    ipcRenderer.invoke("credentials:saveGPGKey", keyId, privateKey),
  getGPGKey: (keyId: string) =>
    ipcRenderer.invoke("credentials:getGPGKey", keyId),
  deleteGPGKey: (keyId: string) =>
    ipcRenderer.invoke("credentials:deleteGPGKey", keyId),
  hasGPGKey: (keyId: string) =>
    ipcRenderer.invoke("credentials:hasGPGKey", keyId),

  // SSH key paths
  saveSSHKeyPath: (identifier: string, keyPath: string) =>
    ipcRenderer.invoke("credentials:saveSSHKeyPath", identifier, keyPath),
  getSSHKeyPath: (identifier: string) =>
    ipcRenderer.invoke("credentials:getSSHKeyPath", identifier),
});

// ==================== AUDIT API (window.audit) ====================
contextBridge.exposeInMainWorld("audit", {
  verify: (params: unknown) => ipcRenderer.invoke("audit:verify", params),
});

// ==================== UPDATE API (window.updates) ====================
contextBridge.exposeInMainWorld("updates", {
  check: (opts: UpdateCheckOptions) => ipcRenderer.invoke("update:check", opts),
  onMenuCheck: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on("update:menu-check", listener);
    return () => ipcRenderer.removeListener("update:menu-check", listener);
  },
});

contextBridge.exposeInMainWorld("electronAPI", {
  // Hash of the sources the running Electron part was built from (dev check).
  getElectronBuildInfo: () => ipcRenderer.invoke("app:getElectronBuildInfo"),

  // DrawIO Plugin Injection
  injectDrawioPlugin: () => {
    console.log("[Preload] injectDrawioPlugin called");
    return ipcRenderer.invoke("drawio:injectPlugin");
  },

  getDrawioScroll: () => ipcRenderer.invoke("drawio:getScroll"),

  setDrawioViewport: (viewport: any) =>
    ipcRenderer.invoke("drawio:setViewport", viewport),
  selectDrawioCell: (cellId: string, pageId?: string | null) =>
    ipcRenderer.invoke("drawio:selectCell", cellId, pageId),
  syncDrawioPages: (spec: Record<string, unknown>) =>
    ipcRenderer.invoke("drawio:syncPages", spec),
  exportDrawioPageSvgs: (pageIds: string[]) =>
    ipcRenderer.invoke("drawio:exportPageSvgs", pageIds),
  setDrawioContextCells: (cells: Record<string, Record<string, true>>) =>
    ipcRenderer.invoke("drawio:setContextCells", cells),
  setDrawioPageTabInfo: (info: Record<string, unknown>) =>
    ipcRenderer.invoke("drawio:setPageTabInfo", info),
  setDrawioLockedPages: (pages: Record<string, true>) =>
    ipcRenderer.invoke("drawio:setLockedPages", pages),
  injectDrawioLibraries: (dfd1Xml: string, dfd2Xml: string) =>
    ipcRenderer.invoke("drawio:injectLibraries", dfd1Xml, dfd2Xml),
  // Issue trackers (adapters design §4.1): token in the main process only.
  integration: {
    saveToken: (ref: { tool: string; host: string; account: string; token: string }) =>
      ipcRenderer.invoke("integration:saveToken", ref),
    hasToken: (ref: { tool: string; host: string; account: string }) =>
      ipcRenderer.invoke("integration:hasToken", ref),
    deleteToken: (ref: { tool: string; host: string; account: string }) =>
      ipcRenderer.invoke("integration:deleteToken", ref),
    request: (req: {
      tool: string;
      host: string;
      account: string;
      method: string;
      path: string;
      body?: unknown;
      headers?: Record<string, string>;
    }) => ipcRenderer.invoke("integration:request", req),
  },
});

console.log(
  "Electron APIs exposed to renderer (electron, git, credentials, audit, electronAPI)",
);

} // end runPreload()