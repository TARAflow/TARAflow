// @vitest-environment jsdom
//
// Manual test 0.21 F1: the branch chip in the Audit toolbar showed only the
// name ("try-f") — it now has a branch icon and a tooltip naming it the
// current git branch that commits from the tab go to.

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
    i18n: { language: "en" },
  }),
}));

import { AuditToolbar } from "features/audit/components/audit-toolbar";

const props = {
  hasChanges: false,
  changeCount: 0,
  isConfigured: true,
  canCommit: false,
  onOpenConfig: () => {},
  onToggleDetail: () => {},
  onCommit: () => {},
  onRefresh: () => {},
  showDetail: false,
};

describe("AuditToolbar — current branch chip", () => {
  it("shows the branch with an icon and explains it in a tooltip", async () => {
    render(<AuditToolbar {...props} currentBranch="try-f" />);
    const chip = screen.getByTestId("audit-current-branch");
    expect(chip.textContent).toBe("try-f");
    expect(chip.querySelector("svg")).not.toBeNull();
    fireEvent.mouseOver(chip);
    expect(await screen.findByText(/Current git branch — commits from this tab go to this branch/)).toBeTruthy();
  });

  it("no branch, no chip", () => {
    render(<AuditToolbar {...props} />);
    expect(screen.queryByTestId("audit-current-branch")).toBeNull();
  });
});
