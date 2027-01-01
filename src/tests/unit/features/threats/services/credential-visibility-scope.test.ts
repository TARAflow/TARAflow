// 0.22 item 8, D9 (update-key-credential-coverage.md §7), patch 51: the
// threat matcher reads registered fields with the element's visibility
// context in the analysis graph — the same builder as the DFD form and the
// matrix (`visibilityContexts`), fed with the graph the generator works on.
// Fields whose visibility depends on the incoming flows (loginLockout,
// passwordStrength) are read as the matrix reads them; the strategy takes a
// slot back (D7) with the same scope the generator chooses the template with.

import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildDfdGraph } from "features/dfd";
import { toReferenceGraph } from "app/utils/to-reference-graph";
import { graphVisibilityContexts, isFieldShown, modelField, visibilityContexts, type ModelField } from "shared/models/property-visibility";
import { elementMatchScope } from "features/threats/services/per-element/element-match-scope";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import { UnifiedStrategy } from "features/threats/services/strategies/unified-strategy";
import { credentialFacts } from "features/threats/services/credential-exposure";
import { getAllElementTemplates } from "features/threats/services/threat-catalog-service";
import type { ElementTemplate, ThreatConfiguration, ThreatProjectData } from "features/threats/models/threat-types";
import type { DFDElementReference } from "shared";

const LOCKOUT = modelField("loginLockout") as ModelField;

const CONFIG = {
  activeMethod: "per-element",
  zeroTrustMode: false,
  showThreatActor: false,
  forceClassicMode: false,
  customElementTemplates: [],
  customInteractionTemplates: [],
  customMitigations: [],
  customVerifications: [],
} as unknown as ThreatConfiguration;

/** EE-1 logs in to P-1 with a password (or what `auth` says). */
function graph(processProps: Record<string, unknown>, auth = "password") {
  const ee = { id: "ee1", type: "ExternalEntity", name: "Operator", displayId: "EE-1", properties: {} };
  const p = { id: "p1", type: "Process", name: "Web UI", displayId: "P-1", properties: processProps };
  const tb = { id: "tb1", type: "TrustBoundary", name: "TB", displayId: "TB-1", properties: {} };
  const flow = { id: "df1", from: "ee1", to: "p1", displayId: "DF-1", name: "login", properties: { endpointAuthentication: auth } };
  return {
    elementsById: new Map<string, unknown>([
      [ee.id, ee],
      [p.id, p],
      [tb.id, tb],
    ]),
    connectionsById: new Map([[flow.id, flow]]),
    effectiveElementTrustBoundary: new Map([[p.id, tb.id]]),
    elementPhysicalBoundaries: new Map(),
    elementChipBoundaries: new Map(),
    incomingConnections: new Map([[p.id, [flow.id]]]),
    outgoingConnections: new Map([[ee.id, [flow.id]]]),
  } as never;
}

const project = (g: unknown): ThreatProjectData =>
  ({ info: { tags: { domain: [], regulation: [], platform: [] } }, dfdGraph: g, assetDataRef: { assets: [] }, threats: { configuration: CONFIG } }) as unknown as ThreatProjectData;

const element = (g: { elementsById: Map<string, unknown> }, id: string) => g.elementsById.get(id) as DFDElementReference;

describe("graphVisibilityContexts — the same builder as the form and the matrix", () => {
  it("equals visibilityContexts over the graph's elements and flows, cached per graph", () => {
    const g = graph({ authenticationRequired: "yes" }) as { elementsById: Map<string, never>; connectionsById: Map<string, never> };
    const contextOf = graphVisibilityContexts(g);
    expect(graphVisibilityContexts(g)).toBe(contextOf);
    expect(contextOf("p1")).toEqual(visibilityContexts([...g.elementsById.values()], [...g.connectionsById.values()])("p1"));
    expect(contextOf("p1")!.incoming.map((l) => l.flow.id)).toEqual(["df1"]);
    expect(isFieldShown(LOCKOUT, contextOf("p1")!)).toBe(true);
  });

  it("leveled SmokeDetector: DF-5a drawn to MP-2 on Top reaches P-11 — the analysis reads the leaf, as the matrix does", () => {
    const fx = JSON.parse(readFileSync("src/tests/fixtures/leveled/smoke-detector-leveled.json", "utf-8"));
    const g = toReferenceGraph(
      buildDfdGraph({ xml: fx.leveledXml, pages: fx.pages, elements: fx.leveledElements, connections: fx.connections, assets: fx.assets ?? [] }),
    );
    expect(g.elementsById.has("mp_ctl")).toBe(false); // decomposed: not analysed
    const to = g.connectionsById.get("DF-5a")!.to;
    expect(g.elementsById.get(to)?.displayId).toBe("P-11");
    const context = graphVisibilityContexts(g)(to)!;
    expect(context.incoming.map((l) => l.flow.id)).toContain("DF-5a");
    // P-11 terminates TLS and hands the login on (authenticationRequired "no"): no lockout asked there
    expect(isFieldShown(LOCKOUT, context)).toBe(false);
  });
});

describe("elementMatchScope carries the visibility context (Process / Multiprocess)", () => {
  it("a process in the graph: its context with the incoming login", () => {
    const g = graph({ authenticationRequired: "yes" });
    const scope = elementMatchScope(element(g, "p1"), project(g));
    expect(scope?.visibility?.element.id).toBe("p1");
    expect(scope?.visibility?.incoming.map((l) => l.flow.id)).toEqual(["df1"]);
  });

  it("no context for other types or an element outside the graph", () => {
    const g = graph({});
    expect(elementMatchScope(element(g, "ee1"), project(g))?.visibility).toBeUndefined();
    expect(elementMatchScope({ id: "df1", type: "DataFlow" }, project(g))?.visibility).toBeUndefined();
    expect(elementMatchScope({ id: "px", type: "Process" }, project(g))?.visibility).toBeUndefined();
  });
});

describe("credentialFacts — read where shown, with the flows (D9: explicit none only)", () => {
  const facts = (props: Record<string, unknown>, auth = "password", withFlows = true) => {
    const g = graph(props, auth);
    const visibility = withFlows ? elementMatchScope(element(g, "p1"), project(g))?.visibility : undefined;
    return credentialFacts("Process", props, visibility);
  };

  it.each([{ loginLockout: "none" }, { passwordStrength: "none" }, { loginLockout: "none", passwordStrength: "none" }])(
    "%j on a process a password login reaches: exposed — only with the flows",
    (props) => {
      expect(facts({ authenticationRequired: "yes", ...props }).bruteForceExposed).toBe(true);
      expect(facts({ authenticationRequired: "yes", ...props }, "password", false).bruteForceExposed).toBe(false);
    },
  );

  it.each([{}, { loginLockout: "not_specified" }, { loginLockout: "delay" }, { passwordStrength: "fixed_rules" }, { loginLockout: "admin_unlock", passwordStrength: "configurable_policy" }])(
    "%j: not exposed",
    (props) => {
      expect(facts({ authenticationRequired: "yes", ...props }).bruteForceExposed).toBe(false);
    },
  );

  it("hidden: the element says it does not authenticate, or no guessable login / password reaches it", () => {
    expect(facts({ authenticationRequired: "no", loginLockout: "none", passwordStrength: "none" }).bruteForceExposed).toBe(false);
    expect(facts({ authenticationRequired: "yes", loginLockout: "none", passwordStrength: "none" }, "certificate").bruteForceExposed).toBe(false);
  });

  it("a certificate login: passwordStrength hidden; pairing reaches the lockout only", () => {
    expect(facts({ authenticationRequired: "yes", passwordStrength: "none" }, "pairing").bruteForceExposed).toBe(false);
    expect(facts({ authenticationRequired: "yes", loginLockout: "none" }, "pairing").bruteForceExposed).toBe(true);
  });

  it("a Multiprocess with a boundary password: the element alone shows both fields", () => {
    const props = { boundaryAuthentication: "password", loginLockout: "none" };
    expect(credentialFacts("Multiprocess", props).bruteForceExposed).toBe(true);
  });
});

describe("D7 with the same scope: a gap read through the flows takes its slot back", () => {
  // a gap template asking for the derived key — the catalogue's own (TID-314)
  // comes with patch 53; here a stand-in, removed after each test
  const probe = {
    id: "S-PROBE",
    strideCategory: "S",
    elementTypes: ["Process"],
    context: { bruteForceExposed: true },
    mitigations: ["M-S-001"],
    verifications: [],
    isCustom: false,
    domain: "gap",
  } as unknown as ElementTemplate;
  const templates = getAllElementTemplates();
  afterEach(() => {
    const i = templates.indexOf(probe);
    if (i >= 0) templates.splice(i, 1);
  });

  it("functional_block with loginLockout none and a password login: S is back with the probe", () => {
    templates.push(probe);
    const props = { processSemantic: "functional_block", authenticationRequired: "yes", loginLockout: "none" };
    const g = graph(props);
    const p = project(g);
    const el = element(g, "p1");
    expect(new UnifiedStrategy().getStrideCategories(el, ["S", "T", "R", "I", "D", "E"], p, CONFIG).reclaimed).toEqual(["S"]);
    const s = elementThreatGenerator
      .generateThreatsForProject(p, CONFIG, { keepManual: false })
      .flatMap((t) => t.threats)
      .find((t) => t.linkedElement?.elementId === "p1" && t.strideCategory === "S");
    expect(s?.templateId).toBe("S-PROBE");
  });

  it("the same element read without the flows would not take it back — the flows decide", () => {
    templates.push(probe);
    const props = { processSemantic: "functional_block", authenticationRequired: "yes", loginLockout: "none" };
    const g = graph(props, "certificate");
    expect(new UnifiedStrategy().getStrideCategories(element(g, "p1"), ["S", "R"], project(g), CONFIG).reclaimed).toEqual([]);
  });
});
