// @vitest-environment jsdom
//
// Manual test 0.21 F1: "Strict" was hidden in the collapsed "Details" section
// and not found. It sits next to the Verify button now, and its label says
// that it also ignores acknowledgements.

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: string | Record<string, unknown>) =>
      typeof options === "string" ? options : ((options?.defaultValue as string | undefined) ?? key),
    i18n: { language: "en" },
  }),
}));

const setStrict = vi.fn();
vi.mock("features/audit/hooks/useAuditVerify", () => ({
  useAuditVerify: () => ({ result: null, loading: false, error: null, strict: false, setStrict, canRun: true, run: vi.fn(), reset: vi.fn() }),
}));
vi.mock("features/audit/services/git-service-renderer", () => ({
  createGitService: () => ({ raw: async () => ({ success: true, data: "" }) }),
}));

import { AuditVerifyPanel } from "features/audit/components/audit-verify-panel";

describe("AuditVerifyPanel — Strict next to the Verify button", () => {
  it("in the button's row, not inside the Details section; toggles strict", () => {
    render(<AuditVerifyPanel repoRoot="/r" anchor="anchor" branch="main" />);
    const button = screen.getByRole("button", { name: "Verify audit trail" });
    const strict = screen.getByLabelText("Strict (warnings as errors, acknowledgements ignored)");
    expect(button.parentElement!.contains(strict)).toBe(true);
    expect(strict.closest(".MuiAccordion-root")).toBeNull();
    fireEvent.click(strict);
    expect(setStrict).toHaveBeenCalledWith(true);
  });
});

describe("AuditVerifyPanel — provenance in the button row", () => {
  it("ref and anchor next to Strict, no Details section to open", () => {
    render(<AuditVerifyPanel repoRoot="/r" anchor="cb29c3341316741628" branch="try-f" />);
    const button = screen.getByRole("button", { name: "Verify audit trail" });
    const provenance = screen.getByTestId("audit-verify-provenance");
    expect(button.parentElement!.contains(provenance)).toBe(true);
    expect(provenance.textContent).toBe("ref: try-f · anchor: cb29c33413");
    expect(screen.queryByText("Details")).toBeNull();
  });
});
