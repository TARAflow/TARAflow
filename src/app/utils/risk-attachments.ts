/**
 * Risk work per threat id, for the Threats tab: it warns before an action
 * would drop a threat that carries a risk assessment, and the threat dialog
 * does not offer "not applicable" for a measure the risk has selected
 * (manual test 0.21, B4). App layer: the threats feature never imports risks.
 */
import { formatRiskLabel } from "shared";
import type { Risk } from "features/risks";
import type { ThreatRiskAttachment } from "features/threats";

export function buildRiskAttachments(
  risks: readonly Risk[] | null | undefined,
): Record<string, ThreatRiskAttachment> {
  const out: Record<string, ThreatRiskAttachment> = {};
  for (const r of risks ?? []) {
    const selected: NonNullable<ThreatRiskAttachment["selectedMitigations"]> = {};
    // Custom entries (no catalogue id) cannot match a proposal.
    for (const m of r.selectedMitigations ?? []) {
      if (m.id) selected[m.id] = { status: m.status, ...(m.ticketId ? { ticketId: m.ticketId } : {}) };
    }
    out[r.threatId] = {
      mitigationCount: r.selectedMitigations?.length ?? 0,
      riskLabel: formatRiskLabel(r),
      selectedMitigations: selected,
    };
  }
  return out;
}
