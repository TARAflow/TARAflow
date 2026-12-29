# Main process — paths the renderer may name

**Status:** v0.1 · 2026-12-29 · design for 0.22 items 35a and 35b (user decision 2026-12-29:
split item 35, both M)

## 1. Problem

The renderer names paths, and the main process acts on them without a check:

| Channel | What it does with the renderer's path |
|---|---|
| `git:setRepoPath(root)` | binds the GitService (commit, push, branch) to any directory |
| `git:rawInDir(dir, args)` | read-only git (argument policy, 0.20) in any directory |
| `git:fixedOp(op, dir)` | `init`, hooks path, untrack, component fetch in any directory |
| `git:restoreFile(dir, rel)` | `git checkout HEAD -- <rel>` in any repository |
| `file:readProject` / `file:writeProject` | read / write any file |
| `file:readText` / `file:writeText` | read / write any file, directories created |
| `file:makeExecutable` | `chmod 755` on any file |
| `pdf:generateFile(html, opts, outputPath)` | write a PDF to any path (no caller in the renderer) |
| `shell:openExternal(url)` | open any URL — a `file:` URL starts a program on Windows |
| `audit:verify(params)` | verify any repository |

The 0.20 hardening (read-only argument policy, fixed operations) assumed the renderer stays
honest about *where*. If the renderer is taken over (a script injected through a project file,
a draw.io page, a dependency), `file:writeText` + `file:makeExecutable` write and arm
`.git/hooks/pre-commit` of any repository, or a shell start file, and the next git call runs
it. Limiting git alone (item 35 as first written) closes nothing while the file channels stay
open (review 2026-12-29).

## 2. Rule

**The main process decides which paths the renderer may name.** A path is in scope when the
user chose it in a dialog the main process showed — never because the renderer says so.

### 2.1 Grants (item 35a)

`electron/services/path-grants.ts`, held by the main process, persisted in
`userData/path-grants.json` (written only by the main process):

- **A project file** is granted when the user picks it in `file:openDialog`, names it in
  `file:saveDialog`, or picks a component file in `file:pickFile`. The grant is the absolute,
  real path (symlinks resolved).
- **The repository of a granted file** is derived by the main process: `git rev-parse
  --show-toplevel` in the file's directory, the result resolved like the file. Not stored —
  derived when needed (a folder can become a repository later, `git init` of the Audit tab).
- **Recent projects:** the renderer still writes `recent-projects.json`, but opening a recent
  entry needs its path in the grants. Grants have no expiry; the renderer can drop one
  (`file:forget`, e.g. "remove from recent") but not add one.
- **Upgrade:** the first start of 0.22 takes the paths of the existing `recent-projects.json`
  into the grants once (marker in `path-grants.json`) — trust on first use, so a user's recent
  list keeps working. A path added to that file after the upgrade is not granted.

### 2.2 git (item 35a)

- `git:setRepoPath(root)` → **`git:bindProject(filePath)`**: the file must be granted; the main
  process derives the root itself and binds the GitService to it. The old channel goes.
- `git:rawInDir`, `git:fixedOp`, `git:restoreFile`, `audit:verify`: the directory must be a
  granted file's directory or lie inside the repository of a granted file (after resolving
  `..` and symlinks). Before a file is granted nothing runs. `git:fixedOp init` additionally
  only in the directory of a granted file (the Audit tab's "create repository").
- `git:raw` keeps working on the bound repository (the binding is now the main process's).

### 2.3 Files (item 35b)

- `file:readProject` / `file:writeProject`: a granted file, or its migration backup next to it
  (`<name>.tara.v<n>.backup.json`).
- `file:readText` / `file:writeText`: only inside the repository of a granted file, never under
  `.git/`; `writeText` creates no directory outside that repository.
- **Hooks** become a fixed operation `installHooks(dir)`: the main process writes both managed
  hooks itself (the scripts from `audit-repo-hooks.ts`, the version check unchanged) into the
  hooks directory git reports for the bound repository, with mode 755. `file:makeExecutable`
  goes.
- `pdf:generateFile` goes (no caller; the report saves through the save dialog).
- `shell:openExternal`: `https:`, `http:` and `mailto:` only.

### 2.4 What stays

- A refusal is an ordinary failure (`{ success: false, error: "outside the projects you
  opened" }`), never a throw; the renderer shows it like any git or file error.
- The browser build (no Electron) is unchanged.
- Tests run the grant check without Electron (`path-grants.ts` takes the store and the git
  runner injected), like `git-raw-in-dir.ts`.

## 3. Tests

- Unit: a path outside the grants is refused for every channel of §1; `..`, a symlink out of
  the repository, a different drive / UNC path on Windows, a case variant on Windows / macOS;
  the upgrade imports the recent list once; `forget` removes; a granted file's repository is
  derived, not taken from the renderer.
- Real git: `bindProject` of a granted file in a subfolder binds the toplevel; `restoreFile`
  outside the grants does not touch the file; `installHooks` writes both hooks with mode 755
  into the repository's hooks directory (also with `core.hooksPath`).
- Guard: every `ipcMain.handle` that takes a path is listed with its check (a test reads the
  handler files), so a new channel without a check fails.

## 4. Steps

| Step | Content | Item | State |
|---|---|---|---|
| 1 | This design, checklist split (35 → 35a + 35b) | 35a | done (patch 15) |
| 2 | Grants, `git:bindProject`, git channels and `audit:verify` in scope | 35a | |
| 3 | File channels in scope, `installHooks`, `makeExecutable` / `pdf:generateFile` removed, `openExternal` schemes, guard test | 35b | |
