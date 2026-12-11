// @vitest-environment jsdom
//
// AVE v3, part 2 (0.21 item 36): a row whose rule can be acknowledged offers
// "Acknowledge…"; the dialog asks for a rationale, hands every finding of the
// row (one per file) to onAcknowledge and verifies again. Rules that are to be
// fixed offer nothing.

import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeFinding, toResult } from "features/audit/services/verify/findings";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | Record<string, unknown>) => {
      const text = typeof options === "string" ? options : ((options?.defaultValue as string | undefined) ?? key);
      return typeof options === "object" ? text.replace(/\{\{(\w+)\}\}/g, (_, n) => String(options?.[n] ?? "")) : text;
    },
    i18n: { language: "en" },
  }),
}));

const run = vi.fn(async () => undefined);
const result = toResult(
  [
    makeFinding("SIGNER_NOT_AUTHORIZED", { commit: "c9" }),
    makeFinding("TCS_NONREPRODUCIBLE", { commit: "c1aaaaaaaaaa", context: { path: "a.tara.json" } }),
    makeFinding("TCS_NONREPRODUCIBLE", { commit: "c1aaaaaaaaaa", context: { path: "b.tara.json" } }),
    makeFinding("TCS_NONREPRODUCIBLE", { commit: "c2bbbbbbbbbb", context: { path: "c.tara.json" } }),
  ],
  false,
);
vi.mock("features/audit/hooks/useAuditVerify", () => ({
  useAuditVerify: () => ({ result, loading: false, error: null, strict: false, setStrict: vi.fn(), canRun: true, run, reset: vi.fn() }),
}));
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () => ({ raw: async () => ({ success: true, data: "" }) }),
}));

import { AuditVerifyPanel } from "features/audit/components/audit-verify-panel";

const rowOf = (text: string) => screen.getAllByTestId("audit-verify-row").find((r) => r.textContent!.includes(text))!;

describe("AuditVerifyPanel — Acknowledge… (AVE v3)", () => {
  it("only rows that can be acknowledged offer it, and only with onAcknowledge", () => {
    const { unmount } = render(<AuditVerifyPanel repoRoot="/r" anchor="anchor" branch="main" />);
    expect(screen.queryAllByTestId("audit-verify-acknowledge")).toHaveLength(0);
    unmount();

    render(<AuditVerifyPanel repoRoot="/r" anchor="anchor" branch="main" onAcknowledge={vi.fn()} />);
    expect(within(rowOf("SIGNER_NOT_AUTHORIZED")).queryByTestId("audit-verify-acknowledge")).toBeNull();
    expect(within(rowOf("c1aaaaaaaa")).getByTestId("audit-verify-acknowledge")).toBeTruthy();
    expect(within(rowOf("c2bbbbbbbb")).getByTestId("audit-verify-acknowledge")).toBeTruthy();
  });

  it("the rationale is required; every finding of the row goes to onAcknowledge, then it verifies again", async () => {
    run.mockClear();
    const onAcknowledge = vi.fn(async () => null);
    render(<AuditVerifyPanel repoRoot="/r" anchor="anchor" branch="main" onAcknowledge={onAcknowledge} acknowledgeAs="Analyst <a@example.com>" />);
    fireEvent.click(within(rowOf("c1aaaaaaaa")).getByTestId("audit-verify-acknowledge"));
    const dialog = screen.getByTestId("audit-verify-acknowledge-dialog");
    expect(dialog.textContent).toContain("2 files");
    expect(dialog.textContent).toContain("Recorded as Analyst <a@example.com>");
    const confirm = screen.getByTestId("audit-verify-acknowledge-confirm") as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("audit-verify-acknowledge-rationale"), { target: { value: "  Written by the migration script. " } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByTestId("audit-verify-acknowledge-dialog")).toBeNull());
    expect(onAcknowledge).toHaveBeenCalledTimes(1);
    const [findings, rationale] = onAcknowledge.mock.calls[0] as unknown as [Array<{ commit: string; context: { path: string } }>, string];
    expect(rationale).toBe("Written by the migration script.");
    expect(findings.map((f) => `${f.commit}:${f.context.path}`)).toEqual(["c1aaaaaaaaaa:a.tara.json", "c1aaaaaaaaaa:b.tara.json"]);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("an error keeps the dialog open and shows it; no new verification", async () => {
    run.mockClear();
    const onAcknowledge = vi.fn(async () => "gpg failed");
    render(<AuditVerifyPanel repoRoot="/r" anchor="anchor" branch="main" onAcknowledge={onAcknowledge} />);
    fireEvent.click(within(rowOf("c2bbbbbbbb")).getByTestId("audit-verify-acknowledge"));
    fireEvent.change(screen.getByTestId("audit-verify-acknowledge-rationale"), { target: { value: "r" } });
    fireEvent.click(screen.getByTestId("audit-verify-acknowledge-confirm"));
    await waitFor(() => expect(screen.getByText("gpg failed")).toBeTruthy());
    expect(screen.getByTestId("audit-verify-acknowledge-dialog")).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
    expect((onAcknowledge.mock.calls[0] as unknown as [Array<{ commit: string }>])[0].map((f) => f.commit)).toEqual(["c2bbbbbbbbbb"]);
  });
});
