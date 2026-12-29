# Main process — paths the renderer may name

**Status:** v0.6 · 2026-12-29 · step 3b built (patch 21): item 35b complete · v0.5 · 2026-12-29 · step 3 split into 3 (file channels, patch 20) and 3b; step 3 built · v0.4 · 2026-12-29 · step 2b built (patch 18): origin only through the main-process dialog · v0.3 · 2026-12-29 · second review (309a02d6): a project's `remoteUrl` sets origin
without asking (confirmation in a main-process dialog, patch 18), `checkoutBranch` with a file
name reset the file, symlinks get around the write allowlist, a new file is granted by its
directory; step 2 built (patch 17) · v0.2 · 2026-12-29 · review of the other instance against 14a71b11: writes by an
allowlist (the hooks in `.tara/hooks` stayed writable), `git:getDiff` writes files
(`--output=`), the free arguments of the stateful git calls, the key pickers split from the
component picker, components of other repositories confirmed once, components of the same
repository readable, the upgrade import narrowed · v0.1 · 2026-12-29 · design for 0.22 items
35a and 35b (user decision 2026-12-29: split item 35, both M)

## 1. Problem

The renderer names paths and arguments, and the main process acts on them without a check:

| Channel | What it does with the renderer's input |
|---|---|
| `git:setRepoPath(root)` | binds the GitService (commit, push, branch) to any directory |
| `git:isRepository`, `git:initRepository` | without a binding: `GitService(".")` — the app's working directory |
| `git:rawInDir(dir, args)` | read-only git (argument policy, 0.20) in any directory |
| `git:fixedOp(op, dir)` | `init`, hooks path, untrack, component fetch in any directory |
| `git:restoreFile(dir, rel)` | `git checkout HEAD -- <rel>` in any repository |
| `git:getDiff(arg)` | `git diff <arg>` — `--output=<path>` writes any file (no caller but the wrapper) |
| `git:stage(paths)`, `git:commit(…, paths)` | paths for `git add` / the commit pathspec, unchecked |
| `git:createBranch(name)`, `git:checkoutBranch(name)` | a name that can be an option (`-…`) |
| `git:addRemote(name, url)`, `git:push(remote, branch, config)` | free names and URL; the SSH key path of `config` is quoted (`git-push-auth.ts`) |
| (Audit tab on open) | **a project's `remoteUrl` (in the `.tara.json`) becomes origin without asking** when the repository has none, and *Push* is preselected in the commit dialog — a project from someone else names where the branch and its history go. No renderer takeover needed (review 2026-12-29) |
| `file:readProject` / `file:writeProject` | read / write any file |
| `file:readText` / `file:writeText` | read / write any file, directories created |
| `file:makeExecutable` | `chmod 755` on any file |
| `file:inspectSshKey(path)` | reads the start of any file (says private / public / other) |
| `file:pickFile(options)` | one picker for four uses: a component, the push key, the signing key, a signer's `.pub` |
| `pdf:generateFile(html, opts, outputPath)` | write a PDF to any path (no caller in the renderer) |
| `shell:openExternal(url)` | open any URL — a `file:` URL starts a program on Windows |
| `audit:verify(params)` | verify any repository |

The 0.20 hardening (read-only argument policy, fixed operations) assumed the renderer stays
honest about *where*. If the renderer is taken over (a script injected through a project file,
a draw.io page, a dependency), `file:writeText` + `file:makeExecutable` write and arm
`.git/hooks/pre-commit` of any repository or a shell start file; `git:getDiff --output=`
writes a file anywhere; and **the TARAflow hooks themselves live in `.tara/hooks`**
(`core.hooksPath`) — an installed hook stays executable when its content is replaced, so
`writeText` alone runs code at the next commit (shown by the review). Limiting git alone
(item 35 as first written) closes nothing while the file channels stay open.

## 2. Rule

**The main process decides which paths the renderer may name, and writes only what it knows.**
A path is in scope when the user chose it in a dialog the main process showed — never because
the renderer says so. A write goes to a file of a fixed list, never to "anything not
forbidden".

### 2.1 Grants (item 35a)

`electron/services/path-grants.ts`, held by the main process, persisted in
`userData/path-grants.json` (written only by the main process):

- **A project file** is granted when the user picks it in `file:openDialog`, names it in
  `file:saveDialog`, or picks a component in **`file:pickComponent`**. The grant is the
  absolute, real path (symlinks resolved).
- **The repository of a granted file** is derived by the main process: `git rev-parse
  --show-toplevel` in the file's directory, the result resolved like the file. Not stored —
  derived when needed (a folder can become a repository later, `git init` of the Audit tab).
- **Recent projects:** the renderer still writes `recent-projects.json`, but opening a recent
  entry needs its path in the grants. Grants have no expiry; the renderer can drop one
  (`file:forget`, e.g. "remove from recent") but not add one.
- **A new file** (the first save) cannot be resolved yet: its real directory with the file name
  appended is granted.
- **A path not granted** (a moved project, a recent entry of another machine): the refusal
  says so, and the renderer offers the open dialog at once (starting in the remembered folder)
  — not a dead error.
- **Upgrade:** the first start of 0.22 takes the paths of the existing `recent-projects.json`
  into the grants once — trust on first use, so a user's recent list keeps working. Only paths
  that exist and end in `.tara.json`. The marker is the existence of `path-grants.json`: a
  damaged file is set aside (`path-grants.damaged.json`) and starts an empty store **without**
  a new import — otherwise a renderer could plant a path in the recent list and break the
  store to get it imported. A path added to the recent list after the upgrade is not granted.

### 2.2 git (item 35a)

- `git:setRepoPath(root)` → **`git:bindProject(filePath)`**: the file must be granted; the main
  process derives the root itself and binds the GitService to it. The old channel goes.
- **No implicit binding:** the fallback `GitService(".")` of `git:isRepository` /
  `git:initRepository` goes; without a binding they fail ("no project repository").
- `git:rawInDir`, `git:fixedOp`, `git:restoreFile`, `audit:verify`: the directory must be a
  granted file's directory or lie inside the repository of a granted file (after resolving
  `..` and symlinks). Before a file is granted nothing runs. `git:fixedOp init` only in the
  directory of a granted file (the Audit tab's "create repository").
- **`git:getDiff` goes** (no caller; the history reads through `git:raw`, which refuses
  `--output`).
- **Arguments of the stateful calls:** `stage` / `commit` paths must be repo-relative, inside
  the bound repository, no option (`-…`), taken literally (`:(literal)` pathspec);
  `createBranch` / `checkoutBranch` / `push` branch names pass `git check-ref-format --branch`
  and never start with `-`; `addRemote` / `push` remote names are names (`[A-Za-z0-9._-]`, not
  starting with `-`), the URL is `https:`, `http:`, `ssh:`, `git@host:path` or a local path
  inside a granted repository — never `ext::` or a `file:` URL with options.
- `git:raw` keeps working on the bound repository (the binding is now the main process's).
- **`checkoutBranch` switches to a branch only:** the branch must exist (`refs/heads/<name>`),
  then `git switch --no-guess <name>` — `git checkout f` with the name of a file passed the
  ref-format check and reset that file's changes (review 2026-12-29).
- **origin only after confirmation (patch 18):** the Audit tab no longer adds the project's
  `remoteUrl` on its own. Adding a remote opens a dialog of the main process that shows the URL
  (and the repository it goes into); only a confirmed URL is added — then also a local or UNC
  path (a bare repository on a network drive), which the scheme check alone refuses. *Push*
  stays off until the repository has a confirmed remote. The result of `addRemote` is shown
  (today the Audit tab ignores it, and the push fails later without a reason).

### 2.3 Files (item 35b)

- **Project files:** `file:readProject` reads a granted file, its migration backup
  (`<name>.tara.v<n>.backup.json`), and **any `.tara.json` inside the repository of a granted
  file** (a component of the same repository, never picked on its own). `file:writeProject`
  writes a granted file and its backup only.
- **Components of another repository** (path remembered in `localStorage` at import): the
  path is not taken from the renderer. On first access after the upgrade (drift check, "Open
  component TARA") the renderer asks the user to confirm the file once in
  `file:pickComponent` (starting at the remembered path); the pick grants it.
- **`file:writeText` by an allowlist**, inside the repository of a granted file, by the path
  relative to the repository root, compared exactly (no case folding):
  `.gitignore`, `.gitattributes`, the allowed-signers file and the acknowledgements file of
  `.tara/` (the paths `audit-repo-*.ts` use). Nothing else — this also covers `.tara/hooks`,
  `.git`, `.GIT`, `.husky/`, build scripts and a repository in the home directory.
  `file:readText` reads the same list plus the hook files (the version check).
- **Symlinks:** the allowlist compares the path relative to the repository, but a cloned
  repository can bring `.gitignore` or the folder `.tara` as a symlink — the write landed
  outside the repository (review 2026-12-29). Before every write the real path is resolved, and
  a symlink is refused — the file and every folder from the repository root down (also
  `.tara`). The same for `installHooks`, `writeProject` and its backup, and for reading a
  `.tara.json` of the repository.
- **Hooks** become a fixed operation `installHooks()`: the main process writes both managed
  hooks itself (the scripts from `audit-repo-hooks.ts`, the version check unchanged) into the
  hooks directory of the bound repository (`.tara/hooks`, `core.hooksPath` set as today),
  mode 755. Nothing else writes there. `file:makeExecutable` goes.
- **Keys:** `file:pickFile` splits by use, none of them grants:
  - `file:pickPublicKey` returns the **content** of the chosen file only when it is one valid
    OpenSSH public key line (the signer dialog) — never a path, never a private key;
  - `file:pickKeyPath` returns the chosen path for the push key and the signing key (git and
    ssh read the key, TARAflow does not); `file:inspectSshKey` stays for that path and reads
    only the first line to say private / public / other.
- `pdf:generateFile` goes (no caller; the report saves through the save dialog).
- `shell:openExternal`: `https:`, `http:` and `mailto:` only.

### 2.4 What stays

- A refusal is an ordinary failure (`{ success: false, error: "outside the projects you
  opened" }`), never a throw; the renderer shows it like any git or file error.
- The browser build (no Electron) is unchanged.
- Tests run the grant check without Electron (`path-grants.ts` takes the store and the git
  runner injected), like `git-raw-in-dir.ts`.

### 2.5 Built in step 2 (patch 17)

- `electron/services/path-grants.ts` (pure, injected store / file system / git) and
  `path-grants-main.ts` (userData, `git rev-parse --show-toplevel`). Grants on
  `file:openDialog`, `file:saveDialog` and — until the picker is split (35b) — `file:pickFile`
  for a `.tara.json` only; `file:forget` from "remove from recent" (`project-registry.ts`).
- `git:bindProject(filePath)` answers `{ repoRoot }` (null: no repository — the Audit tab
  offers `git init`) or fails for a file not granted; the Audit tab's open flow asks the main
  process instead of locating the repository itself, so a file not granted shows the reason,
  not "no repository". Every stateful channel answers "no project repository" without a
  binding (`GitService(".")` is gone).
- `git:rawInDir`, `git:fixedOp`, `git:restoreFile` and `audit:verify` (an explicit `repoPath`)
  check `dirRefusal`; `git init` checks `initRefusal` and the roots are derived anew after it.
- `electron/ipc/git-arg-checks.ts`: `literalPaths` (stage / commit), `branchNameRefusal`,
  `remoteNameRefusal`, `remoteUrlRefusal` (https / http / ssh / scp form; local paths after the
  confirmation of 2b).
- **Until 35b:** a component of another repository remembered before 0.22 (its path in
  `localStorage`) is outside the grants — its drift check and "Open component TARA" are refused
  until the confirmation dialog of step 3; picking it again in the component import grants it.

### 2.6 Built in step 2b (patch 18)

- `git:addRemote` is gone; **`git:confirmRemote(url)`** shows a message box of the main process
  with the address and the repository ("Add as origin" / "Cancel", Cancel the default) and adds
  origin only when confirmed and only when the repository has none.
  `confirmedRemoteUrlRefusal` allows, after the confirmation, also an absolute local or UNC path.
- The Audit tab no longer adds the project's `remoteUrl` on open (nor the unused hook
  `useAuditGit`); it offers it ("The project names the remote …, the repository has no origin.
  Push stays off until you add it") with *Add as origin…*. A refusal or failure is shown; a
  cancel says nothing.
- Push follows the repository, not the project file: the commit dialog offers *Push to <origin
  URL> after commit* only when origin exists (`pushTarget`), preselected then.
- Guard: no `git:addRemote` channel, no `addRemote:` in the preload, no `.addRemote(` call in
  `src/`.

### 2.7 Built in step 3 (patch 20)

- `path-grants.ts`: `projectWriteRefusal` (a granted file or its migration backup),
  `projectReadRefusal` (also any `.tara.json` in the repository of a granted file),
  `textWriteRefusal` / `textReadRefusal` (`TEXT_WRITE_ALLOWLIST` / `TEXT_READ_ALLOWLIST`, by the
  path relative to the derived repository root) and `rootInScope(dir)`. Every check resolves
  where the access lands first: a path that is itself a symlink is refused; otherwise the real
  path of its nearest existing folder plus the rest — so a symlinked `.tara` lands outside the
  repository or in `.git` and fails the allowlist.
- `file:readProject`, `file:writeProject`, `file:readText` (a missing file still answers
  `null`) and `file:writeText` (checked before the folder is created) apply them;
  `file:makeExecutable` is gone.
- **`git:installHooks(dir)`** (`git-fixed-ops.ts` `runInstallHooks`): in the root
  `rootInScope` derived, refuses a symlink or file as `.tara` / `.tara/hooks` and a symlink or
  folder as a hook file, writes both scripts, mode 755, then `setHooksPath`. The renderer's
  `applyAuditRepoHooks` takes the install function instead of writing hooks.
- `file:pickFile` is split: `file:pickComponent` (`.tara.json` filter, grants, anything else
  refused), `file:pickKeyPath` (the path, not granted) and `file:pickPublicKey`
  (`public-key-line.ts`: the first OpenSSH public key line of a file up to 16 KiB; a file with
  `PRIVATE KEY` or without a key line answers an error, shown at the field).

### 2.8 Built in step 3b (patch 21)

- **A project opened is granted:** `file:readProject` grants the file after a successful read.
  Without it a component of the same repository opened with *Open component TARA* (readable by
  §2.3) could not be saved. The scope does not grow — its repository is already that of a
  granted file.
- **Open dialog on a refused path:** opening a file the main process refuses (a moved project,
  a recent entry it does not know) shows "choose it once in the dialog" and opens the file
  dialog in the file's folder; the pick is what opens (`use-project-manager.ts`
  `openFromFile`, the recent list through it). A cancel says nothing; another read failure is
  shown as before. `app/services/refused-path.ts` `isRefusedPath`.
- **Components of another repository:** the drift check of a remembered path the main process
  refuses answers `not_confirmed` ("confirm it once with Open") without running git. *Open
  component TARA* then shows the component picker at the remembered file; the pick must be the
  same component (its project id), is remembered and granted, the drift is checked again, and
  it opens.
- `pdf:generateFile` and `generatePdfFile` are gone (no caller; the preload never exposed
  `window.pdf`). `shell:openExternal`: `electron/services/external-url.ts` — https, http,
  mailto.
- `git:resolveRemoteRef` (found by the guard): `remoteRefRefusal` — the URL as for a
  confirmed origin (https / http / ssh, an absolute local or UNC path; no option, no
  `<transport>::`, no `file:`), the ref no option.
- **Guard** `electron/tests/ipc-channel-guard.test.ts`: every registered channel is listed with
  the text of its check or the reason it needs none; a new channel, a missing check or a
  removed channel coming back (also in the preload) fails.

## 3. Tests

- Unit: a path outside the grants is refused for every channel of §1; `..`, a symlink out of
  the repository, a different drive / UNC path on Windows, a case variant on Windows / macOS;
  the upgrade imports only existing `.tara.json` paths, once; a damaged store is set aside
  and imports nothing; `forget` removes; a granted file's repository is derived, not taken
  from the renderer.
- Arguments: a branch, remote or path starting with `-` is refused; `ext::` and option-like
  URLs are refused; `stage` outside the repository is refused. `checkoutBranch` with the name of a file
  leaves its changes; a foreign `remoteUrl` is not added without confirmation (patch 18).
- Files: `writeText` to every allowlisted path passes; to `.tara/hooks/pre-commit`,
  `.git/hooks/x`, `.GIT/config`, `.husky/pre-commit`, `../x` is refused; `pickPublicKey` on a
  private key returns nothing. `.gitignore` and `.tara` as symlinks are refused.
- Real git: `bindProject` of a granted file in a subfolder binds the toplevel; `restoreFile`
  outside the grants does not touch the file; `installHooks` writes both hooks with mode 755
  into `.tara/hooks`; **an installed hook is not overwritable through `writeText`**;
  `--output=` reaches no git call (getDiff gone, `git:raw` refuses it).
- Guard: every `ipcMain.handle` that takes a path or a free argument is listed with its check
  (a test reads the handler files), so a new channel without a check fails.

## 4. Steps

| Step | Content | Item | State |
|---|---|---|---|
| 1 | This design, checklist split (35 → 35a + 35b) | 35a | done (patch 15) |
| 1b | Review: writes by allowlist, getDiff, stateful arguments, key pickers, components, upgrade import | 35a | done (patch 16) |
| 2 | Grants, `git:bindProject`, no implicit binding, git channels and `audit:verify` in scope, getDiff removed, stateful arguments checked, `checkoutBranch` a branch only | 35a | done (patch 17) |
| 2b | origin only after confirmation in a main-process dialog (then local / UNC paths too), *Push* off until confirmed, the result of `addRemote` shown | 35a | done (patch 18) |
| 3 | File channels in scope (writeText allowlist, readProject in the repository, symlinks refused), `installHooks`, key pickers split, `makeExecutable` removed | 35b | done (patch 20) |
| 3b | Component confirmation, the open dialog on a refused path, `pdf:generateFile` removed, `openExternal` schemes, `resolveRemoteRef` checked, guard test | 35b | done (patch 21) |
