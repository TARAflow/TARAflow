// Manual test 0.21, B4: a strong element setting (side-channel protection =
// certified, signal authentication, a defined safe state …) marks catalogue
// measures as implemented when the threats are generated — but the flag was
// shown nowhere; the "Already implemented" badge read only the measures' own
// DFD properties. Now the badge also shows a measure the DFD implements this
// way, with the setting in its tooltip — in the threat and the risk dialog.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it } from "vitest";
import i18n from "i18n/services/i18n";
import { MitigationCoverageBadge } from "shared/components/mitigation-coverage-badge";
import { resolveMitigationDrafts } from "features/threats/services/threat-catalog-service";
import { getImplementedMitigationHints, mergeMitigationHints } from "features/threats/services/implemented-controls-mapper";

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

const show = (node: React.ReactElement) => render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>);

describe("measures implemented by an element setting", () => {
  it("a certified chip: its side-channel measures carry the setting after resolving, the potting does not", () => {
    const template = ["M-CB-I-001", "M-CB-SCA-001", "M-CB-SCA-002", "M-CB-SCA-003", "M-CB-SCA-004"].map((id) => ({ id }));
    const hints = getImplementedMitigationHints("ChipBoundary", { chipType: "mcu", sideChannelProtection: "certified" }, "I");
    const resolved = resolveMitigationDrafts(mergeMitigationHints(template, hints));
    const by = Object.fromEntries(resolved.map((m) => [m.id, m.implementedBy]));
    expect(by["M-CB-SCA-001"]).toEqual({ property: "sideChannelProtection", value: "certified" });
    expect(by["M-CB-SCA-003"]).toEqual({ property: "sideChannelProtection", value: "certified" });
    expect(by["M-CB-SCA-004"]).toBeUndefined();
  });

  it("the badge shows it, with the setting in the tooltip", async () => {
    show(<MitigationCoverageBadge coverage={null} implementedBy={{ property: "sideChannelProtection", value: "certified" }} />);
    const chip = screen.getByTestId("mitigation-implemented-by-setting");
    expect(chip.textContent).toBe("Already implemented");
    fireEvent.mouseOver(chip);
    expect(await screen.findByText(/as of the last threat generation/)).toBeTruthy();
    expect(screen.getByText(/sideChannelProtection = certified/)).toBeTruthy();
  });

  it("German UI", async () => {
    await i18n.changeLanguage("de");
    show(<MitigationCoverageBadge coverage={null} implementedBy={{ property: "sideChannelProtection", value: "certified" }} />);
    expect(screen.getByTestId("mitigation-implemented-by-setting").textContent).toBe("Bereits implementiert");
  });

  it("without the setting and without coverage nothing is shown (as before)", () => {
    show(<MitigationCoverageBadge coverage={null} />);
    expect(screen.queryByTestId("mitigation-implemented-by-setting")).toBeNull();
    expect(screen.queryByText("Already implemented")).toBeNull();
  });
});
