// ==================== DISCARD CHANGES DIALOG ====================
// 0.21 item 43: confirmation before the project file is restored to its
// committed state — names what is lost (the change list of the Audit tab,
// like the commit body) and that unsaved changes in the app go too.

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import type { PhaseChanges } from "../models/audit-types";
import { discardLines } from "../services/audit-discard";

export interface DiscardChangesDialogProps {
  changes: PhaseChanges[];
  /** The project file, relative to the repository. */
  fileLabel: string;
  onCancel: () => void;
  /** Resolves an error text, or null when done (the dialog closes). */
  onConfirm: () => Promise<string | null>;
}

export const DiscardChangesDialog: React.FC<DiscardChangesDialogProps> = ({ changes, fileLabel, onCancel, onConfirm }) => {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groups = discardLines(changes);
  const confirm = async () => {
    setBusy(true);
    setError(null);
    const err = await onConfirm();
    setBusy(false);
    if (err) setError(err);
  };
  return (
    <Dialog open onClose={busy ? undefined : onCancel} maxWidth="sm" fullWidth data-testid="audit-discard-dialog">
      <DialogTitle>{t("audit.discard.title", "Discard the changes?")}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 1 }}>
          {t("audit.discard.intro", {
            file: fileLabel,
            defaultValue:
              "{{file}} is restored to its last commit and the project is loaded again. These changes are lost:",
          })}
        </Typography>
        <Box
          sx={{ maxHeight: 260, overflowY: "auto", bgcolor: "grey.50", borderRadius: 1, p: 1, mb: 1.5 }}
          data-testid="audit-discard-lines"
        >
          {groups.map((g) => (
            <Box key={g.phase} sx={{ mb: 0.5 }}>
              <Typography variant="caption" fontWeight={600} display="block">
                {g.phase}
              </Typography>
              {g.lines.map((line, i) => (
                <Typography key={i} variant="caption" display="block" sx={{ fontFamily: "monospace", pl: 1 }}>
                  {line}
                </Typography>
              ))}
            </Box>
          ))}
        </Box>
        <Alert severity="warning">
          {t(
            "audit.discard.warning",
            "Changes not saved yet are lost too. This cannot be undone — git keeps no copy of uncommitted changes.",
          )}
        </Alert>
        {error && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={busy}>
          {t("audit.discard.cancel", "Cancel")}
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={confirm}
          disabled={busy}
          data-testid="audit-discard-confirm"
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {t("audit.discard.confirm", "Discard and reload")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
