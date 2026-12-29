// ==================== COMPONENT DRIFT ====================
// Multi-project TARA phase 5a (design §9.1): is a newer state of an
// imported component available? Read-only — nothing in the project changes;
// an update is always an explicit action (phase 5c). Pure apart from the
// injected git runner and file reader (Electron adapters in
// component-source-electron.ts).
//
//   pinned import    the component TARA AS COMMITTED at the tip of its
//                    branch (git show <branch>:<path>), never the working
//                    copy — an uncommitted edit of the component team is
//                    not a newer state. With a tag pattern the newest
//                    matching tag instead (releases, not every commit).
//                    `git fetch` only on request (then the remote branch).
//   unpinned import  the file at its local path (remembered in
//                    localStorage) — there is no branch to look at
//
// Content decides, not the commit: the state read is reduced to its
// snapshot exactly as on import (componentSnapshotOfText) and compared by
// the snapshot's content hash. A commit that changes only layout or other
// files is not a newer state.
//
// A newer TARAflow may reduce a component differently (a new snapshot field,
// a fix like patch 11) — then every stored hash differs although no
// component changed (review 2026-11-09; I1 covers determinism within one
// app, not across releases). For a pinned import the check therefore
// rebuilds the IMPORTED commit with the running app too and compares the
// two rebuilt states; when the imported commit's rebuilt hash differs from
// the stored one, the app reads the component differently now
// (`builderChanged`) — not a newer state of the component. An unpinned
// import has no imported commit to rebuild: there the stored hash is all
// there is.
//
// Tag pattern: "newest" is by VERSION (git tag --sort=-v:refname), so
// v1.10 comes after v1.9 and a tag set later on an older commit (a hotfix
// tag) is ordered by its version, not its date.

import type { ComponentImport } from "shared";
import { fnv1aHex12 } from "shared/utils/fnv1a";
import { canonicalStringify } from "shared/utils/tcs-canonical";
import {
  componentSnapshotOfText,
  readComponentSource,
  type ComponentFileReader,
  type ComponentGitRunner,
  type ComponentSourceResult,
} from "./component-source";
import { projectMethodologyFingerprint } from "./snapshot-builder";
import { componentInstanceTfId } from "features/dfd";

export type ComponentDriftReason =
  /** Where the component lies on this machine is not known (open it once via File → Open, or import again). */
  | "path_unknown"
  /** The local path is no git working copy (pinned import). */
  | "no_repo"
  /** Branch / tag not found (or the import has no branch — a detached commit). */
  | "ref_missing"
  /** The file is not at its path (in that state / on disk). */
  | "file_missing"
  /** The state cannot be read as a component TARA (invalid, schema too new, not deterministic). */
  | "unreadable"
  /**
   * The imported commit is not in this clone — it is behind the state the
   * machine imported (e.g. imported on another computer): fetch first.
   * Nothing is compared (review of patch 54: an older state must never be
   * offered as newer).
   */
  | "clone_behind"
  /**
   * The imported commit is missing even after `git fetch`: it no longer
   * exists in the component's repository (history rewritten — a force push
   * after a rebase, sensitive data removed). Fetching again does not help;
   * check with the component team (review of patch 55).
   */
  | "imported_state_gone"
  /** `git fetch` failed — the remote is not reachable (offline is the normal case). */
  | "fetch_failed"
  /**
   * The remembered path lies outside the projects opened in this TARAflow
   * (0.22 item 35b: a component of another repository, remembered before
   * 0.22) — confirmed once with "Open component TARA".
   */
  | "not_confirmed";

export type ComponentDriftStatus =
  | {
      kind: "up_to_date";
      builderChanged?: boolean;
      /**
       * An unpinned import whose file is committed by now with the imported
       * content (review 2026-11-13): "refresh the stored state" pins it to
       * that commit (updateTargetOf). Without it "try, then commit" would
       * never pin — the content did not change, so no update is offered.
       */
      committedAs?: { commitSha: string; tag?: string };
      /**
       * The import is not pinned to a commit and its file is not committed
       * yet (manual test 2026-11-19: the chip said only "up to date" while
       * the DFD said "imported unpinned").
       */
      unpinned?: boolean;
      /**
       * The component's repository has another branch checked out, with a
       * newer state of the file than the imported one (manual test
       * 2026-11-17: the import followed `import-example`, the new commit was
       * on the test branch, and "Check" said only "up to date"). A hint: the
       * import keeps following its branch until the analyst follows this one.
       */
      otherBranch?: { branch: string; commitSha: string };
    }
  | { kind: "newer_available"; contentHash: string; commitSha?: string; tag?: string; builderChanged?: boolean }
  /**
   * The state found and the imported one lie on separate branches (e.g. after
   * a rebase in the component's repository) — neither newer nor older; a
   * hint, never offered as an update without a look.
   */
  | { kind: "diverged"; contentHash: string; commitSha: string; tag?: string; builderChanged?: boolean }
  | { kind: "unreachable"; reason: ComponentDriftReason; detail?: string };

export interface ComponentDriftOptions {
  /** `git fetch` first and look at the remote branch — only on request (design §9.1). */
  fetch?: boolean;
}

function dirOf(path: string): string {
  const i = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return i > 0 ? path.slice(0, i) : ".";
}

/**
 * Compares a state's text by content with the imported state: `baseline` is
 * the imported commit rebuilt by the running app (pinned), else the stored
 * hash.
 */
function compare(
  text: string,
  baseline: string,
  at: { commitSha?: string; tag?: string } = {},
  builderChanged = false,
): ComponentDriftStatus {
  const read = componentSnapshotOfText(text);
  if (!read.ok) return { kind: "unreachable", reason: "unreadable", ...(read.detail ? { detail: read.detail } : { detail: read.error }) };
  const changed = builderChanged ? { builderChanged: true } : {};
  return read.contentHash === baseline
    ? { kind: "up_to_date", ...changed }
    : { kind: "newer_available", contentHash: read.contentHash, ...at, ...changed };
}

/**
 * The committed state of a file: tracked, no local change, and the snapshot
 * of its text at HEAD; undefined otherwise (untracked, changed, no repository).
 */
async function committedStateOf(
  localPath: string,
  git: ComponentGitRunner,
  tagPattern?: string,
): Promise<{ commitSha: string; tag?: string; contentHash: string } | undefined> {
  const dir = dirOf(localPath);
  const file = `./${localPath.slice(Math.max(localPath.lastIndexOf("/"), localPath.lastIndexOf("\\")) + 1)}`;
  const tracked = await git(["ls-files", "--error-unmatch", "--", file], dir);
  if (tracked.code !== 0) return undefined;
  const status = await git(["status", "--porcelain", "--", file], dir);
  if (status.code !== 0 || status.stdout.trim() !== "") return undefined;
  const sha = await git(["rev-parse", "HEAD"], dir);
  const shown = await git(["show", `HEAD:${file}`], dir);
  if (sha.code !== 0 || shown.code !== 0) return undefined;
  const read = componentSnapshotOfText(shown.stdout);
  if (!read.ok) return undefined;
  // With a tag pattern only its tags, the highest version first — as the drift check picks them.
  const tags = await git(tagPattern ? ["tag", "--points-at", "HEAD", "--list", tagPattern, "--sort=-v:refname"] : ["tag", "--points-at", "HEAD"], dir);
  const names = tags.code === 0 ? tags.stdout.split("\n").map((t) => t.trim()).filter(Boolean) : [];
  const tag = tagPattern ? names[0] : names.sort()[0];
  return { commitSha: sha.stdout.trim(), contentHash: read.contentHash, ...(tag ? { tag } : {}) };
}

/** The drift of one import; `localPath` = where its component TARA lies here (resolveComponentPath). */
export async function checkComponentDrift(
  imported: ComponentImport,
  localPath: string | undefined,
  readFile: ComponentFileReader,
  git: ComponentGitRunner,
  options: ComponentDriftOptions = {},
): Promise<ComponentDriftStatus> {
  if (!localPath) return { kind: "unreachable", reason: "path_unknown" };
  const source = imported.source;

  if (source.unpinned) {
    const text = await readFile(localPath);
    if (text === null) return { kind: "unreachable", reason: "file_missing" };
    const result = compare(text, imported.contentHash);
    if (result.kind !== "up_to_date") return result;
    const committed = await committedStateOf(localPath, git, source.tagPattern);
    return committed && committed.contentHash === imported.contentHash
      ? { kind: "up_to_date", committedAs: { commitSha: committed.commitSha, ...(committed.tag ? { tag: committed.tag } : {}) } }
      : { ...result, unpinned: true };
  }

  const top = await git(["rev-parse", "--show-toplevel"], dirOf(localPath));
  if (top.code !== 0 || !top.stdout.trim()) return { kind: "unreachable", reason: "no_repo" };
  const root = top.stdout.trim();
  if (!source.path) return { kind: "unreachable", reason: "file_missing" };
  if (options.fetch) {
    const fetched = await git(["fetch", "--quiet", "--tags"], root);
    if (fetched.code !== 0) return { kind: "unreachable", reason: "fetch_failed", detail: fetched.stderr.trim() || "git fetch failed" };
  }

  // Which state: the newest tag of the pattern, else the branch tip.
  let ref: string | undefined;
  let tag: string | undefined;
  if (source.tagPattern) {
    const tags = await git(["tag", "--list", source.tagPattern, "--sort=-v:refname"], root);
    tag = tags.code === 0 ? tags.stdout.split("\n").map((t) => t.trim()).find(Boolean) : undefined;
    ref = tag;
  } else if (source.branch) {
    ref = source.branch;
    if (options.fetch) {
      const remote = await git(["rev-parse", "--verify", "--quiet", `origin/${source.branch}`], root);
      if (remote.code === 0) ref = `origin/${source.branch}`;
    }
  }
  if (!ref) return { kind: "unreachable", reason: "ref_missing" };
  const sha = await git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], root);
  if (sha.code !== 0) return { kind: "unreachable", reason: "ref_missing", detail: ref };
  const commitSha = sha.stdout.trim();

  // Ancestry (review of patch 54): only a state AFTER the imported one is
  // newer. The imported commit not in this clone → the clone is behind (e.g.
  // imported on another computer): fetch first, compare nothing.
  if (source.commitSha) {
    const present = await git(["cat-file", "-e", `${source.commitSha}^{commit}`], root);
    // After a fetch the clone is not behind any more: the commit is gone.
    // Note (review of patch 56): a clone that had the imported commit BEFORE
    // the history was rewritten keeps it — a fetch does not delete it, it is
    // only unreachable from any ref. Then this check does not fire; the
    // ancestry below reports "diverged" instead of "imported state gone".
    // Both lead to the same action (check with the component team), so the
    // two messages for one cause are expected.
    if (present.code !== 0) return { kind: "unreachable", reason: options.fetch ? "imported_state_gone" : "clone_behind" };
  }

  // The imported commit rebuilt by the running app: the baseline. Unavailable
  // (e.g. a shallow clone without it) → the stored hash.
  let baseline = imported.contentHash;
  let builderChanged = false;
  if (source.commitSha) {
    const then = await git(["show", `${source.commitSha}:${source.path}`], root);
    const rebuilt = then.code === 0 ? componentSnapshotOfText(then.stdout) : undefined;
    if (rebuilt?.ok) {
      baseline = rebuilt.contentHash;
      builderChanged = rebuilt.contentHash !== imported.contentHash;
    }
  }
  const builder = builderChanged ? { builderChanged: true } : {};
  if (commitSha === source.commitSha) return withOtherBranch({ kind: "up_to_date", ...builder }, root, source, baseline, git);
  let diverged = false;
  if (source.commitSha) {
    // An ancestor of the imported commit (a clone not fetched, a tag on an
    // older commit): older, not newer.
    const older = await git(["merge-base", "--is-ancestor", commitSha, source.commitSha], root);
    if (older.code === 0) return withOtherBranch({ kind: "up_to_date", ...builder }, root, source, baseline, git);
    const newer = await git(["merge-base", "--is-ancestor", source.commitSha, commitSha], root);
    diverged = newer.code !== 0;
  }
  const shown = await git(["show", `${commitSha}:${source.path}`], root);
  if (shown.code !== 0) return { kind: "unreachable", reason: "file_missing", detail: `${ref}:${source.path}` };
  const result = compare(shown.stdout, baseline, { commitSha, ...(tag ? { tag } : {}) }, builderChanged);
  // Separate branches with other content: a hint, not an update offer.
  return diverged && result.kind === "newer_available"
    ? { kind: "diverged", contentHash: result.contentHash, commitSha, ...(tag ? { tag } : {}), ...builder }
    : withOtherBranch(result, root, source, baseline, git);
}

/**
 * An up-to-date import whose repository has another branch checked out with
 * a newer state of the file — after the imported commit, other content —
 * gets that branch as a hint (`otherBranch`). Not with a tag pattern: there
 * the releases decide, not a branch.
 */
async function withOtherBranch(
  result: ComponentDriftStatus,
  root: string,
  source: ComponentImport["source"],
  baseline: string,
  git: ComponentGitRunner,
): Promise<ComponentDriftStatus> {
  if (result.kind !== "up_to_date" || source.tagPattern || !source.branch || !source.path) return result;
  const head = await git(["rev-parse", "--abbrev-ref", "HEAD"], root);
  const branch = head.code === 0 ? head.stdout.trim() : "";
  if (!branch || branch === "HEAD" || branch === source.branch) return result;
  const sha = await git(["rev-parse", "HEAD"], root);
  if (sha.code !== 0) return result;
  const commitSha = sha.stdout.trim();
  if (source.commitSha) {
    const after = await git(["merge-base", "--is-ancestor", source.commitSha, commitSha], root);
    if (after.code !== 0) return result;
  }
  const shown = await git(["show", `${commitSha}:${source.path}`], root);
  if (shown.code !== 0) return result;
  const read = componentSnapshotOfText(shown.stdout);
  if (!read.ok || read.contentHash === baseline) return result;
  return { ...result, otherBranch: { branch, commitSha } };
}

// ==================== FINDINGS ====================

type Finding = { key: string; elementId?: string; displayId?: string; params?: Record<string, string | number> };
const KEY = (code: string) => `components.findings.${code}`;

/**
 * Info findings of the drift check (phase 5a): CMP_NEWER_STATE_AVAILABLE
 * (where: tag / commit), CMP_SOURCE_DIVERGED (separate branches),
 * CMP_SOURCE_UNREACHABLE (why),
 * CMP_SNAPSHOT_BUILDER_CHANGED (this TARAflow reads the imported state
 * differently — "Refresh stored state…" takes it over, updateTargetOf). Attached to the first
 * instance's multiprocess. Never a warning: an older state is not wrong, and
 * an unreachable source is the normal case on a machine without the
 * component's checkout.
 */
export function componentDriftFindings(
  project: {
    components?: { imports: readonly ComponentImport[]; instances: readonly { id?: string; importId: string; prefix?: string; multiprocessTfId: string }[] } | null;
    dfd?: { elements?: readonly { id: string; displayId?: string }[]; connections?: readonly { id: string; displayId?: string }[] } | null;
  },
  drift: ReadonlyMap<string, ComponentDriftStatus>,
): Finding[] {
  const components = project.components;
  if (!components || drift.size === 0) return [];
  // inserted by an older TARAflow: refreshed with the same commit (0.20 manual test E1 / E2)
  const instances = components.instances.filter((i): i is typeof i & { id: string; prefix: string } => !!i.id && !!i.prefix);
  const outdated = instances.flatMap((instance): Finding[] => {
    const imported = components.imports.find((i) => i.id === instance.importId);
    if (!imported || !outdatedInstanceIds({ ...project, components: { ...components, instances } }, imported.id).includes(instance.id)) return [];
    if (!updateTargetOf(imported, drift.get(imported.id), true)) return [];
    const mp = (project.dfd?.elements ?? []).find((e) => e.id === instance.multiprocessTfId);
    return [
      {
        key: KEY("CMP_INSTANCE_OUTDATED"),
        ...(mp ? { elementId: mp.id, ...(mp.displayId ? { displayId: mp.displayId } : {}) } : {}),
        params: { component: imported.name, prefix: instance.prefix },
      },
    ];
  });
  const elements = new Map((project.dfd?.elements ?? []).map((e) => [e.id, e]));
  return components.imports.flatMap((imported): Finding[] => {
    const status = drift.get(imported.id);
    if (!status) return [];
    const mp = components.instances.find((i) => i.importId === imported.id)?.multiprocessTfId;
    const at = mp && elements.has(mp) ? { elementId: mp, ...(elements.get(mp)!.displayId ? { displayId: elements.get(mp)!.displayId } : {}) } : {};
    // The app reads the imported state differently now — not a newer state of the component.
    const builder = status.kind !== "unreachable" && status.builderChanged
      ? [{ key: KEY("CMP_SNAPSHOT_BUILDER_CHANGED"), ...at, params: { component: imported.name } }]
      : [];
    if (status.kind === "up_to_date") {
      // a newer state on the checked-out branch: said, not offered (the import follows its branch)
      const other = status.otherBranch
        ? [{ key: KEY("CMP_NEWER_ON_OTHER_BRANCH"), ...at, params: { component: imported.name, branch: status.otherBranch.branch, where: status.otherBranch.commitSha.slice(0, 8), tracked: imported.source.branch ?? "" } }]
        : [];
      return [...builder, ...other];
    }
    if (status.kind === "newer_available" || status.kind === "diverged") {
      const where = status.tag ?? (status.commitSha ? status.commitSha.slice(0, 8) : "");
      const code = status.kind === "diverged" ? "CMP_SOURCE_DIVERGED" : "CMP_NEWER_STATE_AVAILABLE";
      return [...builder, { key: KEY(code), ...at, params: { component: imported.name, where } }];
    }
    return [{ key: KEY("CMP_SOURCE_UNREACHABLE"), ...at, params: { component: imported.name, reason: status.reason } }];
  }).concat(outdated);
}

// ==================== INSTANCES OF AN OLDER INSERT ====================

type OutdatedProject = {
  components?: {
    imports: readonly { id: string; snapshot?: unknown }[];
    instances: readonly { id: string; importId: string; prefix: string }[];
  } | null;
  dfd?: { elements?: readonly { id: string; displayId?: string }[]; connections?: readonly { id: string; displayId?: string }[] } | null;
};

/**
 * The instances of an import that an older TARAflow inserted (0.20 manual
 * test E1 / E2, 2026-11-26): an element or flow of the component whose
 * display id in the machine is not "<prefix>:<the component's id>" — the
 * boundaries without the prefix (before 0.20), or the ids of a nested import
 * in the wrong order (0.19). The component itself is unchanged, so no update
 * is offered; "Refresh stored state…" inserts the instance again (upgrade
 * notes). Elements the machine renumbers (multiprocess, boundary flows) and
 * the component's external entities are not compared.
 */
export function outdatedInstanceIds(project: OutdatedProject, importId: string): string[] {
  const imported = project.components?.imports.find((i) => i.id === importId);
  const snapshot = imported?.snapshot as
    | { dfd?: { elements?: readonly { id: string; type?: string; displayId?: string }[]; connections?: readonly { id: string; from: string; to: string; displayId?: string }[] } }
    | undefined;
  if (!snapshot?.dfd) return [];
  const ees = new Set((snapshot.dfd.elements ?? []).filter((e) => e.type === "ExternalEntity").map((e) => e.id));
  const own = [
    ...(snapshot.dfd.elements ?? []).filter((e) => !ees.has(e.id)),
    // flows with an external entity at one end are the machine's boundary flows
    ...(snapshot.dfd.connections ?? []).filter((c) => !ees.has(c.from) && !ees.has(c.to)),
  ].filter((x): x is { id: string; displayId: string } => typeof x.displayId === "string" && x.displayId !== "");
  const machine = new Map(
    [...(project.dfd?.elements ?? []), ...(project.dfd?.connections ?? [])].map((x) => [x.id, x.displayId] as const),
  );
  return (project.components?.instances ?? [])
    .filter((instance) => instance.importId === importId)
    .filter((instance) =>
      own.some((x) => {
        const id = componentInstanceTfId(instance.id, x.id);
        return machine.has(id) && machine.get(id) !== `${instance.prefix}:${x.displayId}`;
      }),
    )
    .map((instance) => instance.id);
}

// ==================== WHAT AN UPDATE READS ====================

/**
 * The state an update reads (phase 5c; review 2026-11-11): the newer state
 * the check found — or, when only this TARAflow reads the imported commit
 * differently (`builderChanged`, e.g. a snapshot field added since), that
 * same commit again: "refresh the stored state" is the normal update onto
 * the imported commit — preview, review and commit lines as for any update,
 * no second path. Without it a stored snapshot could never take in what a
 * newer builder adds (patch 69: `about`). Undefined: nothing to update.
 */
export function updateTargetOf(
  imported: Pick<ComponentImport, "source" | "contentHash"> & { snapshot?: unknown },
  status: ComponentDriftStatus | undefined,
  /** An instance of it was inserted by an older TARAflow (outdatedInstanceIds): refresh it. */
  instanceOutdated = false,
): { status: Extract<ComponentDriftStatus, { kind: "newer_available" }>; refresh: boolean } | undefined {
  if (status?.kind === "newer_available") return { status, refresh: false };
  // An unpinned import committed by now with the same content: refreshing pins it.
  if (status?.kind === "up_to_date" && imported.source.unpinned && status.committedAs) {
    return {
      status: {
        kind: "newer_available",
        contentHash: imported.contentHash,
        commitSha: status.committedAs.commitSha,
        ...(status.committedAs.tag ? { tag: status.committedAs.tag } : {}),
      },
      refresh: true,
    };
  }
  // Also when the stored snapshot no longer hashes to its record (6b: changed
  // in place before patch 82, or edited by hand — the AVE reports it): the
  // refresh writes the imported commit's state again.
  const damaged =
    imported.snapshot !== undefined && fnv1aHex12(canonicalStringify(imported.snapshot)) !== imported.contentHash;
  if (status?.kind === "up_to_date" && (status.builderChanged || damaged || instanceOutdated) && imported.source.commitSha && !imported.source.unpinned) {
    return {
      status: {
        kind: "newer_available",
        contentHash: imported.contentHash,
        commitSha: imported.source.commitSha,
        ...(imported.source.tag ? { tag: imported.source.tag } : {}),
        builderChanged: true,
      },
      refresh: true,
    };
  }
  return undefined;
}

// ==================== READING THE NEWER STATE ====================

/**
 * The newer state the drift check found, read like an import (phase 5c):
 * a pinned import at exactly that commit (`git show`, never the working
 * copy) with its source record moved to it; an unpinned one from its local
 * path (read in full — if the file is committed by now, the import is
 * pinned from then on).
 */
export async function readNewerComponentState(
  imported: ComponentImport,
  localPath: string,
  status: Extract<ComponentDriftStatus, { kind: "newer_available" }>,
  readFile: ComponentFileReader,
  git: ComponentGitRunner,
): Promise<ComponentSourceResult> {
  if (imported.source.unpinned || !status.commitSha || !imported.source.path) {
    // Read in full; committed and unchanged it is pinned from now on. What
    // the import chose stays (same repository, tag pattern).
    const read = await readComponentSource(localPath, readFile, git);
    if (!read.ok) return read;
    const kept = {
      ...(imported.source.sameRepo ? { sameRepo: true } : {}),
      ...(imported.source.tagPattern ? { tagPattern: imported.source.tagPattern } : {}),
    };
    // With a tag pattern the tag is the one the check named (the pattern's
    // highest), not the first of the commit's tags.
    const { tag: anyTag, ...rest } = read.source;
    const tag = imported.source.tagPattern ? status.tag : anyTag;
    return { ...read, source: { ...rest, ...(tag ? { tag } : {}), ...kept } };
  }
  const top = await git(["rev-parse", "--show-toplevel"], dirOf(localPath));
  if (top.code !== 0) return { ok: false, error: "not_found", detail: "no repository" };
  const shown = await git(["show", `${status.commitSha}:${imported.source.path}`], top.stdout.trim());
  if (shown.code !== 0) return { ok: false, error: "not_found", detail: `${status.commitSha}:${imported.source.path}` };
  const read = componentSnapshotOfText(shown.stdout);
  if (!read.ok) return read;
  const { tag: _oldTag, ...source } = imported.source;
  return {
    ok: true,
    project: read.project,
    snapshot: read.snapshot,
    contentHash: read.contentHash,
    methodology: projectMethodologyFingerprint(read.project),
    source: { ...source, commitSha: status.commitSha, schemaVersion: read.schemaVersion, ...(status.tag ? { tag: status.tag } : {}) },
  };
}
