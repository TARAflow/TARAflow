// 0.22 item 8b, D10 (update-key-credential-coverage.md §7/§8): two DFD notices,
// no result change.
//   (a) a decomposed multiprocess holds a weakness a gap template reads — the
//       analysis reads the processes inside, the value raises no threat there;
//   (b) a guessable login ends at a process that does not authenticate and no
//       flow onward to a process carries an authentication — nobody verifies it.

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildAnalysisView, buildDfdGraph } from "features/dfd";
import { buildDfdGraphWithRecords } from "features/dfd/services/build-dfd-graph";
import { DFDValidator } from "features/dfd/services/dfd-validator";
import { validateEndpointProtection } from "features/dfd/services/validators/endpoint-protection-validator";
import { warnDecomposedWeakness } from "features/dfd/services/validators/decomposed-weakness-validator";
import { ValidationMessages } from "features/dfd/services/validators/validator-utils";
import type { DFDConnection, DFDElement, DFDPage, DFDStats, ValidationFinding, WeaknessTemplateRef } from "features/dfd/models/dfd-types";
import { translateFinding } from "features/dfd/utils/translate-finding";
import i18n from "i18n/services/i18n";
import { decomposedWeaknessCheck } from "app/utils/decomposed-weakness";
import { toReferenceGraph } from "app/utils/to-reference-graph";
import { elementThreatGenerator } from "features/threats/services/per-element/element-generator";
import type { ThreatConfiguration, ThreatProjectData } from "features/threats/models/threat-types";
import { buildPropertyView, EDITION_PRAA_2026, evaluateMatrix, type ViewElement, type ViewFlow } from "features/compliance";
import { EMPTY_PROJECT_TAGS } from "shared";

const LOGIN = ValidationMessages.DF_LOGIN_NOT_VERIFIED;
const DECOMPOSED = ValidationMessages.EL_DECOMPOSED_WEAKNESS;

// ── (b) on a small model ─────────────────────────────────────────────────────

const el = (id: string, type: string, properties: Record<string, unknown> = {}): DFDElement =>
  ({ id, type, name: id, displayId: id.toUpperCase(), properties }) as unknown as DFDElement;
const flow = (id: string, from: string, to: string, endpointAuthentication?: string): DFDConnection =>
  ({ id, from, to, name: id, displayId: id.toUpperCase(), properties: { endpointAuthentication } }) as unknown as DFDConnection;

function loginNotices(elements: DFDElement[], connections: DFDConnection[]): ValidationFinding[] {
  const warnings: ValidationFinding[] = [];
  validateEndpointProtection(connections, elements, [], warnings);
  return warnings.filter((w) => w.key === LOGIN);
}

describe("D10 (b): a guessable login nobody verifies", () => {
  const user = el("ee", "ExternalEntity");
  const handler = el("p1", "Process", { authenticationRequired: "no" });
  const verifier = el("p2", "Process", { authenticationRequired: "yes" });

  it.each(["password", "pairing", "mfa", "biometric"])("%s to a process that does not authenticate, nothing onward: notice on the flow", (auth) => {
    const notices = loginNotices([user, handler, verifier], [flow("df1", "ee", "p1", auth), flow("df2", "p1", "p2")]);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ elementId: "df1", params: { detail: "df1", target: "P1 p1" } });
  });

  it("a flow onward to a process carries an authentication: the login is verified there — no notice", () => {
    expect(loginNotices([user, handler, verifier], [flow("df1", "ee", "p1", "password"), flow("df2", "p1", "p2", "password")])).toEqual([]);
    expect(loginNotices([user, handler, verifier], [flow("df1", "ee", "p1", "password"), flow("df2", "p1", "p2", "token")])).toEqual([]);
  });

  it("onward flows with none, or to an external entity, do not verify the login", () => {
    const server = el("ee2", "ExternalEntity");
    expect(loginNotices([user, handler, verifier], [flow("df1", "ee", "p1", "password"), flow("df2", "p1", "p2", "none")])).toHaveLength(1);
    expect(loginNotices([user, handler, server], [flow("df1", "ee", "p1", "password"), flow("df3", "p1", "ee2", "certificate")])).toHaveLength(1);
  });

  it("a multiprocess with boundary authentication none counts as not authenticating", () => {
    const mp = el("mp", "Multiprocess", { boundaryAuthentication: "none" });
    expect(loginNotices([user, mp], [flow("df1", "ee", "mp", "password")])).toHaveLength(1);
  });

  it("no notice: the target authenticates or leaves it open, the login is not guessable, the target is no process", () => {
    const open = el("p3", "Process", {});
    const store = el("ds", "DataStore", { authenticationRequired: "no" });
    expect(loginNotices([user, verifier], [flow("df1", "ee", "p2", "password")])).toEqual([]);
    expect(loginNotices([user, open], [flow("df1", "ee", "p3", "password")])).toEqual([]);
    expect(loginNotices([user, handler], [flow("df1", "ee", "p1", "certificate")])).toEqual([]);
    expect(loginNotices([user, handler], [flow("df1", "ee", "p1")])).toEqual([]);
    expect(loginNotices([user, store], [flow("df1", "ee", "ds", "password")])).toEqual([]);
  });
});

// ── (a) with a stub check ───────────────────────────────────────────────────

const ref = (id: string): WeaknessTemplateRef => ({ domain: "gap", id });

describe("D10 (a): the check decides, only decomposed multiprocesses are asked", () => {
  const mp = el("mp", "Multiprocess", { boundaryAuthentication: "password" });
  const p = el("p", "Process", {});
  const nothingInside = { parentOf: new Map<string, string>(), leaves: [] as DFDElement[], leafConnections: [] as DFDConnection[] };
  const records = { ids: ["mp", "p"], elements: [mp, p], connections: [] as DFDConnection[], ...nothingInside };

  it("a multiprocess the check names templates for: notice with domain/id, titled at display", () => {
    const warnings: ValidationFinding[] = [];
    warnDecomposedWeakness(records, (e) => (e.id === "mp" ? [ref("S-004"), ref("T-006")] : [ref("X")]), warnings);
    expect(warnings).toEqual([
      { key: DECOMPOSED, displayId: "MP", elementId: "mp", params: { detail: "mp", threatTemplates: ["gap/S-004", "gap/T-006"] } },
    ]);
  });

  it("the check sees the element with its drawn context", () => {
    const seen: string[] = [];
    warnDecomposedWeakness(
      { ...records, elements: [mp, p, el("ee", "ExternalEntity")], connections: [flow("df", "ee", "mp", "password")] },
      (e, c) => {
        seen.push(`${e.id}:${c.incoming.map((l) => l.flow.id).join()}`);
        return [];
      },
      [],
    );
    expect(seen).toEqual(["mp:df"]);
  });

  it("a template a leaf inside matches too (any depth, analysis context) is not named", () => {
    const inner = el("mp2", "Multiprocess");
    const leaf = el("leaf", "Process");
    const outside = el("other", "Process");
    const nested = {
      ids: ["mp", "mp2"],
      elements: [mp, inner, leaf, outside],
      connections: [] as DFDConnection[],
      parentOf: new Map([["mp2", "mp"], ["leaf", "mp2"]]),
      leaves: [leaf, outside],
      leafConnections: [flow("df", "other", "leaf", "password")],
    };
    const seen: string[] = [];
    const warnings: ValidationFinding[] = [];
    warnDecomposedWeakness(
      nested,
      (e, c) => {
        if (e.id === "leaf") seen.push(c.incoming.map((l) => l.flow.id).join());
        if (e.id === "mp") return [ref("S-004"), ref("T-006")];
        if (e.id === "leaf") return [ref("S-004")];
        if (e.id === "other") return [ref("T-006")]; // not inside
        return [];
      },
      warnings,
    );
    expect(warnings.map((w) => w.params?.threatTemplates)).toEqual([["gap/T-006"]]);
    expect(seen).toContain("df");
  });

  it("no templates, no decomposed records or no check: no notice", () => {
    const warnings: ValidationFinding[] = [];
    warnDecomposedWeakness(records, () => [], warnings);
    warnDecomposedWeakness(undefined, () => [ref("S-004")], warnings);
    warnDecomposedWeakness(records, undefined, warnings);
    expect(warnings).toEqual([]);
  });
});

describe("D10 (a): the template titles are translated at display", () => {
  const t = (key: string, opts?: Record<string, unknown>) =>
    key === "gap.S-004.threat" && opts?.ns === "element-threats-attacks"
      ? "Brute-force login — passwords, PINs"
      : key === "tabs.dfd.validation.df.tls.quotedTitle"
        ? `“${String(opts?.title)}”`
        : key === DECOMPOSED
          ? `[${String(opts?.threatTemplates)}]`
          : String(opts?.defaultValue ?? key);
  it("domain/id → the threat title; unknown text → the id", () => {
    expect(translateFinding(t, { key: DECOMPOSED, params: { threatTemplates: ["gap/S-004", "gap/Z-999"] } })).toBe("[“Brute-force login — passwords, PINs”, “Z-999”]");
  });
});

describe("D10 (a): two real titles, each in the quotes of the UI language", () => {
  const finding = { key: DECOMPOSED, params: { detail: "MP-2", threatTemplates: ["gap/S-004", "gap/T-006"] } };
  it.each([
    ["en", "“", "”"],
    ["de", "„", "“"],
  ])("%s", (lng, open, close) => {
    const t = i18n.getFixedT(lng, "dfd") as unknown as (key: string, opts?: Record<string, unknown>) => string;
    const title = (id: string) => i18n.t(`gap.${id}.threat`, { ns: "element-threats-attacks", lng });
    const text = translateFinding(t, finding);
    expect(text).toContain(`${open}${title("S-004")}${close}, ${open}${title("T-006")}${close}`);
    expect(title("S-004")).not.toBe("gap.S-004.threat");
  });
});

// ── both on the leveled SmokeDetector ───────────────────────────────────────

const fx = JSON.parse(readFileSync("src/tests/fixtures/leveled/smoke-detector-leveled.json", "utf-8"));

const CONFIG = {
  activeMethod: "per-element",
  zeroTrustMode: false,
  showThreatActor: false,
  forceClassicMode: false,
  customElementTemplates: [],
  customInteractionTemplates: [],
  customMitigations: [],
  customVerifications: [],
} as unknown as ThreatConfiguration;

type Props = Record<string, Record<string, unknown>>;

/** The fixture with extra properties on elements / flows (by id). */
function source(elementProps: Props = {}, flowProps: Props = {}) {
  return {
    xml: fx.leveledXml as string,
    pages: fx.pages as DFDPage[],
    elements: (fx.leveledElements as DFDElement[]).map((e) =>
      elementProps[e.id] ? { ...e, properties: { ...e.properties, ...elementProps[e.id] } } : e,
    ),
    connections: (fx.connections as DFDConnection[]).map((c) =>
      flowProps[c.id] ? { ...c, properties: { ...c.properties, ...flowProps[c.id] } } : c,
    ),
    assets: fx.assets ?? [],
  };
}

function validate(elementProps: Props = {}, flowProps: Props = {}) {
  const { graph, view } = buildDfdGraphWithRecords(source(elementProps, flowProps));
  return new DFDValidator().validate(
    view.elements,
    view.validationConnections,
    [],
    { totalElements: view.elements.length } as unknown as DFDStats,
    graph,
    { leveledFindings: view.leveledFindings, decomposed: view.decomposed, decomposedWeakness: decomposedWeaknessCheck(EMPTY_PROJECT_TAGS) },
  );
}

const notices = (result: { warnings: ValidationFinding[] }, key: string) => result.warnings.filter((w) => w.key === key);

function threatsOf(elementProps: Props, flowProps: Props) {
  const g = toReferenceGraph(buildDfdGraph(source(elementProps, flowProps)));
  const project = {
    info: { tags: EMPTY_PROJECT_TAGS },
    dfdGraph: g,
    assetDataRef: { assets: [] },
    threats: { configuration: CONFIG },
  } as unknown as ThreatProjectData;
  return elementThreatGenerator.generateThreatsForProject(project, CONFIG, { keepManual: false }).flatMap((t) => t.threats);
}

function cr111(elementProps: Props, flowProps: Props) {
  const s = source(elementProps, flowProps);
  const analysis = buildAnalysisView(s);
  const view = buildPropertyView({
    analysisElements: analysis.elements as unknown as ViewElement[],
    allElements: s.elements as unknown as ViewElement[],
    flows: analysis.validationConnections as unknown as ViewFlow[],
  });
  const result = evaluateMatrix({ edition: EDITION_PRAA_2026, view, scope: new Set(view.elements.map((e) => e.id)), run: "achieved" });
  return result.rows.find((r) => r.label === "CR 1.11")!;
}

describe("leveled SmokeDetector", () => {
  it("as drawn: DF-5a's password ends at P-11 (no authentication), nothing onward carries one — notice (b)", () => {
    const login = notices(validate(), LOGIN);
    expect(login.map((w) => w.elementId)).toEqual(["DF-5a"]);
    expect(login[0].params?.target).toBe("P-11 Controller Communication Handler");
    expect(notices(validate(), DECOMPOSED)).toEqual([]);
  });

  it("DF-13b = password, P-7 loginLockout none: S-004 on the verifier, CR 1.11 fails there, notice (b) gone", () => {
    const elementProps = { "P-6": { loginLockout: "none" } };
    const flowProps = { "DF-13b": { endpointAuthentication: "password" } };
    expect(notices(validate(elementProps, flowProps), LOGIN)).toEqual([]);
    const s = threatsOf(elementProps, flowProps).find((t) => t.linkedElement?.elementId === "P-6" && t.strideCategory === "S");
    expect(s?.templateId).toBe("S-004");
    expect(cr111(elementProps, flowProps).failing).toContain("P-6");
  });

  it("MP-2 with boundary password and loginLockout none: CR 1.11 fails on MP-2, no threat — notice (a) names S-004", () => {
    const elementProps = { mp_ctl: { boundaryAuthentication: "password", loginLockout: "none" } };
    expect(cr111(elementProps, {}).failing).toContain("mp_ctl");
    expect(threatsOf(elementProps, {}).some((t) => t.linkedElement?.elementId === "mp_ctl")).toBe(false);
    const decomposed = notices(validate(elementProps, {}), DECOMPOSED);
    expect(decomposed.map((w) => w.elementId)).toEqual(["mp_ctl"]);
    expect(decomposed[0].params?.threatTemplates).toContain("gap/S-004");
  });

  it("followed: the weakness also set inside (verifier P-7 with the login flow) — notice (a) gone, MP-2 keeps it for the matrix", () => {
    const elementProps = { mp_ctl: { boundaryAuthentication: "password", loginLockout: "none" }, "P-6": { loginLockout: "none" } };
    const flowProps = { "DF-13b": { endpointAuthentication: "password" } };
    expect(notices(validate(elementProps, flowProps), DECOMPOSED)).toEqual([]);
    expect(cr111(elementProps, flowProps).failing).toContain("mp_ctl");
  });

  it("two weaknesses on MP-2, only the login one set inside: the notice names the other only", () => {
    const elementProps = {
      mp_ctl: { boundaryAuthentication: "password", loginLockout: "none", updateMechanism: "none" },
      "P-6": { loginLockout: "none" },
    };
    const flowProps = { "DF-13b": { endpointAuthentication: "password" } };
    const decomposed = notices(validate(elementProps, flowProps), DECOMPOSED);
    expect(decomposed.map((w) => w.elementId)).toEqual(["mp_ctl"]);
    expect(decomposed[0].params?.threatTemplates).toEqual(["gap/T-006"]);
  });

  it("the same setting with no weakness (lockout delay): no notice (a)", () => {
    expect(notices(validate({ mp_ctl: { boundaryAuthentication: "password", loginLockout: "delay" } }), DECOMPOSED)).toEqual([]);
  });
});
