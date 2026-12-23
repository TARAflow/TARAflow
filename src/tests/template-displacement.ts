// The displacement rule of the threat catalogue (0.21 progress item 49, review
// of patch 30): the generators take one template per element / flow end and
// STRIDE category — the first of `bySpecificity`. A template that wins a slot
// is a specialisation of every more general template it displaces there (one
// that matches wherever the winner matches), so it proposes at least their
// mitigations and verifications — otherwise a more precise model (or the
// worst-case assumption for an unset control, FX-7) loses proposals. Sibling
// templates — two specialisations that both match one context, neither more
// general than the other — are not merged: that would give every template of
// a category the measures of all; they are the open question of several
// threats per slot (roadmap, after 1.0).
//
// Checked with the real matcher and ranking: for every pair of templates of a
// slot (element type or perspective, STRIDE category), every context that
// could meet both — per key the values either names, or unset (an unset
// control matches as its weak value) — is built and ranked; every template
// behind the winner is displaced by it. Not every reachable context: a
// context that only a third template's keys make relevant is covered when
// that template is paired. Test-only code.

import {
  EDGE_CONTEXT_KEYS,
  TRANSDUCER_CONTEXT_KEYS,
  getApplicableElementTemplates,
  getApplicableInteractionTemplates,
  type MatchScope,
} from "features/threats/services/threat-catalog-service";
import type { ThreatProjectData } from "features/threats/models/threat-types";
import type { StrideCategory } from "shared/models/common-types";

type Ctx = Record<string, unknown>;
export interface CatalogTemplate {
  id: string;
  domain?: string;
  strideCategory: string;
  elementTypes?: string[];
  perspective?: string;
  context?: Ctx;
  mitigations?: string[];
  verifications?: string[];
}

const PROJECT_KEYS = new Set(["regulation", "platform", "domain"]);
/** Flat keys that read a property of another name. */
const FLAT_PROPERTY: Record<string, string> = {
  storeAccessModel: "accessModel",
  interfaceType: "type",
  ...Object.fromEntries(Object.entries(TRANSDUCER_CONTEXT_KEYS).map(([k, s]) => [k, s.property])),
};
const ARRAY_PROPERTIES = new Set(["secondaryChannelCapabilities"]);
const UNSET = Symbol("unset");

/** "key" / "edge.key" / "peer.key" → the values a template names (true for a flag). */
function constraintValues(ctx: Ctx | undefined): Map<string, unknown[]> {
  const out = new Map<string, unknown[]>();
  for (const [key, value] of Object.entries(ctx ?? {})) {
    if (Array.isArray(value)) {
      if (value.length > 0) out.set(key, value);
    } else if (value === true) {
      out.set(key, [true]);
    } else if ((key === "edge" || key === "peer") && value && typeof value === "object") {
      for (const [k, v] of Object.entries(value as Ctx)) if (Array.isArray(v) && v.length > 0) out.set(`${key}.${k}`, v);
    }
  }
  return out;
}

function cartesian(options: [string, unknown[]][]): Map<string, unknown>[] {
  return options.reduce<Map<string, unknown>[]>(
    (acc, [key, values]) => acc.flatMap((m) => values.map((v) => new Map(m).set(key, v))),
    [new Map()],
  );
}

interface Situation {
  project: ThreatProjectData;
  props: Record<string, unknown>;
  scope: MatchScope;
}

function situation(assignment: Map<string, unknown>, elementType: string | undefined): Situation {
  // the worst case for the login keys: the element authenticates
  const props: Record<string, unknown> = { authenticationRequired: "yes" };
  const tags = { regulation: [] as string[], platform: [] as string[], domain: [] as string[], custom: [] as string[] };
  let edge: Record<string, unknown> | undefined;
  let peer: { elementType?: string; props: Record<string, unknown> } | undefined;
  let scopeType = elementType;
  for (const [key, value] of assignment) {
    if (value === UNSET) {
      if (key.startsWith("edge.")) edge ??= {};
      if (key.startsWith("peer.")) peer ??= { props: {} };
      continue;
    }
    if (PROJECT_KEYS.has(key)) {
      (tags as Record<string, string[]>)[key] = [value as string];
    } else if (key === "elementType") {
      scopeType = value as string;
    } else if (key.startsWith("edge.")) {
      const k = key.slice(5);
      (edge ??= {})[EDGE_CONTEXT_KEYS[k]?.property ?? k] = value;
    } else if (key.startsWith("peer.")) {
      const k = key.slice(5);
      peer ??= { props: {} };
      if (k === "elementType") peer.elementType = value as string;
      else {
        const property = TRANSDUCER_CONTEXT_KEYS[k]?.property ?? k;
        peer.props[property] = ARRAY_PROPERTIES.has(property) ? [value] : value;
      }
    } else if (key === "serviceAccessPolicy") {
      props.implementedControls = { serviceAccessPolicy: value };
    } else {
      const property = FLAT_PROPERTY[key] ?? key;
      props[property] = ARRAY_PROPERTIES.has(property) ? [value] : value;
    }
  }
  const project = { id: "x", name: "x", phaseStatus: {}, info: { tags }, lastModified: "" } as unknown as ThreatProjectData;
  return { project, props, scope: { ...(scopeType ? { elementType: scopeType } : {}), ...(edge ? { edge } : {}), ...(peer ? { peer } : {}) } as MatchScope };
}

const label = (t: CatalogTemplate) => `${t.domain ?? "?"}:${t.id}`;

/**
 * Does `general` match wherever `specific` matches? Every constraint of the
 * general template is one of the specific template's, with at least its
 * values — an unset control assumed as its weak value matches both alike.
 */
export function generalises(general: CatalogTemplate, specific: CatalogTemplate): boolean {
  const g = constraintValues(general.context);
  const s = constraintValues(specific.context);
  for (const [key, values] of g) {
    const narrower = s.get(key);
    if (!narrower || !narrower.every((v) => values.includes(v))) return false;
  }
  return true;
}

/**
 * A template on a physical coupling (edge.medium physical — the stimulus into
 * a sensor, transducer phase 4) inherits only from templates on physical
 * couplings: the cyber templates of a line (checksums, authentication, rate
 * limiting) were never candidates there (F3) — a physical coupling has no line.
 */
function sameMedium(general: CatalogTemplate, winner: CatalogTemplate): boolean {
  const physical = (t: CatalogTemplate) => (constraintValues(t.context).get("edge.medium") ?? []).includes("physical");
  return !physical(winner) || physical(general);
}

/**
 * "<winner> over <displaced> (<slot>): <missing ids>" — every case where the
 * winning template does not propose a measure of a template it displaces and
 * that generalises it. `notInherited`: per winner ("<domain>:<id>"), the
 * measures it leaves out on purpose — they do not fit the narrower case.
 */
export function displacementLosses(
  templates: readonly CatalogTemplate[],
  kind: "element" | "interaction",
  notInherited: Readonly<Record<string, readonly string[]>> = {},
  rank: (stride: string, slot: string, s: Situation) => readonly CatalogTemplate[] = defaultRank(kind),
): string[] {
  const slotsOf = (t: CatalogTemplate) => (kind === "element" ? (t.elementTypes ?? []) : t.perspective ? [t.perspective] : []);
  const out = new Set<string>();
  const slots = new Map<string, CatalogTemplate[]>();
  for (const t of templates) for (const slot of slotsOf(t)) {
    const key = `${t.strideCategory}|${slot}`;
    slots.set(key, [...(slots.get(key) ?? []), t]);
  }
  for (const [key, members] of slots) {
    const [stride, slot] = key.split("|");
    const seen = new Set<string>();
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const a = constraintValues(members[i].context);
        const b = constraintValues(members[j].context);
        const keys = [...new Set([...a.keys(), ...b.keys()])];
        const options: [string, unknown[]][] = keys.map((k) => [k, [...new Set([...(a.get(k) ?? []), ...(b.get(k) ?? [])]), UNSET]]);
        for (const assignment of cartesian(options)) {
          const id = JSON.stringify([...assignment].map(([k, v]) => [k, v === UNSET ? "∅" : v]));
          if (seen.has(id)) continue;
          seen.add(id);
          const ranked = rank(stride, slot, situation(assignment, kind === "element" ? slot : undefined));
          const [winner, ...displaced] = ranked;
          // siblings (neither generalises the other) are the open question of
          // several threats per slot (roadmap, after 1.0) — not checked here
          for (const x of displaced.filter((d) => generalises(d, winner) && sameMedium(d, winner))) {
            const excluded = notInherited[label(winner)] ?? [];
            const missing = [
              ...(x.mitigations ?? []).filter((m) => !(winner.mitigations ?? []).includes(m)),
              ...(x.verifications ?? []).filter((v) => !(winner.verifications ?? []).includes(v)),
            ].filter((id) => !excluded.includes(id));
            if (missing.length > 0) out.add(`${label(winner)} over ${label(x)} (${stride} ${slot}): ${missing.join(", ")}`);
          }
        }
      }
    }
  }
  return [...out].sort();
}

function defaultRank(kind: "element" | "interaction") {
  return (stride: string, slot: string, s: Situation): readonly CatalogTemplate[] =>
    (kind === "element"
      ? getApplicableElementTemplates(stride as StrideCategory, slot, s.project, s.props, s.scope)
      : getApplicableInteractionTemplates(stride as StrideCategory, slot as "sender" | "receiver", s.project, s.props, s.scope)) as unknown as CatalogTemplate[];
}
