// ==================== SHOWN THREAT TEXTS (app layer) ====================
// 0.22 item 5b (threat-text-language.md §6): the function behind
// ThreatTextDisplayContext — built from the project's threats and the UI
// language, so Threats and Risks show a catalogue text in the UI language
// while the file keeps it in the project language. A risk finds its threat by
// threatId; its copy is translated only while it equals the threat's text (an
// out-of-sync copy is shown as stored, the risk sync shows it).
// Cached per threat and field until the threats or the language change.

import { useMemo } from "react";
import type { ShowThreatText, ThreatTextField } from "shared";
import type { Threat, ThreatData, ThreatTextLanguage } from "features/threats/models/threat-types";
import { displayCatalogueText } from "features/threats";

export const threatTextLanguageOfUi = (language: string | undefined): ThreatTextLanguage =>
  (language ?? "").toLowerCase().startsWith("de") ? "de" : "en";

/** The show function for the threats and the UI language (pure — tested without React). */
export function showThreatTextFor(threats: ThreatData | null | undefined, lang: ThreatTextLanguage): ShowThreatText {
  const byId = new Map<string, Threat>();
  for (const table of [...(threats?.perElementTables ?? []), ...(threats?.perInteractionTables ?? [])])
    for (const t of table.threats ?? []) byId.set(t.id, t);
  const cache = new Map<string, string>();
  return (threatId: string | undefined, field: ThreatTextField, stored: string | undefined | null) => {
    const text = stored ?? "";
    if (!threatId || !text) return text;
    const threat = byId.get(threatId);
    if (!threat || (threat[field] ?? "") !== text) return text;
    const key = `${threatId}|${field}`;
    let shown = cache.get(key);
    if (shown === undefined) {
      shown = displayCatalogueText(threat, field, lang);
      cache.set(key, shown);
    }
    return shown;
  };
}

export function useShowThreatText(threats: ThreatData | null | undefined, uiLanguage: string | undefined): ShowThreatText {
  const lang = threatTextLanguageOfUi(uiLanguage);
  return useMemo(() => showThreatTextFor(threats, lang), [threats, lang]);
}
