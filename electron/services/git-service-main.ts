// ==================== GIT SERVICE ====================
// Git operations using simple-git
// Handles: status, commit, push, branch management

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { simpleGit, type SimpleGit, type SimpleGitOptions } from "simple-git";
import type {
  GitStatus,
  GitCommitResult,
  GitBranchSummary,
  GitPushResult,
  GitLogSummary,
  GitRemote,
  GitOperationResult,
} from "audit/models/git-types";
import type { AuditConfig } from "audit/models/audit-types";
import { credentialService } from "./credential-service-main";
import { resolveGitSigning, signingFromConfig } from "./git-signing";
import { userGitEnvironment, withSshBatchMode } from "./git-environment";
import { pushAuthConfig, sshKeyProblem, storedUrlRepair } from "./git-push-auth";
import { inspectSshKey } from "./ssh-key-inspect";
import { branchNameRefusal, confirmedRemoteUrlRefusal, literalPaths, remoteNameRefusal, remoteUrlRefusal } from "../ipc/git-arg-checks";

// ==================== GIT SERVICE ====================

export class GitService {
  /** Fixed-argument operations (commit, push, …) — with the user's git environment. */
  private git: SimpleGit;
  /** The renderer's read-only calls (git:raw) — no user environment (roadmap 0.20). */
  private plain: SimpleGit;
  private repoPath: string;
  private options: Partial<SimpleGitOptions>;

  constructor(repoPath: string) {
    this.repoPath = repoPath;

    const options: Partial<SimpleGitOptions> = {
      baseDir: repoPath,
      binary: "git",
      maxConcurrentProcesses: 6,
    };

    // The user's git variables (SSH command, askpass, CA certificates, config
    // through the environment) reach commit and push — git-environment.ts.
    const user = userGitEnvironment();
    this.options = options;
    this.git = simpleGit({ ...options, ...user.options }).env(user.env);
    this.plain = simpleGit(options);
  }

  // ==================== REPOSITORY INIT ====================

  /**
   * Initialize Git repository if not already initialized
   */
  async initRepository(): Promise<GitOperationResult<void>> {
    try {
      const isRepo = await this.git.checkIsRepo();
      if (!isRepo) {
        await this.git.init();
        return { success: true };
      }
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: `Failed to initialize repository: ${error}`,
      };
    }
  }

  /**
   * Check if repository is initialized
   */
  async isRepository(): Promise<boolean> {
    try {
      return await this.git.checkIsRepo();
    } catch (error) {
      return false;
    }
  }

  // ==================== STATUS ====================

  /**
   * Get current repository status
   */
  async getStatus(): Promise<GitOperationResult<GitStatus>> {
    try {
      const status = (await this.git.status()) as GitStatus;
      return { success: true, data: status };
    } catch (error) {
      return {
        success: false,
        error: `Failed to get status: ${error}`,
      };
    }
  }

  /**
   * Check if working directory is clean
   */
  async isClean(): Promise<boolean> {
    try {
      const status = await this.git.status();
      return status.isClean();
    } catch (error) {
      return false;
    }
  }

  // ==================== COMMIT ====================

  /**
   * Stage the given paths (relative to the repo root). Never `git add .` —
   * an audit commit must be scoped to the project file, so a pre-staged
   * foreign file can't be swept in.
   */
  async stage(relPaths: string[]): Promise<GitOperationResult<void>> {
    try {
      // repo-relative, no option, literal (git-arg-checks.ts, 0.22 item 35a)
      const checked = literalPaths(relPaths);
      if ("refused" in checked) return { success: false, error: `refused: ${checked.refused}` };
      await this.git.add(checked.paths);
      return { success: true };
    } catch (error) {
      return { success: false, error: `Failed to stage changes: ${error}` };
    }
  }

  /**
   * Commit — PATH-SCOPED (partial commit). Only `relPaths` are committed;
   * anything else already in the index is deliberately ignored. Refuses an
   * empty pathspec, so a whole-index audit commit is structurally impossible.
   *
   * @param message      - Commit message
   * @param config       - Audit configuration (author + signing)
   * @param signThisCommit - per-commit signing toggle (from CommitOptions.signCommit)
   * @param relPaths     - repo-relative pathspec (the project file)
   */
  async commit(
    message: string,
    config: AuditConfig,
    signThisCommit: boolean = true,
    relPaths: string[],
  ): Promise<GitOperationResult<GitCommitResult>> {
    try {
      if (!Array.isArray(relPaths) || !relPaths.length) {
        return {
          success: false,
          error:
            "Refusing to commit without a pathspec — audit commits must be path-scoped",
        };
      }
      // repo-relative, no option, literal (git-arg-checks.ts, 0.22 item 35a)
      const checked = literalPaths(relPaths);
      if ("refused" in checked) return { success: false, error: `refused: ${checked.refused}` };

      await this.git.addConfig("user.name", config.author.name);
      await this.git.addConfig("user.email", config.author.email);

      // Signing: one decision, both formats, per-commit toggle honoured.
      const decision = resolveGitSigning(
        signingFromConfig(config),
        signThisCommit,
      );
      for (const [key, value] of decision.config) {
        await this.git.addConfig(key, value);
      }

      // Partial commit of exactly relPaths — simple-git emits
      // `git commit <relPaths…> --file=<msg file>`, which commits only those
      // paths and ignores the rest of the index. Config-level gpgsign still
      // applies. The message goes through a file, not `-m`: one argument is
      // limited to 128 KB on Linux, and the audit message of a large change
      // (SmokeDetector, 0.21 examples) failed with spawn E2BIG.
      const dir = await mkdtemp(join(tmpdir(), "taraflow-commit-"));
      try {
        const file = join(dir, "COMMIT_MSG");
        await writeFile(file, message, "utf8");
        const result = (await this.git.commit([], checked.paths, {
          "--file": file,
        })) as GitCommitResult;
        return { success: true, data: result };
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    } catch (error) {
      return { success: false, error: `Failed to commit: ${error}` };
    }
  }

  // ==================== BRANCHES ====================

  /**
   * Get all branches
   */
  async getBranches(): Promise<GitOperationResult<GitBranchSummary>> {
    try {
      const branches = (await this.git.branchLocal()) as GitBranchSummary;
      return { success: true, data: branches };
    } catch (error) {
      return {
        success: false,
        error: `Failed to get branches: ${error}`,
      };
    }
  }

  /**
   * Get current branch name
   */
  async getCurrentBranch(): Promise<string | null> {
    try {
      const branch = await this.git.revparse(["--abbrev-ref", "HEAD"]);
      return branch.trim();
    } catch (error) {
      console.error("Failed to get current branch:", error);
      return null;
    }
  }

  /**
   * Create new branch
   * @param branchName - Name of the new branch
   * @param checkout - Switch to new branch after creation (default: true)
   */
  async createBranch(
    branchName: string,
    checkout: boolean = true,
  ): Promise<GitOperationResult<void>> {
    const refused = branchNameRefusal(branchName);
    if (refused) return { success: false, error: `refused: ${refused}` };
    try {
      if (checkout) {
        await this.git.checkoutLocalBranch(branchName);
      } else {
        await this.git.branch([branchName]);
      }
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: `Failed to create branch: ${error}`,
      };
    }
  }

  /**
   * Switch to existing branch
   * @param branchName - Branch to checkout
   */
  async checkoutBranch(branchName: string): Promise<GitOperationResult<void>> {
    const refused = branchNameRefusal(branchName);
    if (refused) return { success: false, error: `refused: ${refused}` };
    try {
      // a branch only: `git checkout <name>` with the name of a file resets
      // that file's changes (review 2026-12-29) — the branch must exist, and
      // `git switch` never takes a path
      if (!(await this.branchExists(branchName))) {
        return { success: false, error: `Failed to checkout branch: no branch ${branchName}` };
      }
      await this.git.raw(["switch", "--no-guess", branchName]);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: `Failed to checkout branch: ${error}`,
      };
    }
  }

  /**
   * Check if branch exists
   * @param branchName - Branch name to check
   */
  async branchExists(branchName: string): Promise<boolean> {
    try {
      const branches = await this.git.branchLocal();
      return branches.all.includes(branchName);
    } catch (error) {
      return false;
    }
  }

  // ==================== REMOTE ====================

  /**
   * Add remote repository
   * @param name - Remote name (e.g., "origin")
   * @param url - Remote URL
   */
  async addRemote(
    name: string,
    url: string,
    opts: { confirmed?: boolean } = {},
  ): Promise<GitOperationResult<void>> {
    // a confirmed URL (main-process dialog, git-handlers git:confirmRemote)
    // may also be a local or network path
    const refused = remoteNameRefusal(name) ?? (opts.confirmed ? confirmedRemoteUrlRefusal(url) : remoteUrlRefusal(url));
    if (refused) return { success: false, error: `refused: ${refused}` };
    try {
      await this.git.addRemote(name, url);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: `Failed to add remote: ${error}`,
      };
    }
  }

  /**
   * Get remote repositories
   */
  async getRemotes(): Promise<GitOperationResult<GitRemote[]>> {
    try {
      const remotes = (await this.git.getRemotes(true)) as GitRemote[];
      return { success: true, data: remotes };
    } catch (error) {
      return {
        success: false,
        error: `Failed to get remotes: ${error}`,
      };
    }
  }

  /**
   * Check if remote exists
   * @param name - Remote name
   */
  async remoteExists(name: string): Promise<boolean> {
    try {
      const remotes = await this.git.getRemotes();
      return remotes.some((r) => r.name === name);
    } catch (error) {
      return false;
    }
  }

  // ==================== PUSH ====================

  /**
   * Push to remote
   * @param remote - Remote name (default: "origin")
   * @param branch - Branch name (current branch if not specified)
   * @param config - Audit configuration (for authentication)
   */
  async push(
    remote: string = "origin",
    branch?: string,
    config?: AuditConfig,
  ): Promise<GitOperationResult<GitPushResult>> {
    const refused = remoteNameRefusal(remote) ?? (branch !== undefined && branch !== "" ? branchNameRefusal(branch) : null);
    if (refused) return { success: false, error: `refused: ${refused}` };
    try {
      // Get current branch if not specified
      if (!branch) {
        const currentBranch = await this.getCurrentBranch();
        if (!currentBranch) {
          return {
            success: false,
            error: "Could not determine current branch",
          };
        }
        branch = currentBranch;
      }

      // The push URL of the remote — and, if an earlier push stored a token
      // in it (before 0.20 the token was written into the URL and never
      // removed), the URL without it.
      const remotes = await this.git.getRemotes(true);
      const remoteObj = remotes.find((r) => r.name === remote);
      const repaired = storedUrlRepair(remoteObj?.refs.push);
      if (repaired) await this.git.remote(["set-url", remote, repaired]);
      const remoteUrl = repaired ?? remoteObj?.refs.push;

      // Credentials for this one call (git-push-auth.ts): the token as an
      // HTTP header, the key of the SSH key field as core.sshCommand — never
      // stored in the repository.
      const token =
        config?.auth.method === "pat" && config.auth.patAccount
          ? await credentialService.getGitToken(config.auth.patAccount)
          : null;
      const user = userGitEnvironment();
      // the key path checked first (0.20.1): a .pub, a missing file … is not
      // applied, and the push does not run with another key instead
      const keyPath = config?.auth.method === "ssh" ? config.auth.sshKeyPath?.trim() : undefined;
      const sshKeyStatus =
        keyPath && !user.env.GIT_SSH_COMMAND && !user.env.GIT_SSH ? (await inspectSshKey(keyPath)).status : undefined;
      const auth = pushAuthConfig({
        method: config?.auth.method,
        token,
        sshKeyPath: config?.auth.sshKeyPath,
        sshKeyStatus,
        remoteUrl,
        env: user.env,
      });
      if (auth.sshKeySkipped && auth.sshKeySkipped !== "environment") {
        return { success: false, error: sshKeyProblem(auth.sshKeySkipped, keyPath ?? "") };
      }
      // ssh never asks (git-environment.ts): the key's core.sshCommand carries
      // BatchMode itself — a GIT_SSH_COMMAND would override it, so only
      // without the key does the environment get one
      const keyApplied = auth.config.some((c) => c.startsWith("core.sshCommand="));
      const env = keyApplied ? user : await withSshBatchMode(user, this.repoPath);
      const git = simpleGit({ ...this.options, ...env.options, ...(auth.config.length ? { config: auth.config } : {}) }).env(env.env);

      // Push with upstream tracking
      const result = await git.push([remote, branch, "--set-upstream"]);

      // Transform simple-git result to our GitPushResult
      const transformedResult: GitPushResult = {
        pushed: result.pushed || [],
        branch: result.branch,
        //update: result.update,
        repo: result.repo,
        ref: result.ref,
      };

      return { success: true, data: transformedResult };
    } catch (error) {
      return {
        success: false,
        error: `Failed to push: ${error}`,
      };
    }
  }

  // ==================== LOG ====================

  /**
   * Get commit history
   * @param maxCount - Maximum number of commits (default: 10)
   */
  async getLog(
    maxCount: number = 10,
  ): Promise<GitOperationResult<GitLogSummary>> {
    try {
      const log = await this.git.log({ maxCount });
      // Transform simple-git LogResult to our GitLogSummary
      const transformedLog: GitLogSummary = {
        all: [...log.all].map((entry) => ({
          hash: entry.hash,
          date: entry.date,
          message: entry.message,
          author_name: entry.author_name,
          author_email: entry.author_email,
          body: entry.body,
          refs: entry.refs,
        })),
        total: log.total,
        latest: log.latest
          ? {
              hash: log.latest.hash,
              date: log.latest.date,
              message: log.latest.message,
              author_name: log.latest.author_name,
              author_email: log.latest.author_email,
              body: log.latest.body,
              refs: log.latest.refs,
            }
          : null,
      };

      return { success: true, data: transformedLog };
    } catch (error) {
      return {
        success: false,
        error: `Failed to get log: ${error}`,
      };
    }
  }

  /**
   * Get latest commit
   */
  async getLatestCommit(): Promise<GitOperationResult<any>> {
    try {
      const log = await this.git.log({ maxCount: 1 });
      if (log.all.length === 0) {
        return { success: false, error: "No commits found" };
      }
      return { success: true, data: log.all[0] };
    } catch (error) {
      return {
        success: false,
        error: `Failed to get latest commit: ${error}`,
      };
    }
  }

  // ==================== UTILITY ====================

  /**
   * Get repository root path
   */
  getRepoPath(): string {
    return this.repoPath;
  }

  /**
   * Execute custom git command
   * @param command - Git command arguments
   */
  async raw(command: string[]): Promise<GitOperationResult<string>> {
    try {
      // policy-checked in git-handlers.ts (read-only); no user environment
      const result = await this.plain.raw(command);
      return { success: true, data: result };
    } catch (error) {
      return {
        success: false,
        error: `Git command failed: ${error}`,
      };
    }
  }
}

// ==================== FACTORY ====================

/**
 * Create GitService instance for a repository path
 */
export function createGitService(repoPath: string): GitService {
  return new GitService(repoPath);
}