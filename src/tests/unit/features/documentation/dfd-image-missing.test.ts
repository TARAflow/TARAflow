// src/tests/unit/features/documentation/dfd-image-missing.test.ts
//
// 0.21 item 41 (0.20 manual test): the Doc tab says why the report shows no
// DFD figure — the file holds no image of the diagram — and how it gets one.

import { describe, expect, it } from "vitest";
import { dfdImageMissing, validateProjectForDoc } from "features/documentation/utils/doc-generator";

const dfd = (patch: Record<string, unknown> = {}) =>
  ({ xml: "<mxfile/>", elements: [{ id: "P-1" }], connections: [], ...patch }) as never;

describe("dfdImageMissing", () => {
  it("names a classic DFD without its image and the way to get one", () => {
    const text = dfdImageMissing(dfd());
    expect(text).toContain("no image in the file");
    expect(text).toContain("Open the DFD tab");
  });

  it("is silent with the image, without a DFD and for an empty diagram", () => {
    expect(dfdImageMissing(dfd({ thumbnail: "data:image/svg+xml;base64,AA" }))).toBeNull();
    expect(dfdImageMissing(null as never)).toBeNull();
    expect(dfdImageMissing(dfd({ elements: [] }))).toBeNull();
  });

  it("lists the pages of a leveled DFD that have no image", () => {
    const pages = [
      { pageId: "top", name: "Top", order: 0, thumbnail: "data:x" },
      { pageId: "p1", name: "P-1 Controller", order: 1 },
      { pageId: "p2", name: "", order: 2 },
    ];
    // dfd.thumbnail mirrors Top: still a page is missing
    const text = dfdImageMissing(dfd({ pages, thumbnail: "data:x" }));
    expect(text).toContain("(P-1 Controller, p2)");
    expect(text).toContain("Open the DFD tab");
    expect(dfdImageMissing(dfd({ pages: pages.map((p) => ({ ...p, thumbnail: "data:x" })) }))).toBeNull();
  });

  it("treats a one-page DFD like a classic one (its image is dfd.thumbnail)", () => {
    const pages = [{ pageId: "top", name: "Top", order: 0 }];
    expect(dfdImageMissing(dfd({ pages, thumbnail: "data:x" }))).toBeNull();
    expect(dfdImageMissing(dfd({ pages }))).toContain("no image in the file");
  });

  it("is a Doc tab warning", () => {
    const project = { info: { name: "P" }, dfd: dfd(), assets: null, threats: null, risks: null } as never;
    expect(validateProjectForDoc(project).warnings.some((w) => w.includes("no image in the file"))).toBe(true);
  });
});
