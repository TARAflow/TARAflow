// ==================== THREAT TEXT CONVERSION (app layer) ====================
// 0.22 item 5a, threat-text-language.md §5: an existing project's catalogue
// texts into one language, once — and again for threats that lost their
// templateRef (the re-check). Pure: the caller decides when it runs (on open,
// outside parseAndRepair) and tells the user; nothing here reads the UI
// language. App layer: it rewrites the threats AND the risks' copies.
//
//   1. Every catalogue threat that is not customised gets its source
//      (textSourceOf: the first match in a fixed order; a vote only when all
//      matches agree on the language).
//   2. The project language: info.language if set; else the majority of the
//      votes (a tie → English, the catalogue's own language); no vote → no
//      language, nothing rewritten (the first generation sets it).
//   3. Every matched threat gets its three texts in the project language and
//      its templateRef (a generic fallback threat has none). Unmatched
//      threats keep their texts.
//   4. A risk's copy of the threat, attack or cause text follows when it was
//      equal to the threat's old text — no recalculation, no lastModified.

import type { Threat, ThreatData, ThreatTable, ThreatTextLanguage } from "features/threats/models/threat-types";
import { catalogueTextsIn, textSourceOf } from "features/threats";
import type { Project } from "../models/project-types";

export interface ThreatTextConversion {
  /** The project — the same object when nothing changed. */
  project: Project;
  /** The project language after the conversion; undefined = still undecided (no vote). */
  language?: ThreatTextLanguage;
  /** True when info.language was absent (the first conversion), false for the re-check. */
  firstConversion: boolean;
  /** Threats whose texts were rewritten. */
  rewritten: number;
  /** Threats that got a templateRef (with or without a text change). */
  referenced: number;
  /** Catalogue threats, not customised, that matched no source — they keep their texts. */
  unmatched: number;
  /** Risks whose copied texts followed. */
  risksUpdated: number;
}

type TextField = "threatDescription" | "attackDescription" | "causeDescription";
const TEXT_FIELDS: readonly TextField[] = ["threatDescription", "attackDescription", "causeDescription"];

const tablesOf = (data: ThreatData | null | undefined): ThreatTable[] => [...(data?.perElementTables ?? []), ...(data?.perInteractionTables ?? [])];

/** A threat the conversion looks at: a catalogue threat the analyst did not customise; in the re-check only without templateRef. */
const isCandidate = (t: Threat, recheck: boolean) => !!t.templateId && t.isTextCustomized !== true && !(recheck && t.templateRef);

/** The project language from the votes: the majority, a tie → English; no vote → undefined. */
export function votedLanguage(votes: readonly ThreatTextLanguage[]): ThreatTextLanguage | undefined {
  if (votes.length === 0) return undefined;
  const de = votes.filter((v) => v === "de").length;
  return de > votes.length - de ? "de" : "en";
}

export function convertThreatTextLanguage(project: Project): ThreatTextConversion {
  const firstConversion = !project.info?.language;
  const recheck = !firstConversion;
  const unchanged = (language?: ThreatTextLanguage): ThreatTextConversion => ({
    project,
    language,
    firstConversion,
    rewritten: 0,
    referenced: 0,
    unmatched: 0,
    risksUpdated: 0,
  });
  const data = project.threats;
  const sources = new Map<Threat, NonNullable<ReturnType<typeof textSourceOf>>>();
  let unmatched = 0;
  for (const table of tablesOf(data)) {
    for (const t of table.threats ?? []) {
      if (!isCandidate(t, recheck)) continue;
      const source = textSourceOf(t);
      if (source) sources.set(t, source);
      else unmatched++;
    }
  }
  const language =
    project.info?.language ?? votedLanguage([...sources.values()].flatMap((s) => (s.lang ? [s.lang] : [])));
  if (!language || !data) return { ...unchanged(language), unmatched };

  // 3. the threats
  const oldTexts = new Map<string, Pick<Threat, TextField>>();
  let rewritten = 0;
  let referenced = 0;
  const convert = (tables: ThreatTable[] | undefined) =>
    tables?.map((table) => {
      let changed = false;
      const threats = (table.threats ?? []).map((t) => {
        const source = sources.get(t);
        if (!source) return t;
        const texts = catalogueTextsIn(t, source, language);
        const next: Threat = { ...t, threatDescription: texts.threat, attackDescription: texts.attack, causeDescription: texts.cause };
        if (source.ref && !t.templateRef) next.templateRef = source.ref;
        const textChanged = TEXT_FIELDS.some((f) => (next[f] ?? "") !== (t[f] ?? ""));
        if (!textChanged && next.templateRef === t.templateRef) return t;
        if (textChanged) {
          rewritten++;
          oldTexts.set(t.id, { threatDescription: t.threatDescription, attackDescription: t.attackDescription, causeDescription: t.causeDescription });
        }
        if (next.templateRef !== t.templateRef) referenced++;
        changed = true;
        return next;
      });
      return changed ? { ...table, threats } : table;
    });
  const perElementTables = convert(data.perElementTables);
  const perInteractionTables = convert(data.perInteractionTables);
  const threatsChanged =
    perElementTables?.some((t, i) => t !== data.perElementTables[i]) || perInteractionTables?.some((t, i) => t !== data.perInteractionTables[i]);

  // 4. the risks' copies — only where the copy was the threat's old text
  const newTexts = new Map<string, Pick<Threat, TextField>>();
  for (const table of [...(perElementTables ?? []), ...(perInteractionTables ?? [])])
    for (const t of table.threats) if (oldTexts.has(t.id)) newTexts.set(t.id, t);
  let risksUpdated = 0;
  const risks = project.risks?.risks.map((risk) => {
    const before = oldTexts.get(risk.threatId);
    const after = newTexts.get(risk.threatId);
    if (!before || !after) return risk;
    const next = { ...risk };
    let changed = false;
    for (const f of TEXT_FIELDS) {
      if ((risk[f] ?? "") === (before[f] ?? "") && (after[f] ?? "") !== (risk[f] ?? "")) {
        (next as Record<TextField, string | undefined>)[f] = after[f];
        changed = true;
      }
    }
    if (!changed) return risk;
    risksUpdated++;
    return next;
  });

  const languageChanged = project.info?.language !== language;
  if (!threatsChanged && !languageChanged) return { ...unchanged(language), unmatched };
  return {
    project: {
      ...project,
      ...(languageChanged ? { info: { ...project.info, language } } : {}),
      ...(threatsChanged
        ? { threats: { ...data, perElementTables: perElementTables ?? data.perElementTables, perInteractionTables: perInteractionTables ?? data.perInteractionTables } }
        : {}),
      ...(risksUpdated > 0 && project.risks ? { risks: { ...project.risks, risks: risks! } } : {}),
    },
    language,
    firstConversion,
    rewritten,
    referenced,
    unmatched,
    risksUpdated,
  };
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * The notice after a conversion on open (§5 step 5), in the UI language:
 * the number of rewritten threats, or — when only the language was decided
 * (texts already in it) — the language; undefined when nothing happened.
 * Threats no catalogue source matched are named too (review of 3e1638a8:
 * else a mixed project stays mixed unnoticed) — only with a notice, so the
 * re-check on every open does not repeat it.
 */
export function threatTextConversionNotice(r: ThreatTextConversion, projectName: string, t: Translate): string | undefined {
  if (!r.language) return undefined;
  const language = t(`messages.threatTextLanguage.${r.language}`, { defaultValue: r.language });
  let notice: string;
  if (r.rewritten > 0) {
    notice = t("messages.threatTextsConverted", {
      name: projectName,
      language,
      count: r.rewritten,
      defaultValue: 'Threat texts of "{{name}}" converted into {{language}}: {{count}} threats rewritten',
    });
  } else if (r.firstConversion) {
    notice = t("messages.threatTextsLanguageSet", {
      name: projectName,
      language,
      defaultValue: 'Project language of "{{name}}": {{language}} (detected from the threat texts)',
    });
  } else {
    return undefined;
  }
  if (r.unmatched === 0) return notice;
  return `${notice} · ${t("messages.threatTextsUnmatched", {
    count: r.unmatched,
    defaultValue: "{{count}} threats not recognised keep their texts",
  })}`;
}
