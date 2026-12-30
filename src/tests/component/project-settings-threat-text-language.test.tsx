// "Language of the threat texts" (0.22 item 5b, threat-text-language.md §6):
// the project's stored language, absent = the UI language; a change is handed
// to the General tab (the app rewrites the texts); without a callback no field.

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProjectSettings } from "features/overview/components/project-settings";
import type { ProjectSettingsData } from "features/overview";

const ui = vi.hoisted(() => ({ language: "de-CH" }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.defaultValue as string | undefined) ?? k,
    i18n: { language: ui.language, exists: () => false },
  }),
}));

afterEach(cleanup);

const base: ProjectSettingsData = { strictMode: false, autoSave: true, autoSaveInterval: 2 };
const select = () => screen.getByLabelText("Language of the threat texts") as HTMLSelectElement;

describe("ProjectSettings — language of the threat texts", () => {
  it("shows the stored language; absent: the UI language", () => {
    render(<ProjectSettings settings={base} onUpdate={vi.fn()} threatTextLanguage="en" onThreatTextLanguageChange={vi.fn()} />);
    expect(select().value).toBe("en");
    cleanup();
    render(<ProjectSettings settings={base} onUpdate={vi.fn()} onThreatTextLanguageChange={vi.fn()} />);
    expect(select().value).toBe("de");
  });

  it("a change goes to the callback, not into the settings", () => {
    const onChange = vi.fn();
    const onUpdate = vi.fn();
    render(<ProjectSettings settings={base} onUpdate={onUpdate} threatTextLanguage="en" onThreatTextLanguageChange={onChange} />);
    fireEvent.change(select(), { target: { value: "de" } });
    expect(onChange).toHaveBeenCalledWith("de");
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("without a callback no field", () => {
    render(<ProjectSettings settings={base} onUpdate={vi.fn()} threatTextLanguage="en" />);
    expect(screen.queryByLabelText("Language of the threat texts")).toBeNull();
  });
});
