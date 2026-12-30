// ==================== SHOWN THREAT TEXTS (app layer) ====================
// 0.22 item 5b (threat-text-language.md §6): a catalogue text is stored in the
// project language and shown in a reader's language — the UI language in the
// app (ThreatTextDisplayContext, use-show-threat-text.ts), the report language
// in a document (doc-transform.ts). A risk finds its threat by threatId; its
// copy is translated only while it equals the threat's text (an out-of-sync
// copy is shown as stored, the risk sync shows it). Display only: the project
// is never changed.

import type { ShowFurtherCauses, ShowThreatText, ThreatTextField } from "shared";
import type { Threat, ThreatData, ThreatTextLanguage } from "features/threats/models/threat-types";
import { displayCatalogueText, furtherCauseTexts } from "features/threats";
import type { Project } from "../models/project-types";

export const threatTextLanguageOfUi = (language: string | undefined): ThreatTextLanguage =>
  (language ?? "").toLowerCase().startsWith("de") ? "de" : "en";

const THREAT_TEXT_FIELDS: readonly ThreatTextField[] = ["threatDescription", "attackDescription", "causeDescription"];

/** The show function for the threats and a language (cached per threat and field). */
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

/**
 * The further causes of each threat (0.22 item 6, D1) as cause texts, by
 * threat id: shown in `lang`, stored in `storedLang` (the project language).
 */
export function furtherCausesFor(
  threats: ThreatData | null | undefined,
  lang: ThreatTextLanguage,
  storedLang: ThreatTextLanguage = lang,
): ShowFurtherCauses {
  const withCauses = new Map<string, Threat>();
  for (const table of [...(threats?.perElementTables ?? []), ...(threats?.perInteractionTables ?? [])])
    for (const t of table.threats ?? []) if (t.furtherCauses?.length) withCauses.set(t.id, t);
  const cache = new Map<string, string[]>();
  return (threatId, as = "shown") => {
    const threat = threatId ? withCauses.get(threatId) : undefined;
    if (!threat) return [];
    const language = as === "stored" ? storedLang : lang;
    const key = `${language}|${threatId}`;
    if (!cache.has(key)) cache.set(key, furtherCauseTexts(threat, language));
    return cache.get(key)!;
  };
}

/** The record with its texts as shown — the same object when nothing changes. */
function shownRecord<T extends { threatDescription?: string; attackDescription?: string; causeDescription?: string }>(
  record: T,
  threatId: string | undefined,
  show: ShowThreatText,
): T {
  let out: T = record;
  for (const field of THREAT_TEXT_FIELDS) {
    const stored = record[field];
    if (!stored) continue;
    const shown = show(threatId, field, stored);
    if (shown !== stored) out = { ...out, [field]: shown };
  }
  return out;
}

/**
 * Threats and risk copies with their catalogue texts in `lang` — for the
 * report (item 5b: the document is written in its own language, whatever the
 * project language). Unchanged parts keep their identity.
 */
export function threatTextsIn(
  project: Pick<Project, "threats" | "risks">,
  lang: ThreatTextLanguage,
): Pick<Project, "threats" | "risks"> {
  const show = showThreatTextFor(project.threats, lang);
  const tables = <T extends { threats: Threat[] }>(list: T[] | undefined): T[] | undefined => {
    if (!list) return list;
    let changed = false;
    const next = list.map((table) => {
      const threats = (table.threats ?? []).map((t) => shownRecord(t, t.id, show));
      if (threats.every((t, i) => t === table.threats[i])) return table;
      changed = true;
      return { ...table, threats };
    });
    return changed ? next : list;
  };
  const threats = project.threats;
  const perElementTables = tables(threats?.perElementTables);
  const perInteractionTables = tables(threats?.perInteractionTables);
  const shownThreats =
    threats && (perElementTables !== threats.perElementTables || perInteractionTables !== threats.perInteractionTables)
      ? { ...threats, perElementTables: perElementTables ?? [], perInteractionTables: perInteractionTables ?? [] }
      : threats;
  const risks = project.risks;
  const riskList = risks?.risks?.map((r) => shownRecord(r, r.threatId, show));
  const shownRisks =
    risks && riskList && riskList.some((r, i) => r !== risks.risks[i]) ? { ...risks, risks: riskList } : risks;
  return { threats: shownThreats, risks: shownRisks };
}

/**
 * The project language switched in the settings (item 5b): the catalogue
 * texts the analyst did not write are rewritten into `to` — per field, as the
 * display decides it — and so are the risks' copies that still equal them.
 * An ordinary project change (audited). `rewritten` counts the threats.
 */
export function switchThreatTextLanguage(
  project: Pick<Project, "threats" | "risks">,
  to: ThreatTextLanguage,
): Pick<Project, "threats" | "risks"> & { rewritten: number } {
  const next = threatTextsIn(project, to);
  const rewritten = countRewrittenThreats(project.threats, next.threats);
  return { ...next, rewritten };
}

/** The threats `after` holds as new objects — rewritten since `before` (none when `after` is absent). */
export function countRewrittenThreats(before: ThreatData | null | undefined, after: ThreatData | null | undefined): number {
  if (!after) return 0;
  const old = new Set<Threat>();
  for (const table of [...(before?.perElementTables ?? []), ...(before?.perInteractionTables ?? [])])
    for (const t of table.threats ?? []) old.add(t);
  let rewritten = 0;
  for (const table of [...after.perElementTables, ...after.perInteractionTables])
    for (const t of table.threats ?? []) if (!old.has(t)) rewritten++;
  return rewritten;
}
