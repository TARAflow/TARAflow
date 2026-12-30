// ==================== SHOWN THREAT TEXTS (app layer) ====================
// 0.22 item 5b (threat-text-language.md §6): the function behind
// ThreatTextDisplayContext — built from the project's threats and the UI
// language, so Threats and Risks show a catalogue text in the UI language
// while the file keeps it in the project language. A risk finds its threat by
// threatId; its copy is translated only while it equals the threat's text (an
// out-of-sync copy is shown as stored, the risk sync shows it).
// Cached per threat and field until the threats or the language change.
// The pure part lives in app/services/shown-threat-texts.ts (also the report's).

import { useMemo } from "react";
import type { ShowFurtherCauses, ShowThreatText } from "shared";
import type { ThreatData, ThreatTextLanguage } from "features/threats/models/threat-types";
import { furtherCausesFor, showThreatTextFor, threatTextLanguageOfUi } from "../services/shown-threat-texts";

export function useShowThreatText(threats: ThreatData | null | undefined, uiLanguage: string | undefined): ShowThreatText {
  const lang = threatTextLanguageOfUi(uiLanguage);
  return useMemo(() => showThreatTextFor(threats, lang), [threats, lang]);
}

/**
 * The further causes (0.22 item 6, D1) in the UI language — for the risk
 * dialog — and in the project language for a ticket ("stored").
 */
export function useShowFurtherCauses(
  threats: ThreatData | null | undefined,
  uiLanguage: string | undefined,
  projectLanguage: ThreatTextLanguage | undefined,
): ShowFurtherCauses {
  const lang = threatTextLanguageOfUi(uiLanguage);
  const stored = projectLanguage ?? lang;
  return useMemo(() => furtherCausesFor(threats, lang, stored), [threats, lang, stored]);
}
