// The match scope of an element for the per-element templates — shared by the
// element generator (template choice) and the unified strategy (D7: a slot an
// explicit gap takes back), so both decide with the same facts.

import { graphVisibilityContexts } from "shared/models/property-visibility";
import type { ThreatProjectData } from "../../models/threat-types";
import type { MatchScope } from "../threat-catalog-service";
import { buildTransducerContext } from "../transducer/transducer-context";
import { safetyFunctionsOfElement, safetyFunctionsOfFlow } from "../../utils/threat-asset-utils";

/**
 * The match scope of an element (transducer design §4.2, phase 1): a sensor's
 * or actuator's inbound physical coupling (worst case) as the `edge` — the
 * same facts per interaction sees (P2). No other element has an edge per
 * element; the element type is added by the template lookup. A data flow
 * that crosses a physical boundary says so (R-4). A Process / Multiprocess
 * carries its visibility context in the analysis graph (D9): the fields the
 * matcher reads are read where shown, with the flows that decide it.
 *
 * One scope for the slot: the generator chooses the template with it, the
 * strategy takes a slot back with it (D7) — both decide alike.
 */
export function elementMatchScope(
  element: { id: string; type: string },
  project: Pick<ThreatProjectData, "dfdGraph"> & Partial<Pick<ThreatProjectData, "assetDataRef">>,
): MatchScope | undefined {
  // §4a (FR-S11): linked to a safety function or an asset serving one; a
  // flow also through the element it delivers to (safetyFunctionsOfFlow)
  const served =
    element.type === "DataFlow"
      ? safetyFunctionsOfFlow(element.id, project.dfdGraph?.connectionsById?.get(element.id)?.to, project.assetDataRef)
      : safetyFunctionsOfElement(element.id, project.assetDataRef);
  const safety = served.length > 0 ? { safetyContext: true } : {};
  // R-4: a flow out of an enclosure — the same fact per interaction sees
  if (element.type === "DataFlow") {
    const scope = {
      ...(project.dfdGraph?.dataFlowAnalysis?.get(element.id)?.crossesPhysicalBoundary ? { crossesPhysicalBoundary: true } : {}),
      ...safety,
    };
    return Object.keys(scope).length > 0 ? scope : undefined;
  }
  const edge =
    (element.type === "Sensor" || element.type === "Actuator") && project.dfdGraph
      ? buildTransducerContext(project.dfdGraph, element.id)?.inboundEdge
      : undefined;
  const visibility =
    (element.type === "Process" || element.type === "Multiprocess") && project.dfdGraph?.elementsById?.has(element.id)
      ? graphVisibilityContexts(project.dfdGraph)(element.id)
      : undefined;
  const scope = { ...(edge ? { edge } : {}), ...safety, ...(visibility ? { visibility } : {}) };
  return Object.keys(scope).length > 0 ? scope : undefined;
}
