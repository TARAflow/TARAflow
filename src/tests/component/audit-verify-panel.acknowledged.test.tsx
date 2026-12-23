// @vitest-environment jsdom
//
// AVE v3 (roadmap 0.21): acknowledged findings leave the severity groups and
// show in their own collapsed group with rationale, who and when; the verdict
// says they are there.

import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeFinding, toResult, type Finding } from "features/audit/services/verify/findings";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | Record<string, unknown>) => {
      const text = typeof options === "string" ? options : ((options?.defaultValue as string | undefined) ?? key);
      return typeof options === "object" ? text.replace(/\{\{(\w+)\}\}/g, (_, n) => String(options?.[n] ?? "")) : text;
    },
    i18n: { language: "en" },
  }),
}));

const acked = (f: Finding): Finding => ({ ...f, acknowledged: { rationale: "Before signing was set up.", by: "Analyst <a@example.com>", at: "2026-12-11" } });
let strict = false;
const findings = () => [
  acked(makeFinding("SIG_UNSIGNED", { commit: "c1aaaaaaaaaa" })),
  makeFinding("TCS_NONREPRODUCIBLE", { commit: "c2bbbbbbbbbb", context: { path: "b.tara.json" } }),
  acked(makeFinding("TCS_NONREPRODUCIBLE", { commit: "c1aaaaaaaaaa", context: { path: "a.tara.json" } })),
  makeFinding("PRE_ANCHOR_COMMITS", { commit: "c0" }),
];
let result = toResult(findings(), strict);
vi.mock("features/audit/hooks/useAuditVerify", () => ({
  useAuditVerify: () => ({ result, loading: false, error: null, strict, setStrict: vi.fn(), canRun: true, run: vi.fn(), reset: vi.fn() }),
}));
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () => ({ raw: async () => ({ success: true, data: "" }) }),
}));

import { AuditVerifyPanel } from "features/audit/components/audit-verify-panel";

describe("AuditVerifyPanel — acknowledged findings (AVE v3)", () => {
  it("open findings in the groups, acknowledged ones collapsed with rationale, who and when", () => {
    render(<AuditVerifyPanel repoRoot="/r" anchor="anchor" branch="main" />);
    const errors = screen.getByTestId("audit-verify-group-error");
    expect(within(errors).getByText("Errors (1)")).toBeTruthy();
    expect(within(errors).getAllByTestId("audit-verify-row")).toHaveLength(1);
    expect(within(errors).getByTestId("audit-verify-row").textContent).toContain("b.tara.json");

    const group = screen.getByTestId("audit-verify-acknowledged");
    expect(group.textContent).toContain("Acknowledged (2)");
    fireEvent.click(within(group).getByText("Acknowledged (2)"));
    const rows = within(group).getAllByTestId("audit-verify-acknowledged-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Analyst <a@example.com>, 2026-12-11: Before signing was set up.");
    expect(rows[1].textContent).toContain("a.tara.json");
    expect(group.textContent).toContain("they do not fail the verification");
  });

  it("all open checks pass: the verdict names the acknowledged findings; strict says they count", async () => {
    result = toResult([findings()[0], findings()[3]], false);
    const { unmount } = render(<AuditVerifyPanel repoRoot="/r" anchor="anchor" branch="main" />);
    expect(screen.getByText("Every open check passed — 1 acknowledged finding(s) below.")).toBeTruthy();
    expect(screen.queryByTestId("audit-verify-group-error")).toBeNull();
    unmount();

    strict = true;
    result = toResult([findings()[0]], true);
    render(<AuditVerifyPanel repoRoot="/r" anchor="anchor" branch="main" />);
    expect(screen.getByText("Problems found")).toBeTruthy();
    // manual test 0.21 F1: with Strict it stands in its group again, marked, without
    // "Acknowledge…" — and only there: no Acknowledged group (it stood twice)
    expect(screen.queryByTestId("audit-verify-acknowledged")).toBeNull();
    const errors = screen.getByTestId("audit-verify-group-error");
    expect(within(errors).getByText("Errors (1)")).toBeTruthy();
    const row = within(errors).getByTestId("audit-verify-row");
    expect(row.textContent).toContain("c1aaaaaaaa");
    expect(within(row).getByTestId("audit-verify-row-acknowledged").textContent).toBe("acknowledged — counts with Strict");
    expect(within(row).queryByText(/Acknowledge/)).toBeNull();
    fireEvent.mouseOver(within(row).getByTestId("audit-verify-row-acknowledged"));
    expect(await screen.findByText(/Strict: acknowledged findings count at their severity\. Analyst <a@example\.com>, 2026-12-11: Before signing was set up\./)).toBeTruthy();
  });
});
