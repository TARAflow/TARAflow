// src/tests/unit/features/audit/services/audit-acknowledge-flow.test.ts
//
// AVE v3, part 2 (0.21 item 36): "Acknowledge…" writes one entry per finding
// into .tara/audit-acknowledged.json and makes a SIGNED, path-scoped audit:
// commit — the only kind of change the verification trusts. Pure flow → fake
// FileIO + vi.fn git steps; the written file is read back by the engine's own
// parser.

import { describe, expect, it, vi } from "vitest";
import {
  acknowledgedPathOf,
  acknowledgeSubject,
  runAcknowledge,
  type AcknowledgeFlowDeps,
} from "features/audit/services/audit-acknowledge-flow";
import {
  ACKNOWLEDGED_REL_PATH,
  parseAcknowledgements,
  serializeAcknowledgements,
} from "features/audit/services/verify/acknowledgements";
import { makeFinding } from "features/audit/services/verify/findings";
import type { AuditConfig } from "features/audit/models/audit-types";

const REPO = "/repo";
const ABS = "/repo/.tara/audit-acknowledged.json";
const C1 = "c1aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const CONFIG = {
  author: { name: "Analyst", email: "a@example.com" },
  signing: { enabled: true, format: "ssh", sshSigningKeyPath: "~/.ssh/k.pub" },
} as unknown as AuditConfig;

function setup(initial?: string, over: Partial<AcknowledgeFlowDeps> = {}) {
  const store = new Map<string, string>();
  if (initial !== undefined) store.set(ABS, initial);
  const fileIO = {
    read: vi.fn(async (p: string) => (store.has(p) ? store.get(p)! : null)),
    write: vi.fn(async (p: string, c: string) => {
      store.set(p, c);
    }),
  };
  const stage = vi.fn(async () => ({ success: true as const }));
  const commit = vi.fn(async () => ({ success: true as const, data: { commit: "new" } as never }));
  const deps: AcknowledgeFlowDeps = { fileIO, stage, commit, ...over };
  return { deps, fileIO, stage, commit, store };
}

const unsigned = makeFinding("SIG_UNSIGNED", { commit: C1 });
const tcs = (path: string) => makeFinding("TCS_NONREPRODUCIBLE", { commit: C1, context: { path } });

describe("runAcknowledge", () => {
  it("signs even when the project file's switch is off — never an unsigned acknowledgement (manual test 0.21 F1)", async () => {
    const { deps, commit } = setup();
    const off = { ...CONFIG, signing: { enabled: false, format: "ssh", sshSigningKeyPath: "~/.ssh/k.pub" } } as AuditConfig;
    const res = await runAcknowledge(deps, { repoRoot: REPO, config: off, findings: [unsigned], rationale: "r", at: "2026-12-11" });
    expect(res.ok).toBe(true);
    expect(commit).toHaveBeenCalledWith(
      expect.stringContaining("audit: acknowledge"),
      { ...off, signing: { enabled: true, format: "ssh", sshSigningKeyPath: "~/.ssh/k.pub" } },
      true,
      [ACKNOWLEDGED_REL_PATH],
    );
  });

  it("no signing key: refused before anything is written", async () => {
    const { deps, fileIO, commit } = setup();
    const noKey = { ...CONFIG, signing: { enabled: true, format: "ssh" } } as AuditConfig;
    const res = await runAcknowledge(deps, { repoRoot: REPO, config: noKey, findings: [unsigned], rationale: "r" });
    expect(res).toEqual({ ok: false, error: expect.stringMatching(/signing key is required/) });
    expect(fileIO.write).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
  });

  it("writes the entry and makes a signed, path-scoped audit: commit", async () => {
    const { deps, store, stage, commit } = setup();
    const res = await runAcknowledge(deps, { repoRoot: REPO, config: CONFIG, findings: [unsigned], rationale: "  Before signing was set up. ", at: "2026-12-11" });
    expect(res).toEqual({ ok: true, commit: { commit: "new" }, added: 1 });
    const { entries, problems } = parseAcknowledgements(store.get(ABS)!);
    expect(problems).toEqual([]);
    expect(entries).toEqual([{ id: "SIG_UNSIGNED", commit: C1, rationale: "Before signing was set up.", by: "Analyst <a@example.com>", at: "2026-12-11" }]);
    expect(stage).toHaveBeenCalledWith([ACKNOWLEDGED_REL_PATH]);
    // the rationale in the body, so git log tells why (manual test 0.21 F1)
    expect(commit).toHaveBeenCalledWith(
      `audit: acknowledge SIG_UNSIGNED at ${C1.slice(0, 10)}\n\nRationale: Before signing was set up.`,
      CONFIG,
      true,
      [ACKNOWLEDGED_REL_PATH],
    );
  });

  it("one entry per file of the row; existing entries kept; an acknowledged finding is not added twice", async () => {
    const existing = serializeAcknowledgements([
      { id: "TCS_NONREPRODUCIBLE", commit: C1, path: "a.tara.json", rationale: "old", by: "X <x@example.com>", at: "2026-12-01" },
    ]);
    const { deps, store, commit } = setup(existing);
    const res = await runAcknowledge(deps, {
      repoRoot: REPO,
      config: CONFIG,
      findings: [tcs("a.tara.json"), tcs("b.tara.json"), tcs("c.tara.json")],
      rationale: "Written by the migration script.",
      at: "2026-12-11",
    });
    expect(res).toMatchObject({ ok: true, added: 2 });
    const { entries } = parseAcknowledgements(store.get(ABS)!);
    expect(entries.map((e) => `${e.path}:${e.rationale}`)).toEqual([
      "a.tara.json:old",
      "b.tara.json:Written by the migration script.",
      "c.tara.json:Written by the migration script.",
    ]);
    expect((commit.mock.calls[0] as unknown as [string])[0]).toBe(
      `audit: acknowledge TCS_NONREPRODUCIBLE at ${C1.slice(0, 10)} (2 files)\n\n` +
        "Rationale: Written by the migration script.\n\nFile: b.tara.json\nFile: c.tara.json",
    );
  });

  it("nothing new: no write, no commit", async () => {
    const existing = serializeAcknowledgements([{ id: "SIG_UNSIGNED", commit: C1, rationale: "r", by: "b", at: "2026-12-01" }]);
    const { deps, fileIO, commit } = setup(existing);
    const res = await runAcknowledge(deps, { repoRoot: REPO, config: CONFIG, findings: [unsigned], rationale: "again" });
    expect(res).toEqual({ ok: true, added: 0 });
    expect(fileIO.write).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
  });

  it("refuses: no rationale, no author, a finding that cannot be acknowledged, a broken file", async () => {
    const cases: Array<[Parameters<typeof runAcknowledge>[1], string | undefined, RegExp]> = [
      [{ repoRoot: REPO, config: CONFIG, findings: [unsigned], rationale: "   " }, undefined, /rationale/],
      [{ repoRoot: REPO, config: { author: { name: "", email: "a@example.com" } } as unknown as AuditConfig, findings: [unsigned], rationale: "r" }, undefined, /author/],
      [{ repoRoot: REPO, config: CONFIG, findings: [makeFinding("SIGNER_NOT_AUTHORIZED", { commit: C1 })], rationale: "r" }, undefined, /cannot be acknowledged/],
      [{ repoRoot: REPO, config: CONFIG, findings: [makeFinding("REPO_DIRTY", {})], rationale: "r" }, undefined, /cannot be acknowledged/],
      [{ repoRoot: REPO, config: CONFIG, findings: [], rationale: "r" }, undefined, /cannot be acknowledged/],
      [{ repoRoot: REPO, config: CONFIG, findings: [unsigned], rationale: "r" }, '{"acknowledgements":[{"id":"SIG_UNSIGNED"}]}', /fix it first/],
      [{ repoRoot: REPO, config: CONFIG, findings: [unsigned], rationale: "r" }, "{ not json", /fix it first/],
    ];
    for (const [input, initial, error] of cases) {
      const { deps, fileIO, commit } = setup(initial);
      const res = await runAcknowledge(deps, input);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toMatch(error);
      expect(fileIO.write).not.toHaveBeenCalled();
      expect(commit).not.toHaveBeenCalled();
    }
  });

  it("the same finding twice in one row is one entry", async () => {
    const { deps, store } = setup();
    const res = await runAcknowledge(deps, { repoRoot: REPO, config: CONFIG, findings: [unsigned, { ...unsigned }], rationale: "r", at: "2026-12-11" });
    expect(res).toMatchObject({ ok: true, added: 1 });
    expect(parseAcknowledgements(store.get(ABS)!).entries).toHaveLength(1);
  });

  it("an empty file counts as none", async () => {
    const { deps, store } = setup("\n");
    const res = await runAcknowledge(deps, { repoRoot: REPO, config: CONFIG, findings: [unsigned], rationale: "r", at: "2026-12-11" });
    expect(res).toMatchObject({ ok: true, added: 1 });
    expect(parseAcknowledgements(store.get(ABS)!).entries).toHaveLength(1);
  });

  it("a failing stage or commit fails cleanly", async () => {
    const a = setup(undefined, { stage: vi.fn(async () => ({ success: false as const, error: "index locked" })) });
    expect(await runAcknowledge(a.deps, { repoRoot: REPO, config: CONFIG, findings: [unsigned], rationale: "r" })).toEqual({ ok: false, error: "index locked" });
    expect(a.commit).not.toHaveBeenCalled();
    const b = setup(undefined, { commit: vi.fn(async () => ({ success: false as const, error: "gpg failed" })) });
    expect(await runAcknowledge(b.deps, { repoRoot: REPO, config: CONFIG, findings: [unsigned], rationale: "r" })).toEqual({ ok: false, error: "gpg failed" });
  });

  it("paths and subject", () => {
    expect(acknowledgedPathOf("/repo/")).toBe(ABS);
    expect(acknowledgedPathOf("C:\\repo")).toBe("C:\\repo\\.tara\\audit-acknowledged.json");
    expect(acknowledgeSubject([{ id: "TCS_NONREPRODUCIBLE", commit: C1, path: "a", rationale: "r", by: "b", at: "t" }])).toBe(
      `audit: acknowledge TCS_NONREPRODUCIBLE at ${C1.slice(0, 10)}`,
    );
  });
});
