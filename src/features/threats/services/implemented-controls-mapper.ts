// ==================== IMPLEMENTED CONTROLS MAPPER ====================
// Inspects element properties and returns MitigationDraft entries with
// alreadyImplemented: true for security controls already set on the element.
//
// These hints are merged with the template's proposedMitigations at
// threat-generation time (no duplicates — merge by id).
//
// Close-loop mechanism:
//   implementedByProperty + implementedByValue enable drift detection:
//   if the property reverts to "none" on next threat sync, the flag resets.
//
// Risk treatment implication: Reduce — threat still exists (residual risk),
// but the control is already in place. Distinct from Eliminate (no threat).

import type { StrideCategory } from "shared";
import type { MitigationDraft } from "../models/threat-types";
import type { VisibilityContext } from "shared/models/property-visibility";
import { updateKeyImplementedMarks } from "./update-key-exposure";
import { credentialImplementedMarks } from "./credential-exposure";

/** The measures of a control that may hold several (schema 13, MS-1) — "none" and empty entries left out. */
const selected = (value: unknown): string[] =>
  [value].flat().filter((v): v is string => typeof v === "string" && v !== "" && v !== "none");

// ── Helpers ──────────────────────────────────────────────────────────────────

function mark(
  id: string,
  property: string,
  value: string,
): MitigationDraft {
  return {
    id,
    alreadyImplemented: true,
    implementedByProperty: property,
    implementedByValue: value,
  };
}

/**
 * Update mechanisms that verify a signature. Not "vendor_only" (who updates,
 * not how), "mdm_managed" or "ci_cd" — they say nothing about signing.
 */
const SIGNED_UPDATE_MECHANISMS = ["signed_local", "signed_ota"];
/** Key storage in hardware (TPM, secure element, HSM); not the OS keychain, not custom. */
const HARDWARE_KEY_STORAGE = ["tpm", "secure_element", "hsm"];


/** Hints that only mark a measure the template proposes — mergeMitigationHints does not append them. */
const WHERE_PROPOSED = new WeakSet<MitigationDraft>();
function markWhereProposed(hint: MitigationDraft): MitigationDraft {
  WHERE_PROPOSED.add(hint);
  return hint;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns MitigationDraft entries that are already implemented based on
 * the element's security control properties.
 *
 * Merge with template mitigations using mergeMitigationHints():
 *   - Matching id: marks the existing entry as alreadyImplemented
 *   - No match: appends as an additional already-implemented hint
 */
export function getImplementedMitigationHints(
  elementType: string,
  props: Record<string, unknown> | null,
  strideCategory: StrideCategory,
  /** The element's context in the analysis graph (D9) — the login fields are read with the flows. */
  visibility?: VisibilityContext,
): MitigationDraft[] {
  if (!props) return [];
  const hints: MitigationDraft[] = [];

  // ── Interface / PhysicalInterface ─────────────────────────────────────────

  if (elementType === "Interface" || elementType === "PhysicalInterface") {
    const controls = props["implementedControls"] as
      | Record<string, unknown>
      | undefined;

    if (controls) {
      const linkAuth = controls["linkAuthentication"] as string | undefined;
      if (linkAuth && linkAuth !== "none") {
        if (strideCategory === "S") {
          hints.push(
            mark("M-S-001", "implementedControls.linkAuthentication", linkAuth),
          );
          // certificate_based, mutual_pairing → also marks stronger auth mitigation
          if (["certificate_based", "mutual_pairing"].includes(linkAuth)) {
            hints.push(
              mark(
                "M-S-002",
                "implementedControls.linkAuthentication",
                linkAuth,
              ),
            );
          }
        }
      }

      const dbg = controls["debugProtection"] as string | undefined;
      if (dbg && dbg !== "none") {
        if (["T", "E"].includes(strideCategory)) {
          hints.push(mark("M-CB-T-001", "implementedControls.debugProtection", dbg));
        }
        // readout_protection blocks flash dump → reduces I
        if (dbg === "readout_protection" && strideCategory === "I") {
          hints.push(mark("M-CB-I-001", "implementedControls.debugProtection", dbg));
        }
      }

      const pap = controls["physicalAccessProtection"] as string | undefined;
      if (pap && pap !== "none" && ["T", "E"].includes(strideCategory)) {
        hints.push(mark("M-IF-T-001", "implementedControls.physicalAccessProtection", pap));
      }

      const abuse = controls["abuseProtection"] as string | undefined;
      if (abuse && abuse !== "none") {
        if (strideCategory === "D") {
          hints.push(mark("M-D-001", "implementedControls.abuseProtection", abuse));
        }
        // lockout reduces S (brute-force spoofing)
        if (strideCategory === "S" && abuse === "lockout") {
          hints.push(mark("M-S-001", "implementedControls.abuseProtection", abuse));
        }
      }

      const sig = controls["signalProtection"] as string | undefined;
      if (sig && sig !== "none" && strideCategory === "I") {
        hints.push(mark("M-IF-I-001", "implementedControls.signalProtection", sig));
        // fiber_optic and isolated eliminate galvanic tap entirely
        if (["fiber_optic", "isolated"].includes(sig)) {
          hints.push(mark("M-IF-I-002", "implementedControls.signalProtection", sig));
        }
      }
    }

    // sw_disabled / hw_disabled reduce S, T, E (interface is off but reversible)
    const opState = props["operationalState"] as string | undefined;
    if (
      (opState === "sw_disabled" || opState === "hw_disabled") &&
      ["S", "T", "E"].includes(strideCategory)
    ) {
      hints.push(mark("M-IF-E-001", "operationalState", opState));
    }
  }

  // ── Process / Multiprocess ────────────────────────────────────────────────

  if (elementType === "Process" || elementType === "Multiprocess") {
    // A selection since schema 13 (MS-1); a single value of an older file counts as one.
    const measures = selected(props["malwareProtection"]);
    if (measures.length > 0) {
      const mp = measures.join(", ");
      if (strideCategory === "E") {
        hints.push(mark("M-E-001", "malwareProtection", mp));
        const strict = measures.find((m) => ["application_whitelist", "code_signing"].includes(m));
        if (strict) {
          hints.push(mark("M-E-002", "malwareProtection", strict));
        }
      }
      if (strideCategory === "T") {
        hints.push(mark("M-T-001", "malwareProtection", mp));
      }
    }
    // Gap S-004 (0.22 item 8, D9): a login limit or password rules the
    // model states mark their measure — where proposed only (every S threat
    // of such an element would change otherwise); read where shown, with the
    // flows when the caller has the context
    if (strideCategory === "S") {
      for (const m of credentialImplementedMarks(elementType, props, visibility)) {
        hints.push(markWhereProposed(mark(m.id, m.property, m.value)));
      }
    }

    // Encrypted update packages, a renewal that keeps the keys protected (0.22 item 6)
    if (strideCategory === "I") {
      for (const m of updateKeyImplementedMarks(elementType, props)) hints.push(mark(m.id, m.property, m.value));
      // What gap I-008 / I-009 propose besides (review of 46abd2bc): signed
      // updates, keys in hardware — marked where proposed, never appended
      // (a T measure; every I threat of such an element would change).
      const mechanism = props["updateMechanism"];
      if (typeof mechanism === "string" && SIGNED_UPDATE_MECHANISMS.includes(mechanism)) {
        hints.push(markWhereProposed(mark("M-T-007", "updateMechanism", mechanism)));
      }
      const storage = props["authenticatorStorage"];
      if (typeof storage === "string" && HARDWARE_KEY_STORAGE.includes(storage)) {
        hints.push(markWhereProposed(mark("M-I-006", "authenticatorStorage", storage)));
      }
    }
  }

  // ── DataFlow ──────────────────────────────────────────────────────────────

  if (elementType === "DataFlow") {
    const paths = selected(props["physicalPathProtection"]);
    if (paths.length > 0) {
      const ppp = paths.join(", ");
      if (strideCategory === "T") {
        hints.push(mark("M-T-001", "physicalPathProtection", ppp));
      }
      if (strideCategory === "D") {
        hints.push(mark("M-D-001", "physicalPathProtection", ppp));
      }
    }
  }

  // ── Sensor / Actuator (0.21, transducer phase 2, design §8.2) ─────────────
  // A property set to a strong value marks its mitigation implemented; the
  // threat stays (Reduce). Each mitigation is hinted for its own STRIDE
  // category only.

  if (elementType === "Sensor" || elementType === "Actuator") {
    for (const rule of TRANSDUCER_CONTROLS) {
      if (rule.elementType !== elementType || rule.stride !== strideCategory) continue;
      const value = props[rule.property];
      if (typeof value === "string" && rule.values(value)) hints.push(mark(rule.id, rule.property, value));
    }
  }

  // ── ChipBoundary ──────────────────────────────────────────────────────────
  // Side-channel protection (0.21, ChipBoundary F-2): the side-channel threats
  // stay (a certification lowers the feasibility, the attack stays possible —
  // an auditor wants to see the threat with the certification as evidence);
  // their countermeasures are marked implemented.

  if (elementType === "ChipBoundary" && strideCategory === "I") {
    const level = props["sideChannelProtection"];
    if (level === "basic" || level === "certified") {
      for (const id of SIDE_CHANNEL_MEASURES[level]) hints.push(mark(id, "sideChannelProtection", level));
    }
  }

  // Active tamper detection (glitch, temperature, mesh) is the hardware
  // detection of fault injection (EMB3D TID-105, 0.21 item 16); the threat stays.
  if (elementType === "ChipBoundary" && strideCategory === "E" && props["tamperProtection"] === "active") {
    hints.push(mark("M-CB-FI-001", "tamperProtection", "active"));
  }

  return hints;
}

/** Transducer properties whose strong values implement a mitigation (design §8.2, reverse direction). */
const TRANSDUCER_CONTROLS: readonly {
  elementType: "Sensor" | "Actuator";
  property: string;
  values: (v: string) => boolean;
  id: string;
  stride: StrideCategory;
}[] = [
  { elementType: "Sensor", property: "signalAuthentication", values: (v) => v === "cryptographic", id: "M-S-009", stride: "S" },
  { elementType: "Sensor", property: "signalAuthentication", values: (v) => v === "source_authenticated" || v === "cryptographic", id: "M-S-010", stride: "S" },
  { elementType: "Sensor", property: "plausibilityCheck", values: (v) => v === "range_rate" || v === "model_based", id: "M-S-011", stride: "S" },
  { elementType: "Sensor", property: "plausibilityCheck", values: (v) => v === "model_based", id: "M-TD-T-005", stride: "T" },
  { elementType: "Sensor", property: "redundancy", values: (v) => v === "homogeneous" || v === "diverse", id: "M-T-016", stride: "T" },
  { elementType: "Sensor", property: "redundancy", values: (v) => v === "diverse", id: "M-TD-T-004", stride: "T" },
  { elementType: "Sensor", property: "sensingExposure", values: (v) => v === "shielded", id: "M-TD-T-002", stride: "T" },
  { elementType: "Sensor", property: "lossDetection", values: (v) => v === "detected_degraded" || v === "detected_failsafe", id: "M-TD-D-001", stride: "D" },
  { elementType: "Sensor", property: "lossDetection", values: (v) => v === "detected_failsafe", id: "M-D-011", stride: "D" },
  { elementType: "Actuator", property: "commandAuthentication", values: (v) => v === "cryptographic", id: "M-S-012", stride: "S" },
  { elementType: "Actuator", property: "commandAuthentication", values: (v) => v === "cryptographic", id: "M-T-017", stride: "T" },
  { elementType: "Actuator", property: "feedbackVerification", values: (v) => v === "closed_loop_independent", id: "M-S-015", stride: "S" },
  { elementType: "Actuator", property: "hardwareInterlock", values: (v) => v === "independent", id: "M-T-019", stride: "T" },
  { elementType: "Actuator", property: "hardwareInterlock", values: (v) => v === "independent", id: "M-TD-D-003", stride: "D" },
  // any defined safe state (no property effect: the right value depends on the actuator class)
  { elementType: "Actuator", property: "safeState", values: (v) => v !== "none_defined", id: "M-TD-D-002", stride: "D" },
  { elementType: "Actuator", property: "failBehavior", values: (v) => v === "fail_safe", id: "M-D-014", stride: "D" },
];

/**
 * The side-channel countermeasures a protection level covers (ChipBoundary
 * F-2): basic — vendor countermeasures without an evaluation (generic SCA
 * hardening only); certified — evaluated against side-channel attacks (e.g.
 * CC AVA_VAN.5, FIPS 140-3, PSA Certified Level 3, SESIP — the vendor's crypto
 * library evaluated with the chip, as usual for a certified secure element or
 * MCU; the project's own firmware is not covered): power and EM analysis and
 * constant time. Not
 * covered by a property of the chip (review of patch 23): constant-time
 * cryptography under basic (M-CB-SCA-003 is a property of the firmware, not of
 * the chip) and the board-level anti-probing measure M-CB-SCA-004 (potting on
 * the PCB is not part of a chip certification).
 */
const SIDE_CHANNEL_MEASURES: Record<"basic" | "certified", readonly string[]> = {
  basic: ["M-CB-I-001"],
  certified: ["M-CB-I-001", "M-CB-SCA-001", "M-CB-SCA-002", "M-CB-SCA-003"],
};

/**
 * Merges template mitigations with already-implemented hints.
 *
 * For each hint:
 *   - Matching id found in template list → marks it as alreadyImplemented
 *   - No match → appends as additional already-implemented entry, unless
 *     the hint marks only where proposed (markWhereProposed)
 *
 * This ensures analysts always see the full picture:
 *   - Template mitigations (recommended + already done)
 *   - Any extra controls implemented that the template didn't suggest
 */
export function mergeMitigationHints(
  templateMitigations: MitigationDraft[],
  hints: MitigationDraft[],
): MitigationDraft[] {
  if (hints.length === 0) return templateMitigations;

  const result = [...templateMitigations];
  for (const hint of hints) {
    const existing = result.find((m) => m.id === hint.id);
    if (existing) {
      // Mark the template mitigation as already implemented
      existing.alreadyImplemented = hint.alreadyImplemented;
      existing.implementedByProperty = hint.implementedByProperty;
      existing.implementedByValue = hint.implementedByValue;
    } else if (!WHERE_PROPOSED.has(hint)) {
      // Append as additional hint — control exists but wasn't in template
      result.push(hint);
    }
  }
  return result;
}
/**
 * Recompute the "already implemented" flags of an analyst-authored threat's
 * catalog entries (custom mitigation catalog design CM-1). Unlike
 * mergeMitigationHints nothing is appended — the analyst chose the list; only
 * the flags of entries already on it follow the element properties. Free-text
 * entries (no id) are left as they are.
 */
export function refreshImplementedFlags(
  drafts: MitigationDraft[],
  hints: MitigationDraft[],
): MitigationDraft[] {
  const byId = new Map(hints.map((h) => [h.id, h]));
  return drafts.map((draft) => {
    if (!draft.id) return draft;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { alreadyImplemented, implementedByProperty, implementedByValue, ...rest } = draft;
    const hint = byId.get(draft.id);
    return hint
      ? {
          ...rest,
          alreadyImplemented: true,
          implementedByProperty: hint.implementedByProperty,
          implementedByValue: hint.implementedByValue,
        }
      : rest;
  });
}
