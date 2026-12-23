// ==================== RETIRED FIELDS ====================
// Asset and element fields taken out of the model
// (shared/models/retired-asset-fields.ts: the protection need, the
// criticality, dead model fields — 0.19; the last batch of 0.21, roadmap
// §3.2 R-5, doc/design/InProgress/Release/field-retirement-0-21-plan.md).
// Older files still carry them, on the asset record or in `properties`, in
// the asset store and on the DFD's asset mirror, and (0.21) in the properties
// of DFD elements. They are dropped on load so the in-memory project never
// carries them; the next save writes the file without them, and the commit
// diff lists the dropped values once (diff-service reads the previous state
// raw, see LegacyAssetFields there).
//
// From 0.21 a text or enum value is kept as a line in the notes first
// (RC-2, RC-3): on the asset of the store, on the element. The DFD's asset
// mirror (files before schema 6) only loses the fields — it is re-derived
// from the store and never saved (RC-4).
//
// Not analysis content: a verification of the file as read stays valid —
// the load re-keys it to the state without the field (migration-service,
// RC-5). Embedded component snapshots are left as they are (hashed; a
// machine sees the change as a drift of the component's source, RC-4).
//
// Pure: returns the input unchanged when nothing is to drop.

import {
  RETIRED_ASSET_FIELDS,
  RETIRED_ELEMENT_FIELDS,
  retiredAssetNoteLine,
  retiredElementNoteLine,
  withNoteLines,
  type RetiredAssetField,
} from "../../shared/models/retired-asset-fields";

const RETIRED: readonly RetiredAssetField[] = RETIRED_ASSET_FIELDS;

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);

const without = (o: Raw): Raw => Object.fromEntries(Object.entries(o).filter(([k]) => !(RETIRED as readonly string[]).includes(k)));
const hasRetired = (o: Raw) => RETIRED.some((k) => k in o);

/** The note lines of an asset's retired values, in list order (`properties` first, then the record). */
function assetNoteLines(asset: Raw, properties: Raw | undefined): string[] {
  const lines: string[] = [];
  for (const field of RETIRED) {
    const value = properties && field in properties ? properties[field] : asset[field];
    const line = retiredAssetNoteLine(field, value);
    if (line) lines.push(line);
  }
  return lines;
}

/** The asset without the retired fields (with their note lines when `keepNotes`); the same object when it has none. */
function withoutRetired(asset: unknown, keepNotes: boolean): unknown {
  if (!isObject(asset)) return asset;
  const properties = isObject(asset.properties) ? asset.properties : undefined;
  const onProps = !!properties && hasRetired(properties);
  if (!hasRetired(asset) && !onProps) return asset;
  const lines = keepNotes ? assetNoteLines(asset, properties) : [];
  const rest = without(asset);
  if (!onProps && lines.length === 0) return rest;
  const props = without(properties ?? {});
  const notes = withNoteLines(props.notes, lines);
  return { ...rest, properties: notes === undefined ? props : { ...props, notes } };
}

function listWithout(list: unknown, keepNotes: boolean): unknown {
  if (!Array.isArray(list)) return list;
  const next = list.map((a) => withoutRetired(a, keepNotes));
  return next.some((a, i) => a !== list[i]) ? next : list;
}

/** `o` without the key at `path` (copies along the path); `o` itself when the key is not there. */
function withoutPath(o: Raw, path: readonly string[]): Raw {
  const [head, ...tail] = path;
  if (!(head in o)) return o;
  if (tail.length === 0) {
    const { [head]: _dropped, ...rest } = o;
    return rest;
  }
  const inner = o[head];
  if (!isObject(inner)) return o;
  const next = withoutPath(inner, tail);
  return next === inner ? o : { ...o, [head]: next };
}

function valueAt(o: Raw, path: readonly string[]): { found: boolean; value?: unknown } {
  let cur: unknown = o;
  for (const key of path) {
    if (!isObject(cur) || !(key in cur)) return { found: false };
    cur = cur[key];
  }
  return { found: true, value: cur };
}

/** The element without its retired fields, a text value kept as a note line; the same object when it has none. */
function elementWithoutRetired(element: unknown): unknown {
  if (!isObject(element) || !isObject(element.properties)) return element;
  let props: Raw = element.properties;
  const lines: string[] = [];
  for (const field of RETIRED_ELEMENT_FIELDS) {
    if (element.type !== field.elementType) continue;
    const at = valueAt(props, field.path);
    if (!at.found) continue;
    const line = retiredElementNoteLine(field, at.value);
    if (line) lines.push(line);
    props = withoutPath(props, field.path);
  }
  if (props === element.properties) return element;
  const notes = withNoteLines(props.notes, lines);
  return { ...element, properties: notes === undefined ? props : { ...props, notes } };
}

function elementsWithout(list: unknown): unknown {
  if (!Array.isArray(list)) return list;
  const next = list.map(elementWithoutRetired);
  return next.some((e, i) => e !== list[i]) ? next : list;
}

export function dropRetiredAssetFields<T>(data: T): T {
  if (!isObject(data)) return data;
  let out: Raw = data;
  const store = out.assets;
  if (isObject(store)) {
    const assets = listWithout(store.assets, true);
    if (assets !== store.assets) out = { ...out, assets: { ...store, assets } };
  }
  const dfd = out.dfd;
  if (isObject(dfd)) {
    const assets = listWithout(dfd.assets, false);
    const elements = elementsWithout(dfd.elements);
    if (assets !== dfd.assets || elements !== dfd.elements)
      out = { ...out, dfd: { ...dfd, ...(assets !== dfd.assets ? { assets } : {}), ...(elements !== dfd.elements ? { elements } : {}) } };
  }
  return out as T;
}
