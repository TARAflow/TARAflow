// @vitest-environment jsdom
//
// Manual test 0.21, F1: a project whose file says signing off, in a repository
// that signs (signer manifest committed at HEAD, or the anchor tag) — the
// settings show signing as on ("this repository signs … for all projects in
// it"), but the Verify panel was missing because the tab read only the file's
// switch. Harness as in audit-tab.settings-from-git.test.tsx.

import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditProjectData } from "features/audit/models/audit-types";
import { createDefaultAuditData } from "features/audit/models/audit-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
    i18n: { language: "en" },
  }),
}));

vi.mock("features/audit/components/audit-toolbar", () => ({ AuditToolbar: () => null }));
vi.mock("features/audit/components/audit-summary", () => ({ AuditSummary: () => null }));
vi.mock("features/audit/components/phase-diff-viewer", () => ({ PhaseDiffViewer: () => null }));
vi.mock("features/audit/components/commit-dialog", () => ({ CommitDialog: () => null }));
vi.mock("features/audit/components/verification-panel", () => ({ VerificationPanel: () => null }));
vi.mock("features/audit/components/audit-verify-panel", () => ({
  AuditVerifyPanel: () => <div data-testid="verify-panel" />,
}));
vi.mock("features/audit/components/audit-config-dialog", () => ({ AuditConfigDialog: () => null }));
const repo = { outcome: { kind: "repo-ok", repoRoot: "/r", hooks: { ok: true }, attributes: { ok: true } } };
vi.mock("features/audit/hooks/useAuditRepo", () => ({ useAuditRepo: () => repo }));
let anchor: string | null = null;
vi.mock("features/audit/hooks/useAuditProtection", () => ({
  useAuditProtection: () => ({ anchor, refresh: vi.fn(async () => {}) }),
}));

let manifest: string | null = null;
let manifestAsked = false;
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () =>
    new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === "isRepository") return async () => true;
          if (prop === "raw")
            return async (args: string[]) => {
              if (args[0] === "show" && args[1] === "HEAD:.tara/allowed_signers") {
                manifestAsked = true;
                return manifest === null ? { success: false } : { success: true, data: manifest };
              }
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

const project = (signingEnabled: boolean) => {
  const audit = createDefaultAuditData();
  audit.config.remoteUrl = "git@github.com:acme/machine.git";
  audit.config.signing = { ...(audit.config.signing ?? {}), enabled: signingEnabled, format: "ssh" } as never;
  return {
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
  } as unknown as AuditProjectData;
};

describe("AuditTab — Verify panel when the repository signs", () => {
  beforeEach(() => {
    manifest = null;
    anchor = null;
    manifestAsked = false;
  });

  it("file switch off, signer manifest committed: the panel is there", async () => {
    manifest = "ann@example.com ssh-ed25519 AAAA";
    render(<AuditTab project={project(false)} onUpdate={vi.fn()} />);
    expect(await screen.findByTestId("verify-panel")).toBeTruthy();
  });

  it("file switch off, only the anchor tag: the panel is there", async () => {
    anchor = "cb29c334";
    render(<AuditTab project={project(false)} onUpdate={vi.fn()} />);
    expect(await screen.findByTestId("verify-panel")).toBeTruthy();
  });

  it("file switch off, repository does not sign: no panel", async () => {
    render(<AuditTab project={project(false)} onUpdate={vi.fn()} />);
    await waitFor(() => expect(manifestAsked).toBe(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("verify-panel")).toBeNull();
  });

  it("file switch on: the panel is there as before", async () => {
    render(<AuditTab project={project(true)} onUpdate={vi.fn()} />);
    expect(await screen.findByTestId("verify-panel")).toBeTruthy();
  });
});
