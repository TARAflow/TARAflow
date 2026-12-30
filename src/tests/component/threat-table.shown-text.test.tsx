// src/tests/component/threat-table.shown-text.test.tsx
//
// 0.22 item 5b (threat-text-language.md §6): both threat tables show the
// texts through ThreatTextDisplayContext (a catalogue text in the UI
// language); the stored text stays as it is.

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ElementThreatTable } from "features/threats/components/per-element/element-threat-table";
import { InteractionThreatTable } from "features/threats/components/per-interaction/interaction-threat-table";
import { ThreatTextDisplayContext, type ShowThreatText } from "shared/hooks/threat-text-display";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      typeof o === "object" && o?.defaultValue !== undefined ? String(o.defaultValue) : k,
    i18n: { language: "de", exists: () => false },
  }),
}));
afterEach(cleanup);

const threat = {
  id: "T-1",
  displayId: "P1-S-1",
  strideCategory: "S",
  threatDescription: "Spoofing of the controller",
  attackDescription: "Forged frames",
  relevance: "unrated",
  workflowStatus: "open",
  source: "generated",
  proposedMitigations: [],
  proposedVerifications: [],
  linkedElement: { elementId: "p1", displayId: "P-1", name: "Controller", type: "Process" },
  dataFlow: { dataFlowId: "DF-1", sourceId: "e1", sourceName: "EE", sourceType: "ExternalEntity", targetId: "p1", targetName: "Controller", targetType: "Process", direction: "IN" },
};
const table = { trustBoundaryId: null, trustBoundaryName: "TB", displayIdentifier: "[TB]", threats: [threat] } as never;
const show: ShowThreatText = (id, field, stored) => (id === "T-1" ? `[de:${field}] ${stored}` : (stored ?? ""));

describe.each([
  ["per element", ElementThreatTable, "P-1"],
  ["per interaction", InteractionThreatTable, "DF-1"],
] as const)("threat table %s — texts shown in the UI language (0.22 item 5b)", (_name, Table, group) => {
  it("threat and attack text through the display function", () => {
    render(
      <ThreatTextDisplayContext.Provider value={show}>
        <Table table={table} tableIndex={0} configuration={{} as never} onEdit={() => {}} onDelete={() => {}} onAdd={() => {}} />
      </ThreatTextDisplayContext.Provider>,
    );
    fireEvent.click(screen.getByText(group));
    expect(screen.getAllByText("[de:threatDescription] Spoofing of the controller").length).toBeGreaterThan(0);
    expect(screen.getAllByText("[de:attackDescription] Forged frames").length).toBeGreaterThan(0);
  });
});
