// AVE v3 — acknowledged findings (roadmap 0.21, user 2026-11-17): an old
// finding acknowledged in .tara/audit-acknowledged.json, committed with a
// signed audit: commit, stays visible but does not fail the verification —
// except with --strict. Over the fake reader, end to end through the engine.
import { describe, it, expect } from "vitest";
import { verifyAudit } from "features/audit/services/verify/engine";
import { makePolicy } from "features/audit/services/verify/policy";
import {
  isAcknowledgeable,
  ACKNOWLEDGED_REL_PATH,
  NOT_ACKNOWLEDGEABLE,
  parseAcknowledgements,
  serializeAcknowledgements,
  type Acknowledgement,
} from "features/audit/services/verify/acknowledgements";
import { ALL_FINDING_IDS } from "features/audit/services/verify/findings";
import { FakeGitReader, type FakeCommitSpec } from "./git-reader-fake";
import { entryFromPubkey, serializeAllowedSigners } from "features/audit/services/audit-signer-manifest";

const MANIFEST = ".tara/allowed_signers";
const canon = (v: unknown) => JSON.stringify(v);
const M = serializeAllowedSigners([entryFromPubkey("u@example.com", "ssh-ed25519 KM", { maintainer: true })]);
const taraMsg = (round: string) =>
  `[TARA] ${round}\n\n- Changes:\n  - Threats: 1 items\n\n` + `Affected-Phases: Threats\nBatch-Size: 1\nAuthor: Tester\nDate: 2026-01-01T00:00:00Z`;

const ack = (over: Partial<Acknowledgement> = {}): Acknowledgement => ({
  id: "SIG_UNSIGNED",
  commit: "U",
  rationale: "Committed before signing was set up (2026-10).",
  by: "Analyst <a@example.com>",
  at: "2026-12-11",
  ...over,
});

/**
 * anchor A → U (unsigned round, two non-canonical files) → K (the
 * acknowledgement commit, `ackCommit` overrides) → optional extra commits.
 */
function repo(opts: { acks?: string | null; ackCommit?: Partial<FakeCommitSpec>; extra?: FakeCommitSpec[]; preAnchorAck?: boolean }) {
  const base = { [MANIFEST]: M, "a.tara.json": '{ "v": 1 }', "b.tara.json": '{ "v": 1 }' };
  const commits: FakeCommitSpec[] = [
    { hash: "P0", message: "seed", tree: { "a.tara.json": '{"v":0}', ...(opts.preAnchorAck ? { [ACKNOWLEDGED_REL_PATH]: opts.acks ?? "" } : {}) } },
    {
      hash: "A",
      parents: ["P0"],
      message: "audit: bootstrap signer manifest",
      tree: { [MANIFEST]: M, "a.tara.json": '{"v":0}', ...(opts.preAnchorAck ? { [ACKNOWLEDGED_REL_PATH]: opts.acks ?? "" } : {}) },
      signedBy: "KM",
    },
    { hash: "U", parents: ["A"], message: taraMsg("Detail Review"), tree: { ...base, ...(opts.preAnchorAck ? { [ACKNOWLEDGED_REL_PATH]: opts.acks ?? "" } : {}) }, signedBy: null },
  ];
  let tip = "U";
  if (opts.acks !== undefined && opts.acks !== null && !opts.preAnchorAck) {
    commits.push({
      hash: "K",
      parents: ["U"],
      message: "audit: acknowledge SIG_UNSIGNED at U",
      tree: { ...base, [ACKNOWLEDGED_REL_PATH]: opts.acks },
      signedBy: "KM",
      ...opts.ackCommit,
    });
    tip = "K";
  }
  for (const c of opts.extra ?? []) {
    commits.push({ ...c, parents: [tip] });
    tip = c.hash;
  }
  return new FakeGitReader({ commits, refs: { main: tip } });
}
const run = (reader: FakeGitReader, strict = false) =>
  verifyAudit({ reader, policy: makePolicy({ bootstrapAnchor: "A", ref: "main", strict }), canonicalize: canon });
const ids = (r: Awaited<ReturnType<typeof run>>) => r.findings.map((f) => `${f.id}${f.commit ? `@${f.commit}` : ""}${f.acknowledged ? "+ack" : ""}`);

describe("acknowledged findings (AVE v3)", () => {
  it("without the file: the unsigned commit and the two non-canonical files fail the result", async () => {
    const r = await run(repo({}));
    expect(r.result).toBe("fail");
    expect(ids(r)).toEqual(["SIG_UNSIGNED@U", "PRE_ANCHOR_COMMITS@A", "TCS_NONREPRODUCIBLE@U", "TCS_NONREPRODUCIBLE@U"]);
    expect(r.aveVersion).toBe(3);
  });

  it("acknowledged in a signed audit: commit — visible, marked, not failing; --strict still fails", async () => {
    const acks = serializeAcknowledgements([
      ack(),
      ack({ id: "TCS_NONREPRODUCIBLE", path: "a.tara.json", rationale: "Written by the 0.18 migration script." }),
      ack({ id: "TCS_NONREPRODUCIBLE", path: "b.tara.json", rationale: "Same script." }),
    ]);
    const r = await run(repo({ acks }));
    expect(r.result).toBe("pass");
    expect(ids(r)).toEqual(["SIG_UNSIGNED@U+ack", "PRE_ANCHOR_COMMITS@A", "TCS_NONREPRODUCIBLE@U+ack", "TCS_NONREPRODUCIBLE@U+ack"]);
    expect(r.findings[0].acknowledged).toEqual({ rationale: "Committed before signing was set up (2026-10).", by: "Analyst <a@example.com>", at: "2026-12-11" });
    expect(r.summary).toEqual({ error: 0, warning: 0, info: 1, acknowledged: 3 });

    const strict = await run(repo({ acks }), true);
    expect(strict.result).toBe("fail");
    expect(strict.summary).toEqual({ error: 3, warning: 0, info: 1, acknowledged: 3 });
  });

  it("one finding per entry: the file names the path — the other file stays open", async () => {
    const acks = serializeAcknowledgements([ack(), ack({ id: "TCS_NONREPRODUCIBLE", path: "a.tara.json" })]);
    const r = await run(repo({ acks }));
    expect(r.result).toBe("fail");
    const tcs = r.findings.filter((f) => f.id === "TCS_NONREPRODUCIBLE");
    expect(tcs.map((f) => [f.context?.path, !!f.acknowledged])).toEqual([
      ["a.tara.json", true],
      ["b.tara.json", false],
    ]);
    // an entry without the path does not cover a finding that names one
    const noPath = await run(repo({ acks: serializeAcknowledgements([ack(), ack({ id: "TCS_NONREPRODUCIBLE" })]) }));
    expect(noPath.findings.filter((f) => f.id === "TCS_NONREPRODUCIBLE" && f.acknowledged)).toHaveLength(0);
    expect(ids(noPath)).toContain("ACK_UNUSED");
  });

  it("new findings are never covered: an entry names one commit", async () => {
    const r = await run(
      repo({
        acks: serializeAcknowledgements([ack(), ack({ id: "TCS_NONREPRODUCIBLE", path: "a.tara.json" }), ack({ id: "TCS_NONREPRODUCIBLE", path: "b.tara.json" })]),
        extra: [{ hash: "V", message: taraMsg("Next"), tree: { [MANIFEST]: M, "a.tara.json": '{"v":2}', "b.tara.json": '{ "v": 1 }', [ACKNOWLEDGED_REL_PATH]: serializeAcknowledgements([ack(), ack({ id: "TCS_NONREPRODUCIBLE", path: "a.tara.json" }), ack({ id: "TCS_NONREPRODUCIBLE", path: "b.tara.json" })]) }, signedBy: null }],
      }),
    );
    expect(r.result).toBe("fail");
    expect(ids(r)).toContain("SIG_UNSIGNED@V");
  });

  it("the file changed by an unsigned commit, or by a signed one that is no audit: commit — nothing applies", async () => {
    const acks = serializeAcknowledgements([ack()]);
    const unsigned = await run(repo({ acks, ackCommit: { signedBy: null } }));
    expect(unsigned.result).toBe("fail");
    expect(ids(unsigned)).toContain("ACK_UNTRUSTED@K");
    expect(unsigned.findings.some((f) => f.acknowledged)).toBe(false);

    const round = await run(repo({ acks, ackCommit: { message: taraMsg("Sneaky") } }));
    expect(ids(round)).toContain("ACK_UNTRUSTED@K");
    expect(round.findings.some((f) => f.acknowledged)).toBe(false);

    // an unauthorized signer
    const stranger = await run(repo({ acks, ackCommit: { signedBy: "KX" } }));
    expect(ids(stranger)).toContain("ACK_UNTRUSTED@K");

    // a trusted file changed later by an unsigned commit
    const later = await run(
      repo({ acks, extra: [{ hash: "W", message: "audit: tweak", tree: { [MANIFEST]: M, "a.tara.json": '{ "v": 1 }', "b.tara.json": '{ "v": 1 }', [ACKNOWLEDGED_REL_PATH]: serializeAcknowledgements([ack(), ack({ commit: "W" })]) }, signedBy: null }] }),
    );
    expect(ids(later)).toContain("ACK_UNTRUSTED@W");
    expect(later.findings.some((f) => f.acknowledged)).toBe(false);
  });

  it("a file from before the anchor is not trusted", async () => {
    const r = await run(repo({ acks: serializeAcknowledgements([ack()]), preAnchorAck: true }));
    expect(ids(r)).toContain("ACK_UNTRUSTED");
    expect(r.findings.some((f) => f.acknowledged)).toBe(false);
  });

  it("not acknowledgeable: the trust chain, a snapshot change, a commit-less finding", async () => {
    const r = await run(
      repo({
        acks: serializeAcknowledgements([ack(), ack({ id: "SIGNER_NOT_AUTHORIZED", commit: "U" }), ack({ id: "REPO_DIRTY", commit: "U" })]),
      }),
    );
    expect(ids(r)).toContain("ACK_NOT_ALLOWED");
    expect(r.findings.find((f) => f.id === "ACK_NOT_ALLOWED")!.context).toMatchObject({ rule: "SIGNER_NOT_AUTHORIZED", acknowledgedCommit: "U" });
    // REPO_DIRTY has no commit: the entry matches nothing
    expect(r.findings.find((f) => f.id === "ACK_UNUSED")!.context).toMatchObject({ rule: "REPO_DIRTY" });
    for (const id of ["ANCHOR_MISMATCH", "MANIFEST_NOT_MAINTAINER", "SIGNER_NOT_AUTHORIZED", "HISTORY_ORPHAN", "CMP_SNAPSHOT_HASH_MISMATCH", "ENGINE_ERROR", "ACK_UNTRUSTED"] as const) {
      expect(NOT_ACKNOWLEDGEABLE.has(id), id).toBe(true);
    }
    for (const id of ["SIG_UNSIGNED", "TCS_NONREPRODUCIBLE", "MSG_SCHEMA", "HISTORY_NONLINEAR"] as const) {
      expect(NOT_ACKNOWLEDGEABLE.has(id), id).toBe(false);
    }
    expect([...NOT_ACKNOWLEDGEABLE].every((id) => ALL_FINDING_IDS.includes(id))).toBe(true);
  });

  it("isAcknowledgeable (the Audit tab's offer): a commit and an acknowledgeable rule", () => {
    expect(isAcknowledgeable({ id: "SIG_UNSIGNED", severity: "error", message: "", commit: "U" })).toBe(true);
    expect(isAcknowledgeable({ id: "SIG_UNSIGNED", severity: "error", message: "" })).toBe(false);
    expect(isAcknowledgeable({ id: "REPO_DIRTY", severity: "warning", message: "" })).toBe(false);
    expect(isAcknowledgeable({ id: "SIGNER_NOT_AUTHORIZED", severity: "error", message: "", commit: "U" })).toBe(false);
  });

  it("malformed entries and files are reported, never guessed", async () => {
    expect(parseAcknowledgements("{nope")).toEqual({ entries: [], problems: ["the file is not valid JSON"] });
    expect(parseAcknowledgements("{}").problems).toEqual(['no "acknowledgements" list']);
    const p = parseAcknowledgements(
      JSON.stringify({ acknowledgements: [{ id: "SIG_UNSIGNED", commit: "U", by: "x", at: "y" }, { ...ack(), id: "NOPE" }, ack({ path: " a.tara.json " })] }),
    );
    expect(p.problems).toEqual(["entry 1: missing rationale", "entry 2: unknown rule code NOPE"]);
    expect(p.entries).toEqual([ack({ path: "a.tara.json" })]);

    const r = await run(repo({ acks: "{nope" }));
    expect(ids(r)).toContain("ACK_INVALID");
    expect(r.result).toBe("fail");
  });

  it("serializes stably (version 1, one trailing newline) and round-trips", () => {
    const text = serializeAcknowledgements([ack({ path: "a.tara.json" })]);
    expect(text.endsWith("}\n")).toBe(true);
    expect(JSON.parse(text).version).toBe(1);
    expect(parseAcknowledgements(text)).toEqual({ entries: [ack({ path: "a.tara.json" })], problems: [] });
  });
});
