// ==================== ASSET GROUP SECTIONS ====================
// Leveled DFD (leveled-dfd-multi-diagram-design.md Phase 6c, D20): the asset
// table grouped like threats and risks — one accordion per top-level
// decomposed multiprocess plus "Top level", then "Shared" (assets held in
// several multiprocesses) and "Not in the DFD". Each group renders the
// asset table with its own rows. "Show in table" opens the group of the
// asset.
// Without groups (classic DFD, no decomposed MP) the table renders as before.
//
// Grouping by system (asset-tab-system-grouping-design.md, G1 (a)): the
// sections of systemGroupsOf — one per system with indented rows (G4),
// Shared, the component instances, Not assigned, the other asset groups.
// Built from all assets and then cut to the shown ones, so a filter never
// moves an asset to another section.

import React from "react";
import { useTranslation } from "react-i18next";
import {
  ASSET_GROUP_CONFIG,
  GroupAccordions,
  TOP_LEVEL_GROUP,
  type A2ARelation,
  type AssetGroup,
  type DfdTableGroups,
  type GroupAccordionSection,
} from "shared";
import type { Asset } from "../models/asset-types";
import {
  ASSET_NOT_IN_DFD,
  ASSET_SHARED_GROUP,
  assetGroupOf,
  assetGroupSections,
} from "../utils/asset-groups";
import { systemGroupsOf, type SystemGroupSection } from "../utils/asset-system-groups";
import type { AssetGrouping, AssetRowLayout } from "./asset-table";

export interface AssetGroupSectionsProps {
  groups?: DfdTableGroups;
  assets: Asset[];
  /** "Show in table" from the asset graph: opens the asset's group. */
  highlightRequest?: { readonly assetId: string } | null;
  /** Section mode (default "diagram"). */
  grouping?: AssetGrouping;
  /** All assets of the project — the grouping by system is built from them. */
  allAssets?: readonly Asset[];
  /** The asset-to-asset relations (grouping by system). */
  relations?: readonly A2ARelation[];
  /**
   * Renders the asset table for the assets of one group ("" without groups);
   * `layout` is given in the grouping by system.
   */
  renderTable: (
    assets: Asset[],
    groupKey: string,
    layout?: ReadonlyMap<string, AssetRowLayout>,
  ) => React.ReactNode;
}

/** The system sections cut to the shown assets; empty sections dropped. */
function shownSystemSections(
  allAssets: readonly Asset[],
  relations: readonly A2ARelation[],
  shown: readonly Asset[],
): SystemGroupSection<Asset>[] {
  const shownIds = new Set(shown.map((a) => a.id));
  return systemGroupsOf(allAssets, relations)
    .map((section) => ({ ...section, rows: section.rows.filter((r) => shownIds.has(r.asset.id)) }))
    .filter((section) => section.rows.length > 0);
}

export const AssetGroupSections: React.FC<AssetGroupSectionsProps> = ({
  groups,
  assets,
  highlightRequest,
  grouping = "diagram",
  allAssets,
  relations,
  renderTable,
}) => {
  const { t, i18n } = useTranslation();
  const bySystem = grouping === "system";
  // "Show in table" opens the group of the asset — on a new request only,
  // not on every change of the assets (that would reopen a group the
  // analyst closed); the current data is read through a ref.
  const systemSections = React.useMemo(
    () => (bySystem ? shownSystemSections(allAssets ?? assets, relations ?? [], assets) : null),
    [bySystem, allAssets, assets, relations],
  );
  const latest = React.useRef({ groups, assets, systemSections });
  latest.current = { groups, assets, systemSections };
  const openRequest = React.useMemo(() => {
    const { groups: g, assets: list, systemSections: sys } = latest.current;
    if (!highlightRequest) return null;
    if (sys) {
      const section = sys.find((s) => s.rows.some((r) => r.asset.id === highlightRequest.assetId));
      return section ? { key: section.key } : null;
    }
    if (!g) return null;
    const asset = list.find((a) => a.id === highlightRequest.assetId);
    return asset ? { key: assetGroupOf(g, asset) } : null;
  }, [highlightRequest]);

  if (systemSections) {
    const groupLabel = (group: string) => {
      const cfg = ASSET_GROUP_CONFIG[group as AssetGroup];
      return cfg ? (i18n.language === "de" ? cfg.labelDE : cfg.label) : group;
    };
    const byId = new Map((allAssets ?? assets).map((a) => [a.id, a]));
    const sectionText = (section: SystemGroupSection<Asset>): Pick<GroupAccordionSection, "label" | "hint"> => {
      switch (section.kind) {
        case "system": {
          const system = byId.get(section.systemId!);
          return { label: [system?.displayId, system?.name].filter(Boolean).join(" · ") };
        }
        case "shared":
          return {
            label: t("tabs.assets.groups.shared", { defaultValue: "Shared" }),
            hint: t("tabs.assets.groups.sharedSystemsHint", { defaultValue: "in several systems" }),
          };
        case "instance":
          return {
            label: section.label,
            hint: t("tabs.assets.groups.instanceHint", { defaultValue: "imported component, no system assigned" }),
          };
        case "not_assigned":
          return {
            label: t("tabs.assets.groups.notAssigned", { defaultValue: "Not assigned" }),
            hint: t("tabs.assets.groups.notAssignedHint", {
              defaultValue: "no system yet — a function needs implemented_by, a process runs_on, data held_by",
            }),
          };
        default:
          return { label: groupLabel(section.label ?? "") };
      }
    };
    return (
      <GroupAccordions
        testIdPrefix="asset-group"
        openRequest={openRequest}
        sections={systemSections.map((section) => ({
          key: section.key,
          ...sectionText(section),
          count: section.rows.length,
          render: () =>
            renderTable(
              section.rows.map((r) => r.asset),
              section.key,
              new Map(section.rows.map((r) => [r.asset.id, { depth: r.depth, shared: r.shared }])),
            ),
        }))}
      />
    );
  }

  if (!groups) return <>{renderTable(assets, "")}</>;

  const labelOf = (key: string, label: string) =>
    key === TOP_LEVEL_GROUP
      ? t("tabs.assets.groups.topLevel", { defaultValue: "Top level" })
      : key === ASSET_SHARED_GROUP
        ? t("tabs.assets.groups.shared", { defaultValue: "Shared" })
        : key === ASSET_NOT_IN_DFD
          ? t("tabs.assets.groups.notInDfd", { defaultValue: "Not in the DFD" })
          : label;

  return (
    <GroupAccordions
      testIdPrefix="asset-group"
      openRequest={openRequest}
      sections={assetGroupSections(groups, assets).map((section) => ({
        key: section.key,
        label: labelOf(section.key, section.label),
        count: section.assets.length,
        hint:
          section.key === ASSET_SHARED_GROUP
            ? t("tabs.assets.groups.sharedHint", { defaultValue: "held in several multiprocesses" })
            : undefined,
        render: () => renderTable(section.assets, section.key),
      }))}
    />
  );
};

export default AssetGroupSections;
