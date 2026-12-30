// src/tests/component/threat-dialog.shown-text.test.tsx
//
// 0.22 item 5b (threat-text-language.md §6): the threat dialog SHOWS a
// catalogue text in the UI language (ThreatTextDisplayContext) and keeps the
// stored text in the project language. Editing starts from the text shown;
// taking it over unchanged keeps the catalogue text (not customised, stored
// text untouched); a real change becomes the analyst's own text.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThreatEvalDialog } from "features/threats/components/shared/threat-dialog";
import { createEmptyThreat, type Threat } from "features/threats/models/threat-types";
import { ThreatTextDisplayContext, type ShowThreatText } from "shared/hooks/threat-text-display";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string } & Record<string, unknown>) =>
      (options?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(options?.[n] ?? "")),
    i18n: { language: "de" },
  }),
}));
Element.prototype.scrollIntoView = vi.fn();
afterEach(cleanup);

const threat: Threat = {
  ...createEmptyThreat("t1", "T", null, "Zone", "Z"),
  displayId: "P1-T-1",
  templateId: "T-001",
  threatDescription: "Process input tampering",
  attackDescription: "Attacker modifies inputs",
  linkedElement: { elementId: "p1", displayId: "P-1", elementName: "MyProcess", elementType: "Process" },
};
// the shown text: "[de] " + stored, for the dialog's threat (by its id)
// like the app's: only a field whose text is still the threat's stored (catalogue) text
const show: ShowThreatText = (id, field, stored) => (id === threat.id && stored && stored === threat[field] ? `[de] ${stored}` : (stored ?? ""));
const open = (onSave = vi.fn()) => {
  render(
    <ThreatTextDisplayContext.Provider value={show}>
      <ThreatEvalDialog open threats={[threat]} initialIndex={0} configuration={{} as never} onSave={onSave} onClose={vi.fn()} />
    </ThreatTextDisplayContext.Provider>,
  );
  return onSave;
};

describe.each([
  ["threat-text", "threatDescription", "Process input tampering"],
  ["attack-text", "attackDescription", "Attacker modifies inputs"],
] as const)("threat dialog — %s shown in the UI language (0.22 item 5b)", (id, field, stored) => {
  it("shows the text in the UI language", () => {
    open();
    expect(screen.getByTestId(`${id}-value`).textContent).toBe(`[de] ${stored}`);
  });

  it("editing starts from the text shown; ✓ unchanged keeps the catalogue text, stored in the project language", () => {
    const onSave = open();
    fireEvent.click(screen.getByTestId(`${id}-edit`));
    expect((screen.getByTestId(`${id}-input`) as HTMLInputElement).value).toBe(`[de] ${stored}`);
    fireEvent.click(screen.getByTestId(`${id}-save`));
    fireEvent.click(screen.getByTestId("threat-dialog-ok"));
    for (const [, updates] of onSave.mock.calls as [string, Partial<Threat>][]) {
      expect(updates[field]).toBe(stored);
      expect(updates.isTextCustomized).toBeFalsy();
    }
  });

  it("a real change becomes the analyst's own text", () => {
    const onSave = open();
    fireEvent.click(screen.getByTestId(`${id}-edit`));
    fireEvent.change(screen.getByTestId(`${id}-input`), { target: { value: "Eigener Text" } });
    fireEvent.click(screen.getByTestId(`${id}-save`));
    fireEvent.click(screen.getByTestId("threat-dialog-ok"));
    const last = onSave.mock.calls.at(-1)![1] as Partial<Threat>;
    expect(last[field]).toBe("Eigener Text");
    expect(last.isTextCustomized).toBe(true);
    expect(screen.queryByText(`[de] Eigener Text`)).toBeNull();
  });
});

// review of c130659a: isTextCustomized is the threat's — editing one text must
// not put the other one back into the project language
describe("threat dialog — one text edited, the other stays in the UI language", () => {
  it("attack text edited: the threat text is still shown translated", () => {
    open();
    fireEvent.click(screen.getByTestId("attack-text-edit"));
    fireEvent.change(screen.getByTestId("attack-text-input"), { target: { value: "Eigener Angriff" } });
    fireEvent.click(screen.getByTestId("attack-text-save"));
    expect(screen.getByTestId("attack-text-value").textContent).toBe("Eigener Angriff");
    expect(screen.getByTestId("threat-text-value").textContent).toBe("[de] Process input tampering");
  });
});

