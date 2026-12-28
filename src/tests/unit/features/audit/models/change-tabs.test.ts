// R-17 step 2 (0.22): every change of a commit belongs to exactly one tab.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ProjectOnDisk } from "app/services/prepare-for-disk";
import { PHASE_TAB, TOP_LEVEL_TAB, changesByTab, tabOfPath } from "features/audit/models/change-tabs";
import type { PhaseChanges } from "features/audit/models/audit-types";
import { emptyShape, unlistedChangeList, unlistedChangesOf, withFirstVersionChanges, withUnlistedChanges } from "features/audit/services/unlisted-changes";

// ── Guard: every key of the project file is assigned (checked by tsc) ─────────
type DiskKey = keyof ProjectOnDisk;
type Unassigned = Exclude<DiskKey, keyof typeof TOP_LEVEL_TAB>;
type Unknown = Exclude<keyof typeof TOP_LEVEL_TAB, DiskKey>;
// A new top-level field of the project file without a tab, or a tab entry for
// a key the file does not have, fails the type check here.
const everyKeyAssigned: [Unassigned] extends [never] ? true : Unassigned = true;
const noStaleKey: [Unknown] extends [never] ? true : Unknown = true;

const FIXTURES = ["Simple_Test_Project", "SmokeDetector", "headlamp-iso21434", "cnc-ref"];
/** Runtime keys older files still carry; a re-save drops them — the change goes to project. */
const LEGACY_KEYS = ["lastOpened", "currentPhase", "isOpen", "hasUnsavedChanges", "filePath", "_migrated", "_fromVersion"];
const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, "../../../../fixtures", `${name}.tara.json`), "utf8"));

describe("guard: the tab of every key", () => {
  it("the type-level guards hold", () => {
    expect([everyKeyAssigned, noStaleKey]).toEqual([true, true]);
  });

  it.each(FIXTURES)("every top-level key of %s has a tab of its own, or is a legacy key (→ project)", (name) => {
    const unassigned = Object.keys(fixture(name)).filter((k) => !(k in TOP_LEVEL_TAB) && !LEGACY_KEYS.includes(k));
    expect(unassigned).toEqual([]);
    for (const k of LEGACY_KEYS) expect(tabOfPath([k])).toBe("project");
  });

  it("every phase the DiffService writes has a tab", () => {
    const source = readFileSync(join(__dirname, "../../../../../features/audit/services/diff-service.ts"), "utf8");
    const phases = [...new Set([...source.matchAll(/phase: "([a-z-]+)"/g)].map((m) => m[1]))];
    expect(phases.length).toBeGreaterThanOrEqual(9);
    expect(phases.filter((p) => !(p in PHASE_TAB))).toEqual([]);
  });
});

describe("tabOfPath", () => {
  it.each([
    [["risks", "risks", "[R-12]", "treatment"], "risks"],
    [["hazards", "hazards", "[H-1]", "inScope"], "hazards"],
    [["compliance", "families", "iec-62443-4-2"], "compliance"],
    [["info", "tags"], "project"],
    [["settings", "riskMatrix"], "project"],
    [["attackTrees", "trees"], "attack-trees"],
    [["phaseStatus", "1"], "hazards"],
    [["phaseStatus", "6"], "risks"],
    [["phaseStatus", "0"], "project"],
    [["phaseStatus"], "project"],
    [["cybersecurityConcept", "goals", "[G-1]"], "risks"],
    [["cybersecurityConcept", "verifications", "[V-1]"], "audit"],
    [["somethingNew", "x"], "project"],
    [["toString"], "project"],
    [[], "project"],
  ])("%j → %s", (path, tab) => {
    expect(tabOfPath(path)).toBe(tab);
  });
});

const item = (type: "added" | "modified" | "deleted", id: string, tab?: string) => ({ type, id, name: id, description: "", ...(tab ? { tab } : {}) });

describe("changesByTab", () => {
  it("phases by their tab, in tab-bar order, with counts by kind", () => {
    const phases = [
      { phase: "risks", phaseLabel: "Risks", changeCount: 2, changes: [item("modified", "R-1"), item("added", "R-2")] },
      { phase: "goals-claims", phaseLabel: "Goals & Claims", changeCount: 1, changes: [item("deleted", "G-1")] },
      { phase: "dfd", phaseLabel: "DFD", changeCount: 1, changes: [item("added", "P-1")] },
    ] as PhaseChanges[];
    const tabs = changesByTab(phases);
    expect(tabs.map((t) => [t.tab, t.label, t.count, t.added, t.modified, t.deleted])).toEqual([
      ["dfd", "DFD", 1, 1, 0, 0],
      ["risks", "Risks", 3, 1, 1, 1],
    ]);
    expect(tabs[1].phases.map((p) => p.phase)).toEqual(["risks", "goals-claims"]);
    expect(tabs[0].phases[0]).toBe(phases[2]); // a phase of one tab stays whole
  });

  it("the fields the DiffService does not cover are split by their own tab", () => {
    const [phase] = unlistedChangeList(
      unlistedChangesOf(
        { info: { name: "A" }, risks: { risks: [{ id: "r1", note: "a" }] }, hazards: { hazards: [{ id: "h1", title: "x" }] } },
        { info: { name: "B" }, risks: { risks: [{ id: "r1", note: "b" }] }, hazards: { hazards: [{ id: "h1", title: "y" }] } },
      ),
    );
    const tabs = changesByTab([phase]);
    expect(tabs.map((t) => [t.tab, t.count])).toEqual([
      ["project", 1],
      ["hazards", 1],
      ["risks", 1],
    ]);
    for (const t of tabs) {
      expect(t.phases).toHaveLength(1);
      expect(t.phases[0].phaseLabel).toBe("Changes the audit diff does not list");
      expect(t.phases[0].changeCount).toBe(1);
    }
  });

  it("every change is in exactly one tab: the counts add up", () => {
    const before = fixture("SmokeDetector");
    const after = JSON.parse(JSON.stringify(before));
    after.info.name = "Changed";
    const changedRisks = after.risks.risks.slice(0, 5);
    changedRisks.forEach((r: { note?: string }) => (r.note = "changed"));
    after.hazards = { ...(after.hazards ?? {}), extra: 1 };
    const phases = withUnlistedChanges([], JSON.stringify(before), JSON.stringify(after), true);
    const total = phases.reduce((n, p) => n + p.changeCount, 0);
    const tabs = changesByTab(phases);
    expect(tabs.reduce((n, t) => n + t.count, 0)).toBe(total);
    expect(tabs.map((t) => t.tab)).toEqual(["project", "hazards", "risks"]);
    expect(tabs.find((t) => t.tab === "risks")!.count).toBe(changedRisks.length);
    expect(changedRisks.length).toBeGreaterThan(1);
  });

  it("the count line: a record new or gone outside the DiffService counts as new / deleted (review 2026-12-28)", () => {
    const before = { hazards: { hazards: [{ id: "h1", title: "kept" }, { id: "h2", title: "gone" }] } };
    const after = { hazards: { hazards: [{ id: "h1", title: "changed" }, { id: "h3", title: "new" }] } };
    const [hazards] = changesByTab(withUnlistedChanges([], JSON.stringify(before), JSON.stringify(after), true));
    expect(hazards).toMatchObject({ tab: "hazards", count: 3, added: 1, modified: 1, deleted: 1 });
  });

  it("a phase without items that still counts gets its tab", () => {
    expect(changesByTab([{ phase: "assets", phaseLabel: "Assets", changeCount: 1, changes: [] }]).map((t) => [t.tab, t.count])).toEqual([["assets", 1]]);
  });

  it("nothing changed, no tab", () => {
    expect(changesByTab([])).toEqual([]);
  });
});

describe("first version — every value new, also outside the DiffService (review 2026-12-28)", () => {
  it("emptyShape keeps the structure, empties lists, drops values", () => {
    expect(emptyShape({ a: 1, b: { c: [1, 2], d: "x", e: { f: [] } }, g: [{ id: "x" }] })).toEqual({ b: { c: [], e: { f: [] } }, g: [] });
  });

  it("a first commit lists every hazard as new, under its tab", () => {
    const file = { info: { name: "A" }, hazards: { hazards: [{ id: "H-1", title: "a" }, { id: "H-2", title: "b" }], relations: [] } };
    const tabs = changesByTab(withFirstVersionChanges([], JSON.stringify(file)));
    expect(tabs.find((t) => t.tab === "hazards")).toMatchObject({ count: 2, added: 2, modified: 0 });
    expect(tabs.find((t) => t.tab === "project")).toMatchObject({ added: 1 });
  });

  it("unreadable text: the diff's lines only", () => {
    expect(withFirstVersionChanges([], "{ broken")).toEqual([]);
    expect(withFirstVersionChanges([], null)).toEqual([]);
  });
});
