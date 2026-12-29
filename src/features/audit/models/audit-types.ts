// ==================== AUDIT TYPES ====================
// Core data models for the Audit/Version Control feature
// NO dependency on app - follows Dependency Inversion Principle

// Deep paths: the Electron build resolves shared/models/*, not the barrel.
import type { CybersecurityConcept, VerificationEntry, VerificationScope } from "shared/models/cybersecurity-concept-types";
import type { ItemDefinition } from "shared/models/item-definition-types";
import type { PhaseStatusMap } from "shared/models/common-types";
import { reasonBodyLines, reasonTrailerLines, type ReasonTab, type TabReason } from "./commit-reasons";
import type { ProjectReasonTemplate } from "./reason-templates";

// ==================== GIT PROVIDER ====================

export type GitProvider = "github" | "gitlab" | "bitbucket" | "generic";

export type SigningFormat = "gpg" | "ssh";

export interface SigningSettings {
  enabled: boolean;
  format: SigningFormat; // default "ssh" for new configs
  keyId?: string; // GPG key id
  sshSigningKeyPath?: string; // path to the SSH signing key
  hasStoredKey?: boolean;
}

export interface GitProviderDefinition {
  id: GitProvider;
  name: string;
  apiBaseUrl?: string;
  requiresToken: boolean;
  supportsSSH: boolean;
}

export const GIT_PROVIDERS: GitProviderDefinition[] = [
  {
    id: "github",
    name: "GitHub",
    apiBaseUrl: "https://api.github.com",
    requiresToken: true,
    supportsSSH: true,
  },
  {
    id: "gitlab",
    name: "GitLab",
    apiBaseUrl: "https://gitlab.com/api/v4",
    requiresToken: true,
    supportsSSH: true,
  },
  {
    id: "bitbucket",
    name: "Bitbucket",
    apiBaseUrl: "https://api.bitbucket.org/2.0",
    requiresToken: true,
    supportsSSH: true,
  },
  {
    id: "generic",
    name: "Generic Git",
    requiresToken: false,
    supportsSSH: true,
  },
];

// ==================== AUTHENTICATION ====================

export type AuthMethod = "pat" | "ssh";

export interface GitAuthConfig {
  method: AuthMethod;
  /** Personal Access Token (stored in Keytar) */
  patAccount?: string; // Account identifier for Keytar
  /** SSH Key path */
  sshKeyPath?: string;
}

// ==================== GPG SIGNING ====================

export interface GPGConfig {
  enabled: boolean;
  /** GPG Key ID (e.g., "ABCD1234") */
  keyId?: string;
  /** Whether private key is stored in Keytar */
  hasStoredKey?: boolean;
}

// ==================== ROUND NAMES ====================

/**
 * Predefined round/stage names for commit messages.
 *
 * `label` is the CANONICAL, language-independent text: it is what lands in the
 * `[TARA] <round>` commit subject, so the trail stays stable regardless of the
 * app's UI language. Default rounds carry a fixed English label; custom rounds
 * carry the single label the user typed (never translated). For DISPLAY, only
 * default rounds are localized (via i18n key `audit.rounds.<id>`); custom
 * rounds are shown verbatim — see `roundDisplayLabel`.
 */
export interface RoundName {
  id: string;
  /** Canonical, language-independent commit label (also the i18n fallback). */
  label: string;
  isCustom: boolean;
}

export const DEFAULT_ROUND_NAMES: RoundName[] = [
  { id: "initial", label: "Initial Assessment", isCustom: false },
  { id: "detail", label: "Detail Review", isCustom: false },
  { id: "refinement", label: "Refinement", isCustom: false },
  { id: "final", label: "Final Decision", isCustom: false },
  // TARA verification (ISO/SAE 21434 RQ-09-07, plan Phase 4, decision 25)
  { id: "verification", label: "Verification", isCustom: false },
];

// ==================== AUDIT CONFIGURATION ====================

export interface AuditConfig {
  /** Git Provider */
  provider: GitProvider;

  /** Remote Repository URL */
  remoteUrl?: string;

  /** Default Branch (e.g., 'main', 'master') */
  defaultBranch: string;

  /** Author Info */
  author: {
    name: string;
    email: string;
  };

  /** Authentication */
  auth: GitAuthConfig;

  /** GPG Signing */
  gpg: GPGConfig;

  /** Custom Round Names */
  customRoundNames: RoundName[];

  /** Unified signing config (gpg|ssh). Falls back to legacy `gpg` when absent. */
  signing?: SigningSettings;

  /**
   * After how many days a TARA verification counts as outdated (ISO/SAE 21434
   * plan Phase 4, decision 25). Absent = 90. Project policy, kept on disk.
   */
  verificationMaxAgeDays?: number;

  /**
   * R-17 (0.22): the project's own reason templates for the commit dialog,
   * next to the defaults — the text as written (not translated), the
   * category a default one or `x-<name>`. Optional, never written as a
   * default. Project policy, kept on disk (and listed by the audit diff).
   */
  reasonTemplates?: ProjectReasonTemplate[];

  /**
   * R-17 (0.22): a reason per changed tab is required. Absent = true. Off:
   * the reasons are optional and the message says `Reasons: not-required`.
   */
  reasonsRequired?: boolean;
}

export const DEFAULT_AUDIT_CONFIG: AuditConfig = {
  provider: "github",
  defaultBranch: "main",
  author: {
    name: "",
    email: "",
  },
  auth: {
    method: "pat",
  },
  gpg: {
    enabled: false,
  },
  customRoundNames: [],
  signing: { enabled: false, format: "ssh" },
};

// ==================== COMMIT STATE ====================

export interface CommitState {
  /** Git commit hash */
  commitHash: string;

  /** Commit timestamp */
  commitDate: string;

  /** Branch name */
  branchName: string;

  /** Commit message */
  message: string;

  /** Round name used */
  roundName?: string;

  /** Affected phases */
  affectedPhases: string[];

  /** Batch size (number of changed items) */
  batchSize: number;
}

// ==================== COMMIT HISTORY ====================

export interface CommitHistoryEntry {
  hash: string;
  date: string;
  author: string;
  message: string;
  branch: string;
  affectedPhases: string[];
  batchSize: number;
}

// ==================== PHASE CHANGES ====================

export type ChangeType = "added" | "modified" | "deleted";

/**
 * What kind of DFD change (leveled-dfd design §11.3): the logical model
 * (semantic), the drawing only (graphical), the page tree (structural), or a
 * cell's identity. Set for DFD changes; other phases leave it out.
 */
export type ChangeCategory = "semantic" | "graphical" | "structural" | "identity";

export interface ChangeItem {
  type: ChangeType;
  id: string;
  name: string;
  /**
   * The id is internal (a uuid, "R-<uuid>", "section:…"): the commit line and
   * the diff view name the record by `name` alone, which carries the id the
   * analyst knows ("R-P1-T-1 (T)", "DA-001 Sensor firmware") — 0.21 item 39.
   */
  internalId?: boolean;
  description: string;
  details?: ChangeDetail[];
  category?: ChangeCategory;
  /**
   * The tab the change belongs to, when the phase does not say it — the
   * fields the DiffService does not cover, by their path (R-17,
   * models/change-tabs.ts). Not written into the message.
   */
  tab?: ReasonTab;
}

export interface ChangeDetail {
  field: string;
  fieldLabel: string;
  oldValue: any;
  newValue: any;
  valueType: "string" | "number" | "boolean" | "array" | "object";
}

export interface PhaseChanges {
  phase: string;
  phaseLabel: string;
  changeCount: number;
  changes: ChangeItem[];
}

// ==================== COMMIT MESSAGE DATA ====================

export interface CommitMessageData {
  round: string; // Round name (e.g. "Detail Review")
  /** Project display name — distinguishes commits when a repo holds several. */
  projectName?: string;
  /** Stable project id — the machine-readable half of the distinguisher. */
  projectId?: string;
  /**
   * The project file, relative to the repository root (POSIX separators):
   * with several TARA files in one repository the subject says which one a
   * commit is for (`git log --oneline`), the trailer `Project-File` keeps it
   * machine-readable.
   */
  projectFile?: string;
  batchSize: number; // Total number of changed items
  affectedPhases: string[]; // Phase names
  changes: PhaseChanges[]; // Detailed changes
  author: string; // Git author name
  reviewer?: string; // Optional reviewer name
  /**
   * R-17 (0.22): the reason per changed tab. Given → the message carries a
   * reason line per tab, `Changed-Tabs` and one `Reason` trailer per tab
   * instead of the change list; absent → the change list as before (until
   * the commit dialog asks for reasons).
   */
  reasons?: TabReason[];
  /**
   * The obligation to give a reason is switched off (audit configuration):
   * the message says so with `Reasons: not-required` — an auditor tells it
   * from a forgotten reason.
   */
  reasonsNotRequired?: boolean;
}

// ==================== AUDIT DATA ====================

export interface AuditData {
  /** Configuration */
  config: AuditConfig;

  /** Last successful commit state */
  lastCommitState?: CommitState;

  /** Commit history (optional, for future enhancement) */
  commitHistory?: CommitHistoryEntry[];

  /** Last modified timestamp */
  lastModified: string;
}

// ==================== AUDIT PROJECT INTERFACE ====================
export type ProjectStatus = "draft" | "in-progress" | "review" | "complete";
export type StrideMethod = "per-element" | "per-interaction";

export interface AuditProjectData {
  id: string;
  name: string;
  /** Absolute path of the .tara.json on THIS machine — needed for audit-repo
   *  discovery (bindProject / .gitattributes). Runtime-only, never persisted. */
  filePath?: string;
  audit: AuditData | null;
  phaseStatus: PhaseStatusMap;

  // For change detection (full project snapshot)
  info: any;
  hazards: any;
  dfd: any;
  assets: any;
  threats: any;
  risks: any;
  attackTrees: any;
  /**
   * Imported components (schema 14) — diffed and named in the commit message
   * like the other blocks. Missing here, the diff compared "no components"
   * with the committed file and reported the import as removed (manual test
   * 2026-11-17), and a first commit of an import named no component.
   */
  components?: any;
  /** Item Definition and goals / claims / verifications — diffed and committed too. */
  itemDefinition?: ItemDefinition;
  cybersecurityConcept?: CybersecurityConcept;
  /**
   * TARA verification (plan Phase 4, decision 25), derived by the app layer:
   * the hash of the current analysis content and the open findings per point
   * of RQ-09-07 (the checklist of a new entry).
   */
  verification?: {
    currentStateHash: string;
    checklist: { scope: VerificationScope; open: number }[];
    /** Project version recorded with an entry. */
    projectVersion?: string;
  };

  lastModified: string;

  // Additional fields to satisfy Project interface
  currentPhase?: number;
  strideMethod?: StrideMethod | null;
  methodSelected?: boolean;
  settings?: any;
  status?: ProjectStatus;
  documentation?: any;
  integration?: any;
}

// ==================== AUDIT UPDATE RESULT ====================

export interface AuditUpdateResult {
  audit: AuditData;
  phaseStatus: PhaseStatusMap;
  lastModified: string;
  /**
   * The update after a commit: the commit state only (it is not written to
   * disk). A project whose file has no audit block keeps none — writing one
   * changed the file right after its commit (0.21 examples: every example
   * needed a second commit).
   */
  commitStateOnly?: boolean;
}

// ==================== AUDIT TAB PROPS ====================

export interface AuditTabProps {
  project: AuditProjectData;
  onUpdate: (updates: AuditUpdateResult) => void;
  /** Record / remove TARA verification entries; absent = no verification panel. */
  onVerificationsChange?: (entries: VerificationEntry[]) => void;
  onDirtyChange?: (isDirty: boolean) => void;
  /**
   * 0.21 item 43: load the project again from its file (after the file was
   * restored to its committed state). Absent = no "Discard changes".
   */
  onReloadFromDisk?: () => Promise<void>;
  /**
   * R-17 step 4a: the two versions of a commit's file (history, "Changes of
   * this commit") into today's model — the app's migrations (feature
   * independence). Absent = compared as committed.
   */
  migrateProjectFile?: MigrateCommitPair;
}

/**
 * The two versions of a commit's file → the projects to compare (R-17 step
 * 4a; the app's migrations). Generic so this model stays free of the app's
 * types — the electron build reads it (services/audit-history narrows it to
 * Project).
 */
export type MigrateCommitPair<P = object> = (before: unknown | null, after: unknown) => { before: P | null; after: P | null };

// ==================== GIT VALIDATION ====================

export interface GitValidation {
  isConfigured: boolean;
  errors: string[];
  warnings: string[];
  canCommit: boolean;
  canPush: boolean;
}

// ==================== BRANCH INFO ====================

export interface BranchInfo {
  name: string;
  current: boolean;
  commit: string;
  label: string; // Display label
}

// ==================== COMMIT OPTIONS ====================

export interface CommitOptions {
  /** Branch name (auto-generated or custom) */
  branchName: string;

  /** Create new branch? */
  createBranch: boolean;

  /** Commit message */
  message: string;

  /** Round name */
  roundName: string;

  /** Sign commit with GPG? */
  signCommit: boolean;

  /** Push after commit? */
  pushAfterCommit: boolean;

  /** Reviewer name (optional) */
  reviewer?: string;
}

// ==================== HELPER FUNCTIONS ====================

/**
 * How a change line names its record: as the analyst knows it. An internal
 * id is left out (0.21 item 39, manual test 0.20: "R-fded5d2a-…: R-P1-T-1
 * (T)"); an id the analyst knows ("DF-9", "DA-001") stays in front.
 */
export function changeLineLabel(change: Pick<ChangeItem, "id" | "name" | "internalId">): string {
  if (change.internalId) return change.name || change.id;
  return change.name ? `${change.id}: ${change.name}` : change.id;
}

/**
 * A detail value as commit-message text: "—" for nothing, a list joined by
 * ", ", an object as "key=value" pairs (before, "[object Object]" — manual
 * test F3/F5 2026-12-23: a DFD threat profile, a component's source).
 */
export function formatDetailValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (Array.isArray(v)) return v.length === 0 ? "—" : v.map(formatDetailValue).join(", ");
  if (typeof v === "object") {
    const pairs = Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x !== null && x !== undefined && x !== "")
      .map(([k, x]) => `${k}=${typeof x === "object" ? JSON.stringify(x) : String(x)}`);
    return pairs.length === 0 ? "—" : pairs.join(", ");
  }
  return String(v);
}

/** Longer values are not written into the commit message — the file diff has them. */
const MESSAGE_VALUE_MAX = 60;

/** A list value — an array, or a JSON array kept as a string (threat mitigations). */
function asList(v: unknown): unknown[] | null {
  if (Array.isArray(v)) return v;
  if (typeof v === "string" && v.trimStart().startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function listItemKey(x: unknown): string {
  if (x === null || x === undefined) return "";
  if (typeof x !== "object") return String(x);
  const o = x as Record<string, unknown>;
  const id = o.id ?? o.mitigationId ?? o.verificationId ?? o.key;
  return id !== undefined && id !== null ? String(id) : JSON.stringify(o);
}

/** A detail as the commit message carries it: a line of its own, or a field whose text changed. */
type CommitDetail = { line: string } | { textChanged: string };

function commitDetail(label: string, oldValue: unknown, newValue: unknown): CommitDetail | null {
  const o = formatDetailValue(oldValue);
  const n = formatDetailValue(newValue);
  if (o === n) return null;
  const ol = asList(oldValue ?? []);
  const nl = asList(newValue ?? []);
  if (ol && nl && JSON.stringify(ol) === JSON.stringify(nl)) return null; // "[]" and [] are the same list
  const ofObjects = (l: unknown[] | null) => !!l?.some((x) => x !== null && typeof x === "object");
  // a list of records (mitigations, verifications) by the ids it gained and lost
  if (ol && nl && (ofObjects(ol) || ofObjects(nl) || o.length > MESSAGE_VALUE_MAX || n.length > MESSAGE_VALUE_MAX)) {
    const ok = new Set(ol.map(listItemKey));
    const nk = new Set(nl.map(listItemKey));
    const parts = [
      ...[...nk].filter((k) => !ok.has(k)).map((k) => `+${k}`),
      ...[...ok].filter((k) => !nk.has(k)).map((k) => `-${k}`),
    ];
    return parts.length > 0 ? { line: `${label}: ${parts.join(", ")}` } : { textChanged: label };
  }
  if (o.length <= MESSAGE_VALUE_MAX && n.length <= MESSAGE_VALUE_MAX) return { line: `${label}: ${o} → ${n}` };
  return { textChanged: label };
}

/**
 * The detail lines of one change in the commit message — only what is needed
 * (user 2026-12-24: the SmokeDetector message had 288 KB, full description
 * texts and raw mitigation JSON). Short values old → new (ratings, factors,
 * status); a list of records by the ids it gained (+) and lost (-); long
 * texts only by name, together in one "Text changed:" line — the file diff
 * has the text.
 */
export function commitDetailLines(details: ReadonlyArray<{ fieldLabel: string; oldValue?: unknown; newValue?: unknown }>): string[] {
  const lines: string[] = [];
  const texts: string[] = [];
  for (const d of details) {
    if (d.oldValue === d.newValue) continue;
    const c = commitDetail(d.fieldLabel, d.oldValue, d.newValue);
    if (!c) continue;
    if ("line" in c) lines.push(c.line);
    else texts.push(c.textChanged);
  }
  if (texts.length > 0) lines.push(`Text changed: ${texts.join(", ")}`);
  return lines;
}

/** Up to this many changes a phase lists each change with its details; more are grouped. */
const GROUP_FROM = 10;
/** A group names this many items; the rest is counted (the file diff has them). */
const GROUP_IDS_MAX = 20;

/** The short name of a changed item in a group: the id the analyst knows. */
function shortChangeId(change: Pick<ChangeItem, "id" | "name" | "internalId">): string {
  if (!change.internalId) return change.id;
  // "R-P1-T-1 (T)", "DA-001 Sensor" → the id in front; a name without one
  // ("Threat catalogue") stays whole
  const first = change.name?.split(/[\s:]/)[0] ?? "";
  return /\d/.test(first) ? first : change.name || change.id;
}

/**
 * The changes of one phase, grouped: items whose same fields changed form one
 * line "~ 412× Text changed: Threat Description, Attack Description" with
 * their ids below. A detail that is the same for every item of the group
 * ("properties.tlsTermination: — → none") is shown with its values, one that
 * differs by its field name only.
 */
export function groupedChangeLines(changes: readonly ChangeItem[]): string[] {
  const fieldOf = (line: string) => (line.startsWith("Text changed: ") ? line : line.slice(0, line.indexOf(": ")));
  const groups = new Map<string, { type: ChangeType; category?: string; fields: string[]; lines: string[][]; ids: string[]; items: ChangeItem[] }>();
  for (const change of changes) {
    const lines = commitDetailLines(change.details ?? []);
    const fields = lines.map(fieldOf);
    const key = [change.type, change.category ?? "", ...fields].join("\u0000");
    let g = groups.get(key);
    if (!g) {
      g = { type: change.type, category: change.category, fields, lines: [], ids: [], items: [] };
      groups.set(key, g);
    }
    g.lines.push(lines);
    g.ids.push(shortChangeId(change));
    g.items.push(change);
  }
  const out: string[] = [];
  for (const g of [...groups.values()].sort((a, b) => b.ids.length - a.ids.length)) {
    const prefix = g.type === "added" ? "+" : g.type === "deleted" ? "-" : "~";
    const category = g.category ? ` [${g.category}]` : "";
    if (g.items.length === 1) {
      // a group of one: the change as without grouping
      out.push(`    ${prefix} ${changeLineLabel(g.items[0])}${category}`);
      for (const line of g.lines[0]) out.push(`        ${line}`);
      continue;
    }
    const what = g.fields
      .map((f, i) => (g.lines.every((l) => l[i] === g.lines[0][i]) ? g.lines[0][i] : f))
      .join("; ");
    const plain = g.type === "added" ? "added" : g.type === "deleted" ? "removed" : "changed";
    out.push(`    ${prefix} ${g.ids.length}×${category} ${what || plain}`);
    const shown = g.ids.slice(0, GROUP_IDS_MAX).join(", ");
    const rest = g.ids.length - GROUP_IDS_MAX;
    out.push(`        ${shown}${rest > 0 ? ` (+${rest} more)` : ""}`);
  }
  return out;
}

/**
 * Build the audit commit message: `[TARA] <round>` subject, a body, and a
 * contiguous git-trailer block at the end. With reasons per tab (R-17) the
 * body is one reason line per tab and the trailers start with `Changed-Tabs`
 * and the `Reason` trailers; without, the body is the change breakdown.
 */
export function generateCommitMessage(data: CommitMessageData): string {
  // `[TARA] <round> — <file>`: the round stays first (schema, hook); the file
  // tells the commits of several TARA files in one repository apart.
  const subject = `[TARA] ${data.round}${data.projectFile ? ` — ${data.projectFile}` : ""}`;
  const reasons = data.reasons ?? [];
  const body = reasons.length > 0 ? reasonBodyLines(reasons) : changeListBody(data.changes);

  // ---- Trailers: hyphenated keys, contiguous, LAST paragraph ----
  const trailers: string[] = [...reasonTrailerLines(reasons, { notRequired: data.reasonsNotRequired })];
  if (data.projectName) {
    trailers.push(
      `Project: ${data.projectName}${data.projectId ? ` [${data.projectId}]` : ""}`,
    );
  }
  if (data.projectFile) trailers.push(`Project-File: ${data.projectFile}`);
  trailers.push(`Affected-Phases: ${data.affectedPhases.join(", ")}`);
  trailers.push(`Batch-Size: ${data.batchSize}`);
  trailers.push(`Author: ${data.author}`);
  if (data.reviewer) {
    trailers.push(`Reviewed-by: ${data.reviewer}`);
  }
  trailers.push(`Date: ${new Date().toISOString()}`);

  // no reason text (the obligation switched off, `Reasons: not-required`): subject and trailers only
  return [subject, "", ...(body.length > 0 ? [...body, ""] : []), ...trailers].join("\n");
}

/** The body of the old format: every change, grouped from GROUP_FROM on. */
function changeListBody(changes: readonly PhaseChanges[]): string[] {
  const body: string[] = ["- Changes:"];
  changes.forEach((phase) => {
    body.push(`  - ${phase.phaseLabel}: ${phase.changeCount} items`);
    // Many changes in a phase: grouped by what changed (user 2026-12-24 —
    // 447 regenerated threats, one block each, were too long).
    if (phase.changes.length > GROUP_FROM) {
      body.push(...groupedChangeLines(phase.changes));
      return;
    }
    phase.changes.forEach((change) => {
      const prefix =
        change.type === "added" ? "+" : change.type === "deleted" ? "-" : "~";
      // DFD changes say what kind they are (§11.3): [semantic], [graphical], …
      const category = change.category ? ` [${change.category}]` : "";
      body.push(`    ${prefix} ${changeLineLabel(change)}${category}`);
      // Detail deltas (e.g. impact ratings, security goals, and asset<->DFD
      // relations via "Linked DFD Elements") make the message concrete. Skip
      // no-op details so the body stays signal, not noise; long values are
      // shortened (commitDetailLines).
      for (const line of commitDetailLines(change.details ?? [])) body.push(`        ${line}`);
    });
  });
  return body;
}

/**
 * Get all round names (default + custom). Custom rounds are read defensively so
 * a project file written by the older en/de-paired model keeps working.
 */
export function getAllRoundNames(config: AuditConfig): RoundName[] {
  return [
    ...DEFAULT_ROUND_NAMES,
    ...(config.customRoundNames ?? []).map(normalizeRoundName),
  ];
}

/** i18n key for a DEFAULT round's display label. */
export function roundDisplayKey(id: string): string {
  return `audit.rounds.${id}`;
}

/**
 * The label shown in the UI. Default rounds localize via i18n (fallback = the
 * canonical English label); custom rounds are shown verbatim in the exact
 * wording the user chose. The COMMIT side always uses `round.label` directly —
 * never this — so the trail is language-independent.
 */
export function roundDisplayLabel(
  round: RoundName,
  translate: (key: string, fallback: string) => string,
): string {
  return round.isCustom
    ? round.label
    : translate(roundDisplayKey(round.id), round.label);
}

/**
 * Accept a possibly-legacy custom round ({ name, nameDE }) and return the
 * single-label shape. Defensive: old configs stored the label under `name`.
 */
export function normalizeRoundName(raw: RoundName): RoundName {
  const legacy = raw as Partial<RoundName> & { name?: string };
  return {
    id: String(legacy.id ?? ""),
    label: String(legacy.label ?? legacy.name ?? legacy.id ?? "").trim(),
    isCustom: legacy.isCustom ?? true,
  };
}

/**
 * Create default AuditData for new projects
 */
export function createDefaultAuditData(): AuditData {
  return {
    config: { ...DEFAULT_AUDIT_CONFIG },
    lastModified: new Date().toISOString(),
  };
}

/**
 * Validate Git configuration
 */
export function validateGitConfig(config: AuditConfig): GitValidation {
  // Commit is LOCAL and offline — the audit trail rides on signed history, and
  // push is a separate step (see the design doc §8). So a remote credential
  // must never block a commit. We separate the two concerns explicitly:
  //   commitErrors -> block `canCommit` (and are surfaced in the tab)
  //   push issues  -> block `canPush` only, and are shown as warnings
  const commitErrors: string[] = [];
  const warnings: string[] = [];

  // ---- Commit-blocking: what a local (optionally signed) commit needs ----

  // Author identity is mandatory for any commit.
  if (!config.author.name || !config.author.email) {
    commitErrors.push("Git author name and email are required");
  }

  // A signing key must exist for the ACTIVE signing method — and only that one.
  // The unified `signing` model is the source of truth; fall back to the legacy
  // `gpg` block for older configs. Previously this checked `config.gpg` even
  // when SSH signing was selected, which demanded a GPG key id that SSH signing
  // never uses — an unsatisfiable, silent commit block.
  const signing = config.signing ?? {
    enabled: config.gpg.enabled,
    format: "gpg" as SigningFormat,
    keyId: config.gpg.keyId,
  };
  if (signing.enabled) {
    if (signing.format === "gpg" && !(signing.keyId ?? config.gpg.keyId)) {
      commitErrors.push("GPG key ID is required for GPG signing");
    } else if (signing.format === "ssh" && !signing.sshSigningKeyPath) {
      // An SSH signing key can also come from git config / the agent, and
      // git-signing refuses to sign without a key at commit time while
      // verification catches an unauthorized signer — so warn, don't block.
      warnings.push(
        "SSH signing is enabled but no signing key path is set — relying on git config",
      );
    }
  }

  // ---- Push-blocking only (never blocks a local commit) ----

  if (!config.remoteUrl) {
    warnings.push(
      "No remote repository URL configured - push will not be available",
    );
  }

  const patMissing =
    !!config.remoteUrl &&
    config.auth.method === "pat" &&
    !config.auth.patAccount;
  if (patMissing) {
    warnings.push("Personal Access Token required to push to the remote");
  }

  return {
    isConfigured: config.author.name !== "" && config.author.email !== "",
    errors: commitErrors,
    warnings,
    canCommit: commitErrors.length === 0,
    canPush: commitErrors.length === 0 && !!config.remoteUrl && !patMissing,
  };
}

/**
 * Normalize a possibly-legacy AuditConfig into the current shape: map legacy
 * custom round names ({name,nameDE}) to the single-label model and DROP the
 * retired branch-counter fields (featureBranchTemplate, lastRoundNumber). Run
 * on load-into-dialog and before save so old project files self-heal without a
 * hard schema migration (audit.config lives outside the schema versioning).
 */
export function normalizeAuditConfig(config: AuditConfig): AuditConfig {
  // Every other field stays — a list of the kept ones dropped each field added
  // later on the dialog's save (verificationMaxAgeDays since it came, P4-3; found with
  // the reason settings of R-17 step 3b).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { featureBranchTemplate, lastRoundNumber, ...rest } = config as AuditConfig & {
    featureBranchTemplate?: string;
    lastRoundNumber?: number;
  };
  return {
    ...rest,
    customRoundNames: (rest.customRoundNames ?? []).map(normalizeRoundName),
  };
}
