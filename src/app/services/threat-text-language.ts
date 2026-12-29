// ==================== THREAT TEXT LANGUAGE (app layer) ====================
// 0.22 item 5a (threat-text-language.md §2, §3): a project without a language
// takes the UI language with its first generation — the generators wrote the
// texts in it (threatTextLanguageOf). Only once threats with a template
// reference exist: an old project's texts are decided by the conversion on
// open (step 4), never by a default.

import type { ThreatData } from "features/threats/models/threat-types";
import { uiThreatTextLanguage } from "features/threats/services/threat-catalog-service";
import type { Project } from "../models/project-types";

const hasTemplateRef = (threats: ThreatData | null | undefined): boolean =>
  [...(threats?.perElementTables ?? []), ...(threats?.perInteractionTables ?? [])].some((table) =>
    (table.threats ?? []).some((t) => !!t.templateRef),
  );

/** The info with the language set, when the update brings the first generated threats; else undefined. */
export function infoWithFirstThreatLanguage(current: Project, threats: ThreatData | null | undefined): Project["info"] | undefined {
  if (current.info?.language || !hasTemplateRef(threats)) return undefined;
  return { ...current.info, language: uiThreatTextLanguage() };
}
