// src/tests/component/asset-graph-move.test.tsx
//
// Asset graph design FR-V17 (doc/design/InProgress/DFD/asset-graph-hazards-and-node-
// move.md): dragging a node moves it (Ctrl / ⌘ + drag pans, as in
// draw.io) — a vertical-lane node along its
// lane, a side-column node freely in x and onto a level row; the other nodes
// and the project stay as they are; the position is
// remembered locally (FR-V15) and survives until "Rearrange". The click that
// ends a move does not select the node.

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssetGraphView, positionsStorageKey, type AssetGraphSource } from "features/dfd/asset-graph";
import { LANE_HEIGHT, ROW_HEIGHT } from "features/dfd/asset-graph/layout-asset-graph";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      ((o?.defaultValue as string | undefined) ?? k).replace(/\{\{(\w+)\}\}/g, (_, n) => String(o?.[n] ?? "")),
    i18n: { language: "en", exists: () => false },
  }),
}));

const source: AssetGraphSource = {
  assets: [
    { id: "d1", displayId: "DA-001", name: "Measure Data", assetGroup: "data" },
    { id: "d2", displayId: "DA-002", name: "Config", assetGroup: "data" },
    { id: "h1", displayId: "HU-001", name: "Operator", assetGroup: "human" },
  ],
  relations: [],
  elements: [],
};

const onSelectAsset = vi.fn();
const view = () =>
  render(<AssetGraphView source={source} selectedAssetId={null} onSelectAsset={onSelectAsset} projectId="proj-1" />);
/** Preset "All" (also the start preset). */
const showAll = () => {
  fireEvent.mouseDown(within(screen.getByTestId("asset-graph-preset")).getByRole("combobox"));
  fireEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: "all" }));
};
const at = (id: string) =>
  screen.getByTestId(`asset-graph-node-${id}`).getAttribute("transform")!.match(/translate\(([-\d.]+),([-\d.]+)\)/)!
    .slice(1)
    .map(Number);
const drag = (id: string, dx: number, keys: { ctrlKey?: boolean; metaKey?: boolean } = {}) => {
  const node = screen.getByTestId(`asset-graph-node-${id}`);
  fireEvent.pointerDown(node, { button: 0, clientX: 100, clientY: 100, ...keys });
  act(() => {
    window.dispatchEvent(new PointerEvent("pointermove", { clientX: 100 + dx, clientY: 130 }));
  });
  act(() => {
    window.dispatchEvent(new PointerEvent("pointerup", { clientX: 100 + dx, clientY: 130 }));
  });
  fireEvent.click(node);
};

beforeEach(() => {
  localStorage.clear();
  onSelectAsset.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("AssetGraphView — moving a node (FR-V17)", () => {
  it("a drag moves only that node, along its lane; the click does not select", () => {
    view();
    showAll();
    const [x1, y1] = at("d1");
    const d2 = at("d2");
    const h1 = at("h1");
    drag("d1", 200);
    expect(at("d1")).toEqual([x1 + 200, y1]); // zoom k = 1
    expect(at("d2")).toEqual(d2);
    expect(at("h1")).toEqual(h1);
    expect(onSelectAsset).not.toHaveBeenCalled();
  });

  it("Ctrl + drag and ⌘ + drag on a node pan instead: no move, the click selects", () => {
    view();
    const before = at("d1");
    drag("d1", 200, { ctrlKey: true });
    expect(at("d1")).toEqual(before);
    drag("d1", -90, { metaKey: true });
    expect(at("d1")).toEqual(before);
    expect(onSelectAsset).toHaveBeenCalledWith("d1");
  });

  it("a click (or a jitter below the threshold) selects and does not move", () => {
    view();
    const before = at("d1");
    const node = screen.getByTestId("asset-graph-node-d1");
    fireEvent.pointerDown(node, { button: 0, clientX: 100, clientY: 100 });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 102, clientY: 101 }));
    });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointerup", { clientX: 102, clientY: 101 }));
    });
    fireEvent.click(node);
    expect(at("d1")).toEqual(before);
    expect(onSelectAsset).toHaveBeenCalledWith("d1");
  });

  it("a side-column node moves freely in x and snaps onto a level row (FR-V17d)", () => {
    view();
    showAll();
    const [hx, hy] = at("h1");
    const [, dataY] = at("d1");
    expect(hy).not.toBe(dataY);
    const node = screen.getByTestId("asset-graph-node-h1");
    fireEvent.pointerDown(node, { button: 0, clientX: 100, clientY: 100 });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: -400, clientY: 100 + (dataY - hy) + 25 }));
    });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointerup", { clientX: -400, clientY: 100 + (dataY - hy) + 25 }));
    });
    // Next to the data assets, exactly on their row.
    expect(at("h1")).toEqual([hx - 500, dataY]);
  });

  it("the free rows above everything take a side-column node (FR-V17g)", () => {
    view();
    showAll();
    expect(screen.getByTestId("asset-graph-free-row")).toBeTruthy();
    expect(screen.getByTestId("asset-graph-free-row-2")).toBeTruthy();
    const [hx] = at("h1");
    const node = screen.getByTestId("asset-graph-node-h1");
    fireEvent.pointerDown(node, { button: 0, clientX: 100, clientY: 100 });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 100, clientY: -5000 }));
    });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointerup", { clientX: 100, clientY: -5000 }));
    });
    // Dragged far up: the topmost row — the upper of the second free row's three rows.
    const free2Y = Number(screen.getByTestId("asset-graph-free-row-2").getAttribute("y")) - 6 + LANE_HEIGHT / 2;
    expect(at("h1")).toEqual([hx, free2Y - ROW_HEIGHT]);
  });

  it("a vertical-lane node does not leave its lane — it snaps onto one of its three rows", () => {
    view();
    const [x1, y1] = at("d1");
    expect(screen.getAllByTestId("asset-graph-row-data")).toHaveLength(3);
    const node = screen.getByTestId("asset-graph-node-d1");
    fireEvent.pointerDown(node, { button: 0, clientX: 100, clientY: 100 });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 150, clientY: 400 }));
    });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointerup", { clientX: 150, clientY: 400 }));
    });
    // Far down: the lane's bottom row, not the lane below.
    expect(at("d1")).toEqual([x1 + 50, y1 + ROW_HEIGHT]);
  });

  it("the move is remembered locally and kept on reopening; Rearrange discards it", () => {
    view();
    const [x1, y1] = at("d1");
    drag("d1", 300);
    cleanup();
    const stored = JSON.parse(localStorage.getItem(positionsStorageKey("proj-1"))!);
    expect(stored.p.d1).toEqual([x1 + 300, y1]);
    view();
    expect(at("d1")).toEqual([x1 + 300, y1]);
    fireEvent.click(screen.getByTestId("asset-graph-rearrange"));
    expect(at("d1")).not.toEqual([x1 + 300, y1]);
  });

  it("Ctrl / ⌘ + Shift + → moves the focused node a third of the spacing (FR-V17e)", () => {
    view();
    const [x1, y1] = at("d1");
    const node = screen.getByTestId("asset-graph-node-d1");
    node.focus();
    fireEvent.keyDown(node, { key: "ArrowRight", ctrlKey: true, shiftKey: true });
    expect(at("d1")).toEqual([x1 + 50, y1]);
    // ↑/↓ move a vertical-lane node one row, inside its lane.
    fireEvent.keyDown(node, { key: "ArrowDown", ctrlKey: true, shiftKey: true });
    expect(at("d1")).toEqual([x1 + 50, y1 + ROW_HEIGHT]);
    fireEvent.keyDown(node, { key: "ArrowDown", ctrlKey: true, shiftKey: true });
    expect(at("d1")).toEqual([x1 + 50, y1 + ROW_HEIGHT]);
  });

  it("Ctrl / ⌘ + Shift + ↓ moves a side-column node one row down", () => {
    view();
    showAll();
    const [hx, hy] = at("h1");
    const node = screen.getByTestId("asset-graph-node-h1");
    node.focus();
    fireEvent.keyDown(node, { key: "ArrowDown", ctrlKey: true, shiftKey: true });
    expect(at("h1")).toEqual([hx, hy + ROW_HEIGHT]);
  });
});
