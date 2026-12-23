// @vitest-environment jsdom
//
// Manual test 0.21 F1: scrolling the audit settings moved the tab bar out of
// view. The tab bar sits outside the scrolling DialogContent now — only the
// part below it scrolls.
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuditConfigDialog } from "features/audit/components/audit-config-dialog";
import { DEFAULT_AUDIT_CONFIG } from "features/audit/models/audit-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => String((o?.defaultValue as string | undefined) ?? k),
    i18n: { language: "en" },
  }),
}));

afterEach(cleanup);

describe("audit settings — fixed tab bar", () => {
  it("the tabs are not inside the scrolling content", () => {
    render(<AuditConfigDialog open config={DEFAULT_AUDIT_CONFIG} onSave={vi.fn()} onClose={vi.fn()} />);
    const tablist = screen.getByRole("tablist");
    const content = document.querySelector(".MuiDialogContent-root")!;
    expect(content).not.toBeNull();
    expect(content.contains(tablist)).toBe(false);
    // the content still follows the tab bar in the same dialog
    expect(tablist.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
