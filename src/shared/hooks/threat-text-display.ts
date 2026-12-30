// shared/hooks/threat-text-display.ts
//
// 0.22 item 5b (threat-text-language.md §6): a catalogue threat text the
// analyst did not customise is SHOWN in the UI language; the file keeps it
// in the project language. Threats and Risks show these texts, and features
// must not import each other — the app layer provides the function, built
// from the project's threats and the UI language. Without a provider the
// stored text is shown.
//
// Display only: what a dialog saves, a ticket, the audit trail and the
// search index of the file keep the stored text.

import { createContext, useContext } from "react";

export type ThreatTextField = "threatDescription" | "attackDescription" | "causeDescription";

/**
 * The text to show for a threat's field — `threatId` the threat's id (for a
 * risk: its threatId), `stored` the text the object holds (a risk's copy).
 * The stored text when it is not the threat's catalogue text.
 */
export type ShowThreatText = (threatId: string | undefined, field: ThreatTextField, stored: string | undefined | null) => string;

export const storedThreatText: ShowThreatText = (_id, _field, stored) => stored ?? "";

export const ThreatTextDisplayContext = createContext<ShowThreatText>(storedThreatText);

export const useThreatTextDisplay = (): ShowThreatText => useContext(ThreatTextDisplayContext);

/**
 * The further gap causes of a threat (0.22 item 6, D1 of
 * update-key-credential-coverage.md) as cause texts — for the risk dialog,
 * which knows its threat only by id: "shown" (default) in the UI language,
 * "stored" in the project language, the language of the stored texts — for
 * what keeps them, a ticket (review of 46abd2bc). Built by the app from the
 * project's threats; without a provider: none.
 */
export type ShowFurtherCauses = (threatId: string | undefined, as?: "shown" | "stored") => string[];

export const noFurtherCauses: ShowFurtherCauses = () => [];

export const FurtherCausesContext = createContext<ShowFurtherCauses>(noFurtherCauses);

export const useFurtherCauses = (): ShowFurtherCauses => useContext(FurtherCausesContext);
