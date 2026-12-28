// ============ AUDIT VERIFICATION — COMMIT MESSAGE HELPERS (pure) ============
// Parse exactly what the commit-flow WRITES (audit-types.generateCommitMessage):
// a `[TARA] <round>` subject, a human body, and a trailing block of
// `Key: value` git trailers. Infra commits use an `audit:` subject and are
// exempt from the round schema. Pure — no git, no I/O.
//
// R-17 (0.22): a [TARA] commit may carry a reason per changed tab
// (`Changed-Tabs`, one `Reason` per tab, a reason line per tab in the body
// unless `Reasons: not-required` — models/commit-reasons.ts). The old format
// has none of them and stays valid; when present they must agree.

import { reasonTrailerProblems } from "../../models/commit-reasons";

export interface ParsedMessage {
  subject: string;
  /** The lines between the subject and the trailer block (R-17: the reason lines). */
  body: string[];
  trailers: Record<string, string[]>;
}

const TRAILER_RE = /^([A-Za-z][A-Za-z0-9-]*):[ \t]+(.*)$/;

export function parseCommitMessage(message: string): ParsedMessage {
  const lines = message.split(/\r?\n/);
  const subject = lines[0] ?? "";
  const block: string[] = [];
  // where the trailer block starts — the body ends before it. The managed
  // commit-msg hook reads the same block (awk, audit-repo-hooks.ts).
  let start = lines.length;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (line.trim() === "") {
      if (block.length) break;
      continue;
    }
    if (TRAILER_RE.test(line)) {
      block.unshift(line);
      start = i;
    } else break;
  }
  const body = lines.slice(1, Math.max(1, start));
  const trailers: Record<string, string[]> = {};
  for (const line of block) {
    const m = TRAILER_RE.exec(line);
    if (m) (trailers[m[1]] ??= []).push(m[2].trim());
  }
  return { subject, body, trailers };
}

export function isAuditSubject(subject: string): boolean {
  return /^audit:\s/.test(subject);
}

/**
 * The round of a `[TARA]` subject. Since 0.19 the subject may name the TARA
 * file after the round (`[TARA] <round> — <path>.tara.json`); the file is not
 * part of the round — it stays in the `Project-File` trailer. Only a suffix
 * ending in `.tara.json` is cut, so a custom round with a dash keeps its name.
 */
export function taraRound(subject: string): string | null {
  const m = /^\[TARA\]\s+(.+?)\s*$/.exec(subject);
  if (!m) return null;
  return m[1].replace(/\s+—\s+\S.*\.tara\.json$/i, "").trim() || m[1];
}

// ── Shared audit-message schema predicate (used by the check AND the hook) ────

/** Trailers the commit-flow always emits for a [TARA] round. */
export const REQUIRED_TARA_TRAILERS = [
  "Affected-Phases",
  "Batch-Size",
  "Author",
  "Date",
] as const;

export type AuditMessageProblem =
  | { kind: "bad-subject"; subject: string }
  | { kind: "missing-trailers"; missing: string[] }
  | { kind: "reason-mismatch"; problems: string[] };

/**
 * Validate ONE commit message against the audit schema. Returns [] when the
 * message is acceptable (an `audit:` infra commit, or a `[TARA] <round>` with
 * all required trailers and — when it gives reasons per tab — consistent
 * `Changed-Tabs` / `Reason` trailers). Pure — the engine check maps problems to Findings
 * (with a commit hash); the commit-msg hook maps them to stderr + exit code.
 * ONE definition of "valid audit message" for both.
 */
export function validateAuditMessage(message: string): AuditMessageProblem[] {
  const { subject, body, trailers } = parseCommitMessage(message);
  if (isAuditSubject(subject)) return [];
  if (taraRound(subject) === null) return [{ kind: "bad-subject", subject }];
  const out: AuditMessageProblem[] = [];
  const missing = REQUIRED_TARA_TRAILERS.filter((k) => !(k in trailers));
  if (missing.length) out.push({ kind: "missing-trailers", missing: [...missing] });
  const reasons = reasonTrailerProblems(trailers, body);
  if (reasons.length) out.push({ kind: "reason-mismatch", problems: reasons });
  return out;
}
