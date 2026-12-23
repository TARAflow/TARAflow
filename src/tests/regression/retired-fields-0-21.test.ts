// The last batch of retired fields (0.21, roadmap §3.2 R-5,
// doc/design/InProgress/Release/field-retirement-0-21-plan.md): asset fields
// read by nothing (D2, isSafetyFunction, the register's other "retire"
// fields) and two element fields. Dropped on load like the fields of 0.19,
// but a text or enum value is first kept as a line in the notes (RC-2,
// RC-3); plain booleans go without a line. The commit diff lists each drop
// once (RC-6), a verification of the file as read stays valid (RC-5), and
// the snapshots of imported components are not touched (RC-4).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Project } from "app/models/project-types";
import { dropRetiredAssetFields } from "app/services/drop-retired-asset-fields";
import { parseAndRepair } from "app/services/migration-service";
import { prepareForDisk } from "app/services/prepare-for-disk";
import { verificationStateHash, verificationStatus } from "app/services/verification-state";
import { diffService } from "features/audit/services/diff-service";
import { unlistedChangesOf } from "features/audit/services/unlisted-changes";
import { VERIFICATION_HASH_VERSION } from "shared";
import { RETIRED_ASSET_FIELDS, SAFETY_FUNCTION_TASK } from "shared/models/retired-asset-fields";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const VALUES_0_21 = {
  exposure: "internet",
  physicalAccessControl: "lock",
  location: "field",
  portability: "fixed",
  serviceType: "cloud",
  role: "admin",
  domain: "Medical",
  environmentalHazard: "none",
  uniquenessRationale: "Only prototype of the series",
};
const BOOLEANS_0_21 = { securityRelevant: true, isProtectionTarget: true, isUnique: true };

const asset = (properties: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ id: "a1", name: "A", assetGroup: "system", properties, ...extra });
const notesOf = (data: Any, i = 0): string | undefined => data.assets.assets[i].properties?.notes;

describe("retired fields 0.21 — the drop step", () => {
  it("text and enum values become note lines in list order, booleans go without a line", () => {
    const out: Any = dropRetiredAssetFields({ assets: { assets: [asset({ description: "d", ...BOOLEANS_0_21, ...VALUES_0_21 })] } });
    expect(notesOf(out)).toBe(
      [
        "Retired in 0.21: exposure = internet",
        "Retired in 0.21: physicalAccessControl = lock",
        "Retired in 0.21: location = field",
        "Retired in 0.21: portability = fixed",
        "Retired in 0.21: serviceType = cloud",
        "Retired in 0.21: role = admin",
        "Retired in 0.21: domain = Medical",
        "Retired in 0.21: environmentalHazard = none",
        "Retired in 0.21: uniquenessRationale = Only prototype of the series",
      ].join("\n"),
    );
    expect(out.assets.assets[0].properties).toEqual({ description: "d", notes: notesOf(out) });
  });

  it("isSafetyFunction: true becomes a task line, false goes without a line", () => {
    const out: Any = dropRetiredAssetFields({ assets: { assets: [asset({ isSafetyFunction: true }), asset({ isSafetyFunction: false, dataType: ["config"] })] } });
    expect(notesOf(out, 0)).toBe(SAFETY_FUNCTION_TASK);
    expect(SAFETY_FUNCTION_TASK).toBe("Retired in 0.21: marked as safety function — link the hazard it mitigates (mitigates edge)");
    expect(out.assets.assets[1].properties).toEqual({ dataType: ["config"] });
  });

  it("existing notes keep their text; the lines follow after a blank line", () => {
    const out: Any = dropRetiredAssetFields({ assets: { assets: [asset({ notes: "Owned by line 2.\n", role: "operator" })] } });
    expect(notesOf(out)).toBe("Owned by line 2.\n\nRetired in 0.21: role = operator");
  });

  it("a value on the asset record counts like one in properties; empty text gives no line", () => {
    const out: Any = dropRetiredAssetFields({ assets: { assets: [asset({ location: "" }, { exposure: "dmz" })] } });
    expect(out.assets.assets[0]).toEqual({ id: "a1", name: "A", assetGroup: "system", properties: { notes: "Retired in 0.21: exposure = dmz" } });
  });

  it("the DFD's asset mirror only loses the fields (re-derived from the store, never saved)", () => {
    const out: Any = dropRetiredAssetFields({ dfd: { elements: [], assets: [asset({ exposure: "internet", isSafetyFunction: true })] } });
    expect(out.dfd.assets[0].properties).toEqual({});
  });

  it("element fields: a text value becomes a line in the element's notes, other properties stay", () => {
    const out: Any = dropRetiredAssetFields({
      dfd: {
        elements: [
          { id: "e1", type: "ExternalEntity", properties: { entityType: "cloud_service", threatProfile: { category: "supply_chain", baseFeasibility: "very_low", rationale: "All devices affected" } } },
          { id: "i1", type: "Interface", properties: { notes: "Front panel.", implementedControls: { linkAuthentication: "pairing", mechanismDetail: "BLE LE Secure Connections" } } },
          { id: "i2", type: "Interface", properties: { implementedControls: { mechanismDetail: "  " } } },
          { id: "p1", type: "Process", properties: { threatProfile: "not an element field of a process" } },
        ],
      },
    });
    const [ee, if1, if2, p1] = out.dfd.elements;
    expect(ee.properties).toEqual({ entityType: "cloud_service", notes: "Retired in 0.21: threatProfile = supply_chain, very_low — All devices affected" });
    expect(if1.properties).toEqual({ notes: "Front panel.\n\nRetired in 0.21: mechanismDetail = BLE LE Secure Connections", implementedControls: { linkAuthentication: "pairing" } });
    expect(if2.properties).toEqual({ implementedControls: {} });
    expect(p1.properties).toEqual({ threatProfile: "not an element field of a process" });
  });

  it("pure: nothing to drop → the same object; embedded component snapshots are not touched", () => {
    const clean = { assets: { assets: [asset({ description: "d" })] }, dfd: { elements: [{ id: "e1", type: "ExternalEntity", properties: {} }] } };
    expect(dropRetiredAssetFields(clean)).toBe(clean);
    const components = { imports: [{ id: "imp1", snapshot: { assets: [asset({ exposure: "internet", isSafetyFunction: false })] }, contentHash: "ac3ab72ad377" }], instances: [] };
    const out: Any = dropRetiredAssetFields({ ...clean, assets: { assets: [asset({ role: "admin" })] }, components });
    expect(out.components).toBe(components);
  });
});

describe("retired fields 0.21 — a test file of schema 2 (threatProfile with the analyst's rationale, plan RC-3)", () => {
  const loaded = parseAndRepair(JSON.parse(readFileSync("src/tests/fixtures/SmokeDetector.tara.json", "utf-8")))!;

  it("the three external entities keep their rationale as a note line; the field is gone in memory and on disk", () => {
    const notes = loaded.dfd!.elements.filter((e) => e.type === "ExternalEntity").map((e) => (e.properties as Any)?.notes).filter((n) => typeof n === "string" && n.includes("threatProfile"));
    expect(notes).toEqual([
      "Retired in 0.21: threatProfile = adjacent_wireless, low — Zugang zum Brandmeldenetz erfordert physischen Zutritt",
      "Retired in 0.21: threatProfile = adjacent_wireless, low — WLAN-Zugang erfordert physische Nähe <50m",
      "Retired in 0.21: threatProfile = supply_chain, very_low — Sehr hoher Aufwand, aber alle Geräte betroffen",
    ]);
    expect(JSON.stringify(loaded.dfd!.elements)).not.toContain('"threatProfile"');
    expect(JSON.stringify(prepareForDisk(loaded))).not.toContain('"threatProfile"');
  });

  it("loading the saved file again adds nothing (the lines are written once)", () => {
    const again = parseAndRepair(JSON.parse(JSON.stringify(prepareForDisk(loaded))))!;
    expect(JSON.stringify(prepareForDisk(again).dfd)).toBe(JSON.stringify(prepareForDisk(loaded).dfd));
  });
});

/** A file as 0.20 wrote it: the current format, the retired values of 0.21 on two assets and an external entity (built once: the fixture's migration mints new ids). */
const LEGACY = ((): string => {
  const disk = prepareForDisk(parseAndRepair(JSON.parse(readFileSync("src/tests/fixtures/component-0.19/SmokeDetectorCase.tara.json", "utf-8")))!) as Any;
  disk.schemaVersion = 14;
  disk.assets.assets[0].properties = { ...disk.assets.assets[0].properties, ...VALUES_0_21, ...BOOLEANS_0_21 };
  disk.assets.assets[1].properties = { ...disk.assets.assets[1].properties, isSafetyFunction: true };
  const ee = disk.dfd.elements.find((e: Any) => e.type === "ExternalEntity");
  ee.properties = { ...ee.properties, threatProfile: { category: "local_physical", baseFeasibility: "low", rationale: "On site only" } };
  return JSON.stringify(disk);
})();

const detailsOf = (changes: ReturnType<typeof diffService.detectChanges>, field: string) =>
  changes.flatMap((p) => p.changes.flatMap((c) => (c.details ?? []).filter((d) => d.field === field)));

describe("retired fields 0.21 — commit diff and verification", () => {
  it("first commit after the upgrade: each dropped value once, nothing about them unlisted; the next commit nothing", () => {
    const previous = JSON.parse(LEGACY) as Project; // HEAD, read raw (audit-prev-state)
    const loaded = parseAndRepair(JSON.parse(LEGACY))!;
    for (const field of RETIRED_ASSET_FIELDS) expect(JSON.stringify(loaded.assets), field).not.toContain(`"${field}"`);

    const first = diffService.detectChanges(loaded, previous);
    for (const field of [...Object.keys(VALUES_0_21), ...Object.keys(BOOLEANS_0_21), "isSafetyFunction"]) {
      expect(detailsOf(first, field), field).toHaveLength(1);
      expect(detailsOf(first, field)[0].newValue, field).toBeUndefined();
    }
    expect(detailsOf(first, "exposure")[0]).toEqual({ field: "exposure", fieldLabel: "Exposure (retired)", oldValue: "internet", newValue: undefined, valueType: "string" });

    // the unlisted changes: the notes (one per asset / element), never a retired field by name
    const unlisted = unlistedChangesOf(previous, prepareForDisk(loaded), { listedByDiff: true }).changes.map((c) => c.path);
    for (const field of RETIRED_ASSET_FIELDS) expect(unlisted.filter((p) => p.endsWith(`.${field}`) || p.endsWith(`/${field}`)), field).toEqual([]);
    expect(unlisted.filter((p) => p.includes("notes"))).toHaveLength(2);

    const committed = JSON.parse(JSON.stringify(prepareForDisk(loaded))) as Project;
    const next = diffService.detectChanges(parseAndRepair(JSON.parse(JSON.stringify(committed)))!, committed);
    expect(RETIRED_ASSET_FIELDS.flatMap((f) => detailsOf(next, f))).toEqual([]);
  });

  it("a verification of the file as read stays verified after the drop (RC-5)", () => {
    const raw = JSON.parse(LEGACY);
    raw.cybersecurityConcept = {
      ...(raw.cybersecurityConcept ?? { goals: [], claims: [] }),
      verifications: [{ id: "v1", date: "2026-12-01", reviewer: "A", scope: ["tara"], result: "passed", stateHash: verificationStateHash(raw), hashVersion: VERIFICATION_HASH_VERSION }],
    };
    const loaded = parseAndRepair(raw)!;
    expect(loaded.cybersecurityConcept!.verifications![0].reconfirm).toBeUndefined();
    expect(verificationStatus(loaded.cybersecurityConcept!.verifications, verificationStateHash(loaded), "2026-12-02").kind).toBe("verified");
  });

  it("a machine project keeps the embedded snapshot of its component byte for byte (RC-4)", () => {
    const stored = JSON.parse(readFileSync("src/tests/fixtures/component-0.19/SmokeDetectorCase.snapshot-0.19.json", "utf-8"));
    expect(JSON.stringify(stored.snapshot)).toContain('"isSafetyFunction"');
    const machine = JSON.parse(LEGACY);
    machine.components = {
      imports: [{ id: "imp1", componentId: "smoke", name: "Smoke detector", source: { commitSha: "abc123", schemaVersion: 14 }, importedAt: "2026-11-20", methodology: { likelihoodMethod: "x", factors: [], hash: "000000000000" }, snapshot: stored.snapshot, contentHash: stored.contentHash }],
      instances: [],
    };
    const loaded = parseAndRepair(machine)!;
    expect(JSON.stringify(loaded.components!.imports[0].snapshot)).toBe(JSON.stringify(stored.snapshot));
    expect(loaded.components!.imports[0].contentHash).toBe(stored.contentHash);
  });
});
