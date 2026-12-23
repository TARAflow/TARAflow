// ==================== LOCAL USER SETTINGS ====================
// Per-user values of a project that must not go into the shared .tara.json
// (user 2026-10-30): every team member commits under their own name and
// connects to the tracker with their own account. The file keeps what the
// team shares — audit provider, remote, branch, rounds, auth method, signing
// policy; tracker tool, URL, auth method, project, issue types, mapping.
//
// Local only (stripped by prepare-for-disk, kept here):
//   - audit.config.author                    per project
//   - audit.config.signing.sshSigningKeyPath / signing.keyId,
//     audit.config.gpg.keyId, audit.config.auth.sshKeyPath
//                                            per project — the key this user
//                                            signs / authenticates with (manual
//                                            test 2026-11-17: re-picked on every
//                                            open; the git-config hydration ran
//                                            for one of three load paths only)
//   - integration.lastSync                   per project
//   - connection.credentials.email/accountId,
//     connection.status / lastTested / lastError
//                                            per tracker and host — the same
//                                            account for every project there
// Secrets stay in the OS keychain (credential service), as before.
//
// Storage: localStorage (Electron renderer and browser alike).
//
// Precedence: the stored value wins over the in-memory one, which only fills
// in when nothing is stored — a file written before 0.16 still carries the
// values of whoever saved it; they are adopted once (rememberLocalSettings on
// opening) and leave the file with the next save. Edits go through
// rememberLocalSettings first, so the store and memory agree.

import { createDefaultAuditData } from "features/audit";
import type { Project } from "../models/project-types";

type Audit = Project["audit"];
type Integration = Project["integration"];
type Connection = NonNullable<NonNullable<Integration>["connection"]>;

interface ProjectLocal {
  auditAuthor?: { name: string; email: string };
  integrationLastSync?: string;
  /** The keys of this user (paths / ids — never the key material). */
  signingKeyPath?: string;
  signingKeyId?: string;
  gpgKeyId?: string;
  authSshKeyPath?: string;
}

/** The personal key fields of an audit config, where they live in it. */
const KEY_FIELDS = {
  signingKeyPath: (c: AuditConfigLike) => c?.signing?.sshSigningKeyPath,
  signingKeyId: (c: AuditConfigLike) => c?.signing?.keyId,
  gpgKeyId: (c: AuditConfigLike) => c?.gpg?.keyId,
  authSshKeyPath: (c: AuditConfigLike) => c?.auth?.sshKeyPath,
} as const;
type AuditConfigLike = NonNullable<Audit>["config"] | undefined;

interface TrackerLocal {
  email?: string;
  accountId?: string;
  status?: Connection["status"];
  lastTested?: string;
  lastError?: string;
}

const projectKey = (projectId: string) => `taraflow:local:project:${projectId}`;

/** One account per tracker and host; null without a URL (nothing to bind to). */
function trackerKey(connection: Connection | null | undefined): string | null {
  const url = connection?.credentials?.baseUrl?.trim();
  if (!connection || !url) return null;
  let host = url;
  try {
    host = new URL(url).origin;
  } catch {
    /* keep the raw value */
  }
  return `taraflow:local:tracker:${connection.tool}:${host.toLowerCase()}`;
}

function read<T>(key: string | null): T | undefined {
  if (!key) return undefined;
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function write(key: string | null, value: object): void {
  if (!key) return;
  try {
    const clean = Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== ""));
    if (Object.keys(clean).length === 0) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, JSON.stringify(clean));
  } catch {
    /* storage full or unavailable — the in-memory value still works */
  }
}

const filled = (author?: { name?: string; email?: string }) => !!author && (!!author.name || !!author.email);

/** Store the personal values of a project (an edit, or a file written before 0.16). */
export function rememberLocalSettings(
  projectId: string,
  audit: Audit,
  integration: Integration,
  {
    onlyMissing = false,
    shown,
  }: {
    onlyMissing?: boolean;
    /**
     * The audit block the tab showed before this edit (withLocalAudit of the
     * stored one). A key is forgotten only when it was shown and the edit
     * cleared it — not when it was never there: a file without an audit block
     * (an older commit restored by "Discard changes") opens with the default
     * config, and saving that dropped this user's key (manual test 0.21, C7).
     */
    shown?: Audit;
  } = {},
): void {
  const storedProject = read<ProjectLocal>(projectKey(projectId)) ?? {};
  const author = audit?.config?.author;
  const nextProject: ProjectLocal = { ...storedProject };
  if (filled(author) && !(onlyMissing && filled(storedProject.auditAuthor))) {
    nextProject.auditAuthor = { name: author!.name ?? "", email: author!.email ?? "" };
  }
  if (integration?.lastSync && !(onlyMissing && storedProject.integrationLastSync)) {
    nextProject.integrationLastSync = integration.lastSync;
  }
  for (const [field, of] of Object.entries(KEY_FIELDS) as [keyof typeof KEY_FIELDS, (c: AuditConfigLike) => string | undefined][]) {
    const value = of(audit?.config);
    if (value && !(onlyMissing && storedProject[field])) nextProject[field] = value;
    // The user cleared the field in the Audit tab (a rotated or removed key):
    // forget it, or withLocalAudit fills it in again at the next open (review
    // 2026-11-20). Only for an edit of the audit block — not when it is
    // adopted from a file or git config (onlyMissing), not for other updates
    // (no audit block).
    else if (!value && audit?.config && !onlyMissing && (shown === undefined || of(shown?.config))) delete nextProject[field];
  }
  write(projectKey(projectId), nextProject);

  const connection = integration?.connection;
  const key = trackerKey(connection);
  if (!key || !connection) return;
  const storedTracker = read<TrackerLocal>(key) ?? {};
  const fromMemory: TrackerLocal = {
    email: connection.credentials?.email,
    accountId: connection.credentials?.accountId,
    status: connection.status,
    lastTested: connection.lastTested,
    lastError: connection.lastError,
  };
  if (onlyMissing) {
    // Adopt a file's values only for a host this user has never connected to.
    if (storedTracker.email || storedTracker.status) return;
    if (!fromMemory.email && !fromMemory.accountId) return;
  }
  write(key, onlyMissing ? { ...storedTracker, ...fromMemory } : fromMemory);
}

/** The audit block with this user's values (the author is always an object). */
export function withLocalAudit(projectId: string, audit: Audit): Audit {
  if (!audit) return audit;
  const local = read<ProjectLocal>(projectKey(projectId));
  const stored = local?.auditAuthor;
  const wanted = stored ?? (filled(audit.config?.author) ? audit.config.author : { name: "", email: "" });
  // the same author by value keeps its object — no new audit block, no re-render
  const current = audit.config?.author;
  const author = current && current.name === wanted.name && current.email === wanted.email ? current : wanted;
  // This user's keys, whatever load path the project came by (the file
  // carries none of them).
  const config = audit.config;
  const signing =
    config?.signing && ((local?.signingKeyPath && !config.signing.sshSigningKeyPath) || (local?.signingKeyId && !config.signing.keyId))
      ? {
          ...config.signing,
          ...(config.signing.sshSigningKeyPath ? {} : local?.signingKeyPath ? { sshSigningKeyPath: local.signingKeyPath } : {}),
          ...(config.signing.keyId ? {} : local?.signingKeyId ? { keyId: local.signingKeyId } : {}),
        }
      : config?.signing;
  const gpg = config?.gpg && local?.gpgKeyId && !config.gpg.keyId ? { ...config.gpg, keyId: local.gpgKeyId } : config?.gpg;
  const auth = config?.auth && local?.authSshKeyPath && !config.auth.sshKeyPath ? { ...config.auth, sshKeyPath: local.authSshKeyPath } : config?.auth;
  if (config?.author === author && signing === config?.signing && gpg === config?.gpg && auth === config?.auth) return audit;
  return {
    ...audit,
    config: {
      ...config,
      author,
      ...(signing ? { signing } : {}),
      ...(gpg ? { gpg } : {}),
      ...(auth ? { auth } : {}),
    },
  };
}

/**
 * The audit block the Audit tab shows: the stored one with this user's values,
 * or — for a file without an audit block (never set up, or a commit restored
 * by "Discard changes") — the default block with them, when this machine has
 * any for the project. Before, such a file showed an empty author ("git
 * configuration incomplete") although this user's author and keys were kept
 * here (manual test 0.21, C7). The shared values (remote, branch, auth
 * method) are the file's and stay unset until configured.
 */
export function withLocalAuditOrDefault(projectId: string, audit: Audit): Audit {
  if (audit) return withLocalAudit(projectId, audit);
  const local = read<ProjectLocal>(projectKey(projectId));
  const hasLocal =
    !!local &&
    (filled(local.auditAuthor) || (Object.keys(KEY_FIELDS) as (keyof typeof KEY_FIELDS)[]).some((f) => !!local[f]));
  return hasLocal ? withLocalAudit(projectId, createDefaultAuditData() as NonNullable<Audit>) : audit;
}

/** The integration block with this user's account and connection state. */
export function withLocalIntegration(projectId: string, integration: Integration): Integration {
  if (!integration) return integration;
  const lastSync = read<ProjectLocal>(projectKey(projectId))?.integrationLastSync ?? integration.lastSync;
  const connection = integration.connection;
  if (!connection) return lastSync === integration.lastSync ? integration : { ...integration, lastSync };
  const stored = read<TrackerLocal>(trackerKey(connection)) ?? {};
  const credentials = connection.credentials
    ? {
        ...connection.credentials,
        ...(stored.email ?? connection.credentials.email ? { email: stored.email ?? connection.credentials.email } : {}),
        ...(stored.accountId ?? connection.credentials.accountId
          ? { accountId: stored.accountId ?? connection.credentials.accountId }
          : {}),
      }
    : connection.credentials;
  const lastTested = stored.lastTested ?? connection.lastTested;
  const lastError = stored.lastError ?? connection.lastError;
  return {
    ...integration,
    ...(lastSync ? { lastSync } : {}),
    connection: {
      ...connection,
      credentials,
      // No local state: this user has not connected yet (a teammate's file).
      status: stored.status ?? connection.status ?? "disconnected",
      ...(lastTested ? { lastTested } : {}),
      ...(lastError ? { lastError } : {}),
    },
  };
}
