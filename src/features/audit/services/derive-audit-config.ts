// ==================== DERIVE AUDIT CONFIG FROM GIT ====================
// Pre-fills the audit config from the opened git repo so the user doesn't
// retype what git already knows: remote URL + provider, author name/email,
// default branch, and signing (format/key). NON-DESTRUCTIVE — only fills fields
// that are still empty or at their package default; a value the user set is
// never overwritten.
//
// Split like the rest of the audit services: a thin reader over the bound
// GitService's `raw` (side-effecting) + a PURE merge (deriveAuditConfigFromGit)
// that is unit-tested without git. The reader targets the BOUND repo, so no
// path arg is needed (mirrors useAuditProtection's git.raw usage).
//
// Lives at: src/features/audit/services/derive-audit-config.ts

import type { GitOperationResult } from "../models/git-types";
import {
  DEFAULT_AUDIT_CONFIG,
  type AuditConfig,
  type GitProvider,
  type SigningFormat,
} from "../models/audit-types";

export interface GitConfigReader {
  raw: (args: string[]) => Promise<GitOperationResult<string>>;
}

export interface GitDerivedInfo {
  remoteUrl?: string;
  provider?: GitProvider;
  authorName?: string;
  authorEmail?: string;
  defaultBranch?: string;
  signing?: {
    format?: SigningFormat;
    enabled?: boolean;
    sshSigningKeyPath?: string;
    keyId?: string;
  };
}

// ── Pure helpers ─────────────────────────────────────────────────────────────

/** Infer the provider from a remote URL host. Unknown hosts → "generic". */
export function inferProviderFromUrl(url: string | undefined): GitProvider {
  if (!url) return "generic";
  const u = url.toLowerCase();
  if (u.includes("github.com")) return "github";
  if (u.includes("gitlab")) return "gitlab";
  if (u.includes("bitbucket")) return "bitbucket";
  // Azure DevOps (ssh.dev.azure.com / visualstudio.com), self-hosted, etc.
  return "generic";
}

/** An SSH remote: `ssh://…` or the scp form `user@host:path`. */
export function isSshRemote(url: string | undefined): boolean {
  if (!url) return false;
  const u = url.trim();
  return /^ssh:\/\//i.test(u) || /^[\w.-]+@[\w.-]+:(?!\/\/)/.test(u);
}

/** `origin/main` → `main`; passthrough for a bare branch; null stays null. */
function stripOriginPrefix(ref: string | null): string | undefined {
  if (!ref) return undefined;
  const m = /^origin\/(.+)$/.exec(ref.trim());
  return (m ? m[1] : ref.trim()) || undefined;
}

/** `user.signingkey` written as an SSH key: a path, a .pub, the key itself. */
const SSH_KEY_SHAPE = /^(key::|ssh-|ecdsa-sha2-|sk-)|[/\\]|\.pub$/i;

/**
 * The signing format git uses: `gpg.format` when set (ssh → ssh; openpgp /
 * x509 → gpg). Unset, git signs with OpenPGP — unless `user.signingkey` is
 * plainly an SSH key (a path, a .pub, `key::ssh-…`), which only the SSH
 * format can use; that intent is taken (0.21 item 38: unset used to mean
 * "ssh" for every key, so a GPG key id landed in the SSH path field).
 */
export function signingFormatOf(gpgFormat: string | null | undefined, signingKey: string | null | undefined): SigningFormat | undefined {
  if (gpgFormat) return gpgFormat === "ssh" ? "ssh" : "gpg";
  if (!signingKey) return undefined;
  return SSH_KEY_SHAPE.test(signingKey.trim()) ? "ssh" : "gpg";
}

/**
 * The signing block with the repository's git config filled in where the
 * project has no key (0.21 item 38, manual test 0.19): a key of either
 * format kept as it is; without any key, git's format and key are taken —
 * git signs with them anyway, so the field shows what is used. Before, the
 * format followed git only while signing was off, and the key only for the
 * project's format: a project on SSH with git on OpenPGP (or the other way
 * round) showed an empty field although every commit was signed. Never
 * enables signing.
 */
export function signingFromGit(
  current: NonNullable<AuditConfig["signing"]>,
  info: GitDerivedInfo["signing"],
): NonNullable<AuditConfig["signing"]> {
  const next = { ...current };
  if (!info) return next;
  if (!next.sshSigningKeyPath && !next.keyId && info.format) next.format = info.format;
  if (info.sshSigningKeyPath && !next.sshSigningKeyPath) next.sshSigningKeyPath = info.sshSigningKeyPath;
  if (info.keyId && !next.keyId) next.keyId = info.keyId;
  return next;
}

/** The key git config gives for this format — to say so at the field. */
export function gitSigningKeyFor(info: GitDerivedInfo["signing"], format: SigningFormat): string | undefined {
  return format === "ssh" ? info?.sshSigningKeyPath : info?.keyId;
}

// ── Reader (side-effecting, thin) ────────────────────────────────────────────

async function readValue(
  git: GitConfigReader,
  args: string[],
): Promise<string | null> {
  const res = await git.raw(args);
  if (!res.success) return null;
  const v = (res.data ?? "").trim();
  return v.length ? v : null;
}

/** Read git-derived defaults from the BOUND audit repo. Never throws. */
export async function readGitDerivedInfo(
  git: GitConfigReader,
): Promise<GitDerivedInfo> {
  const [remoteUrl, name, email, signingKey, gpgFormat, gpgSign, originHead] =
    await Promise.all([
      readValue(git, ["remote", "get-url", "origin"]),
      readValue(git, ["config", "user.name"]),
      readValue(git, ["config", "user.email"]),
      readValue(git, ["config", "user.signingkey"]),
      readValue(git, ["config", "gpg.format"]),
      readValue(git, ["config", "commit.gpgsign"]),
      readValue(git, ["rev-parse", "--abbrev-ref", "origin/HEAD"]),
    ]);

  const format = signingFormatOf(gpgFormat, signingKey);

  const signing: GitDerivedInfo["signing"] = {};
  if (format) signing.format = format;
  if (gpgSign != null) signing.enabled = gpgSign === "true";
  if (signingKey) {
    // SSH signing key is a path (or the key itself); GPG key is an id.
    if (format === "gpg") signing.keyId = signingKey;
    else signing.sshSigningKeyPath = signingKey;
  }

  return {
    remoteUrl: remoteUrl ?? undefined,
    provider: remoteUrl ? inferProviderFromUrl(remoteUrl) : undefined,
    authorName: name ?? undefined,
    authorEmail: email ?? undefined,
    defaultBranch: stripOriginPrefix(originHead),
    signing: Object.keys(signing).length ? signing : undefined,
  };
}

// ── Pure merge (unit-tested) ─────────────────────────────────────────────────

/** A field is "at default" if it still equals the package default value. */
function atDefault<K extends keyof AuditConfig>(
  current: AuditConfig,
  key: K,
): boolean {
  return current[key] === DEFAULT_AUDIT_CONFIG[key];
}

/**
 * Return a copy of `current` with empty / still-default fields filled from git.
 * Rules (never overwrite a user-set value):
 *   - remoteUrl / author.name / author.email: fill only when empty.
 *   - provider / defaultBranch: override only while still at the package default.
 *   - auth method: an SSH remote means SSH — set while the method is still the
 *     package default (PAT) and no PAT account is set (manual test 0.21, C7: a
 *     restored file without an audit block came back on PAT and warned).
 *   - signing: signingFromGit — without any key, git's format and key; does
 *     NOT auto-enable signing (the user toggles that) — pre-filling the key
 *     just makes enabling one click.
 */
export function deriveAuditConfigFromGit(
  current: AuditConfig,
  info: GitDerivedInfo,
): AuditConfig {
  const next: AuditConfig = {
    ...current,
    author: { ...current.author },
    signing: { ...(current.signing ?? DEFAULT_AUDIT_CONFIG.signing!) },
  };

  if (!current.remoteUrl && info.remoteUrl) next.remoteUrl = info.remoteUrl;
  if (info.provider && atDefault(current, "provider")) {
    next.provider = info.provider;
  }
  if (info.defaultBranch && atDefault(current, "defaultBranch")) {
    next.defaultBranch = info.defaultBranch;
  }
  if (
    isSshRemote(next.remoteUrl) &&
    current.auth.method === DEFAULT_AUDIT_CONFIG.auth.method &&
    !current.auth.patAccount
  ) {
    next.auth = { ...current.auth, method: "ssh" };
  }
  if (!current.author.name && info.authorName) {
    next.author.name = info.authorName;
  }
  if (!current.author.email && info.authorEmail) {
    next.author.email = info.authorEmail;
  }

  next.signing = signingFromGit(next.signing!, info.signing);

  return next;
}
