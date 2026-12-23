// ==================== DISMISSED PROPOSALS ====================
// doc/design/Open/Threat/proposed-mitigation-dismissal-design.md §3 (D-M1 …
// D-M7): the analyst marks a catalogue proposal of a threat as not
// applicable, with a reason. The data model only — the dialogs (step 3, 4)
// call these helpers.
//
//   D-M3  only catalogue proposals: an entry with a catalogue id that is no
//         project mitigation (M-C-nnn). Custom entries and project
//         mitigations are the analyst's own — removed, never dismissed.
//   D-M4  the generator never sets the marker (nothing here is called by it).
//   D-M6  restore removes the field; nothing else changes.
//   D-M7  absent = not dismissed; never written as false / null.
//   D3    editing the reason = dismissing again: new reason, new `at`.

import type { DismissedMarker } from "shared";
import type { MitigationDraft, VerificationDraft } from "../models/threat-types";
import { isProjectMitigationId } from "./project-mitigations";

type Draft = MitigationDraft | VerificationDraft;

/** Whether the proposal may carry a dismissed marker (D-M3). */
export function canDismiss(draft: Pick<Draft, "id">): boolean {
  return !!draft.id && !isProjectMitigationId(draft.id);
}

/**
 * The proposal marked not applicable (or its reason edited, D3). Throws for
 * an entry that cannot be dismissed or an empty reason — the dialog offers
 * the action only where it is allowed and requires the reason.
 */
export function dismissProposal<T extends Draft>(draft: T, reason: string, at: string): T {
  if (!canDismiss(draft)) throw new Error(`proposal ${draft.id ?? "(custom)"} cannot be dismissed (catalogue entries only)`);
  const text = reason.trim();
  if (!text) throw new Error("a dismissed proposal needs a reason");
  const marker: DismissedMarker = { reason: text, at };
  return { ...draft, dismissed: marker };
}

/** The proposal without its marker (D-M6); the same object when it has none. */
export function restoreProposal<T extends Draft>(draft: T): T {
  if (!("dismissed" in draft)) return draft;
  const { dismissed: _dismissed, ...rest } = draft;
  return rest as T;
}

/** The entry as it may be kept: a marker on a custom entry or a project mitigation is dropped (D-M3). */
export function withValidDismissal<T extends Draft>(draft: T): T {
  return "dismissed" in draft && (!canDismiss(draft) || !draft.dismissed?.reason?.trim()) ? restoreProposal(draft) : draft;
}
