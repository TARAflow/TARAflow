// ==================== ISSUE TRACKERS ====================
// One description per issue tracker (design doc/design/InProgress/Integration/
// issue-tracker-adapters.md §4.4): the Integration tab builds its one form
// from it, and the main process picks the authorization scheme from it — the
// renderer never sees a token (§3.1). A new tracker is a row here plus its
// adapter, not a new tab.
//
// Pure, no imports: the Electron main process imports this file directly.

export type IssueTrackerId =
  | "jira" // Jira Cloud (id kept: project files store tool "jira")
  | "jira-server"
  | "azure-devops"
  | "github"
  | "gitlab"
  | "polarion"
  | "openproject";

/** How the main process turns account + secret into the request header. */
export type TrackerAuthScheme =
  | "basic-user-token" // Basic base64(user:token) — Jira Cloud
  | "basic-empty-user" // Basic base64(:token) — Azure DevOps PAT
  | "basic-apikey" // Basic base64(apikey:token) — OpenProject
  | "bearer" // Bearer token — Jira Server / DC, GitHub, Polarion
  | "private-token"; // PRIVATE-TOKEN: token — GitLab

/**
 * A tracker's description. The labels are the English defaults; the UI shows
 * them through i18n (integration.host.<id>, integration.user.<kind>,
 * integration.secret.<id> — features/integration/services/tracker-labels.ts).
 */
export interface IssueTrackerDescriptor {
  id: IssueTrackerId;
  label: string;
  /** Selectable in this release; the others are listed as coming. */
  available: boolean;
  /**
   * Built and tested against recorded answers, not yet against a real
   * instance (user 2026-11-03) — the form marks it "preview" until a real run
   * confirmed it.
   */
  preview?: boolean;
  /**
   * The release that brought it; for a tracker not available yet, the
   * release it is promised for — none when it is planned without a release
   * (the list shows "planned").
   */
  availableFrom?: string;
  hostLabel: string;
  /** Prefilled host, e.g. https://api.github.com. */
  defaultHost?: string;
  /** The user field, when the tracker authenticates a user + secret. */
  userField?: { label: string; kind: "email" | "username" };
  secretLabel: string;
  auth: TrackerAuthScheme;
  /**
   * The account a secret is bound to comes from the URL, not from a user
   * field: Azure DevOps names the organization in the path
   * (https://dev.azure.com/<org>) or the subdomain (<org>.visualstudio.com) —
   * the token is bound to host + organization (IT-8).
   */
  accountFromUrl?: "azure-organization";
}

export const ISSUE_TRACKERS: readonly IssueTrackerDescriptor[] = [
  {
    id: "jira",
    label: "Jira Cloud",
    available: true,
    availableFrom: "0.16",
    hostLabel: "Jira URL",
    userField: { label: "E-mail", kind: "email" },
    secretLabel: "API token",
    auth: "basic-user-token",
  },
  { id: "jira-server", label: "Jira Server / Data Center", available: true, preview: true, availableFrom: "0.18", hostLabel: "Jira URL", secretLabel: "Personal access token", auth: "bearer" },
  { id: "azure-devops", label: "Azure DevOps", available: true, preview: true, availableFrom: "0.18", hostLabel: "Organization URL", defaultHost: "https://dev.azure.com/", secretLabel: "Personal access token", auth: "basic-empty-user", accountFromUrl: "azure-organization" },
  { id: "github", label: "GitHub Issues", available: true, preview: true, availableFrom: "0.18", hostLabel: "API URL", defaultHost: "https://api.github.com", secretLabel: "Personal access token", auth: "bearer" },
  { id: "gitlab", label: "GitLab Issues", available: true, preview: true, availableFrom: "0.18", hostLabel: "GitLab URL", defaultHost: "https://gitlab.com", secretLabel: "Personal access token", auth: "private-token" },
  { id: "polarion", label: "Polarion", available: false, hostLabel: "Polarion URL", secretLabel: "Personal access token", auth: "bearer" },
  { id: "openproject", label: "OpenProject", available: true, preview: true, availableFrom: "0.18", hostLabel: "OpenProject URL", secretLabel: "API key", auth: "basic-apikey" },
];

export function issueTracker(id: string): IssueTrackerDescriptor | undefined {
  return ISSUE_TRACKERS.find((t) => t.id === id);
}

/**
 * The origin a token is bound to: https only, lower case, no path, no
 * trailing slash. null for anything else (decision §3.1 — the token never
 * goes to a host it was not saved for).
 */
export function normalizeTrackerHost(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * The Azure DevOps organization of a URL: the first path segment on
 * dev.azure.com, the subdomain of <org>.visualstudio.com; null otherwise.
 */
export function azureOrganizationOf(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    const host = u.hostname.toLowerCase();
    const org =
      host === "dev.azure.com"
        ? u.pathname.split("/").filter(Boolean)[0]
        : host.endsWith(".visualstudio.com")
          ? host.slice(0, -".visualstudio.com".length)
          : undefined;
    const value = org ? decodeURIComponent(org).toLowerCase() : "";
    return /^[a-z0-9][a-z0-9-]*$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * The account a secret is stored under: the user (lower case); for a tracker
 * that names the account in its URL (Azure DevOps) the organization; else
 * "default" for token-only trackers.
 */
export function trackerAccount(tracker: IssueTrackerDescriptor, user?: string, url?: string): string | null {
  if (tracker.accountFromUrl === "azure-organization") return azureOrganizationOf(url);
  if (!tracker.userField) return "default";
  const v = user?.trim().toLowerCase();
  return v ? v : null;
}

/** Keychain account of a tracker secret: tool, host and account — host-bound. */
export function trackerKeychainKey(tool: IssueTrackerId, host: string, account: string): string {
  return `integration:${tool}:${host}:${account}`;
}
