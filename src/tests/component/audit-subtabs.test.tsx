// @vitest-environment jsdom
//
// 0.22 item 41 (user 2026-12-29, after the manual test of patch 17): the Audit
// tab showed Changes, History, the TARA verification and the trail check one
// below the other. Now one sub-tab at a time: a sub-tab only when it applies,
// counts in the titles, a mark when the trail check found something, the
// choice kept for the session, every panel kept mounted (a run Verify
// survives switching). Harness as in audit-tab.verify-panel-visible.test.tsx.

import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultAuditData } from "features/audit/models/audit-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

vi.mock("features/audit/components/audit-toolbar", () => ({ AuditToolbar: () => null }));
vi.mock("features/audit/components/audit-summary", () => ({ AuditSummary: () => <div data-testid="summary" /> }));
vi.mock("features/audit/components/phase-diff-viewer", () => ({ PhaseDiffViewer: () => null }));
vi.mock("features/audit/components/commit-dialog", () => ({ CommitDialog: () => null }));
vi.mock("features/audit/components/verification-panel", () => ({ VerificationPanel: () => <div data-testid="verification" /> }));
let reportFindings: ((n: number | null) => void) | undefined;
vi.mock("features/audit/components/audit-verify-panel", () => ({
  AuditVerifyPanel: (p: { onOpenFindings?: (n: number | null) => void }) => {
    reportFindings = p.onOpenFindings;
    return <div data-testid="trail" />;
  },
}));
vi.mock("features/audit/components/audit-history", () => ({ AuditHistory: () => <div data-testid="history" /> }));
vi.mock("features/audit/components/audit-config-dialog", () => ({ AuditConfigDialog: () => null }));
const repo = { outcome: { kind: "repo-ok", repoRoot: "/r", hooks: { ok: true }, attributes: { ok: true } } };
vi.mock("features/audit/hooks/useAuditRepo", () => ({ useAuditRepo: () => repo }));
vi.mock("features/audit/hooks/useAuditProtection", () => ({
  useAuditProtection: () => ({ anchor: null, refresh: vi.fn(async () => {}) }),
}));
vi.mock("features/audit/hooks/useAuditHistory", () => ({
  useAuditHistory: () => ({ entries: [{ hash: "a" }, { hash: "b" }], loading: false, hasMore: true, error: null, loadMore: vi.fn(), loadChanges: vi.fn() }),
}));
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () =>
    new Proxy(
      {},
      {
        get: (_t, prop: string) => async (args?: string[]) => {
          if (prop === "isRepository") return true;
          // no signer manifest committed — signing is the project's switch alone
          if (prop === "raw") return args?.[0] === "show" ? { success: false } : { success: true, data: "" };
          if (prop === "getRemotes") return { success: true, data: [] };
          return { success: false, error: "mocked" };
        },
      },
    ),
}));
vi.mock("features/audit/services/credential-service-renderer", () => ({
  credentialService: new Proxy({}, { get: () => async () => undefined }),
}));

import { AuditTab } from "features/audit/components/audit-tab";

const project = (signing: boolean) => {
  const audit = createDefaultAuditData();
  audit.config.signing = { ...(audit.config.signing ?? {}), enabled: signing, format: "ssh" } as never;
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
    verification: { currentStateHash: "h", checklist: [], projectVersion: "1" },
    cybersecurityConcept: { verifications: [{ id: "v1" }] },
  };
};

const shown = (id: string) => !screen.getByTestId(`audit-subpanel-${id}`).hidden;

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe("Audit tab in sub-tabs (item 41)", () => {
  it("four sub-tabs with counts; Changes first; one panel at a time, all mounted", async () => {
    render(<AuditTab project={project(true) as never} onUpdate={vi.fn()} onVerificationsChange={vi.fn()} />);
    expect(await screen.findByTestId("audit-subtab-history")).toHaveTextContent("History (2+)");
    expect(screen.getByTestId("audit-subtab-verification")).toHaveTextContent("Verification (1)");
    expect(screen.getByTestId("audit-subtab-trail")).toHaveTextContent("Trail check");
    expect(shown("changes")).toBe(true);
    expect(shown("history")).toBe(false);
    fireEvent.click(screen.getByTestId("audit-subtab-trail"));
    expect(shown("trail")).toBe(true);
    expect(shown("changes")).toBe(false);
    // the hidden panels stay mounted
    expect(screen.getByTestId("history")).toBeInTheDocument();
    expect(screen.getByTestId("summary")).toBeInTheDocument();
  });

  it("a sub-tab only when it applies: no trail check without signing, no verification without the callback", async () => {
    render(<AuditTab project={project(false) as never} onUpdate={vi.fn()} />);
    expect(await screen.findByTestId("audit-subtab-history")).toBeInTheDocument();
    expect(screen.queryByTestId("audit-subtab-trail")).toBeNull();
    expect(screen.queryByTestId("audit-subtab-verification")).toBeNull();
  });

  it("the trail check marks open findings", async () => {
    render(<AuditTab project={project(true) as never} onUpdate={vi.fn()} />);
    await screen.findByTestId("audit-subtab-trail");
    expect(screen.queryByTestId("audit-subtab-trail-mark")).toBeNull();
    act(() => reportFindings?.(2));
    expect(screen.getByTestId("audit-subtab-trail-mark")).toBeInTheDocument();
    act(() => reportFindings?.(0));
    expect(screen.queryByTestId("audit-subtab-trail-mark")).toBeNull();
  });

  it("the choice is kept for the session; a sub-tab that does not apply falls back to Changes", async () => {
    render(<AuditTab project={project(true) as never} onUpdate={vi.fn()} />);
    fireEvent.click(await screen.findByTestId("audit-subtab-trail"));
    cleanup();
    render(<AuditTab project={project(true) as never} onUpdate={vi.fn()} />);
    await screen.findByTestId("audit-subtab-trail");
    expect(shown("trail")).toBe(true);
    cleanup();
    render(<AuditTab project={project(false) as never} onUpdate={vi.fn()} />);
    await screen.findByTestId("audit-subtab-history");
    expect(shown("changes")).toBe(true);
  });
});
