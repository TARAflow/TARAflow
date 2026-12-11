// ==================== USE RISK REGISTER FOLLOW ====================
// 0.21 item 40: after a change of the threats, the DFD, the assets, the
// hazards, the attack trees, the imported components or the tags, the risk
// register is synced like with the Risks tab's sync button — so the change
// and the risks it adds, removes or re-rates reach the file in one save.
//
// - Never at opening or switching a project: the first values seen for a
//   project id are the baseline, not a change.
// - Only with a register (risks exist); without one the Risks tab creates it.
// - Deferred while `suspended` (the Risks tab is open: it keeps its own
//   working copy and sync button); runs when the tab is left.
// - Writes only when the sync changes something (identity check in the sync).

import { useEffect, useRef, useState } from "react";
import type { RiskData, RiskUpdateResult } from "features/risks";
import {
  followRiskRegister,
  riskSourcesChanged,
  type RiskFollowInput,
  type RiskFollowSources,
} from "app/utils/risk-register-follow";

export interface UseRiskRegisterFollowOptions {
  projectId: string | undefined;
  sources: RiskFollowSources;
  /** The register of the rendered project. */
  risks: RiskData | null | undefined;
  /** Built lazily: only when a follow is due; `null` without a project. */
  input: () => RiskFollowInput | null;
  suspended: boolean;
  onFollow: (update: RiskUpdateResult) => void;
}

export function useRiskRegisterFollow({
  projectId,
  sources,
  risks,
  input,
  suspended,
  onFollow,
}: UseRiskRegisterFollowOptions): void {
  const seen = useRef<{ projectId: string; sources: RiskFollowSources } | null>(null);
  const pending = useRef(false);
  const wasSuspended = useRef(suspended);
  // Re-render once after the Risks tab was left: its flush-on-unmount saves
  // a working copy still inside the debounce window, and the follow must run
  // on that register, not on the one rendered with the tab still open.
  const [, setRetry] = useState(0);

  // No dependency list: compares the sources itself on every render (cheap
  // identity checks); the sync runs only when a follow is due.
  useEffect(() => {
    const justResumed = wasSuspended.current && !suspended;
    wasSuspended.current = suspended;
    if (!projectId) {
      seen.current = null;
      pending.current = false;
      return;
    }
    const prev = seen.current;
    seen.current = { projectId, sources };
    if (!prev || prev.projectId !== projectId) {
      pending.current = false;
      return;
    }
    if (riskSourcesChanged(prev.sources, sources)) pending.current = true;
    if (!pending.current || suspended) return;
    if (justResumed) {
      const timer = setTimeout(() => setRetry((n) => n + 1), 0);
      return () => clearTimeout(timer);
    }
    pending.current = false;
    const followInput = input();
    const next = followInput ? followRiskRegister(risks, followInput) : null;
    if (next) onFollow(next);
  });
}
