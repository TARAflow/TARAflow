// ==================== TYPES ====================

// Import types for Git and Credentials
import type {
  GitStatus,
  GitCommitResult,
  GitBranchSummary,
  GitPushResult,
  GitLogSummary,
  GitRemote,
  GitOperationResult,
} from "./features/audit/models/git-types";
import type { AuditConfig } from "./features/audit/models/audit-types";

// ==================== WINDOW INTERFACE ====================

declare global {
  interface Window {
    electron?: {
      shell: {
        openExternal: (url: string) => Promise<void>;
      };
      file?: {
        saveDialog: (
          defaultName: string,
        ) => Promise<{ success: boolean; data?: string; error?: string }>;
        /** defaultDir: where the dialog starts; absent = the home directory. */
        openDialog: (defaultDir?: string) => Promise<{
          success: boolean;
          data?: string;
          error?: string;
        }>;
        /** A component TARA (.tara.json); the main process grants it (0.22 item 35b). */
        pickComponent?: (options?: {
          title?: string;
          defaultPath?: string;
        }) => Promise<{ success: boolean; data?: string; error?: string }>;
        /** An SSH key path — the path only, never granted, never read. */
        pickKeyPath?: (options?: {
          title?: string;
          defaultPath?: string;
          buttonLabel?: string;
          filters?: { name: string; extensions: string[] }[];
        }) => Promise<{ success: boolean; data?: string; error?: string }>;
        /** One OpenSSH public key line of the picked file — no other content. */
        pickPublicKey?: (options?: {
          title?: string;
          defaultPath?: string;
          buttonLabel?: string;
          filters?: { name: string; extensions: string[] }[];
        }) => Promise<{ success: boolean; data?: string; error?: string }>;
        /** What an SSH key path names (electron/services/ssh-key-inspect.ts) — never key content. */
        inspectSshKey?: (keyPath: string) => Promise<{
          success: boolean;
          data?: {
            status: "ok" | "missing" | "public_key" | "not_a_private_key" | "permissions_too_open";
            keyType?: "rsa" | "ed25519" | "ecdsa" | "dsa" | "sk" | "other";
            privateKeyPath?: string;
          };
          error?: string;
        }>;
        writeProject: (
          filePath: string,
          projectData: string,
        ) => Promise<{ success: boolean; data?: string; error?: string }>;
        readProject: (
          filePath: string,
        ) => Promise<{ success: boolean; data?: string; error?: string }>;
        readText: (filePath: string) => Promise<{
          success: boolean;
          data?: string | null;
          error?: string;
        }>;
        writeText: (
          filePath: string,
          content: string,
        ) => Promise<{ success: boolean; data?: string; error?: string }>;
        /** Drop the main process's grant of a project file (0.22 item 35a). */
        forget?: (filePath: string) => Promise<{ success: boolean }>;
      };
      metadata?: {
        getRecentProjects: () => Promise<{
          success: boolean;
          data?: any[];
          error?: string;
        }>;
        saveRecentProjects: (
          metadata: any[],
        ) => Promise<{ success: boolean; error?: string }>;
        removeProject: (
          projectId: string,
        ) => Promise<{ success: boolean; error?: string }>;
      };
    };

    // ✅ NEU: ElectronAPI für DrawIO Plugin Injection
    electronAPI?: {
      /** Absent in an Electron part built before the check existed. */
      getElectronBuildInfo?: () => Promise<{ hash: string; builtAt?: string } | null>;
      injectDrawioPlugin: () => Promise<{
        success: boolean;
        error?: string;
        message?: string;
        availableFrames?: string[];
        globals?: string[];
        drawKeys?: string[];
        stack?: string;
      }>;
      getDrawioScroll: () => Promise<{ scrollLeft: number; scrollTop: number }>;
      setDrawioViewport: (viewport: {
        translate: { x: number; y: number };
        scale: number;
        scrollLeft?: number;
        scrollTop?: number;
      }) => Promise<{ success: boolean; error?: string }>;
      selectDrawioCell: (
        cellId: string,
        pageId?: string | null,
      ) => Promise<{ success: boolean; error?: string }>;
      syncDrawioPages?: (spec: Record<string, unknown>) => Promise<{
        success: boolean;
        error?: string;
        created?: string[];
        errors?: string[];
        copies?: { pageId: string; from: string; to: string }[];
      }>;
      exportDrawioPageSvgs?: (pageIds: string[]) => Promise<{
        success: boolean;
        error?: string;
        svgs?: Record<string, string>;
        errors?: string[];
      }>;
      setDrawioContextCells?: (
        cells: Record<string, Record<string, true>>,
      ) => Promise<{ success: boolean; error?: string }>;
      setDrawioPageTabInfo?: (
        info: Record<string, unknown>,
      ) => Promise<{ success: boolean; error?: string }>;
      setDrawioLockedPages?: (
        pages: Record<string, true>,
      ) => Promise<{ success: boolean; error?: string }>;
      injectDrawioLibraries: (
        dfd1Xml: string,
        dfd2Xml: string,
      ) => Promise<{ success: boolean; error?: string }>;
      /** Issue trackers — the main process holds and applies the token (adapters design §4.1). */
      integration: {
        saveToken: (ref: {
          tool: string;
          host: string;
          account: string;
          token: string;
        }) => Promise<{ success: boolean; error?: string }>;
        hasToken: (ref: {
          tool: string;
          host: string;
          account: string;
        }) => Promise<{ success: boolean; hasToken: boolean }>;
        deleteToken: (ref: {
          tool: string;
          host: string;
          account: string;
        }) => Promise<{ success: boolean }>;
        request: (req: {
          tool: string;
          host: string;
          account: string;
          method: "GET" | "POST" | "PUT";
          path: string;
          body?: unknown;
          headers?: Record<string, string>;
        }) => Promise<{ ok: boolean; status: number; data: unknown; error?: string }>;
      };
    };

    // Git APIs (für Audit Feature)
    git?: {
      isRepository: () => Promise<boolean>;
      initRepository: () => Promise<GitOperationResult<void>>;
      getStatus: () => Promise<GitOperationResult<GitStatus>>;
      isClean: () => Promise<boolean>;
      stage: (relPaths: string[]) => Promise<GitOperationResult<void>>;
      commit: (
        message: string,
        config: AuditConfig,
        signCommit: boolean,
        relPaths: string[],
      ) => Promise<GitOperationResult<GitCommitResult>>;
      getBranches: () => Promise<GitOperationResult<GitBranchSummary>>;
      getCurrentBranch: () => Promise<string | null>;
      createBranch: (
        name: string,
        checkout: boolean,
      ) => Promise<GitOperationResult<void>>;
      checkoutBranch: (name: string) => Promise<GitOperationResult<void>>;
      branchExists: (name: string) => Promise<boolean>;
      /**
       * Add `url` as origin of the bound repository after the user confirmed
       * it in a main-process dialog that shows it (0.22 item 35a); error
       * "canceled" when the user declined.
       */
      confirmRemote: (url: string) => Promise<GitOperationResult<void>>;
      getRemotes: () => Promise<GitOperationResult<GitRemote[]>>;
      remoteExists: (name: string) => Promise<boolean>;
      push: (
        remote: string,
        branch: string,
        config?: AuditConfig,
      ) => Promise<GitOperationResult<GitPushResult>>;
      getLog: (maxCount: number) => Promise<GitOperationResult<GitLogSummary>>;
      getLatestCommit: () => Promise<GitOperationResult<any>>;
      raw: (command: string[]) => Promise<GitOperationResult<string>>;
      rawInDir: (
        dir: string,
        args: string[],
      ) => Promise<
        GitOperationResult<{ stdout: string; stderr: string; code: number }>
      >;
      /** Repository changes with arguments fixed in the main process (git-fixed-ops.ts). */
      fixedOp: (
        op: "initRepo" | "setHooksPath" | "untrackHookFile" | "fetchTags",
        dir: string,
      ) => Promise<
        GitOperationResult<{ stdout: string; stderr: string; code: number }>
      >;
      /** Audit "Discard changes": one project file (repo-relative) back to HEAD (git-fixed-ops.ts). */
      /** Both managed hooks (mode 755) + core.hooksPath, written by the main
       *  process into the repository it derived (0.22 item 35b). */
      installHooks?: (
        dir: string,
      ) => Promise<
        GitOperationResult<{ stdout: string; stderr: string; code: number }>
      >;
      restoreFile: (
        dir: string,
        relPath: string,
      ) => Promise<
        GitOperationResult<{ stdout: string; stderr: string; code: number }>
      >;
      /**
       * Bind the main-process GitService to the repository of a project file
       * the user opened through a dialog (0.22 item 35a): the main process
       * derives the root; repoRoot null = the file lies in no repository.
       */
      bindProject: (filePath: string) => Promise<GitOperationResult<{ repoRoot: string | null }>>;

      // Source Version Binding (Phase 2) — no bound repo needed, works via
      // bare `git ls-remote`. `reachable: false` = host/network unreachable;
      // `reachable: true, sha: null` = repo reached, ref not found there.
      resolveRemoteRef: (
        repoUrl: string,
        refLabel: string,
      ) => Promise<
        | { success: true; data: { reachable: true; sha: string | null } }
        | {
            success: false;
            // what git said went wrong (electron/ipc/remote-ref.ts)
            data: {
              reachable: false;
              sha: null;
              failure?: "not_found" | "no_access" | "offline" | "timeout" | "unknown";
              // an SSH refusal: what to do about it (0.20.1, remote-ref.ts)
              hint?: "host_key" | "ssh_key";
            };
            error: string;
          }
      >;
    };

    // Credentials APIs (für Audit Feature)
    credentials?: {
      saveGitToken: (account: string, token: string) => Promise<void>;
      getGitToken: (account: string) => Promise<string | null>;
      deleteGitToken: (account: string) => Promise<boolean>;
      saveGPGKey: (keyId: string, privateKey: string) => Promise<void>;
      getGPGKey: (keyId: string) => Promise<string | null>;
      deleteGPGKey: (keyId: string) => Promise<boolean>;
      hasGPGKey: (keyId: string) => Promise<boolean>;
      saveSSHKeyPath: (identifier: string, keyPath: string) => Promise<void>;
      getSSHKeyPath: (identifier: string) => Promise<string | null>;
    };

    audit: {
      verify: (params: {
        repoPath?: string;
        policy: {
          bootstrapAnchor: string;
          ref?: string;
          strict?: boolean;
          mandateFourEyes?: boolean;
          protectedBranches?: string[];
        };
      }) => Promise<
        | {
            success: true;
            data: import("features/audit/services/verify/findings").FindingsResult;
          }
        | { success: false; error: string }
      >;
    };

    updates?: {
      check: (
        opts: import("shared/models/update-types").UpdateCheckOptions,
      ) => Promise<import("shared/models/update-types").UpdateCheckResult>;
      onMenuCheck: (callback: () => void) => () => void;
    };

    pdf?: {
      generateBuffer: (
        html: string,
        options: object,
      ) => Promise<{ success: boolean; data?: Buffer; error?: string }>;
      generateFile: (
        html: string,
        options: object,
        path: string,
      ) => Promise<{ success: boolean; data?: string; error?: string }>;
    };
  }

  interface ImportMeta {
    /**
     * Vite glob import. Compile-time macro — must be called as
     * `import.meta.glob("literal-pattern", { eager: true })` directly;
     * assigning it to a variable first disables the transform.
     */
    glob: (
      pattern: string,
      options?: { eager?: boolean },
    ) => Record<string, unknown>;
  }
}

export {};