// ==================== DECOMPOSED WEAKNESS (D10 a) ====================
// A decomposed multiprocess is not analysed itself: the threats come from
// the processes on its child page (update-key-credential-coverage.md D10).
// A weakness stated on it — a login without lockout, updates without a
// mechanism, … — still shows in the DFD form and in the matrix (the property
// view reads decomposed multiprocesses) but raises no threat. This notice
// says so and where the value belongs. Which settings count comes from the
// gap threat templates (the app supplies the check), not from a list here.
// A template a leaf inside (any depth) also matches, read as the threats read
// it, is not named: the weakness is analysed there (review of a6a46865).

import type { DecomposedWeaknessCheck, DFDElement, ValidationFinding, WeaknessTemplateRef } from "../../models/dfd-types";
import type { DecomposedRecords } from "../build-dfd-graph";
import { ValidationMessages } from "./validator-utils";
import { visibilityContexts } from "shared";

export function warnDecomposedWeakness(
  decomposed: DecomposedRecords | undefined,
  check: DecomposedWeaknessCheck | undefined,
  warnings: ValidationFinding[],
): void {
  if (!decomposed || !check || decomposed.ids.length === 0) return;
  const asVisibility = (elements: DFDElement[], connections: typeof decomposed.connections) =>
    visibilityContexts(
      elements.map((e) => ({ id: e.id, type: e.type, properties: e.properties as Record<string, unknown> | undefined })),
      connections.map((c) => ({ id: c.id, from: c.from, to: c.to, properties: c.properties as Record<string, unknown> | undefined })),
    );
  const drawn = asVisibility(decomposed.elements, decomposed.connections);
  const analysed = asVisibility(decomposed.leaves, decomposed.leafConnections);
  const keyOf = (r: WeaknessTemplateRef) => `${r.domain}/${r.id}`;
  const ancestors = (id: string): string[] => {
    const chain: string[] = [];
    for (let p = decomposed.parentOf.get(id); p !== undefined && !chain.includes(p); p = decomposed.parentOf.get(p)) chain.push(p);
    return chain;
  };
  const byId = new Map<string, DFDElement>(decomposed.elements.map((e) => [e.id, e]));
  for (const id of decomposed.ids) {
    const el = byId.get(id);
    const context = drawn(id);
    if (!el || el.type !== "Multiprocess" || !context) continue;
    const own = check(context.element, context);
    if (own.length === 0) continue;
    const inside = new Set<string>();
    for (const leaf of decomposed.leaves) {
      if (!ancestors(leaf.id).includes(id)) continue;
      const leafContext = analysed(leaf.id);
      if (leafContext) for (const r of check(leafContext.element, leafContext)) inside.add(keyOf(r));
    }
    const missing = own.filter((r) => !inside.has(keyOf(r)));
    if (missing.length === 0) continue;
    warnings.push({
      key: ValidationMessages.EL_DECOMPOSED_WEAKNESS,
      displayId: el.displayId ?? el.name,
      elementId: el.id,
      params: { detail: el.name || el.displayId || el.id, threatTemplates: missing.map(keyOf) },
    });
  }
}
