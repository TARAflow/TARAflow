// ==================== DECOMPOSED WEAKNESS (D10 a) ====================
// A decomposed multiprocess is not analysed itself: the threats come from
// the processes on its child page (update-key-credential-coverage.md D10).
// A weakness stated on it — a login without lockout, updates without a
// mechanism, … — still shows in the DFD form and in the matrix (the property
// view reads decomposed multiprocesses) but raises no threat. This notice
// says so and where the value belongs. Which settings count comes from the
// gap threat templates (the app supplies the check), not from a list here.

import type { DecomposedWeaknessCheck, DFDElement, ValidationFinding } from "../../models/dfd-types";
import type { DecomposedRecords } from "../build-dfd-graph";
import { ValidationMessages } from "./validator-utils";
import { visibilityContexts } from "shared";

export function warnDecomposedWeakness(
  decomposed: DecomposedRecords | undefined,
  check: DecomposedWeaknessCheck | undefined,
  warnings: ValidationFinding[],
): void {
  if (!decomposed || !check || decomposed.ids.length === 0) return;
  const contextOf = visibilityContexts(
    decomposed.elements.map((e) => ({ id: e.id, type: e.type, properties: e.properties as Record<string, unknown> | undefined })),
    decomposed.connections.map((c) => ({ id: c.id, from: c.from, to: c.to, properties: c.properties as Record<string, unknown> | undefined })),
  );
  const byId = new Map<string, DFDElement>(decomposed.elements.map((e) => [e.id, e]));
  for (const id of decomposed.ids) {
    const el = byId.get(id);
    const context = contextOf(id);
    if (!el || el.type !== "Multiprocess" || !context) continue;
    const templates = check(context.element, context);
    if (templates.length === 0) continue;
    warnings.push({
      key: ValidationMessages.EL_DECOMPOSED_WEAKNESS,
      displayId: el.displayId ?? el.name,
      elementId: el.id,
      params: { detail: el.name || el.displayId || el.id, templates: templates.join(", ") },
    });
  }
}
