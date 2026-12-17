// Manual test 0.21: with no project open the start page was English in the
// German UI — the texts were written into the component although
// common.json has them (emptyState.*) in both languages.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "i18n/services/i18n";
import { EmptyState } from "app/components/layout/empty-state-layout";

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

const show = (onOpenProject = vi.fn()) =>
  render(
    <I18nextProvider i18n={i18n}>
      <EmptyState onOpenProject={onOpenProject} />
    </I18nextProvider>,
  );

describe("start page without a project", () => {
  it("German UI: German texts", async () => {
    await i18n.changeLanguage("de");
    show();
    expect(screen.getByText("Kein Projekt geöffnet")).toBeTruthy();
    expect(screen.getByText(/Erstellen Sie ein neues Projekt/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bestehendes Projekt öffnen" })).toBeTruthy();
    expect(screen.queryByText("No Project Open")).toBeNull();
  });

  it("English UI: English texts; the button opens a project", async () => {
    await i18n.changeLanguage("en");
    const open = vi.fn();
    show(open);
    expect(screen.getByText("No Project Open")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open Existing Project" }));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
