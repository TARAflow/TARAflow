// src/tests/component/same-project-id-dialog.test.tsx
//
// 0.21 item 42: the notice before a file with the id of an open project
// replaces it.

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SameProjectIdDialog } from "app/components/dialogs/same-project-id-dialog";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

afterEach(cleanup);

const prompt = { openName: "Orig", openPath: "/w/orig.tara.json", newPath: "/w/copy.tara.json", unsaved: false };

describe("SameProjectIdDialog", () => {
  it("shows both files and no loss warning without unsaved changes", () => {
    render(<SameProjectIdDialog prompt={prompt} onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByTestId("same-id-open-path").textContent).toBe("/w/orig.tara.json");
    expect(screen.getByTestId("same-id-new-path").textContent).toBe("/w/copy.tara.json");
    expect(screen.queryByTestId("same-id-unsaved")).toBeNull();
  });

  it("warns that unsaved changes are lost", () => {
    render(<SameProjectIdDialog prompt={{ ...prompt, unsaved: true }} onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByTestId("same-id-unsaved")).toBeTruthy();
  });

  it("confirm and cancel call their handlers", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<SameProjectIdDialog prompt={prompt} onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByText("dialogs.sameProjectId.confirm"));
    fireEvent.click(screen.getByText("common.cancel"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
