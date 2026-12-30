// ==================== COMMIT DIALOG ====================
// Dialog for creating Git commits
// Features:
// - Branch selection (existing or auto-increment)
// - Custom branch name input
// - Round name selection
// - A reason per changed tab (R-17, commit-reasons-editor) — the message is
//   built from them and shown as a read-only preview; tool changes come
//   prefilled where certain (derived values only), offered otherwise; the
//   catalogue offers recent reasons and the project's
//   templates, the audit configuration can make reasons optional
// - Push option

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  Select,
  MenuItem,
  Box,
  Typography,
  Divider,
  Checkbox,
  Alert,
  CircularProgress,
} from "@mui/material";
import {
  Commit as CommitIcon,
  Cancel as CancelIcon,
} from "@mui/icons-material";
import type {
  AuditConfig,
  CommitOptions,
  BranchInfo,
  RoundName,
} from "../models/audit-types";
import {
  getAllRoundNames,
  roundDisplayLabel,
  generateCommitMessage,
} from "../models/audit-types";
import type { CommitMessageData } from "../models/audit-types";
import type { AuditProtection } from "../hooks/useAuditProtection";
import { AuditProtectionPanel } from "./audit-protection-panel";
import { commitSigning } from "../services/audit-signing-identity";
import { commitSigningMessage } from "./commit-signing-message";
import { changesByTab } from "../models/change-tabs";
import type { TabReason } from "../models/commit-reasons";
import {
  blockingDraftProblems,
  usableProjectTemplates,
  type ReasonDraft,
  type RecentReason,
} from "../models/reason-templates";
import { toolReasons, type ToolChangeFacts } from "../models/tool-reasons";
import { ALL_TABS, CommitReasonsEditor, type ReasonDraftKey } from "./commit-reasons-editor";

// ==================== PROPS ====================

interface CommitDialogProps {
  open: boolean;
  config: AuditConfig;
  branches: BranchInfo[];
  currentBranch: string;
  commitMessageData: CommitMessageData;
  onCommit: (options: CommitOptions) => Promise<void>;
  onClose: () => void;
  /** Local protection status — shows a warning banner when a check fails. */
  protection?: AuditProtection;
  /** Prefilled reviewer (Reviewed-by trailer), e.g. of a TARA verification. */
  initialReviewer?: string;
  /**
   * The signer manifest committed at HEAD (null = none) — with one every
   * commit is signed (commitSigning, the engine's rule).
   */
  committedManifest?: string | null;
  /** The history introduced the manifest (anchor): signing stays required. */
  manifestAnchored?: boolean;
  /**
   * The signing state of another branch — "existing branch" commits there,
   * so its manifest and anchor decide (the two props above are the current
   * branch's).
   */
  loadBranchSigningState?: (ref: string) => Promise<{ manifest: string | null; anchored: boolean }>;
  /** What the file at HEAD says about tool changes — the prefilled reasons (R-17 step 3b). */
  toolChanges?: ToolChangeFacts;
  /** The reasons recently given for this project file (git log). */
  recentReasons?: readonly RecentReason[];
  /**
   * The push URL of the repository's origin — set by the user or confirmed
   * in the main-process dialog (0.22 item 35a). Without one there is no push:
   * the project's remoteUrl alone never decides where the branch goes.
   */
  pushTarget?: string | null;
}

// ==================== COMPONENT ====================

export const CommitDialog: React.FC<CommitDialogProps> = ({
  open,
  config,
  branches,
  currentBranch,
  commitMessageData,
  onCommit,
  onClose,
  initialReviewer,
  protection,
  committedManifest: currentManifest = null,
  manifestAnchored: currentAnchored = false,
  loadBranchSigningState,
  toolChanges,
  recentReasons,
  pushTarget = null,
}) => {
  const { t } = useTranslation();

  // ==================== STATE ====================

  const [branchMode, setBranchMode] = useState<
    "current" | "existing" | "custom"
  >("current");
  const [selectedBranch, setSelectedBranch] = useState<string>(currentBranch);

  // The branch the commit goes to decides (review 2026-10-31): the current
  // one — also for a new branch, which starts at HEAD — or the chosen
  // existing one, whose manifest and anchor are loaded.
  const targetBranch = branchMode === "existing" ? selectedBranch : currentBranch;
  const [otherBranchState, setOtherBranchState] = useState<{
    ref: string;
    manifest: string | null;
    anchored: boolean;
  } | null>(null);
  useEffect(() => {
    if (targetBranch === currentBranch || !loadBranchSigningState) return;
    let cancelled = false;
    void loadBranchSigningState(targetBranch).then((state) => {
      if (!cancelled) setOtherBranchState({ ref: targetBranch, ...state });
    });
    return () => {
      cancelled = true;
    };
  }, [targetBranch, currentBranch, loadBranchSigningState]);
  const onOtherBranch = targetBranch !== currentBranch;
  const otherLoaded = otherBranchState?.ref === targetBranch;
  const committedManifest = onOtherBranch ? (otherLoaded ? otherBranchState!.manifest : null) : currentManifest;
  const manifestAnchored = onOtherBranch ? (otherLoaded ? otherBranchState!.anchored : false) : currentAnchored;
  // Until the other branch is read, no commit (the decision is not known).
  const signingStatePending = onOtherBranch && !!loadBranchSigningState && !otherLoaded;

  // A repository that signs (manifest at HEAD, or introduced in its history)
  // verifies every later commit: signing is required — box on and locked.
  const signingRequired = committedManifest !== null || manifestAnchored;
  const signingEnabled =
    signingRequired || (config.signing?.enabled ?? config.gpg?.enabled ?? false);
  const signingFormat = config.signing?.format ?? (config.gpg?.enabled ? "gpg" : "ssh");

  const [customBranchName, setCustomBranchName] = useState<string>("");
  const [roundName, setRoundName] = useState<string>(commitMessageData.round);
  const [reviewer, setReviewer] = useState<string>("");
  // R-17: a reason per changed tab (or one for all) — the message is built from them
  const [drafts, setDrafts] = useState<Partial<Record<ReasonDraftKey, ReasonDraft>>>({});
  const [sameForAll, setSameForAll] = useState<boolean>(false);
  const [pushAfterCommit, setPushAfterCommit] = useState<boolean>(true);
  const [isCommitting, setIsCommitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [signCommit, setSignCommit] = useState<boolean>(signingEnabled);

  // The same decision the commit handler makes — shown before the click.
  const signingDecision = commitSigning({
    committedManifest,
    anchored: manifestAnchored,
    signCommit,
    signingEnabled: config.signing?.enabled ?? config.gpg?.enabled ?? false,
    format: signingFormat,
    sshSigningKeyPath: config.signing?.sshSigningKeyPath,
    keyId: config.signing?.keyId ?? config.gpg?.keyId,
    authorEmail: config.author?.email ?? "",
  });

  // ==================== COMPUTED ====================

  const allRoundNames = getAllRoundNames(config);

  // ==================== EFFECTS ====================

  // The changed tabs and the reason given for each (R-17)
  const tabs = useMemo(() => changesByTab(commitMessageData.changes), [commitMessageData.changes]);
  const oneForAll = sameForAll && tabs.length > 1;
  const draftOf = (tab: TabReason["tab"]): ReasonDraft => (oneForAll ? drafts[ALL_TABS] : drafts[tab]) ?? { text: "", categories: [] };
  const reasonsRequired = config.reasonsRequired !== false;
  const projectTemplates = useMemo(() => usableProjectTemplates(config.reasonTemplates), [config.reasonTemplates]);
  const reasons: TabReason[] = tabs.map((tab) => {
    const draft = draftOf(tab.tab);
    return { tab: tab.tab, count: tab.count, text: draft.text, categories: draft.categories };
  });
  const reasonsComplete = tabs.every((tab) => blockingDraftProblems(draftOf(tab.tab), reasonsRequired).length === 0);
  // The reasons of tool changes (migration, derived values, regeneration) —
  // the drafts the dialog opens with
  const prefill = useMemo(
    () =>
      toolReasons(tabs, toolChanges ?? {}, {
        migration: (from, to) =>
          t("audit.commit.reasons.prefill.migration", { from, to, defaultValue: "Migration from schema {{from}} to {{to}}" }),
        derived: () => t("audit.commit.reasons.template.derived", { defaultValue: "Derived values recalculated by TARAflow" }),
        regeneration: (versions) =>
          t("audit.commit.reasons.prefill.regeneration", {
            versions,
            defaultValue: "Threats regenerated with the threat catalogue ({{versions}})",
          }),
        textConversion: (language) =>
          t("audit.commit.reasons.prefill.textConversion", {
            language,
            defaultValue: "Threat texts converted into the project language ({{language}})",
          }),
        language: (language) =>
          t("audit.commit.reasons.prefill.language", {
            language,
            defaultValue: "Project language for the threat texts: {{language}}",
          }),
      }),
    [tabs, toolChanges, t],
  );

  // The message: built from round, reviewer and reasons — a preview, not edited
  // by hand (the reasons are where the analyst writes; R-17 design §5)
  const commitMessage = generateCommitMessage({
    ...commitMessageData,
    round: roundName,
    reviewer: reviewer || undefined,
    ...(tabs.length > 0 ? { reasons } : {}),
    ...(tabs.length > 0 && !reasonsRequired ? { reasonsNotRequired: true } : {}),
  });

  // Reset state when the dialog opens — only then: the Audit tab hands in a
  // new config object after its git lookups, and a reset on every new prop
  // wiped what the analyst had typed (review of the other instance,
  // 2026-12-28). Round and reviewer are set before the dialog opens.
  const wasOpen = useRef(false);
  useEffect(() => {
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    if (!opening) return;
    setBranchMode("current");
    setSelectedBranch(currentBranch);
    setCustomBranchName("");
    setRoundName(commitMessageData.round);
    setReviewer(initialReviewer ?? "");
    setPushAfterCommit(!!pushTarget);
    setSignCommit(signingEnabled);
    setDrafts(prefill.drafts);
    setSameForAll(false);
    setError(null);
  }, [open, currentBranch, commitMessageData.round, config, initialReviewer, signingEnabled, prefill]);

  // ==================== HANDLERS ====================

  const handleCommit = async () => {
    setError(null);
    setIsCommitting(true);

    try {
      // Determine branch name
      let branchName = currentBranch;
      let createBranch = false;

      if (branchMode === "existing") {
        branchName = selectedBranch;
      } else if (branchMode === "custom") {
        if (!customBranchName.trim()) {
          setError(
            t("audit.commit.customBranchRequired", {
              defaultValue: "Custom branch name is required",
            }),
          );
          setIsCommitting(false);
          return;
        }
        branchName = customBranchName.trim();
        createBranch = true;
      }

      // Validate branch name
      if (createBranch && !isValidBranchName(branchName)) {
        setError(
          t("audit.commit.invalidBranchName", {
            defaultValue:
              "Invalid branch name. Use only alphanumeric characters, hyphens, and slashes.",
          }),
        );
        setIsCommitting(false);
        return;
      }

      const options: CommitOptions = {
        branchName,
        createBranch,
        message: commitMessage,
        roundName,
        signCommit: signingRequired || signCommit,
        pushAfterCommit: pushAfterCommit && !!pushTarget,
        reviewer: reviewer || undefined,
      };

      await onCommit(options);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("audit.errors.commitFailed", { defaultValue: "Commit failed" }),
      );
    } finally {
      setIsCommitting(false);
    }
  };

  // ==================== RENDER ====================

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {t("audit.commit.title", { defaultValue: "Create Commit" })}
      </DialogTitle>

      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3, pt: 1 }}>
          {/* Audit-trail protection warning (only when a local check fails) */}
          {protection && (
            <AuditProtectionPanel protection={protection} variant="banner" />
          )}

          {/* Signing problem — known before the click (commitSigning) */}
          {signingDecision.problem && (
            <Alert severity="error" data-testid="commit-signing-problem">
              {commitSigningMessage(t, signingDecision.problem, config.author?.email ?? "")}
            </Alert>
          )}

          {/* Error Alert */}
          {error && (
            <Alert severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          {/* Branch Selection */}
          <FormControl component="fieldset">
            <FormLabel component="legend">
              {t("audit.commit.branchSelection", {
                defaultValue: "Branch Selection",
              })}
            </FormLabel>
            <RadioGroup
              value={branchMode}
              onChange={(e) => setBranchMode(e.target.value as any)}
            >
              {/* Current Branch */}
              <FormControlLabel
                value="current"
                control={<Radio />}
                label={
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Typography variant="body2">
                      {t("audit.commit.currentBranch", {
                        defaultValue: "Current Branch:",
                      })}
                    </Typography>
                    <Typography
                      variant="body2"
                      fontFamily="monospace"
                      fontWeight="medium"
                    >
                      {currentBranch}
                    </Typography>
                  </Box>
                }
              />

              {/* Existing Branch */}
              {branches.length > 1 && (
                <FormControlLabel
                  value="existing"
                  control={<Radio />}
                  label={
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography variant="body2">
                        {t("audit.commit.existingBranch", {
                          defaultValue: "Existing Branch:",
                        })}
                      </Typography>
                      <Select
                        value={selectedBranch}
                        onChange={(e) => setSelectedBranch(e.target.value)}
                        size="small"
                        disabled={branchMode !== "existing"}
                        sx={{ minWidth: 200 }}
                      >
                        {branches.map((branch) => (
                          <MenuItem key={branch.name} value={branch.name}>
                            {branch.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </Box>
                  }
                />
              )}

              {/* Custom Branch */}
              <FormControlLabel
                value="custom"
                control={<Radio />}
                label={
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Typography variant="body2">
                      {t("audit.commit.customBranch", {
                        defaultValue: "Custom Branch:",
                      })}
                    </Typography>
                    <TextField
                      value={customBranchName}
                      onChange={(e) => setCustomBranchName(e.target.value)}
                      placeholder="feature/my-branch"
                      size="small"
                      disabled={branchMode !== "custom"}
                      sx={{ minWidth: 200 }}
                    />
                  </Box>
                }
              />
            </RadioGroup>
          </FormControl>

          <Divider />

          {/* Round Name Selection */}
          <FormControl fullWidth>
            <FormLabel>
              {t("audit.commit.roundName", { defaultValue: "Round Name" })}
            </FormLabel>
            <Select
              value={roundName}
              onChange={(e) => setRoundName(e.target.value)}
              size="small"
            >
              {allRoundNames.map((round) => (
                <MenuItem key={round.id} value={round.label}>
                  {roundDisplayLabel(round, (k, f) =>
                    t(k, { defaultValue: f }),
                  )}
                  {round.isCustom && (
                    <Typography
                      component="span"
                      variant="caption"
                      color="text.secondary"
                      sx={{ ml: 1 }}
                    >
                      {t("audit.commit.customRound", { defaultValue: "(custom)" })}
                    </Typography>
                  )}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Reviewer (Optional) */}
          <TextField
            label={t("audit.commit.reviewer", {
              defaultValue: "Reviewer (optional)",
            })}
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
            size="small"
            fullWidth
            placeholder={t("audit.commit.reviewerPlaceholder", {
              defaultValue: "Enter reviewer name",
            })}
          />

          <Divider />

          {/* Reasons per changed tab (R-17) */}
          {tabs.length > 0 && (
            <CommitReasonsEditor
              tabs={tabs}
              drafts={drafts}
              onDraftChange={(key, draft) => setDrafts((prev) => ({ ...prev, [key]: draft }))}
              sameForAll={sameForAll}
              onSameForAllChange={setSameForAll}
              projectTemplates={projectTemplates}
              recentReasons={recentReasons}
              required={reasonsRequired}
              suggestions={prefill.suggestions}
            />
          )}

          <Divider />

          {/* Commit Message — read-only preview */}
          <FormControl fullWidth>
            <FormLabel>
              {t("audit.commit.messagePreview", { defaultValue: "Commit message (preview)" })}
            </FormLabel>
            <TextField
              value={commitMessage}
              multiline
              rows={12}
              fullWidth
              InputProps={{ readOnly: true }}
              inputProps={{ "data-testid": "commit-message-preview" }}
              sx={{
                fontFamily: "monospace",
                fontSize: "0.875rem",
                "& textarea": {
                  fontFamily: "monospace",
                },
              }}
            />
          </FormControl>

          <Divider />

          {/* Options */}
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            {/* Push Option */}
            {pushTarget && (
              <FormControlLabel
                control={
                  <Checkbox
                    checked={pushAfterCommit}
                    onChange={(e) => setPushAfterCommit(e.target.checked)}
                    inputProps={{ "data-testid": "commit-push" } as React.InputHTMLAttributes<HTMLInputElement>}
                  />
                }
                label={t("audit.commit.pushTo", {
                  url: pushTarget,
                  defaultValue: "Push to {{url}} after commit",
                })}
              />
            )}

            {/* GPG Signing */}
            {signingEnabled && (
              <FormControlLabel
                control={
                  <Checkbox
                    checked={signingRequired || signCommit}
                    disabled={signingRequired}
                    onChange={(e) => setSignCommit(e.target.checked)}
                    data-testid="commit-sign-checkbox"
                  />
                }
                label={
                  signingRequired
                    ? t("audit.commit.signCommitRequired", {
                        defaultValue: "Sign commit — required, this repository has a signer manifest",
                      })
                    : t("audit.commit.signCommit", {
                        format: signingFormat.toUpperCase(),
                        defaultValue: "Sign commit ({{format}})",
                      })
                }
              />
            )}
          </Box>
        </Box>
      </DialogContent>

      <DialogActions>
        <Button
          onClick={onClose}
          disabled={isCommitting}
          startIcon={<CancelIcon />}
        >
          {t("common.cancel", { defaultValue: "Cancel" })}
        </Button>
        <Button
          onClick={handleCommit}
          disabled={
            isCommitting ||
            !commitMessage.trim() ||
            !reasonsComplete ||
            !!signingDecision.problem ||
            signingStatePending
          }
          variant="contained"
          color="primary"
          startIcon={
            isCommitting ? <CircularProgress size={20} /> : <CommitIcon />
          }
        >
          {isCommitting
            ? t("audit.commit.committing", { defaultValue: "Committing..." })
            : pushAfterCommit
              ? t("audit.commit.commitAndPush", {
                  defaultValue: "Commit & Push",
                })
              : t("audit.commit.commit", { defaultValue: "Commit" })}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ==================== HELPERS ====================

/**
 * Validate Git branch name
 * Rules: alphanumeric, hyphens, underscores, forward slashes
 * No spaces, special characters, or consecutive dots
 */
function isValidBranchName(name: string): boolean {
  // Basic validation
  if (!name || name.trim() === "") return false;
  
  // Git branch name rules
  const invalidChars = /[~^:?*\[\]\\@{}\s]/;
  const consecutiveDots = /\.\./;
  const endsWithDot = /\.$/;
  const startsWithDot = /^\./;
  
  if (invalidChars.test(name)) return false;
  if (consecutiveDots.test(name)) return false;
  if (endsWithDot.test(name)) return false;
  if (startsWithDot.test(name)) return false;
  
  return true;
}

export default CommitDialog;
