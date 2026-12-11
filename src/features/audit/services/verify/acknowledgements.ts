// ==================== AUDIT VERIFICATION — ACKNOWLEDGED FINDINGS ====================
// Roadmap 0.21 (user 2026-11-17, manual test of 0.19; moved from 0.20): old
// findings — unsigned commits from before signing was set up, files a script
// wrote — showed on every verification and failed it forever. An
// acknowledgement takes exactly ONE finding (rule code, commit, file) with a
// rationale, who and when. It lives in `.tara/audit-acknowledged.json`, next to
// the signer manifest, and reaches the trail only through a signed `audit:`
// commit — so acknowledging leaves a trace the verification itself checks.
//
// Rules (AVE v3):
//   - the file counts only when EVERY commit of the verified history that
//     changed it is an `audit:` commit without a trust error of its own
//     (unsigned, signer not authorized, signature not checkable); a file from
//     before the anchor counts not at all — otherwise ACK_UNTRUSTED and no
//     acknowledgement applies;
//   - an acknowledged finding stays in the result, marked `acknowledged`; it
//     does not fail the result — except with --strict (toResult);
//   - not acknowledgeable: a broken trust chain (anchor, manifest, signer not
//     authorized — that includes an invalid signature), an orphan commit, a
//     changed component snapshot, an engine error, the ACK_* findings
//     themselves, and anything without a commit (the working tree: REPO_DIRTY);
//   - new findings are never acknowledged automatically: an entry names one
//     commit, and an entry nothing matches is reported (ACK_UNUSED).
//
// Pure apart from the injected reader.

import type { CommitInfo, GitReader } from "./git-reader";
import { ALL_FINDING_IDS, makeFinding, type Finding, type FindingId } from "./findings";

export const ACKNOWLEDGED_REL_PATH = ".tara/audit-acknowledged.json";

/** Rule codes an acknowledgement can never cover — they are to be fixed. */
export const NOT_ACKNOWLEDGEABLE: ReadonlySet<FindingId> = new Set<FindingId>([
  "ANCHOR_NOT_FOUND",
  "ANCHOR_MISMATCH",
  "ANCHOR_SIGNER_NOT_MAINTAINER",
  "MANIFEST_NOT_MAINTAINER",
  "MANIFEST_NO_MAINTAINER",
  "MANIFEST_EMPTY",
  "SIG_BAD",
  "SIGNER_NOT_AUTHORIZED",
  "HISTORY_ORPHAN",
  "CMP_SNAPSHOT_HASH_MISMATCH",
  "ENGINE_ERROR",
  "ACK_INVALID",
  "ACK_NOT_ALLOWED",
  "ACK_UNTRUSTED",
  "ACK_UNUSED",
]);

/** The trust errors that make a commit unfit to carry the acknowledgements. */
const TRUST_ERRORS: ReadonlySet<FindingId> = new Set<FindingId>(["SIG_UNSIGNED", "SIG_BAD", "SIGNER_NOT_AUTHORIZED", "ENGINE_ERROR"]);

export interface Acknowledgement {
  /** The rule code. */
  id: FindingId;
  /** The full hash of the commit the finding is about. */
  commit: string;
  /** The file the finding names (context.path), when it names one. */
  path?: string;
  rationale: string;
  /** Who acknowledged it ("Name <email>"). */
  by: string;
  /** When (ISO date). */
  at: string;
}

export interface AcknowledgementFile {
  version: 1;
  acknowledgements: Acknowledgement[];
}

/** What an acknowledged finding carries in the result. */
export interface FindingAcknowledgement {
  rationale: string;
  by: string;
  at: string;
}

const KNOWN = new Set<string>(ALL_FINDING_IDS);
const text = (v: unknown): string | undefined => (typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined);

/** Parse the file; malformed entries are reported, never guessed. */
export function parseAcknowledgements(raw: string): { entries: Acknowledgement[]; problems: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { entries: [], problems: ["the file is not valid JSON"] };
  }
  const list = (json as { acknowledgements?: unknown })?.acknowledgements;
  if (!Array.isArray(list)) return { entries: [], problems: ["no \"acknowledgements\" list"] };
  const entries: Acknowledgement[] = [];
  const problems: string[] = [];
  list.forEach((e, i) => {
    const o = (e ?? {}) as Record<string, unknown>;
    const id = text(o.id);
    const commit = text(o.commit);
    const rationale = text(o.rationale);
    const by = text(o.by);
    const at = text(o.at);
    const missing = [
      !id && "id",
      !commit && "commit",
      !rationale && "rationale",
      !by && "by",
      !at && "at",
    ].filter(Boolean);
    if (missing.length > 0) {
      problems.push(`entry ${i + 1}: missing ${missing.join(", ")}`);
      return;
    }
    if (!KNOWN.has(id!)) {
      problems.push(`entry ${i + 1}: unknown rule code ${id}`);
      return;
    }
    const path = text(o.path);
    entries.push({ id: id as FindingId, commit: commit!, ...(path ? { path } : {}), rationale: rationale!, by: by!, at: at! });
  });
  return { entries, problems };
}

/** Serialize in a stable form (one trailing newline) — used by the Audit tab. */
export function serializeAcknowledgements(entries: readonly Acknowledgement[]): string {
  const file: AcknowledgementFile = {
    version: 1,
    acknowledgements: entries.map((e) => ({
      id: e.id,
      commit: e.commit,
      ...(e.path ? { path: e.path } : {}),
      rationale: e.rationale,
      by: e.by,
      at: e.at,
    })),
  };
  return JSON.stringify(file, null, 2) + "\n";
}

const pathOf = (f: Finding): string | undefined => {
  const p = f.context?.path;
  return typeof p === "string" ? p : undefined;
};

/** Can this finding be acknowledged at all? */
export function isAcknowledgeable(f: Finding): boolean {
  return !!f.commit && !NOT_ACKNOWLEDGEABLE.has(f.id);
}

/** The key of one finding: rule code, commit, file. */
export const acknowledgementKey = (x: { id: string; commit?: string; path?: string }): string =>
  `${x.id}|${x.commit ?? ""}|${x.path ?? ""}`;

export const findingKey = (f: Finding): string => acknowledgementKey({ id: f.id, commit: f.commit, path: pathOf(f) });

/**
 * Apply the acknowledgements of the verified tip to the findings. Returns the
 * findings with `acknowledged` set where an entry matches, followed by the
 * ACK_* findings about the file itself.
 */
export async function applyAcknowledgements(input: {
  reader: GitReader;
  tip: string;
  history: readonly CommitInfo[];
  findings: readonly Finding[];
}): Promise<Finding[]> {
  const { reader, tip, history, findings } = input;
  const raw = await reader.readFileAt(tip, ACKNOWLEDGED_REL_PATH);
  if (raw === null) return [...findings];

  // ── trust: who changed the file ────────────────────────────────────────
  const changers: CommitInfo[] = [];
  for (const c of history) {
    const changed = await reader.changedPaths(c.hash);
    if (changed.some((p) => p.path === ACKNOWLEDGED_REL_PATH)) changers.push(c);
  }
  const untrusted = changers.filter(
    (c) => !c.subject.startsWith("audit:") || findings.some((f) => f.commit === c.hash && TRUST_ERRORS.has(f.id)),
  );
  if (changers.length === 0 || untrusted.length > 0) {
    return [
      ...findings,
      makeFinding("ACK_UNTRUSTED", {
        ...(untrusted[0] ? { commit: untrusted[0].hash } : {}),
        context: { path: ACKNOWLEDGED_REL_PATH, commits: untrusted.map((c) => c.hash) },
        message:
          changers.length === 0
            ? `${ACKNOWLEDGED_REL_PATH} comes from before the audit anchor; its acknowledgements are not applied.`
            : `${ACKNOWLEDGED_REL_PATH} was changed by a commit that is not a signed, authorized audit: commit; its acknowledgements are not applied.`,
      }),
    ];
  }

  // ── the entries ────────────────────────────────────────────────────────
  const { entries, problems } = parseAcknowledgements(raw);
  const extra: Finding[] = problems.map((p) =>
    makeFinding("ACK_INVALID", { context: { path: ACKNOWLEDGED_REL_PATH, problem: p }, message: `${ACKNOWLEDGED_REL_PATH}: ${p}.` }),
  );
  const byKey = new Map<string, Acknowledgement>();
  for (const e of entries) {
    if (NOT_ACKNOWLEDGEABLE.has(e.id)) {
      extra.push(
        makeFinding("ACK_NOT_ALLOWED", {
          context: { path: ACKNOWLEDGED_REL_PATH, rule: e.id, acknowledgedCommit: e.commit },
          message: `${e.id} cannot be acknowledged — it is to be fixed (acknowledgement for ${e.commit.slice(0, 10)} ignored).`,
        }),
      );
      continue;
    }
    byKey.set(acknowledgementKey(e), e);
  }
  const used = new Set<string>();
  // no isAcknowledgeable() here: rules that cannot be acknowledged never reach
  // byKey, and an entry always names a commit, so a commit-less finding
  // (REPO_DIRTY) matches none
  const out = findings.map((f) => {
    const key = findingKey(f);
    const e = byKey.get(key);
    if (!e) return f;
    used.add(key);
    return { ...f, acknowledged: { rationale: e.rationale, by: e.by, at: e.at } };
  });
  for (const [key, e] of byKey) {
    if (used.has(key)) continue;
    extra.push(
      makeFinding("ACK_UNUSED", {
        context: { path: ACKNOWLEDGED_REL_PATH, rule: e.id, acknowledgedCommit: e.commit, ...(e.path ? { file: e.path } : {}) },
        message: `The acknowledgement of ${e.id} at ${e.commit.slice(0, 10)}${e.path ? ` (${e.path})` : ""} matches no finding — remove it.`,
      }),
    );
  }
  return [...out, ...extra];
}
