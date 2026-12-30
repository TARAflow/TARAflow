// ==================== AUDIT COMMIT — REASONS OF TOOL CHANGES (R-17 step 3b) ====================
// The commit dialog's reasons for changes the tool made
// (audit-commit-reasons-design.md §5):
//   - a tab with derived values only → prefilled `derived`, or `migration`
//     when the schema of the file at HEAD differs from the current one;
//   - the threat catalogue stamp of a method changed while the file at HEAD
//     already had generated threats → Threats is offered `regeneration` with
//     the catalogue versions; a schema change → General is offered
//     `migration` — offered, not prefilled: the tab may hold the analyst's
//     changes too;
//   - the threat texts converted into the project language on open (0.22
//     item 5a, threat-text-language.md §5): the file at HEAD had threats and
//     no language and now has one, or a threat of HEAD without templateRef
//     has one now (the re-check) → Threats and Risks are offered `migration`
//     with the language — offered, not prefilled, like a regeneration.
// The dialog starts with the drafts; the analyst's text is never replaced.
//
// Pure: the texts come in as functions (the dialog translates them).

import { storedCatalogVersion, type ThreatCatalogStamp } from "shared/models/threat-catalog-stamp";
import type { StrideMethod } from "shared/models/common-types";
import type { TabChanges } from "./change-tabs";
import type { ReasonTab } from "./commit-reasons";
import type { ReasonDraft, RecentReason } from "./reason-templates";

/** What the file at HEAD and the current project say about tool changes. */
export interface ToolChangeFacts {
  /** Schema of the file at HEAD → of the project now; absent when equal or unknown. */
  migration?: { from: number; to: number };
  /** The methods whose catalogue version changed on a file that had generated threats. */
  regeneration?: { method: StrideMethod; from: number; to: number }[];
  /** The threat texts converted into the project language (on open) since HEAD. */
  textConversion?: { language: string };
}

interface ThreatLike {
  id?: string;
  templateRef?: unknown;
}
interface ThreatsLike {
  catalogStamp?: ThreatCatalogStamp;
  perElementTables?: { threats?: ThreatLike[] }[];
  perInteractionTables?: { threats?: ThreatLike[] }[];
}
interface ProjectLike {
  schemaVersion?: number;
  info?: { language?: string } | null;
  threats?: ThreatsLike | null;
}

const threatsOf = (data: ThreatsLike | null | undefined): ThreatLike[] =>
  [...(data?.perElementTables ?? []), ...(data?.perInteractionTables ?? [])].flatMap((t) => (Array.isArray(t?.threats) ? t.threats : []));

/** The conversion of §5: a language set on a file with threats, or threats that got their templateRef since HEAD. */
function textConversionOf(before: ProjectLike, after: ProjectLike): ToolChangeFacts["textConversion"] {
  const language = after.info?.language;
  if (!language) return undefined;
  const old = threatsOf(before.threats);
  if (old.length === 0) return undefined;
  if (!before.info?.language) return { language };
  const unreferenced = new Set(old.filter((t) => !t.templateRef && t.id).map((t) => t.id));
  return threatsOf(after.threats).some((t) => t.templateRef && unreferenced.has(t.id)) ? { language } : undefined;
}

/** The facts from the file at HEAD (as committed, not migrated) and the project now. */
export function toolChangeFacts(previous: unknown, current: unknown): ToolChangeFacts {
  if (!previous || typeof previous !== "object" || !current || typeof current !== "object") return {};
  const before = previous as ProjectLike;
  const after = current as ProjectLike;
  const facts: ToolChangeFacts = {};
  const from = before.schemaVersion ?? 0;
  const to = after.schemaVersion;
  if (typeof to === "number" && to !== from) facts.migration = { from, to };

  const hadThreats = (before.threats?.perElementTables?.length ?? 0) + (before.threats?.perInteractionTables?.length ?? 0) > 0;
  const stamp = after.threats?.catalogStamp ?? {};
  if (hadThreats) {
    const changed = (Object.keys(stamp) as StrideMethod[])
      .filter((m) => typeof stamp[m] === "number" && stamp[m] !== storedCatalogVersion(before.threats, m))
      .map((m) => ({ method: m, from: storedCatalogVersion(before.threats, m), to: stamp[m] as number }));
    if (changed.length > 0) facts.regeneration = changed;
  }
  const textConversion = textConversionOf(before, after);
  if (textConversion) facts.textConversion = textConversion;
  return facts;
}

/** The texts of the prefilled reasons, in the UI language. */
export interface ToolReasonTexts {
  migration: (from: number, to: number) => string;
  derived: () => string;
  /** `versions`: "per-element 2 → 3, per-interaction 1 → 2" */
  regeneration: (versions: string) => string;
  /** `language`: the project language code ("de") */
  textConversion: (language: string) => string;
}

function onlyDerived(tab: TabChanges): boolean {
  return tab.phases.length > 0 && tab.phases.every((p) => p.phase === "derived");
}

/** What the dialog opens with: certain tool reasons as drafts, uncertain ones as suggestions. */
export interface ToolReasons {
  /** Tabs with tool changes only — prefilled, committable as they are. */
  drafts: Partial<Record<ReasonTab, ReasonDraft>>;
  /**
   * Tabs where the tool changed something but the analyst may have too
   * (a regeneration, a migration of General): offered, never prefilled —
   * the tab stays open until the analyst takes it or writes their own
   * (second review of the other instance, 2026-12-28: a hand change after a
   * catalogue update went into the trail as threats=regeneration).
   */
  suggestions: Partial<Record<ReasonTab, RecentReason>>;
}

/**
 * The reasons of tool changes by tab. Certain only for a tab with derived
 * values only: the `derived` phase exists only when the file holds nothing
 * else (withUnlistedChanges).
 */
export function toolReasons(tabs: readonly TabChanges[], facts: ToolChangeFacts, texts: ToolReasonTexts): ToolReasons {
  const drafts: ToolReasons["drafts"] = {};
  const suggestions: ToolReasons["suggestions"] = {};
  // `auto`: set by the tool — a template the analyst picks replaces it
  const draft = (text: string, category: string): ReasonDraft => ({ text, categories: [category], auto: [category] });
  const migration = facts.migration ? texts.migration(facts.migration.from, facts.migration.to) : null;
  for (const tab of tabs) {
    if (onlyDerived(tab)) {
      drafts[tab.tab] = migration !== null ? draft(migration, "migration") : draft(texts.derived(), "derived");
    } else if (tab.tab === "threats" && facts.regeneration) {
      const versions = facts.regeneration.map((r) => `${r.method} ${r.from} → ${r.to}`).join(", ");
      suggestions.threats = { text: texts.regeneration(versions), categories: ["regeneration"] };
    } else if (tab.tab === "project" && migration !== null) {
      suggestions.project = { text: migration, categories: ["migration"] };
    } else if ((tab.tab === "threats" || tab.tab === "risks") && facts.textConversion) {
      suggestions[tab.tab] = { text: texts.textConversion(facts.textConversion.language), categories: ["migration"] };
    }
  }
  return { drafts, suggestions };
}
