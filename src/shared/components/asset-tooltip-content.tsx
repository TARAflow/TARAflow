// ==================== ASSET TOOLTIP CONTENT ====================
// What an asset chip in the threat and risk dialogs stands for: id and name,
// group, description, impact, safety severity and the security goals with
// their level (manual test F11, 2026-12-23 — the chips showed the name only).

import React from "react";
import { Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { AssetReference } from "../models/asset-reference-types";
import { ASSET_GROUP_CONFIG } from "../models/asset-color-constants";
import { formatAssetLabel } from "../utils/asset-label";

const MAX_DESCRIPTION = 300;

export const AssetTooltipContent: React.FC<{ asset: AssetReference }> = ({ asset }) => {
  const { t, i18n } = useTranslation();
  const group = ASSET_GROUP_CONFIG[asset.assetGroup as keyof typeof ASSET_GROUP_CONFIG];
  const groupLabel = group ? (i18n.language === "de" ? group.labelDE : group.label) : asset.assetGroup;
  const description = asset.description?.trim();
  const goals = (asset.securityGoals ?? []).filter((g) => g.level !== "none");
  const row = (label: string, value: string, testId: string) => (
    <Typography variant="caption" component="div" data-testid={testId}>
      <strong>{label}:</strong> {value}
    </Typography>
  );
  return (
    <Box sx={{ maxWidth: 360 }} data-testid="asset-tooltip">
      <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>
        {formatAssetLabel(asset)}
      </Typography>
      {row(t("assetTooltip.group", { defaultValue: "Group" }), groupLabel, "asset-tooltip-group")}
      {description && (
        <Typography variant="caption" component="div" sx={{ my: 0.5, whiteSpace: "pre-line" }} data-testid="asset-tooltip-description">
          {description.length > MAX_DESCRIPTION ? `${description.slice(0, MAX_DESCRIPTION)}…` : description}
        </Typography>
      )}
      {asset.aggregatedImpact &&
        row(t("assetTooltip.impact", { defaultValue: "Impact" }), asset.aggregatedImpact, "asset-tooltip-impact")}
      {asset.physicalImpact &&
        row(
          t("assetTooltip.safety", { defaultValue: "Safety" }),
          t(`safetySeverity.${asset.physicalImpact}`, { defaultValue: asset.physicalImpact }),
          "asset-tooltip-safety",
        )}
      {goals.length > 0 &&
        row(
          t("assetTooltip.securityGoals", { defaultValue: "Security goals" }),
          goals
            .map(
              (g) =>
                `${t(`securityGoal.${g.type}.name`, { defaultValue: g.type })} (${t(`tabs.assets.cianaaa.level.${g.level}`, { defaultValue: g.level })})`,
            )
            .join(", "),
          "asset-tooltip-goals",
        )}
    </Box>
  );
};
