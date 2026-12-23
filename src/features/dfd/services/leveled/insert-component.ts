// ==================== INSERT COMPONENT INSTANCE ====================
// Multi-project TARA (doc/design/Done/multi-project-tara-design.md v3, §5, §6):
// puts one instance of an imported component into the machine DFD. Pure —
// XML in, XML out; the caller saves the result at once with its records
// (persistence.commitXml) and loads it into draw.io.
//
// What it builds (leveled DFD, doc/design/Done/DFD/leveled-dfd-multi-diagram-design.md):
//   - a multiprocess on the parent page, linked to its child page
//   - the component's pages as child pages: its top page decomposes the new
//     multiprocess, deeper pages keep their tree
//   - every component external entity (EE) becomes a context copy of the
//     machine element it is mapped to (or of a new EE on the parent page)
//   - every component flow between an EE and the component becomes a flow
//     DEFINED on the parent page (machine element ↔ multiprocess) with its
//     occurrence on the child page (context copy ↔ inner element) — endpoint
//     stitching ("deepest wins") resolves it to the inner element, so the
//     pages balance by construction
//   - the component's outer boundaries ("shells": those every part of the
//     component is inside — trust boundaries without the interfaces, which
//     sit on their border) appear around the multiprocess on the parent page
//     as ATTACHED copies (link role "ref", attached): the machine's top page
//     shows the case and the trust zone the component brings, but they stay
//     the component's — defined on its (locked) page, removed with it
//     (user 2026-11-08). Inner boundaries (e.g. a chip that not every
//     interface is on) stay on the child page only.
//   - the component's interfaces on a physical shell (the case) that a
//     boundary flow crosses appear as ATTACHED copies on the border of the
//     case copy, where the flow from the machine element to the multiprocess
//     crosses it (0.21 item 37, user 2026-11-19) — one per interface and
//     machine element. Drawing only: the effective model never counts an
//     attached copy as crossed (the component's page carries the facts).
//   - flows between two EEs are dropped (out of scope, DFD_EE_TO_EE_FLOW)
//   - records with the component's properties for every new tfId, so the
//     save keeps them (properties travel with the record id)
//
// Identity: every component tfId becomes a deterministic tfId of the
// instance (FNV-1a of instance id + component id) — two instances never
// collide, and an update of the same instance keeps the ids. Display ids
// keep the component's with the instance prefix ("CAM1:P-3", E9); the
// multiprocess and the boundary flows are machine elements and get the
// placeholders of the shape library (MP-xx, DF-xx) for the machine's
// numbering. Assets (patch 13, E5): the component's asset mirror becomes
// instance assets (ids per instance, prefixed display ids) and the
// elements' / flows' asset relations point to them; relations to the
// component's EEs are dropped (an EE became a machine element).
//
// Known limit (design §17 I2): a component flow between an EE and a
// boundary element (e.g. a chip boundary) cannot be stitched — boundaries
// are never inside a decomposed multiprocess — and gives
// BAL_AMBIGUOUS_ENDPOINT in the machine.

import { fnv1aHex12 } from "shared/utils/fnv1a";
import type { DFDCellLink, DFDConnection, DFDElement, DFDPage } from "../../models/dfd-types";
import type { DFDAsset } from "../../models/dfd-asset-types";
import { collectCellIdentities, identityOf, type CellIdentity } from "../parsers/identity-reader";
import { isDfdDecorationType } from "../parsers/xml-parser";
import { pageLink, ROOT_PAGE_NAME } from "./child-pages";
import { buildDfdGraph } from "../build-dfd-graph";

export interface ComponentDfdInput {
  xml: string;
  pages?: readonly DFDPage[];
  elements: readonly DFDElement[];
  connections: readonly DFDConnection[];
  /** The DFD asset mirror (patch 13: assets per instance, E5). */
  assets?: readonly DFDAsset[];
}

export interface InsertComponentInput {
  machine: ComponentDfdInput;
  component: ComponentDfdInput;
  /** Seed of the instance's ids — stable for the life of the instance. */
  instanceId: string;
  /** Display-id prefix, e.g. "CAM1". */
  prefix: string;
  /** Page of the machine the multiprocess goes on (pageId; "" = the first page). */
  parentPageId: string;
  multiprocess: { name: string; x: number; y: number };
  /**
   * Move the multiprocess (with the room its boundaries take around it) to
   * the first free place from x / y on, so it does not land on — and under —
   * a machine element (manual test 2026-11-19). An update keeps its place.
   */
  placeFree?: boolean;
  /**
   * Component EE id → machine tfId on the parent page; absent / undefined =
   * take the EE over as a new external entity on the parent page (E1).
   */
  eeMapping: Readonly<Record<string, string | undefined>>;
  /**
   * Machine tfId → the id label text it keeps (an update: the multiprocess
   * and the boundary flows keep the machine's numbers). Every other machine
   * placeholder (MP-xx, EE-xx, DF-xx) gets the next free number.
   */
  keptLabels?: ReadonlyMap<string, string>;
}

export interface InsertComponentResult {
  xml: string;
  pages: DFDPage[];
  /** New records only — to be added to the machine's elements / connections / asset mirror. */
  elements: DFDElement[];
  connections: DFDConnection[];
  /** The component's assets as instance assets (ids per instance, prefixed display ids). */
  assets: DFDAsset[];
  multiprocessTfId: string;
  /** Page id of the child page of the multiprocess. */
  childPageId: string;
  /** Component tfId → machine tfId (EEs → their mapped / new machine element). */
  idMap: Record<string, string>;
}

export class InsertComponentError extends Error {}

/**
 * The machine tfId of a component element / flow in one instance —
 * deterministic, so an update keeps it and the app can recompute it (e.g.
 * the boundary flows of an instance for CMP_FLOW_NOT_IN_COMPONENT).
 */
export function componentInstanceTfId(instanceId: string, componentTfId: string): string {
  return `cmp${fnv1aHex12(`${instanceId}|${componentTfId}`)}`;
}

/** The machine id of a component asset in one instance (patch 13, E5). */
export function instanceAssetId(instanceId: string, componentAssetId: string): string {
  return componentInstanceTfId(instanceId, `asset|${componentAssetId}`);
}

/** The tfId of an instance's multiprocess. */
export function instanceMultiprocessTfId(instanceId: string): string {
  return componentInstanceTfId(instanceId, "multiprocess");
}

const MP_STYLE = "shape=ext;double=1;rounded=1;whiteSpace=wrap;html=1;arcSize=50;margin=1;strokeWidth=2;";
const EE_STYLE = "rounded=0;whiteSpace=wrap;html=1;strokeWidth=1;";
// as the libraries' straight data flow: the name without a white box behind it
const FLOW_STYLE = "endArrow=classic;html=1;rounded=0;enumerate=0;labelBackgroundColor=none;";
const IDLABEL_STYLE = "rounded=0;html=1;strokeColor=#0000CC;fillColor=none;autosize=1;";

function parseXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) {
    throw new InsertComponentError("XML could not be parsed");
  }
  return doc;
}

/** An mxfile with <diagram> pages; a bare <mxGraphModel> becomes one page. */
function asMxfile(doc: Document, fallbackPageId: string): Document {
  if (doc.documentElement.tagName === "mxfile") return doc;
  if (doc.documentElement.tagName !== "mxGraphModel") {
    throw new InsertComponentError(`unexpected root <${doc.documentElement.tagName}>`);
  }
  const wrapped = parseXml(`<mxfile><diagram id="${fallbackPageId}" name="${ROOT_PAGE_NAME}"></diagram></mxfile>`);
  wrapped.getElementsByTagName("diagram")[0].appendChild(wrapped.importNode(doc.documentElement, true));
  return wrapped;
}

function diagrams(doc: Document): Element[] {
  return Array.from(doc.getElementsByTagName("diagram"));
}

function rootOf(diagram: Element): Element {
  const root = diagram.getElementsByTagName("root")[0];
  if (!root) throw new InsertComponentError(`page "${diagram.getAttribute("name")}" has no model (compressed?)`);
  return root;
}

/** The cells of a page: <object>/<UserObject> wrappers and bare <mxCell>s with an id. */
function cellsOf(root: Element): Element[] {
  return Array.from(root.children).filter((c) => !!c.getAttribute("id"));
}

/** The mxCell carrying parent / source / target / geometry of a cell element. */
function mxCellOf(cell: Element): Element {
  return cell.tagName === "mxCell" ? cell : (cell.getElementsByTagName("mxCell")[0] ?? cell);
}

const typeOf = (cell: Element) => (cell.getAttribute("type") ?? "").toLowerCase();
const isRoot = (id: string) => id === "0" || id === "1";

function idlabelOf(root: Element, cellId: string): Element | undefined {
  return cellsOf(root).find((c) => typeOf(c) === "idlabel" && mxCellOf(c).getAttribute("parent") === cellId);
}

function el(doc: Document, xml: string): Element {
  return doc.importNode(parseXml(xml).documentElement, true) as Element;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function idlabelXml(id: string, parent: string, text: string): string {
  return `<object label="${esc(text)}" type="idlabel" id="${esc(id)}"><mxCell connectable="0" parent="${esc(parent)}" style="${IDLABEL_STYLE}" vertex="1"><mxGeometry height="18.08" relative="1" width="35" as="geometry"/></mxCell></object>`;
}

const BOUNDARY_TYPES = new Set(["TrustBoundary", "PhysicalBoundary", "ChipBoundary"]);

/**
 * The component's shells: boundaries every part of the component (not its
 * EEs, not other boundaries) is inside, by the membership the analysis uses
 * (dfd graph). An interface counts for physical and chip boundaries only —
 * on a trust boundary it is the crossing point, not a member (D14).
 */
export function shellBoundaryIds(component: ComponentDfdInput): string[] {
  return shellsOf(component).shells;
}

type ComponentGraph = ReturnType<typeof buildDfdGraph>;

function shellsOf(component: ComponentDfdInput): { shells: string[]; graph?: ComponentGraph } {
  const members = component.elements.filter((e) => e.type !== "ExternalEntity" && !BOUNDARY_TYPES.has(e.type));
  const boundaries = component.elements.filter((e) => BOUNDARY_TYPES.has(e.type));
  if (members.length === 0 || boundaries.length === 0) return { shells: [] };
  let graph: ComponentGraph;
  try {
    // The graph builder writes nothing into the records (0.21, graph builder
    // design G5) — a stored snapshot's records need no copy any more.
    graph = buildDfdGraph({
      xml: component.xml,
      pages: component.pages as DFDPage[] | undefined,
      elements: component.elements as DFDElement[],
      connections: component.connections as DFDConnection[],
      assets: [],
    });
  } catch {
    return { shells: [] };
  }
  const membership = (type: string, id: string): readonly string[] =>
    (type === "TrustBoundary"
      ? graph.elementTrustBoundaries.get(id)
      : type === "ChipBoundary"
        ? graph.elementChipBoundaries.get(id)
        : graph.elementPhysicalBoundaries.get(id)) ?? [];
  const shells = boundaries
    .filter((b) =>
      members.every((m) => (b.type === "TrustBoundary" && m.type === "Interface") || membership(b.type, m.id).includes(b.id)),
    )
    .map((b) => b.id);
  return { shells, graph };
}

/** An interface on a physical shell that a boundary flow crosses (0.21 item 37). */
export interface ShellInterfaceCrossing {
  /** The component's interface. */
  interfaceId: string;
  /** The physical shells it is on (component ids). */
  shells: string[];
  /** The component's boundary flow. */
  flowId: string;
  /** The flow's external entity in the component. */
  eeId: string;
}

type Box = { position?: { x: number; y: number }; size?: { width: number; height: number } };

/**
 * Whether the box `b` sits on the border of the rectangle `r`: it overlaps
 * the rectangle but is not strictly inside it (a port drawn across the edge).
 */
export function onBorder(b: Box, r: Box): boolean {
  if (!b.position || !b.size || !r.position || !r.size) return false;
  const [bl, bt, br, bb] = [b.position.x, b.position.y, b.position.x + b.size.width, b.position.y + b.size.height];
  const [rl, rt, rr, rb] = [r.position.x, r.position.y, r.position.x + r.size.width, r.position.y + r.size.height];
  const overlaps = bl <= rr && br >= rl && bt <= rb && bb >= rt;
  const strictlyInside = bl > rl && br < rr && bt > rt && bb < rb;
  return overlaps && !strictlyInside;
}

/**
 * The component's interfaces on its physical shells (the case) that its
 * boundary flows cross, by the analysis' facts — per boundary flow, in the
 * component's flow order. Only an interface drawn on the border of a
 * physical shell counts: a port on a chip boundary inside the case (JTAG on
 * the sensor chip) is no port of the case (manual test F5, 2026-12-23).
 */
export function shellInterfaceCrossings(component: ComponentDfdInput): ShellInterfaceCrossing[] {
  const { shells, graph } = shellsOf(component);
  const byId = new Map(component.elements.map((e) => [e.id, e]));
  const typeOfId = (id: string) => byId.get(id)?.type;
  // A physical shell holds every interface of the component (shellsOf counts
  // interfaces for physical boundaries); interfaceIds name interfaces only.
  const physicalShells = shells.filter((id) => typeOfId(id) === "PhysicalBoundary");
  if (!graph || physicalShells.length === 0) return [];
  const onShell = (interfaceId: string) =>
    physicalShells.some((sid) => onBorder(byId.get(interfaceId) as Box, byId.get(sid) as Box));
  const isEe = (id: string) => typeOfId(id) === "ExternalEntity";
  const out: ShellInterfaceCrossing[] = [];
  for (const c of component.connections) {
    if (isEe(c.from) === isEe(c.to)) continue; // inside the component, or EE → EE
    for (const interfaceId of graph.dataFlowAnalysis.get(c.id)?.interfaceIds ?? []) {
      if (!onShell(interfaceId)) continue;
      out.push({ interfaceId, shells: physicalShells, flowId: c.id, eeId: isEe(c.from) ? c.from : c.to });
    }
  }
  return out;
}

/**
 * Where the straight line from the centre `c` of a rectangle towards `t`
 * leaves the rectangle; undefined when `t` lies inside it.
 */
export function borderPoint(
  rect: { x: number; y: number; width: number; height: number },
  c: { x: number; y: number },
  t: { x: number; y: number },
): { x: number; y: number } | undefined {
  const dx = t.x - c.x;
  const dy = t.y - c.y;
  const steps: number[] = [];
  if (dx > 0) steps.push((rect.x + rect.width - c.x) / dx);
  if (dx < 0) steps.push((rect.x - c.x) / dx);
  if (dy > 0) steps.push((rect.y + rect.height - c.y) / dy);
  if (dy < 0) steps.push((rect.y - c.y) / dy);
  if (steps.length === 0) return undefined;
  const step = Math.min(...steps);
  if (step >= 1) return undefined; // t is inside: the flow does not leave the case
  return { x: c.x + step * dx, y: c.y + step * dy };
}

/** Puts one component instance into the machine DFD (design §5, §6). */
export function insertComponentInstance(input: InsertComponentInput): InsertComponentResult {
  const { machine, instanceId, prefix, eeMapping } = input;
  const multiprocess = { ...input.multiprocess };
  // A copy: the component's records come from the embedded snapshot, whose
  // content hash is recorded — the machine's records must not share objects
  // with it. The DFD graph builder writes derived values into element
  // properties in place (exposure level), which changed the stored snapshot
  // under its hash (found by the AVE snapshot check, 6b).
  const component = structuredClone(input.component);
  const ns = (key: string) => componentInstanceTfId(instanceId, key);

  // ---- machine document and its parent page
  const machineDoc = asMxfile(parseXml(machine.xml), "page-1");
  const machineDiagrams = diagrams(machineDoc);
  if (machineDiagrams.length === 0) throw new InsertComponentError("machine DFD has no page");
  const parentDiagram = input.parentPageId
    ? machineDiagrams.find((d) => d.getAttribute("id") === input.parentPageId)
    : machineDiagrams[0];
  if (!parentDiagram) throw new InsertComponentError(`parent page ${input.parentPageId} not found`);
  const parentPageId = parentDiagram.getAttribute("id") ?? "";
  const parentRoot = rootOf(parentDiagram);

  // dfd.pages of the machine; a classic single-page project gets its root page entry
  let pages: DFDPage[] = (machine.pages ?? []).map((p) => ({ ...p }));
  if (pages.length === 0) {
    pages = [{ pageId: parentPageId, name: ROOT_PAGE_NAME, order: 0 }];
    parentDiagram.setAttribute("name", ROOT_PAGE_NAME);
  }
  const parentPage = pages.find((p) => p.pageId === parentPageId);
  if (!parentPage) throw new InsertComponentError(`parent page ${parentPageId} missing in dfd.pages`);
  const parentIdentities = collectCellIdentities(parentPage.links);
  /** Machine tfId → its cell on the parent page (definition or copy). */
  const parentCellOf = (tfId: string): Element | undefined =>
    cellsOf(parentRoot).find((c) => identityOf(parentIdentities, c.getAttribute("id") ?? "").tfId === tfId && typeOf(c) !== "idlabel" && !isDfdDecorationType(typeOf(c)));

  // ---- component pages
  const componentDoc = asMxfile(parseXml(component.xml), "component-top");
  const componentDiagrams = diagrams(componentDoc);
  const componentPages: DFDPage[] =
    component.pages && component.pages.length > 0
      ? component.pages.map((p) => ({ ...p }))
      : [{ pageId: componentDiagrams[0]?.getAttribute("id") ?? "component-top", name: ROOT_PAGE_NAME, order: 0 }];
  const componentRootPage = componentPages.find((p) => !p.decomposes);
  if (!componentRootPage) throw new InsertComponentError("component DFD has no root page");

  const eeIds = new Set(component.elements.filter((e) => e.type === "ExternalEntity").map((e) => e.id));
  const elementById = new Map(component.elements.map((e) => [e.id, e]));
  const connectionById = new Map(component.connections.map((c) => [c.id, c]));

  // ---- ids
  const multiprocessTfId = ns("multiprocess");
  const idMap: Record<string, string> = {};
  const newElements: DFDElement[] = [];
  const parentAdditions: string[] = [];

  // EEs → machine tfId (mapped or new element on the parent page)
  let newEeIndex = 0;
  for (const eeId of eeIds) {
    const mapped = eeMapping[eeId];
    if (mapped) {
      if (!parentCellOf(mapped)) throw new InsertComponentError(`mapped element ${mapped} is not on the parent page`);
      idMap[eeId] = mapped;
      continue;
    }
    const ee = elementById.get(eeId)!;
    const tfId = ns(`ee|${eeId}`);
    idMap[eeId] = tfId;
    const x = multiprocess.x - 240;
    const y = multiprocess.y + newEeIndex++ * 90;
    parentAdditions.push(
      `<object label="${esc(ee.name)}" type="externalentity" id="${tfId}"><mxCell parent="1" style="${EE_STYLE}" vertex="1"><mxGeometry x="${x}" y="${y}" width="120" height="50" as="geometry"/></mxCell></object>`,
      idlabelXml(`${tfId}_id`, tfId, "EE-xx"),
    );
    newElements.push({
      ...ee,
      id: tfId,
      displayId: "EE-xx",
      position: { x, y },
      size: { width: 120, height: 50 },
      assetRelations: [],
    });
  }
  const mapTf = (tfId: string) => idMap[tfId] ?? (idMap[tfId] = ns(tfId));
  const shellIds = new Set(shellBoundaryIds(component));
  const crossings = shellInterfaceCrossings(component);
  const crossedInterfaces = new Set(crossings.map((x) => x.interfaceId));
  if (input.placeFree) {
    const placed = freePlace(parentRoot, multiprocess, shellIds.size);
    multiprocess.x = placed.x;
    multiprocess.y = placed.y;
  }
  /** Shell tfId → its cell on the component's root page, as the component drew it. */
  const shellCells = new Map<string, Element>();
  /** Interface tfId (on a physical shell, crossed) → its cell and id label on the component's root page. */
  const interfaceCells = new Map<string, { cell: Element; label?: Element }>();

  // ---- the multiprocess on the parent page
  const childPageId = ns(`page|${componentRootPage.pageId}`);
  parentAdditions.unshift(
    `<object label="${esc(multiprocess.name)}" type="multiprocess" id="${multiprocessTfId}" link="${pageLink(childPageId)}"><mxCell parent="1" style="${MP_STYLE}" vertex="1"><mxGeometry x="${multiprocess.x}" y="${multiprocess.y}" width="160" height="60" as="geometry"/></mxCell></object>`,
    idlabelXml(`${multiprocessTfId}_id`, multiprocessTfId, "MP-xx"),
  );
  newElements.unshift({
    id: multiprocessTfId,
    displayId: "MP-xx",
    name: multiprocess.name,
    type: "Multiprocess",
    position: { x: multiprocess.x, y: multiprocess.y },
    size: { width: 160, height: 60 },
    assetRelations: [],
    properties: {} as DFDElement["properties"],
  });

  // ---- child pages
  const newPages: DFDPage[] = [];
  const boundaryFlows = new Map<string, { flowTf: string; from: string; to: string; label: string }>();
  const siblingOrder = pages.filter((p) => p.decomposes && isOnParent(p)).length;
  function isOnParent(p: DFDPage): boolean {
    return !!parentCellOf(p.decomposes ?? "");
  }

  for (const cPage of componentPages) {
    const diagram = componentDiagrams.find((d) => (d.getAttribute("id") ?? "") === cPage.pageId) ?? (cPage === componentRootPage ? componentDiagrams[0] : undefined);
    if (!diagram) throw new InsertComponentError(`component page ${cPage.pageId} not in its XML`);
    const pageId = ns(`page|${cPage.pageId}`);
    const identities = collectCellIdentities(cPage.links);
    // a component that brings its own imports: their attached copies stay attached
    const attachedCells = new Set((cPage.links ?? []).filter((l) => l.attached).map((l) => l.cellId));
    const copy = machineDoc.importNode(diagram, true) as Element;
    copy.setAttribute("id", pageId);
    copy.setAttribute("name", cPage === componentRootPage ? multiprocess.name : (cPage.name || diagram.getAttribute("name") || ""));
    const root = rootOf(copy);
    const links: DFDCellLink[] = [];

    // new cell id per page-local cell id
    const cellIdentity = new Map<string, CellIdentity>();
    const newCellId = new Map<string, string>();
    const dropped = new Set<string>();
    for (const cell of cellsOf(root)) {
      const id = cell.getAttribute("id")!;
      if (isRoot(id)) continue;
      const identity = identityOf(identities, id);
      cellIdentity.set(id, identity);
      const type = typeOf(cell);
      if (type === "idlabel" || isDfdDecorationType(type)) {
        newCellId.set(id, ns(`label|${cPage.pageId}|${id}`));
        continue;
      }
      const tf = identity.tfId;
      if (eeIds.has(tf)) {
        newCellId.set(id, ns(`eecopy|${cPage.pageId}|${id}`));
        continue;
      }
      if (type === "dataflow" || mxCellOf(cell).getAttribute("edge") === "1") {
        const conn = connectionById.get(tf);
        const fromEe = conn ? eeIds.has(conn.from) : false;
        const toEe = conn ? eeIds.has(conn.to) : false;
        if (fromEe && toEe) {
          dropped.add(id);
          continue;
        }
        if (fromEe || toEe) {
          // occurrence on the child page; the definition goes on the parent page
          newCellId.set(id, ns(`occ|${cPage.pageId}|${id}`));
          const flowTf = mapTf(tf);
          if (conn && !boundaryFlows.has(flowTf)) {
            boundaryFlows.set(flowTf, {
              flowTf,
              from: fromEe ? mapTf(conn.from) : multiprocessTfId,
              to: toEe ? mapTf(conn.to) : multiprocessTfId,
              label: conn.name,
            });
          }
          continue;
        }
      }
      if (cPage === componentRootPage && identity.role === "definition" && shellIds.has(tf)) {
        // its attached copy goes around the multiprocess on the parent page
        shellCells.set(tf, cell.cloneNode(true) as Element);
      }
      if (cPage === componentRootPage && identity.role === "definition" && crossedInterfaces.has(tf)) {
        // its attached copies go on the border of the case copy
        const label = idlabelOf(root, id);
        interfaceCells.set(tf, { cell: cell.cloneNode(true) as Element, ...(label ? { label: label.cloneNode(true) as Element } : {}) });
      }
      newCellId.set(id, identity.role === "definition" ? mapTf(tf) : ns(`ref|${cPage.pageId}|${id}`));
    }

    // drop EE→EE flows with their labels
    for (const cell of cellsOf(root)) {
      const id = cell.getAttribute("id")!;
      const parent = mxCellOf(cell).getAttribute("parent") ?? "";
      if (dropped.has(id) || dropped.has(parent)) root.removeChild(cell);
    }

    // rewrite ids, references, labels; collect links
    const remap = (id: string | null) => (id === null || isRoot(id) ? id : (newCellId.get(id) ?? id));
    // Pass 1: ids and references first — an idlabel follows its cell in the
    // document, so labels can only be found by the new id once all are done.
    const originalIdOf = new Map<string, string>();
    for (const cell of cellsOf(root)) {
      const id = cell.getAttribute("id")!;
      if (isRoot(id)) continue;
      const mx = mxCellOf(cell);
      for (const attr of ["parent", "source", "target"]) {
        const v = mx.getAttribute(attr);
        if (v !== null) mx.setAttribute(attr, remap(v)!);
      }
      const nid = newCellId.get(id)!;
      cell.setAttribute("id", nid);
      originalIdOf.set(nid, id);
    }
    // Pass 2: copies, links, labels.
    for (const cell of cellsOf(root)) {
      const nid = cell.getAttribute("id")!;
      if (isRoot(nid)) continue;
      const id = originalIdOf.get(nid)!;
      const mx = mxCellOf(cell);
      const type = typeOf(cell);
      if (type === "idlabel" || isDfdDecorationType(type)) continue;
      const identity = cellIdentity.get(id)!;
      const tf = identity.tfId;

      if (eeIds.has(tf)) {
        // context copy of the machine element: its look, the EE's place
        const target = idMap[tf];
        const machineCell = parentCellOf(target) ?? parseXml(parentAdditions.find((x) => x.includes(`id="${target}"`)) ?? "<x/>").documentElement;
        cell.setAttribute("label", machineCell.getAttribute("label") ?? "");
        cell.setAttribute("type", typeOf(machineCell) || "externalentity");
        const style = mxCellOf(machineCell).getAttribute("style");
        if (style) mx.setAttribute("style", style);
        links.push({ cellId: nid, tfId: target, role: "ref" });
        const label = idlabelOf(root, nid);
        const machineLabel = idlabelOf(parentRoot, machineCell.getAttribute("id") ?? "");
        if (label) label.setAttribute("label", machineLabel?.getAttribute("label") ?? "EE-xx");
        continue;
      }
      const conn = connectionById.get(tf);
      if (conn && (eeIds.has(conn.from) || eeIds.has(conn.to))) {
        links.push({ cellId: nid, tfId: mapTf(tf), role: "ref" });
        const label = idlabelOf(root, nid);
        if (label) label.setAttribute("label", "DF-xx");
        continue;
      }
      if (identity.role === "ref") {
        links.push({ cellId: nid, tfId: mapTf(tf), role: "ref", ...(attachedCells.has(id) ? { attached: true } : {}) });
      }
      if (cell.getAttribute("link")?.startsWith("data:page/id,")) {
        const target = componentPages.find((p) => `data:page/id,${p.pageId}` === cell.getAttribute("link"));
        if (target) cell.setAttribute("link", pageLink(ns(`page|${target.pageId}`)));
      }
      // boundaries carry their display id in their own label: "Case [SD1:CASE]"
      if (BOUNDARY_CELL_TYPES.has(type)) cell.setAttribute("label", prefixBoundaryLabel(cell.getAttribute("label") ?? "", prefix));
      // the instance prefix on the display id (E9). The page is a fresh copy of
      // the component's, so it is prefixed exactly once — no "already
      // prefixed?" check: an inner instance may carry the same prefix
      // ("C1:P-1" in a component imported as C1 again → "C1:C1:P-1",
      // review 2026-11-22)
      const label = idlabelOf(root, nid);
      const text = label?.getAttribute("label");
      if (label && text) label.setAttribute("label", prefixDisplayLabel(text, prefix));
    }

    machineDoc.documentElement.appendChild(copy);
    newPages.push({
      pageId,
      name: copy.getAttribute("name") ?? "",
      decomposes: cPage === componentRootPage ? multiprocessTfId : mapTf(cPage.decomposes!),
      order: cPage === componentRootPage ? siblingOrder : cPage.order,
      ...(links.length > 0 ? { links } : {}),
    });
  }

  // ---- parent page: multiprocess, new EEs, boundary flow definitions
  for (const flow of boundaryFlows.values()) {
    const source = flow.from === multiprocessTfId ? multiprocessTfId : (parentCellOf(flow.from)?.getAttribute("id") ?? flow.from);
    const target = flow.to === multiprocessTfId ? multiprocessTfId : (parentCellOf(flow.to)?.getAttribute("id") ?? flow.to);
    parentAdditions.push(
      `<object label="${esc(flow.label)}" type="dataflow" id="${flow.flowTf}"><mxCell edge="1" parent="1" source="${esc(source)}" target="${esc(target)}" style="${FLOW_STYLE}"><mxGeometry relative="1" as="geometry"/></mxCell></object>`,
      idlabelXml(`${flow.flowTf}_id`, flow.flowTf, "DF-xx"),
    );
  }
  for (const xml of parentAdditions) parentRoot.appendChild(el(machineDoc, xml));

  // ---- the shells around the multiprocess: attached copies, outer first,
  // behind everything; their definitions stay on the component's page
  const shellLinks: DFDCellLink[] = [];
  const area = (tf: string) => {
    const e = elementById.get(tf);
    return (e?.size?.width ?? 0) * (e?.size?.height ?? 0);
  };
  const shells = [...shellCells.keys()].sort((a, b) => area(b) - area(a));
  const layerCell = cellsOf(parentRoot).find((c) => c.getAttribute("id") === "1");
  let insertAfter: Element | null = layerCell ?? null;
  /** Shell tfId → the geometry of its copy around the multiprocess. */
  const shellGeometry = new Map<string, { x: number; y: number; width: number; height: number }>();
  shells.forEach((tf, index) => {
    const ring = shells.length - 1 - index; // 0 = innermost
    const side = 30 + 30 * ring;
    const top = 40 + 30 * ring;
    const geometry = {
      x: multiprocess.x - side,
      y: multiprocess.y - top,
      width: 160 + 2 * side,
      height: 60 + top + side,
    };
    shellGeometry.set(tf, geometry);
    const cell = machineDoc.importNode(shellCells.get(tf)!, true) as Element;
    const cellId = ns(`shell|${tf}`);
    cell.setAttribute("id", cellId);
    shellLinks.push({ cellId, tfId: mapTf(tf), role: "ref", attached: true });
    cell.removeAttribute("link");
    cell.setAttribute("label", prefixBoundaryLabel(cell.getAttribute("label") ?? "", input.prefix));
    const mx = mxCellOf(cell);
    mx.setAttribute("parent", "1");
    const old = mx.getElementsByTagName("mxGeometry")[0];
    if (old) mx.removeChild(old);
    mx.appendChild(
      el(machineDoc, `<mxGeometry x="${geometry.x}" y="${geometry.y}" width="${geometry.width}" height="${geometry.height}" as="geometry"/>`),
    );
    const next: ChildNode | null = insertAfter ? insertAfter.nextSibling : parentRoot.firstChild;
    parentRoot.insertBefore(cell, next);
    insertAfter = cell;
  });

  // ---- the interfaces on the case: attached copies where the boundary flows
  // cross the innermost physical shell copy — on the straight line from the
  // multiprocess's centre to the machine element's (the flows are drawn
  // straight). One per interface and machine element; drawing only.
  const mpCentre = { x: multiprocess.x + 80, y: multiprocess.y + 30 };
  const placedCopies = new Set<string>();
  for (const crossing of crossings) {
    const source = interfaceCells.get(crossing.interfaceId);
    const machineTf = idMap[crossing.eeId];
    if (!source || !machineTf) continue;
    const key = `${crossing.interfaceId}|${machineTf}`;
    if (placedCopies.has(key)) continue;
    const ring = crossing.shells
      .map((b) => shellGeometry.get(b))
      .filter((g): g is NonNullable<typeof g> => !!g)
      .sort((a, b) => a.width * a.height - b.width * b.height)[0];
    const machineBox =
      absoluteBoxOf(parentRoot, parentCellOf(machineTf)?.getAttribute("id") ?? machineTf) ?? boxOfRecord(newElements.find((e) => e.id === machineTf));
    if (!ring || !machineBox) continue;
    const point = borderPoint(ring, mpCentre, { x: machineBox.x + machineBox.width / 2, y: machineBox.y + machineBox.height / 2 });
    if (!point) continue;
    placedCopies.add(key);
    const cell = machineDoc.importNode(source.cell, true) as Element;
    const cellId = ns(`ifcopy|${crossing.interfaceId}|${machineTf}`);
    cell.setAttribute("id", cellId);
    cell.removeAttribute("link");
    const mx = mxCellOf(cell);
    mx.setAttribute("parent", "1");
    const old = mx.getElementsByTagName("mxGeometry")[0];
    const width = Number(old?.getAttribute("width") ?? 40) || 40;
    const height = Number(old?.getAttribute("height") ?? 40) || 40;
    if (old) mx.removeChild(old);
    mx.appendChild(
      el(machineDoc, `<mxGeometry x="${round(point.x - width / 2)}" y="${round(point.y - height / 2)}" width="${width}" height="${height}" as="geometry"/>`),
    );
    parentRoot.appendChild(cell);
    if (source.label) {
      const label = machineDoc.importNode(source.label, true) as Element;
      label.setAttribute("id", `${cellId}_id`);
      mxCellOf(label).setAttribute("parent", cellId);
      const text = label.getAttribute("label");
      if (text) label.setAttribute("label", prefixDisplayLabel(text, prefix));
      parentRoot.appendChild(label);
    }
    shellLinks.push({ cellId, tfId: mapTf(crossing.interfaceId), role: "ref", attached: true });
  }

  // ---- records with the component's properties
  const prefixed = (displayId: string) => (displayId ? `${prefix}:${displayId}` : displayId);
  const assetIds = new Set((component.assets ?? []).map((a) => a.id));
  const mapAsset = (assetId: string) => instanceAssetId(instanceId, assetId);
  /** Asset relations of a record, pointing to the instance assets. */
  const remapRelations = <T extends { assetId: string }>(relations: readonly T[] | undefined): T[] =>
    (relations ?? []).filter((r) => assetIds.has(r.assetId)).map((r) => ({ ...r, assetId: mapAsset(r.assetId) }));
  // Boundaries carry their display id in their label ("Case [SD1:CASE]"),
  // not in an idlabel — the record follows the label (0.20 item 17: two
  // instances of one component would otherwise bring the same boundary ids).
  for (const e of component.elements) {
    if (eeIds.has(e.id)) continue;
    if (BOUNDARY_TYPES.has(e.type)) {
      const name = prefixBoundaryLabel(e.name, prefix);
      const props = e.properties as { boundaryId?: string } | undefined;
      newElements.push({
        ...e,
        id: mapTf(e.id),
        name,
        displayId: prefixed(e.displayId),
        ...(props?.boundaryId ? { properties: { ...props, boundaryId: prefixed(props.boundaryId) } as DFDElement["properties"] } : {}),
        assetRelations: remapRelations(e.assetRelations),
      });
      continue;
    }
    newElements.push({
      ...e,
      id: mapTf(e.id),
      displayId: prefixed(e.displayId),
      assetRelations: remapRelations(e.assetRelations),
    });
  }
  const newConnections: DFDConnection[] = [];
  for (const c of component.connections) {
    const fromEe = eeIds.has(c.from);
    const toEe = eeIds.has(c.to);
    if (fromEe && toEe) continue;
    const boundary = fromEe || toEe;
    // from / to as the save stores them: a boundary flow's record has the
    // endpoints of its definition on the parent page (machine element ↔
    // multiprocess); the effective model resolves the inner end.
    newConnections.push({
      ...c,
      id: mapTf(c.id),
      displayId: boundary ? "DF-xx" : prefixed(c.displayId),
      from: boundary && !fromEe ? multiprocessTfId : mapTf(c.from),
      to: boundary && !toEe ? multiprocessTfId : mapTf(c.to),
      assetRelations: remapRelations(c.assetRelations),
    });
  }

  // ---- the component's assets as instance assets
  // Links only to what exists in the machine (no EEs, no dropped EE → EE flows).
  const kept = new Set([...newElements, ...newConnections].map((x) => x.id));
  const newAssets: DFDAsset[] = (component.assets ?? []).map((a) => ({
    ...a,
    id: mapAsset(a.id),
    displayId: prefixed(a.displayId),
    linkedElements: (a.linkedElements ?? [])
      .filter((l) => !eeIds.has(l.elementId) && kept.has(mapTf(l.elementId)))
      .map((l) => ({ ...l, elementId: mapTf(l.elementId), displayId: prefixed(l.displayId) })),
    // The asset-to-asset view is projected from the store (a2a mirror).
    assetRelations: undefined,
  }));

  // ---- the machine's display ids: kept ones back, placeholders numbered
  // (also on their copies / occurrences on the instance's pages)
  const copyLabelsOf = (tfId: string): Element[] =>
    newPages.flatMap((p) => {
      const diagram = diagrams(machineDoc).find((d) => d.getAttribute("id") === p.pageId);
      if (!diagram) return [];
      const root = rootOf(diagram);
      return (p.links ?? []).filter((l) => l.tfId === tfId).flatMap((l) => idlabelOf(root, l.cellId) ?? []);
    });
  numberMachinePlaceholders(parentRoot, machine, input.keptLabels ?? new Map(), [...newElements, ...newConnections], copyLabelsOf);

  return {
    xml: new XMLSerializer().serializeToString(machineDoc),
    pages: [
      ...pages.map((p) =>
        p.pageId === parentPageId && shellLinks.length > 0 ? { ...p, links: [...(p.links ?? []), ...shellLinks] } : p,
      ),
      ...newPages,
    ],
    elements: newElements,
    connections: newConnections,
    assets: newAssets,
    multiprocessTfId,
    childPageId,
    idMap: { ...idMap },
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

/** A cell's box on its page in page coordinates (its parents' offsets added). */
function absoluteBoxOf(root: Element, tfIdOrCellId: string): { x: number; y: number; width: number; height: number } | undefined {
  const byId = new Map(cellsOf(root).map((c) => [c.getAttribute("id") ?? "", c]));
  const cell = byId.get(tfIdOrCellId);
  if (!cell) return undefined;
  const geometryOf = (c: Element) => mxCellOf(c).getElementsByTagName("mxGeometry")[0];
  const g = geometryOf(cell);
  if (!g) return undefined;
  let x = Number(g.getAttribute("x") ?? 0);
  let y = Number(g.getAttribute("y") ?? 0);
  let parent = mxCellOf(cell).getAttribute("parent") ?? "1";
  const seen = new Set<string>();
  while (!isRoot(parent) && !seen.has(parent)) {
    seen.add(parent);
    const p = byId.get(parent);
    const pg = p ? geometryOf(p) : undefined;
    if (!p || !pg) break;
    x += Number(pg.getAttribute("x") ?? 0);
    y += Number(pg.getAttribute("y") ?? 0);
    parent = mxCellOf(p).getAttribute("parent") ?? "1";
  }
  return { x, y, width: Number(g.getAttribute("width") ?? 0), height: Number(g.getAttribute("height") ?? 0) };
}

function boxOfRecord(e: DFDElement | undefined): { x: number; y: number; width: number; height: number } | undefined {
  return e?.position && e.size ? { ...e.position, ...e.size } : undefined;
}

/**
 * The display id inside an idlabel's text gets the instance prefix — the
 * label may be wrapped in a <font> / <span> (shape library).
 */
export function prefixDisplayLabel(text: string, prefix: string): string {
  // in front of the whole chain of an inner instance's prefixes:
  // "SD1:P-1" → "C1:SD1:P-1" (review 2026-11-22: was "SD1:C1:P-1")
  const ID = /((?:[A-Za-z0-9_-]+:)*[A-Z]{1,3}-[0-9x.]+[a-z]?)/;
  if (ID.test(text)) {
    return text.replace(ID, `${prefix}:$1`);
  }
  // A free display id (e.g. a boundary's "SDC"): before the first text.
  return text.replace(/(^|>)(\s*)([^<\s][^<]*)/, `$1$2${prefix}:$3`);
}

const BOUNDARY_CELL_TYPES = new Set(["trustboundary", "chipboundary", "physicalboundary"]);

/**
 * A boundary's label gets the instance prefix inside its id bracket — the
 * last one: "Case [CASE]" → "Case [SD1:CASE]". A component that brings its
 * own imports (design §6.5, E8) has prefixed boundaries already; they get the
 * outer prefix in front, like the inner elements ("Case [C1:SD1:CASE]",
 * review 2026-11-22). Always — the label comes fresh from the component at
 * the insert and at an update, and an inner instance may carry the same
 * prefix ("[C1:CASE]" imported as C1 → "[C1:C1:CASE]"). Without a bracket:
 * unchanged.
 */
export function prefixBoundaryLabel(text: string, prefix: string): string {
  return text.replace(/\[([a-zA-Z0-9_-]+(?::[a-zA-Z0-9_-]+)*)\](?!.*\[)/s, `[${prefix}:$1]`);
}

const CONTAINER_TYPES = new Set(["trustboundary", "chipboundary", "physicalboundary", "legend"]);

/**
 * The first place from `start` on where the multiprocess and the shells
 * drawn around it (30 px a side per ring, 40 px above) overlap no vertex of
 * the page — boundaries aside, the multiprocess may well lie inside one.
 * Scans to the right in 60 px steps, then the next row (120 px down).
 */
function freePlace(root: Element, start: { x: number; y: number }, rings: number): { x: number; y: number } {
  const side = rings > 0 ? 30 + 30 * (rings - 1) : 0;
  const top = rings > 0 ? 40 + 30 * (rings - 1) : 0;
  const boxes = cellsOf(root)
    .filter((c) => {
      const mx = mxCellOf(c);
      return mx.getAttribute("vertex") === "1" && mx.getAttribute("parent") === "1" && !CONTAINER_TYPES.has(typeOf(c));
    })
    .map((c) => {
      const g = mxCellOf(c).getElementsByTagName("mxGeometry")[0];
      const n = (a: string) => Number(g?.getAttribute(a) ?? 0) || 0;
      return { x: n("x"), y: n("y"), w: n("width"), h: n("height") };
    })
    .filter((b) => b.w > 0 && b.h > 0);
  const gap = 20;
  const free = (x: number, y: number) => {
    const r = { x: x - side - gap, y: y - top - gap, w: 160 + 2 * (side + gap), h: 60 + top + side + 2 * gap };
    return boxes.every((b) => b.x >= r.x + r.w || b.x + b.w <= r.x || b.y >= r.y + r.h || b.y + b.h <= r.y);
  };
  for (let row = 0; row < 40; row++) {
    for (let col = 0; col < 40; col++) {
      const x = start.x + col * 60;
      const y = start.y + row * 120;
      if (free(x, y)) return { x, y };
    }
  }
  return start;
}

const PLACEHOLDER = /^(MP|EE|DF)-xx$/;
const stripTags = (text: string) => text.replace(/<[^>]*>/g, "").trim();

/**
 * The machine's display ids of an inserted instance (manual test
 * 2026-11-17: after an update the debugger flow came back as DF-xx and had
 * to be renumbered by hand). A kept label (update) goes back on its id label
 * and record; every other placeholder — the multiprocess, a new EE, a new
 * boundary flow — gets the next number the machine does not use yet. Only
 * these get a number: a renumber of the whole DFD would change the
 * machine's other numbers too.
 */
function numberMachinePlaceholders(
  parentRoot: Element,
  machine: ComponentDfdInput,
  keptLabels: ReadonlyMap<string, string>,
  records: (DFDElement | DFDConnection)[],
  copyLabelsOf: (tfId: string) => Element[],
): void {
  const used = new Map<string, number>();
  const note = (displayId: string) => {
    const m = /^([A-Z]{1,3})-(\d+)$/.exec(displayId);
    if (m) used.set(m[1], Math.max(used.get(m[1]) ?? 0, Number(m[2])));
  };
  for (const r of [...machine.elements, ...machine.connections]) note(r.displayId ?? "");
  for (const text of keptLabels.values()) note(stripTags(text));
  for (const r of records) {
    const kept = keptLabels.get(r.id);
    const labels = [idlabelOf(parentRoot, r.id), ...copyLabelsOf(r.id)].filter((l): l is Element => !!l);
    if (kept !== undefined) {
      idlabelOf(parentRoot, r.id)?.setAttribute("label", kept);
      r.displayId = stripTags(kept) || r.displayId;
      for (const l of copyLabelsOf(r.id)) l.setAttribute("label", (l.getAttribute("label") ?? "").replace(/(MP|EE|DF)-xx/, r.displayId));
      continue;
    }
    const m = PLACEHOLDER.exec(r.displayId ?? "");
    if (!m) continue;
    const next = (used.get(m[1]) ?? 0) + 1;
    used.set(m[1], next);
    r.displayId = `${m[1]}-${next}`;
    for (const l of labels) l.setAttribute("label", (l.getAttribute("label") ?? "").replace(`${m[1]}-xx`, r.displayId));
  }
}

// ==================== REPLACE (update, phase 5c) ====================

export interface ReplaceComponentResult extends InsertComponentResult {
  parentPageId: string;
  /** The machine's records without the instance — `elements` / `connections` / `assets` above are the instance's new ones. */
  remaining: { elements: DFDElement[]; connections: DFDConnection[]; assets: DFDAsset[] };
}

export interface ReplaceComponentInput {
  machine: ComponentDfdInput;
  /** The component state the instance was inserted from. */
  oldComponent: ComponentDfdInput;
  /** The component state it is updated to. */
  component: ComponentDfdInput;
  instanceId: string;
  prefix: string;
  /** Component EE id → machine tfId — the instance's mapping, completed for EEs new in this state. */
  eeMapping: Readonly<Record<string, string | undefined>>;
  /**
   * Component flow id in the old state → its id in the new state, for the
   * flows the analyst paired as renamed (update dialog): a paired boundary
   * flow keeps the machine's display id.
   */
  pairedFlows?: Readonly<Record<string, string>>;
}

/**
 * Multi-project TARA phase 5c (design §9.2): an instance moves to a new
 * state of its component. Everything the insert laid down for the instance
 * is removed — its child pages, on the parent page the multiprocess, the
 * boundary flow definitions and the attached shell copies, with their id
 * labels; the records — and the instance is inserted again with the SAME
 * instance id: the ids are deterministic (componentInstanceTfId), so every
 * element, flow and asset the new state still has keeps its machine id, and
 * the machine's decisions on them stay valid. The multiprocess keeps its
 * place and name; it and the boundary flows keep their display ids (they
 * would otherwise be renumbered). EEs the import took over as new machine
 * elements are the machine's — they stay and are mapped again.
 */
export function replaceComponentInstance(input: ReplaceComponentInput): ReplaceComponentResult {
  const { machine, oldComponent, instanceId } = input;
  const ns = (key: string) => componentInstanceTfId(instanceId, key);
  const multiprocessTfId = ns("multiprocess");

  const doc = asMxfile(parseXml(machine.xml), "page-1");
  const all = diagrams(doc);
  const parentDiagram = all.find((d) => cellsOf(rootOf(d)).some((c) => c.getAttribute("id") === multiprocessTfId));
  if (!parentDiagram) throw new InsertComponentError(`multiprocess of instance ${instanceId} not found`);
  const parentPageId = parentDiagram.getAttribute("id") ?? "";
  const parentRoot = rootOf(parentDiagram);

  // what stays the machine's: place, name and display ids
  const mpCell = cellsOf(parentRoot).find((c) => c.getAttribute("id") === multiprocessTfId)!;
  const geometry = mxCellOf(mpCell).getElementsByTagName("mxGeometry")[0];
  const multiprocess = {
    name: mpCell.getAttribute("label") ?? "",
    x: Number(geometry?.getAttribute("x") ?? 0),
    y: Number(geometry?.getAttribute("y") ?? 0),
  };
  const keptLabels = new Map<string, string>();
  const oldEes = new Set(oldComponent.elements.filter((e) => e.type === "ExternalEntity").map((e) => e.id));
  const oldBoundaryFlows = oldComponent.connections.filter((c) => oldEes.has(c.from) !== oldEes.has(c.to));
  const boundaryFlowTfs = oldBoundaryFlows.map((c) => ns(c.id));
  const kept = (tf: string, keptAs: string) => {
    const label = idlabelOf(parentRoot, tf)?.getAttribute("label");
    if (label && !/(MP|EE|DF)-xx/.test(label)) keptLabels.set(keptAs, label);
  };
  kept(multiprocessTfId, multiprocessTfId);
  for (const c of oldBoundaryFlows) {
    // a flow the update pairs with a renamed one keeps its number on it (manual test 2026-11-17)
    const pairedTo = input.pairedFlows?.[c.id];
    kept(ns(c.id), pairedTo ? ns(pairedTo) : ns(c.id));
  }

  // remove on the parent page: multiprocess, boundary flow definitions, the
  // attached copies of the instance's elements (shells, interfaces on the
  // case), their id labels
  const ownRecord = new Set([multiprocessTfId, ...oldComponent.elements.filter((e) => !oldEes.has(e.id)).map((e) => ns(e.id))]);
  const parentLinks = (machine.pages ?? []).find((p) => p.pageId === parentPageId)?.links ?? [];
  const removeIds = new Set([
    multiprocessTfId,
    ...boundaryFlowTfs,
    ...shellBoundaryIds(oldComponent).map((tf) => ns(`shell|${tf}`)),
    ...parentLinks.filter((l) => l.attached && ownRecord.has(l.tfId)).map((l) => l.cellId),
  ]);
  for (const cell of cellsOf(parentRoot)) {
    const id = cell.getAttribute("id") ?? "";
    const parent = mxCellOf(cell).getAttribute("parent") ?? "";
    if (removeIds.has(id) || ((typeOf(cell) === "idlabel" || isDfdDecorationType(typeOf(cell))) && removeIds.has(parent))) parentRoot.removeChild(cell);
  }
  // remove the instance's child pages
  const oldPageIds = new Set(
    (oldComponent.pages && oldComponent.pages.length > 0
      ? oldComponent.pages.map((p) => p.pageId)
      : diagrams(asMxfile(parseXml(oldComponent.xml), "component-top")).slice(0, 1).map((d) => d.getAttribute("id") ?? "component-top")
    ).map((pid) => ns(`page|${pid}`)),
  );
  for (const d of all) if (oldPageIds.has(d.getAttribute("id") ?? "")) d.parentNode?.removeChild(d);

  const pages = (machine.pages ?? [])
    .filter((p) => !oldPageIds.has(p.pageId))
    .map((p) => (p.pageId === parentPageId && p.links ? { ...p, links: p.links.filter((l) => !removeIds.has(l.cellId)) } : p));
  const ownFlow = new Set(oldComponent.connections.map((c) => ns(c.id)));
  const ownAsset = new Set((oldComponent.assets ?? []).map((a) => instanceAssetId(instanceId, a.id)));
  const stripped: ComponentDfdInput = {
    xml: new XMLSerializer().serializeToString(doc),
    pages,
    elements: machine.elements.filter((e) => !ownRecord.has(e.id)),
    connections: machine.connections.filter((c) => !ownFlow.has(c.id)),
    assets: (machine.assets ?? []).filter((a) => !ownAsset.has(a.id)),
  };

  const inserted = insertComponentInstance({
    machine: stripped,
    component: input.component,
    instanceId,
    prefix: input.prefix,
    parentPageId,
    multiprocess,
    eeMapping: input.eeMapping,
    keptLabels,
  });

  const remaining = { elements: [...stripped.elements], connections: [...stripped.connections], assets: [...(stripped.assets ?? [])] };
  // The multiprocess is the machine's: its description, properties and
  // asset relations stay (the insert lays down a fresh record).
  const oldMp = machine.elements.find((e) => e.id === multiprocessTfId);
  const elements = oldMp
    ? inserted.elements.map((e) =>
        e.id === multiprocessTfId
          ? {
              ...e,
              ...(oldMp.description ? { description: oldMp.description } : {}),
              properties: oldMp.properties ?? e.properties,
              assetRelations: oldMp.assetRelations ?? e.assetRelations,
            }
          : e,
      )
    : inserted.elements;
  return { ...inserted, elements, parentPageId, remaining };
}
