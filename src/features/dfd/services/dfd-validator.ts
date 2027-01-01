// ==================== DFD VALIDATOR ====================
// Single Responsibility: Orchestrate DFD validation
// This is the public API for DFD validation

import type {
  DFDElement,
  DFDConnection,
  DFDStats,
  DFDValidation,
  DecomposedWeaknessCheck,
  ValidationFinding,
} from "../models/dfd-types";
import type { DFDAsset } from "../models/dfd-asset-types";

import {
  validateElements,
  validateDuplicateIdLabels as validateDuplicateElementIds,
} from "./validators/element-validator";
import {
  validateConnections,
  validateDuplicateConnectionIdLabels,
  validateUnconnectedDataflows,
  validateUnconnectedElements,
  validateChipBoundaryConnections,
  validatePhysicalBoundaryConnections,
  validateSafetyZoneCrossings,
  validateTransducerConnections,
} from "./validators/connection-validator";
import { validateDataflowLabels } from "./validators/dataflow-label-validator";
import { validateDataflowProperties } from "./validators/dataflow-property-validator";
import { validateAssetProperties } from "./validators/asset-property-validator";
import { validateAssetRelations } from "./validators/asset-relation-validator";
import { validateAssetLinks } from "./validators/asset-link-validator";
import { validateEndpointProtection } from "./validators/endpoint-protection-validator";
import { warnDecomposedWeakness } from "./validators/decomposed-weakness-validator";
import type { DecomposedRecords } from "./build-dfd-graph";
import {
  isComplete,
  validateScenario,
} from "./validators/completeness-validator";
import { ValidationMessages } from "./validators/validator-utils";
import { withoutComponentStructureFindings } from "./validators/component-structure-findings";
import type { DFDGraph } from "../models/dfd-graph-types";

export interface ValidationResult {
  isValid: boolean;
  isComplete: boolean;
  errors: ValidationFinding[];
  warnings: ValidationFinding[];
  /** Notes without action pressure (leveled DFDs, §7). Never affect
   *  isValid / isComplete. Absent = none. */
  infos?: ValidationFinding[];
  /** Which scenario was detected:
   *  'A' (external entity → TB required),
   *  'B' (no EE, TB present → cross-boundary flow required),
   *  'C' (no EE, no TB, PhysicalBoundary present → embedded device),
   *  null (invalid — no boundary modelled or validation errors) */
  scenario: "A" | "B" | "C" | null;
}

export interface ValidateOptions {
  /** Labels of dataflows that are not connected to elements */
  unconnectedDataflows?: string[];
  /**
   * The CANONICAL asset registry (feature store) to validate asset relations
   * against, instead of the dfd.assets mirror. The mirror can lag the store
   * (it is stripped on disk and re-derived asynchronously), which produced
   * false "asset not found" errors until the user visited the Asset tab. The
   * feature store is the single source of truth and never lags.
   */
  knownAssets?: readonly { id: string; name: string; assetGroup?: import("shared").AssetGroup }[];
  /**
   * Leveled DFD (leveled-dfd-multi-diagram-design.md §7, Phase 4a): findings
   * of the page tree and the effective model (AnalysisView.leveledFindings)
   * plus those of the save itself (ID_PASTE_REASSIGNED). Appended as they
   * are; errors only mark the phase incomplete, never block (D10).
   */
  leveledFindings?: {
    errors: ValidationFinding[];
    warnings: ValidationFinding[];
    infos: ValidationFinding[];
  };
  /** D10 (a): the decomposed multiprocesses of a leveled DFD (AnalysisView.decomposed). */
  decomposed?: DecomposedRecords;
  /** D10 (a): the app's check which gap threats a decomposed multiprocess's settings would raise. */
  decomposedWeakness?: DecomposedWeaknessCheck;
}

/**
 * DFDValidator - Orchestrates validation of DFD structure and completeness
 * 
 * This class delegates to specialized validator modules:
 * - element-validator: Validate elements, names, IDs
 * - connection-validator: Validate dataflows, connections
 * - asset-validator: Validate asset placement, interfaces
 * - asset-relation-validator: Validate asset-element relationships (NEW)
 * - completeness-validator: Validate scenarios and completeness
 */
/** DFD_EE_TO_EE_FLOW (info) for every flow between two external entities. */
export function eeToEeFlowInfos(
  elements: readonly DFDElement[],
  connections: readonly DFDConnection[],
): ValidationFinding[] {
  const ees = new Set(elements.filter((e) => e.type === "ExternalEntity").map((e) => e.id));
  return connections
    .filter((c) => ees.has(c.from) && ees.has(c.to))
    .map((c) => ({
      key: "dfdValidation.leveled.DFD_EE_TO_EE_FLOW",
      elementId: c.id,
      displayId: c.displayId,
      params: { flow: c.displayId && c.name && c.name !== c.displayId ? `${c.displayId} ${c.name}` : c.displayId || c.name || c.id },
    }));
}

export class DFDValidator {
  /**
   * Validate DFD data
   */
  validate(
    elements: DFDElement[],
    connections: DFDConnection[],
    assets: DFDAsset[],
    stats: DFDStats,
    graph: DFDGraph,
    options?: ValidateOptions,
  ): ValidationResult {
    const errors: ValidationFinding[] = [];
    const warnings: ValidationFinding[] = [];
    const infos: ValidationFinding[] = [];

    // Early return if no elements
    if (stats.totalElements === 0) {
      errors.push({ key: ValidationMessages.NO_ELEMENTS });
      return {
        isValid: false,
        isComplete: false,
        errors,
        warnings,
        infos,
        scenario: null,
      };
    }

    // 1. Validate Elements (graph passed for Interface dataflow check)
    validateElements(elements, errors, warnings, graph);
    validateDuplicateElementIds(elements, warnings);

    // 2. Validate Connections
    validateConnections(connections, elements, errors, warnings);
    validateDuplicateConnectionIdLabels(connections, warnings);
    validateUnconnectedDataflows(options?.unconnectedDataflows, warnings);
    validateUnconnectedElements(elements, connections, warnings, graph);
    validateChipBoundaryConnections(connections, elements, errors);
    validatePhysicalBoundaryConnections(connections, elements, errors);
    validateSafetyZoneCrossings(connections, elements, warnings, graph);
    validateTransducerConnections(connections, elements, errors);
    validateDataflowLabels(connections, elements, errors, warnings);
    validateDataflowProperties(connections, errors, warnings);
    validateEndpointProtection(connections, elements, errors, warnings);
    warnDecomposedWeakness(options?.decomposed, options?.decomposedWeakness, warnings);

    // 2b. Structure findings on an imported component's own elements are
    //     the component's to fix, not the machine's (manual test 2026-11-17)
    {
      const kept = withoutComponentStructureFindings(warnings, elements);
      warnings.splice(0, warnings.length, ...kept);
    }

    // 3. Validate Asset Properties
    validateAssetProperties(assets, warnings, infos);

    // 4. Validate Asset Relations — against the canonical registry when the
    //    caller supplies it (the mirror can lag), else the mirror.
    validateAssetRelations(
      options?.knownAssets ?? assets,
      elements,
      connections,
      errors,
      warnings,
    );

    // 4b. Asset-to-asset links no longer valid (e.g. after a group change)
    validateAssetLinks(assets, warnings);

    // 4c. Leveled DFD: page tree, balancing, identity (§7)
    if (options?.leveledFindings) {
      errors.push(...options.leveledFindings.errors);
      warnings.push(...options.leveledFindings.warnings);
      infos.push(...options.leveledFindings.infos);
    } else {
      // Single page: the same info the effective model gives a leveled DFD
      // — an EE → EE flow is out of the analysis scope (no threats in
      // either method). Without it the threats on such a flow vanished at
      // the next regeneration without a reason given (review 2026-11-07).
      infos.push(...eeToEeFlowInfos(elements, connections));
    }

    // 5. Validate Scenario & Completeness
    const scenario = validateScenario(
      elements,
      connections,
      stats,
      errors,
      warnings,
      graph,
    );

    const complete = isComplete(
      elements,
      connections,
      assets,
      stats,
      errors,
      warnings,
    );

    return {
      isValid: errors.length === 0,
      isComplete: complete,
      errors,
      warnings,
      infos,
      scenario,
    };
  }

  /**
   * Create DFDValidation object from validation result
   */
  createValidationData(result: ValidationResult): DFDValidation {
    return {
      isComplete: result.isComplete,
      errors: result.errors,
      warnings: result.warnings,
      ...(result.infos && result.infos.length > 0
        ? { infos: result.infos }
        : {}),
      lastValidated: new Date().toISOString(),
    };
  }

  /**
   * Quick check if DFD has minimum required elements
   */
  hasMinimumElements(stats: DFDStats): boolean {
    return (
      stats.totalElements > 0 &&
      (stats.processes > 0 || stats.multiprocesses > 0 || stats.dataStores > 0)
    );
  }
}

// Export singleton instance
export const dfdValidator = new DFDValidator();
export default dfdValidator;