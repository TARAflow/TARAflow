// ==================== AUDIT COMMIT — REASON CATALOGUE (R-17 step 3a) ====================
// The templates the commit dialog offers per changed tab (roadmap R-17 (b),
// (d); audit-commit-reasons-design.md §5): a click inserts the text and sets
// the category; placeholders ({ticket}, {participants} …) become input fields
// and must be filled before the commit is possible. The default texts come
// from i18n (the UI language); the committed text is the resolved one, as the
// analyst wrote it. The project's own templates and the recently used reasons
// join in step 3b.
//
// Pure, no imports beyond the category ids.

import type { ReasonCategory } from "./commit-reasons";

/** The placeholders a template may contain, in the order the fields are shown. */
export const REASON_PLACEHOLDERS = ["participants", "date", "finding", "ticket", "customer", "version"] as const;
export type ReasonPlaceholder = (typeof REASON_PLACEHOLDERS)[number];

/** A default template: the text by i18n key, English as the fallback. */
export interface DefaultReasonTemplate {
  id: string;
  category: ReasonCategory;
  /** i18n key under audit.commit.reasons.template */
  key: string;
  /** English text — the i18n fallback. */
  text: string;
}

export const DEFAULT_REASON_TEMPLATES: readonly DefaultReasonTemplate[] = [
  { id: "workshop", category: "workshop", key: "workshop", text: "Workshop with {participants} on {date}" },
  { id: "review-finding", category: "review", key: "reviewFinding", text: "Review finding {finding}" },
  { id: "review-by", category: "review", key: "reviewBy", text: "Review by {participants}" },
  { id: "customer-feedback", category: "customer-feedback", key: "customerFeedback", text: "Customer feedback from {customer}" },
  { id: "correction", category: "correction", key: "correction", text: "Correction of an error ({ticket})" },
  { id: "regeneration", category: "regeneration", key: "regeneration", text: "Regeneration after TARAflow {version}" },
  { id: "migration", category: "migration", key: "migration", text: "File migrated by TARAflow {version}" },
  { id: "derived", category: "derived", key: "derived", text: "Derived values recalculated by TARAflow" },
  { id: "ticket", category: "other", key: "ticket", text: "Change request {ticket}" },
];

const PLACEHOLDER_RE = new RegExp(`\\{(${REASON_PLACEHOLDERS.join("|")})\\}`, "g");

/** The known placeholders a text contains, each once, in the order of REASON_PLACEHOLDERS. */
export function placeholdersOf(text: string): ReasonPlaceholder[] {
  const found = new Set<string>();
  for (const m of text.matchAll(PLACEHOLDER_RE)) found.add(m[1]);
  return REASON_PLACEHOLDERS.filter((p) => found.has(p));
}

/** The text with every filled placeholder replaced; an empty value leaves `{name}` in place. */
export function fillPlaceholders(text: string, values: Readonly<Partial<Record<ReasonPlaceholder, string>>>): string {
  return text.replace(PLACEHOLDER_RE, (whole, name: ReasonPlaceholder) => {
    const v = values[name]?.trim();
    return v ? v : whole;
  });
}

/** What the analyst is writing for one tab (or for all tabs at once). */
export interface ReasonDraft {
  text: string;
  categories: string[];
  /** The template the text came from, while its placeholders are filled in the fields. */
  template?: { text: string; values: Partial<Record<ReasonPlaceholder, string>> };
}

export const EMPTY_REASON_DRAFT: ReasonDraft = { text: "", categories: [] };

/** A template chosen: its text, its placeholders still open, its category added. */
export function applyTemplate(draft: ReasonDraft, template: { text: string; category: string }): ReasonDraft {
  return {
    text: template.text,
    categories: draft.categories.includes(template.category) ? draft.categories : [...draft.categories, template.category],
    template: { text: template.text, values: {} },
  };
}

/** A placeholder field changed: the text follows. */
export function setPlaceholder(draft: ReasonDraft, name: ReasonPlaceholder, value: string): ReasonDraft {
  if (!draft.template) return draft;
  const values = { ...draft.template.values, [name]: value };
  return { ...draft, text: fillPlaceholders(draft.template.text, values), template: { ...draft.template, values } };
}

/** The text edited by hand: the template's fields go; an open `{name}` stays and blocks the commit. */
export function setText(draft: ReasonDraft, text: string): ReasonDraft {
  return { text, categories: draft.categories };
}

export function toggleCategory(draft: ReasonDraft, category: string): ReasonDraft {
  const categories = draft.categories.includes(category)
    ? draft.categories.filter((c) => c !== category)
    : [...draft.categories, category];
  return { ...draft, categories };
}

export type ReasonDraftProblem = { kind: "empty" } | { kind: "placeholders"; names: ReasonPlaceholder[] } | { kind: "no-category" };

/** Why a draft cannot be committed yet; [] when it can. */
export function reasonDraftProblems(draft: ReasonDraft): ReasonDraftProblem[] {
  const problems: ReasonDraftProblem[] = [];
  if (draft.text.trim() === "") problems.push({ kind: "empty" });
  const open = placeholdersOf(draft.text);
  if (open.length > 0) problems.push({ kind: "placeholders", names: open });
  if (draft.categories.length === 0) problems.push({ kind: "no-category" });
  return problems;
}
