// src/app/utils/build-en50742-view.ts
//
// EN 50742 Approach A (model coverage plan §8.1, CM-12): what the rows with
// risk or project evidence read, built from the project — the compliance
// feature imports `shared` only, so the risk-side knowledge (anchor type,
// mandated clauses per STRIDE and SRSL, design §11.4) is applied here.
//
//   risks            per risk: the SRSL (calculatedSrsl), the anchor's EL from
//                    the exposure_level rating (the input of the SRSL), the
//                    clauses mandated at that SRSL and the selected mandated
//                    controls `en50742-<clause>` with their status
//   safety functions function assets with a `mitigates` edge (barrier design
//                    M2 / M5, 0.21) — in a project without any `mitigates`
//                    edge still the assets with a physical impact, flagged as
//                    the fallback (S6, safety-functions.ts) — with the
//                    interfaces on a path to them (safety-function-paths.ts)
//   interfaces       on such a path: Interfaces and flows with an EL above
//                    EL0; an Interface without EL is unrated (flows without
//                    EL are internal)
//   hazards          in-scope hazards without a contributes_to input
//   WoO, system definition (item definition sections boundary / environment)

import type { En50742Risk, En50742View, SrslLevel } from "features/compliance";
import {
  clauseFromMandatedId,
  en50742LevelFromRating,
  mandatedRequirementsForThreat,
  type Srsl,
  type SrslAnchorType,
} from "features/risks";
import { formatRiskLabel, isMitigates, type HazardRelation } from "shared";
import { DONE_MITIGATION_STATUSES } from "shared/models/control-instance";
import type { Project } from "../models/project-types";
import { pathAnchors, type SafetyPathInput } from "./safety-function-paths";
import { selectSafetyFunctions } from "./safety-functions";
import { dfdRefResolver, threatIsolation, threatRelevance, type En50742Relevance, type FunctionIsolation } from "./en50742-relevance";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const SRSL_LEVEL: Record<Srsl, SrslLevel> = { SRSL0: 0, SRSL1: 1, SRSL2: 2, SRSL3: 3 };

const hasText = (text: string | undefined) => !!text && text.trim().length > 0;

/**
 * FR-S8 (barrier design step 9): what the report names per safety function —
 * its SF-IDs (externalRefs, S3), the hazards it mitigates (M2) and the assets
 * implementing it (M3: target of `implemented_by`, source of `implements`;
 * since 0.21 patch 57 also physical devices). Empty lists are left out.
 */
function safetyFunctionChain(project: Project, asset: Any): { sfIds?: string[]; mitigates?: string[]; implementedBy?: string[] } {
  const id = asset.id as string;
  const sfIds = ((asset.properties?.externalRefs ?? []) as Any[])
    .map((r) => (typeof r?.id === "string" ? r.id.trim() : ""))
    .filter((x) => x.length > 0);
  const hazardById = new Map(((project.hazards?.hazards ?? []) as Any[]).map((h) => [h.id as string, h]));
  const mitigates = [
    ...new Set(
      ((project.hazards?.relations ?? []) as HazardRelation[])
        .filter((r) => isMitigates(r) && r.from === id && hazardById.has(r.to))
        .map((r) => {
          const h = hazardById.get(r.to as string);
          return [h.externalRef?.trim(), h.label].filter(Boolean).join(" ") || (r.to as string);
        }),
    ),
  ];
  const assetById = new Map(((project.assets?.assets ?? []) as Any[]).map((x) => [x.id as string, x]));
  const implementerIds = new Set(
    ((project.assets?.relations ?? []) as Any[]).flatMap((r) =>
      r.relationType === "implemented_by" && r.sourceAssetId === id
        ? [r.targetAssetId as string]
        : r.relationType === "implements" && r.targetAssetId === id
          ? [r.sourceAssetId as string]
          : [],
    ),
  );
  const implementedBy = [...implementerIds]
    .map((x) => assetById.get(x))
    .filter(Boolean)
    .map((x) => [x.displayId, x.name].filter(Boolean).join(" "));
  return {
    ...(sfIds.length > 0 ? { sfIds } : {}),
    ...(mitigates.length > 0 ? { mitigates } : {}),
    ...(implementedBy.length > 0 ? { implementedBy } : {}),
  };
}

function anchorOf(threat: Any): { id?: string; type?: SrslAnchorType } {
  const linked = threat?.linkedElement;
  if (linked?.elementId) {
    const type = linked.elementType === "Interface" ? "Interface" : linked.elementType === "DataFlow" ? "DataFlow" : undefined;
    return { id: linked.elementId, type };
  }
  const flow = threat?.dataFlow?.connectionId;
  return flow ? { id: flow, type: "DataFlow" } : {};
}

export function buildEn50742View(
  project: Project,
  paths: SafetyPathInput,
  relevance?: En50742Relevance,
  /** Patch 22: per safety function, completely isolated or not. */
  isolation?: ReadonlyMap<string, FunctionIsolation>,
  /**
   * The attack-path threats (review 2026-11-21): their risks are not in the
   * threat tables; their relevance comes from the leaves' DFD refs.
   */
  attackPathThreats: readonly { id: string; attackPathLeaves?: { name: string; dfdRef?: string }[] }[] = [],
): En50742View {
  const threats = new Map<string, Any>(
    [
      ...((project.threats as Any)?.perElementTables ?? []).flatMap((t: Any) => t.threats ?? []),
      ...((project.threats as Any)?.perInteractionTables ?? []).flatMap((t: Any) => t.threats ?? []),
      ...attackPathThreats,
    ].map((t: Any) => [t.id, t]),
  );
  const resolveRef = dfdRefResolver(project.dfd as Any);
  const elements = (project.dfd?.elements ?? []) as Any[];
  const connections = (project.dfd?.connections ?? []) as Any[];
  const typeOf = new Map<string, string>(elements.map((e) => [e.id, e.type]));
  const onPath = new Set<string>();
  const selection = selectSafetyFunctions(project);
  const safetyFunctions = selection.assets.map((a) => {
    const linked = ((a.linkedDFDElements ?? []) as Any[]).map((l) => l.elementId as string).filter(Boolean);
    const anchors = pathAnchors(linked, paths);
    for (const id of anchors) onPath.add(id);
    return {
      id: a.id as string,
      name: (a.name as string) ?? a.id,
      linked: linked.length > 0,
      interfaces: [...anchors].filter((id) => typeOf.get(id) === "Interface"),
      ...safetyFunctionChain(project, a),
    };
  });
  // O18: the interfaces and flows EN 50742 assesses — the safety zone's when
  // one is modelled; in path mode the same anchors as above.
  if (relevance) {
    onPath.clear();
    for (const id of relevance.relevant.keys()) onPath.add(id);
  }
  const safetyIds = new Set(safetyFunctions.map((s) => s.id));
  const isolatedOf = (linked: string[] | undefined) =>
    isolation ? threatIsolation(linked, isolation)?.isolated : undefined;

  const risks: En50742Risk[] = ((project.risks?.risks ?? []) as Any[]).map((risk) => {
    const threat = threats.get(risk.threatId);
    const anchor = anchorOf(threat);
    // O18: a risk on an anchor that is not EN 50742 relevant has no SRSL at
    // all (rated L × I) — undefined, not "not rated yet" (null).
    const relevant = !relevance || !threat || threatRelevance(threat, relevance, resolveRef).relevant;
    const srsl: SrslLevel | null | undefined =
      !relevant || risk.calculatedSrsl === undefined ? undefined : risk.calculatedSrsl === null ? null : SRSL_LEVEL[risk.calculatedSrsl as Srsl];
    const elRating = (risk.factorRatings ?? []).find((f: Any) => f.factorId === "exposure_level")?.value ?? 0;
    const el = en50742LevelFromRating("exposure_level", elRating);
    const mandated =
      anchor.type && typeof srsl === "number"
        ? mandatedRequirementsForThreat(anchor.type, risk.strideCategory, risk.calculatedSrsl).map((r) => r.clause)
        : [];
    const controls = ((risk.selectedMitigations ?? []) as Any[]).flatMap((m) => {
      const clause = typeof m.id === "string" ? clauseFromMandatedId(m.id) : null;
      return clause ? [{ clause, done: DONE_MITIGATION_STATUSES.includes(m.status), planned: m.status !== "rejected" }] : [];
    });
    return {
      id: risk.id,
      label: formatRiskLabel(risk),
      ...(anchor.id ? { anchorId: anchor.id } : {}),
      safetyFunctionIds: ((risk.linkedAssetIds ?? []) as string[]).filter((id) => safetyIds.has(id)),
      srsl,
      ...(el ? { exposed: el !== "EL0" } : {}),
      ...(isolatedOf(risk.linkedAssetIds) !== undefined ? { functionIsolated: isolatedOf(risk.linkedAssetIds) } : {}),
      mandated,
      anyOfMandated: mandated.length > 1,
      controls,
      accepted: risk.treatment === "accept",
      excluded: risk.moscowPriority === "wont" && hasText(risk.wontJustification),
    };
  });

  // 7.1 per threat (patch 28): the threats of each relevant anchor and how far they are.
  const riskByThreat = new Map(((project.risks?.risks ?? []) as Any[]).map((r) => [r.threatId as string, r]));
  const anchorThreats = new Map<string, { label: string; state: "rated" | "pending" | "dismissed" | "unjustified" | "unrated" }[]>();
  for (const threat of threats.values()) {
    const anchorId = anchorOf(threat).id;
    if (!anchorId || !onPath.has(anchorId)) continue;
    const relevance = threat.relevance as string | undefined;
    const risk = riskByThreat.get(threat.id);
    const state =
      relevance === "not_relevant"
        ? hasText(threat.evalNote)
          ? ("dismissed" as const)
          : ("unjustified" as const)
        : !relevance || relevance === "unrated"
          ? ("unrated" as const)
          : risk && typeof risk.calculatedSrsl === "string"
            ? ("rated" as const)
            : ("pending" as const);
    const list = anchorThreats.get(anchorId) ?? [];
    list.push({ label: (threat.displayId as string | undefined) ?? (threat.id as string), state });
    anchorThreats.set(anchorId, list);
  }

  const hazards = (project.hazards?.hazards ?? []) as Any[];
  const relations = (project.hazards?.relations ?? []) as Any[];
  const contributed = new Set(relations.filter((r) => r.type === "contributes_to").map((r) => r.to));

  const exposed: string[] = [];
  const unrated: string[] = [];
  for (const item of [...elements.filter((e) => e.type === "Interface"), ...connections]) {
    if (!onPath.has(item.id)) continue;
    const level = item.properties?.exposureLevel;
    if (!level) {
      if (item.type === "Interface") unrated.push(item.id);
    } else if (level !== "EL0") {
      exposed.push(item.id);
    }
  }

  const sections = project.itemDefinition?.sections ?? {};
  const woo = (project.info as Any)?.windowOfOpportunity as string | undefined;
  return {
    ...(woo ? { windowOfOpportunity: woo } : {}),
    systemDefinition: { boundary: hasText(sections.boundary?.text), environment: hasText(sections.environment?.text) },
    hazards: {
      total: hazards.length,
      unlinked: hazards.filter((h) => h.systemRelevance !== "out_of_scope" && !contributed.has(h.id)).map((h) => h.label ?? h.id),
    },
    safetyFunctions,
    safetyFunctionSource: selection.source,
    ...(selection.ignoredMitigates ? { ignoredMitigates: true } : {}),
    interfaces: { exposed, unrated },
    anchorThreats,
    risks,
    ...(relevance ? { relevance: { mode: relevance.mode, count: relevance.relevant.size } } : {}),
  };
}
