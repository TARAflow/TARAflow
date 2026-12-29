// ==================== THREAT IDENTITY / REGENERATION MERGE ====================
// Pins the analyst-data-preservation contract of threat-identity.ts: a full
// regeneration must carry analyst-owned fields over from the previous set,
// matched by stable natural key, while recomputing every system-derived field.

import { describe, it, expect } from "vitest";
import { applyIsoAssetRelevance } from "../../../../../features/threats/services/sync-threats-with-graph";
import type { Threat } from "../../../../../features/threats/models/threat-types";
import {
  elementThreatNaturalKey,
  interactionThreatNaturalKey,
  buildThreatIndex,
  mergeProposedMitigations,
  mergeProposedVerifications,
  mergeGeneratedThreat,
  mergeGeneratedTables,
  retainManualThreatTables,
} from "../../../../../features/threats/services/threat-identity";

// ── Builders ────────────────────────────────────────────────────────────────

function baseThreat(over: Partial<Threat> = {}): Threat {
  return {
    id: "uuid-existing-0001",
    displayId: "P1-S-1",
    trustBoundaryId: null,
    trustBoundaryName: null,
    trustBoundaryDisplayId: null,
    strideCategory: "S",
    sequenceNumber: 1,
    linkedElement: {
      elementId: "e1",
      elementName: "Auth",
      elementType: "Process",
      displayId: "P-1",
    } as any,
    dataFlow: null,
    interactionContext: undefined,
    threatDescription: "fresh threat text",
    attackDescription: "fresh attack text",
    causeDescription: "fresh cause",
    threatActor: "external",
    linkedAssetIds: [],
    source: "generated:full",
    proposedMitigations: [],
    proposedVerifications: [],
    relevance: "unrated",
    workflowStatus: "open",
    evalNote: undefined,
    isTextCustomized: false,
    created: "2026-01-01T00:00:00.000Z",
    lastModified: "2026-01-01T00:00:00.000Z",
    templateId: "T-001",
    ...over,
  } as Threat;
}

// ── Natural keys ──────────────────────────────────────────────────────────────

describe("natural keys", () => {
  it("per-element key = elementId::stride", () => {
    expect(elementThreatNaturalKey(baseThreat())).toBe("e1::S");
  });

  it("per-element key is null when no linked element", () => {
    expect(
      elementThreatNaturalKey(baseThreat({ linkedElement: null })),
    ).toBeNull();
  });

  it("per-interaction data-flow key includes direction", () => {
    const t = baseThreat({
      linkedElement: null,
      dataFlow: { connectionId: "c9" } as any,
      interactionContext: { direction: "incoming" } as any,
    });
    expect(interactionThreatNaturalKey(t)).toBe("df::c9::S::incoming");
  });

  it("per-interaction sender/receiver of one flow do NOT collide", () => {
    const inc = baseThreat({
      linkedElement: null,
      dataFlow: { connectionId: "c9" } as any,
      interactionContext: { direction: "incoming" } as any,
    });
    const out = baseThreat({
      linkedElement: null,
      dataFlow: { connectionId: "c9" } as any,
      interactionContext: { direction: "outgoing" } as any,
    });
    expect(interactionThreatNaturalKey(inc)).not.toBe(
      interactionThreatNaturalKey(out),
    );
  });

  it("per-interaction interface threat keys on elementId", () => {
    const t = baseThreat({ dataFlow: null });
    expect(interactionThreatNaturalKey(t)).toBe("el::e1::S");
  });
});

// ── Index ─────────────────────────────────────────────────────────────────────

describe("buildThreatIndex", () => {
  it("keeps the first threat on a key collision and skips null keys", () => {
    const first = baseThreat({ id: "first" });
    const dup = baseThreat({ id: "dup" });
    const nokey = baseThreat({ id: "nokey", linkedElement: null });
    const index = buildThreatIndex(
      [{ trustBoundaryId: null, trustBoundaryName: "", displayIdentifier: "", threats: [first, dup, nokey] } as any],
      elementThreatNaturalKey,
    );
    expect(index.size).toBe(1);
    expect(index.get("e1::S")?.id).toBe("first");
  });
});

// ── Mitigation / verification merge ────────────────────────────────────────────

describe("mergeProposedMitigations", () => {
  it("carries analyst notes onto catalogue entries but recomputes derived flags", () => {
    const existing = [
      { id: "M-S-001", notes: "analyst note", alreadyImplemented: false },
    ];
    const fresh = [
      {
        id: "M-S-001",
        alreadyImplemented: true,
        implementedByProperty: "implementedControls.linkAuthentication",
        implementedByValue: "certificate",
      },
    ];
    const merged = mergeProposedMitigations(existing, fresh);
    expect(merged).toHaveLength(1);
    expect(merged[0].notes).toBe("analyst note");
    // Derived flags come from fresh (close-loop drift detection).
    expect(merged[0].alreadyImplemented).toBe(true);
    expect(merged[0].implementedByValue).toBe("certificate");
  });

  it("appends custom (no-id) analyst entries unchanged", () => {
    const existing = [{ notes: "custom analyst mitigation" }];
    const fresh = [{ id: "M-S-001" }];
    const merged = mergeProposedMitigations(existing, fresh);
    expect(merged).toHaveLength(2);
    expect(merged[1].notes).toBe("custom analyst mitigation");
    expect(merged[1].id).toBeUndefined();
  });

  it("does not clobber a fresh note with an absent analyst note", () => {
    const merged = mergeProposedMitigations(
      [{ id: "M-S-001" }],
      [{ id: "M-S-001", notes: "fresh note" }],
    );
    expect(merged[0].notes).toBe("fresh note");
  });
});

describe("mergeProposedVerifications", () => {
  it("carries notes and appends custom entries", () => {
    const merged = mergeProposedVerifications(
      [{ id: "V-S-001", notes: "keep me" }, { notes: "custom" }],
      [{ id: "V-S-001" }],
    );
    expect(merged).toHaveLength(2);
    expect(merged[0].notes).toBe("keep me");
    expect(merged[1].notes).toBe("custom");
  });
});

// ── Threat-level merge ─────────────────────────────────────────────────────────

describe("mergeGeneratedThreat", () => {
  it("returns fresh unchanged when there is no predecessor", () => {
    const fresh = baseThreat();
    expect(mergeGeneratedThreat(undefined, fresh)).toBe(fresh);
  });

  it("preserves relevance, workflow, evalNote and threatActor", () => {
    const existing = baseThreat({
      relevance: "not_relevant",
      workflowStatus: "reviewed",
      evalNote: "ruled out — internal only",
      threatActor: "insider" as any,
    });
    const fresh = baseThreat({ relevance: "unrated", workflowStatus: "open" });
    const merged = mergeGeneratedThreat(existing, fresh);
    expect(merged.relevance).toBe("not_relevant");
    expect(merged.workflowStatus).toBe("reviewed");
    expect(merged.evalNote).toBe("ruled out — internal only");
    expect(merged.threatActor).toBe("insider");
  });

  it("preserves relevanceOverridden (the analyst's relevance stays protected)", () => {
    const existing = baseThreat({ relevance: "not_relevant", relevanceOverridden: true });
    const fresh = baseThreat({ relevance: "unrated", relevanceOverridden: false });
    const merged = mergeGeneratedThreat(existing, fresh);
    expect(merged.relevance).toBe("not_relevant");
    expect(merged.relevanceOverridden).toBe(true);
  });

  it("an overridden relevance survives regeneration AND the next ISO sync", () => {
    // Regression: the flag was dropped on regeneration, so the next sync
    // re-derived relevance from the asset link and flipped the decision.
    const existing = baseThreat({
      relevance: "not_relevant",
      relevanceOverridden: true,
      workflowStatus: "reviewed",
      linkedAssetIds: ["A-1"],
    });
    const fresh = baseThreat({ linkedAssetIds: ["A-1"] });
    const merged = mergeGeneratedThreat(existing, fresh);
    const synced = applyIsoAssetRelevance(
      {
        perElementTables: [
          {
            trustBoundaryId: null,
            trustBoundaryName: "No Trust Boundary",
            displayIdentifier: "[UB]",
            threats: [merged],
          },
        ],
        perInteractionTables: [],
      } as any,
      true,
    );
    expect(synced.perElementTables[0].threats[0].relevance).toBe("not_relevant");
  });

  it("recomputes system-derived fields from fresh", () => {
    const existing = baseThreat({
      id: "uuid-existing-0001",
      displayId: "OLD-S-1",
      linkedAssetIds: ["A-stale"],
      templateId: "T-old",
      causeDescription: "stale cause",
    });
    const fresh = baseThreat({
      id: "uuid-fresh-0002",
      displayId: "P2-S-1",
      linkedAssetIds: ["A-current"],
      templateId: "T-001",
      causeDescription: "fresh cause",
    });
    const merged = mergeGeneratedThreat(existing, fresh);
    expect(merged.id).toBe("uuid-existing-0001"); // identity preserved
    expect(merged.displayId).toBe("P2-S-1"); // system-derived label from fresh
    expect(merged.linkedAssetIds).toEqual(["A-current"]);
    expect(merged.templateId).toBe("T-001");
    expect(merged.causeDescription).toBe("fresh cause");
  });

  it("keeps analyst-customised text only when isTextCustomized is set", () => {
    const customised = mergeGeneratedThreat(
      baseThreat({ isTextCustomized: true, threatDescription: "analyst wording" }),
      baseThreat({ threatDescription: "fresh template wording" }),
    );
    expect(customised.threatDescription).toBe("analyst wording");

    const notCustomised = mergeGeneratedThreat(
      baseThreat({ isTextCustomized: false, threatDescription: "old template" }),
      baseThreat({ threatDescription: "fresh template wording" }),
    );
    expect(notCustomised.threatDescription).toBe("fresh template wording");
  });

  it("a customised threat keeps its cause text too; the others take the fresh one (0.22)", () => {
    const customised = mergeGeneratedThreat(
      baseThreat({ isTextCustomized: true, causeDescription: "analyst cause" }),
      baseThreat({ causeDescription: "fresh cause" }),
    );
    expect(customised.causeDescription).toBe("analyst cause");
    const notCustomised = mergeGeneratedThreat(
      baseThreat({ isTextCustomized: false, causeDescription: "old cause" }),
      baseThreat({ causeDescription: "fresh cause" }),
    );
    expect(notCustomised.causeDescription).toBe("fresh cause");
  });

  it("preserves created and lastModified (no regeneration churn)", () => {
    const existing = baseThreat({
      created: "2025-06-01T10:00:00.000Z",
      lastModified: "2025-06-02T11:00:00.000Z",
    });
    const fresh = baseThreat({
      created: "2026-08-28T00:00:00.000Z",
      lastModified: "2026-08-28T00:00:00.000Z",
    });
    const merged = mergeGeneratedThreat(existing, fresh);
    expect(merged.created).toBe("2025-06-01T10:00:00.000Z");
    expect(merged.lastModified).toBe("2025-06-02T11:00:00.000Z");
  });
});

// ── Table-level merge (the generators' call) ────────────────────────────────────

describe("mergeGeneratedTables", () => {
  it("matches across renumber: fresh id changes, analyst fields survive", () => {
    // Previous set: element was P-1, analyst rated it and annotated a mitigation.
    const previous = [
      {
        trustBoundaryId: null,
        trustBoundaryName: "No Trust Boundary",
        displayIdentifier: "[UB]",
        threats: [
          baseThreat({
            id: "uuid-stable-0001",
            displayId: "P1-S-1",
            relevance: "relevant",
            evalNote: "confirmed",
            proposedMitigations: [{ id: "M-S-001", notes: "wire up mTLS" }],
          }),
        ],
      } as any,
    ];
    // Fresh set after renumber P-1 → P-2: same element (e1), new display id.
    const fresh = [
      {
        trustBoundaryId: null,
        trustBoundaryName: "No Trust Boundary",
        displayIdentifier: "[UB]",
        threats: [
          baseThreat({
            id: "uuid-fresh-9999",
            displayId: "P2-S-1",
            relevance: "unrated",
            evalNote: undefined,
            proposedMitigations: [{ id: "M-S-001" }],
          }),
        ],
      } as any,
    ];

    const merged = mergeGeneratedTables(fresh, previous, elementThreatNaturalKey);
    const t = merged[0].threats[0];
    expect(t.displayId).toBe("P2-S-1"); // display id tracks renumber
    expect(t.id).toBe("uuid-stable-0001"); // identity preserved across renumber
    expect(t.relevance).toBe("relevant"); // analyst rating survived
    expect(t.evalNote).toBe("confirmed");
    expect(t.proposedMitigations[0].notes).toBe("wire up mTLS");
  });

  it("returns fresh tables unchanged when there is no previous set", () => {
    const fresh = [
      { trustBoundaryId: null, trustBoundaryName: "", displayIdentifier: "", threats: [baseThreat()] } as any,
    ];
    expect(mergeGeneratedTables(fresh, undefined, elementThreatNaturalKey)).toBe(fresh);
  });
});

describe("mergeGeneratedTables — manual threat preservation (keepManual)", () => {
  const genThreat = () =>
    baseThreat({ id: "uuid-gen-1", displayId: "P1-S-1", source: "generated:full" });
  const manualThreat = (over: Partial<Threat> = {}) =>
    baseThreat({
      id: "uuid-manual-1",
      displayId: "P1-M-1",
      strideCategory: "T",
      source: "manual",
      threatDescription: "analyst-authored supply-chain threat",
      ...over,
    });
  const tbl = (threats: Threat[], displayIdentifier = "[UB]", trustBoundaryId: string | null = null) =>
    ({ trustBoundaryId, trustBoundaryName: "No Trust Boundary", displayIdentifier, threats } as any);

  it("drops manual threats by default (unchanged behaviour)", () => {
    const previous = [tbl([genThreat(), manualThreat()])];
    const fresh = [tbl([genThreat()])];
    const merged = mergeGeneratedTables(fresh, previous, elementThreatNaturalKey);
    expect(merged[0].threats).toHaveLength(1);
    expect(merged[0].threats.some((t) => t.source === "manual")).toBe(false);
  });

  it("keepManual re-attaches a manual threat to the matching fresh table", () => {
    const previous = [tbl([genThreat(), manualThreat()])];
    const fresh = [tbl([genThreat()])];
    const merged = mergeGeneratedTables(fresh, previous, elementThreatNaturalKey, {
      keepManual: true,
    });
    expect(merged).toHaveLength(1);
    expect(merged[0].threats).toHaveLength(2);
    const manual = merged[0].threats.find((t) => t.source === "manual");
    expect(manual?.displayId).toBe("P1-M-1");
  });

  it("keepManual lets a manual threat coexist with a generated one of the same element+STRIDE", () => {
    // manual threat shares element e1 + STRIDE S with the generated row → same
    // natural key, but they are distinct rows and must both survive.
    const previous = [tbl([genThreat(), manualThreat({ strideCategory: "S", displayId: "P1-S-2" })])];
    const fresh = [tbl([genThreat()])];
    const merged = mergeGeneratedTables(fresh, previous, elementThreatNaturalKey, {
      keepManual: true,
    });
    expect(merged[0].threats).toHaveLength(2);
    expect(merged[0].threats.filter((t) => t.strideCategory === "S")).toHaveLength(2);
  });

  it("keepManual preserves an orphaned manual threat whose table no longer exists", () => {
    // Previous had two tables; the fresh set no longer has the [DB] grouping
    // (element/boundary deleted). Its manual threat must not vanish.
    const previous = [
      tbl([genThreat()], "[UB]"),
      tbl([manualThreat({ displayId: "P9-M-1" })], "[DB]", "tb-db"),
    ];
    const fresh = [tbl([genThreat()], "[UB]")];
    const merged = mergeGeneratedTables(fresh, previous, elementThreatNaturalKey, {
      keepManual: true,
    });
    const allManual = merged.flatMap((table) => table.threats).filter((t) => t.source === "manual");
    expect(allManual).toHaveLength(1);
    expect(allManual[0].displayId).toBe("P9-M-1");
  });
  // Review 2026-11-22: a boundary's display id changes while it stays the same
  // boundary — an imported component's boundary gets the instance prefix with
  // its next update (0.20 item 17), an analyst renames "[CASE]". The manual
  // threat stays in its table instead of a left-over one.
  it("keepManual: the table is found by the boundary id, not its display id", () => {
    const previous = [tbl([genThreat(), manualThreat()], "[CASE]", "tb-case")];
    const fresh = [tbl([genThreat()], "[SD1:CASE]", "tb-case")];
    const merged = mergeGeneratedTables(fresh, previous, elementThreatNaturalKey, { keepManual: true });
    expect(merged).toHaveLength(1);
    expect(merged[0].displayIdentifier).toBe("[SD1:CASE]");
    expect(merged[0].threats.map((t) => t.source)).toEqual(["generated:full", "manual"]);
  });

  it("keepManual: tables without a boundary still by their label", () => {
    const previous = [tbl([genThreat()], "[DF]"), tbl([manualThreat()], "[EE]")];
    const fresh = [tbl([genThreat()], "[DF]"), tbl([], "[EE]")];
    const merged = mergeGeneratedTables(fresh, previous, elementThreatNaturalKey, { keepManual: true });
    expect(merged.find((t) => t.displayIdentifier === "[EE]")?.threats.map((t) => t.source)).toEqual(["manual"]);
    expect(merged.find((t) => t.displayIdentifier === "[DF]")?.threats.map((t) => t.source)).toEqual(["generated:full"]);
  });
});

describe("mergeGeneratedTables — a kept threat whose rule returns", () => {
  // The analyst kept a generated threat as manual after a rule change
  // (drift review → Keep). A later rule change produces it again.
  const tbl = (threats: Threat[]) =>
    ({ trustBoundaryId: null, trustBoundaryName: "No Trust Boundary", displayIdentifier: "[UB]", threats } as any);
  const kept = () =>
    baseThreat({
      id: "uuid-kept-1",
      displayId: "P1-S-1",
      source: "manual",
      retainedAfterRuleChange: { at: "2026-10-13T18:13:53.508Z", previousSource: "generated:classic" },
      relevance: "relevant",
      relevanceOverridden: true,
      workflowStatus: "reviewed",
      evalNote: "confirm in workshop",
    });
  const fresh = () =>
    baseThreat({ id: "uuid-fresh-9", displayId: "P1-S-1", source: "generated:cianaaa" });

  it.each([false, true])("merges it back as the generated threat (keepManual %s)", (keepManual) => {
    const merged = mergeGeneratedTables([tbl([fresh()])], [tbl([kept()])], elementThreatNaturalKey, {
      keepManual,
    });
    const threats = merged.flatMap((t) => t.threats);
    expect(threats).toHaveLength(1); // neither dropped nor duplicated
    const t = threats[0];
    expect(t.id).toBe("uuid-kept-1"); // identity kept — references stay linked
    expect(t.source).toBe("generated:cianaaa");
    expect(t.retainedAfterRuleChange).toBeUndefined();
    expect(t.relevance).toBe("relevant");
    expect(t.relevanceOverridden).toBe(true);
    expect(t.workflowStatus).toBe("reviewed");
    expect(t.evalNote).toBe("confirm in workshop");
  });

  it("a generated predecessor of the same key wins; the kept threat stays manual", () => {
    const gen = baseThreat({ id: "uuid-gen-1", source: "generated:classic", evalNote: "gen" });
    const merged = mergeGeneratedTables([tbl([fresh()])], [tbl([gen, kept()])], elementThreatNaturalKey, {
      keepManual: true,
    });
    const threats = merged.flatMap((t) => t.threats);
    expect(threats.find((t) => t.id === "uuid-gen-1")?.source).toBe("generated:cianaaa");
    expect(threats.find((t) => t.id === "uuid-kept-1")?.source).toBe("manual");
  });

  it("an analyst-authored manual threat is still never merged", () => {
    const authored = baseThreat({ id: "uuid-m", source: "manual", evalNote: "mine" });
    const merged = mergeGeneratedTables([tbl([fresh()])], [tbl([authored])], elementThreatNaturalKey, {
      keepManual: true,
    });
    const threats = merged.flatMap((t) => t.threats);
    expect(threats).toHaveLength(2);
    expect(threats.find((t) => t.source === "generated:cianaaa")?.id).toBe("uuid-fresh-9");
  });
});

describe("retainManualThreatTables", () => {
  const gen = () => baseThreat({ id: "uuid-g", displayId: "P1-S-1", source: "generated:full" });
  const man = (over: Partial<Threat> = {}) =>
    baseThreat({ id: "uuid-m", displayId: "P1-M-1", source: "manual", ...over });
  const tbl = (threats: Threat[], displayIdentifier = "[UB]") =>
    ({ trustBoundaryId: null, trustBoundaryName: "", displayIdentifier, threats } as any);

  it("keeps only manual threats and drops emptied tables", () => {
    const tables = [tbl([gen(), man()]), tbl([gen()], "[DB]")];
    const kept = retainManualThreatTables(tables);
    expect(kept).toHaveLength(1); // [DB] had no manual threat → dropped
    expect(kept[0].threats).toHaveLength(1);
    expect(kept[0].threats[0].source).toBe("manual");
  });

  it("returns an empty array when there are no manual threats", () => {
    expect(retainManualThreatTables([tbl([gen()])])).toEqual([]);
  });
});

// ── Identity preservation (Strategy A) ───────────────────────────────────────

describe("identity preservation on merge", () => {
  it("keeps the existing UUID id and takes the fresh displayId", () => {
    // Existing threat was renumbered away: its label is now P2-S-1, but its
    // stable UUID must survive a full regeneration unchanged.
    const existing = baseThreat({
      id: "uuid-STABLE-42",
      displayId: "P1-S-1",
      relevance: "relevant",
    });
    const fresh = baseThreat({
      id: "uuid-FRESH-99", // createEmptyThreat mints a new UUID every run
      displayId: "P2-S-1", // regenerated label after the renumber
    });

    const merged = mergeGeneratedThreat(existing, fresh);

    expect(merged.id).toBe("uuid-STABLE-42"); // identity preserved
    expect(merged.displayId).toBe("P2-S-1"); // label regenerated
    expect(merged.relevance).toBe("relevant"); // analyst field preserved
  });

  it("a genuinely new threat keeps its fresh UUID and label", () => {
    const fresh = baseThreat({ id: "uuid-NEW-1", displayId: "P3-S-1" });
    const merged = mergeGeneratedThreat(undefined, fresh);
    expect(merged.id).toBe("uuid-NEW-1");
    expect(merged.displayId).toBe("P3-S-1");
  });

  it("table merge preserves the prior UUID for a natural-key match", () => {
    const prior = {
      trustBoundaryId: null,
      trustBoundaryName: "",
      displayIdentifier: "",
      threats: [
        baseThreat({
          id: "uuid-PRIOR",
          displayId: "P1-S-1",
          relevance: "relevant",
        }),
      ],
    } as any;
    const regenerated = {
      trustBoundaryId: null,
      trustBoundaryName: "",
      displayIdentifier: "",
      threats: [baseThreat({ id: "uuid-REGEN", displayId: "P2-S-1" })],
    } as any;

    const [out] = mergeGeneratedTables(
      [regenerated],
      [prior],
      elementThreatNaturalKey,
    );

    expect(out.threats[0].id).toBe("uuid-PRIOR");
    expect(out.threats[0].displayId).toBe("P2-S-1");
    expect(out.threats[0].relevance).toBe("relevant");
  });
});

describe("mergeGeneratedTables — manualHints (custom mitigation catalog CM-1)", () => {
  const tbl = (threats: Threat[]) =>
    ({ trustBoundaryId: null, trustBoundaryName: "", displayIdentifier: "[UB]", threats } as any);
  const gen = baseThreat({ id: "uuid-gen-1", displayId: "P1-S-1", source: "generated:full" });
  const manual = baseThreat({
    id: "uuid-manual-1",
    displayId: "P1-S-2",
    source: "manual",
    proposedMitigations: [{ id: "M-S-001" }, { notes: "free text" }],
  });

  it("a kept manual threat's catalog entries get the element's implemented flags", () => {
    const merged = mergeGeneratedTables([tbl([gen])], [tbl([gen, manual])], elementThreatNaturalKey, {
      keepManual: true,
      manualHints: (t) =>
        t.id === "uuid-manual-1"
          ? [{ id: "M-S-001", alreadyImplemented: true, implementedByProperty: "p", implementedByValue: "v" }]
          : [],
    });
    const kept = merged[0].threats.find((t) => t.source === "manual")!;
    expect(kept.proposedMitigations).toEqual([
      { id: "M-S-001", alreadyImplemented: true, implementedByProperty: "p", implementedByValue: "v" },
      { notes: "free text" },
    ]);
    // generated threats are left to the generator
    expect(merged[0].threats.find((t) => t.source !== "manual")).toEqual(gen);
  });
});

