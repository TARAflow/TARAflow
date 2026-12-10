// ==================== PROPOSAL LINES ====================
// The mitigation / verification cell of a threat in the report, shared by
// every format and the CLI report (they use the same generators).
//
// Dismissal design §4, step 6 (FR-D7): a proposal marked "Not applicable"
// on the threat is no part of the treatment — it leaves the list and is
// written below it as "Not applicable: <measure> — <reason>", so a reviewer
// sees why a catalogue measure is missing (IEC 62443-4-1 traceability).

type TranslateFn = (key: string, defaultValue?: string) => string;

export interface ReportProposal {
  readonly text: string;
  readonly notes?: string;
  readonly isCustom: boolean;
  readonly dismissed?: { readonly reason: string };
}

export interface ProposalLines {
  /** The proposals of the treatment, as before. */
  readonly active: string[];
  /** One "Not applicable: …" line per dismissed proposal. */
  readonly notApplicable: string[];
}

export function proposalLines(proposals: readonly ReportProposal[], t: TranslateFn): ProposalLines {
  const label = (p: ReportProposal) => (p.isCustom ? `[custom] ${p.notes ?? ""}` : p.text);
  const template = t("tabs.doc.notApplicable", "Not applicable: {{measure}} — {{reason}}");
  return {
    active: proposals.filter((p) => !p.dismissed).map(label).filter(Boolean),
    notApplicable: proposals
      .filter((p) => p.dismissed)
      // function replacements: a "$" in a reason is text, not a pattern
      .map((p) => template.replace("{{measure}}", () => label(p)).replace("{{reason}}", () => p.dismissed!.reason)),
  };
}
