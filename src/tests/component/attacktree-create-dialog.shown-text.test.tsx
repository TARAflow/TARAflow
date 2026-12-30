// src/tests/component/attacktree-create-dialog.shown-text.test.tsx
//
// 0.22 item 5b (review of c130659a): the threat selection of "Create attack
// tree" shows the threat text as the threat table does — a catalogue text in
// the UI language. The tree's title stays the stored text (copied when the
// tree is made).
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AttackTreeCreateDialog } from "features/attacktree/components/attacktree-create-dialog";
import { ThreatTextDisplayContext, type ShowThreatText } from "shared/hooks/threat-text-display";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string, o?: { defaultValue?: string }) => o?.defaultValue ?? k, i18n: { language: "de" } }),
}));
afterEach(cleanup);

const project = {
  threats: [{ id: "t1", displayId: "P1-T-1", strideCategory: "T", threatDescription: "Process input tampering" }],
  risks: [],
  assets: [],
} as never;
const show: ShowThreatText = (id, _f, text) => (id === "t1" ? "Manipulation der Prozesseingaben" : (text ?? ""));

describe("AttackTreeCreateDialog — threat selection in the UI language", () => {
  it("lists the threat with the text shown", () => {
    const onCreate = vi.fn();
    render(
      <ThreatTextDisplayContext.Provider value={show}>
        <AttackTreeCreateDialog open project={project} isCriticalWorkflow={false} onClose={() => {}} onCreate={onCreate} />
      </ThreatTextDisplayContext.Provider>,
    );
    fireEvent.click(screen.getByText("attacktree:tabs.attacktree.createDialog.threatBased"));
    // the dialog has several selects: open each until the one listing the threat
    const texts: string[] = [];
    for (const combo of screen.getAllByRole("combobox")) {
      fireEvent.mouseDown(combo);
      const list = screen.queryByRole("listbox");
      if (list) texts.push(...within(list).queryAllByRole("option").map((o) => o.textContent ?? ""));
      fireEvent.keyDown(list ?? combo, { key: "Escape" });
    }
    expect(texts).toContain("P1-T-1: Manipulation der Prozesseingaben");
    expect(texts.some((x) => x.includes("Process input tampering"))).toBe(false);
  });
});
