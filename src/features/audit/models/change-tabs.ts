// ==================== AUDIT COMMIT — THE TAB OF A CHANGE (R-17 step 2) ====================
// Every change of a commit belongs to exactly one tab, so no change goes
// through without a reason (audit-commit-reasons-design.md §4):
//   - a DiffService phase by its id (PHASE_TAB);
//   - a field the DiffService does not cover by the top-level key of its path
//     (TOP_LEVEL_TAB; phaseStatus and cybersecurityConcept by their second
//     key); an unknown key → project.
// A guard test pins that every key of the project file is assigned.

import { PHASE_STATUS_KEY } from "shared/models/common-types";
import type { ChangeItem, PhaseChanges } from "./audit-types";
import { REASON_TABS, REASON_TAB_LABELS, type ReasonTab } from "./commit-reasons";

/** DiffService phases → tab. `unlisted` / `derived` are split by the tab of each item. */
export const PHASE_TAB: Readonly<Record<string, ReasonTab>> = {
  dfd: "dfd",
  assets: "assets",
  threats: "threats",
  risks: "risks",
  attacktrees: "attack-trees",
  "item-definition": "project",
  components: "project",
  // goals and claims are edited from the risk dialog (risks-tab GoalsClaimsDialog)
  "goals-claims": "risks",
  // verification records live in the Audit tab (verification panel)
  verification: "audit",
};

/**
 * Top-level keys of the project file → tab. Exactly the keys of
 * ProjectOnDisk (guard test, checked by tsc); a key older files still carry
 * (`lastOpened`, `isOpen`, …) goes to project like every unknown key.
 */
export const TOP_LEVEL_TAB = {
  id: "project",
  schemaVersion: "project",
  info: "project",
  strideMethod: "project",
  methodSelected: "project",
  phaseStatus: "project", // by phase, see tabOfPath
  settings: "project",
  status: "project",
  hazards: "hazards",
  dfd: "dfd",
  assets: "assets",
  threats: "threats",
  risks: "risks",
  attackTrees: "attack-trees",
  documentation: "documentation",
  integration: "integration",
  audit: "audit",
  sourceBindings: "project",
  itemDefinition: "project",
  cybersecurityConcept: "risks", // verifications → audit, see tabOfPath
  compliance: "compliance",
  components: "project",
} as const satisfies Readonly<Record<string, ReasonTab>>;

/** phaseStatus slot (PhaseId) → tab. */
const PHASE_SLOT_TAB: Readonly<Record<number, ReasonTab>> = {
  [PHASE_STATUS_KEY.general]: "project",
  [PHASE_STATUS_KEY.hazard]: "hazards",
  [PHASE_STATUS_KEY.dfd]: "dfd",
  [PHASE_STATUS_KEY.assets]: "assets",
  [PHASE_STATUS_KEY.threats]: "threats",
  [PHASE_STATUS_KEY.attackTree]: "attack-trees",
  [PHASE_STATUS_KEY.risk]: "risks",
  [PHASE_STATUS_KEY.documentation]: "documentation",
  [PHASE_STATUS_KEY.audit]: "audit",
  [PHASE_STATUS_KEY.integration]: "integration",
  10: "compliance", // PhaseId.Compliance — no phase status slot of its own today
};

/** The tab of a field path (segments as fieldChanges gives them). */
export function tabOfPath(path: readonly string[]): ReasonTab {
  const [top, second] = path;
  if (top === "phaseStatus" && second !== undefined) return PHASE_SLOT_TAB[Number(second)] ?? "project";
  if (top === "cybersecurityConcept" && second === "verifications") return "audit";
  const tabs: Readonly<Record<string, ReasonTab>> = TOP_LEVEL_TAB;
  return top !== undefined && Object.prototype.hasOwnProperty.call(tabs, top) ? tabs[top] : "project";
}

/** The tab of a change item in a phase: the item's own (unlisted fields) before the phase's. */
export function tabOfChange(phase: Pick<PhaseChanges, "phase">, change: Pick<ChangeItem, "tab">): ReasonTab {
  return change.tab ?? PHASE_TAB[phase.phase] ?? "project";
}

/** The changes of one tab — what the commit dialog asks a reason for. */
export interface TabChanges {
  tab: ReasonTab;
  /** English label (REASON_TAB_LABELS) — the UI translates by `tab`. */
  label: string;
  count: number;
  added: number;
  modified: number;
  deleted: number;
  /** The phases of the tab with only its items — for the detail list. */
  phases: PhaseChanges[];
}

/**
 * The changes grouped by tab, in tab-bar order; only tabs with changes. A
 * phase whose items belong to several tabs (the fields the DiffService does
 * not cover) is split; its parts keep phase id and label.
 */
export function changesByTab(phases: readonly PhaseChanges[]): TabChanges[] {
  const byTab = new Map<ReasonTab, PhaseChanges[]>();
  for (const phase of phases) {
    const parts = new Map<ReasonTab, ChangeItem[]>();
    for (const change of phase.changes) {
      const tab = tabOfChange(phase, change);
      parts.set(tab, [...(parts.get(tab) ?? []), change]);
    }
    // a phase that counts without items (should not happen) still needs a reason
    if (phase.changes.length === 0 && phase.changeCount > 0) parts.set(PHASE_TAB[phase.phase] ?? "project", []);
    const whole = parts.size === 1;
    for (const [tab, changes] of parts) {
      const part: PhaseChanges = whole ? phase : { ...phase, changeCount: changes.length, changes };
      byTab.set(tab, [...(byTab.get(tab) ?? []), part]);
    }
  }
  return REASON_TABS.filter((tab) => byTab.has(tab)).map((tab) => {
    const tabPhases = byTab.get(tab) ?? [];
    const items = tabPhases.flatMap((p) => p.changes);
    return {
      tab,
      label: REASON_TAB_LABELS[tab],
      count: tabPhases.reduce((n, p) => n + p.changeCount, 0),
      added: items.filter((c) => c.type === "added").length,
      modified: items.filter((c) => c.type === "modified").length,
      deleted: items.filter((c) => c.type === "deleted").length,
      phases: tabPhases,
    };
  });
}
