// ==================== PROPOSAL LINES ====================
// The mitigation / verification cell of a threat in the report, shared by
// every format and the CLI report (they use the same generators).
//
// Dismissal design §4, step 6 (FR-D7, changed by the user 2026-12-23): a
// proposal marked "Not applicable" on the threat is no part of the treatment
// and is left out of the report — the report is about the threats, a list of
// unsuitable catalogue measures would only make it longer. The dismissal and
// its reason stay in the project file, the threat dialog and the audit trail.

export interface ReportProposal {
  readonly text: string;
  readonly notes?: string;
  readonly isCustom: boolean;
  readonly dismissed?: { readonly reason: string };
}

/** The proposals of the treatment; dismissed ones are left out. */
export function proposalLines(proposals: readonly ReportProposal[]): string[] {
  const label = (p: ReportProposal) => (p.isCustom ? `[custom] ${p.notes ?? ""}` : p.text);
  return proposals.filter((p) => !p.dismissed).map(label).filter(Boolean);
}
