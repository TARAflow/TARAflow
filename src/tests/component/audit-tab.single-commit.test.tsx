// @vitest-environment jsdom
//
// 0.21 examples (user 2026-12-24): every example needed two commits. The tab
// fills the settings missing in the file from git, in memory (C7); after the
// commit it saved them into the project, the file changed ("audit: null →
// { config … }") and a second commit followed. And the first message said
// "Author: Unknown" although git knows the author. Harness as in
// audit-tab.settings-from-git.test.tsx.

import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditProjectData } from "features/audit/models/audit-types";
import { createDefaultAuditData } from "features/audit/models/audit-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
    i18n: { language: "en" },
  }),
}));

const toolbar = vi.fn();
vi.mock("features/audit/components/audit-toolbar", () => ({
  AuditToolbar: (props: { hasChanges: boolean; onDiscard?: () => void }) => {
    toolbar(props);
    return props.onDiscard ? <button onClick={props.onDiscard}>discard</button> : null;
  },
}));
const summary = vi.fn();
vi.mock("features/audit/components/audit-summary", () => ({
  AuditSummary: (props: { changes: { phaseLabel: string; changes: { id: string }[] }[] }) => {
    summary(props);
    return null;
  },
}));
vi.mock("features/audit/components/phase-diff-viewer", () => ({ PhaseDiffViewer: () => null }));
const dialog = vi.fn();
vi.mock("features/audit/components/commit-dialog", () => ({
  CommitDialog: (props: { onCommit: (o: unknown) => Promise<void>; commitMessageData: { author: string } }) => {
    dialog(props);
    return (
      <button
        onClick={() =>
          void props
            .onCommit({ branchName: "main", createBranch: false, message: "m", roundName: "Detail Review", signCommit: false, pushAfterCommit: false })
            .catch(() => {})
        }
      >
        commit
      </button>
    );
  },
}));
vi.mock("features/audit/components/verification-panel", () => ({ VerificationPanel: () => null }));
vi.mock("features/audit/components/audit-verify-panel", () => ({ AuditVerifyPanel: () => null }));
vi.mock("features/audit/components/audit-config-dialog", () => ({ AuditConfigDialog: () => null }));
const repo = { outcome: { kind: "repo-ok", repoRoot: "/r", hooks: { ok: true }, attributes: { ok: true } } };
vi.mock("features/audit/hooks/useAuditRepo", () => ({ useAuditRepo: () => repo }));
vi.mock("features/audit/hooks/useAuditProtection", () => ({
  useAuditProtection: () => ({ anchor: null, refresh: vi.fn(async () => {}) }),
}));

let origin = "";
let commits = 0;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let headProject: any = {};
let rawCalls: string[][] = [];
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () =>
    new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === "isRepository") return async () => true;
          if (prop === "stage") return async () => ({ success: true });
          if (prop === "commit")
            return async () => {
              commits++;
              return { success: true, data: { commit: "abc123" } };
            };
          if (prop === "checkoutBranch" || prop === "createBranch") return async () => ({ success: true });
          if (prop === "raw")
            return async (args: string[]) => {
              rawCalls.push(args);
              if (args.join(" ") === "remote get-url origin") return origin ? { success: true, data: origin } : { success: false };
              if (args.join(" ") === "config user.name") return { success: true, data: "Ann" };
              if (args.join(" ") === "config user.email") return { success: true, data: "ann@example.com" };
              // the file differs from HEAD (a schema bump): there is something to commit
              if (args[0] === "show" && args[1] === "HEAD:m.tara.json") return { success: true, data: JSON.stringify(headProject) };
              if (args[0] === "status") return { success: true, data: " M m.tara.json" };
              if (args[0] === "show") return { success: false }; // no signer manifest
              return { success: true, data: "" };
            };
          return async () => ({ success: false, error: "mocked" });
        },
      },
    ),
}));
vi.mock("features/audit/services/credential-service-renderer", () => ({
  credentialService: new Proxy({}, { get: () => async () => undefined }),
}));

import { AuditTab } from "features/audit/components/audit-tab";

const project = (audit: AuditProjectData["audit"]) =>
  ({
    id: "machine",
    name: "Machine",
    filePath: "/r/m.tara.json",
    audit,
    phaseStatus: {},
    info: { name: "Machine", description: "A machine" },
    hazards: null,
    dfd: null,
    assets: null,
    threats: null,
    risks: null,
    attackTrees: null,
    lastModified: "",
  }) as unknown as AuditProjectData;

headProject = project(null as never);

const commit = async () => {
  await waitFor(() => expect(rawCalls.some((a) => a.join(" ") === "remote get-url origin")).toBe(true));
  const button = await screen.findByText("commit");
  await act(async () => {
    fireEvent.click(button);
    await new Promise((r) => setTimeout(r, 20));
  });
};

describe("AuditTab — one commit: the settings from git stay out of the file", () => {
  beforeEach(() => {
    rawCalls = [];
    commits = 0;
    dialog.mockClear();
    origin = "git@github.com:acme/machine.git";
  });
  afterEach(() => vi.useRealTimers());

  it("a project without an audit block keeps none after the commit", async () => {
    const onUpdate = vi.fn();
    render(<AuditTab project={project(null as never)} onUpdate={onUpdate} />);
    await commit();
    await waitFor(() => expect(commits).toBe(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("a project with settings: the commit saves its own configuration, not what git filled in", async () => {
    const onUpdate = vi.fn();
    const base = createDefaultAuditData();
    // no remote in the file — the tab fills it from git; no signing (no key in the test)
    const audit = { ...base, config: { ...base.config, signing: { enabled: false, format: "ssh" as const }, gpg: { enabled: false } } };
    render(<AuditTab project={project(audit)} onUpdate={onUpdate} />);
    await commit();
    await waitFor(() => expect(commits).toBe(1));
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls.at(-1)![0].commitStateOnly).toBe(true);
    const saved = onUpdate.mock.calls.at(-1)![0].audit;
    expect(saved.lastCommitState.commitHash).toBe("abc123");
    expect(saved.config).toEqual(audit.config);
    expect(saved.config.remoteUrl ?? "").toBe("");
  });

  it("the message names the author git knows, not Unknown", async () => {
    render(<AuditTab project={project(null as never)} onUpdate={vi.fn()} />);

    await waitFor(() => expect(dialog.mock.calls.at(-1)?.[0].commitMessageData.author).toBe("Ann"));
  });
});
