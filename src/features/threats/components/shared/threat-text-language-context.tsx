// features/threats/components/shared/threat-text-language-context.tsx
//
// The language the project's threat texts are stored in (0.22 item 5a,
// threat-text-language.md §4), for the dialogs that write threat text
// ("Create threat") without threading it through the tables. Provided by the
// Threats tab from project.info.language; absent = the UI language.

import React, { createContext, useContext } from "react";
import type { ThreatTextLanguage } from "../../models/threat-types";
import { uiThreatTextLanguage } from "../../services/threat-catalog-service";

const ThreatTextLanguageContext = createContext<ThreatTextLanguage | undefined>(undefined);

export const ThreatTextLanguageProvider: React.FC<{ value: ThreatTextLanguage | undefined; children: React.ReactNode }> = ({
  value,
  children,
}) => <ThreatTextLanguageContext.Provider value={value}>{children}</ThreatTextLanguageContext.Provider>;

/** The project language of the threat texts; the UI language while the project has none. */
export function useThreatTextLanguage(): ThreatTextLanguage {
  return useContext(ThreatTextLanguageContext) ?? uiThreatTextLanguage();
}
