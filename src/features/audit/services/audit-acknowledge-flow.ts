// ==================== AUDIT ACKNOWLEDGE FLOW (pure) ====================
// AVE v3, part 2 (0.21 progress item 36): "Acknowledge…" in the Verify panel =
// read `.tara/audit-acknowledged.json` → add one entry per finding (rule code,
// commit, file) with the rationale, who and when → serialize → write → a
// PATH-SCOPED, SIGNED `audit:` commit on that file. Only such a commit makes
// the entries count (applyAcknowledgements, trust rule) — an unsigned or
// non-audit change of the file is reported as ACK_UNTRUSTED.
//
// Same shape as audit-signer-flow (injected FileIO + the existing signed,
// path-scoped commit) — no second git path. Pure, no React.

import type { AuditConfig } from "../models/audit-types";
import { alwaysSignedConfig, SIGNING_KEY_REQUIRED, type SignerFlowDeps } from "./audit-signer-flow";
import type { GitCommitResult } from "../models/git-types";
import type { Finding } from "./verify/findings";
import {
  ACKNOWLEDGED_REL_PATH,
  acknowledgementKey,
  findingKey,
  isAcknowledgeable,
  parseAcknowledgements,
  serializeAcknowledgements,
  type Acknowledgement,
} from "./verify/acknowledgements";

export type AcknowledgeFlowDeps = SignerFlowDeps;

export type AcknowledgeFlowResult =
  | { ok: true; commit?: GitCommitResult; added: number }
  | { ok: false; error: string };

export interface AcknowledgeInput {
  repoRoot: string;
  config: AuditConfig;
  /** The findings of one panel row (same rule, same commit, one per file). */
  findings: readonly Finding[];
  rationale: string;
  /** ISO date of the acknowledgement; defaults to today. */
  at?: string;
}

/** Absolute path of the acknowledgement file in the repo. */
export function acknowledgedPathOf(repoRoot: string): string {
  const sep = repoRoot.includes("\\") ? "\\" : "/";
  return repoRoot.replace(/[/\\]+$/, "") + sep + ACKNOWLEDGED_REL_PATH.split("/").join(sep);
}

const pathOf = (f: Finding): string | undefined => (typeof f.context?.path === "string" ? f.context.path : undefined);

/** The commit subject: rule, short commit, and the number of files if more than one. */
export function acknowledgeSubject(entries: readonly Acknowledgement[]): string {
  const first = entries[0];
  const files = entries.filter((e) => e.path).length;
  return `audit: acknowledge ${first.id} at ${first.commit.slice(0, 10)}${files > 1 ? ` (${files} files)` : ""}`;
}

/**
 * The full commit message: the subject, then the rationale and the files, so
 * `git log` tells why without opening the JSON file (manual test 0.21 F1).
 * Only the subject is checked by the verification (`audit:` infra commit).
 */
export function acknowledgeMessage(entries: readonly Acknowledgement[]): string {
  const files = entries.map((e) => e.path).filter((p): p is string => !!p);
  return [
    acknowledgeSubject(entries),
    "",
    `Rationale: ${entries[0].rationale}`,
    ...(files.length > 0 ? ["", ...files.map((f) => `File: ${f}`)] : []),
  ].join("\n");
}

/**
 * Acknowledge the findings and commit the file. A finding already
 * acknowledged is not added twice; nothing new = no commit. A file the parser
 * reports problems in is not rewritten (the problem entries would be lost) —
 * the analyst fixes it first.
 */
export async function runAcknowledge(deps: AcknowledgeFlowDeps, input: AcknowledgeInput): Promise<AcknowledgeFlowResult> {
  const { repoRoot, config, findings } = input;
  const rationale = input.rationale.trim();
  if (!rationale) return { ok: false, error: "A rationale is required" };
  const { name, email } = config.author;
  if (!name || !email) return { ok: false, error: "Git author name and email are required" };
  if (findings.length === 0 || !findings.every(isAcknowledgeable)) {
    return { ok: false, error: "These findings cannot be acknowledged" };
  }
  const signed = alwaysSignedConfig(config);
  if (!signed) return { ok: false, error: SIGNING_KEY_REQUIRED };

  const absPath = acknowledgedPathOf(repoRoot);
  const raw = await deps.fileIO.read(absPath);
  const before: Acknowledgement[] = [];
  if (raw !== null && raw.trim()) {
    const { entries, problems } = parseAcknowledgements(raw);
    if (problems.length > 0) {
      return { ok: false, error: `${ACKNOWLEDGED_REL_PATH} has problems (${problems.join("; ")}) — fix it first` };
    }
    before.push(...entries);
  }

  const known = new Set(before.map(acknowledgementKey));
  const by = `${name} <${email}>`;
  const at = input.at ?? new Date().toISOString().slice(0, 10);
  const added: Acknowledgement[] = [];
  for (const f of findings) {
    const key = findingKey(f);
    if (known.has(key)) continue;
    known.add(key);
    const path = pathOf(f);
    added.push({ id: f.id, commit: f.commit!, ...(path ? { path } : {}), rationale, by, at });
  }
  if (added.length === 0) return { ok: true, added: 0 };

  try {
    await deps.fileIO.write(absPath, serializeAcknowledgements([...before, ...added]));
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : `Failed to write ${ACKNOWLEDGED_REL_PATH}` };
  }
  const rel = [ACKNOWLEDGED_REL_PATH];
  const staged = await deps.stage(rel);
  if (!staged.success) return { ok: false, error: staged.error ?? `Failed to stage ${ACKNOWLEDGED_REL_PATH}` };
  // ALWAYS signed and audit: — the verification trusts the file only so
  const committed = await deps.commit(acknowledgeMessage(added), signed, true, rel);
  if (!committed.success || !committed.data) {
    return { ok: false, error: committed.error ?? `Failed to commit ${ACKNOWLEDGED_REL_PATH}` };
  }
  return { ok: true, commit: committed.data, added: added.length };
}
