// ==================== COMMIT DIALOG — REASONS PER TAB (R-17 step 3a) ====================
// One reason per changed tab (roadmap R-17 (a)): the count line, the changes
// to expand (shown, not committed), the text, its categories and the reason
// catalogue (R-17 (d)). "Same reason for all tabs" edits one reason for every
// tab — the message still has one line per tab. Controlled: the dialog owns
// the drafts and builds the message from them.

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Collapse,
  FormControlLabel,
  ListSubheader,
  Menu,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import { ExpandMore as ExpandMoreIcon, ExpandLess as ExpandLessIcon, MenuBook as CatalogueIcon } from "@mui/icons-material";
import type { TabChanges } from "../models/change-tabs";
import { REASON_CATEGORIES, type ReasonTab } from "../models/commit-reasons";
import {
  DEFAULT_REASON_TEMPLATES,
  applyTemplate,
  placeholdersOf,
  reasonDraftProblems,
  setPlaceholder,
  setText,
  toggleCategory,
  type ReasonDraft,
  type ReasonPlaceholder,
} from "../models/reason-templates";
import { PhaseDiffViewer } from "./phase-diff-viewer";

/** The key of the shared draft when one reason goes for all tabs. */
export const ALL_TABS = "all" as const;
export type ReasonDraftKey = ReasonTab | typeof ALL_TABS;

interface CommitReasonsEditorProps {
  tabs: readonly TabChanges[];
  drafts: Readonly<Partial<Record<ReasonDraftKey, ReasonDraft>>>;
  onDraftChange: (key: ReasonDraftKey, draft: ReasonDraft) => void;
  sameForAll: boolean;
  onSameForAllChange: (value: boolean) => void;
}

const EMPTY: ReasonDraft = { text: "", categories: [] };

export const CommitReasonsEditor: React.FC<CommitReasonsEditorProps> = ({
  tabs,
  drafts,
  onDraftChange,
  sameForAll,
  onSameForAllChange,
}) => {
  const { t } = useTranslation();
  const tabLabel = (tab: TabChanges) => t(`audit.commit.reasons.tab.${tab.tab}`, { defaultValue: tab.label });

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }} data-testid="commit-reasons">
      <Box>
        <Typography variant="subtitle2">{t("audit.commit.reasons.title", { defaultValue: "Reasons per tab" })}</Typography>
        <Typography variant="caption" color="text.secondary">
          {t("audit.commit.reasons.hint", {
            defaultValue: "Say why each tab changed. The commit itself holds the changes; the message holds the reasons.",
          })}
        </Typography>
      </Box>
      {tabs.length > 1 && (
        <FormControlLabel
          control={
            <Checkbox
              checked={sameForAll}
              onChange={(e) => onSameForAllChange(e.target.checked)}
              data-testid="commit-reasons-same-for-all"
            />
          }
          label={t("audit.commit.reasons.sameForAll", { defaultValue: "Same reason for all tabs" })}
        />
      )}
      {sameForAll && tabs.length > 1 ? (
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Typography variant="body2" fontWeight="medium" sx={{ mb: 1 }}>
            {t("audit.commit.reasons.allTabs", { defaultValue: "All changed tabs" })}:{" "}
            {tabs.map((tab) => `${tabLabel(tab)} (${tab.count})`).join(", ")}
          </Typography>
          <ReasonFields
            testKey={ALL_TABS}
            draft={drafts[ALL_TABS] ?? EMPTY}
            onChange={(d) => onDraftChange(ALL_TABS, d)}
          />
        </Paper>
      ) : (
        tabs.map((tab) => (
          <Paper key={tab.tab} variant="outlined" sx={{ p: 1.5 }} data-testid={`commit-reason-${tab.tab}`}>
            <TabHeader tab={tab} label={tabLabel(tab)} />
            <ReasonFields testKey={tab.tab} draft={drafts[tab.tab] ?? EMPTY} onChange={(d) => onDraftChange(tab.tab, d)} />
          </Paper>
        ))
      )}
    </Box>
  );
};

/** "Threats: 12 changed — 3 new, 8 changed, 1 deleted", the changes to expand. */
const TabHeader: React.FC<{ tab: TabChanges; label: string }> = ({ tab, label }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Box sx={{ mb: 1 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Typography variant="body2" fontWeight="medium" data-testid={`commit-reason-count-${tab.tab}`}>
          {label}:{" "}
          {t("audit.commit.reasons.count", {
            count: tab.count,
            added: tab.added,
            modified: tab.modified,
            deleted: tab.deleted,
            defaultValue: "{{count}} changed — {{added}} new, {{modified}} changed, {{deleted}} deleted",
          })}
        </Typography>
        <Button
          size="small"
          onClick={() => setOpen((v) => !v)}
          endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          data-testid={`commit-reason-details-${tab.tab}`}
        >
          {open
            ? t("audit.commit.reasons.hideChanges", { defaultValue: "Hide changes" })
            : t("audit.commit.reasons.showChanges", { defaultValue: "Show changes" })}
        </Button>
      </Box>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ mt: 1, maxHeight: 320, overflow: "auto" }}>
          <PhaseDiffViewer changes={tab.phases} />
        </Box>
      </Collapse>
    </Box>
  );
};

/** Text, catalogue, placeholder fields and categories of one reason. */
const ReasonFields: React.FC<{ testKey: string; draft: ReasonDraft; onChange: (d: ReasonDraft) => void }> = ({
  testKey,
  draft,
  onChange,
}) => {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const problems = reasonDraftProblems(draft);
  const open = problems.find((p) => p.kind === "placeholders");
  const placeholderLabel = (name: ReasonPlaceholder) =>
    t(`audit.commit.reasons.placeholder.${name}`, { defaultValue: name });
  const helper = problems.some((p) => p.kind === "empty")
    ? t("audit.commit.reasons.required", { defaultValue: "A reason is required" })
    : open && open.kind === "placeholders"
      ? t("audit.commit.reasons.fillPlaceholders", {
          names: open.names.map(placeholderLabel).join(", "),
          defaultValue: "Fill in: {{names}}",
        })
      : " ";

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
        <TextField
          label={t("audit.commit.reasons.text", { defaultValue: "Reason" })}
          value={draft.text}
          onChange={(e) => onChange(setText(draft, e.target.value))}
          size="small"
          fullWidth
          multiline
          minRows={1}
          error={problems.some((p) => p.kind !== "no-category")}
          helperText={helper}
          inputProps={{ "data-testid": `commit-reason-text-${testKey}` }}
        />
        <Button
          size="small"
          variant="outlined"
          startIcon={<CatalogueIcon />}
          onClick={(e) => setAnchor(e.currentTarget)}
          data-testid={`commit-reason-catalogue-${testKey}`}
          sx={{ whiteSpace: "nowrap", mt: 0.5 }}
        >
          {t("audit.commit.reasons.catalogue", { defaultValue: "Catalogue" })}
        </Button>
        <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
          {REASON_CATEGORIES.flatMap((category) => {
            const templates = DEFAULT_REASON_TEMPLATES.filter((tpl) => tpl.category === category);
            if (templates.length === 0) return [];
            return [
              <ListSubheader key={`h-${category}`}>
                {t(`audit.commit.reasons.category.${category}`, { defaultValue: category })}
              </ListSubheader>,
              ...templates.map((tpl) => {
                const text = t(`audit.commit.reasons.template.${tpl.key}`, { defaultValue: tpl.text });
                return (
                  <MenuItem
                    key={tpl.id}
                    data-testid={`commit-reason-template-${tpl.id}`}
                    onClick={() => {
                      onChange(applyTemplate(draft, { text, category: tpl.category }));
                      setAnchor(null);
                    }}
                  >
                    {text}
                  </MenuItem>
                );
              }),
            ];
          })}
        </Menu>
      </Box>
      {draft.template && placeholdersOf(draft.template.text).length > 0 && (
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          {placeholdersOf(draft.template.text).map((name) => (
            <TextField
              key={name}
              label={placeholderLabel(name)}
              value={draft.template?.values[name] ?? ""}
              onChange={(e) => onChange(setPlaceholder(draft, name, e.target.value))}
              size="small"
              required
              inputProps={{ "data-testid": `commit-reason-placeholder-${testKey}-${name}` }}
            />
          ))}
        </Box>
      )}
      <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", alignItems: "center" }}>
        <Typography variant="caption" color={draft.categories.length === 0 ? "error" : "text.secondary"} sx={{ mr: 0.5 }}>
          {t("audit.commit.reasons.categories", { defaultValue: "Categories" })}:
        </Typography>
        {REASON_CATEGORIES.map((category) => {
          const on = draft.categories.includes(category);
          return (
            <Chip
              key={category}
              size="small"
              label={t(`audit.commit.reasons.category.${category}`, { defaultValue: category })}
              color={on ? "primary" : "default"}
              variant={on ? "filled" : "outlined"}
              onClick={() => onChange(toggleCategory(draft, category))}
              data-testid={`commit-reason-category-${testKey}-${category}`}
              aria-pressed={on}
            />
          );
        })}
      </Box>
    </Box>
  );
};
