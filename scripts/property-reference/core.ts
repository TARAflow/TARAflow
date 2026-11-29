// scripts/property-reference/core.ts
//
// Generates the DFD element property reference (doc/reference/
// dfd-element-properties.<lang>.md) from the code, so the reference cannot
// drift from the forms again:
//
//   - fields and their types   → the property interfaces (TypeScript compiler API)
//   - label, help text, values → the dfd i18n files (en / de)
//   - what a field affects     → FIELD_PURPOSE_REGISTER
//
// main.ts writes the files; src/tests/unit/scripts/property-reference.test.ts
// fails when a committed file differs from what this module renders.
import ts from "typescript";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FIELD_PURPOSE_REGISTER,
  type FieldPurpose,
  type RegisteredInterface,
} from "../../src/shared/models/field-purpose-register";

export type Lang = "en" | "de";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const REPO_ROOT = ROOT;
const MODEL_FILES = [
  "src/features/dfd/models/element-properties.ts",
  "src/features/dfd/models/transducer-properties.ts",
];

/** One element type of the reference, in display order. */
interface ElementSpec {
  type: string;
  iface: string;
  /** element_description key in dfd.json */
  i18nSection: string;
  /** further element_description sections that share field texts */
  i18nFallback: string[];
}

const ELEMENTS: readonly ElementSpec[] = [
  { type: "Process", iface: "ProcessProperties", i18nSection: "process", i18nFallback: [] },
  { type: "Multiprocess", iface: "MultiprocessProperties", i18nSection: "multiprocess", i18nFallback: ["process", "datastore"] },
  { type: "ExternalEntity", iface: "ExternalEntityProperties", i18nSection: "external_entity", i18nFallback: [] },
  { type: "DataStore", iface: "DataStoreProperties", i18nSection: "datastore", i18nFallback: [] },
  { type: "DataFlow", iface: "DataFlowProperties", i18nSection: "dataflow", i18nFallback: [] },
  { type: "Interface", iface: "InterfaceProperties", i18nSection: "interface", i18nFallback: ["dataflow"] },
  { type: "TrustBoundary", iface: "TrustBoundaryProperties", i18nSection: "trustboundary", i18nFallback: [] },
  { type: "ChipBoundary", iface: "ChipBoundaryProperties", i18nSection: "chipboundary", i18nFallback: [] },
  { type: "PhysicalBoundary", iface: "PhysicalBoundaryProperties", i18nSection: "physicalboundary", i18nFallback: [] },
  { type: "Sensor", iface: "SensorProperties", i18nSection: "sensor", i18nFallback: ["actuator"] },
  { type: "Actuator", iface: "ActuatorProperties", i18nSection: "actuator", i18nFallback: ["sensor"] },
];

// ==================== MODEL (TypeScript) ====================

export interface FieldInfo {
  name: string;
  /** "string", "boolean", "string[]", "object", or the literal values */
  kind: "text" | "boolean" | "number" | "list" | "enum" | "enum-list" | "object";
  values: string[];
}

function literalValues(type: ts.Type): string[] | null {
  const parts = type.isUnion() ? type.types : [type];
  const out: string[] = [];
  for (const p of parts) {
    if (p.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)) continue;
    if (p.isStringLiteral()) out.push(p.value);
    else return null;
  }
  return out.length ? out : null;
}

function describeType(checker: ts.TypeChecker, type: ts.Type): Omit<FieldInfo, "name"> {
  const nonNull = checker.getNonNullableType(type);
  const lits = literalValues(nonNull);
  if (lits) return { kind: "enum", values: lits };
  if (checker.isArrayType(nonNull)) {
    const el = checker.getTypeArguments(nonNull as ts.TypeReference)[0];
    const elLits = el ? literalValues(el) : null;
    return elLits ? { kind: "enum-list", values: elLits } : { kind: "list", values: [] };
  }
  const flags = nonNull.flags;
  const isBool =
    flags & ts.TypeFlags.BooleanLike ||
    (nonNull.isUnion() && nonNull.types.every((t) => t.flags & ts.TypeFlags.BooleanLiteral));
  if (isBool) return { kind: "boolean", values: [] };
  if (flags & ts.TypeFlags.NumberLike) return { kind: "number", values: [] };
  if (flags & ts.TypeFlags.StringLike) return { kind: "text", values: [] };
  return { kind: "object", values: [] };
}

let modelCache: Map<string, FieldInfo[]> | null = null;

/** Fields of every element interface, in declaration order (base interfaces first). */
export function readModel(): Map<string, FieldInfo[]> {
  if (modelCache) return modelCache;
  const files = MODEL_FILES.map((f) => join(ROOT, f));
  const program = ts.createProgram(files, {
    strict: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
    noEmit: true,
  });
  const checker = program.getTypeChecker();
  const result = new Map<string, FieldInfo[]>();
  for (const file of files) {
    const sf = program.getSourceFile(file);
    if (!sf) throw new Error(`cannot read ${file}`);
    ts.forEachChild(sf, (node) => {
      if (!ts.isInterfaceDeclaration(node)) return;
      const iface = node.name.text;
      if (!ELEMENTS.some((e) => e.iface === iface)) return;
      const type = checker.getTypeAtLocation(node);
      const fields = checker.getPropertiesOfType(type).map((sym) => ({
        name: sym.getName(),
        ...describeType(checker, checker.getTypeOfSymbolAtLocation(sym, node)),
      }));
      result.set(iface, fields);
    });
  }
  for (const e of ELEMENTS) if (!result.has(e.iface)) throw new Error(`interface ${e.iface} not found`);
  modelCache = result;
  return result;
}

// ==================== TEXTS (i18n) ====================

type Json = { [k: string]: unknown };
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function loadDfdI18n(lang: Lang): Json {
  return JSON.parse(readFileSync(join(ROOT, `src/i18n/locales/${lang}/dfd.json`), "utf-8"));
}

function get(o: unknown, path: string[]): unknown {
  return path.reduce<unknown>((acc, k) => (isObj(acc) ? acc[k] : undefined), o);
}

/** First object with a `label` under `key`, searched depth-first. */
function deepFind(o: unknown, key: string): Json | undefined {
  if (!isObj(o)) return undefined;
  const hit = o[key];
  if (isObj(hit) && typeof hit.label === "string") return hit;
  for (const v of Object.values(o)) {
    const r = deepFind(v, key);
    if (r) return r;
  }
  return undefined;
}

export interface FieldTexts {
  label?: string;
  help?: string;
  values: Record<string, string>;
  /** member labels of a structured field */
  members?: string;
}

/** Fields whose texts live in a shared section instead of under the field name. */
function sharedTexts(desc: unknown, field: string): FieldTexts | undefined {
  const levels = (section: string, prefix: string): FieldTexts | undefined => {
    const s = get(desc, [section]);
    if (!isObj(s)) return undefined;
    const values: Record<string, string> = {};
    for (let i = 0; i <= 4; i++) {
      const v = s[`${prefix.toLowerCase()}${i}_label`];
      if (typeof v === "string") values[`${prefix}${i}`] = v.replace(/^\S+\s+[–-]\s+/, "");
    }
    return { label: typeof s.label === "string" ? s.label : undefined, values };
  };
  switch (field) {
    case "exposureLevel":
    case "defaultExposureLevel":
      return levels("exposure_level", "EL");
    case "physicalExposureLevel":
      return levels("physical_exposure_level", "PEL");
    case "exposureLevelRationale": {
      const l = get(desc, ["exposure_level", "rationale_label"]);
      return typeof l === "string" ? { label: l, values: {} } : undefined;
    }
    default:
      return undefined;
  }
}

/** Labels of the members of a structured field, e.g. sessionControl. */
function memberLabels(entry: unknown): string | undefined {
  if (!isObj(entry) || typeof entry.label === "string") return undefined;
  const parts = Object.entries(entry)
    .filter(([, v]) => isObj(v) && typeof v.label === "string")
    .map(([k, v]) => `\`${k}\` ${(v as Json).label as string}`);
  return parts.length ? parts.join("<br>") : undefined;
}

function textsFor(i18n: Json, spec: ElementSpec, field: string): FieldTexts {
  const desc = get(i18n, ["tabs", "dfd", "element_description"]);
  const shared = sharedTexts(desc, field);
  if (shared) return shared;
  const members = [spec.i18nSection, ...spec.i18nFallback]
    .map((s) => memberLabels(get(desc, [s, "fields", field])))
    .find(Boolean);
  if (members) return { values: {}, members };
  const candidates: unknown[] = [
    get(desc, [spec.i18nSection, "fields", field]),
    get(desc, [spec.i18nSection, field]),
    get(i18n, ["tabs", "dfd", "modelFields", field]),
    ...spec.i18nFallback.map((s) => get(desc, [s, "fields", field])),
  ];
  let entry = (candidates.find((c) => isObj(c) && typeof c.label === "string") ??
    candidates.find((c) => isObj(c) && (typeof c.hint === "string" || typeof c.help === "string"))) as Json | undefined;
  if (!entry) entry = deepFind(desc, field);
  if (!entry) return { values: {} };
  const help = [entry.help, entry.tooltip, entry.hint].find((h) => typeof h === "string") as string | undefined;
  const rawValues = [entry.options, entry.values].find(isObj) ?? {};
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawValues)) if (typeof v === "string") values[k] = v;
  return { label: typeof entry.label === "string" ? entry.label : undefined, help, values };
}

// ==================== RENDER ====================

const T = {
  en: {
    title: "DFD Element Properties — Reference",
    generated:
      "Generated from the code by `scripts/property-reference` — do not edit by hand. Run `npm run gen:property-reference` after changing a property, its texts or its purpose. The rationale behind the properties is in [dfd-element-properties-guide.md](dfd-element-properties-guide.md).",
    other: "Deutsche Fassung",
    otherFile: "dfd-element-properties.de.md",
    noLabel:
      "A dash in **Label** means the field has no form label of its own: TARAflow sets it (derived, inherited or by a dialog), or it comes in by import.",
    purposeIntro:
      "**Effect** says what a value changes: *calculation* — read by threat generation, the threat catalogue, compliance evidence, a deriver or a validator; *documentation* — shown in the report; *pending* — read by nothing yet, the decision is open.",
    contents: "Contents",
    fields: "fields",
    head: ["Field", "Label", "Values", "Effect", "Help"],
    kind: { text: "text", boolean: "yes / no", number: "number", list: "list of text", object: "structured", enum: "", "enum-list": "multiple of: " },
    purpose: { calculation: "calculation", documentation: "documentation", pending: "pending", context: "rating context" },
    notRegistered: "—",
  },
  de: {
    title: "DFD-Element-Properties — Referenz",
    generated:
      "Aus dem Code erzeugt mit `scripts/property-reference` — nicht von Hand bearbeiten. Nach Änderungen an einer Property, ihren Texten oder ihrem Zweck `npm run gen:property-reference` ausführen. Die Begründungen stehen im englischen [dfd-element-properties-guide.md](dfd-element-properties-guide.md).",
    other: "English version",
    otherFile: "dfd-element-properties.en.md",
    noLabel:
      "Ein Strich in **Bezeichnung** heisst: Das Feld hat keine eigene Formularbezeichnung. TARAflow setzt es (abgeleitet, vererbt oder über einen Dialog), oder es kommt über einen Import.",
    purposeIntro:
      "**Wirkung** sagt, was ein Wert verändert: *Berechnung* — gelesen von Threat-Generierung, Threat-Katalog, Compliance-Nachweis, einem Deriver oder Validator; *Dokumentation* — erscheint im Report; *offen* — wird noch nirgends gelesen, der Entscheid ist offen.",
    contents: "Inhalt",
    fields: "Felder",
    head: ["Feld", "Bezeichnung", "Werte", "Wirkung", "Hilfe"],
    kind: { text: "Text", boolean: "ja / nein", number: "Zahl", list: "Liste von Texten", object: "strukturiert", enum: "", "enum-list": "mehrere aus: " },
    purpose: { calculation: "Berechnung", documentation: "Dokumentation", pending: "offen", context: "Bewertungskontext" },
    notRegistered: "—",
  },
} as const;

const cell = (s: string | undefined) => (s ?? "").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim();

function renderValues(lang: Lang, f: FieldInfo, texts: FieldTexts): string {
  const t = T[lang];
  if (f.kind === "enum" || f.kind === "enum-list") {
    const list = f.values.map((v) => (texts.values[v] ? `\`${v}\` ${texts.values[v]}` : `\`${v}\``)).join("<br>");
    return t.kind[f.kind] + list;
  }
  if (f.kind === "object" && texts.members) return `${t.kind.object}:<br>${texts.members}`;
  return t.kind[f.kind];
}

function renderPurpose(lang: Lang, p: FieldPurpose | undefined): string {
  const t = T[lang];
  if (!p) return t.notRegistered;
  if (p.purpose === "calculation") {
    const readers = p.readBy.map((r) => r.replace(/^features\//, "").replace(/\.tsx?$/, "").split("/").pop()).join(", ");
    return `${t.purpose.calculation} (${readers})`;
  }
  return t.purpose[p.purpose];
}

export function renderPropertyReference(lang: Lang): string {
  const t = T[lang];
  const model = readModel();
  const i18n = loadDfdI18n(lang);
  const register = FIELD_PURPOSE_REGISTER as Readonly<Record<string, Readonly<Record<string, FieldPurpose>>>>;
  const out: string[] = [];
  out.push(`# ${t.title}`, "");
  out.push(`> ${t.generated}`, ">", `> ${t.other}: [${t.otherFile}](${t.otherFile})`, "");
  out.push(t.purposeIntro, "", t.noLabel, "");
  out.push(`## ${t.contents}`, "");
  for (const e of ELEMENTS) out.push(`- [${e.type}](#${e.type.toLowerCase()}) — ${model.get(e.iface)!.length} ${t.fields}`);
  out.push("");
  for (const e of ELEMENTS) {
    const typeLabel = get(i18n, ["tabs", "dfd", "elementTypes", e.type, "label"]);
    out.push(`## ${e.type}`, "");
    if (typeof typeLabel === "string" && typeLabel !== e.type) out.push(`*${typeLabel}*`, "");
    out.push(`| ${t.head.join(" | ")} |`, `|${t.head.map(() => "---").join("|")}|`);
    const purposes = register[e.iface as RegisteredInterface] ?? {};
    for (const f of model.get(e.iface)!) {
      const texts = textsFor(i18n, e, f.name);
      out.push(
        `| \`${f.name}\` | ${cell(texts.label) || "—"} | ${cell(renderValues(lang, f, texts))} | ${cell(renderPurpose(lang, purposes[f.name]))} | ${cell(texts.help)} |`,
      );
    }
    out.push("");
  }
  return out.join("\n");
}

export const OUTPUT_FILES: Readonly<Record<Lang, string>> = {
  en: "doc/reference/dfd-element-properties.en.md",
  de: "doc/reference/dfd-element-properties.de.md",
};
