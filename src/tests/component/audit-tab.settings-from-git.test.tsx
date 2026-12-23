// @vitest-environment jsdom
//
// Manual test 0.21, C7: a project without an audit block (a commit restored
// by "Discard changes") warned "No remote repository URL configured" until
// the settings dialog was opened and saved — although the dialog only showed
// what git knows. The tab now fills the empty fields from the bound repo's git
// config, in memory. Harness as in audit-tab.discard.test.tsx.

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
vi.mock("features/audit/components/commit-dialog", () => ({ CommitDialog: () => null }));
vi.mock("features/audit/components/verification-panel", () => ({ VerificationPanel: () => null }));
vi.mock("features/audit/components/audit-verify-panel", () => ({ AuditVerifyPanel: () => null }));
vi.mock("features/audit/components/audit-config-dialog", () => ({ AuditConfigDialog: () => null }));
const repo = { outcome: { kind: "repo-ok", repoRoot: "/r", hooks: { ok: true }, attributes: { ok: true } } };
vi.mock("features/audit/hooks/useAuditRepo", () => ({ useAuditRepo: () => repo }));
vi.mock("features/audit/hooks/useAuditProtection", () => ({
  useAuditProtection: () => ({ anchor: null, refresh: vi.fn(async () => {}) }),
}));

let origin = "";
let rawCalls: string[][] = [];
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () =>
    new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === "isRepository") return async () => true;
          if (prop === "raw")
            return async (args: string[]) => {
              rawCalls.push(args);
              if (args.join(" ") === "remote get-url origin") return origin ? { success: true, data: origin } : { success: false };
              if (args.join(" ") === "config user.name") return { success: true, data: "Ann" };
              if (args.join(" ") === "config user.email") return { success: true, data: "ann@example.com" };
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
    info: { name: "Machine" },
    hazards: null,
    dfd: null,
    assets: null,
    threats: null,
    risks: null,
    attackTrees: null,
    lastModified: "",
  }) as unknown as AuditProjectData;

const NO_REMOTE = /No remote repository URL configured/;

describe("AuditTab — settings from git when the project has none", () => {
  beforeEach(() => {
    rawCalls = [];
    origin = "git@github.com:acme/machine.git";
  });

  it("an SSH remote in git: no push warning, without opening the settings — not even briefly", async () => {
    const seen: boolean[] = [];
    const observer = new MutationObserver(() => seen.push(NO_REMOTE.test(document.body.textContent ?? "")));
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    render(<AuditTab project={project(null as never)} onUpdate={vi.fn()} />);
    seen.push(NO_REMOTE.test(document.body.textContent ?? ""));
    await waitFor(() => expect(rawCalls.some((a) => a.join(" ") === "remote get-url origin")).toBe(true));
    await waitFor(() => expect(screen.queryByText(NO_REMOTE)).toBeNull());
    await new Promise((r) => setTimeout(r, 20));
    observer.disconnect();
    expect(seen.some(Boolean)).toBe(false);
    expect(screen.queryByText(/Personal Access Token required/)).toBeNull();
  });

  it("no remote in git either: the warning stays", async () => {
    origin = "";
    render(<AuditTab project={project(null as never)} onUpdate={vi.fn()} />);
    await waitFor(() => expect(rawCalls.some((a) => a.join(" ") === "remote get-url origin")).toBe(true));
    expect(await screen.findByText(NO_REMOTE)).toBeTruthy();
  });
});
