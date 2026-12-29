// ==================== AuditVerifyPanel ====================
// Self-contained "Verify audit trail" panel. Runs the full Audit Verification
// Engine (via the audit:verify IPC) and renders the findings in plain language.
//
//   <AuditVerifyPanel repoRoot={…} anchor={protection.anchor} branch={…}
//                     onAcknowledge={…} acknowledgeAs="Name <email>" />
//
// UX: lead with a one-line purpose + a Verify button; the engine's technical
// description lives behind an info tooltip; Strict and the provenance (ref,
// anchor, engine version) sit in the button's row. After a run,
// a big plain-language verdict is shown, and each finding is rendered as a
// human title + an actionable hint (the stable rule code is kept, but secondary,
// for auditors and the CLI). Plain-language text comes from finding-explanations.
// AVE v3: a row whose rule can be acknowledged offers "Acknowledge…" — the
// rationale goes through `onAcknowledge` (the tab writes
// .tara/audit-acknowledged.json in a signed audit: commit), then the panel
// verifies again.
//
// Lives at: src/features/audit/components/audit-verify-panel.tsx

import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  AlertTitle,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Link,
  List,
  ListItem,
  ListItemText,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  CheckCircleOutline as PassIcon,
  ErrorOutline as FailIcon,
  ExpandMore as ExpandMoreIcon,
  InfoOutlined as InfoIcon,
} from "@mui/icons-material";
import { useAuditVerify } from "../hooks/useAuditVerify";
import type { Finding, Severity } from "../services/verify/findings";
import { findingRows, type FindingRow } from "../services/verify/finding-rows";
import { createGitService } from "../services/git-service-renderer";
import { explainFinding } from "../services/verify/finding-explanations";
import { isAcknowledgeable } from "../services/verify/acknowledgements";

interface AuditVerifyPanelProps {
  repoRoot: string | undefined;
  anchor: string | null;
  branch: string;
  /**
   * AVE v3: acknowledge the findings of one row with a rationale (the tab
   * writes the file and makes the signed audit: commit). Resolves to an error
   * text or null. Without it no row offers "Acknowledge…".
   */
  onAcknowledge?: (findings: Finding[], rationale: string) => Promise<string | null>;
  /** Who the entry names ("Name <email>"), shown in the dialog. */
  acknowledgeAs?: string;
  /** The open findings of the last run (null: not run) — the warning mark of the Audit sub-tab (item 41). */
  onOpenFindings?: (count: number | null) => void;
}

const SEVERITY_ORDER: Severity[] = ["error", "warning", "info"];
const CHIP_COLOR: Record<Severity, "error" | "warning" | "info"> = {
  error: "error",
  warning: "warning",
  info: "info",
};

function FindingRowItem({ row, onAcknowledge }: { row: FindingRow; onAcknowledge?: () => void }) {
  const { t } = useTranslation();
  const { title, hint } = explainFinding(row.id, (k, d) => t(k, d));
  const [open, setOpen] = useState(false);
  const files = row.paths;

  return (
    <ListItem disableGutters alignItems="flex-start" sx={{ py: 0.75 }} data-testid="audit-verify-row">
      <ListItemText
        primary={
          <Typography variant="body2" fontWeight={600}>
            {title}
            {row.count > 1 && (
              <Typography component="span" variant="body2" color="text.secondary">
                {` (${row.count})`}
              </Typography>
            )}
          </Typography>
        }
        secondary={
          <>
            {hint && (
              <Typography
                component="span"
                variant="body2"
                color="text.secondary"
              >
                {hint}
              </Typography>
            )}
            {row.first.acknowledged && (
              // Strict: an acknowledged finding counts in its group again; the
              // Acknowledged group is not shown then, so the chip carries who,
              // when and why (manual test 0.21 F1: it stood twice)
              <Tooltip
                title={`${t("audit.verify.acknowledged.strict", "Strict: acknowledged findings count at their severity.")} ${t(
                  "audit.verify.acknowledged.by",
                  {
                    by: row.first.acknowledged.by,
                    at: row.first.acknowledged.at,
                    rationale: row.first.acknowledged.rationale,
                    defaultValue: "{{by}}, {{at}}: {{rationale}}",
                  },
                )}`}
              >
                <Chip
                  component="span"
                  size="small"
                  variant="outlined"
                  label={t("audit.verify.acknowledged.countsStrict", "acknowledged — counts with Strict")}
                  sx={{ display: "flex", width: "fit-content", mt: 0.5 }}
                  data-testid="audit-verify-row-acknowledged"
                />
              </Tooltip>
            )}
            <Typography
              component="span"
              variant="caption"
              color="text.disabled"
              sx={{ display: "block", fontFamily: "monospace", mt: 0.25 }}
            >
              {row.id}
              {row.commit ? ` · ${row.commit.slice(0, 10)}` : ""}
              {files.length === 1 ? ` · ${files[0]}` : ""}
            </Typography>
            {files.length > 1 && (
              <>
                <Link
                  component="button"
                  variant="caption"
                  onClick={() => setOpen((o) => !o)}
                  data-testid="audit-verify-row-files"
                >
                  {open
                    ? t("audit.verify.hideFiles", "Hide files")
                    : t("audit.verify.showFiles", { count: files.length, defaultValue: "Show {{count}} files" })}
                </Link>
                {open &&
                  files.map((p) => (
                    <Typography
                      key={p}
                      component="span"
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: "block", fontFamily: "monospace" }}
                    >
                      {p}
                    </Typography>
                  ))}
              </>
            )}
            {onAcknowledge && (
              <Link
                component="button"
                variant="caption"
                onClick={onAcknowledge}
                sx={{ display: "block", mt: 0.25 }}
                data-testid="audit-verify-acknowledge"
              >
                {t("audit.verify.acknowledge.action", "Acknowledge…")}
              </Link>
            )}
          </>
        }
      />
    </ListItem>
  );
}

/**
 * The rationale for acknowledging one row. The entry names the rule, the
 * commit and each file of the row; it reaches the trail only as a signed
 * audit: commit.
 */
function AcknowledgeDialog({
  findings,
  as,
  onCancel,
  onConfirm,
}: {
  findings: Finding[];
  as?: string;
  onCancel: () => void;
  onConfirm: (rationale: string) => Promise<string | null>;
}) {
  const { t } = useTranslation();
  const [rationale, setRationale] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = findings[0];
  const { title } = explainFinding(first.id, (k, d) => t(k, d));
  const files = findings.map((f) => f.context?.path).filter((p): p is string => typeof p === "string");
  const confirm = async () => {
    setBusy(true);
    setError(null);
    const err = await onConfirm(rationale.trim());
    setBusy(false);
    if (err) setError(err);
  };
  return (
    <Dialog open onClose={busy ? undefined : onCancel} maxWidth="sm" fullWidth data-testid="audit-verify-acknowledge-dialog">
      <DialogTitle>{t("audit.verify.acknowledge.title", "Acknowledge finding")}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" fontWeight={600}>
          {title}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", fontFamily: "monospace", mb: 1 }}>
          {first.id}
          {first.commit ? ` · ${first.commit.slice(0, 10)}` : ""}
          {files.length === 1 ? ` · ${files[0]}` : ""}
          {files.length > 1 ? ` · ${t("audit.verify.acknowledge.files", { count: files.length, defaultValue: "{{count}} files" })}` : ""}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {t(
            "audit.verify.acknowledge.explain",
            "The entry goes to .tara/audit-acknowledged.json in a signed audit: commit. The finding then no longer fails the verification (except with Strict); a new finding of the same kind is not covered.",
          )}
        </Typography>
        <TextField
          autoFocus
          fullWidth
          multiline
          minRows={2}
          label={t("audit.verify.acknowledge.rationale", "Rationale")}
          value={rationale}
          onChange={(e) => setRationale(e.target.value)}
          disabled={busy}
          inputProps={{ "data-testid": "audit-verify-acknowledge-rationale" }}
        />
        {as && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            {t("audit.verify.acknowledge.as", { as, defaultValue: "Recorded as {{as}}" })}
          </Typography>
        )}
        {error && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={busy}>
          {t("audit.verify.acknowledge.cancel", "Cancel")}
        </Button>
        <Button
          variant="contained"
          onClick={confirm}
          disabled={busy || !rationale.trim()}
          data-testid="audit-verify-acknowledge-confirm"
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {t("audit.verify.acknowledge.confirm", "Acknowledge and commit")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * AVE v3: findings acknowledged in .tara/audit-acknowledged.json — collapsed,
 * each with its rationale, who and when. They do not fail the result, except
 * with Strict.
 */
function AcknowledgedGroup({ findings }: { findings: Finding[] }) {
  const { t } = useTranslation();
  return (
    <Accordion disableGutters elevation={0} sx={{ mb: 1.5, bgcolor: "transparent", "&:before": { display: "none" } }} data-testid="audit-verify-acknowledged">
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0, minHeight: 0 }}>
        <Typography variant="subtitle2" color="text.secondary">
          {t("audit.verify.acknowledged.title", { count: findings.length, defaultValue: "Acknowledged ({{count}})" })}
        </Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
          {t("audit.verify.acknowledged.hint", "Acknowledged in .tara/audit-acknowledged.json — they do not fail the verification (except with Strict).")}
        </Typography>
        <List dense disablePadding>
          {findings.map((f, i) => {
            const { title } = explainFinding(f.id, (k, d) => t(k, d));
            const path = typeof f.context?.path === "string" ? f.context.path : undefined;
            return (
              <ListItem key={`${f.id}-${f.commit ?? ""}-${path ?? i}`} disableGutters sx={{ py: 0.5 }} data-testid="audit-verify-acknowledged-row">
                <ListItemText
                  primary={<Typography variant="body2">{title}</Typography>}
                  secondary={
                    <>
                      <Typography component="span" variant="body2" color="text.secondary" sx={{ display: "block" }}>
                        {t("audit.verify.acknowledged.by", {
                          by: f.acknowledged!.by,
                          at: f.acknowledged!.at,
                          rationale: f.acknowledged!.rationale,
                          defaultValue: "{{by}}, {{at}}: {{rationale}}",
                        })}
                      </Typography>
                      <Typography component="span" variant="caption" color="text.disabled" sx={{ display: "block", fontFamily: "monospace" }}>
                        {f.id}
                        {f.commit ? ` · ${f.commit.slice(0, 10)}` : ""}
                        {path ? ` · ${path}` : ""}
                      </Typography>
                    </>
                  }
                />
              </ListItem>
            );
          })}
        </List>
      </AccordionDetails>
    </Accordion>
  );
}

const GROUP_TITLE: Record<Severity, string> = {
  error: "Errors ({{count}})",
  warning: "Warnings ({{count}})",
  info: "Notes ({{count}})",
};

export const AuditVerifyPanel: React.FC<AuditVerifyPanelProps> = ({
  repoRoot,
  anchor,
  branch,
  onAcknowledge,
  acknowledgeAs,
  onOpenFindings,
}) => {
  const { t } = useTranslation();
  // The findings of the row being acknowledged (dialog open while set).
  const [acknowledging, setAcknowledging] = useState<Finding[] | null>(null);
  const { result, loading, error, strict, setStrict, canRun, run, reset } =
    useAuditVerify(repoRoot, anchor, branch);

  useEffect(() => {
    onOpenFindings?.(result ? result.findings.filter((f) => !f.acknowledged || result.strict).length : null);
  }, [result, onOpenFindings]);

  // Drop a stale result when the repo or anchor changes underneath us.
  useEffect(() => {
    reset();
  }, [repoRoot, anchor, reset]);
  useEffect(() => {
    setAcknowledging(null);
  }, [repoRoot, anchor]);

  // The commits of the verified branch, newest first — the rows show the
  // newest problems first (manual test 2026-11-17). Without it: engine order.
  const [commitOrder, setCommitOrder] = useState<string[]>([]);
  useEffect(() => {
    if (!result) return;
    let live = true;
    createGitService()
      .raw(["rev-list", "--topo-order", branch])
      .then((r) => {
        if (live && r.success && r.data) setCommitOrder(r.data.split("\n").map((l) => l.trim()).filter(Boolean));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [result, branch]);

  return (
    <Box sx={{ mt: 2 }}>
      {/* Header: plain title + an info tooltip carrying the technical detail. */}
      <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mb: 1 }}>
        <Typography variant="h6">
          {t("audit.verify.title", "Audit trail verification")}
        </Typography>
        <Tooltip
          title={t(
            "audit.verify.subtitle",
            "Reconstructs the signing authority from the committed history and reports any commit that isn't authorized by the manifest as it stood before it.",
          )}
        >
          <IconButton size="small" sx={{ color: "text.secondary" }}>
            <InfoIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {t(
          "audit.verify.lead",
          "Check that every change in the trail is signed and in order.",
        )}
      </Typography>

      {!canRun ? (
        <Alert severity="info">
          {t(
            "audit.verify.noAnchor",
            "No audit anchor yet — add a signer manifest (Signers tab) first.",
          )}
        </Alert>
      ) : (
        <>
          <Stack
            direction="row"
            spacing={2}
            alignItems="center"
            sx={{ mb: 2 }}
            flexWrap="wrap"
          >
            <Button
              variant="contained"
              onClick={run}
              disabled={loading}
              startIcon={
                loading ? (
                  <CircularProgress size={16} color="inherit" />
                ) : undefined
              }
            >
              {loading
                ? t("audit.verify.running", "Verifying…")
                : t("audit.verify.run", "Verify audit trail")}
            </Button>
            {/* Strict next to the button — it changes what the run reports
                (manual test 0.21 F1: hidden in "Details" it was not found) */}
            <FormControlLabel
              control={
                <Checkbox
                  checked={strict}
                  onChange={(e) => setStrict(e.target.checked)}
                  disabled={loading}
                  size="small"
                />
              }
              label={
                <Typography variant="body2">
                  {t(
                    "audit.verify.strict",
                    "Strict (warnings as errors, acknowledgements ignored)",
                  )}
                </Typography>
              }
            />
            {!result && !loading && (
              <Typography variant="body2" color="text.secondary">
                {t("audit.verify.notRun", "Not verified yet.")}
              </Typography>
            )}
            {/* Provenance in the same row — no collapsed "Details" section to
                open for one line (manual test 0.21 F1) */}
            <Typography variant="caption" color="text.secondary" data-testid="audit-verify-provenance">
              {t("audit.verify.ref", "ref")}: <code>{branch}</code>
              {" · "}
              {t("audit.verify.anchor", "anchor")}: <code>{anchor?.slice(0, 10)}</code>
              {result ? ` · AVE v${result.aveVersion}` : ""}
            </Typography>
          </Stack>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              <AlertTitle>
                {t("audit.verify.engineError", "Could not run verification")}
              </AlertTitle>
              {error}
            </Alert>
          )}

          {result && (
            <>
              {/* Big, plain-language verdict. */}
              <Alert
                icon={result.result === "pass" ? <PassIcon /> : <FailIcon />}
                severity={result.result === "pass" ? "success" : "error"}
                sx={{ mb: 2 }}
              >
                <AlertTitle>
                  {result.result === "pass"
                    ? t("audit.verify.passTitle", "Trail verified")
                    : t("audit.verify.failTitle", "Problems found")}
                </AlertTitle>
                {result.result === "pass"
                  ? result.summary.acknowledged > 0
                    ? t("audit.verify.passBodyAcknowledged", {
                        count: result.summary.acknowledged,
                        defaultValue: "Every open check passed — {{count}} acknowledged finding(s) below.",
                      })
                    : t(
                        "audit.verify.passBody",
                        "Every change is signed and in order.",
                      )
                  : t(
                      "audit.verify.failBody",
                      "Some checks didn't pass — see the details below.",
                    )}
              </Alert>

              {result.findings.filter((f) => !f.acknowledged).length === 0 && result.summary.acknowledged === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {t("audit.verify.clean", "No findings.")}
                </Typography>
              ) : (
                SEVERITY_ORDER.map((sev) => {
                  // AVE v3: the acknowledged findings in their own, collapsed group below;
                  // with Strict they count again, so they stand in their group too,
                  // marked — the group's number then matches the verdict (manual test 0.21 F1)
                  const open = result.findings.filter((f) => !f.acknowledged || result.strict);
                  const count = open.filter((f) => f.severity === sev).length;
                  if (count === 0) return null;
                  const rows = findingRows(open, sev, commitOrder);
                  return (
                    // each group folds (^ open, v closed) — long lists of one kind
                    // can be put away (manual test 0.21 F1); open at first
                    <Accordion
                      key={sev}
                      defaultExpanded
                      disableGutters
                      elevation={0}
                      sx={{ mb: 1.5, bgcolor: "transparent", "&:before": { display: "none" } }}
                      data-testid={`audit-verify-group-${sev}`}
                    >
                      <AccordionSummary
                        expandIcon={<ExpandMoreIcon />}
                        sx={{ px: 0, minHeight: 0, "& .MuiAccordionSummary-content": { my: 0.5 } }}
                        data-testid={`audit-verify-group-${sev}-toggle`}
                      >
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: `${CHIP_COLOR[sev]}.main` }} />
                          <Typography variant="subtitle2">
                            {t(`audit.verify.group.${sev}`, { count, defaultValue: GROUP_TITLE[sev] })}
                          </Typography>
                        </Stack>
                      </AccordionSummary>
                      <AccordionDetails sx={{ px: 0, pt: 0 }}>
                        <List dense disablePadding>
                          {rows.map((row) => (
                            <FindingRowItem
                              key={`${row.id}-${row.commit ?? ""}`}
                              row={row}
                              onAcknowledge={
                                onAcknowledge && !row.first.acknowledged && isAcknowledgeable(row.first)
                                  ? () =>
                                      // every finding of the row: one entry per file
                                      setAcknowledging(open.filter((f) => f.severity === sev && f.id === row.id && f.commit === row.commit))
                                  : undefined
                              }
                            />
                          ))}
                        </List>
                      </AccordionDetails>
                    </Accordion>
                  );
                })
              )}
            </>
          )}

          {/* with Strict the acknowledged findings stand in their groups, marked */}
          {result && result.summary.acknowledged > 0 && !result.strict && (
            <AcknowledgedGroup findings={result.findings.filter((f) => f.acknowledged)} />
          )}

          {acknowledging && onAcknowledge && (
            <AcknowledgeDialog
              findings={acknowledging}
              as={acknowledgeAs}
              onCancel={() => setAcknowledging(null)}
              onConfirm={async (rationale) => {
                const err = await onAcknowledge(acknowledging, rationale);
                if (err) return err;
                setAcknowledging(null);
                // the new tip carries the entry — verify it
                void run();
                return null;
              }}
            />
          )}

        </>
      )}
    </Box>
  );
};