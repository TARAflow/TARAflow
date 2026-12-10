// features/hazards/components/barrier-proposal-dialog.tsx
//
// Safety-function barrier design S7 (b), FR-S12: the `mitigates` proposals of
// the imported "Safety function" column, one check box each. Unambiguous
// matches are preselected, a name that fits several assets is offered
// unchecked; names no function asset carries are listed, never created.

import React, { useState } from "react";
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import type { BarrierProposal, BarrierProposalResult } from "../services/barrier-import-proposals";

export interface BarrierProposalDialogProps {
  open: boolean;
  result: BarrierProposalResult;
  hazardName: (hazardId: string) => string;
  assetName: (assetId: string) => string;
  onConfirm: (accepted: readonly BarrierProposal[]) => void;
  onCancel: () => void;
}

export const proposalKey = (p: { assetId: string; hazardId: string }): string => `${p.assetId}|${p.hazardId}`;

export const BarrierProposalDialog: React.FC<BarrierProposalDialogProps> = ({
  open,
  result,
  hazardName,
  assetName,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();
  const tt = (k: string, o: Record<string, unknown> = {}) => t(`tabs.hazards.barrierProposals.${k}`, o);
  const [checked, setChecked] = useState<Set<string>>(
    () => new Set(result.proposals.filter((p) => !p.ambiguous).map(proposalKey)),
  );
  const toggle = (key: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const accepted = result.proposals.filter((p) => checked.has(proposalKey(p)));

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="md" fullWidth>
      <DialogTitle>{tt("title", { defaultValue: "Barriers from the column “Safety function”" })}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 1.5 }}>
          {tt("intro", {
            defaultValue:
              "The imported hazards name these safety functions. Each checked line becomes a mitigates edge: the function asset is a barrier of the hazard.",
          })}
        </Typography>
        {result.proposals.map((p) => {
          const key = proposalKey(p);
          return (
            <Box key={key}>
              <FormControlLabel
                control={
                  <Checkbox
                    size="small"
                    checked={checked.has(key)}
                    onChange={() => toggle(key)}
                    inputProps={{ "aria-label": key }}
                    data-testid={`barrier-proposal-${key}`}
                  />
                }
                label={
                  <Typography variant="body2">
                    {tt("line", {
                      defaultValue: "{{asset}} ⊣ {{hazard}}",
                      asset: assetName(p.assetId),
                      hazard: hazardName(p.hazardId),
                    })}
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                      {tt(`matchedBy.${p.matchedBy}`, {
                        defaultValue: "“{{token}}”",
                        token: p.token,
                      })}
                      {p.ambiguous ? ` · ${tt("ambiguous", { defaultValue: "fits several assets" })}` : ""}
                    </Typography>
                  </Typography>
                }
              />
            </Box>
          );
        })}
        {result.unmatched.length > 0 && (
          <Box data-testid="barrier-proposal-unmatched" sx={{ mt: 1.5 }}>
            <Typography variant="subtitle2">
              {tt("unmatchedTitle", {
                defaultValue: "No function asset with this SF-ID, ID or name ({{count}})",
                count: result.unmatched.length,
              })}
            </Typography>
            <Typography variant="body2" color="text.secondary" component="div">
              {result.unmatched.map((u) => `${hazardName(u.hazardId)}: “${u.token}”`).join(" · ")}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {tt("unmatchedHint", {
                defaultValue:
                  "Create the function asset with this SF-ID (Asset tab, external safety reference) — the proposal follows.",
              })}
            </Typography>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{tt("cancel", { defaultValue: "Not now" })}</Button>
        <Button
          variant="contained"
          disabled={accepted.length === 0}
          onClick={() => onConfirm(accepted)}
          data-testid="barrier-proposal-confirm"
        >
          {tt("confirm", { defaultValue: "Create {{count}} barrier(s)", count: accepted.length })}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
