// ==================== PROPOSAL DISMISSAL CONTROLS ====================
// proposed-mitigation-dismissal-design.md §4, step 3 (FR-D4): in the threat
// dialog a catalogue proposal can be marked "Not applicable" with a reason.
//
//   - the action opens a reason field with ✓ / ✗, as the threat texts do
//     (0.20); ✓ needs a reason that is not empty
//   - a proposal the DFD reports as implemented (closed loop) gets a hint
//     first — it can still be dismissed
//   - dismissed proposals sit in a collapsed group below the list, each with
//     its reason, a pen to edit the reason in place (D3) and "Restore" (D-M6)
//
// The dialog owns the state (one reason field open at a time, footer locked
// while it is open); these components only lay it out.

import React from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Box,
  Button,
  Collapse,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Block as DismissIcon,
  Check as CheckIcon,
  Close as CloseIcon,
  Edit as EditIcon,
  ExpandLess as CollapseIcon,
  ExpandMore as ExpandIcon,
  Undo as RestoreIcon,
} from "@mui/icons-material";
import type { DismissedMarker } from "shared";

export type ProposalKind = "mitigation" | "verification";

/** The reason field that is open: on which entry, and its text. */
export interface ReasonDraft {
  readonly kind: ProposalKind;
  readonly index: number;
  readonly text: string;
}

/** "Not applicable…" on an active catalogue proposal. */
export const DismissProposalButton: React.FC<{
  testId: string;
  disabled?: boolean;
  onClick: () => void;
}> = ({ testId, disabled, onClick }) => {
  const { t } = useTranslation();
  return (
    <Tooltip
      title={t("tabs.threats.dialog.dismiss.tooltip", {
        defaultValue: "This proposal does not fit the product — keep it out of the treatment, with a reason",
      })}
    >
      <span>
        <Button
          size="small"
          color="inherit"
          startIcon={<DismissIcon fontSize="small" />}
          onClick={onClick}
          disabled={disabled}
          data-testid={`dismiss-${testId}`}
          sx={{ textTransform: "none", flexShrink: 0, whiteSpace: "nowrap", color: "text.secondary" }}
        >
          {t("tabs.threats.dialog.dismiss.action", { defaultValue: "Not applicable…" })}
        </Button>
      </span>
    </Tooltip>
  );
};

/** The reason field with ✓ / ✗; ✓ only with a reason. */
export const DismissReasonEditor: React.FC<{
  testId: string;
  text: string;
  /** The DFD reports the control as implemented (closed loop). */
  implemented?: boolean;
  onChange: (text: string) => void;
  onApply: () => void;
  onCancel: () => void;
}> = ({ testId, text, implemented, onChange, onApply, onCancel }) => {
  const { t } = useTranslation();
  const empty = !text.trim();
  return (
    <Box sx={{ mt: 1 }} data-testid={`dismiss-editor-${testId}`}>
      {implemented && (
        <Alert severity="info" sx={{ mb: 1, py: 0 }} data-testid={`dismiss-implemented-${testId}`}>
          {t("tabs.threats.dialog.dismiss.implementedHint", {
            defaultValue: "The DFD says this control is implemented — dismiss it anyway?",
          })}
        </Alert>
      )}
      <Stack direction="row" spacing={0.5} alignItems="flex-start">
        <TextField
          autoFocus
          size="small"
          fullWidth
          multiline
          minRows={1}
          required
          label={t("tabs.threats.dialog.dismiss.reason", { defaultValue: "Why does it not apply?" })}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              onCancel();
            }
          }}
          inputProps={{ "data-testid": `dismiss-reason-${testId}` }}
        />
        <Tooltip title={t("tabs.threats.dialog.applyEdit", { defaultValue: "Apply" })}>
          <span>
            <IconButton
              size="small"
              color="primary"
              disabled={empty}
              onClick={onApply}
              data-testid={`dismiss-apply-${testId}`}
            >
              <CheckIcon fontSize="small" />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title={t("tabs.threats.dialog.cancelEdit", { defaultValue: "Cancel" })}>
          <IconButton size="small" onClick={onCancel} data-testid={`dismiss-cancel-${testId}`}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>
  );
};

export interface DismissedEntry {
  /** Index in the threat's list (mitigations or verifications). */
  readonly index: number;
  readonly id: string;
  readonly text: string;
  readonly dismissed: DismissedMarker;
}

/** Collapsed group "Not applicable (n)" below a proposal list. */
export const DismissedProposalsGroup: React.FC<{
  kind: ProposalKind;
  entries: readonly DismissedEntry[];
  readOnly?: boolean;
  /** The reason field open on one of these entries (edit in place, D3). */
  draft: ReasonDraft | null;
  /** Another text field is open — no second one. */
  busy: boolean;
  onEdit: (index: number) => void;
  onDraftChange: (text: string) => void;
  onApply: () => void;
  onCancel: () => void;
  onRestore: (index: number) => void;
}> = ({ kind, entries, readOnly, draft, busy, onEdit, onDraftChange, onApply, onCancel, onRestore }) => {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = React.useState(false);
  const editing = draft?.kind === kind && entries.some((e) => e.index === draft.index);
  if (entries.length === 0) return null;
  const shown = open || editing;
  const date = (at: string) => {
    const d = new Date(at);
    return Number.isNaN(d.getTime()) ? at : d.toLocaleDateString(i18n.language);
  };
  return (
    <Box sx={{ mt: 1 }} data-testid={`dismissed-${kind}s`}>
      <Button
        size="small"
        color="inherit"
        onClick={() => setOpen(!shown)}
        startIcon={shown ? <CollapseIcon fontSize="small" /> : <ExpandIcon fontSize="small" />}
        data-testid={`dismissed-${kind}s-toggle`}
        sx={{ textTransform: "none", color: "text.secondary" }}
      >
        {t("tabs.threats.dialog.dismiss.group", {
          count: entries.length,
          defaultValue: "Not applicable ({{count}})",
        })}
      </Button>
      <Collapse in={shown} unmountOnExit>
        <Stack spacing={1} sx={{ mt: 0.5 }}>
          {entries.map((e) => {
            const own = draft?.kind === kind && draft.index === e.index;
            return (
              <Box
                key={e.index}
                sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1, bgcolor: "grey.100" }}
                data-testid={`dismissed-${e.id}`}
              >
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1, textDecoration: "line-through" }}>
                    {e.text}
                  </Typography>
                  {!readOnly && !own && (
                    <>
                      <Tooltip title={t("tabs.threats.dialog.dismiss.editReason", { defaultValue: "Edit the reason" })}>
                        <span>
                          <IconButton
                            size="small"
                            disabled={busy}
                            onClick={() => onEdit(e.index)}
                            data-testid={`dismissed-edit-${e.id}`}
                          >
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Button
                        size="small"
                        startIcon={<RestoreIcon fontSize="small" />}
                        disabled={busy}
                        onClick={() => onRestore(e.index)}
                        data-testid={`restore-${e.id}`}
                        sx={{ textTransform: "none", flexShrink: 0 }}
                      >
                        {t("tabs.threats.dialog.dismiss.restore", { defaultValue: "Restore" })}
                      </Button>
                    </>
                  )}
                </Stack>
                {own ? (
                  <DismissReasonEditor
                    testId={e.id}
                    text={draft.text}
                    onChange={onDraftChange}
                    onApply={onApply}
                    onCancel={onCancel}
                  />
                ) : (
                  <Typography variant="caption" color="text.secondary" component="div" data-testid={`dismissed-reason-${e.id}`}>
                    {t("tabs.threats.dialog.dismiss.reasonLine", {
                      reason: e.dismissed.reason,
                      date: date(e.dismissed.at),
                      defaultValue: "{{reason}} ({{date}})",
                    })}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Stack>
      </Collapse>
    </Box>
  );
};
