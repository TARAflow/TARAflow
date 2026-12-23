// @vitest-environment jsdom
//
// 0.21 item 43 (0.20 manual test): "Discard changes" in the Audit tab — the
// confirmation names what is lost, then the project file is restored to HEAD
// (this file only) and the project loaded again. Harness as in
// audit-tab.derived-only.test.tsx; the toolbar is a stand-in with the button.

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

let status = "";
let head = "";
let checkout: { success: boolean; error?: string; data?: { stdout: string; stderr: string; code: number } } = { success: true };
const rawCalls: string[][] = [];
// The restore runs through its own main-process channel (git:restoreFile) —
// git:raw only reads and refused the checkout (manual test 0.21, C7).
const restoreCalls: [string, string][] = [];
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () =>
    new Proxy(
      {},
      {
        get: (_t, prop) => {
          if (prop === "isRepository") return async () => true;
          if (prop === "restoreFile")
            return async (root: string, rel: string) => {
              restoreCalls.push([root, rel]);
              return checkout;
            };
          if (prop === "raw")
            return async (args: string[]) => {
              rawCalls.push(args);
              if (args[0] === "checkout") return { success: false, error: "refused: git checkout is not a read-only subcommand of the allowlist" };
              if (args[0] === "show") return { success: true, data: head };
              if (args[0] === "status") return { success: true, data: status };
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

const project = {
  id: "machine",
  name: "Machine",
  filePath: "/r/sub/m.tara.json",
  audit: createDefaultAuditData(),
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

const committed = (patch: Record<string, unknown> = {}) => JSON.stringify({ ...project, ...patch });

describe("AuditTab — discard the changes of the project file", () => {
  beforeEach(() => {
    toolbar.mockClear();
    rawCalls.length = 0;
    restoreCalls.length = 0;
    checkout = { success: true, data: { stdout: "", stderr: "", code: 0 } };
    status = " M sub/m.tara.json\n";
    // HEAD has another project name: the diff lists a change
    head = committed({ info: { name: "Machine (committed)" } });
    (window as { electron?: unknown }).electron = { file: { readProject: async () => ({ success: true, data: committed() }) } };
  });
  afterEach(() => {
    delete (window as { electron?: unknown }).electron;
  });

  it("no button without a reload handler", async () => {
    render(<AuditTab project={project} onUpdate={vi.fn()} />);
    await waitFor(() => expect(toolbar.mock.calls.at(-1)?.[0].hasChanges).toBe(true));
    expect(screen.queryByText("discard")).toBeNull();
  });

  it("no button when the file has no committed state", async () => {
    head = "";
    render(<AuditTab project={project} onUpdate={vi.fn()} onReloadFromDisk={vi.fn(async () => {})} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("discard")).toBeNull();
  });

  it("asks with the lost changes; cancel restores nothing", async () => {
    const reload = vi.fn(async () => {});
    render(<AuditTab project={project} onUpdate={vi.fn()} onReloadFromDisk={reload} />);
    fireEvent.click(await screen.findByText("discard"));
    const lines = screen.getByTestId("audit-discard-lines").textContent ?? "";
    expect(lines.length).toBeGreaterThan(0);
    expect(screen.getByText(/is restored to its last commit/)).toBeTruthy();
    fireEvent.click(screen.getByText("audit.discard.cancel"));
    await waitFor(() => expect(screen.queryByTestId("audit-discard-dialog")).toBeNull());
    expect(restoreCalls).toEqual([]);
    expect(reload).not.toHaveBeenCalled();
  });

  it("confirm restores this file from HEAD, then reloads the project", async () => {
    const order: string[] = [];
    const reload = vi.fn(async () => {
      order.push(restoreCalls.length > 0 ? "reload after checkout" : "reload first");
    });
    render(<AuditTab project={project} onUpdate={vi.fn()} onReloadFromDisk={reload} />);
    fireEvent.click(await screen.findByText("discard"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("audit-discard-confirm"));
    });
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(restoreCalls).toEqual([["/r", "sub/m.tara.json"]]);
    expect(rawCalls.some((a) => a[0] === "checkout")).toBe(false);
    expect(order).toEqual(["reload after checkout"]);
    await waitFor(() => expect(screen.queryByTestId("audit-discard-dialog")).toBeNull());
  });

  it("the dialog is closed before the reload — opening the file may ask itself (conversion)", async () => {
    let dialogDuringReload: boolean | null = null;
    const reload = vi.fn(async () => {
      // the reload reads the file first (IPC) — React renders meanwhile
      await new Promise((r) => setTimeout(r, 0));
      dialogDuringReload = screen.queryByTestId("audit-discard-dialog") !== null;
    });
    render(<AuditTab project={project} onUpdate={vi.fn()} onReloadFromDisk={reload} />);
    fireEvent.click(await screen.findByText("discard"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("audit-discard-confirm"));
    });
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(dialogDuringReload).toBe(false);
  });

  it("a failed checkout stays in the dialog with the error, no reload", async () => {
    checkout = { success: false, error: "error: pathspec did not match" };
    const reload = vi.fn(async () => {});
    render(<AuditTab project={project} onUpdate={vi.fn()} onReloadFromDisk={reload} />);
    fireEvent.click(await screen.findByText("discard"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("audit-discard-confirm"));
    });
    expect(await screen.findByText("error: pathspec did not match")).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
  });
});
