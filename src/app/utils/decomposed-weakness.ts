// ==================== DECOMPOSED WEAKNESS CHECK (D10 a) ====================
// The DFD notice on a decomposed multiprocess asks the threat catalogue which
// gap threats the element's own settings would raise — the app bridges the
// two features (no feature → feature import).

import type { ProjectTags } from "shared";
import type { DecomposedWeaknessCheck } from "features/dfd";
import { gapFactTemplateRefs, type ThreatProjectData } from "features/threats";

const cache = new WeakMap<ProjectTags, DecomposedWeaknessCheck>();

/** One check per tag object, so the DFD tab project stays stable while the tags do. */
export function decomposedWeaknessCheck(tags: ProjectTags): DecomposedWeaknessCheck {
  const cached = cache.get(tags);
  if (cached) return cached;
  const project = { id: "", name: "", threats: null, phaseStatus: {}, info: { tags } } as unknown as ThreatProjectData;
  const check: DecomposedWeaknessCheck = (element, context) =>
    gapFactTemplateRefs(element.type, project, (element.properties ?? null) as Record<string, unknown> | null, {
      visibility: context,
    });
  cache.set(tags, check);
  return check;
}
