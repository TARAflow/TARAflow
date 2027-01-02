// ==================== THREAT CATALOGUE VERSION ====================
//
// Catalogue divergence design (doc/design/Open/Threat/TARAflow-threat-catalog-
// divergence.md), phase A. Threats are stored in the project file, the rules
// that generate them are code. When the rules change, the drift detection
// (threat-generation-drift.ts) sees threats that appear or disappear — but a
// threat whose KEY stays and whose CONTENT changes (text, actor, proposed
// mitigations, the debug-interface case) is invisible to it. The stamp makes
// that visible: each full (re)generation of a method records the catalogue
// version it ran with; a stored version below the current one means "the
// threats were generated with older rules — re-evaluate".
//
// THREAT_CATALOG_VERSION is bumped by hand with every change of what the
// generators produce (templates, their texts, matching, STRIDE rules). The
// guard test (threat-catalog-version.golden.test.ts) hashes a fresh
// generation of the fixtures and fails until the version is bumped and the
// hash updated — a catalogue change cannot slip through unstamped.
//
// Stamped only by a full (re)generation of a method — not by the incremental
// DFD sync (it generates for new elements only), not on load, never by a
// migration. Pure: no React, no project state.

import {
  storedCatalogVersion,
  type StrideMethod,
  type ThreatCatalogStamp,
} from "shared";
import type { ThreatData } from "../models/threat-types";

/**
 * Version of the threat catalogue and generation rules.
 *   1 — the catalogue of 0.19 (stamp introduced in 0.20)
 *   2 — 0.21: transducer phase 0 (F1 sensor / actuator STRIDE rules removed —
 *       the provenance badge of some threats changes; F2 flow fields win over
 *       endpoint fields of the same name; F3 / F4 no cyber threats on physical
 *       couplings and on the physical world; F5 flows of transducers outside
 *       every boundary per interaction); gap template I-001 without the chip
 *       countermeasure M-CB-I-001 / V-CB-I-001, and matching the multiprocess
 *       weak value system_software (R-11, D5); later in 0.21 (hashes only):
 *       ChipBoundary F-1 (chipType se) and F-2 (side-channel protection marks
 *       countermeasures), one side-channel template per chip type (I-013 se,
 *       I-014 fpga, I-015 mcu — item 47), the measures of unreachable
 *       templates merged into their winners (item 48), a winner proposes the
 *       measures of the more general templates it displaces (item 49),
 *       transducer phases 2 – 4, a flow out of a physical boundary counts as
 *       a field cable while its location is unset (R-4), the EMB3D hardware
 *       templates (microarchitectural side channel, fault injection, USB
 *       electrical overstress — EMB-2a)
 *   3 — 0.22: a slot winner carries every matching gap template — its
 *       measures and its cause (`furtherCauses`, item 6 D1; in the examples
 *       embedded D-001 ← gap D-001, embedded S-002 ← gap S-001); later in
 *       0.22 (hashes only): gap I-008 / I-009 (item 6), D7 (an explicit gap
 *       takes its slot back from functional_block / airGapped), EMB-2b
 *       update templates (item 8: gap T-006 unpatchable device on an explicit
 *       `none`, T-004 on `manual_local` only with unset assumed so; gap D-002
 *       update-induced outage on an explicit automatic delivery), EMB-2b
 *       credential templates (gap S-002 / S-003 / S-004), embedded T-004
 *       without M-T-010 (item 9, D11: the measure belongs to the OT data
 *       flow, embedded T-011); touchscreen out of interface D-009, M-D-015
 *       split (new M-D-016, item 10, D12); one OT protocol list of 17 and
 *       embedded T-031 for read-only / write-only OT flows (items 9a / 9b, D13)
 *
 * One bump per release, at its first change of the generation: later changes
 * in the same (unreleased) release update the pinned hashes of the guard test
 * only — no released file carries an intermediate stamp.
 */
export const THREAT_CATALOG_VERSION = 3;

/** True when the method's stored threats were generated with an older catalogue. */
export function isCatalogOutdated(
  threats: Pick<ThreatData, "catalogStamp"> | null | undefined,
  method: StrideMethod,
): boolean {
  return storedCatalogVersion(threats, method) < THREAT_CATALOG_VERSION;
}

/** The stamp after a full (re)generation of `method` with the current catalogue. */
export function stampCatalog(
  stamp: ThreatCatalogStamp | undefined,
  method: StrideMethod,
): ThreatCatalogStamp {
  return { ...stamp, [method]: THREAT_CATALOG_VERSION };
}

/**
 * The oldest catalogue version among the methods whose stored GENERATED
 * threats are outdated — for surfaces outside the Threats tab (the phase
 * tooltip). Null when every method with generated threats is current.
 * Manual threats alone are nothing to re-evaluate.
 */
export function outdatedCatalog(
  threats: Pick<ThreatData, "catalogStamp" | "perElementTables" | "perInteractionTables"> | null | undefined,
): { stored: number; current: number; methods: StrideMethod[] } | null {
  if (!threats) return null;
  const tables = { "per-element": threats.perElementTables, "per-interaction": threats.perInteractionTables } as const;
  let oldest: number | null = null;
  // which methods — regenerating renews the active one only (Headlamp: per
  // element regenerated, the hint stayed for the per-interaction threats)
  const methods: StrideMethod[] = [];
  for (const method of ["per-element", "per-interaction"] as const) {
    const generated = (tables[method] ?? []).some((t) => t.threats.some((x) => x.source !== "manual"));
    if (!generated || !isCatalogOutdated(threats, method)) continue;
    const stored = storedCatalogVersion(threats, method);
    oldest = oldest === null ? stored : Math.min(oldest, stored);
    methods.push(method);
  }
  return oldest === null ? null : { stored: oldest, current: THREAT_CATALOG_VERSION, methods };
}
