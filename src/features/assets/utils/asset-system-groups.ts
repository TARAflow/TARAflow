// ==================== ASSET GROUPS BY SYSTEM ====================
// Asset tab grouped by system asset (asset-tab-system-grouping-design.md,
// FR-G1, rules R1 – R9, decisions 2026-12-08). A view: derived from the
// asset-to-asset relations on every call, never stored.
//
//   R1  a system with no system integrating it heads a section; a system
//       integrated by another is a sub-group, one level deep (G5) — deeper
//       ones are placed under their topmost system
//   R2  a function belongs to the system that implements it (or that it is
//       implemented_by)
//   R3  a process belongs to the system it runs_on
//   R5  a data asset belongs to the system it is held_by — and only then: no
//       assignment from the functions that use it (user 2026-12-08: data
//       without held_by is "not assigned", no guessing; R4 dropped)
//   R6  an asset in several systems appears in each, marked shared, and once
//       in the Shared section (G3)
//   R7  data / function / process that no rule assigns: Not assigned
//   R8  an imported asset no rule assigns: its component instance
//   R9  infrastructure, physical, service, human, environment: one section
//       per asset group, unchanged
//
// Rows inside a section are indented (G4): the system at depth 0, its own
// functions, processes and data at depth 1, a sub-system at depth 1 with its
// members at depth 2. An asset appears at most once per section. Relations
// to deleted assets are ignored.

import { compareDisplayIds, type A2ARelation, type AssetGroup } from "shared";

/** The asset fields the grouping reads. */
export interface SystemGroupAsset {
  readonly id: string;
  readonly assetGroup: AssetGroup | string;
  readonly displayId?: string;
  readonly importedFrom?: string;
}

export type SystemGroupSectionKind =
  | "system"
  | "shared"
  | "instance"
  | "not_assigned"
  | "asset_group";

export interface SystemGroupRow<A extends SystemGroupAsset> {
  readonly asset: A;
  /** Indentation: 0 = the section's system, 1 = its members / sub-systems, 2 = members of a sub-system. */
  readonly depth: 0 | 1 | 2;
  /** Assigned to more than one system (R6). */
  readonly shared: boolean;
}

export interface SystemGroupSection<A extends SystemGroupAsset> {
  /** Stable key: `system:<id>`, `shared`, `instance:<name>`, `not_assigned`, `group:<group>`. */
  readonly key: string;
  readonly kind: SystemGroupSectionKind;
  /** The heading system (kind "system"). */
  readonly systemId?: string;
  /** Component instance (kind "instance") or asset group (kind "asset_group"). */
  readonly label?: string;
  readonly rows: SystemGroupRow<A>[];
}

const MEMBER_GROUPS = new Set<string>(["function", "process", "data"]);
const MEMBER_ORDER: Record<string, number> = { function: 0, process: 1, data: 2 };
const OTHER_GROUP_ORDER = ["infrastructure", "physical", "service", "human", "environment"];

const byDisplayId = <A extends SystemGroupAsset>(a: A, b: A) =>
  compareDisplayIds(a.displayId, b.displayId) || a.id.localeCompare(b.id);

const byMemberOrder = <A extends SystemGroupAsset>(a: A, b: A) =>
  (MEMBER_ORDER[a.assetGroup] ?? 9) - (MEMBER_ORDER[b.assetGroup] ?? 9) || byDisplayId(a, b);

/** Systems a member asset is assigned to by R2, R3 and R5. */
function memberSystems<A extends SystemGroupAsset>(
  relations: readonly A2ARelation[],
  byId: ReadonlyMap<string, A>,
): Map<string, Set<string>> {
  const isSystem = (id: string) => byId.get(id)?.assetGroup === "system";
  const groupOf = (id: string) => byId.get(id)?.assetGroup;
  const result = new Map<string, Set<string>>();
  const assign = (memberId: string, systemId: string) => {
    if (!result.has(memberId)) result.set(memberId, new Set());
    result.get(memberId)!.add(systemId);
  };
  for (const r of relations) {
    // a deleted endpoint has no group, so it never matches
    const s = r.sourceAssetId;
    const t = r.targetAssetId;
    switch (r.relationType) {
      case "implements":
        if (isSystem(s) && groupOf(t) === "function") assign(t, s);
        break;
      case "implemented_by":
        if (groupOf(s) === "function" && isSystem(t)) assign(s, t);
        break;
      case "runs_on":
        if (groupOf(s) === "process" && isSystem(t)) assign(s, t);
        break;
      case "held_by":
        if (groupOf(s) === "data" && isSystem(t)) assign(s, t);
        break;
    }
  }
  return result;
}

/**
 * The topmost systems above each system (R1, G5). A system no other system
 * integrates is its own top. Cycles without an entry count as top-level.
 */
function topSystemsOf(
  systemIds: readonly string[],
  parents: ReadonlyMap<string, ReadonlySet<string>>,
): Map<string, Set<string>> {
  const memo = new Map<string, Set<string>>();
  const visit = (id: string, path: Set<string>): Set<string> => {
    const known = memo.get(id);
    if (known) return known;
    const ps = [...(parents.get(id) ?? [])].filter((p) => !path.has(p));
    if (ps.length === 0) {
      const own = new Set([id]);
      memo.set(id, own);
      return own;
    }
    const tops = new Set<string>();
    const next = new Set(path).add(id);
    for (const p of ps) visit(p, next).forEach((t) => tops.add(t));
    memo.set(id, tops);
    return tops;
  };
  for (const id of systemIds) visit(id, new Set());
  return memo;
}

/**
 * Sections of the Asset tab grouped by system: the systems (display-id
 * order), Shared, the component instances, Not assigned, then the other
 * asset groups. Sections without rows are left out.
 */
export function systemGroupsOf<A extends SystemGroupAsset>(
  assets: readonly A[],
  relations: readonly A2ARelation[] = [],
): SystemGroupSection<A>[] {
  const byId = new Map(assets.map((a) => [a.id, a]));
  const systems = assets.filter((a) => a.assetGroup === "system").sort(byDisplayId);
  const systemIds = systems.map((s) => s.id);

  // R1: parent systems by `integrates` (source integrates target)
  const parents = new Map<string, Set<string>>();
  for (const r of relations) {
    if (r.relationType !== "integrates") continue;
    const p = byId.get(r.sourceAssetId);
    const c = byId.get(r.targetAssetId);
    if (p?.assetGroup !== "system" || c?.assetGroup !== "system" || p.id === c.id) continue;
    if (!parents.has(c.id)) parents.set(c.id, new Set());
    parents.get(c.id)!.add(p.id);
  }
  const tops = topSystemsOf(systemIds, parents);
  const isTop = (id: string) => {
    const t = tops.get(id);
    return !!t && t.size === 1 && t.has(id);
  };

  const members = memberSystems(relations, byId);
  const membersOf = new Map<string, A[]>(systemIds.map((id) => [id, []]));
  const assigned = new Set<string>();
  for (const [memberId, ids] of members) {
    const member = byId.get(memberId)!;
    if (!MEMBER_GROUPS.has(member.assetGroup)) continue;
    assigned.add(memberId);
    ids.forEach((sid) => membersOf.get(sid)?.push(member));
  }
  membersOf.forEach((list) => list.sort(byMemberOrder));

  // R6: shared = in more than one system; a sub-system in more than one top
  const sharedIds = new Set<string>();
  for (const [memberId, ids] of members) if (ids.size > 1) sharedIds.add(memberId);
  for (const id of systemIds) if (!isTop(id) && (tops.get(id)?.size ?? 0) > 1) sharedIds.add(id);

  const row = (asset: A, depth: 0 | 1 | 2): SystemGroupRow<A> => ({
    asset,
    depth,
    shared: sharedIds.has(asset.id),
  });

  const sections: SystemGroupSection<A>[] = [];
  for (const top of systems.filter((s) => isTop(s.id))) {
    const rows: SystemGroupRow<A>[] = [row(top, 0)];
    for (const m of membersOf.get(top.id) ?? []) rows.push(row(m, 1));
    const subs = systems.filter((s) => !isTop(s.id) && tops.get(s.id)?.has(top.id));
    for (const sub of subs) {
      rows.push(row(sub, 1));
      for (const m of membersOf.get(sub.id) ?? []) rows.push(row(m, 2));
    }
    // an asset of the system and of one of its sub-systems: once, at the
    // first place (one table row per asset — the table keys rows by id)
    const seen = new Set<string>();
    const unique = rows.filter((r) => !seen.has(r.asset.id) && !!seen.add(r.asset.id));
    sections.push({ key: `system:${top.id}`, kind: "system", systemId: top.id, rows: unique });
  }

  const shared = assets.filter((a) => sharedIds.has(a.id)).sort(byMemberOrder);
  if (shared.length > 0) {
    sections.push({ key: "shared", kind: "shared", rows: shared.map((a) => row(a, 0)) });
  }

  // R7 / R8: members no rule assigns
  const unassigned = assets
    .filter((a) => MEMBER_GROUPS.has(a.assetGroup) && !assigned.has(a.id))
    .sort(byMemberOrder);
  const instances = new Map<string, A[]>();
  const notAssigned: A[] = [];
  for (const a of unassigned) {
    if (a.importedFrom) {
      instances.set(a.importedFrom, [...(instances.get(a.importedFrom) ?? []), a]);
    } else notAssigned.push(a);
  }
  for (const name of [...instances.keys()].sort((a, b) => a.localeCompare(b))) {
    sections.push({
      key: `instance:${name}`,
      kind: "instance",
      label: name,
      rows: instances.get(name)!.map((a) => row(a, 0)),
    });
  }
  if (notAssigned.length > 0) {
    sections.push({
      key: "not_assigned",
      kind: "not_assigned",
      rows: notAssigned.map((a) => row(a, 0)),
    });
  }

  // R9: the other groups, unchanged
  const others = assets.filter((a) => a.assetGroup !== "system" && !MEMBER_GROUPS.has(a.assetGroup));
  const otherGroups = [...new Set(others.map((a) => a.assetGroup))].sort(
    (a, b) => rank(a) - rank(b) || a.localeCompare(b),
  );
  for (const group of otherGroups) {
    sections.push({
      key: `group:${group}`,
      kind: "asset_group",
      label: group,
      rows: others.filter((a) => a.assetGroup === group).sort(byDisplayId).map((a) => row(a, 0)),
    });
  }
  return sections;
}

function rank(group: string): number {
  const i = OTHER_GROUP_ORDER.indexOf(group);
  return i === -1 ? OTHER_GROUP_ORDER.length : i;
}
