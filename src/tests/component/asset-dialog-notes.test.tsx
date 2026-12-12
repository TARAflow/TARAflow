// Manual test 0.21 (A.2): the conversion to schema 15 keeps a retired value
// and the safety-function task as lines in the asset's notes — but the asset
// dialog showed no notes, so nobody could see them. The dialog shows and
// edits them now; an asset imported from a component keeps them read-only,
// like its description.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AssetDialog } from "features/assets/components/asset-dialog";
import { DEFAULT_ASSET_CONFIGURATION } from "features/assets/models/asset-types";
import type { Asset } from "features/assets/models/asset-types";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown> & { defaultValue?: string }) =>
      String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(o?.[n] ?? "")),
  }),
}));
afterEach(cleanup);

const TASK = "Retired in 0.21: marked as safety function — link the hazard it mitigates (mitigates edge)";
const bare = {
  id: "a-1", displayId: "FU-001", name: "Smoke detection", assetGroup: "data",
  properties: { description: "Detects smoke", notes: TASK },
  impactRatings: [{ criterionId: "financial_damage", value: 3 }],
  linkedDFDElements: [],
  securityGoals: ["C", "I", "A", "N", "AuthZ", "AuthN", "Acc"].map((type) => ({ type, level: "none", formalDescription: "" })),
} as unknown as Asset;
// one active goal with a rationale, so the dialog's validation lets the save through
const asset = {
  ...bare,
  securityGoals: bare.securityGoals.map((g) => (g.type === "I" ? { ...g, level: "medium", source: "manual", rationale: "Detection must not be altered" } : g)),
} as Asset;
const config = { ...DEFAULT_ASSET_CONFIGURATION, impactScale: "4-level" } as never;

describe("asset dialog — notes", () => {
  it("shows the notes with the retired line and saves an edit", () => {
    const onSave = vi.fn();
    render(<AssetDialog open asset={asset} configuration={config} onSave={onSave} onClose={() => {}} />);
    const notes = screen.getByTestId("asset-notes") as HTMLTextAreaElement;
    expect(notes.value).toBe(TASK);
    expect(notes.disabled).toBe(false);
    fireEvent.change(notes, { target: { value: "Linked to H-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].properties.notes).toBe("Linked to H-1");
    expect(onSave.mock.calls[0][0].properties.description).toBe("Detects smoke");
  });

  it("an imported asset shows its notes read-only", () => {
    render(<AssetDialog open asset={{ ...asset, importedFrom: "SD1 · Smoke Detector" }} configuration={config} onSave={() => {}} onClose={() => {}} />);
    expect((screen.getByTestId("asset-notes") as HTMLTextAreaElement).disabled).toBe(true);
  });
});
