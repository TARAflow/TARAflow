// ==================== BUILD DFD GRAPH ====================
// The one entry point for the analysis graph of a DFD
// (leveled-dfd-multi-diagram-design.md §6, Phase 2c).
//
//   single page   exactly as before: the graph builder derives boundaries,
//                 nesting and crossed interfaces from the page's geometry
//   several pages the effective model (§6): only leaves as elements, every
//                 flow with its stitched endpoints, boundaries / nesting /
//                 interfaces resolved over all pages and handed to the
//                 builder as precomputed facts. Excluded flows (EE→EE,
//                 excludeFromThreatGen, abstract with a valid refinement)
//                 are left out of the graph — but the validator still gets
//                 every drawn flow (validationConnections), as on one page.
//
// The records (properties, asset relations) are the caller's — persisted or
// merged — and only fall back to the parsed ones for cells the caller does
// not know yet. The builder never writes into them (0.21, graph builder
// design): a caller that saves the DFD takes the records with the derived
// values from buildDfdGraphWithRecords.

import { inspectDrawioPages } from "shared";
import type { DFDConnection, DFDElement, DFDPage } from "../models/dfd-types";
import type { DFDAsset } from "../models/dfd-asset-types";
import type { DFDGraph } from "../models/dfd-graph-types";
import {
  applyDerivedProperties,
  DefaultDFDGraphBuilder,
  type DerivedDfdProperties,
  type PrecomputedGraphFacts,
} from "./dfd-graph-builder";
import type { EffectiveModel } from "./leveled";
import {
  collectLeveledFindings,
  type LeveledFindings,
} from "./leveled/leveled-findings";
import { analyseLeveled, type LeveledAnalysis } from "./leveled/leveled-analysis";

export interface DfdGraphSource {
  xml?: string;
  pages?: readonly DFDPage[];
  elements: DFDElement[];
  connections: DFDConnection[];
  assets: DFDAsset[];
}

/**
 * What the analysis sees of a DFD: for a single page its records as they
 * are; for a leveled DFD the leaves, the stitched (non-excluded) flows and
 * the precomputed facts. The graph AND the validator take this view, so a
 * decomposed multiprocess is neither analysed nor validated as an element,
 * and flow checks see the resolved endpoints (e.g. the TLS terminator is
 * P-11, not the multiprocess the flow is drawn to on Top).
 */
export interface AnalysisView {
  elements: DFDElement[];
  /** The flows the graph and the threat generation use — not the excluded ones. */
  connections: DFDConnection[];
  /**
   * Every drawn flow, excluded ones included (EE → EE, abstract with a valid
   * refinement, excludeFromThreatGen), with the endpoints of the effective
   * model — what the validator checks, as on a single-page DFD. Single page:
   * the same list as `connections`.
   */
  validationConnections: DFDConnection[];
  facts?: PrecomputedGraphFacts;
  /** Leveled DFD only: findings of the page tree and the effective model
   *  (§7), handed to the validator. */
  leveledFindings?: LeveledFindings;
  /**
   * Leveled DFD only: the decomposed multiprocesses (absent from `elements`,
   * the analysis reads their parts) and the drawn records they are seen
   * with in the DFD form — for the D10 (a) notice.
   */
  decomposed?: DecomposedRecords;
}

export interface DecomposedRecords {
  /** Ids of the decomposed multiprocesses. */
  ids: string[];
  /** All element records, with their drawn connections. */
  elements: DFDElement[];
  connections: DFDConnection[];
  /** Element id → the decomposed multiprocess it belongs to (one level; walk it for any depth). */
  parentOf: ReadonlyMap<string, string>;
  /** The analysed leaves and their flows (endpoints resolved) — how the threats read them. */
  leaves: DFDElement[];
  leafConnections: DFDConnection[];
}

export function buildAnalysisView(source: DfdGraphSource): AnalysisView {
  if (!isLeveled(source.xml)) {
    return {
      elements: source.elements,
      connections: source.connections,
      validationConnections: source.connections,
    };
  }
  const leveled = effectiveModelOf(source);
  return {
    ...graphInputOf(leveled.model, leveled.records),
    leveledFindings: collectLeveledFindings({
      ...leveled,
      persistedPages: source.pages,
      assets: source.assets,
    }),
  };
}

/**
 * @param view the analysis view if the caller already built it (to validate
 *             with the same view); built here otherwise
 */
export function buildDfdGraph(
  source: DfdGraphSource,
  view: AnalysisView = buildAnalysisView(source),
): DFDGraph {
  return new DefaultDFDGraphBuilder().build({ ...view, assets: source.assets });
}

/**
 * The graph and the source's records with the derived values applied
 * (graph builder design G3): for the callers that save the DFD. The source
 * itself is never written; a record is replaced only when a derived value
 * changes — the same arrays when nothing changes.
 */
export function buildDfdGraphWithRecords(
  source: DfdGraphSource,
  view: AnalysisView = buildAnalysisView(source),
): {
  graph: DFDGraph;
  /** The source's records with the derived values — what a save writes. */
  elements: DFDElement[];
  connections: DFDConnection[];
  /** The analysis view with the derived values — what validation and evidence read. */
  view: AnalysisView;
  derived: DerivedDfdProperties;
} {
  const { graph, derived } = new DefaultDFDGraphBuilder().buildWithDerived({ ...view, assets: source.assets });
  return {
    graph,
    derived,
    elements: applyDerivedProperties(source.elements, derived.elements),
    connections: applyDerivedProperties(source.connections, derived.connections),
    view: analysisViewWithDerived(view, derived),
  };
}

/**
 * The analysis view with the derived values: the validator and the
 * compliance evidence read the exposure level from the view's records — they
 * saw the derived values before because the builder wrote them in place.
 */
export function analysisViewWithDerived(view: AnalysisView, derived: DerivedDfdProperties): AnalysisView {
  return {
    ...view,
    elements: applyDerivedProperties(view.elements, derived.elements),
    connections: applyDerivedProperties(view.connections, derived.connections),
    validationConnections: applyDerivedProperties(view.validationConnections, derived.connections),
  };
}

/** More than one draw.io page = leveled DFD. */
export function isLeveled(xml: string | undefined): boolean {
  return !!xml && inspectDrawioPages(xml).pageCount > 1;
}

/**
 * The effective model of a leveled DFD and the records it refers to — from
 * the shared analysis (one parse, one model per DFD state; finding 1).
 */
export function effectiveModelOf(source: DfdGraphSource): LeveledAnalysis {
  return analyseLeveled(source);
}

function graphInputOf(
  model: EffectiveModel,
  records: {
    elements: Map<string, DFDElement>;
    connections: Map<string, DFDConnection>;
  },
): AnalysisView {
  const elements = model.elements.map((e) => records.elements.get(e.tfId)!);
  const resolved = (f: EffectiveModel["flows"][number]): DFDConnection => ({
    ...records.connections.get(f.tfId)!,
    from: f.from,
    to: f.to,
  });
  const connections = model.flows.filter((f) => f.state !== "excluded").map(resolved);
  // The validator sees every drawn flow, like on a single page.
  const validationConnections = model.flows.map(resolved);

  const trust = new Map<string, string[]>();
  const chip = new Map<string, string[]>();
  const physical = new Map<string, string[]>();
  for (const e of model.elements) {
    trust.set(e.tfId, e.boundaries?.trust ?? []);
    chip.set(e.tfId, e.boundaries?.chip ?? []);
    physical.set(e.tfId, e.boundaries?.physical ?? []);
  }
  const flowInterfaces = new Map(
    model.flows.map((f) => [f.tfId, (f.interfaces ?? []).map((i) => i.tfId)]),
  );

  const decomposedIds = [...new Set(model.containmentParent.values())].filter((id) => records.elements.has(id));

  return {
    elements,
    connections,
    validationConnections,
    ...(decomposedIds.length > 0 && {
      decomposed: {
        ids: decomposedIds,
        elements: [...records.elements.values()],
        connections: [...records.connections.values()],
        parentOf: model.containmentParent,
        leaves: elements,
        leafConnections: connections,
      },
    }),
    facts: {
      trust,
      chip,
      physical,
      trustBoundaryParent: model.trustBoundaryParent ?? new Map(),
      flowInterfaces,
    },
  };
}
