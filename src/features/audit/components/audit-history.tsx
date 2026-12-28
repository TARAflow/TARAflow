// ==================== AUDIT TAB — HISTORY OF THE FILE (R-17 step 4a) ====================
// The `[TARA]` commits of the project file (audit-commit-reasons-design.md §6):
// round, date, author, signature, reviewer and the reasons per tab; a commit
// before R-17 with its message. "Show changes" rebuilds what the commit
// changed — the file at <c>^ against <c>, grouped by tab — on demand.

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Box, Button, Chip, CircularProgress, Collapse, Paper, Typography } from "@mui/material";
import { ExpandMore as ExpandMoreIcon, ExpandLess as ExpandLessIcon, History as HistoryIcon } from "@mui/icons-material";
import type { CommitChanges, HistoryEntry, PreviousVersion, SignatureCode } from "../services/audit-history";
import { ownCategoryName } from "../models/reason-templates";
import { PhaseDiffViewer } from "./phase-diff-viewer";

interface AuditHistoryProps {
  entries: readonly HistoryEntry[];
  loading: boolean;
  hasMore: boolean;
  /** The last read failed — shown; the list stays. */
  error?: string | null;
  onLoadMore: () => void;
  loadChanges: (hash: string, path?: string) => Promise<CommitChanges | null>;
  /** The project file relative to the repository — for the git command in the note. */
  projectFile?: string;
}

export const AuditHistory: React.FC<AuditHistoryProps> = ({ entries, loading, hasMore, error, onLoadMore, loadChanges, projectFile }) => {
  const { t } = useTranslation();
  return (
    <Box sx={{ mt: 3 }} data-testid="audit-history">
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
        <HistoryIcon fontSize="small" color="action" />
        <Typography variant="subtitle1">{t("audit.history.title", { defaultValue: "History of this file" })}</Typography>
        {loading && <CircularProgress size={16} />}
      </Box>
      {error && (
        <Alert severity="error" sx={{ mb: 1 }} data-testid="audit-history-error">
          {t("audit.history.readFailed", { error, defaultValue: "The history could not be read from git: {{error}}" })}
        </Alert>
      )}
      {!loading && !error && entries.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          {t("audit.history.empty", { defaultValue: "No audit commit of this file yet." })}
        </Typography>
      )}
      <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
        {entries.map((entry) => (
          <HistoryItem key={entry.hash} entry={entry} loadChanges={loadChanges} projectFile={projectFile} />
        ))}
      </Box>
      {hasMore && (
        <Button size="small" onClick={onLoadMore} disabled={loading} sx={{ mt: 1 }} data-testid="audit-history-more">
          {t("audit.history.more", { defaultValue: "Load older commits" })}
        </Button>
      )}
    </Box>
  );
};

const SIGNATURE_COLOR: Record<SignatureCode, "success" | "default" | "error" | "warning"> = {
  G: "success",
  U: "success",
  N: "default",
  B: "error",
  R: "error",
  E: "warning",
  X: "warning",
  Y: "warning",
};

const HistoryItem: React.FC<{
  entry: HistoryEntry;
  loadChanges: (hash: string, path?: string) => Promise<CommitChanges | null>;
  projectFile?: string;
}> = ({ entry, loadChanges, projectFile }) => {
  const file = entry.path ?? projectFile;
  const { t } = useTranslation();
  const [showMessage, setShowMessage] = useState(false);
  const [changes, setChanges] = useState<CommitChanges | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const short = entry.hash.slice(0, 8);
  const tabLabel = (id: string, label: string) => t(`audit.commit.reasons.tab.${id}`, { defaultValue: label });
  const categoryLabel = (c: string) =>
    c.startsWith("x-") ? ownCategoryName(c) : t(`audit.commit.reasons.category.${c}`, { defaultValue: c });

  const toggleChanges = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (changes !== undefined) return;
    setBusy(true);
    try {
      setChanges(await loadChanges(entry.hash, entry.path));
    } catch {
      setChanges(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} data-testid={`audit-history-${short}`}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Typography variant="body2" fontWeight="medium">
          {entry.round}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {formatDate(entry.date)} · {entry.author}
          {entry.reviewer ? ` · ${t("audit.history.reviewedBy", { name: entry.reviewer, defaultValue: "reviewed by {{name}}" })}` : ""}
        </Typography>
        <Typography variant="caption" fontFamily="monospace" color="text.secondary">
          {short}
        </Typography>
        {entry.path && projectFile && entry.path !== projectFile && (
          <Typography variant="caption" color="text.secondary" data-testid={`audit-history-path-${short}`}>
            {t("audit.history.asPath", { path: entry.path, defaultValue: "as {{path}}" })}
          </Typography>
        )}
        <Chip
          size="small"
          variant="outlined"
          color={SIGNATURE_COLOR[entry.signature]}
          label={t(`audit.history.signature.${entry.signature}`, { defaultValue: signatureFallback(entry.signature) })}
          data-testid={`audit-history-signature-${short}`}
        />
      </Box>

      {entry.oldFormat ? (
        <Box sx={{ mt: 0.5 }}>
          <Typography variant="caption" color="text.secondary">
            {t("audit.history.oldFormat", { defaultValue: "Commit before reasons per tab — its message:" })}
          </Typography>
          <Button size="small" onClick={() => setShowMessage((v) => !v)} data-testid={`audit-history-message-${short}`}>
            {showMessage
              ? t("audit.history.hideMessage", { defaultValue: "Hide message" })
              : t("audit.history.showMessage", { defaultValue: "Show message" })}
          </Button>
          <Collapse in={showMessage} unmountOnExit>
            <Box component="pre" sx={{ fontSize: "0.75rem", whiteSpace: "pre-wrap", m: 0, maxHeight: 240, overflow: "auto" }}>
              {entry.message}
            </Box>
          </Collapse>
        </Box>
      ) : (
        <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
          {entry.reasons.map((r) => {
            const count = entry.changedTabs.find((c) => c.id === r.tab)?.count;
            return (
              <li key={r.tab} data-testid={`audit-history-reason-${short}-${r.tab}`}>
                <Typography variant="body2" component="span" fontWeight="medium">
                  {tabLabel(r.tab, r.label)}
                  {count !== undefined ? ` (${count})` : ""}:
                </Typography>{" "}
                <Typography variant="body2" component="span" color={r.text ? "text.primary" : "text.secondary"}>
                  {r.text ||
                    (entry.reasonsNotRequired
                      ? t("audit.history.notRequired", { defaultValue: "no reason (not required)" })
                      : t("audit.history.noReason", { defaultValue: "no reason line" }))}
                </Typography>
                {r.categories.map((c) => (
                  <Chip key={c} size="small" label={categoryLabel(c)} sx={{ ml: 0.5, height: 18 }} />
                ))}
              </li>
            );
          })}
        </Box>
      )}

      <Button
        size="small"
        onClick={() => void toggleChanges()}
        endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        sx={{ mt: 0.5 }}
        data-testid={`audit-history-changes-${short}`}
      >
        {open
          ? t("audit.history.hideChanges", { defaultValue: "Hide changes of this commit" })
          : t("audit.history.showChanges", { defaultValue: "Changes of this commit" })}
      </Button>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ mt: 1 }} data-testid={`audit-history-changes-body-${short}`}>
          {busy && <CircularProgress size={18} />}
          {!busy && changes === null && (
            <Alert severity="warning">
              {t("audit.history.changesUnreadable", { defaultValue: "The file could not be read at this commit." })}
            </Alert>
          )}
          {!busy && changes && (
            <>
              <PreviousNote previous={changes.previous} />
              {changes.tabs.length === 0 && changes.previous.kind !== "unreadable" && (
                <Typography variant="body2" color="text.secondary">
                  {t("audit.history.noChanges", { defaultValue: "No change of the analysis found." })}
                </Typography>
              )}
              {changes.tabs.map((tab) => (
                <Box key={tab.tab} sx={{ mb: 1 }}>
                  <Typography variant="body2" fontWeight="medium" data-testid={`audit-history-tab-${short}-${tab.tab}`}>
                    {tabLabel(tab.tab, tab.label)}:{" "}
                    {t("audit.commit.reasons.count", {
                      count: tab.count,
                      added: tab.added,
                      modified: tab.modified,
                      deleted: tab.deleted,
                      defaultValue: "{{count}} changed — {{added}} new, {{modified}} changed, {{deleted}} deleted",
                    })}
                  </Typography>
                  <Box sx={{ maxHeight: 320, overflow: "auto" }}>
                    <PhaseDiffViewer changes={tab.phases} />
                  </Box>
                </Box>
              ))}
              <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
                {t("audit.history.rebuiltNote", {
                  command: `git diff ${changes.previous.kind === "renamed" ? "-M " : ""}${short}^ ${short} -- ${
                    changes.previous.kind === "renamed" ? `${changes.previous.from} ` : ""
                  }${file ?? "<file>"}`,
                  defaultValue: "Rebuilt by TARAflow from the two versions of the file; the git diff is the truth: {{command}}",
                })}
              </Typography>
            </>
          )}
        </Box>
      </Collapse>
    </Paper>
  );
};

/** What the parent held of the file — new, renamed, unreadable (second review, 2026-12-28). */
const PreviousNote: React.FC<{ previous: PreviousVersion }> = ({ previous }) => {
  const { t } = useTranslation();
  if (previous.kind === "same") return null;
  if (previous.kind === "unreadable")
    return (
      <Alert severity="warning" data-testid="audit-history-previous-unreadable">
        {t("audit.history.previousUnreadable", {
          defaultValue: "The version before this commit could not be read — the changes cannot be rebuilt. The git diff below shows them.",
        })}
      </Alert>
    );
  const text =
    previous.kind === "renamed"
      ? t("audit.history.renamed", { from: previous.from, defaultValue: "Renamed in this commit from {{from}} — compared with the file under its old name." })
      : previous.kind === "root"
        ? t("audit.history.rootCommit", { defaultValue: "First commit of the repository — every value is new." })
        : t("audit.history.firstVersion", { defaultValue: "File added in this commit — every value is new." });
  return (
    <Typography variant="caption" color="text.secondary" component="div" data-testid={`audit-history-previous-${previous.kind}`}>
      {text}
    </Typography>
  );
};

function signatureFallback(code: SignatureCode): string {
  switch (code) {
    case "G":
    case "U":
      return "signed";
    case "N":
      return "not signed";
    case "B":
      return "bad signature";
    case "R":
      return "signed, key revoked";
    case "X":
    case "Y":
      return "signed, expired";
    default:
      return "signature not checked";
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}
