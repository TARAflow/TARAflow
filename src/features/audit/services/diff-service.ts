// ==================== DIFF SERVICE ====================
// Change detection and diff generation for all TARA phases
// Compares current project state with last commit state
//
// Rework (2026-08): a phase that goes from null -> populated (or the reverse)
// is now a real, committable change. Previously every entity phase
// (assets/threats/risks/attack-trees) bailed out with an empty list when one
// side was null ("Entire phase added or deleted" -> returned nothing), so the
// very first time a phase was filled in it was invisible to the commit gate.
// The fix: never early-return on a one-sided null; treat the missing side as an
// empty collection so the existing added/deleted/modified passes emit one
// granular ChangeItem per entity — which also makes the commit message concrete
// (it lists what was added/changed/removed, not just "something changed").
//
// Asset detail was also thin: security-goal changes keyed on a non-existent
// `enabled` flag (goals express activation via `level !== "none"`), and the
// asset<->DFD relations (`linkedDFDElements`, the asset-side mirror of a flow's
// `assetRelations`) were not compared at all. Both are covered now.

import { sameValue } from "shared/utils/same-value";
import type { Project } from "app";
import type {
  PhaseChanges,
  ChangeItem,
  ChangeDetail,
  CommitMessageData,
} from "../models/audit-types";
import type { AssetData, Asset } from "features/assets";
import type { DFDData, DfdChange } from "features/dfd";
// Deep import on purpose: the barrel would load the whole dfd feature (its
// components and, through them, threats) into the audit's diff-service.
import { diffDfd, drawingDiffers } from "features/dfd/services/dfd-diff";
import type { ThreatData, Threat } from "features/threats";
import type { RiskData, Risk } from "features/risks";
import type { AttackTreeData, AttackTree } from "features/attacktree";
import { formatRiskLabel } from "shared/models/risk-label";
import { storedCatalogVersion } from "shared/models/threat-catalog-stamp";
import type { A2ARelation, CybersecurityConcept, ItemDefinition } from "shared";
import { RETIRED_ASSET_FIELDS, type RetiredAssetField } from "shared/models/retired-asset-fields";

/**
 * Asset fields retired from the model (shared/models/retired-asset-fields.ts),
 * still in files written before them — the previous state of a commit is read
 * raw from git, so each drop shows once in the diff.
 */
type LegacyAssetFields = Partial<Record<RetiredAssetField, unknown>> & {
  properties?: Asset["properties"] & Partial<Record<RetiredAssetField, unknown>>;
};

/** Labels of the retired fields a user once saw in the form; the rest by name. */
const RETIRED_LABEL: Partial<Record<RetiredAssetField, string>> = {
  protectionNeed: "Protection Need",
  criticality: "Criticality",
  // 0.21 (the asset form's labels)
  exposure: "Exposure",
  physicalAccessControl: "Physical Access Control",
  location: "Location",
  portability: "Portability",
  serviceType: "Service type",
  role: "Role",
  isSafetyFunction: "Safety function",
  domain: "Domain / Regulatory context",
  environmentalHazard: "Environmental Hazard",
  securityRelevant: "Security Relevant",
  isProtectionTarget: "Protection target",
  isUnique: "Unique / irreplaceable",
};

/** The value of a retired field on an asset record, if the file still had it (as text). */
function legacyAssetValue(asset: Asset, field: RetiredAssetField): string | undefined {
  const legacy: LegacyAssetFields = asset;
  const value = legacy.properties?.[field] ?? legacy[field];
  return value === undefined || value === null ? undefined : typeof value === "string" ? value : JSON.stringify(value);
}

// Value equality for the change detection: shared/utils/same-value.ts (the
// canonical form — another key order is no change; moved there in 0.20).

/** The description of a DFD change ("Page added", "Layout changed"). */
function dfdChangeText(change: DfdChange): string {
  const verb = change.kind === "added" ? "added" : change.kind === "removed" ? "deleted" : "modified";
  switch (change.subject) {
    case "element":
      return `DFD element ${verb}`;
    case "flow":
      return `Data flow ${verb}`;
    case "page":
      return `Page ${verb}`;
    case "copies":
      return "Context copies changed";
    case "layout":
      return "Layout changed";
    case "definition":
      return "Definition moved to another page";
    case "identity":
      return "Cell identity changed";
    case "analysis":
      return "Analysis effect";
  }
}

/** valueType of a change detail, from its value. */
/** An asset as the analyst knows it: "DA-001 Sensor firmware" (0.21 item 39). */
function assetLabel(asset: Asset): string {
  const name = asset.name || asset.id;
  return asset.displayId ? `${asset.displayId} ${name}` : name;
}

const isPlainRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

function valueTypeOf(value: unknown): ChangeDetail["valueType"] {
  if (Array.isArray(value)) return "array";
  if (value !== null && typeof value === "object") return "object";
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  return "string";
}

/** Analyst decisions compared as plain values: field → label. */
const THREAT_DECISIONS = {
  relevance: "Relevance",
  workflowStatus: "Workflow",
  threatActor: "Threat actor",
  evalNote: "Evaluation note",
} as const;
const RISK_DECISIONS = {
  treatment: "Treatment",
  treatmentJustification: "Treatment justification",
  wontJustification: "Won't justification",
  riskBeforeRationale: "Rationale before mitigation",
  riskAfterRationale: "Rationale after mitigation",
} as const;

/** One detail per changed field; absent and empty text count the same. */
function plainDetails<T extends object>(current: T, previous: T, fields: Readonly<Record<string, string>>): ChangeDetail[] {
  const value = (x: T, f: string) => {
    const v = (x as Record<string, unknown>)[f];
    return v === undefined || v === null || v === "" ? undefined : v;
  };
  const out: ChangeDetail[] = [];
  for (const [field, fieldLabel] of Object.entries(fields)) {
    const oldValue = value(previous, field);
    const newValue = value(current, field);
    if (sameValue(oldValue, newValue)) continue;
    out.push({ field, fieldLabel, oldValue, newValue, valueType: valueTypeOf(newValue ?? oldValue) });
  }
  return out;
}

// ==================== DIFF SERVICE ====================

// ==================== PROPOSALS AND "NOT APPLICABLE" ====================
// Dismissal design §4 (FR-D6): a dismissal, a restore or an edited reason is
// one readable line per entry ("Mitigation M-T-001: proposed → not
// applicable: <reason>") instead of the whole list as JSON. Every other
// change of the list (an entry added or removed, a note) keeps the JSON line
// of before — without the markers, which have their own lines.

interface ProposalDraft {
  id?: string;
  notes?: string;
  dismissed?: { reason: string; at: string };
}

const withoutMarker = (list: readonly ProposalDraft[]) =>
  list.map((d) => {
    if (!("dismissed" in d)) return d;
    const { dismissed: _dismissed, ...rest } = d;
    return rest;
  });

const markerText = (d: ProposalDraft["dismissed"]) => `not applicable: ${d!.reason}`;

export function proposalDetails(
  field: "proposedMitigations" | "proposedVerifications",
  listLabel: string,
  entryLabel: string,
  previousList: readonly ProposalDraft[] | undefined,
  currentList: readonly ProposalDraft[] | undefined,
): ChangeDetail[] {
  const prev = previousList ?? [];
  const curr = currentList ?? [];
  if (sameValue(prev, curr)) return [];
  const details: ChangeDetail[] = [];
  const prevPlain = withoutMarker(prev);
  const currPlain = withoutMarker(curr);
  if (!sameValue(prevPlain, currPlain)) {
    details.push({
      field,
      fieldLabel: listLabel,
      oldValue: JSON.stringify(prevPlain),
      newValue: JSON.stringify(currPlain),
      valueType: "string",
    });
  }
  const byId = (list: readonly ProposalDraft[]) => {
    const map = new Map<string, ProposalDraft>();
    for (const d of list) if (d.id && !map.has(d.id)) map.set(d.id, d);
    return map;
  };
  const before = byId(prev);
  for (const [id, now] of byId(curr)) {
    const was = before.get(id);
    const a = was?.dismissed;
    const b = now.dismissed;
    if (!a && !b) continue;
    if (a && b && a.reason === b.reason && a.at === b.at) continue;
    // a new entry that already carries the marker: its dismissal line too
    details.push({
      field: `${field}.dismissed`,
      fieldLabel: `${entryLabel} ${id}`,
      oldValue: a ? markerText(a) : was ? "proposed" : "(new)",
      newValue: b ? markerText(b) : "proposed (restored)",
      valueType: "string",
    });
  }
  return details;
}

export class DiffService {
  /**
   * Detect all changes between current and previous project state
   */
  detectChanges(
    currentProject: Project,
    previousProject: Project | null,
  ): PhaseChanges[] {
    const changes: PhaseChanges[] = [];

    // DFD Changes
    const dfdChanges = this.compareDFD(
      currentProject.dfd,
      previousProject?.dfd ?? null,
    );
    if (dfdChanges.length > 0) {
      changes.push({
        phase: "dfd",
        phaseLabel: "DFD",
        changeCount: dfdChanges.length,
        changes: dfdChanges,
      });
    }

    // Asset Changes
    const assetChanges = this.compareAssets(
      currentProject.assets,
      previousProject?.assets ?? null,
    );
    if (assetChanges.length > 0) {
      changes.push({
        phase: "assets",
        phaseLabel: "Assets",
        changeCount: assetChanges.length,
        changes: assetChanges,
      });
    }

    // Threat Changes
    const threatChanges = this.compareThreats(
      currentProject.threats,
      previousProject?.threats ?? null,
    );
    if (threatChanges.length > 0) {
      changes.push({
        phase: "threats",
        phaseLabel: "Threats",
        changeCount: threatChanges.length,
        changes: threatChanges,
      });
    }

    // Risk Changes
    const riskChanges = this.compareRisks(
      currentProject.risks,
      previousProject?.risks ?? null,
    );
    if (riskChanges.length > 0) {
      changes.push({
        phase: "risks",
        phaseLabel: "Risks",
        changeCount: riskChanges.length,
        changes: riskChanges,
      });
    }

    // Attack Tree Changes
    const attackTreeChanges = this.compareAttackTrees(
      currentProject.attackTrees,
      previousProject?.attackTrees ?? null,
    );
    if (attackTreeChanges.length > 0) {
      changes.push({
        phase: "attacktrees",
        phaseLabel: "Attack Trees",
        changeCount: attackTreeChanges.length,
        changes: attackTreeChanges,
      });
    }

    // Item Definition, goals / claims, verifications (ISO 21434 plan Phase 1
    // stage A and Phase 4) — part of the file, so part of the audit diff.
    const cur = currentProject as Project & { itemDefinition?: ItemDefinition; cybersecurityConcept?: CybersecurityConcept };
    const prev = previousProject as (Project & { itemDefinition?: ItemDefinition; cybersecurityConcept?: CybersecurityConcept }) | null;
    const itemChanges = this.compareItemDefinition(cur.itemDefinition, prev?.itemDefinition);
    if (itemChanges.length > 0) {
      changes.push({ phase: "item-definition", phaseLabel: "Item Definition", changeCount: itemChanges.length, changes: itemChanges });
    }
    const conceptChanges = this.compareById(
      [...(cur.cybersecurityConcept?.goals ?? []), ...(cur.cybersecurityConcept?.claims ?? [])],
      [...(prev?.cybersecurityConcept?.goals ?? []), ...(prev?.cybersecurityConcept?.claims ?? [])],
      (x) => `${x.displayId} ${x.statement}`.trim(),
      (x) => (x.displayId.startsWith("CSG") ? "Goal" : "Claim"),
    );
    if (conceptChanges.length > 0) {
      changes.push({ phase: "goals-claims", phaseLabel: "Goals & Claims", changeCount: conceptChanges.length, changes: conceptChanges });
    }
    const verificationChanges = this.compareById(
      cur.cybersecurityConcept?.verifications ?? [],
      prev?.cybersecurityConcept?.verifications ?? [],
      (v) => `${v.date} ${v.reviewer} (${v.result})`,
      () => "Verification",
    );
    if (verificationChanges.length > 0) {
      changes.push({ phase: "verification", phaseLabel: "Verification", changeCount: verificationChanges.length, changes: verificationChanges });
    }

    // Imported components (schema 14, multi-project TARA design §8.2): the
    // import record without its snapshot (the content hash stands for it)
    // and the instances in the DFD.
    const componentChanges = [
      ...this.withUpdateLines(
        this.compareById(
          (currentProject.components?.imports ?? []).map(({ snapshot: _s, lastUpdate: _u, ...rest }) => rest),
          (previousProject?.components?.imports ?? []).map(({ snapshot: _s, lastUpdate: _u, ...rest }) => rest),
          (x) => `${x.name} @ ${x.source.tag ?? x.source.commitSha?.slice(0, 8) ?? "unpinned"}`,
          () => "Component import",
        ),
        currentProject.components?.imports ?? [],
        previousProject?.components?.imports ?? [],
      ),
      ...this.compareInstances(currentProject, previousProject),
    ];
    if (componentChanges.length > 0) {
      changes.push({ phase: "components", phaseLabel: "Components", changeCount: componentChanges.length, changes: componentChanges });
    }

    return changes;
  }

  /**
   * Generate commit message data from changes
   */
  generateCommitMessageData(
    changes: PhaseChanges[],
    roundName: string,
    author: string,
    opts?: { reviewer?: string; projectName?: string; projectId?: string; projectFile?: string },
  ): CommitMessageData {
    const totalChanges = changes.reduce((sum, p) => sum + p.changeCount, 0);
    return {
      round: roundName,
      projectName: opts?.projectName,
      projectId: opts?.projectId,
      ...(opts?.projectFile ? { projectFile: opts.projectFile } : {}),
      batchSize: totalChanges,
      affectedPhases: changes.map((p) => p.phaseLabel),
      changes,
      author,
      reviewer: opts?.reviewer,
    };
  }

  // ==================== DFD COMPARISON ====================

  /** A classified DFD change as a change item ("P-1.1: Optical Detection"). */
  private dfdChangeItem(change: DfdChange): ChangeItem {
    return {
      type: change.kind === "removed" ? "deleted" : change.kind,
      id: change.displayId,
      name: change.name,
      description: dfdChangeText(change),
      category: change.category,
      ...(change.fields
        ? {
            details: change.fields.map((f) => ({
              field: f.field,
              fieldLabel: f.field,
              oldValue: f.before,
              newValue: f.after,
              valueType: valueTypeOf(f.before ?? f.after),
            })),
          }
        : {}),
    };
  }

  private compareDFD(
    current: DFDData | null,
    previous: DFDData | null,
  ): ChangeItem[] {
    const changes: ChangeItem[] = [];

    if (!current && !previous) return changes;
    // the same object: nothing to compare (no XML parse)
    if (current === previous) return changes;

    // New DFD created
    if (current && !previous) {
      changes.push({
        type: "added",
        id: "DFD",
        name: "Data Flow Diagram",
        description: "DFD created",
        details: [
          {
            field: "elements",
            fieldLabel: "Elements",
            oldValue: 0,
            newValue: current.elements?.length ?? 0,
            valueType: "number",
          },
          {
            field: "connections",
            fieldLabel: "Data Flows",
            oldValue: 0,
            newValue: current.connections?.length ?? 0,
            valueType: "number",
          },
        ],
      });
      return changes;
    }

    // DFD deleted
    if (!current && previous) {
      changes.push({
        type: "deleted",
        id: "DFD",
        name: "Data Flow Diagram",
        description: "DFD deleted",
      });
      return changes;
    }

    // DFD modified — one item per element / flow, classified (leveled-dfd
    // design §11.3; classic DFDs alike).
    if (current && previous) {
      for (const change of diffDfd(previous, current)) {
        changes.push(this.dfdChangeItem(change));
      }

      // The diagram changed but nothing above says how (e.g. a style): one
      // graphical item. The editor's view (scroll position) is no change.
      if (changes.length === 0 && drawingDiffers(previous.xml, current.xml)) {
        changes.push({
          type: "modified",
          id: "DFD",
          name: "Data Flow Diagram",
          description: "Diagram layout modified",
          category: "graphical",
        });
      }
    }

    return changes;
  }

  // ==================== ASSET COMPARISON ====================

  private compareAssets(
    current: AssetData | null,
    previous: AssetData | null,
  ): ChangeItem[] {
    const changes: ChangeItem[] = [];

    if (!current && !previous) return changes;

    // A one-sided null is a real change: the whole phase was added (previous
    // null) or removed (current null). Treat the missing side as empty so the
    // added/deleted passes below emit one granular item per asset — instead of
    // the old silent early-return that made a first population uncommittable.
    const currentAssets = new Map(
      (current?.assets ?? []).map((a) => [a.id, a]),
    );
    const previousAssets = new Map(
      (previous?.assets ?? []).map((a) => [a.id, a]),
    );

    // Find added assets
    Array.from(currentAssets.entries()).forEach(([id, asset]) => {
      if (!previousAssets.has(id)) {
        const linkCount = asset.linkedDFDElements?.length ?? 0;
        const details: ChangeDetail[] = [
          {
            field: "overallImpact",
            fieldLabel: "Overall Impact",
            oldValue: 0,
            newValue: asset.overallImpact,
            valueType: "number",
          },
        ];
        // Report the asset<->DFD relations the new asset carries, so the commit
        // message states that relations were added (not just the bare asset).
        if (linkCount > 0) {
          details.push({
            field: "linkedDFDElements",
            fieldLabel: "Linked DFD Elements",
            oldValue: 0,
            newValue: linkCount,
            valueType: "number",
          });
        }
        changes.push({
          type: "added",
          id: asset.id,
          // an asset from before display ids keeps its id ("DA-001") in front
          internalId: !!asset.displayId,
          name: assetLabel(asset),
          description: `Asset added: ${asset.properties?.description || "No description"}`,
          details,
        });
      }
    });

    // Find deleted assets
    Array.from(previousAssets.entries()).forEach(([id, asset]) => {
      if (!currentAssets.has(id)) {
        changes.push({
          type: "deleted",
          id: asset.id,
          // an asset from before display ids keeps its id ("DA-001") in front
          internalId: !!asset.displayId,
          name: assetLabel(asset),
          description: `Asset deleted: ${asset.properties?.description || "No description"}`,
        });
      }
    });

    // Find modified assets
    Array.from(currentAssets.entries()).forEach(([id, currentAsset]) => {
      const previousAsset = previousAssets.get(id);
      if (!previousAsset) return;

      const details = this.compareAssetDetails(currentAsset, previousAsset);
      if (details.length > 0) {
        changes.push({
          type: "modified",
          id: currentAsset.id,
          // an asset from before display ids keeps its id ("DA-001") in front
          internalId: !!currentAsset.displayId,
          name: assetLabel(currentAsset),
          description: `Asset modified: ${details.length} field(s) changed`,
          details,
        });
      }
    });

    changes.push(...this.compareA2ARelations(current, previous));

    return changes;
  }

  /**
   * Asset-to-asset relations (assets.relations, schema v8), one item per
   * edge, keyed by the edge id. An edge whose type changed keeps its id and is
   * "modified"; endpoints never change (that is a new edge).
   */
  private compareA2ARelations(
    current: AssetData | null,
    previous: AssetData | null,
  ): ChangeItem[] {
    const changes: ChangeItem[] = [];
    const cur = new Map((current?.relations ?? []).map((r) => [r.id, r]));
    const prev = new Map((previous?.relations ?? []).map((r) => [r.id, r]));
    if (cur.size === 0 && prev.size === 0) return changes;

    const labels = new Map<string, string>();
    for (const a of [...(previous?.assets ?? []), ...(current?.assets ?? [])]) {
      labels.set(a.id, a.displayId ?? a.name ?? a.id);
    }
    const label = (id: string) => labels.get(id) ?? id.slice(0, 8);
    const edgeName = (r: A2ARelation) =>
      `${label(r.sourceAssetId)} ${r.relationType} ${label(r.targetAssetId)}`;

    const ATTRS = [
      "stepOrder",
      "analyticallyActive",
      "rationale",
      "notes",
      "degradationMode",
      "degradationDescription",
    ] as const;

    // Sorted for a deterministic commit message.
    const ids = [...new Set([...cur.keys(), ...prev.keys()])].sort();
    for (const id of ids) {
      const c = cur.get(id);
      const p = prev.get(id);
      if (c && !p) {
        changes.push({
          type: "added",
          id,
          internalId: true,
          name: edgeName(c),
          description: `Asset link added: ${edgeName(c)}`,
        });
      } else if (!c && p) {
        changes.push({
          type: "deleted",
          id,
          internalId: true,
          name: edgeName(p),
          description: `Asset link deleted: ${edgeName(p)}`,
        });
      } else if (c && p) {
        const details: ChangeDetail[] = [];
        if (c.relationType !== p.relationType) {
          details.push({
            field: "relationType",
            fieldLabel: "Relation Type",
            oldValue: p.relationType,
            newValue: c.relationType,
            valueType: "string",
          });
        }
        for (const attr of ATTRS) {
          if (c[attr] !== p[attr]) {
            details.push({
              field: attr,
              fieldLabel: attr,
              oldValue: p[attr] ?? null,
              newValue: c[attr] ?? null,
              valueType: typeof (c[attr] ?? p[attr]) === "number"
                ? "number"
                : typeof (c[attr] ?? p[attr]) === "boolean"
                  ? "boolean"
                  : "string",
            });
          }
        }
        if (!sameValue(c.safety ?? null, p.safety ?? null)) {
          details.push({
            field: "safety",
            fieldLabel: "Safety",
            oldValue: p.safety ?? null,
            newValue: c.safety ?? null,
            valueType: "object",
          });
        }
        if (details.length > 0) {
          changes.push({
            type: "modified",
            id,
            internalId: true,
            name: edgeName(c),
            description: `Asset link modified: ${details.length} field(s) changed`,
            details,
          });
        }
      }
    }
    return changes;
  }

  private compareAssetDetails(current: Asset, previous: Asset): ChangeDetail[] {
    const details: ChangeDetail[] = [];

    // Name
    if (current.name !== previous.name) {
      details.push({
        field: "name",
        fieldLabel: "Name",
        oldValue: previous.name,
        newValue: current.name,
        valueType: "string",
      });
    }

    // Description
    if (current.properties?.description !== previous.properties?.description) {
      details.push({
        field: "description",
        fieldLabel: "Description",
        oldValue: previous.properties?.description,
        newValue: current.properties?.description,
        valueType: "string",
      });
    }

    // Retired fields (protection need, criticality, … — 0.19; the D2 fields
    // and the rest of the 0.21 batch): no longer in memory, but the previous
    // state (read raw from git) may still carry them; each drop shows once
    // (from 0.21 a kept value also shows as a change of the notes).
    for (const field of RETIRED_ASSET_FIELDS) {
      const oldValue = legacyAssetValue(previous, field);
      const newValue = legacyAssetValue(current, field);
      if (oldValue !== newValue) {
        details.push({ field, fieldLabel: `${RETIRED_LABEL[field] ?? field} (retired)`, oldValue, newValue, valueType: "string" });
      }
    }

    // Overall Impact
    if (current.overallImpact !== previous.overallImpact) {
      details.push({
        field: "overallImpact",
        fieldLabel: "Overall Impact",
        oldValue: previous.overallImpact,
        newValue: current.overallImpact,
        valueType: "number",
      });
    }

    // Impact Ratings (per-criterion value changes)
    const impactChanges = this.compareImpactRatings(
      current.impactRatings ?? [],
      previous.impactRatings ?? [],
    );
    if (impactChanges.length > 0) {
      details.push({
        field: "impactRatings",
        fieldLabel: "Impact Ratings",
        oldValue: impactChanges
          .map((c) => `${c.fieldLabel}:${c.oldValue}`)
          .join(", "),
        newValue: impactChanges
          .map((c) => `${c.fieldLabel}:${c.newValue}`)
          .join(", "),
        valueType: "string",
      });
    }

    // Security Goals (level and/or formal-description changes per goal type).
    // NOTE: goals express "active" via `level !== "none"`, NOT an `enabled`
    // flag — the previous implementation counted a field that never exists, so
    // security-goal changes were never detected.
    const goalChanges = this.compareSecurityGoals(
      current.securityGoals ?? [],
      previous.securityGoals ?? [],
    );
    if (goalChanges.length > 0) {
      details.push({
        field: "securityGoals",
        fieldLabel: "Security Goals",
        oldValue: goalChanges.map((g) => `${g.type}:${g.from}`).join(", "),
        newValue: goalChanges.map((g) => `${g.type}:${g.to}`).join(", "),
        valueType: "string",
      });
    }

    // Linked DFD elements = the asset side of an asset<->DFD relation (mirror of
    // a flow's `assetRelations`). Comparing here means adding/removing a link on
    // an existing asset is a committable change on its own.
    const link = this.compareLinkedElements(
      current.linkedDFDElements,
      previous.linkedDFDElements,
    );
    if (link.added > 0 || link.removed > 0) {
      details.push({
        field: "linkedDFDElements",
        fieldLabel: "Linked DFD Elements",
        oldValue: previous.linkedDFDElements?.length ?? 0,
        newValue: current.linkedDFDElements?.length ?? 0,
        valueType: "number",
      });
    }

    return details;
  }

  private compareImpactRatings(
    current: any[],
    previous: any[],
  ): ChangeDetail[] {
    const changes: ChangeDetail[] = [];
    // Normalise missing/undefined to null so an absent criterion and an
    // explicit null don't read as a change.
    const norm = (v: any) => (v === undefined ? null : v);
    const currentMap = new Map(
      current.map((r) => [r.criterionId, norm(r.value)]),
    );
    const previousMap = new Map(
      previous.map((r) => [r.criterionId, norm(r.value)]),
    );

    const criterionIds = new Set([
      ...Array.from(currentMap.keys()),
      ...Array.from(previousMap.keys()),
    ]);

    for (const criterionId of Array.from(criterionIds)) {
      const currentValue = norm(currentMap.get(criterionId));
      const previousValue = norm(previousMap.get(criterionId));
      if (previousValue !== currentValue) {
        changes.push({
          field: `rating_${criterionId}`,
          fieldLabel: String(criterionId),
          oldValue: previousValue,
          newValue: currentValue,
          valueType: "number",
        });
      }
    }

    return changes;
  }

  private compareSecurityGoals(
    current: any[],
    previous: any[],
  ): { type: string; from: string; to: string }[] {
    const changed: { type: string; from: string; to: string }[] = [];
    const cur = new Map((current ?? []).map((g) => [g.type, g]));
    const prev = new Map((previous ?? []).map((g) => [g.type, g]));

    const types = new Set([
      ...Array.from(cur.keys()),
      ...Array.from(prev.keys()),
    ]);

    for (const type of Array.from(types)) {
      const c = cur.get(type);
      const p = prev.get(type);
      const cLevel: string = c?.level ?? "none";
      const pLevel: string = p?.level ?? "none";
      const cDesc: string = c?.formalDescription ?? "";
      const pDesc: string = p?.formalDescription ?? "";
      if (cLevel !== pLevel || cDesc !== pDesc) {
        changed.push({ type: String(type), from: pLevel, to: cLevel });
      }
    }

    return changed;
  }

  private compareLinkedElements(
    current: any[] | undefined,
    previous: any[] | undefined,
  ): { added: number; removed: number } {
    // Identity of a link = which DFD element + what relation. elementName /
    // displayId are display fields and must not drive the diff.
    const key = (l: any) => `${l.elementId}:${l.relationType}`;
    const cur = new Set((current ?? []).map(key));
    const prev = new Set((previous ?? []).map(key));
    let added = 0;
    let removed = 0;
    cur.forEach((k) => {
      if (!prev.has(k)) added++;
    });
    prev.forEach((k) => {
      if (!cur.has(k)) removed++;
    });
    return { added, removed };
  }

  // ==================== THREAT COMPARISON ====================

  private compareThreats(
    current: ThreatData | null,
    previous: ThreatData | null,
  ): ChangeItem[] {
    const changes: ChangeItem[] = [];

    if (!current && !previous) return changes;

    // One-sided null = whole phase added/removed; treat the missing side as an
    // empty threat set so first generation is committable.
    const currentThreats = current ? this.allThreats(current) : [];
    const previousThreats = previous ? this.allThreats(previous) : [];

    const currentMap = new Map(currentThreats.map((t) => [t.id, t]));
    const previousMap = new Map(previousThreats.map((t) => [t.id, t]));

    // Added threats
    Array.from(currentMap.entries()).forEach(([id, threat]) => {
      if (!previousMap.has(id)) {
        changes.push({
          type: "added",
          id: threat.id,
          internalId: true,
          name: `${threat.displayId} (${threat.strideCategory})`,
          description: threat.threatDescription,
        });
      }
    });

    // Deleted threats
    Array.from(previousMap.entries()).forEach(([id, threat]) => {
      if (!currentMap.has(id)) {
        changes.push({
          type: "deleted",
          id: threat.id,
          internalId: true,
          name: `${threat.displayId} (${threat.strideCategory})`,
          description: threat.threatDescription,
        });
      }
    });

    // Project mitigation catalog M-C-nnn (custom mitigation catalog CM-2)
    changes.push(
      ...this.compareById(
        current?.configuration?.customMitigations ?? [],
        previous?.configuration?.customMitigations ?? [],
        (m) => `${m.id} ${m.text}`,
        () => "Project mitigation",
      ),
    );

    // Threat catalogue version a method was (re)generated with (catalogue
    // divergence phase A) — a regeneration that changes no threat still
    // records the re-evaluation in the trail.
    if (current && previous) {
      for (const method of ["per-element", "per-interaction"] as const) {
        const before = storedCatalogVersion(previous, method);
        const after = storedCatalogVersion(current, method);
        if (before === after) continue;
        changes.push({
          type: "modified",
          id: `threat-catalog-${method}`,
          internalId: true,
          name: `Threat catalogue (${method})`,
          description: `Threats ${method} regenerated with catalogue v${after} (before v${before})`,
          details: [
            {
              field: "catalogStamp",
              fieldLabel: "Threat catalogue version",
              oldValue: before,
              newValue: after,
              valueType: "number",
            },
          ],
        });
      }
    }

    // Modified threats
    Array.from(currentMap.entries()).forEach(([id, currentThreat]) => {
      const previousThreat = previousMap.get(id);
      if (!previousThreat) return;

      const details = this.compareThreatDetails(currentThreat, previousThreat);
      if (details.length > 0) {
        changes.push({
          type: "modified",
          id: currentThreat.id,
          internalId: true,
          name: `${currentThreat.displayId || currentThreat.id} (${currentThreat.strideCategory})`,
          description: `Threat modified: ${details.length} field(s) changed`,
          details,
        });
      }
    });

    return changes;
  }

  /**
   * The threats of both methods: the other method's are in the file too, and
   * a change of them is a change of the file (0.20 item 16 — before, only the
   * active method's were compared, the rest went into the commit unnamed).
   */
  private allThreats(threatData: ThreatData): Threat[] {
    // a file read raw from git may lack parts (a phase never opened)
    return [...(threatData.perElementTables ?? []), ...(threatData.perInteractionTables ?? [])].flatMap((table) => table.threats ?? []);
  }

  private compareThreatDetails(
    current: Threat,
    previous: Threat,
  ): ChangeDetail[] {
    const details: ChangeDetail[] = [];

    // The analyst's decisions on the threat (0.20 manual test D4, 2026-11-25):
    // in the threat's own lines, not under "does not list" where the cap of
    // 20 could hide a relevance decision behind "N more".
    details.push(...plainDetails(current, previous, THREAT_DECISIONS));

    if (current.threatDescription !== previous.threatDescription) {
      details.push({
        field: "threatDescription",
        fieldLabel: "Threat Description",
        oldValue: previous.threatDescription,
        newValue: current.threatDescription,
        valueType: "string",
      });
    }

    if (current.attackDescription !== previous.attackDescription) {
      details.push({
        field: "attackDescription",
        fieldLabel: "Attack Description",
        oldValue: previous.attackDescription,
        newValue: current.attackDescription,
        valueType: "string",
      });
    }

    details.push(
      ...proposalDetails("proposedMitigations", "Mitigations", "Mitigation", previous.proposedMitigations, current.proposedMitigations),
      ...proposalDetails("proposedVerifications", "Verifications", "Verification", previous.proposedVerifications, current.proposedVerifications),
    );

    return details;
  }

  // ==================== RISK COMPARISON ====================

  private compareRisks(
    current: RiskData | null,
    previous: RiskData | null,
  ): ChangeItem[] {
    const changes: ChangeItem[] = [];

    if (!current && !previous) return changes;

    const currentMap = new Map((current?.risks ?? []).map((r) => [r.id, r]));
    const previousMap = new Map((previous?.risks ?? []).map((r) => [r.id, r]));

    // Added risks
    Array.from(currentMap.entries()).forEach(([id, risk]) => {
      if (!previousMap.has(id)) {
        changes.push({
          type: "added",
          id: risk.id,
          internalId: true,
          name: `${formatRiskLabel(risk)} (${risk.strideCategory})`,
          description: risk.threatDescription,
        });
      }
    });

    // Deleted risks
    Array.from(previousMap.entries()).forEach(([id, risk]) => {
      if (!currentMap.has(id)) {
        changes.push({
          type: "deleted",
          id: risk.id,
          internalId: true,
          name: `${formatRiskLabel(risk)} (${risk.strideCategory})`,
          description: risk.threatDescription,
        });
      }
    });

    // Modified risks
    Array.from(currentMap.entries()).forEach(([id, currentRisk]) => {
      const previousRisk = previousMap.get(id);
      if (!previousRisk) return;

      const details = this.compareRiskDetails(currentRisk, previousRisk);
      if (details.length > 0) {
        changes.push({
          type: "modified",
          id: currentRisk.id,
          internalId: true,
          name: `${formatRiskLabel(currentRisk)} (${currentRisk.strideCategory})`,
          description: `Risk modified: ${details.length} field(s) changed`,
          details,
        });
      }
    });

    return changes;
  }

  private compareRiskDetails(current: Risk, previous: Risk): ChangeDetail[] {
    const details: ChangeDetail[] = [];

    if (
      current.calculatedRiskBeforeMitigation !==
      previous.calculatedRiskBeforeMitigation
    ) {
      details.push({
        field: "calculatedRiskBeforeMitigation",
        fieldLabel: "Risk Before Mitigation",
        oldValue: previous.calculatedRiskBeforeMitigation,
        newValue: current.calculatedRiskBeforeMitigation,
        valueType: "number",
      });
    }

    if (
      current.calculatedRiskAfterMitigation !==
      previous.calculatedRiskAfterMitigation
    ) {
      details.push({
        field: "calculatedRiskAfterMitigation",
        fieldLabel: "Risk After Mitigation",
        oldValue: previous.calculatedRiskAfterMitigation,
        newValue: current.calculatedRiskAfterMitigation,
        valueType: "number",
      });
    }

    if (current.moscowPriority !== previous.moscowPriority) {
      details.push({
        field: "moscowPriority",
        fieldLabel: "MoSCoW Priority",
        oldValue: previous.moscowPriority,
        newValue: current.moscowPriority,
        valueType: "string",
      });
    }

    // Implementation status is derived — compare selectedMitigations instead:
    // which measure and its status (0.20 item 16: a measure replaced by
    // another of the same status was no change before)
    const prevImpl =
      current.selectedMitigations.length !==
        previous.selectedMitigations.length ||
      current.selectedMitigations.some(
        (m, i) => m.status !== previous.selectedMitigations[i]?.status || m.id !== previous.selectedMitigations[i]?.id,
      );
    if (prevImpl) {
      details.push({
        field: "selectedMitigations",
        fieldLabel: "Mitigations",
        oldValue: previous.selectedMitigations
          .map((m) => `${m.id ?? "custom"}:${m.status}`)
          .join(", "),
        newValue: current.selectedMitigations
          .map((m) => `${m.id ?? "custom"}:${m.status}`)
          .join(", "),
        valueType: "string",
      });
    }

    // The analyst's decisions on the risk (0.20 manual test D4, 2026-11-25) —
    // in the risk's own lines, like the mitigations.
    details.push(...plainDetails(current, previous, RISK_DECISIONS));

    // Verifications chosen for the risk (they come with its mitigations) —
    // next to the mitigations, not under "does not list" (0.20 manual test
    // D4, 2026-11-25).
    const verifications = (r: Risk) => (r.selectedVerifications ?? []).join(", ");
    if (verifications(previous) !== verifications(current)) {
      details.push({
        field: "selectedVerifications",
        fieldLabel: "Verifications",
        oldValue: verifications(previous) || undefined,
        newValue: verifications(current) || undefined,
        valueType: "string",
      });
    }

    // Factor ratings (value, source, override rationale) — a rationale or a
    // value change that leaves the calculated risk unchanged must still open
    // the commit gate (multi-project TARA §7.2, patch 16). One line per
    // changed factor ("Factor skill_level: 2 → 4"), not all factors twice
    // (manual test F7, 2026-12-23).
    for (const key of ["factorRatings", "mitigatedFactorRatings"] as const) {
      type Rating = Risk["factorRatings"][number];
      const text = (f: Rating | undefined) =>
        f ? `${f.value}${f.source ? ` (${f.source})` : ""}${f.overrideRationale ? ` — ${f.overrideRationale}` : ""}` : undefined;
      const before = new Map((previous[key] ?? []).map((f) => [f.factorId, f]));
      const after = new Map((current[key] ?? []).map((f) => [f.factorId, f]));
      const label = key === "factorRatings" ? "Factor" : "Factor after mitigation";
      for (const factorId of new Set([...after.keys(), ...before.keys()])) {
        const a = text(before.get(factorId));
        const b = text(after.get(factorId));
        if (a === b) continue;
        details.push({
          field: key,
          fieldLabel: `${label} ${factorId}`,
          oldValue: a,
          newValue: b,
          valueType: "string",
        });
      }
    }

    return details;
  }

  // ==================== ATTACK TREE COMPARISON ====================

  /** Item Definition: sections by id, functions and assumptions by id. */
  private compareItemDefinition(
    current: ItemDefinition | undefined,
    previous: ItemDefinition | undefined,
  ): ChangeItem[] {
    const sections = (d: ItemDefinition | undefined) =>
      Object.entries(d?.sections ?? {}).map(([id, s]) => ({ id: `section:${id}`, section: id, ...s }));
    return [
      ...this.compareById(sections(current), sections(previous), (s) => `Section ${s.section}`, () => "Section"),
      ...this.compareById(current?.functions ?? [], previous?.functions ?? [], (f) => f.name, () => "Function"),
      ...this.compareById(
        current?.assumptions ?? [],
        previous?.assumptions ?? [],
        (a) => `${a.displayId} ${a.text}`,
        () => "Assumption",
      ),
    ];
  }

  /** Added / deleted / modified by id; a modification lists the changed fields. */
  /**
   * A component update (multi-project TARA phase 5c) writes what it dropped or
   * put to review into the import's lastUpdate — one detail line each, so the
   * commit message names them (design §9.2: "the orphaned decisions in the
   * commit message").
   */
  private withUpdateLines(
    changes: ChangeItem[],
    current: readonly { id: string; name: string; lastUpdate?: { at: string; lines: string[] } }[],
    previous: readonly { id: string; lastUpdate?: { at: string } }[],
  ): ChangeItem[] {
    const before = new Map(previous.map((x) => [x.id, x.lastUpdate?.at]));
    const out = [...changes];
    for (const imp of current) {
      if (!imp.lastUpdate || before.get(imp.id) === imp.lastUpdate.at) continue;
      const details: ChangeDetail[] = (imp.lastUpdate.lines.length > 0 ? imp.lastUpdate.lines : ["nothing dropped"]).map((line) => ({
        field: "lastUpdate",
        fieldLabel: "Update",
        oldValue: undefined,
        newValue: line,
        valueType: valueTypeOf(line),
      }));
      const i = out.findIndex((c) => c.id === imp.id);
      if (i >= 0) out[i] = { ...out[i], details: [...(out[i].details ?? []), ...details] };
      else out.push({ type: "modified", id: imp.id, internalId: true, name: imp.name, description: "Component import updated", details });
    }
    return out;
  }

  /**
   * Instances of imported components with detail lines in the component's
   * words (phase 6b): the assumption status per ASM, the EE mapping, the
   * quantity, relevance / measure overrides, windows of opportunity, cited
   * claims, reviews still open — before, one line "Component instance
   * modified: n field(s) changed" with "[object Object]" values.
   */
  private compareInstances(cur: Project, prev: Project | null | undefined): ChangeItem[] {
    type Instance = NonNullable<Project["components"]>["instances"][number];
    const imports = new Map([...(prev?.components?.imports ?? []), ...(cur.components?.imports ?? [])].map((i) => [i.id, i]));
    const names = new Map(
      [...(prev?.dfd?.elements ?? []), ...(cur.dfd?.elements ?? [])].map((e) => [e.id, `${e.displayId ? `${e.displayId} ` : ""}${e.name ?? e.id}`]),
    );
    const before = new Map((prev?.components?.instances ?? []).map((i) => [i.id, i]));
    const now = new Map((cur.components?.instances ?? []).map((i) => [i.id, i]));
    const label = (i: Instance) => `${i.prefix} · ${imports.get(i.importId)?.name ?? i.importId}`;
    const changes: ChangeItem[] = [];
    const detail = (field: keyof Instance, fieldLabel: string, oldValue: unknown, newValue: unknown): ChangeDetail => ({
      field,
      fieldLabel,
      oldValue,
      newValue,
      valueType: valueTypeOf(newValue ?? oldValue),
    });
    /** Keyed entries of two lists → a detail per added / removed / changed entry. */
    const keyed = <T>(
      out: ChangeDetail[],
      field: keyof Instance,
      a: readonly T[] | undefined,
      b: readonly T[] | undefined,
      key: (x: T) => string,
      fieldLabel: (k: string) => string,
      value: (x: T) => string,
    ) => {
      const am = new Map((a ?? []).map((x) => [key(x), value(x)]));
      const bm = new Map((b ?? []).map((x) => [key(x), value(x)]));
      for (const k of new Set([...am.keys(), ...bm.keys()])) {
        if (am.get(k) !== bm.get(k)) out.push(detail(field, fieldLabel(k), am.get(k), bm.get(k)));
      }
    };
    for (const [id, i] of now) {
      const old = before.get(id);
      if (!old) {
        changes.push({ type: "added", id, internalId: true, name: label(i), description: "Component instance added" });
        continue;
      }
      const snapshot = imports.get(i.importId)?.snapshot;
      const asm = new Map((snapshot?.assumptions ?? []).map((a) => [a.id, a.displayId]));
      const threats = new Map(
        [...(snapshot?.threats?.perElementTables ?? []), ...(snapshot?.threats?.perInteractionTables ?? [])]
          .flatMap((t) => t.threats)
          .map((t) => [t.id, t.displayId]),
      );
      const claims = new Map((snapshot?.concept?.claims ?? []).map((c) => [c.id, c.displayId]));
      const ees = new Map((snapshot?.dfd?.elements ?? []).map((e) => [e.id, e.name]));
      const details: ChangeDetail[] = [];
      if (old.prefix !== i.prefix) details.push(detail("prefix", "Prefix", old.prefix, i.prefix));
      if ((old.quantity ?? 1) !== (i.quantity ?? 1)) details.push(detail("quantity", "Quantity", old.quantity ?? 1, i.quantity ?? 1));
      keyed(details, "eeMapping", old.eeMapping, i.eeMapping, (m) => m.componentEeId, (k) => `EE ${ees.get(k) ?? k}`, (m) => names.get(m.machineTfId) ?? m.machineTfId);
      {
        // An assumption: only what changed — status, rationale, evidence —
        // not the unchanged evidence on both sides (manual test 2026-11-17).
        type Asm = NonNullable<Instance["assumptions"]>[number];
        const evidenceOf = (a: Asm) =>
          [...(a.evidence?.mitigationIds ?? []), ...(a.evidence?.elementIds ?? []).map((e) => names.get(e) ?? e), ...(a.evidence?.note ? [a.evidence.note] : [])].join(", ");
        const whole = (a: Asm) => {
          const evidence = evidenceOf(a);
          return `${a.status}${a.rationale ? ` (${a.rationale})` : ""}${evidence ? ` [evidence: ${evidence}]` : ""}`;
        };
        const am = new Map((old.assumptions ?? []).map((a) => [a.assumptionId, a]));
        const bm = new Map((i.assumptions ?? []).map((a) => [a.assumptionId, a]));
        for (const k of new Set([...am.keys(), ...bm.keys()])) {
          const a = am.get(k);
          const b = bm.get(k);
          const name = asm.get(k) ?? k;
          if (!a || !b) {
            details.push(detail("assumptions", name, a ? whole(a) : undefined, b ? whole(b) : undefined));
            continue;
          }
          if (a.status !== b.status) details.push(detail("assumptions", name, a.status, b.status));
          if ((a.rationale ?? "") !== (b.rationale ?? "")) details.push(detail("assumptions", `${name} rationale`, a.rationale, b.rationale));
          if (evidenceOf(a) !== evidenceOf(b)) details.push(detail("assumptions", `${name} evidence`, evidenceOf(a) || undefined, evidenceOf(b) || undefined));
        }
      }
      keyed(details, "relevanceOverrides", old.relevanceOverrides, i.relevanceOverrides, (o) => o.threatKey, (k) => `Relevance ${threats.get(k) ?? k}`, (o) => `${o.relevance} (${o.rationale})`);
      keyed(details, "measureOverrides", old.measureOverrides, i.measureOverrides, (o) => o.measureId, (k) => `Not effective here ${k}`, (o) => o.rationale);
      keyed(
        details,
        "pathOverlays",
        old.pathOverlays,
        i.pathOverlays,
        (o) => `${o.treeKey}|${o.pathKey}|${o.leafId ?? ""}`,
        (k) => `Window of opportunity ${k.split("|").filter(Boolean).slice(1).join(" · ")}`,
        (o) => o.windowOfOpportunity,
      );
      keyed(details, "citedClaims", old.citedClaims, i.citedClaims, (c) => c.claimId, (k) => `Cited ${claims.get(k) ?? k}`, (c) => c.requirements.join(", "));
      const reviews = (x: Instance) => Object.keys(x.reviewBasis ?? {}).length;
      if (reviews(old) !== reviews(i)) details.push(detail("reviewBasis", "Reviews open", reviews(old), reviews(i)));
      if (details.length > 0) {
        changes.push({ type: "modified", id, internalId: true, name: label(i), description: `Component instance modified: ${details.length} change(s)`, details });
      }
    }
    for (const [id, i] of before) {
      if (!now.has(id)) changes.push({ type: "deleted", id, internalId: true, name: label(i), description: "Component instance deleted" });
    }
    return changes;
  }

  private compareById<T extends { id: string }>(
    current: readonly T[],
    previous: readonly T[],
    name: (x: T) => string,
    kind: (x: T) => string,
  ): ChangeItem[] {
    const changes: ChangeItem[] = [];
    const prevMap = new Map(previous.map((x) => [x.id, x]));
    const curMap = new Map(current.map((x) => [x.id, x]));
    for (const x of current) {
      const before = prevMap.get(x.id);
      if (!before) {
        changes.push({ type: "added", id: x.id, internalId: true, name: name(x), description: `${kind(x)} added` });
        continue;
      }
      const details: ChangeDetail[] = [];
      for (const field of new Set([...Object.keys(x), ...Object.keys(before)])) {
        const a = (before as Record<string, unknown>)[field];
        const b = (x as Record<string, unknown>)[field];
        if (sameValue(a, b)) continue;
        // A nested record (a component's source) names its changed fields
        // ("source.commitSha: … → …") instead of the whole object.
        if (isPlainRecord(a) && isPlainRecord(b)) {
          for (const sub of new Set([...Object.keys(a), ...Object.keys(b)])) {
            if (sameValue(a[sub], b[sub])) continue;
            const f = `${field}.${sub}`;
            details.push({ field: f, fieldLabel: f, oldValue: a[sub], newValue: b[sub], valueType: valueTypeOf(b[sub] ?? a[sub]) });
          }
          continue;
        }
        details.push({ field, fieldLabel: field, oldValue: a, newValue: b, valueType: valueTypeOf(b ?? a) });
      }
      if (details.length > 0) {
        changes.push({
          type: "modified",
          id: x.id,
          internalId: true,
          name: name(x),
          description: `${kind(x)} modified: ${details.length} field(s) changed`,
          details,
        });
      }
    }
    for (const x of previous) {
      if (!curMap.has(x.id)) changes.push({ type: "deleted", id: x.id, internalId: true, name: name(x), description: `${kind(x)} deleted` });
    }
    return changes;
  }

  private compareAttackTrees(
    current: AttackTreeData | null,
    previous: AttackTreeData | null,
  ): ChangeItem[] {
    const changes: ChangeItem[] = [];

    if (!current && !previous) return changes;

    const currentMap = new Map((current?.trees ?? []).map((t) => [t.id, t]));
    const previousMap = new Map((previous?.trees ?? []).map((t) => [t.id, t]));

    // Added trees
    Array.from(currentMap.entries()).forEach(([id, tree]) => {
      if (!previousMap.has(id)) {
        changes.push({
          type: "added",
          id: tree.id,
          internalId: true,
          name: tree.name,
          description: `Attack tree added: ${tree.description || "No description"}`,
        });
      }
    });

    // Deleted trees
    Array.from(previousMap.entries()).forEach(([id, tree]) => {
      if (!currentMap.has(id)) {
        changes.push({
          type: "deleted",
          id: tree.id,
          internalId: true,
          name: tree.name,
          description: `Attack tree deleted`,
        });
      }
    });

    // Modified trees
    Array.from(currentMap.entries()).forEach(([id, currentTree]) => {
      const previousTree = previousMap.get(id);
      if (!previousTree) return;

      const details = this.compareAttackTreeDetails(currentTree, previousTree);
      if (details.length > 0) {
        changes.push({
          type: "modified",
          id: currentTree.id,
          internalId: true,
          name: currentTree.name,
          description: `Attack tree modified: ${details.length} field(s) changed`,
          details,
        });
      }
    });

    return changes;
  }

  private compareAttackTreeDetails(
    current: AttackTree,
    previous: AttackTree,
  ): ChangeDetail[] {
    const details: ChangeDetail[] = [];

    if (current.name !== previous.name) {
      details.push({
        field: "name",
        fieldLabel: "Name",
        oldValue: previous.name,
        newValue: current.name,
        valueType: "string",
      });
    }

    if (current.dsl !== previous.dsl) {
      details.push({
        field: "dsl",
        fieldLabel: "DSL Content",
        oldValue: "Modified",
        newValue: "Modified",
        valueType: "string",
      });
    }

    return details;
  }
}

// ==================== SINGLETON INSTANCE ====================

export const diffService = new DiffService();