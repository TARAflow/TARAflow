// R-17 step 3b: the prefilled reasons of tool changes — schema migration,
// derived values only, regeneration after a catalogue stamp change.

import { describe, expect, it } from "vitest";
import { toolChangeFacts, toolReasons, type ToolReasonTexts } from "features/audit/models/tool-reasons";
import type { TabChanges } from "features/audit/models/change-tabs";

const texts: ToolReasonTexts = {
  migration: (from, to) => `migration ${from}->${to}`,
  derived: () => "derived",
  regeneration: (v) => `regeneration ${v}`,
  textConversion: (l) => `conversion ${l}`,
};

const tab = (id: TabChanges["tab"], phases: string[]): TabChanges => ({
  tab: id,
  label: id,
  count: phases.length,
  added: 0,
  modified: phases.length,
  deleted: 0,
  phases: phases.map((phase) => ({ phase, phaseLabel: phase, changeCount: 1, changes: [] })),
});

const table = { id: "t" };

describe("toolChangeFacts", () => {
  it("schema of HEAD ≠ now → migration (a file before versioning counts as 0)", () => {
    expect(toolChangeFacts({ schemaVersion: 14 }, { schemaVersion: 15 })).toEqual({ migration: { from: 14, to: 15 } });
    expect(toolChangeFacts({}, { schemaVersion: 15 })).toEqual({ migration: { from: 0, to: 15 } });
    expect(toolChangeFacts({ schemaVersion: 15 }, { schemaVersion: 15 })).toEqual({});
  });

  it("no file at HEAD (first commit) → no facts", () => {
    expect(toolChangeFacts(null, { schemaVersion: 15 })).toEqual({});
  });

  it("a catalogue stamp changed on a file with generated threats → regeneration per method (unstamped = 1)", () => {
    const before = { schemaVersion: 15, threats: { perElementTables: [table], perInteractionTables: [], catalogStamp: { "per-element": 2 } } };
    const after = { schemaVersion: 15, threats: { catalogStamp: { "per-element": 3, "per-interaction": 2 } } };
    expect(toolChangeFacts(before, after).regeneration).toEqual([
      { method: "per-element", from: 2, to: 3 },
      { method: "per-interaction", from: 1, to: 2 },
    ]);
  });

  it("the first generation (no threats at HEAD) is not a regeneration", () => {
    const before = { schemaVersion: 15, threats: { perElementTables: [], perInteractionTables: [] } };
    const after = { schemaVersion: 15, threats: { catalogStamp: { "per-element": 3 } } };
    expect(toolChangeFacts(before, after)).toEqual({});
  });

  it("an unchanged stamp is no regeneration", () => {
    const threats = { perElementTables: [table], catalogStamp: { "per-element": 3 } };
    expect(toolChangeFacts({ schemaVersion: 15, threats }, { schemaVersion: 15, threats })).toEqual({});
  });
});

describe("toolChangeFacts — threat text conversion (0.22 item 5a)", () => {
  const withThreats = (threats: { id: string; templateRef?: unknown }[], language?: string) => ({
    schemaVersion: 15,
    ...(language ? { info: { language } } : { info: {} }),
    threats: { perElementTables: [{ threats }], perInteractionTables: [] },
  });
  const ref = { kind: "element", domain: "general" };

  it("a language set on a file that had threats → conversion", () => {
    expect(toolChangeFacts(withThreats([{ id: "a" }]), withThreats([{ id: "a", templateRef: ref }], "de")).textConversion).toEqual({ language: "de" });
  });

  it("the re-check: a threat of HEAD without templateRef has one now, same language → conversion", () => {
    expect(toolChangeFacts(withThreats([{ id: "a", templateRef: ref }, { id: "b" }], "de"), withThreats([{ id: "a", templateRef: ref }, { id: "b", templateRef: ref }], "de")).textConversion).toEqual({ language: "de" });
  });

  it("the first generation (no threats at HEAD), a new threat with templateRef, no language → no conversion", () => {
    expect(toolChangeFacts(withThreats([]), withThreats([{ id: "a", templateRef: ref }], "en")).textConversion).toBeUndefined();
    expect(toolChangeFacts(withThreats([{ id: "a", templateRef: ref }], "de"), withThreats([{ id: "a", templateRef: ref }, { id: "n", templateRef: ref }], "de")).textConversion).toBeUndefined();
    expect(toolChangeFacts(withThreats([{ id: "a" }]), withThreats([{ id: "a" }])).textConversion).toBeUndefined();
  });
});

describe("toolReasons", () => {
  it("derived values only → prefilled derived; a tab with own changes gets nothing", () => {
    const { drafts, suggestions } = toolReasons([tab("threats", ["threats"]), tab("risks", ["derived"])], {}, texts);
    expect(drafts).toEqual({ risks: { text: "derived", categories: ["derived"], auto: ["derived"] } });
    expect(suggestions).toEqual({});
  });

  it("a tab mixing derived and listed changes is the analyst's", () => {
    expect(toolReasons([tab("risks", ["derived", "risks"])], {}, texts)).toEqual({ drafts: {}, suggestions: {} });
  });

  it("migration → a derived-only tab is prefilled; General, which may hold the analyst's changes, is only offered it", () => {
    const { drafts, suggestions } = toolReasons(
      [tab("project", ["unlisted"]), tab("threats", ["threats"]), tab("risks", ["derived"])],
      { migration: { from: 14, to: 15 } },
      texts,
    );
    expect(drafts).toEqual({ risks: { text: "migration 14->15", categories: ["migration"], auto: ["migration"] } });
    expect(suggestions).toEqual({ project: { text: "migration 14->15", categories: ["migration"] } });
  });

  it("regeneration → Threats is offered it, with the versions — never prefilled (review 2026-12-28)", () => {
    const { drafts, suggestions } = toolReasons(
      [tab("threats", ["threats"])],
      { regeneration: [{ method: "per-element", from: 2, to: 3 }, { method: "per-interaction", from: 1, to: 2 }] },
      texts,
    );
    expect(drafts).toEqual({});
    expect(suggestions).toEqual({ threats: { text: "regeneration per-element 2 → 3, per-interaction 1 → 2", categories: ["regeneration"] } });
  });

  it("text conversion → Threats and Risks are offered it with the language — never prefilled; a regeneration keeps Threats", () => {
    const tabs = [tab("threats", ["threats"]), tab("risks", ["risks"])];
    expect(toolReasons(tabs, { textConversion: { language: "de" } }, texts)).toEqual({
      drafts: {},
      suggestions: { threats: { text: "conversion de", categories: ["migration"] }, risks: { text: "conversion de", categories: ["migration"] } },
    });
    const both = toolReasons(tabs, { textConversion: { language: "de" }, regeneration: [{ method: "per-element", from: 2, to: 3 }] }, texts);
    expect(both.suggestions.threats?.categories).toEqual(["regeneration"]);
    expect(both.suggestions.risks?.text).toBe("conversion de");
  });
});
