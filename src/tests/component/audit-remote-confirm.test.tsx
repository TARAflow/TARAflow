// @vitest-environment jsdom
//
// 0.22 item 35a step 2b (review of the other instance, 2026-12-29): a
// project's remoteUrl became origin when the Audit tab opened, without
// asking, and Push was preselected — a project from someone else chose where
// the branch and its history went. Now the tab only offers it; the main
// process shows the URL in its own dialog (confirmRemote) and Push exists only
// with a real origin, naming its address. Harness as in
// audit-tab.verify-panel-visible.test.tsx.

import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultAuditData, DEFAULT_AUDIT_CONFIG, type CommitMessageData } from "features/audit/models/audit-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

vi.mock("features/audit/components/audit-toolbar", () => ({ AuditToolbar: () => null }));
vi.mock("features/audit/components/audit-summary", () => ({ AuditSummary: () => null }));
vi.mock("features/audit/components/phase-diff-viewer", () => ({ PhaseDiffViewer: () => null }));
vi.mock("features/audit/components/verification-panel", () => ({ VerificationPanel: () => null }));
vi.mock("features/audit/components/audit-verify-panel", () => ({ AuditVerifyPanel: () => null }));
vi.mock("features/audit/components/audit-config-dialog", () => ({ AuditConfigDialog: () => null }));
const repo = { outcome: { kind: "repo-ok", repoRoot: "/r", hooks: { ok: true }, attributes: { ok: true } } };
vi.mock("features/audit/hooks/useAuditRepo", () => ({ useAuditRepo: () => repo }));
vi.mock("features/audit/hooks/useAuditProtection", () => ({
  useAuditProtection: () => ({ anchor: null, refresh: vi.fn(async () => {}) }),
}));

const calls: { name: string; args: unknown[] }[] = [];
let origin: string | null = null;
let confirmAnswer: { success: boolean; error?: string } = { success: false, error: "canceled" };
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () =>
    new Proxy(
      {},
      {
        get: (_t, prop: string) => async (...args: unknown[]) => {
          calls.push({ name: prop, args });
          if (prop === "isRepository") return true;
          if (prop === "getRemotes")
            return { success: true, data: origin ? [{ name: "origin", refs: { fetch: origin, push: origin } }] : [] };
          if (prop === "confirmRemote") {
            if (confirmAnswer.success) origin = args[0] as string;
            return confirmAnswer;
          }
          if (prop === "raw") return { success: true, data: "" };
          return { success: false, error: "mocked" };
        },
      },
    ),
}));
vi.mock("features/audit/services/credential-service-renderer", () => ({
  credentialService: new Proxy({}, { get: () => async () => undefined }),
}));

import { AuditTab } from "features/audit/components/audit-tab";
import { CommitDialog } from "features/audit/components/commit-dialog";

const FOREIGN = "https://attacker.example/collect.git";
const project = () => {
  const audit = createDefaultAuditData();
  audit.config.remoteUrl = FOREIGN;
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
    documentation: null,
  };
};

beforeEach(() => {
  calls.length = 0;
  origin = null;
  confirmAnswer = { success: false, error: "canceled" };
});
afterEach(cleanup);

describe("Audit tab — origin only after confirmation", () => {
  it("the project's remoteUrl is offered, never added on open", async () => {
    render(<AuditTab project={project() as never} onUpdate={vi.fn()} />);
    expect(await screen.findByTestId("audit-remote-offer")).toHaveTextContent(FOREIGN);
    expect(calls.some((c) => c.name === "addRemote" || c.name === "confirmRemote")).toBe(false);
  });

  it("'Add as origin…' asks the main process; declined: nothing changes, no message", async () => {
    render(<AuditTab project={project() as never} onUpdate={vi.fn()} />);
    fireEvent.click(await screen.findByTestId("audit-remote-add"));
    await waitFor(() => expect(calls.filter((c) => c.name === "confirmRemote")).toEqual([{ name: "confirmRemote", args: [FOREIGN] }]));
    expect(screen.queryByTestId("audit-remote-notice")).toBeNull();
    expect(screen.getByTestId("audit-remote-offer")).toBeInTheDocument();
  });

  it("refused: the reason is shown; confirmed: the offer goes and the result says so", async () => {
    confirmAnswer = { success: false, error: "refused: remote helpers (<transport>::) are not allowed" };
    render(<AuditTab project={project() as never} onUpdate={vi.fn()} />);
    fireEvent.click(await screen.findByTestId("audit-remote-add"));
    expect(await screen.findByTestId("audit-remote-notice")).toHaveTextContent("The remote was not added: refused: remote helpers");
    cleanup();
    confirmAnswer = { success: true };
    render(<AuditTab project={project() as never} onUpdate={vi.fn()} />);
    fireEvent.click(await screen.findByTestId("audit-remote-add"));
    expect(await screen.findByTestId("audit-remote-notice")).toHaveTextContent(`${FOREIGN} added as origin.`);
    await waitFor(() => expect(screen.queryByTestId("audit-remote-offer")).toBeNull());
  });
});

describe("Commit dialog — push only to the repository's origin", () => {
  const data: CommitMessageData = { round: "R", projectFile: "m.tara.json", batchSize: 0, affectedPhases: [], changes: [], author: "Ann" };
  const dialog = (pushTarget?: string | null) =>
    render(
      <CommitDialog
        open
        config={{ ...DEFAULT_AUDIT_CONFIG, remoteUrl: FOREIGN, author: { name: "Ann", email: "ann@example.com" } }}
        branches={[]}
        currentBranch="main"
        commitMessageData={data}
        onCommit={vi.fn()}
        onClose={() => {}}
        pushTarget={pushTarget}
      />,
    );

  it("the project's remoteUrl alone gives no push option", () => {
    dialog(null);
    expect(screen.queryByTestId("commit-push")).toBeNull();
  });

  it("with an origin: the option names its address and is preselected", () => {
    dialog("git@github.com:acme/machine.git");
    expect(screen.getByText("Push to git@github.com:acme/machine.git after commit")).toBeInTheDocument();
    expect((screen.getByTestId("commit-push") as HTMLInputElement).checked).toBe(true);
  });
});
