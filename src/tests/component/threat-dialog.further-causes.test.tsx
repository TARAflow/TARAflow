// 0.22 item 6, D1 (update-key-credential-coverage.md §3.1): the threat dialog
// names the further gap causes the threat carries, in the UI language,
// under its root cause — resolved from the catalogue, nothing composed stored.
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import i18n from "i18n/services/i18n";
import { ThreatEvalDialog } from "features/threats/components/shared/threat-dialog";
import { createEmptyThreat, type Threat } from "features/threats/models/threat-types";
import { getLocalizedElementCause } from "features/threats/services/threat-catalog-service";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
    i18n: { language: "de" },
  }),
}));
Element.prototype.scrollIntoView = vi.fn();
beforeAll(async () => {
  await i18n.changeLanguage("de");
});
afterEach(cleanup);

const base: Threat = {
  ...createEmptyThreat("t1", "D", null, "Zone", "Z"),
  displayId: "MP1-D-1",
  templateId: "D-001",
  templateRef: { kind: "element", domain: "embedded" },
  threatDescription: "Resource exhaustion",
  attackDescription: "Flooding",
  causeDescription: "Own cause",
  linkedElement: { elementId: "mp1", displayId: "MP-1", elementName: "Controller", elementType: "Multiprocess" },
};
const open = (threat: Threat) =>
  render(<ThreatEvalDialog open threats={[threat]} initialIndex={0} configuration={{} as never} onSave={vi.fn()} onClose={vi.fn()} />);

describe("threat dialog — further causes (0.22 item 6, D1)", () => {
  it("lists the further causes in the UI language", () => {
    open({ ...base, furtherCauses: [{ kind: "element", domain: "gap", templateId: "D-001" }] });
    const box = screen.getByTestId("threat-further-causes");
    const german = getLocalizedElementCause("D-001", "gap", "de");
    expect(german).toBeTruthy();
    expect(box.textContent).toContain(german);
    expect(box.textContent).toContain("Further causes");
  });

  it("shown even without a root cause text; absent without further causes", () => {
    open({ ...base, causeDescription: "", furtherCauses: [{ kind: "element", domain: "gap", templateId: "D-001" }] });
    expect(screen.getByTestId("threat-further-causes")).toBeTruthy();
    cleanup();
    open(base);
    expect(screen.queryByTestId("threat-further-causes")).toBeNull();
  });
});
