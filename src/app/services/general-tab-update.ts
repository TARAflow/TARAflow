// src/app/services/general-tab-update.ts
// ==================== GENERAL TAB UPDATE ====================
// Pure construction of the patch handed to updateProject when the
// General/Overview tab changes. Extracted from WorkspaceLayout's inline
// handleGeneralTabUpdate so the wiring is unit-testable WITHOUT rendering the
// whole workspace — in particular so "does a project-level SourceBinding
// actually survive the trip from the tab into the project patch" is pinned by
// a test. That exact seam silently dropped sourceBindings before (read side
// omitted it, write side omitted it, no compiler error, all leaf tests green),
// which is precisely the class of gap a pure, tested builder closes.
//
// Behaviour must stay identical to the previous inline handler:
//   edited = { ...current, info, settings, phaseStatus, sourceBindings }
//   run applyRegulationFromTags(edited, info.windowOfOpportunity)
//   patch = { id, info, settings, phaseStatus, sourceBindings,
//             ...itemDefinition?, ...risks? }
// The conflict toast is a side effect and stays in the component.
// Since 0.22 item 5b also: a changed info.language rewrites the threat texts
// (threats + risks in the patch); the handler tells how many.

import type { Project } from "app/models/project-types";
import type { GeneralTabData } from "features/overview";
import { applyRegulationFromTags } from "app/services/regulation-preset-orchestrator";
import { switchThreatTextLanguage } from "app/services/shown-threat-texts";

/** The shape updateProject expects: a partial project keyed by id. */
export type GeneralTabPatch = Partial<Project> & { id: string };

export function buildGeneralTabPatch(
  current: Project,
  data: GeneralTabData,
): GeneralTabPatch {
  const edited: Project = {
    ...current,
    info: data.info,
    settings: data.settings,
    phaseStatus: data.phaseStatus,
    sourceBindings: data.sourceBindings,
    ...(data.itemDefinition ? { itemDefinition: data.itemDefinition } : {}),
  };

  const { project } = applyRegulationFromTags(
    edited,
    edited.info.windowOfOpportunity,
  );

  // The language of the threat texts changed (0.22 item 5b): rewrite the
  // catalogue texts the analyst did not write, and the risks' copies of them.
  const language = data.info.language;
  const switched =
    language && language !== current.info?.language ? switchThreatTextLanguage(project, language) : undefined;
  const risks = switched ? switched.risks : project.risks;

  return {
    id: current.id,
    info: project.info,
    settings: project.settings,
    phaseStatus: project.phaseStatus,
    // sourceBindings is not touched by applyRegulationFromTags, so take it
    // straight from the incoming tab data rather than relying on the
    // regulation pass to spread it through.
    sourceBindings: data.sourceBindings,
    // Item Definition (Phase 1 stage A): only when the tab carries it, so a
    // caller without it never clears the stored one.
    ...(data.itemDefinition ? { itemDefinition: data.itemDefinition } : {}),
    ...(risks ? { risks } : {}),
    ...(switched?.rewritten && switched.threats ? { threats: switched.threats } : {}),
  };
}
