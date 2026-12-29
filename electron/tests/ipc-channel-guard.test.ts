// ==================== IPC CHANNEL GUARD ====================
// 0.22 item 35b (main-process-path-scope.md §3): every channel the main
// process registers is listed here with the check its handler applies to the
// paths and free arguments of the renderer — or why it takes none. A new
// channel without an entry fails, and so does an entry whose check is gone.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ELECTRON = join(process.cwd(), "electron");

/** channel → a text its handler must contain (the check), or null with the reason it needs none. */
const CHANNELS: Record<string, { check: string } | { none: string }> = {
  // files (35b)
  "file:saveDialog": { check: "dialog.showSaveDialog" },
  "file:openDialog": { check: "dialog.showOpenDialog" },
  "file:pickComponent": { check: "pick(event" },
  "file:pickKeyPath": { check: "pick(event" },
  "file:pickPublicKey": { check: "publicKeyLine(" },
  "file:inspectSshKey": { none: "a classification of the key file, never its content (ssh-key-inspect.ts)" },
  "file:forget": { check: ".forget(" },
  "file:readProject": { check: "projectReadRefusal" },
  "file:writeProject": { check: "projectWriteRefusal" },
  "file:readText": { check: "textReadRefusal" },
  "file:writeText": { check: "textWriteRefusal" },
  // git (35a): the stateful channels act on the repository bound through git:bindProject
  "git:bindProject": { check: "repositoryOf" },
  "git:isRepository": { check: "bound(" },
  "git:initRepository": { check: "bound(" },
  "git:getStatus": { check: "bound(" },
  "git:isClean": { check: "bound(" },
  "git:stage": { check: "bound(" }, // GitService: literalPaths
  "git:commit": { check: "bound(" }, // GitService: literalPaths
  "git:getBranches": { check: "bound(" },
  "git:getCurrentBranch": { check: "bound(" },
  "git:createBranch": { check: "bound(" }, // GitService: branchNameRefusal
  "git:checkoutBranch": { check: "bound(" }, // GitService: branchNameRefusal + branchExists
  "git:branchExists": { check: "bound(" },
  "git:confirmRemote": { check: "confirmedRemoteUrlRefusal" },
  "git:getRemotes": { check: "bound(" },
  "git:remoteExists": { check: "bound(" },
  "git:push": { check: "bound(" }, // GitService: remoteNameRefusal / branchNameRefusal
  "git:getLog": { check: "bound(" },
  "git:getLatestCommit": { check: "bound(" },
  "git:raw": { check: "refuseGitArgs" },
  "git:rawInDir": { check: "dirRefusal" },
  "git:fixedOp": { check: "dirRefusal" },
  "git:installHooks": { check: "rootInScope" },
  "git:restoreFile": { check: "dirRefusal" },
  "git:resolveRemoteRef": { check: "resolveRemoteRef(" }, // remote-ref.ts: remoteRefRefusal
  "audit:verify": { check: "dirRefusal" },
  // others
  "shell:openExternal": { check: "externalUrlAllowed" },
  "integration:request": { check: "performIntegrationRequest" }, // https origin of the tracker only
  "integration:saveToken": { none: "a keychain entry by tracker reference" },
  "integration:hasToken": { none: "a keychain entry by tracker reference" },
  "integration:deleteToken": { none: "a keychain entry by tracker reference" },
  "credentials:saveGitToken": { none: "a keychain entry" },
  "credentials:getGitToken": { none: "a keychain entry" },
  "credentials:deleteGitToken": { none: "a keychain entry" },
  "credentials:saveGPGKey": { none: "a keychain entry" },
  "credentials:getGPGKey": { none: "a keychain entry" },
  "credentials:deleteGPGKey": { none: "a keychain entry" },
  "credentials:hasGPGKey": { none: "a keychain entry" },
  "credentials:saveSSHKeyPath": { none: "a keychain entry; ssh reads the key, TARAflow does not" },
  "credentials:getSSHKeyPath": { none: "a keychain entry" },
  "metadata:getRecentProjects": { none: "the recent list in userData, a fixed path" },
  "metadata:saveRecentProjects": { none: "the recent list in userData, a fixed path — it grants nothing" },
  "metadata:removeProject": { none: "the recent list in userData, a fixed path" },
  "pdf:generateBuffer": { none: "HTML in, a buffer out — no path" },
  "drawio:injectPlugin": { none: "the draw.io frame of the window" },
  "drawio:setViewport": { none: "the draw.io frame; arguments JSON-encoded" },
  "drawio:selectCell": { none: "the draw.io frame; arguments JSON-encoded" },
  "drawio:setContextCells": { none: "the draw.io frame; arguments JSON-encoded" },
  "drawio:setLockedPages": { none: "the draw.io frame; arguments JSON-encoded" },
  "drawio:setPageTabInfo": { none: "the draw.io frame; arguments JSON-encoded" },
  "drawio:syncPages": { none: "the draw.io frame; arguments JSON-encoded" },
  "drawio:exportPageSvgs": { none: "the draw.io frame; arguments JSON-encoded" },
  "drawio:getScroll": { none: "the draw.io frame" },
  "update:check": { none: "the release feed of the app" },
  "app:getElectronBuildInfo": { none: "no argument" },
};

/** Channels removed in 0.22 — they took a path or a free argument without a check. */
const REMOVED = ["file:pickFile", "file:makeExecutable", "pdf:generateFile", "git:getDiff", "git:addRemote", "git:setRepoPath"];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "tests" || name === "node_modules" ? [] : sources(p);
    return /\.ts$/.test(name) && !/\.test\.ts$/.test(name) ? [p] : [];
  });
}

const REGISTER = /ipcMain\.(?:handle|handleOnce|on|once)\(\s*["'`]([^"'`]+)["'`]/g;

/** Every registered channel with the text of its handler (up to the next registration). */
function handlers(): Map<string, { file: string; body: string }> {
  const out = new Map<string, { file: string; body: string }>();
  for (const file of sources(ELECTRON)) {
    const text = readFileSync(file, "utf8");
    const found = [...text.matchAll(REGISTER)];
    found.forEach((m, i) => {
      const end = i + 1 < found.length ? found[i + 1].index! : text.length;
      out.set(m[1], { file: relative(process.cwd(), file), body: text.slice(m.index!, end) });
    });
  }
  return out;
}

describe("IPC channel guard (0.22 item 35b)", () => {
  const registered = handlers();

  it("every channel is listed with its check — a new one needs an entry", () => {
    expect([...registered.keys()].sort()).toEqual(Object.keys(CHANNELS).sort());
  });

  it.each(Object.entries(CHANNELS).filter(([, v]) => "check" in v))("%s applies its check", (channel, entry) => {
    const h = registered.get(channel);
    expect(h, channel).toBeDefined();
    expect(h!.body, `${channel} in ${h!.file}`).toContain((entry as { check: string }).check);
  });

  it("the removed channels stay removed, also in the preload", () => {
    const preload = readFileSync(join(ELECTRON, "preload.ts"), "utf8");
    for (const channel of REMOVED) {
      expect(registered.has(channel), channel).toBe(false);
      expect(preload, channel).not.toContain(`"${channel}"`);
    }
  });

  it("the checks behind bound() and resolveRemoteRef are where the entries say", () => {
    const service = readFileSync(join(ELECTRON, "services/git-service-main.ts"), "utf8");
    for (const check of ["literalPaths", "branchNameRefusal", "remoteNameRefusal"]) expect(service, check).toContain(check);
    expect(readFileSync(join(ELECTRON, "ipc/remote-ref.ts"), "utf8")).toContain("remoteRefRefusal(repoUrl, refLabel)");
  });
});
