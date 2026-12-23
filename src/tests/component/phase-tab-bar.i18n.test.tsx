// Manual test 0.21: the phase tabs ("General", "1 - Hazard", "4 - Threats", …)
// and the entries on the right stayed English in the German UI — the names
// came from PHASES' labels without a translation.
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it } from "vitest";
import i18n from "i18n/services/i18n";
import { PhaseTabs } from "app/components/navigation/phase-tab-bar";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

const show = (safetyRelevant: boolean) => {
  const project: Any = { id: "p", info: { safetyRelevant }, phaseStatus: {} };
  render(
    <I18nextProvider i18n={i18n}>
      <PhaseTabs project={project} activePhase={0} onPhaseChange={() => {}} />
    </I18nextProvider>,
  );
};
const tabText = () => screen.getAllByRole("button").map((b) => b.textContent ?? "").join(" | ");

describe("phase tab names", () => {
  it("German UI: German names, numbered as before", async () => {
    await i18n.changeLanguage("de");
    show(true);
    const text = tabText();
    for (const name of ["Allgemein", "1 - Gefährdung", "2 - DFD", "3 - Assets", "4 - Bedrohungen", "5 - Attack Tree", "6 - Risiko", "7 - Doku"]) {
      expect(text).toContain(name);
    }
    expect(text).not.toContain("General");
    expect(text).not.toContain("Threats");
  });

  it("English UI: the names as before; without safety relevance no Hazard tab", async () => {
    await i18n.changeLanguage("en");
    show(false);
    const text = tabText();
    for (const name of ["General", "1 - DFD", "2 - Assets", "3 - Threats", "4 - Attack Tree", "5 - Risk", "6 - Docs"]) {
      expect(text).toContain(name);
    }
    expect(text).not.toContain("Hazard");
  });
});
