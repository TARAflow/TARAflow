// Customer report 2026-12-14 (0.20.3): choosing Dismiss, Uncertain or
// Confirm on a threat whose note (or text / measures) had been changed lost
// the decision. The decision saved the threat with the new relevance; the
// move to the next threat then saved it a second time from the dialog's
// old state — relevance still unrated — and that second save won (the tab
// merges each save into the threat as it stood before both). One decision
// is now exactly one save with the new relevance and the edits.
import React, { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThreatEvalDialog } from "features/threats/components/shared/threat-dialog";
import { createEmptyThreat, type Threat } from "features/threats/models/threat-types";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string } & Record<string, unknown>) =>
      (options?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(options?.[n] ?? "")),
    i18n: { language: "en" },
  }),
}));
Element.prototype.scrollIntoView = vi.fn();
afterEach(cleanup);

const threat = (id: string): Threat => ({
  ...createEmptyThreat(id, "T", null, "Sensor Board", "SB"),
  displayId: `${id}-T-1`,
  threatDescription: `${id} tampering`,
  linkedElement: { elementId: id.toLowerCase(), displayId: id, elementName: `flow ${id}`, elementType: "DataFlow" },
});

const saves: Array<{ id: string; updates: Partial<Threat> }> = [];

/**
 * Wired like ThreatsTab.handleSaveThreat: the threat is looked up in the
 * list of the current render and the update merged into it — two saves in
 * one click both start from the threat as it was before the click.
 */
const Harness: React.FC<{ onList: (list: Threat[]) => void }> = ({ onList }) => {
  const [threats, setThreats] = useState([threat("DF1"), threat("DF2")]);
  onList(threats);
  return (
    <ThreatEvalDialog
      open
      threats={threats}
      initialIndex={0}
      configuration={{} as never}
      onSave={(id, updates) => {
        saves.push({ id, updates });
        const source = threats.find((t) => t.id === id)!;
        setThreats((prev) => prev.map((t) => (t.id === id ? { ...source, ...updates } : t)));
      }}
      onClose={vi.fn()}
    />
  );
};

describe("a decision after editing the note", () => {
  it.each([
    ["Dismiss", "not_relevant"],
    ["Uncertain", "uncertain"],
    ["Confirm", "relevant"],
  ] as const)("%s: one save with the new relevance and the note", async (button, relevance) => {
    saves.length = 0;
    let list: Threat[] = [];
    render(<Harness onList={(l) => (list = l)} />);
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "Cable is inside the housing" } });
    fireEvent.click(screen.getByText(button));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 320));
    });
    expect(saves).toHaveLength(1);
    expect(saves[0].updates.relevance).toBe(relevance);
    expect(saves[0].updates.evalNote).toBe("Cable is inside the housing");
    const saved = list.find((t) => t.displayId === "DF1-T-1")!;
    expect(saved.relevance).toBe(relevance);
    expect(saved.evalNote).toBe("Cable is inside the housing");
  });

  it("moving on without a decision still saves the edited note once", async () => {
    saves.length = 0;
    let list: Threat[] = [];
    render(<Harness onList={(l) => (list = l)} />);
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "checked" } });
    fireEvent.click(screen.getAllByText("DF2-T-1")[0]);
    expect(saves).toHaveLength(1);
    expect(list.find((t) => t.displayId === "DF1-T-1")!.evalNote).toBe("checked");
  });
});
