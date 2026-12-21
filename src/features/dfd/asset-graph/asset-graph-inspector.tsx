// features/dfd/asset-graph/asset-graph-inspector.tsx
//
// Detail card of the asset graph (FR-V8): the selected asset with its
// relations grouped by type, the selected link with its attributes, or a
// Hazard Item read-only with its causes and protection targets (FR-V11d). In
// edit mode (phase 3) it is the graph's place to edit (D9): link attributes,
// asset properties, DFD element relations (FR-E7), deleting.

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Box, Button, Chip, Divider, IconButton, Link, Paper, Stack, Tooltip, Typography } from "@mui/material";
import { Close as CloseIcon, ExpandMore as ExpandMoreIcon } from "@mui/icons-material";
import { Accordion, AccordionDetails, AccordionSummary } from "@mui/material";
import { AssetDescriptionForm } from "../components/forms/asset-description-form";
import type { DFDAsset } from "../models/dfd-asset-types";
import type { DFDConnection, DFDElement } from "../models/dfd-types";
import { a2aRelationName, compareDisplayIds, isContributesTo, isEndangers, isMitigates, type A2ARelationType } from "shared";
import type { AssetGraphEdge, AssetGraphSource } from "./asset-graph-types";
import { HAZARD_PREFIX } from "./build-asset-graph";
import { relationsOfAssetGrouped } from "./asset-graph-query";
import { LinkAttributesForm } from "./asset-graph-link-form";
import type { A2ARelationAttributes } from "shared";

/** Width of the detail card (fits the embedded asset form). */
export const CARD_WIDTH = 440;

export interface AssetGraphInspectorProps {
  readonly source: AssetGraphSource;
  readonly assetId: string | null;
  /** A Hazard Item's card (read-only, FR-V11d); wins over the asset. */
  readonly hazardId?: string | null;
  readonly edge: AssetGraphEdge | null;
  /** Finding reason for an asset link (validateA2ARelations), if any. */
  readonly findingOf?: (relationId: string) => string | undefined;
  readonly typeLabel: (type: string) => string;
  /** Label of a drawn edge (asset link or DFD element → asset). */
  readonly edgeLabel?: (edge: AssetGraphEdge) => string;
  /** Label of a DFD element → asset relation type for an asset group. */
  readonly elementTypeLabel?: (type: string, group?: string) => string;
  readonly groupLabel: (group: string) => string;
  /** Navigate to another asset (select + centre). */
  readonly onGoToAsset: (assetId: string) => void;
  readonly onGoToElement?: (elementId: string) => void;
  readonly onFocus: (assetId: string) => void;
  readonly onShowInTable?: (assetId: string) => void;
  /** "Open in Hazard tab" (G9). */
  readonly onOpenHazard?: (hazardId: string) => void;
  /** Label of an endangers severity (canonical labels, G7). */
  readonly severityLabel?: (severity: string) => string;
  readonly onClose: () => void;
  /** Space on the right covered by the side panel. */
  readonly rightInset?: number;
  /** Edit mode: remove an asset link (FR-E8). */
  readonly onDeleteLink?: (relationId: string) => void;
  /** Edit mode: remove a barrier (mitigates, barrier design step 2). */
  readonly onRemoveBarrier?: (assetId: string, hazardId: string) => void;
  /** Edit mode: delete the asset (the caller confirms, FR-E8). */
  readonly onDeleteAsset?: (assetId: string) => void;
  /**
   * Edit mode: the asset's properties in the card, through the SAME form as
   * the side panel and the description view (D9, no third edit logic).
   */
  readonly assetEditing?: {
    readonly assets: readonly DFDAsset[];
    readonly elements: readonly DFDElement[];
    readonly connections: readonly DFDConnection[];
    readonly onChange: (assetId: string, changes: Partial<DFDAsset>) => void;
  };
  /** Edit mode: change a link's attributes (FR-E6). */
  readonly onUpdateLink?: (relationId: string, attributes: Partial<A2ARelationAttributes>) => void;
  /** Edit mode: relate a DFD element to the asset — opens the picker (FR-E7). */
  readonly onLinkElement?: (assetId: string, anchor: HTMLElement) => void;
  /** Edit mode: edit a DFD element → asset relation in the shared dialog (FR-E7). */
  readonly onEditElementLink?: (elementId: string, assetId: string) => void;
  /** Edit mode: remove one DFD element → asset relation (FR-E7, FR-E8). */
  readonly onRemoveElementLink?: (elementId: string, assetId: string, relationType: string) => void;
  /**
   * The inspected asset or link belongs to an imported component (phase
   * 4a-3, its owner label): a chip says so; the caller leaves out the edit
   * callbacks.
   */
  readonly lockedBy?: string;
}

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <Stack direction="row" spacing={1} sx={{ mb: 0.25 }}>
    <Typography variant="caption" color="text.secondary" sx={{ minWidth: 92 }}>
      {label}
    </Typography>
    <Typography variant="caption" sx={{ wordBreak: "break-word" }}>
      {children}
    </Typography>
  </Stack>
);

export const AssetGraphInspector: React.FC<AssetGraphInspectorProps> = ({
  source,
  assetId,
  hazardId = null,
  edge,
  findingOf,
  typeLabel,
  edgeLabel,
  elementTypeLabel,
  groupLabel,
  onGoToAsset,
  onGoToElement,
  onFocus,
  onShowInTable,
  onOpenHazard,
  severityLabel = (s) => s,
  onClose,
  rightInset = 0,
  onDeleteLink,
  onRemoveBarrier,
  onDeleteAsset,
  onUpdateLink,
  assetEditing,
  onLinkElement,
  onEditElementLink,
  onRemoveElementLink,
  lockedBy,
}) => {
  const { t } = useTranslation();
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const assetById = (id: string) => source.assets.find((a) => a.id === id);
  const hazards = source.hazards;
  const hazardById = (id: string) => hazards?.items.find((h) => h.id === id);
  const name = (id: string) => {
    const a = assetById(id);
    if (a) return `${a.displayId ?? ""} ${a.name ?? ""}`.trim();
    if (id.startsWith(HAZARD_PREFIX)) {
      const h = hazardById(id.slice(HAZARD_PREFIX.length));
      if (h) return [h.externalRef?.trim() || h.id, h.label].filter(Boolean).join(" ");
    }
    const el = source.elements.find((e) => e.id === id);
    return el ? `${el.displayId ?? el.id} ${el.name ?? ""}`.trim() : id.slice(0, 8);
  };

  let body: React.ReactNode = null;
  if (edge && (edge.kind === "contributes_to" || edge.kind === "endangers" || edge.kind === "mitigates")) {
    // A hazard edge: read-only, edited in the Hazard tab (G2) — a barrier
    // (mitigates) can also be removed here in edit mode (barrier design step 2).
    const assetToHazard = edge.kind !== "endangers";
    const hzId = (assetToHazard ? edge.target : edge.source).slice(HAZARD_PREFIX.length);
    const assetEnd = assetToHazard ? edge.source : edge.target;
    const rel = hazards?.relations.find((r) =>
      isContributesTo(r) ? edge.kind === "contributes_to" && r.from === assetEnd && r.to === hzId
        : isMitigates(r) ? edge.kind === "mitigates" && r.from === assetEnd && r.to === hzId
        : edge.kind === "endangers" && r.from === hzId && r.to === assetEnd,
    );
    const role = rel && isMitigates(rel) ? rel.role : undefined;
    body = (
      <Box data-testid="asset-graph-inspector-hazard-edge">
        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
          {edge.kind === "contributes_to"
            ? t("tabs.dfd.assetGraph.hazard.contributesTo", { defaultValue: "Asset contributes to hazard" })
            : edge.kind === "mitigates"
              ? t("tabs.dfd.assetGraph.hazard.mitigates", { defaultValue: "Asset mitigates hazard (barrier)" })
              : t("tabs.dfd.assetGraph.hazard.endangers", { defaultValue: "Hazard endangers protection target" })}
        </Typography>
        <Row label={t("tabs.dfd.assetGraph.inspector.from", { defaultValue: "From" })}>{name(edge.source)}</Row>
        <Row label={t("tabs.dfd.assetGraph.inspector.to", { defaultValue: "To" })}>{name(edge.target)}</Row>
        {edge.relevance && (
          <Row label={t("tabs.dfd.assetGraph.hazard.relevance", { defaultValue: "Relevance" })}>
            {t(`tabs.dfd.assetGraph.hazard.relevanceValue.${edge.relevance}`, { defaultValue: edge.relevance })}
          </Row>
        )}
        {edge.severity && (
          <Row label={t("tabs.dfd.assetGraph.hazard.severity", { defaultValue: "Severity" })}>
            {severityLabel(edge.severity)}
          </Row>
        )}
        {role && (
          <Row label={t("tabs.dfd.assetGraph.hazard.role", { defaultValue: "Role" })}>
            {t(`tabs.dfd.assetGraph.hazard.roleValue.${role}`, { defaultValue: role })}
          </Row>
        )}
        {rel?.rationale && (
          <Row label={t("tabs.dfd.assetGraph.inspector.rationale", { defaultValue: "Rationale" })}>{rel.rationale}</Row>
        )}
        {edge.kind === "mitigates" && onRemoveBarrier && (
          <Button
            size="small"
            color="error"
            onClick={() => onRemoveBarrier(assetEnd, hzId)}
            data-testid="asset-graph-remove-barrier"
          >
            {t("tabs.dfd.assetGraph.barrier.remove", { defaultValue: "Remove barrier" })}
          </Button>
        )}
        {onOpenHazard && hazardById(hzId) && (
          <>
            <Divider sx={{ my: 0.75 }} />
            <Button size="small" onClick={() => onOpenHazard(hzId)} data-testid="asset-graph-open-hazard">
              {t("tabs.dfd.assetGraph.hazard.open", { defaultValue: "Open in Hazard tab" })}
            </Button>
          </>
        )}
      </Box>
    );
  } else if (edge) {
    const elementId = edge.kind === "anchor" ? edge.source.replace(/^el:/, "") : null;
    const rel =
      edge.kind === "a2a" ? source.relations.find((r) => r.id === edge.id) : undefined;
    body = (
      <Box data-testid="asset-graph-inspector-edge">
        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
          {edge.kind === "a2a"
            ? t("tabs.dfd.assetGraph.inspector.link", { defaultValue: "Asset link" })
            : t("tabs.dfd.assetGraph.inspector.elementLink", { defaultValue: "DFD element → asset" })}
        </Typography>
        <Row label={t("tabs.dfd.assetGraph.inspector.from", { defaultValue: "From" })}>
          {name(elementId ?? edge.source)}
        </Row>
        <Row label={t("tabs.dfd.assetGraph.inspector.type", { defaultValue: "Type" })}>
          {edgeLabel ? edgeLabel(edge) : typeLabel(edge.relationType)}{" "}
          <span style={{ opacity: 0.6 }}>({edge.relationType})</span>
        </Row>
        <Row label={t("tabs.dfd.assetGraph.inspector.to", { defaultValue: "To" })}>
          {name(edge.target)}
        </Row>
        {rel && onUpdateLink ? (
          <LinkAttributesForm relation={rel} onSave={onUpdateLink} />
        ) : (
          <>
        {rel?.stepOrder !== undefined && (
          <Row label={t("tabs.dfd.assetGraph.inspector.stepOrder", { defaultValue: "Step" })}>{rel.stepOrder}</Row>
        )}
        {rel?.rationale && (
          <Row label={t("tabs.dfd.assetGraph.inspector.rationale", { defaultValue: "Rationale" })}>{rel.rationale}</Row>
        )}
        {rel?.degradationMode !== undefined && (
          <Row label={t("tabs.dfd.assetGraph.inspector.degradation", { defaultValue: "Degraded mode" })}>
            {rel.degradationMode
              ? rel.degradationDescription || t("common.yes", { defaultValue: "yes" })
              : t("common.no", { defaultValue: "no" })}
          </Row>
        )}
        {rel?.notes && (
          <Row label={t("tabs.dfd.assetGraph.inspector.notes", { defaultValue: "Notes" })}>{rel.notes}</Row>
        )}
          </>
        )}
        {edge.kind === "a2a" && findingOf?.(edge.id) && (
          <Typography variant="caption" sx={{ display: "block", color: "warning.dark", mb: 0.5 }} data-testid="asset-graph-inspector-finding">
            {"⚠ "}
            {t(`tabs.dfd.assetGraph.finding.${findingOf(edge.id)}`, {
              defaultValue: "This link is not allowed for these groups (e.g. after a group change).",
            })}
          </Typography>
        )}
        {elementId && onEditElementLink && onRemoveElementLink && (
          <>
            <Divider sx={{ my: 0.75 }} />
            <Stack direction="row" spacing={1}>
              <Button size="small" onClick={() => onEditElementLink(elementId, edge.target)} data-testid="asset-graph-edit-element-link">
                {t("tabs.dfd.assetGraph.elementLink.edit", { defaultValue: "Edit relation" })}
              </Button>
              <Button
                size="small"
                color="error"
                onClick={() => onRemoveElementLink(elementId, edge.target, edge.relationType)}
                data-testid="asset-graph-remove-element-link"
              >
                {t("tabs.dfd.assetGraph.elementLink.remove", { defaultValue: "Remove relation" })}
              </Button>
            </Stack>
          </>
        )}
        {onDeleteLink && edge.kind === "a2a" && (
          <>
            <Divider sx={{ my: 0.75 }} />
            <Button size="small" color="error" onClick={() => onDeleteLink(edge.id)} data-testid="asset-graph-delete-link">
              {t("tabs.dfd.assetGraph.inspector.deleteLink", { defaultValue: "Delete link" })}
            </Button>
          </>
        )}
      </Box>
    );
  } else if (hazardId && hazardById(hazardId)) {
    const h = hazardById(hazardId)!;
    const relations = hazards?.relations ?? [];
    const assetItem = (id: string) => {
      const a = assetById(id);
      return { id, displayId: a?.displayId ?? "", label: a ? name(id) : id.slice(0, 8), exists: !!a };
    };
    const byDisplay = (a: { displayId: string }, b: { displayId: string }) => compareDisplayIds(a.displayId, b.displayId);
    const causes = relations
      .filter(isContributesTo)
      .filter((r) => r.to === h.id)
      .map((r) => ({ ...assetItem(r.from), relevance: r.relevance }))
      .sort(byDisplay);
    const targets = relations
      .filter(isEndangers)
      .filter((r) => r.from === h.id)
      .map((r) => ({ ...assetItem(r.to), severity: r.impact.severity }))
      .sort(byDisplay);
    const assetLink = (item: { id: string; label: string; exists: boolean }, suffix: string) =>
      item.exists ? (
        <Link
          key={item.id}
          component="button"
          variant="caption"
          underline="hover"
          sx={{ display: "block", textAlign: "left" }}
          onClick={() => onGoToAsset(item.id)}
        >
          {item.label}
          {suffix}
        </Link>
      ) : (
        <Typography key={item.id} variant="caption" color="text.secondary" sx={{ display: "block" }}>
          {item.label}
          {suffix}
        </Typography>
      );
    const relevance = (r: string) =>
      t(`tabs.dfd.assetGraph.hazard.relevanceValue.${r}`, { defaultValue: r });
    body = (
      <Box data-testid="asset-graph-inspector-hazard">
        <Typography variant="subtitle2">{[h.externalRef?.trim() || h.id, h.label].filter(Boolean).join(" ")}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
          {t("tabs.dfd.assetGraph.hazard.readOnly", { defaultValue: "Hazard — read-only, edited in the Hazard tab" })}
        </Typography>
        {h.description && (
          <Row label={t("tabs.hazards.dialog.description", { defaultValue: "Description" })}>{h.description}</Row>
        )}
        {h.hazardType && (
          <Row label={t("tabs.hazards.dialog.type", { defaultValue: "Category" })}>
            {t(`tabs.hazards.category.${h.hazardType}`, { defaultValue: h.hazardType })}
          </Row>
        )}
        {h.systemRelevance && (
          <Row label={t("tabs.dfd.assetGraph.hazard.systemRelevance", { defaultValue: "System relevance" })}>
            {t(`tabs.hazards.review.${h.systemRelevance === "in_scope" ? "inScope" : h.systemRelevance === "out_of_scope" ? "outScope" : "unknown"}`, {
              defaultValue: h.systemRelevance,
            })}
            {h.systemRelevanceNote ? ` — ${h.systemRelevanceNote}` : ""}
          </Row>
        )}
        {causes.length === 0 && targets.length === 0 && (
          <Typography variant="caption" sx={{ display: "block", color: "warning.dark", my: 0.5 }} data-testid="asset-graph-inspector-not-linked">
            {"⚠ "}
            {t("tabs.dfd.assetGraph.hazard.notLinked", {
              defaultValue: "Not linked — no cause and no protection target. Link them in the Hazard tab.",
            })}
          </Typography>
        )}
        {causes.length > 0 && (
          <Box sx={{ mt: 0.75 }}>
            <Typography variant="caption" sx={{ fontWeight: 600, display: "block" }}>
              {t("tabs.hazards.dialog.causes", { defaultValue: "Causes" })}
            </Typography>
            {causes.map((c) => assetLink(c, ` · ${relevance(c.relevance)}`))}
          </Box>
        )}
        {targets.length > 0 && (
          <Box sx={{ mt: 0.75 }}>
            <Typography variant="caption" sx={{ fontWeight: 600, display: "block" }}>
              {t("tabs.hazards.dialog.targets", { defaultValue: "Protection targets" })}
            </Typography>
            {targets.map((x) => assetLink(x, ` · ${severityLabel(x.severity)}`))}
          </Box>
        )}
        <Divider sx={{ my: 0.75 }} />
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button size="small" onClick={() => onFocus(HAZARD_PREFIX + h.id)} data-testid="asset-graph-focus-hazard">
            {t("tabs.dfd.assetGraph.inspector.focus", { defaultValue: "Focus" })}
          </Button>
          {onOpenHazard && (
            <Button size="small" onClick={() => onOpenHazard(h.id)} data-testid="asset-graph-open-hazard">
              {t("tabs.dfd.assetGraph.hazard.open", { defaultValue: "Open in Hazard tab" })}
            </Button>
          )}
        </Stack>
      </Box>
    );
  } else if (assetId) {
    const asset = assetById(assetId);
    if (!asset) return null;
    const groups = relationsOfAssetGrouped(source, assetId, (type) =>
      a2aRelationName(type as A2ARelationType, "in").replace(/_/g, " "),
    );
    body = (
      <Box data-testid="asset-graph-inspector-asset">
        <Typography variant="subtitle2">{name(assetId)}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
          {groupLabel(String(asset.assetGroup))}
        </Typography>
        {groups.length === 0 && (
          <Typography variant="caption" color="text.secondary">
            {t("tabs.dfd.assetGraph.inspector.noRelations", { defaultValue: "No relations." })}
          </Typography>
        )}
        {groups.map((g) => (
          <Box key={`${g.direction}:${g.relationType}`} sx={{ mb: 0.75 }}>
            <Typography variant="caption" sx={{ fontWeight: 600, display: "block" }}>
              {g.direction === "out"
                ? typeLabel(g.relationType)
                : g.direction === "element" && elementTypeLabel
                  ? elementTypeLabel(g.relationType, String(asset.assetGroup))
                  : g.label}
              {g.direction === "element"
                ? ` · ${t("tabs.dfd.assetGraph.anchors", { defaultValue: "DFD elements" })}`
                : ""}
            </Typography>
            {g.items.map((item) => (
              <Link
                key={`${item.id}:${item.relationId ?? ""}`}
                component="button"
                variant="caption"
                underline="hover"
                sx={{ display: "block", textAlign: "left" }}
                onClick={() =>
                  g.direction === "element" ? onGoToElement?.(item.id) : onGoToAsset(item.id)
                }
              >
                {item.stepOrder !== undefined ? `[${item.stepOrder}] ` : ""}
                {`${item.displayId} ${item.name}`.trim()}
              </Link>
            ))}
          </Box>
        ))}
        {assetEditing && (() => {
          const formAsset = assetEditing.assets.find((a) => a.id === assetId);
          if (!formAsset) return null;
          return (
            <Accordion
              disableGutters
              elevation={0}
              expanded={propertiesOpen}
              onChange={(_, open) => setPropertiesOpen(open)}
              sx={{ border: 1, borderColor: "divider", "&:before": { display: "none" }, mt: 0.5 }}
              data-testid="asset-graph-properties"
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ minHeight: 36, "& .MuiAccordionSummary-content": { my: 0.5 } }}>
                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                  {t("tabs.dfd.assetGraph.inspector.properties", { defaultValue: "Properties" })}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ p: 0 }}>
                {propertiesOpen && (
                  <AssetDescriptionForm
                    key={formAsset.id}
                    asset={formAsset}
                    allAssets={assetEditing.assets as DFDAsset[]}
                    elements={assetEditing.elements as DFDElement[]}
                    connections={assetEditing.connections as DFDConnection[]}
                    onChange={(changes) => assetEditing.onChange(formAsset.id, changes)}
                  />
                )}
              </AccordionDetails>
            </Accordion>
          );
        })()}
        <Divider sx={{ my: 0.75 }} />
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button size="small" onClick={() => onFocus(assetId)}>
            {t("tabs.dfd.assetGraph.inspector.focus", { defaultValue: "Focus" })}
          </Button>
          {onShowInTable && (
            <Button size="small" onClick={() => onShowInTable(assetId)}>
              {t("tabs.dfd.assetGraph.inspector.showInTable", { defaultValue: "Show in table" })}
            </Button>
          )}
          {onLinkElement && (
            <Button size="small" onClick={(e) => onLinkElement(assetId, e.currentTarget)} data-testid="asset-graph-link-element">
              {t("tabs.dfd.assetGraph.elementLink.add", { defaultValue: "Link to element" })}
            </Button>
          )}
          {onDeleteAsset && (
            <Button size="small" color="error" onClick={() => onDeleteAsset(assetId)} data-testid="asset-graph-delete-asset">
              {t("tabs.dfd.assetGraph.inspector.deleteAsset", { defaultValue: "Delete asset" })}
            </Button>
          )}
        </Stack>
      </Box>
    );
  }
  if (!body) return null;

  return (
    <Paper
      elevation={3}
      data-testid="asset-graph-inspector"
      sx={{ position: "absolute", top: 12, right: rightInset + 12,
        // One width for every card and state: it does not jump when the
        // properties open or another node is picked.
        width: CARD_WIDTH, maxHeight: "calc(100% - 24px)", overflow: "auto", p: 1.5, zIndex: 1 }}
    >
      <IconButton size="small" onClick={onClose} sx={{ position: "absolute", top: 4, right: 4 }}>
        <CloseIcon fontSize="small" />
      </IconButton>
      {lockedBy && (
        <Tooltip
          title={t("tabs.dfd.assetGraph.locked.tooltip", {
            owner: lockedBy,
            defaultValue: "Belongs to {{owner}}: read-only here, changed in the component's TARA. Impact and further security goals are rated in the Assets tab.",
          })}
        >
          <Chip
            size="small"
            variant="outlined"
            data-testid="asset-graph-locked"
            label={t("tabs.dfd.assetGraph.locked.label", { prefix: lockedBy.split(" · ")[0], defaultValue: "Component {{prefix}}" })}
            sx={{ mb: 0.75, height: 20, fontSize: "0.72rem", borderStyle: "dashed" }}
          />
        </Tooltip>
      )}
      {body}
    </Paper>
  );
};
