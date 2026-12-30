// The root cause of the risk's threat — amber, read-only — shown on the
// "before" and the "after" tab. 0.22 item 6 (D1 of
// update-key-credential-coverage.md): with the further gap causes the threat
// carries, in the UI language (FurtherCausesContext, provided by the app).
import React from "react";
import { Box, Typography } from "@mui/material";
import { useFurtherCauses, useThreatTextDisplay } from "shared/hooks/threat-text-display";

export const RiskCauseBox: React.FC<{
  threatId: string;
  cause: string | undefined;
  t: (key: string, options?: Record<string, unknown>) => string;
}> = ({ threatId, cause, t }) => {
  const show = useThreatTextDisplay();
  const furtherCauses = useFurtherCauses()(threatId);
  if (!cause && furtherCauses.length === 0) return null;
  return (
    <Box
      sx={{
        p: 1.5,
        bgcolor: "#fef3c7",
        borderRadius: 1,
        border: "1px solid #fcd34d",
      }}
    >
      <Typography variant="caption" color="text.secondary" fontWeight="medium" display="block" mb={0.5}>
        {t("tabs.risks.dialog.cause", { defaultValue: "Root Cause" })}
      </Typography>
      {cause && <Typography variant="body2">{show(threatId, "causeDescription", cause)}</Typography>}
      {furtherCauses.length > 0 && (
        <Box data-testid="risk-further-causes" sx={{ mt: cause ? 1 : 0 }}>
          <Typography variant="caption" color="text.secondary" fontWeight="medium" display="block">
            {t("tabs.risks.dialog.furtherCauses", { defaultValue: "Further causes" })}
          </Typography>
          {furtherCauses.map((text) => (
            <Typography key={text} variant="body2">
              • {text}
            </Typography>
          ))}
        </Box>
      )}
    </Box>
  );
};
