// ==================== AUDIT SETTINGS — COMMIT REASONS (R-17 step 3b) ====================
// In the audit configuration (tab "Rounds"): whether a reason per changed tab
// is required, and the project's own reason templates for the commit dialog's
// catalogue (audit-commit-reasons-design.md §5). Both are project policy and
// go into the file — the audit diff lists their change. Neither is written as
// a default: the switch on removes `reasonsRequired`, the last template
// removed removes `reasonTemplates`.

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Box,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { Add as AddIcon, Delete as DeleteIcon } from "@mui/icons-material";
import type { AuditConfig } from "../models/audit-types";
import { REASON_CATEGORIES } from "../models/commit-reasons";
import {
  REASON_PLACEHOLDERS,
  ownCategory,
  ownCategoryName,
  projectTemplateProblems,
  type ProjectReasonTemplate,
} from "../models/reason-templates";

const OWN = "own";

interface ReasonSettingsSectionProps {
  config: Pick<AuditConfig, "reasonTemplates" | "reasonsRequired">;
  onChange: (patch: Pick<AuditConfig, "reasonTemplates" | "reasonsRequired">) => void;
}

export const ReasonSettingsSection: React.FC<ReasonSettingsSectionProps> = ({ config, onChange }) => {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<string>("other");
  const [ownName, setOwnName] = useState("");
  const templates = config.reasonTemplates ?? [];
  const required = config.reasonsRequired !== false;

  const category = choice === OWN ? ownCategory(ownName) ?? "" : choice;
  const problems = projectTemplateProblems({ text, category });
  const categoryLabel = (c: string) =>
    c.startsWith("x-") ? ownCategoryName(c) : t(`audit.commit.reasons.category.${c}`, { defaultValue: c });

  const setTemplates = (next: ProjectReasonTemplate[]) =>
    onChange({ reasonsRequired: config.reasonsRequired, reasonTemplates: next.length > 0 ? next : undefined });

  const add = () => {
    if (problems.length > 0) return;
    setTemplates([...templates, { id: `tpl-${Date.now()}`, category, text: text.trim() }]);
    setText("");
    setOwnName("");
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mt: 2 }} data-testid="audit-reason-settings">
      <Typography variant="subtitle2">
        {t("audit.config.reasons.title", { defaultValue: "Commit reasons" })}
      </Typography>
      <FormControlLabel
        control={
          <Switch
            checked={required}
            onChange={(e) =>
              onChange({ reasonTemplates: config.reasonTemplates, reasonsRequired: e.target.checked ? undefined : false })
            }
            inputProps={{ "data-testid": "audit-reasons-required" } as React.InputHTMLAttributes<HTMLInputElement>}
          />
        }
        label={t("audit.config.reasons.required", { defaultValue: "A reason per changed tab is required" })}
      />
      <Typography variant="caption" color="text.secondary">
        {required
          ? t("audit.config.reasons.requiredHelp", {
              defaultValue: "Every commit says why each changed tab changed.",
            })
          : t("audit.config.reasons.notRequiredHelp", {
              defaultValue:
                "Reasons are optional. Every commit says so (Reasons: not-required), so an auditor tells it from a forgotten reason.",
            })}
      </Typography>

      <Typography variant="subtitle2" sx={{ mt: 1 }}>
        {t("audit.config.reasons.templates", { defaultValue: "Reason templates of this project" })}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {t("audit.config.reasons.templatesHelp", {
          placeholders: REASON_PLACEHOLDERS.map((p) => `{${p}}`).join(", "),
          defaultValue:
            "Offered in the commit dialog's catalogue next to the defaults, as written (not translated). Placeholders: {{placeholders}}.",
        })}
      </Typography>
      <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", flexWrap: "wrap" }}>
        <TextField
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") add();
          }}
          placeholder={t("audit.config.reasons.textPlaceholder", { defaultValue: "e.g. Safety board meeting {date}" })}
          size="small"
          sx={{ flex: 1, minWidth: 240 }}
          inputProps={{ "data-testid": "audit-reason-template-text" }}
        />
        <TextField
          select
          size="small"
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          label={t("audit.commit.reasons.categories", { defaultValue: "Categories" })}
          sx={{ minWidth: 180 }}
          inputProps={{ "data-testid": "audit-reason-template-category" }}
        >
          {REASON_CATEGORIES.map((c) => (
            <MenuItem key={c} value={c}>
              {categoryLabel(c)}
            </MenuItem>
          ))}
          <MenuItem value={OWN}>{t("audit.config.reasons.ownCategory", { defaultValue: "Own category…" })}</MenuItem>
        </TextField>
        {choice === OWN && (
          <TextField
            size="small"
            value={ownName}
            onChange={(e) => setOwnName(e.target.value)}
            label={t("audit.config.reasons.ownCategoryName", { defaultValue: "Name of the category" })}
            helperText={category ? t("audit.config.reasons.committedAs", { category, defaultValue: "committed as {{category}}" }) : " "}
            inputProps={{ "data-testid": "audit-reason-template-own" }}
          />
        )}
        <IconButton onClick={add} color="primary" disabled={problems.length > 0} data-testid="audit-reason-template-add">
          <AddIcon />
        </IconButton>
      </Box>
      <List dense>
        {templates.map((tpl) => (
          <ListItem
            key={tpl.id}
            data-testid={`audit-reason-template-${tpl.id}`}
            secondaryAction={
              <IconButton edge="end" onClick={() => setTemplates(templates.filter((x) => x.id !== tpl.id))}>
                <DeleteIcon />
              </IconButton>
            }
          >
            <ListItemText primary={tpl.text} secondary={categoryLabel(tpl.category)} />
          </ListItem>
        ))}
      </List>
    </Box>
  );
};
