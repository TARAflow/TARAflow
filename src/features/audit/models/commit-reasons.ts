// ==================== AUDIT COMMIT — REASONS PER TAB (R-17) ====================
// Roadmap R-17 (decided 2026-12-27, audit-commit-reasons-design.md): an audit
// commit says WHY per changed tab instead of listing every change — the change
// itself is signed by the commit (the .tara.json of the parent against the
// commit) and can be rebuilt at any time.
//
//   [TARA] <round> — <file>
//
//   - Threats: Review finding RF-12: T-007 rated too low
//   - Risks: Review finding RF-12: residual risks re-rated
//
//   Changed-Tabs: Threats (12), Risks (2)
//   Reason: threats=review
//   Reason: risks=review,customer-feedback
//   Project: …            (the trailers of the old format follow unchanged)
//
// The body lines start with "- " so no parser takes them for trailers. The
// `Reason` trailer carries the tab id in its value, so the pairing does not
// depend on the order of the trailers; tab ids and categories are fixed,
// English and independent of the UI language — the text is free.
//
// Pure, no imports: used by the commit message (models/audit-types), the
// shared schema predicate (services/verify/message — engine, CLI) and the
// generated commit-msg hook (services/audit-repo-hooks).

/** The tabs a reason is given for, in the order of the tab bar. Ids as committed. */
export const REASON_TABS = [
  "project",
  "hazards",
  "dfd",
  "assets",
  "threats",
  "attack-trees",
  "risks",
  "documentation",
  "compliance",
  "integration",
  "audit",
] as const;
export type ReasonTab = (typeof REASON_TABS)[number];

/** The tab names in `Changed-Tabs` and in the body — English, like the rest of the trail. */
export const REASON_TAB_LABELS: Record<ReasonTab, string> = {
  project: "Project",
  hazards: "Hazards",
  dfd: "DFD",
  assets: "Assets",
  threats: "Threats",
  "attack-trees": "Attack Trees",
  risks: "Risks",
  documentation: "Documentation",
  compliance: "Compliance",
  integration: "Integration",
  audit: "Audit",
};

/**
 * The reason categories. A project's own templates use `x-<name>`
 * (CUSTOM_CATEGORY_PATTERN). Adding one here changes what the hook accepts —
 * raise HOOKS_VERSION with it.
 */
export const REASON_CATEGORIES = [
  "workshop",
  "review",
  "customer-feedback",
  "correction",
  "regeneration",
  "migration",
  "derived",
  "other",
] as const;
export type ReasonCategory = (typeof REASON_CATEGORIES)[number];

/** A project's own category: `x-` and lower-case words joined by hyphens. POSIX ERE and JS alike. */
export const CUSTOM_CATEGORY_PATTERN = "x-[a-z0-9]+(-[a-z0-9]+)*";

/** A tab id in a `Reason` trailer, and a label made into an id — POSIX ERE and JS alike. */
export const TAB_ID_PATTERN = "[a-z][a-z0-9]*(-[a-z0-9]+)*";

const CATEGORY_RE = new RegExp(`^(${[...REASON_CATEGORIES].join("|")}|${CUSTOM_CATEGORY_PATTERN})$`);
const TAB_ID_RE = new RegExp(`^${TAB_ID_PATTERN}$`);
/** `Threats (12)`, `Attack Trees (3)`. */
const CHANGED_TAB_RE = /^([A-Za-z][A-Za-z ]*[A-Za-z]|[A-Za-z]) \((\d+)\)$/;

export function isReasonCategory(value: string): boolean {
  return CATEGORY_RE.test(value);
}

/** The id of a tab label as `Changed-Tabs` writes it: lower case, spaces → hyphens ("Attack Trees" → attack-trees). */
export function tabIdOfLabel(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, "-");
}

/** The reason given for one changed tab. */
export interface TabReason {
  tab: ReasonTab;
  /** How many changes of the tab the commit carries (the count of the dialog). */
  count: number;
  /** The free text; empty when the obligation is switched off — then no body line. */
  text: string;
  /** One or more categories (REASON_CATEGORIES or `x-…`), in the order chosen. */
  categories: string[];
}

/** One line of text: line breaks and runs of white space become one space. */
export function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The body: `- <Tab>: <reason>` per tab with a text, in tab-bar order. */
export function reasonBodyLines(reasons: readonly TabReason[]): string[] {
  return ordered(reasons)
    .filter((r) => oneLine(r.text) !== "")
    .map((r) => `- ${REASON_TAB_LABELS[r.tab]}: ${oneLine(r.text)}`);
}

/** The trailers: `Changed-Tabs: …`, then one `Reason: <tab>=<categories>` per tab. */
export function reasonTrailerLines(reasons: readonly TabReason[]): string[] {
  const list = ordered(reasons);
  if (list.length === 0) return [];
  return [
    `Changed-Tabs: ${list.map((r) => `${REASON_TAB_LABELS[r.tab]} (${r.count})`).join(", ")}`,
    ...list.map((r) => `Reason: ${r.tab}=${(r.categories.length > 0 ? r.categories : ["other"]).join(",")}`),
  ];
}

function ordered(reasons: readonly TabReason[]): TabReason[] {
  return [...reasons].sort((a, b) => REASON_TABS.indexOf(a.tab) - REASON_TABS.indexOf(b.tab));
}

// ---------------------------------------------------------------- reading

export interface ChangedTab {
  label: string;
  /** tabIdOfLabel(label) */
  id: string;
  count: number;
}

/** `Threats (12), Risks (2)` → entries; null when an entry does not have the form `<Label> (<n>)`. */
export function parseChangedTabs(value: string): ChangedTab[] | null {
  const parts = value.split(",").map((p) => p.trim());
  const out: ChangedTab[] = [];
  for (const part of parts) {
    const m = CHANGED_TAB_RE.exec(part);
    if (!m) return null;
    out.push({ label: m[1], id: tabIdOfLabel(m[1]), count: Number(m[2]) });
  }
  return out;
}

export interface ReasonTrailer {
  tab: string;
  categories: string[];
}

/** `threats=review,customer-feedback` → { tab, categories }; null when it has no `=`. */
export function parseReasonTrailer(value: string): ReasonTrailer | null {
  const i = value.indexOf("=");
  if (i < 0) return null;
  return {
    tab: value.slice(0, i).trim(),
    categories: value
      .slice(i + 1)
      .split(",")
      .map((c) => c.trim()),
  };
}

/**
 * The problems of the reason trailers of one message (English, for the
 * finding and the hook). Applies only when the message has `Changed-Tabs` or
 * `Reason` — a message of the old format has neither and passes.
 *   - `Changed-Tabs` once, every entry `<Label> (<n>)`;
 *   - every tab of `Changed-Tabs` has exactly one `Reason`, every `Reason`
 *     names a tab of `Changed-Tabs`;
 *   - every `Reason` has at least one category, each a known one or `x-…`.
 */
export function reasonTrailerProblems(trailers: Readonly<Record<string, readonly string[]>>): string[] {
  const changed = trailers["Changed-Tabs"] ?? [];
  const reasons = trailers["Reason"] ?? [];
  if (changed.length === 0 && reasons.length === 0) return [];
  const problems: string[] = [];
  if (changed.length === 0) return ["Reason trailers without a Changed-Tabs trailer"];
  if (changed.length > 1) problems.push("more than one Changed-Tabs trailer");
  const tabs = parseChangedTabs(changed[0]);
  if (!tabs) return [...problems, `Changed-Tabs is not a list of '<Tab> (<count>)': ${changed[0]}`];
  const tabIds = new Set(tabs.map((t) => t.id));
  if (tabIds.size < tabs.length) problems.push("a tab is named twice in Changed-Tabs");
  const seen = new Map<string, number>();
  for (const value of reasons) {
    const r = parseReasonTrailer(value);
    if (!r || !TAB_ID_RE.test(r.tab)) {
      problems.push(`Reason is not '<tab>=<category>[,<category>]': ${value}`);
      continue;
    }
    seen.set(r.tab, (seen.get(r.tab) ?? 0) + 1);
    if (!tabIds.has(r.tab)) problems.push(`Reason for a tab not in Changed-Tabs: ${r.tab}`);
    const bad = r.categories.filter((c) => !CATEGORY_RE.test(c));
    if (bad.length > 0) problems.push(`unknown reason category for ${r.tab}: ${bad.map((c) => c || "(empty)").join(", ")}`);
  }
  for (const t of tabs) {
    const n = seen.get(t.id) ?? 0;
    if (n === 0) problems.push(`no Reason for the changed tab ${t.label}`);
    else if (n > 1) problems.push(`more than one Reason for ${t.label}`);
  }
  return problems;
}
