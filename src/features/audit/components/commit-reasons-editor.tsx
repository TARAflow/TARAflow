// ==================== COMMIT DIALOG — REASONS PER TAB (R-17 step 3a) ====================
// One reason per changed tab (roadmap R-17 (a)): the count line, the changes
// to expand (shown, not committed), the text, its categories and the reason
// catalogue (R-17 (d)). "Same reason for all tabs" edits one reason for every
// tab — the message still has one line per tab. Controlled: the dialog owns
// the drafts and builds the message from them. Step 3b: the catalogue also
// offers the recently used reasons and the project's own templates; with the
// obligation switched off the reasons are optional.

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
  applyRecent,
  applyTemplate,
  blockingDraftProblems,
  categoryChoices,
  ownCategoryName,
  placeholdersOf,
  setPlaceholder,
  setText,
  toggleCategory,
  type ProjectReasonTemplate,
  type ReasonDraft,
  type ReasonPlaceholder,
  type RecentReason,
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
  /** The project's own templates (audit configuration). */
  projectTemplates?: readonly ProjectReasonTemplate[];
  /** The reasons recently given for this project file (git log). */
  recentReasons?: readonly RecentReason[];
  /** A reason per tab is required (audit configuration; default true). */
  required?: boolean;
  /** Reasons of tool changes offered for a tab (a regeneration, a migration) — taken by a click. */
  suggestions?: Partial<Record<ReasonTab, RecentReason>>;
}

/** What the catalogue offers besides the defaults — the same for every tab. */
interface CatalogueSources {
  projectTemplates: readonly ProjectReasonTemplate[];
  recentReasons: readonly RecentReason[];
  required: boolean;
}

const EMPTY: ReasonDraft = { text: "", categories: [] };

export const CommitReasonsEditor: React.FC<CommitReasonsEditorProps> = ({
  tabs,
  drafts,
  onDraftChange,
  sameForAll,
  onSameForAllChange,
  projectTemplates = [],
  recentReasons = [],
  required = true,
  suggestions = {},
}) => {
  const { t } = useTranslation();
  const sources: CatalogueSources = { projectTemplates, recentReasons, required };
  const tabLabel = (tab: TabChanges) => t(`audit.commit.reasons.tab.${tab.tab}`, { defaultValue: tab.label });

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }} data-testid="commit-reasons">
      <Box>
        <Typography variant="subtitle2">{t("audit.commit.reasons.title", { defaultValue: "Reasons per tab" })}</Typography>
        <Typography variant="caption" color="text.secondary">
          {required
            ? t("audit.commit.reasons.hint", {
                defaultValue: "Say why each tab changed. The commit itself holds the changes; the message holds the reasons.",
              })
            : t("audit.commit.reasons.hintOptional", {
                defaultValue:
                  "Reasons are optional in this project (audit settings) — the message says so. A reason you give is committed as usual.",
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
            sources={sources}
          />
        </Paper>
      ) : (
        tabs.map((tab) => (
          <Paper key={tab.tab} variant="outlined" sx={{ p: 1.5 }} data-testid={`commit-reason-${tab.tab}`}>
            <TabHeader tab={tab} label={tabLabel(tab)} />
            {suggestions[tab.tab] && (drafts[tab.tab]?.text ?? "") !== suggestions[tab.tab]!.text && (
              <Suggestion
                testKey={tab.tab}
                suggestion={suggestions[tab.tab]!}
                onUse={() => onDraftChange(tab.tab, applyRecent(drafts[tab.tab] ?? EMPTY, suggestions[tab.tab]!))}
              />
            )}
            <ReasonFields
              testKey={tab.tab}
              draft={drafts[tab.tab] ?? EMPTY}
              onChange={(d) => onDraftChange(tab.tab, d)}
              sources={sources}
            />
          </Paper>
        ))
      )}
    </Box>
  );
};

/**
 * A reason of a tool change the tab may not be limited to — offered, the
 * analyst decides (second review, 2026-12-28).
 */
const Suggestion: React.FC<{ testKey: string; suggestion: RecentReason; onUse: () => void }> = ({ testKey, suggestion, onUse }) => {
  const { t } = useTranslation();
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }} data-testid={`commit-reason-suggestion-${testKey}`}>
      <Typography variant="caption" color="text.secondary">
        {t("audit.commit.reasons.suggested", {
          text: suggestion.text,
          defaultValue: "TARAflow changed this tab: {{text}}. Did you change something too? Then say so.",
        })}
      </Typography>
      <Button size="small" variant="outlined" onClick={onUse} data-testid={`commit-reason-suggestion-use-${testKey}`}>
        {t("audit.commit.reasons.useSuggestion", { defaultValue: "Use" })}
      </Button>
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
const ReasonFields: React.FC<{
  testKey: string;
  draft: ReasonDraft;
  onChange: (d: ReasonDraft) => void;
  sources: CatalogueSources;
}> = ({ testKey, draft, onChange, sources }) => {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const problems = blockingDraftProblems(draft, sources.required);
  const categoryLabel = (category: string) =>
    category.startsWith("x-")
      ? ownCategoryName(category)
      : t(`audit.commit.reasons.category.${category}`, { defaultValue: category });
  const open = problems.find((p) => p.kind === "placeholders");
  const placeholderLabel = (name: ReasonPlaceholder) =>
    t(`audit.commit.reasons.placeholder.${name}`, { defaultValue: name });
  const helper = problems.some((p) => p.kind === "empty")
    ? t("audit.commit.reasons.required", { defaultValue: "A reason is required" })
    : !sources.required && open === undefined
      ? t("audit.commit.reasons.optional", { defaultValue: "Optional" })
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
          {sources.recentReasons.length > 0 && (
            <ListSubheader key="h-recent">{t("audit.commit.reasons.recent", { defaultValue: "Recently used" })}</ListSubheader>
          )}
          {sources.recentReasons.map((recent, i) => (
            <MenuItem
              key={`recent-${i}`}
              data-testid={`commit-reason-recent-${i}`}
              onClick={() => {
                onChange(applyRecent(draft, recent));
                setAnchor(null);
              }}
            >
              {recent.text}
            </MenuItem>
          ))}
          {sources.projectTemplates.length > 0 && (
            <ListSubheader key="h-project">
              {t("audit.commit.reasons.projectTemplates", { defaultValue: "Templates of this project" })}
            </ListSubheader>
          )}
          {sources.projectTemplates.map((tpl) => (
            <MenuItem
              key={`project-${tpl.id}`}
              data-testid={`commit-reason-project-template-${tpl.id}`}
              onClick={() => {
                onChange(applyTemplate(draft, { text: tpl.text, category: tpl.category }));
                setAnchor(null);
              }}
            >
              {tpl.text}
              <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                {categoryLabel(tpl.category)}
              </Typography>
            </MenuItem>
          ))}
          {REASON_CATEGORIES.flatMap((category) => {
            const templates = DEFAULT_REASON_TEMPLATES.filter((tpl) => tpl.category === category);
            if (templates.length === 0) return [];
            return [
              <ListSubheader key={`h-${category}`}>{categoryLabel(category)}</ListSubheader>,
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
        <Typography
          variant="caption"
          color={problems.some((p) => p.kind === "no-category") ? "error" : "text.secondary"}
          sx={{ mr: 0.5 }}
        >
          {t("audit.commit.reasons.categories", { defaultValue: "Categories" })}:
        </Typography>
        {categoryChoices(sources.projectTemplates, draft.categories).map((category) => {
          const on = draft.categories.includes(category);
          return (
            <Chip
              key={category}
              size="small"
              label={categoryLabel(category)}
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
