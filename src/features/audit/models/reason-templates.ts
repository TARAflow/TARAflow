// ==================== AUDIT COMMIT — REASON CATALOGUE (R-17 step 3a) ====================
// The templates the commit dialog offers per changed tab (roadmap R-17 (b),
// (d); audit-commit-reasons-design.md §5): a click inserts the text and sets
// the category; placeholders ({ticket}, {participants} …) become input fields
// and must be filled before the commit is possible. The default texts come
// from i18n (the UI language); the committed text is the resolved one, as the
// analyst wrote it. Step 3b: the project's own templates (audit
// configuration, `reasonTemplates`) and the reasons used recently in the
// project file (read from git log, services/recent-reasons.ts).
//
// Pure, no imports beyond the category ids.

import { CUSTOM_CATEGORY_RE, REASON_CATEGORIES, isKnownReasonCategory, type ReasonCategory } from "./commit-reasons";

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

/**
 * A template of the project (audit configuration `reasonTemplates`, step 3b):
 * the text as written (not translated), placeholders as in the defaults, the
 * category one of REASON_CATEGORIES or an own one `x-<name>`.
 */
export interface ProjectReasonTemplate {
  id: string;
  category: string;
  text: string;
}

/** A reason used before in this project file (git log), newest first. */
export interface RecentReason {
  text: string;
  categories: string[];
}

/** An own category from a name: `x-` and the name as a slug ("Safety board" → x-safety-board); null when nothing is left. */
export function ownCategory(name: string): string | null {
  const slug = name
    .toLowerCase()
    .replace(/^x-/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return null;
  const category = `x-${slug}`;
  return CUSTOM_CATEGORY_RE.test(category) ? category : null;
}

/** Why a project template cannot be added; [] when it can. */
export type ProjectTemplateProblem = "empty" | "category";
export function projectTemplateProblems(template: { text: string; category: string }): ProjectTemplateProblem[] {
  const problems: ProjectTemplateProblem[] = [];
  if (template.text.trim() === "") problems.push("empty");
  if (!isKnownReasonCategory(template.category)) problems.push("category");
  return problems;
}

/** The project templates that can be used (a hand-edited file may hold broken ones). */
export function usableProjectTemplates(templates: readonly ProjectReasonTemplate[] | undefined): ProjectReasonTemplate[] {
  return (templates ?? []).filter((tpl) => tpl && typeof tpl.text === "string" && typeof tpl.category === "string" && projectTemplateProblems(tpl).length === 0);
}

/** The category chips: the defaults, then the own ones of the templates and of the draft, each once. */
export function categoryChoices(templates: readonly ProjectReasonTemplate[], draftCategories: readonly string[] = []): string[] {
  const out: string[] = [...REASON_CATEGORIES];
  for (const c of [...templates.map((tpl) => tpl.category), ...draftCategories]) if (!out.includes(c)) out.push(c);
  return out;
}

/** The label of a category: the translation of a default, the name of an own one (`x-safety-board` → "safety board"). */
export function ownCategoryName(category: string): string {
  return category.replace(/^x-/, "").replace(/-/g, " ");
}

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
  /**
   * The categories the last template, recent reason or prefill set — not the
   * analyst. The next pick replaces them; a category clicked by hand stays
   * (review of the other instance, 2026-12-28: "Workshop", then "Review"
   * committed workshop,review — a wrong statement in a signed trail).
   */
  auto?: string[];
}

export const EMPTY_REASON_DRAFT: ReasonDraft = { text: "", categories: [] };

/**
 * The categories after a pick: the ones the previous pick set go, the hand-
 * chosen ones stay, the pick's are added (`auto` = those not chosen by hand).
 */
function pickCategories(draft: ReasonDraft, picked: readonly string[]): { categories: string[]; auto: string[] } {
  const previous = draft.auto ?? [];
  const categories = draft.categories.filter((c) => !previous.includes(c));
  const auto: string[] = [];
  for (const c of picked) {
    if (categories.includes(c)) continue;
    categories.push(c);
    auto.push(c);
  }
  return { categories, auto };
}

/** A template chosen: its text, its placeholders still open, its category instead of the previous pick's. */
export function applyTemplate(draft: ReasonDraft, template: { text: string; category: string }): ReasonDraft {
  return {
    text: template.text,
    ...pickCategories(draft, [template.category]),
    template: { text: template.text, values: {} },
  };
}

/** A recent reason chosen: its text as it was committed, its categories instead of the previous pick's. */
export function applyRecent(draft: ReasonDraft, recent: RecentReason): ReasonDraft {
  return { text: recent.text, ...pickCategories(draft, recent.categories) };
}

/** A placeholder field changed: the text follows. */
export function setPlaceholder(draft: ReasonDraft, name: ReasonPlaceholder, value: string): ReasonDraft {
  if (!draft.template) return draft;
  const values = { ...draft.template.values, [name]: value };
  return { ...draft, text: fillPlaceholders(draft.template.text, values), template: { ...draft.template, values } };
}

/** The text edited by hand: the template's fields go; an open `{name}` stays and blocks the commit. */
export function setText(draft: ReasonDraft, text: string): ReasonDraft {
  return { text, categories: draft.categories, ...(draft.auto ? { auto: draft.auto } : {}) };
}

export function toggleCategory(draft: ReasonDraft, category: string): ReasonDraft {
  const categories = draft.categories.includes(category)
    ? draft.categories.filter((c) => c !== category)
    : [...draft.categories, category];
  // a click is the analyst's choice — the next pick leaves it alone
  const auto = (draft.auto ?? []).filter((c) => c !== category);
  return { ...draft, categories, auto };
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

/**
 * What blocks the commit: every problem while reasons are required; with the
 * obligation off (`reasonsRequired: false`) only an open placeholder — an
 * empty reason is allowed then, a half-filled template is not.
 */
export function blockingDraftProblems(draft: ReasonDraft, required: boolean): ReasonDraftProblem[] {
  const problems = reasonDraftProblems(draft);
  return required ? problems : problems.filter((p) => p.kind === "placeholders");
}
