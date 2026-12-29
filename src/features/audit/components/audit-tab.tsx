// ==================== AUDIT TAB ====================
// Main Audit/Version Control Tab
// Features:
// - Change detection and diff viewing
// - Git commit creation
// - Branch management
// - Configuration management

import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Box, Alert, Badge, Button, Tab, Tabs } from "@mui/material";
import type {
  AuditTabProps,
  AuditConfig,
  AuditData,
  PhaseChanges,
  CommitMessageData,
  CommitOptions,
  BranchInfo,
  GitValidation,
} from "../models/audit-types";
import {
  createDefaultAuditData,
  validateGitConfig,
  generateCommitMessage,
} from "../models/audit-types";
import { AuditToolbar } from "./audit-toolbar";
import { AuditSummary } from "./audit-summary";
import { PhaseDiffViewer } from "./phase-diff-viewer";
import { CommitDialog } from "./commit-dialog";
import { VerificationPanel } from "./verification-panel";
import type { VerificationEntry } from "shared";
import { AuditConfigDialog } from "./audit-config-dialog";
import { useAuditRepo } from "../hooks/useAuditRepo";
import { findVerificationCommits } from "../services/verification-commits";
import { useAuditProtection } from "../hooks/useAuditProtection";
import {
  fileDiffersFromHead,
  loadCommittedManifest,
  loadPreviousProjectFromGit,
  loadSigningState,
  repoRelativePath,
} from "../services/audit-prev-state";
import { commitSigning } from "../services/audit-signing-identity";
import { deriveAuditConfigFromGit, readGitDerivedInfo, signingFromGit } from "../services/derive-audit-config";
import { commitSigningMessage } from "./commit-signing-message";
import { diffService } from "../services/diff-service";
import { withFirstVersionChanges, withUnlistedChanges } from "../services/unlisted-changes";
import { loadRecentReasons } from "../services/recent-reasons";
import { useAuditHistory } from "../hooks/useAuditHistory";
import type { MigrateProjectFile } from "../services/audit-history";
import { AuditHistory } from "./audit-history";
import { toolChangeFacts, type ToolChangeFacts } from "../models/tool-reasons";
import type { RecentReason } from "../models/reason-templates";
import { createGitService } from "../services/git-service-renderer";
import { credentialService } from "../services/credential-service-renderer";
import type { Project } from "app/models/project-types";
import { AuditVerifyPanel } from "./audit-verify-panel";
import { DiscardChangesDialog } from "./discard-changes-dialog";
import { restoreProjectFile } from "../services/audit-discard";
import { runAcknowledge } from "../services/audit-acknowledge-flow";
import { createIpcFileIO } from "../services/audit-git-adapters";
import type { Finding } from "../services/verify/findings";

/** The project file as it lies on disk — what a commit takes; null when unreadable. */
async function readWorkingFile(filePath: string): Promise<string | null> {
  try {
    const res = await window.electron?.file?.readProject?.(filePath);
    return res?.success && typeof res.data === "string" ? res.data : null;
  } catch {
    return null;
  }
}



// ==================== COMPONENT ====================

/**
 * One tab instance per project. The tab keeps a local working copy of the
 * audit data with a debounced auto-save, and its re-sync from the project
 * skips a project without audit data (project.audit === undefined/null): on a
 * prop-only project swap the outgoing project's audit config stayed in the tab
 * and the next save wrote it into the incoming project. Keying by project id
 * makes a switch an unmount/mount, so project identity never changes inside
 * the view.
 */
export const AuditTab: React.FC<AuditTabProps> = (props) => (
  <AuditTabView key={props.project.id} {...props} />
);

const AuditTabView: React.FC<AuditTabProps> = ({
  project,
  onUpdate,
  onDirtyChange,
  onVerificationsChange,
  onReloadFromDisk,
  migrateProjectFile = asCommitted,
}) => {
  const { t } = useTranslation();

  // ==================== STATE ====================

  // Audit data (local working copy)
  const [auditData, setAuditData] = useState<AuditData>(() => {
    return project.audit ?? createDefaultAuditData();
  });

  // UI state
  const [isDirty, setIsDirty] = useState(false);
  const [showDetail, setShowDetail] = useState(false);

  // Dialog state
  const [showConfigDialog, setShowConfigDialog] = useState(false);
  const [showCommitDialog, setShowCommitDialog] = useState(false);

  // Git state
  const [currentBranch, setCurrentBranch] = useState<string>("main");
  const [branches, setBranches] = useState<BranchInfo[]>([]);
  const [isGitInitialized, setIsGitInitialized] = useState(false);

  // Changes
  const [changes, setChanges] = useState<PhaseChanges[]>([]);
  const [commitMessageData, setCommitMessageData] =
    useState<CommitMessageData | null>(null);
  // R-17 step 3b: the prefilled reasons of tool changes, the recent reasons
  const [toolChanges, setToolChanges] = useState<ToolChangeFacts>({});
  const [recentReasons, setRecentReasons] = useState<RecentReason[]>([]);

  // Errors
  const [error, setError] = useState<string | null>(null);

  // 0.21 item 43: the file has a committed state to restore (HEAD holds it).
  const [hasCommittedState, setHasCommittedState] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  // After a discard the reloaded project arrives with a later render; the
  // change list is detected again then.
  const redetectRef = useRef(false);

  // "Last committed" label. Since the churn fix strips audit.lastCommitState
  // from the on-disk file, this is derived from git on open (path-scoped to the
  // project file) and refreshed in-memory right after a commit.
  const [lastCommitDate, setLastCommitDate] = useState<string | undefined>(
    undefined,
  );

  // TARA verification (plan Phase 4, decision 25): which entry went in with
  // which commit — from git (pickaxe on the entry id), never stored.
  const [verificationCommits, setVerificationCommits] = useState<ReadonlyMap<string, string>>(new Map());
  const [commitReviewer, setCommitReviewer] = useState<string | undefined>(undefined);
  const verificationEntries = project.cybersecurityConcept?.verifications ?? [];

  // ==================== COMPUTED ====================

  const validation = useMemo(
    () => validateGitConfig(auditData.config),
    [auditData.config],
  );

  const hasChanges = changes.length > 0;
  const totalChangeCount = changes.reduce((sum, p) => sum + p.changeCount, 0);

  // ==================== GIT SERVICE ====================

  const gitService = useMemo(() => {
    // Git operations are handled by Electron main process via IPC
    return createGitService();
  }, []);

  /** The push URL of the repository's origin; null = none (no push). */
  const [originUrl, setOriginUrl] = useState<string | null>(null);
  /** The answer of the last "Add as origin" (refused, failed) — shown. */
  const [remoteNotice, setRemoteNotice] = useState<{ severity: "success" | "error"; text: string } | null>(null);
  const refreshOrigin = useCallback(async () => {
    const res = await gitService.getRemotes();
    const origin = res.success ? res.data?.find((r) => r.name === "origin") : undefined;
    setOriginUrl(origin?.refs.push || origin?.refs.fetch || null);
  }, [gitService]);

  // Discover the audit repo from the project file, bind it (bindProject), and
  // check .gitattributes. Until this resolves, the main process has no bound
  // repository — so git init/commit below are gated on it (see effect).
  const repo = useAuditRepo({
    id: project.id,
    filePath: project.filePath,
  });

  // Bound repo root, once discovery has resolved (shared by dialogs + checks).
  const repoRootValue =
    repo.outcome?.kind === "repo-ok" ||
    repo.outcome?.kind === "repo-needs-attributes"
      ? repo.outcome.repoRoot
      : undefined;

  // Local, token-free protection status of the audit line (signed / linear /
  // anchor tag) + the host-guidance checklist. Shared by the config dialog
  // (full panel) and the commit dialog (warning banner).
  const protection = useAuditProtection(
    repoRootValue,
    gitService,
    currentBranch,
  );

  // The signer manifest committed at HEAD — the one truth for signing, the
  // engine's (it checks each commit against its parent's manifest, never the
  // working tree). Re-read once git is ready, after each commit and when the
  // config dialog closes (signers may have been committed there).
  // Plus whether the history ever introduced it — the anchor, as
  // useAuditProtection reads it (one query, no second truth): once the
  // repository signs, every commit is signed, for every project in it (user
  // 2026-10-31).
  const [committedManifest, setCommittedManifest] = useState<string | null>(null);
  const [manifestTick, setManifestTick] = useState(0);
  useEffect(() => {
    if (!repoRootValue || !isGitInitialized) {
      setCommittedManifest(null);
      return;
    }
    let cancelled = false;
    void loadCommittedManifest((args) => gitService.raw(args)).then((m) => {
      if (!cancelled) setCommittedManifest(m);
    });
    return () => {
      cancelled = true;
    };
  }, [repoRootValue, isGitInitialized, gitService, manifestTick]);
  const manifestAnchored = !!protection.anchor;
  const { refresh: refreshProtection } = protection;
  /** After a commit or a config change: manifest and anchor read again. */
  const refreshSigningState = useCallback(() => {
    setManifestTick((n) => n + 1);
    void refreshProtection();
  }, [refreshProtection]);
  // The signing state of another branch (commit dialog, "existing branch").
  const loadBranchSigningState = useCallback(
    (ref: string) => loadSigningState((args) => gitService.raw(args), ref),
    [gitService],
  );
  const signingRequired = committedManifest !== null || manifestAnchored;

  // AVE v3 (0.21 item 36): "Acknowledge…" in the Verify panel — the entry in
  // .tara/audit-acknowledged.json as a signed, path-scoped audit: commit.
  const handleAcknowledge = useCallback(
    async (findings: Finding[], rationale: string): Promise<string | null> => {
      if (!repoRootValue) return t("audit.errors.repoNotBound", { defaultValue: "Audit repo not bound" });
      const res = await runAcknowledge(
        {
          fileIO: createIpcFileIO(),
          stage: (relPaths) => gitService.stage(relPaths),
          commit: (message, config, signCommit, relPaths) => gitService.commit(message, config, signCommit, relPaths),
        },
        { repoRoot: repoRootValue, config: auditData.config, findings, rationale },
      );
      if (!res.ok) return res.error;
      refreshSigningState();
      return null;
    },
    [repoRootValue, gitService, auditData.config, refreshSigningState, t],
  );

  // Signing required: the key path is hydrated on load only when the file had
  // signing on — fill it from git config (user.signingkey, gpg.format) when it
  // is still missing, in memory only.
  useEffect(() => {
    if (!signingRequired) return;
    const signing = auditData.config.signing;
    const format = signing?.format ?? "ssh";
    if (format === "ssh" ? signing?.sshSigningKeyPath : signing?.keyId) return;
    let cancelled = false;
    void readGitDerivedInfo({ raw: (args) => gitService.raw(args) }).then((info) => {
      if (cancelled || !info.signing) return;
      // the same rule as the settings dialog (0.21 item 38): without any key,
      // git's format and key — the field shows what git signs with
      setAuditData((prev) => {
        const current = prev.config.signing ?? { enabled: true, format: "ssh" as const };
        const next = signingFromGit(current, info.signing);
        if (JSON.stringify(next) === JSON.stringify(current)) return prev;
        return { ...prev, config: { ...prev.config, signing: next } };
      });
    });
    return () => {
      cancelled = true;
    };
  }, [signingRequired, auditData.config.signing, gitService]);

  // No remote in the project's settings (a file without an audit block — never
  // set up, or such a commit restored by "Discard changes"): fill the empty
  // fields from the bound repository's git config, in memory only — what the
  // settings dialog pre-fills anyway. Before, the tab warned "No remote
  // repository URL configured" until the dialog was opened and saved
  // (manual test 0.21, C7). Saved with the next settings save — not with a
  // commit, which would change the file it just committed.
  const repoBound = repo.outcome?.kind === "repo-ok" || repo.outcome?.kind === "repo-needs-attributes";
  const remoteMissing = !auditData.config.remoteUrl;
  // The warnings wait for that lookup — they flashed up and went away again.
  const [gitFillDone, setGitFillDone] = useState(false);
  const warningsSettled = !remoteMissing || gitFillDone || (repo.outcome != null && !repoBound);
  useEffect(() => {
    if (!repoBound || !remoteMissing) return;
    let cancelled = false;
    void readGitDerivedInfo({ raw: (args) => gitService.raw(args) }).then((info) => {
      if (cancelled) return;
      setGitFillDone(true);
      if (!info.remoteUrl) return;
      setAuditData((prev) => {
        const next = deriveAuditConfigFromGit(prev.config, info);
        return JSON.stringify(next) === JSON.stringify(prev.config) ? prev : { ...prev, config: next };
      });
    });
    return () => {
      cancelled = true;
    };
  }, [repoBound, remoteMissing, gitService]);

  // The commit message's Author trailer follows the configured author — the
  // message data is built when the tab opens, possibly before the author was
  // set (local-user-settings / git config), which left "Author: Unknown".
  // Also when the data is built again after the name was known: the change
  // detection reads the author of its own render ("Author: Unknown" in the
  // first commit of every example, 2026-12-24).
  useEffect(() => {
    const name = auditData.config.author.name;
    setCommitMessageData((prev) => (prev && name && prev.author !== name ? { ...prev, author: name } : prev));
  }, [auditData.config.author.name, commitMessageData]);

  // ==================== EFFECTS ====================

  // Sync from project when it changes
  useEffect(() => {
    if (!project.audit) return;

    if (project.audit.lastModified !== auditData.lastModified) {
      setAuditData(project.audit);
    }
  }, [project.audit?.lastModified]);

  // Update dirty state
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty]);

  // Detect changes on mount (no git needed — diffs in-memory project state).
  useEffect(() => {
    detectChanges();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize git state only AFTER the audit repo is discovered and bound
  // (useAuditRepo calls bindProject). Before that, the main GitService still
  // points at its default path, so committing/init would target the wrong dir.
  useEffect(() => {
    if (
      repo.outcome?.kind === "repo-ok" ||
      repo.outcome?.kind === "repo-needs-attributes"
    ) {
      initializeGit();
      // Now that the repo is bound, recompute the diff against the real HEAD.
      detectChanges();
      // ...and read the last commit date for this file straight from git.
      refreshLastCommitDate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo.outcome?.kind]);

  // ── Flush-on-unmount ───────────────────────────────────────────────────
  // A project switch (or leaving the Audit phase) unmounts this view. A change
  // still inside the debounce window would be dropped with the cleared timer,
  // so it is saved here through the handler the app pinned to this view's
  // project. Refs, because the cleanup is registered once.
  const flushRef = useRef({ isDirty, auditData, phaseStatus: project.phaseStatus, onUpdate });
  flushRef.current = { isDirty, auditData, phaseStatus: project.phaseStatus, onUpdate };
  useEffect(
    () => () => {
      const pending = flushRef.current;
      if (!pending.isDirty) return;
      pending.onUpdate({
        audit: pending.auditData,
        phaseStatus: pending.phaseStatus,
        lastModified: new Date().toISOString(),
      });
    },
    [],
  );

  // Auto-save when dirty (debounced)
  useEffect(() => {
    if (!isDirty) return;

    const timeoutId = setTimeout(() => {
      saveAuditData();
    }, 1000);

    return () => clearTimeout(timeoutId);
  }, [isDirty]);

  // ==================== GIT INITIALIZATION ====================

  const initializeGit = async () => {
    try {
      // Check if Git repo exists
      const isRepo = await gitService.isRepository();

      if (!isRepo) {
        // Initialize Git repository
        const initResult = await gitService.initRepository();
        if (!initResult.success) {
          setError(initResult.error || "Failed to initialize Git repository");
          return;
        }
      }

      setIsGitInitialized(true);

      // Get current branch
      const branch = await gitService.getCurrentBranch();
      if (branch) {
        setCurrentBranch(branch);
      }

      // Get all branches
      const branchesResult = await gitService.getBranches();
      if (branchesResult.success && branchesResult.data) {
        const branchInfos: BranchInfo[] = Object.entries(
          branchesResult.data.branches,
        ).map(([name, detail]) => ({
          name,
          current: detail.current,
          commit: detail.commit,
          label: detail.label,
        }));
        setBranches(branchInfos);
      }

      // The repository's origin — never added from the project's remoteUrl
      // without asking (0.22 item 35a): a project from someone else named
      // where the branch was pushed. The tab offers it (confirmRemote).
      await refreshOrigin();
    } catch (err) {
      console.error("Failed to initialize Git:", err);
      setError(
        t("audit.errors.gitInitFailed", {
          defaultValue: "Failed to initialize Git. Make sure Git is installed.",
        }),
      );
    }
  };

  // R-17 step 4a: the history of the file — read again after each commit
  const rawGit = useCallback((args: string[]) => gitService.raw(args), [gitService]);
  const history = useAuditHistory({
    raw: rawGit,
    repoRoot: isGitInitialized ? repoRootValue : undefined,
    filePath: project.filePath,
    // the app's migrations give projects (AuditTabProps keeps the type generic for the electron build)
    migrate: migrateProjectFile as MigrateProjectFile,
    refreshKey: lastCommitDate,
  });

  // ==================== CHANGE DETECTION ====================

  // R-17 step 3b: the reasons the last commits of this file gave — read when
  // the commit dialog opens, never stored
  useEffect(() => {
    const repoRoot =
      repo.outcome?.kind === "repo-ok" || repo.outcome?.kind === "repo-needs-attributes" ? repo.outcome.repoRoot : null;
    if (!showCommitDialog || !repoRoot || !project.filePath) return;
    let cancelled = false;
    void loadRecentReasons((args) => gitService.raw(args), repoRoot, project.filePath).then((reasons) => {
      if (!cancelled) setRecentReasons(reasons);
    });
    return () => {
      cancelled = true;
    };
  }, [showCommitDialog, repo.outcome, project.filePath, gitService]);

  const detectChanges = useCallback(async () => {
    try {
      // Previous state = the committed .tara.json at HEAD (null on the first
      // commit, when not in a repo, or before the repo is bound).
      let previousProject: Project | null = null;
      const repoRoot =
        repo.outcome?.kind === "repo-ok" ||
        repo.outcome?.kind === "repo-needs-attributes"
          ? repo.outcome.repoRoot
          : null;
      const filePath = project.filePath;
      if (repoRoot && filePath) {
        previousProject = await loadPreviousProjectFromGit(
          (args) => gitService.raw(args),
          repoRoot,
          filePath,
        );
      }

      setHasCommittedState(previousProject !== null);

      // Detect changes against the real previous state
      let detectedChanges = diffService.detectChanges(
        project as Project,
        previousProject,
      );
      // The file differs from HEAD: the changes the diff does not list go
      // into the commit by name, old → new (0.20 item 16) — also next to
      // listed ones. Nothing listed: "derived values" only when every
      // changed place is one, else "changes the audit diff does not list"
      // (review 2026-11-20); committable either way, or the repository
      // stays dirty for good.
      let onDisk: string | null | undefined;
      if (
        previousProject &&
        repoRoot &&
        filePath &&
        (await fileDiffersFromHead((args) => gitService.raw(args), repoRoot, filePath))
      ) {
        onDisk = await readWorkingFile(filePath);
        detectedChanges = withUnlistedChanges(detectedChanges, JSON.stringify(previousProject), onDisk, true);
      }
      // nothing committed yet: every value is new — also of the fields the
      // diff does not cover (second review, 2026-12-28)
      else if (!previousProject && repoRoot && filePath) {
        onDisk = await readWorkingFile(filePath);
        detectedChanges = withFirstVersionChanges(detectedChanges, onDisk);
      }

      // R-17 step 3b: the tool's changes (schema, catalogue stamp) — the file
      // that is committed when it differs, else the project in memory
      setToolChanges(toolChangeFacts(previousProject, parseJsonOr(onDisk, project)));
      setChanges(detectedChanges);

      // Generate commit message data
      if (detectedChanges.length > 0) {
        const messageData = diffService.generateCommitMessageData(
          detectedChanges,
          "Detail Review",
          auditData.config.author.name || "Unknown",
          {
            projectName: project.name ?? project.info?.name,
            projectId: project.id,
            // which TARA file — a repository can hold several
            ...(repoRoot && filePath ? { projectFile: repoRelativePath(repoRoot, filePath) } : {}),
          },
        );
        setCommitMessageData(messageData);
      } else {
        setCommitMessageData(null);
      }
    } catch (err) {
      console.error("Failed to detect changes:", err);
      setError(
        t("audit.errors.detectChangesFailed", {
          defaultValue: "Failed to detect changes",
        }),
      );
    }
  }, [project, repo.outcome, gitService, auditData.config.author.name]);

  // Derive the "last committed" date from git (the on-disk file no longer
  // carries audit.lastCommitState). Path-scoped to THIS project's file so it is
  // correct when a repo holds several projects. Runs only once the repo is bound.
  const refreshLastCommitDate = useCallback(async () => {
    const repoRoot =
      repo.outcome?.kind === "repo-ok" ||
      repo.outcome?.kind === "repo-needs-attributes"
        ? repo.outcome.repoRoot
        : null;
    const filePath = project.filePath;
    if (!repoRoot || !filePath) {
      setLastCommitDate(undefined);
      return;
    }
    const relPath = repoRelativePath(repoRoot, filePath);
    const res = await gitService.raw([
      "log",
      "-1",
      "--format=%cI",
      "--",
      relPath,
    ]);
    setLastCommitDate(
      res.success && res.data?.trim() ? res.data.trim() : undefined,
    );
  }, [repo.outcome, project.filePath, gitService]);

  const refreshVerificationCommits = useCallback(async () => {
    const repoRoot =
      repo.outcome?.kind === "repo-ok" ||
      repo.outcome?.kind === "repo-needs-attributes"
        ? repo.outcome.repoRoot
        : null;
    const filePath = project.filePath;
    if (!repoRoot || !filePath || verificationEntries.length === 0) {
      setVerificationCommits(new Map());
      return;
    }
    setVerificationCommits(
      await findVerificationCommits(
        (command) => gitService.raw(command),
        repoRoot,
        filePath,
        verificationEntries.map((e) => e.id),
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo.outcome, project.filePath, gitService, verificationEntries.map((e) => e.id).join(",")]);

  useEffect(() => {
    refreshVerificationCommits();
  }, [refreshVerificationCommits]);

  /** Commit dialog prefilled for a verification: round "Verification", Reviewed-by. */
  const handleCommitVerification = useCallback(
    (entry: VerificationEntry) => {
      if (!validation.canCommit || !hasChanges || !commitMessageData) {
        setError(
          t("audit.errors.cannotCommit", {
            defaultValue: "Cannot commit: Configuration incomplete or no changes detected",
          }),
        );
        return;
      }
      setCommitMessageData({ ...commitMessageData, round: "Verification" });
      setCommitReviewer(entry.reviewer);
      setShowCommitDialog(true);
    },
    [validation.canCommit, hasChanges, commitMessageData, t],
  );

  // ==================== DISCARD (0.21 item 43) ====================

  /** Restore the file to HEAD and load the project again; error text or null. */
  const handleDiscard = useCallback(async (): Promise<string | null> => {
    const filePath = project.filePath;
    if (!repoRootValue || !filePath || !onReloadFromDisk) return t("audit.errors.repoNotBound", { defaultValue: "Audit repo not bound" });
    // a pending save of the audit settings must not follow the reload
    setIsDirty(false);
    const res = await restoreProjectFile((root, rel) => gitService.restoreFile(root, rel), repoRootValue, filePath);
    if (!res.ok) return res.error;
    // The file is restored: close the dialog before the reload. Opening the
    // file may ask first (an older format → the conversion dialog), and this
    // modal dialog covered it so it could not be answered (manual test 0.21, C7).
    setShowDiscardDialog(false);
    redetectRef.current = true;
    await onReloadFromDisk();
    return null;
  }, [project.filePath, repoRootValue, onReloadFromDisk, gitService, t]);

  useEffect(() => {
    if (!redetectRef.current) return;
    redetectRef.current = false;
    void detectChanges();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project]);

  // ==================== HANDLERS ====================

  const handleRefresh = useCallback(() => {
    detectChanges();
  }, [detectChanges]);

  const handleOpenConfig = useCallback(() => {
    setShowConfigDialog(true);
  }, []);

  const handleSaveConfig = useCallback(
    async (config: AuditConfig) => {
      try {
        const updatedAuditData: AuditData = {
          ...auditData,
          config,
          lastModified: new Date().toISOString(),
        };

        setAuditData(updatedAuditData);
        setIsDirty(true);

        // Re-initialize Git with new config
        await initializeGit();
      } catch (err) {
        throw new Error("Failed to save configuration");
      }
    },
    [auditData],
  );

  const handleSaveCredential = useCallback(
    async (account: string, token: string) => {
      await credentialService.saveGitToken(account, token);
    },
    [],
  );

  const handleSaveGPGKey = useCallback(
    async (keyId: string, privateKey: string) => {
      await credentialService.saveGPGKey(keyId, privateKey);
    },
    [],
  );

  const handleOpenCommit = useCallback(() => {
    if (!validation.canCommit || !hasChanges) {
      setError(
        t("audit.errors.cannotCommit", {
          defaultValue: "Cannot commit: Configuration incomplete or no changes detected",
        }),
      );
      return;
    }
    setShowCommitDialog(true);
  }, [validation.canCommit, hasChanges, t]);

  /** "Add as origin…": the main process shows the URL and adds it only when confirmed (0.22 item 35a). */
  const handleConfirmRemote = useCallback(async () => {
    const url = auditData.config.remoteUrl;
    if (!url) return;
    const res = await gitService.confirmRemote(url);
    if (res.success) {
      setRemoteNotice({ severity: "success", text: t("audit.remote.added", { url, defaultValue: "{{url}} added as origin." }) });
      await refreshOrigin();
    } else if (res.error !== "canceled") {
      setRemoteNotice({
        severity: "error",
        text: t("audit.remote.failed", { error: res.error, defaultValue: "The remote was not added: {{error}}" }),
      });
    }
  }, [auditData.config.remoteUrl, gitService, refreshOrigin, t]);

  const handleCommit = useCallback(
    async (options: CommitOptions) => {
      try {
        setError(null);

        // Resolve the project file relative to the bound audit repo. The
        // audit commit is scoped to THIS path — never the whole index.
        const repoRoot =
          repo.outcome?.kind === "repo-ok" ||
          repo.outcome?.kind === "repo-needs-attributes"
            ? repo.outcome.repoRoot
            : null;
        const filePath = project.filePath;
        if (!repoRoot || !filePath) {
          throw new Error(
            "Audit repo not bound yet — cannot determine the project file to commit",
          );
        }
        const relPath = repoRelativePath(repoRoot, filePath);

        // Signing, decided on the branch the commit GOES TO (commitSigning):
        // its committed manifest and anchor — an existing other branch is
        // checked out only below, a new branch starts at HEAD. With a
        // manifest the commit is signed whatever the switch or the box say;
        // a signature needs a key and an authorized author email. Read here
        // as the final check; the dialog showed the same before.
        const targetRef =
          options.createBranch || !options.branchName ? "HEAD" : options.branchName;
        const { manifest: committed, anchored } = await loadSigningState(
          (args) => gitService.raw(args),
          targetRef,
        );
        const signingConfig = auditData.config.signing;
        const signingFormat = signingConfig?.format ?? (auditData.config.gpg?.enabled ? "gpg" : "ssh");
        const signingKeyId = signingConfig?.keyId ?? auditData.config.gpg?.keyId;
        const decision = commitSigning({
          committedManifest: committed,
          anchored,
          signCommit: options.signCommit,
          signingEnabled: signingConfig?.enabled ?? auditData.config.gpg?.enabled ?? false,
          format: signingFormat,
          sshSigningKeyPath: signingConfig?.sshSigningKeyPath,
          keyId: signingKeyId,
          authorEmail: auditData.config.author.email,
        });
        if (decision.problem) {
          throw new Error(commitSigningMessage(t, decision.problem, auditData.config.author.email));
        }
        const commitConfig: AuditConfig = decision.sign
          ? {
              ...auditData.config,
              signing: {
                ...(signingConfig ?? {}),
                enabled: true,
                format: signingFormat,
                ...(signingKeyId ? { keyId: signingKeyId } : {}),
              },
            }
          : auditData.config;

        // Stage only the project file (path-scoped)
        const stageResult = await gitService.stage([relPath]);
        if (!stageResult.success) {
          throw new Error(
            stageResult.error ||
              t("audit.errors.stageFailed", { defaultValue: "Failed to stage changes" }),
          );
        }

        // Create or checkout branch if needed
        if (options.createBranch) {
          const createResult = await gitService.createBranch(
            options.branchName,
            true,
          );
          if (!createResult.success) {
            throw new Error(
              createResult.error ||
                t("audit.errors.createBranchFailed", { defaultValue: "Failed to create branch" }),
            );
          }
        } else if (options.branchName !== currentBranch) {
          const checkoutResult = await gitService.checkoutBranch(
            options.branchName,
          );
          if (!checkoutResult.success) {
            throw new Error(
              checkoutResult.error ||
                t("audit.errors.checkoutBranchFailed", { defaultValue: "Failed to checkout branch" }),
            );
          }
        }

        // Commit — path-scoped
        const commitResult = await gitService.commit(
          options.message,
          commitConfig,
          decision.sign,
          [relPath],
        );

        if (!commitResult.success || !commitResult.data) {
          throw new Error(
            commitResult.error ||
              t("audit.errors.commitFailed", { defaultValue: "Commit failed" }),
          );
        }
        refreshSigningState();

        // Push if requested
        if (options.pushAfterCommit && originUrl) {
          const pushResult = await gitService.push(
            "origin",
            options.branchName,
            auditData.config,
          );
          if (!pushResult.success) {
            // Don't fail on push error, just warn
            console.warn("Push failed:", pushResult.error);
            setError(
              t("audit.errors.pushFailedAfterCommit", {
                defaultValue: "Commit succeeded, but push failed: {{error}}",
                error: pushResult.error,
              }),
            );
          }
        }

        // Update audit data with commit state
        const updatedAuditData: AuditData = {
          ...auditData,
          lastCommitState: {
            commitHash: commitResult.data.commit,
            commitDate: new Date().toISOString(),
            branchName: options.branchName,
            message: options.message,
            roundName: options.roundName,
            affectedPhases: changes.map((c) => c.phaseLabel),
            batchSize: totalChangeCount,
          },
          config: auditData.config,
          lastModified: new Date().toISOString(),
        };

        setAuditData(updatedAuditData);
        // Reflect the just-made commit immediately, without a git round-trip.
        setLastCommitDate(updatedAuditData.lastCommitState?.commitDate);

        // Save to project — the commit state only. The configuration stays the
        // project's: what the tab filled in from git lives in memory only
        // (see the git fill above), and writing it here changed the file right
        // after its commit — every example needed a second commit for
        // "audit: null → { config … }" (0.21 examples, user 2026-12-24). A
        // project whose file has no audit block keeps none (commitStateOnly —
        // the app knows the file's block; the tab sees local settings too).
        if (project.audit) {
          onUpdate({
            audit: { ...updatedAuditData, config: project.audit.config },
            phaseStatus: project.phaseStatus,
            lastModified: new Date().toISOString(),
            commitStateOnly: true,
          });
        }

        // Refresh
        setCurrentBranch(options.branchName);
        await initializeGit();
        detectChanges();
        refreshVerificationCommits();
        setCommitReviewer(undefined);

        setShowCommitDialog(false);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : t("audit.errors.commitFailed", { defaultValue: "Commit failed" });
        setError(message);
        throw err; // Re-throw to be caught by CommitDialog
      }
    },
    [
      gitService,
      auditData,
      currentBranch,
      changes,
      totalChangeCount,
      project.phaseStatus,
      onUpdate,
      detectChanges,
      refreshVerificationCommits,
      refreshSigningState,
      t,
    ],
  );

  const saveAuditData = useCallback(() => {
    onUpdate({
      audit: auditData,
      phaseStatus: project.phaseStatus,
      lastModified: new Date().toISOString(),
    });
    setIsDirty(false);
  }, [auditData, project.phaseStatus, onUpdate]);

  // ==================== RENDER ====================


  // ==================== SUB-TABS (0.22 item 41) ====================
  // Changes · History · Verification · Trail check — one at a time; a
  // sub-tab only when it applies (the conditions the sections had before).
  const showHistory = !!repoRootValue && isGitInitialized;
  const showVerification = !!onVerificationsChange && !!project.verification;
  const showTrail = !!(auditData.config.signing?.enabled || signingRequired);
  const changeTotal = changes.reduce((n, phase) => n + phase.changeCount, 0);
  const [trailOpenFindings, setTrailOpenFindings] = useState<number | null>(null);
  const [chosenSubTab, setChosenSubTab] = useState<AuditSubTab>(readSubTab);
  const available: Record<AuditSubTab, boolean> = {
    changes: true,
    history: showHistory,
    verification: showVerification,
    trail: showTrail,
  };
  // the chosen one when it applies, else Changes
  const activeSubTab: AuditSubTab = available[chosenSubTab] ? chosenSubTab : "changes";
  const selectSubTab = (tab: AuditSubTab) => {
    setChosenSubTab(tab);
    writeSubTab(tab);
  };

  return (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Toolbar */}
      <AuditToolbar
        hasChanges={hasChanges}
        changeCount={totalChangeCount}
        isConfigured={validation.isConfigured}
        canCommit={validation.canCommit && hasChanges && isGitInitialized}
        onOpenConfig={handleOpenConfig}
        onToggleDetail={() => setShowDetail(!showDetail)}
        onCommit={handleOpenCommit}
        onRefresh={handleRefresh}
        {...(onReloadFromDisk && repoRootValue && project.filePath && hasCommittedState
          ? { onDiscard: () => setShowDiscardDialog(true) }
          : {})}
        showDetail={showDetail}
        currentBranch={currentBranch}
      />

      {showDiscardDialog && repoRootValue && project.filePath && (
        <DiscardChangesDialog
          changes={changes}
          fileLabel={repoRelativePath(repoRootValue, project.filePath)}
          onCancel={() => setShowDiscardDialog(false)}
          onConfirm={handleDiscard}
        />
      )}

      {/* Error Alert */}
      {error && (
        <Box sx={{ px: 2, pt: 2 }}>
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        </Box>
      )}

      {/* Audit repo status (discovery) */}
      {repo.outcome?.kind === "not-a-repo" && (
        <Box sx={{ px: 2, pt: 2 }}>
          <Alert
            severity="warning"
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => repo.initRepo()}
                disabled={repo.loading}
              >
                {t("audit.repo.init", {
                  defaultValue: "Initialize audit repo here",
                })}
              </Button>
            }
          >
            {t("audit.repo.notARepo", {
              defaultValue:
                "This project file is not inside a Git repository. Initialize one to enable the audit trail.",
            })}
          </Alert>
        </Box>
      )}

      {repo.outcome?.kind === "repo-needs-attributes" && (
        <Box sx={{ px: 2, pt: 2 }}>
          <Alert
            severity="warning"
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => repo.applyAttributes()}
                disabled={repo.loading}
              >
                {t("audit.repo.setAttributes", {
                  defaultValue: "Set .gitattributes",
                })}
              </Button>
            }
          >
            {t("audit.repo.needsAttributes", {
              defaultValue:
                "The audit repo does not enforce canonical .tara.json handling (LF/text). Set .gitattributes to avoid diff noise.",
            })}
          </Alert>
        </Box>
      )}

      {(repo.outcome?.kind === "repo-ok" ||
        repo.outcome?.kind === "repo-needs-attributes") &&
        !repo.outcome.hooks.ok && (
          <Box sx={{ px: 2, pt: 2 }}>
            <Alert
              severity="warning"
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => repo.applyHooks(auditData.config)}
                  disabled={repo.loading}
                >
                  {t("audit.repo.installHooks", {
                    defaultValue: "Install git hooks",
                  })}
                </Button>
              }
            >
              {t("audit.repo.needsHooks", {
                defaultValue:
                  "The audit repo has no local commit-message hook. Install it to catch malformed audit commits early — including from the command line.",
              })}
            </Alert>
          </Box>
        )}

      {repo.error && (
        <Box sx={{ px: 2, pt: 2 }}>
          <Alert severity="error">{repo.error}</Alert>
        </Box>
      )}

      {/* Configuration Warning */}
      {!validation.isConfigured && (
        <Box sx={{ px: 2, pt: 2 }}>
          <Alert severity="warning">
            {t("audit.warnings.notConfigured", {
              defaultValue:
                "Git configuration incomplete. Please configure Git settings before committing.",
            })}
          </Alert>
        </Box>
      )}

      {/* Commit-blocking errors — surfaced so a disabled commit button always
          has a visible reason (these are the reasons canCommit is false). */}
      {validation.isConfigured && validation.errors.length > 0 && (
        <Box sx={{ px: 2, pt: 2 }}>
          {validation.errors.map((err, i) => (
            <Alert key={i} severity="error" sx={{ mb: 1 }}>
              {err}
            </Alert>
          ))}
        </Box>
      )}

      {/* Validation Warnings */}
      {validation.warnings.length > 0 && warningsSettled && (
        <Box sx={{ px: 2, pt: 2 }}>
          {validation.warnings.map((warning, i) => (
            <Alert key={i} severity="warning" sx={{ mb: 1 }}>
              {warning}
            </Alert>
          ))}
        </Box>
      )}

      {/* The project names a remote the repository does not have (0.22 item
          35a): offered, never added without the confirmation in the main
          process's dialog; push stays off until then. */}
      {isGitInitialized && !originUrl && auditData.config.remoteUrl && (
        <Box sx={{ px: 2, pt: 2 }}>
          <Alert
            severity="info"
            data-testid="audit-remote-offer"
            action={
              <Button color="inherit" size="small" onClick={() => void handleConfirmRemote()} data-testid="audit-remote-add">
                {t("audit.remote.add", { defaultValue: "Add as origin…" })}
              </Button>
            }
          >
            {t("audit.remote.offer", {
              url: auditData.config.remoteUrl,
              defaultValue:
                "The project names the remote {{url}}, the repository has no origin. Push stays off until you add it — check the address first.",
            })}
          </Alert>
        </Box>
      )}
      {remoteNotice && (
        <Box sx={{ px: 2, pt: 2 }}>
          <Alert severity={remoteNotice.severity} onClose={() => setRemoteNotice(null)} data-testid="audit-remote-notice">
            {remoteNotice.text}
          </Alert>
        </Box>
      )}

      {/* Main Content — one sub-tab at a time (0.22 item 41, user 2026-12-29):
          the notices above concern the whole tab and stay; a sub-tab shows
          only when it applies. Every panel stays mounted (hidden), so a run
          Verify or an open history survives switching. */}
      <Tabs
        value={activeSubTab}
        onChange={(_e, v: AuditSubTab) => selectSubTab(v)}
        sx={{ px: 2, borderBottom: 1, borderColor: "divider", minHeight: 40 }}
        data-testid="audit-subtabs"
      >
        <Tab
          value="changes"
          sx={{ minHeight: 40 }}
          data-testid="audit-subtab-changes"
          label={`${t("audit.subtabs.changes", { defaultValue: "Changes" })}${changeTotal > 0 ? ` (${changeTotal})` : ""}`}
        />
        {showHistory && (
          <Tab
            value="history"
            sx={{ minHeight: 40 }}
            data-testid="audit-subtab-history"
            label={`${t("audit.subtabs.history", { defaultValue: "History" })}${
              history.entries.length > 0 ? ` (${history.entries.length}${history.hasMore ? "+" : ""})` : ""
            }`}
          />
        )}
        {showVerification && (
          <Tab
            value="verification"
            sx={{ minHeight: 40 }}
            data-testid="audit-subtab-verification"
            label={`${t("audit.subtabs.verification", { defaultValue: "Verification" })}${
              verificationEntries.length > 0 ? ` (${verificationEntries.length})` : ""
            }`}
          />
        )}
        {showTrail && (
          <Tab
            value="trail"
            sx={{ minHeight: 40 }}
            data-testid="audit-subtab-trail"
            label={
              trailOpenFindings ? (
                <Badge color="warning" variant="dot" data-testid="audit-subtab-trail-mark" sx={{ "& .MuiBadge-badge": { right: -6 } }}>
                  {t("audit.subtabs.trail", { defaultValue: "Trail check" })}
                </Badge>
              ) : (
                t("audit.subtabs.trail", { defaultValue: "Trail check" })
              )
            }
          />
        )}
      </Tabs>
      <Box
        sx={{
          flexGrow: 1,
          overflow: "auto",
          p: 2,
        }}
      >
        <Box hidden={activeSubTab !== "changes"} data-testid="audit-subpanel-changes">
          {showDetail ? (
            <PhaseDiffViewer changes={changes} />
          ) : (
            <AuditSummary
              changes={changes}
              commitMessageData={commitMessageData}
              lastCommitDate={lastCommitDate}
            />
          )}
        </Box>

        {/* R-17 step 4a: the [TARA] commits of this file, their reasons and changes */}
        {showHistory && repoRootValue && (
          <Box hidden={activeSubTab !== "history"} data-testid="audit-subpanel-history">
            <AuditHistory
              entries={history.entries}
              loading={history.loading}
              hasMore={history.hasMore}
              error={history.error}
              onLoadMore={history.loadMore}
              loadChanges={history.loadChanges}
              projectFile={project.filePath ? repoRelativePath(repoRootValue, project.filePath) : undefined}
            />
          </Box>
        )}

        {/* TARA verification (ISO/SAE 21434 RQ-09-07, decision 25) */}
        {showVerification && project.verification && onVerificationsChange && (
          <Box hidden={activeSubTab !== "verification"} data-testid="audit-subpanel-verification">
            <VerificationPanel
              entries={verificationEntries}
              currentStateHash={project.verification.currentStateHash}
              checklist={project.verification.checklist}
              projectVersion={project.verification.projectVersion}
              defaultReviewer={auditData.config.author.name}
              commits={verificationCommits}
              gitAvailable={isGitInitialized}
              onChange={onVerificationsChange}
              onCommit={handleCommitVerification}
            />
          </Box>
        )}

        {/* Audit trail verification — also when the repository signs (signer
            manifest committed or anchored) while the file's switch is off: the
            settings show signing as on then, so must the tab (manual test 0.21 F1) */}
        {showTrail && (
          <Box hidden={activeSubTab !== "trail"} data-testid="audit-subpanel-trail">
            <AuditVerifyPanel
              repoRoot={repoRootValue}
              anchor={protection.anchor}
              branch={currentBranch}
              onAcknowledge={handleAcknowledge}
              acknowledgeAs={
                auditData.config.author.name && auditData.config.author.email
                  ? `${auditData.config.author.name} <${auditData.config.author.email}>`
                  : undefined
              }
              onOpenFindings={setTrailOpenFindings}
            />
          </Box>
        )}
      </Box>

      {/* Config Dialog */}
      <AuditConfigDialog
        open={showConfigDialog}
        config={auditData.config}
        onSave={handleSaveConfig}
        onClose={() => {
          setShowConfigDialog(false);
          refreshSigningState();
        }}
        onSaveCredential={handleSaveCredential}
        onSaveGPGKey={handleSaveGPGKey}
        gitService={gitService}
        repoRoot={repoRootValue}
        protection={protection}
        signingRequired={signingRequired}
      />

      {/* Commit Dialog */}
      {commitMessageData && (
        <CommitDialog
          open={showCommitDialog}
          config={auditData.config}
          branches={branches}
          currentBranch={currentBranch}
          commitMessageData={commitMessageData}
          onCommit={handleCommit}
          onClose={() => {
            setShowCommitDialog(false);
            setCommitReviewer(undefined);
          }}
          protection={protection}
          committedManifest={committedManifest}
          manifestAnchored={manifestAnchored}
          loadBranchSigningState={loadBranchSigningState}
          initialReviewer={commitReviewer}
          toolChanges={toolChanges}
          recentReasons={recentReasons}
          pushTarget={originUrl}
        />
      )}
    </Box>
  );
};

export default AuditTab;

/** The parsed JSON text, or the fallback when there is none or it does not parse. */
function parseJsonOr(text: string | null | undefined, fallback: unknown): unknown {
  if (!text) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

/** Without the app's migrations: both versions of the file compared as committed. */
const asCommitted = (before: unknown | null, after: unknown) => ({
  before: (before ?? null) as Project | null,
  after: after as Project,
});

// ==================== SUB-TAB OF THE SESSION ====================

type AuditSubTab = "changes" | "history" | "verification" | "trail";
const SUB_TABS: readonly AuditSubTab[] = ["changes", "history", "verification", "trail"];
const SUB_TAB_KEY = "taraflow.audit.subTab";

/** The sub-tab chosen last in this session (sessionStorage); Changes by default. */
function readSubTab(): AuditSubTab {
  try {
    const v = sessionStorage.getItem(SUB_TAB_KEY);
    return SUB_TABS.includes(v as AuditSubTab) ? (v as AuditSubTab) : "changes";
  } catch {
    return "changes";
  }
}

function writeSubTab(tab: AuditSubTab): void {
  try {
    sessionStorage.setItem(SUB_TAB_KEY, tab);
  } catch {
    // no session storage — the choice lasts while the tab is open
  }
}
