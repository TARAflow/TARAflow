// ==================== AUDIT COMMIT — REASONS OF TOOL CHANGES (R-17 step 3b) ====================
// The commit dialog prefills the reason of a tab whose changes the tool made
// (audit-commit-reasons-design.md §5): the analyst sees it, may change it, and
// commits it as any other reason.
//   - the schema of the file at HEAD differs from the current one → General
//     gets `migration`; so does every tab with derived values only;
//   - derived values only (and no migration) → `derived`;
//   - the threat catalogue stamp of a method changed while the file at HEAD
//     already had generated threats → Threats gets `regeneration` with the
//     catalogue versions.
// Only an empty draft is prefilled — the dialog starts with these, the
// analyst's text is never replaced.
//
// Pure: the texts come in as functions (the dialog translates them).

import { storedCatalogVersion, type ThreatCatalogStamp } from "shared/models/threat-catalog-stamp";
import type { StrideMethod } from "shared/models/common-types";
import type { TabChanges } from "./change-tabs";
import type { ReasonTab } from "./commit-reasons";
import type { ReasonDraft } from "./reason-templates";

/** What the file at HEAD and the current project say about tool changes. */
export interface ToolChangeFacts {
  /** Schema of the file at HEAD → of the project now; absent when equal or unknown. */
  migration?: { from: number; to: number };
  /** The methods whose catalogue version changed on a file that had generated threats. */
  regeneration?: { method: StrideMethod; from: number; to: number }[];
}

interface ThreatsLike {
  catalogStamp?: ThreatCatalogStamp;
  perElementTables?: unknown[];
  perInteractionTables?: unknown[];
}
interface ProjectLike {
  schemaVersion?: number;
  threats?: ThreatsLike | null;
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
  return facts;
}

/** The texts of the prefilled reasons, in the UI language. */
export interface ToolReasonTexts {
  migration: (from: number, to: number) => string;
  derived: () => string;
  /** `versions`: "per-element 2 → 3, per-interaction 1 → 2" */
  regeneration: (versions: string) => string;
}

function onlyDerived(tab: TabChanges): boolean {
  return tab.phases.length > 0 && tab.phases.every((p) => p.phase === "derived");
}

/** The prefilled drafts by tab; a tab the tool did not change has none. */
export function toolReasonDrafts(
  tabs: readonly TabChanges[],
  facts: ToolChangeFacts,
  texts: ToolReasonTexts,
): Partial<Record<ReasonTab, ReasonDraft>> {
  const out: Partial<Record<ReasonTab, ReasonDraft>> = {};
  // `auto`: set by the tool — a template the analyst picks replaces it
  const draft = (text: string, category: string): ReasonDraft => ({ text, categories: [category], auto: [category] });
  const migration = facts.migration ? texts.migration(facts.migration.from, facts.migration.to) : null;
  for (const tab of tabs) {
    if (tab.tab === "threats" && facts.regeneration) {
      const versions = facts.regeneration.map((r) => `${r.method} ${r.from} → ${r.to}`).join(", ");
      out.threats = draft(texts.regeneration(versions), "regeneration");
    } else if (migration !== null && (tab.tab === "project" || onlyDerived(tab))) {
      out[tab.tab] = draft(migration, "migration");
    } else if (onlyDerived(tab)) {
      out[tab.tab] = draft(texts.derived(), "derived");
    }
  }
  return out;
}
