// Derived exposure level of an interface (dfd-graph-builder.ts,
// deriveExposureLevels): trust boundary first (leveled facts only — on a single
// page an interface is never a trust-boundary member), then chip boundary, then
// the physical boundary (PEL0–PEL4 → EL0–EL4) as the last fallback. 0.21 progress
// item 46: the full build derived it without the physical boundaries, the
// property-only save with them — an interface whose EL came only from its
// physical boundary got it on a property-only save and lost it again at the
// next full rebuild. Now every build uses the same fallback chain.
import { describe, expect, it } from "vitest";
import { dfdParser } from "features/dfd/services/dfd-parser";
import { DefaultDFDGraphBuilder } from "features/dfd/services/dfd-graph-builder";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const vertex = (type: string, id: string, x: number, y: number, w: number, h: number) =>
  `<object label="${id}" type="${type}" id="${id}">` +
  `<mxCell style="rounded=0;" vertex="1" parent="1">` +
  `<mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell></object>`;
const xml = (cells: string) => `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel>`;

/** An enclosure (physical boundary) with a debug interface on its edge, no trust boundary. */
function build(cells: string, props: Record<string, Record<string, unknown>>) {
  const parse = dfdParser.parse(xml(cells));
  for (const e of parse.elements) Object.assign((e.properties ??= {}) as Any, props[e.id] ?? {});
  return new DefaultDFDGraphBuilder().buildWithDerived({ elements: parse.elements, connections: parse.connections, assets: [] });
}
const ENCLOSURE = vertex("physicalboundary", "pb", 0, 0, 400, 300) + vertex("interface", "if1", 380, 100, 40, 40);

describe("interface exposure level — the physical boundary as the last fallback (item 46)", () => {
  it("only a physical boundary: the full build derives its PEL as the EL", () => {
    const { graph, derived } = build(ENCLOSURE, { pb: { physicalExposureLevel: "PEL2" } });
    expect(graph.elementsById.get("if1")!.properties).toMatchObject({ exposureLevel: "EL2", exposureLevelSource: "derived" });
    expect(derived.elements.get("if1")).toEqual({ exposureLevel: "EL2", exposureLevelSource: "derived" });
  });

  it("a chip boundary wins over the physical boundary (an interface is never a trust-boundary member on a single page)", () => {
    const { graph } = build(ENCLOSURE + vertex("chipboundary", "cb", 300, 50, 150, 150), {
      pb: { physicalExposureLevel: "PEL2" },
      cb: { defaultExposureLevel: "EL1" },
    });
    expect(graph.elementsById.get("if1")!.properties).toMatchObject({ exposureLevel: "EL1", exposureLevelSource: "derived" });
  });

  it("a manual EL stays", () => {
    const { graph } = build(ENCLOSURE, { pb: { physicalExposureLevel: "PEL2" }, if1: { exposureLevel: "EL0", exposureLevelSource: "manual" } });
    expect(graph.elementsById.get("if1")!.properties).toMatchObject({ exposureLevel: "EL0", exposureLevelSource: "manual" });
  });

  it("a rebuild keeps the PB-derived EL (it was removed as stale before)", () => {
    const { graph } = build(ENCLOSURE, { pb: { physicalExposureLevel: "PEL3" }, if1: { exposureLevel: "EL3", exposureLevelSource: "derived" } });
    expect(graph.elementsById.get("if1")!.properties).toMatchObject({ exposureLevel: "EL3", exposureLevelSource: "derived" });
  });
});
