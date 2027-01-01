// 0.22 item 7, F-7 (update-key-credential-coverage.md §4, D5): two fields on
// Process / Multiprocess where certificates are used — who issues them and how
// a revoked one is recognised. Matrix only: certificateRevocation answers the
// revocation item of CR 1.8 and the revocation check of CR 1.9 (a short
// lifetime counts, "none" fails it); the issuer is documentation.
import { describe, it, expect } from "vitest";
import { evaluateMatrix, FOUNDATIONAL_REQUIREMENTS, type Edition, type ViewElement, type ViewFlow } from "features/compliance";
import { MODEL_CONDITIONS, MODEL_FIELDS, isFieldShown, type VisibilityContext } from "shared";

const ed: Edition = {
  id: "en-iec-62443-4-2-praa-2026",
  family: "iec-62443-4-2",
  title: "test",
  draft: true,
  ccsc2Label: "supporting measures",
  groups: FOUNDATIONAL_REQUIREMENTS,
  rows: [
    { label: "CR 1.8", group: "IAC", minSl: 2, requirementIds: ["cr-1.8"], supportingMeasuresAllowed: true },
    { label: "CR 1.9", group: "IAC", minSl: 2, requirementIds: ["cr-1.9"], supportingMeasuresAllowed: true },
  ],
};
const el = (id: string, type: string, properties: Record<string, unknown> = {}): ViewElement => ({ id, type, properties });
const flow = (id: string, from: string, to: string, properties: Record<string, unknown> = {}): ViewFlow => ({ id, from, to, properties });
const rows = (elements: ViewElement[], flows: ViewFlow[] = [], scope?: string[]) => {
  const result = evaluateMatrix({ edition: ed, view: { elements, flows }, scope: new Set(scope ?? elements.map((e) => e.id)), run: "achieved" });
  return { cr18: result.rows.find((r) => r.label === "CR 1.8")!, cr19: result.rows.find((r) => r.label === "CR 1.9")! };
};
const REVOCATION_18 = "revoked certificates are recognised (revocation check or a short lifetime)";
const REVOCATION_19 = "the revocation status is checked (or the certificate lifetime is short)";
const contextOf = (type: string, properties: Record<string, unknown>): VisibilityContext => ({ element: { id: "e", type, properties }, incoming: [], outgoing: [] });

describe("F-7 fields — shown where certificates are used", () => {
  const shown = (property: string, type: string, props: Record<string, unknown>) =>
    isFieldShown(MODEL_FIELDS.find((f) => f.property === property)!, contextOf(type, props));

  it.each([
    [{ authenticationRequired: "certificate" }, true],
    [{ authenticationRequired: "mtls" }, true],
    [{ boundaryAuthentication: "mtls" }, true],
    [{ tlsTermination: ["server"] }, true],
    [{ tlsTermination: ["mutual"] }, true],
    [{ tlsTermination: ["application"] }, true],
    [{ tlsTermination: ["vpn"] }, false],
    [{ tlsTermination: ["ssh"] }, false],
    [{ tlsTermination: ["custom"] }, false],
    [{ tlsTermination: ["none"] }, false],
    [{ authenticationRequired: "yes" }, false],
    [{}, false],
  ])("%j → %s", (props, expected) => {
    for (const type of ["Process", "Multiprocess"])
      for (const property of ["certificateIssuer", "certificateRevocation"]) expect(shown(property, type, props)).toBe(expected);
    expect(shown("certificateRevocation", "DataStore", props)).toBe(false);
  });

  it("certificates imply keys: wherever the F-7 fields are shown, keyRenewal is too", () => {
    for (const ch of ["server", "mutual", "application", "vpn", "ssh", "custom"])
      for (const auth of [{}, { authenticationRequired: "certificate" }]) {
        const c = contextOf("Process", { tlsTermination: [ch], ...auth });
        if (MODEL_CONDITIONS.usesCertificates(c)) expect(MODEL_CONDITIONS.usesKeys(c)).toBe(true);
      }
  });
});

describe("F-7 — CR 1.8 revocation item", () => {
  const p = (props: Record<string, unknown>) => el("p", "Process", { authenticationRequired: "certificate", ...props });

  it.each([
    [{ certificateRevocation: "crl", certificateIssuer: "own_ca" }, true],
    [{ certificateRevocation: "ocsp", certificateIssuer: "external_pki" }, true],
    [{ certificateRevocation: "short_lifetime" }, true],
    [{ certificateRevocation: "short_lifetime", certificateIssuer: "self_signed" }, true],
    // review of 489fb5c5: no CA publishes a revocation of a self-signed certificate
    [{ certificateRevocation: "crl", certificateIssuer: "self_signed" }, false],
    [{ certificateRevocation: "ocsp", certificateIssuer: "self_signed" }, false],
    // a list or an online check needs the CA named
    [{ certificateRevocation: "crl" }, false],
    [{ certificateRevocation: "ocsp" }, false],
  ])("%j → answered: %s (never a gap)", (props, answered) => {
    const { cr18 } = rows([p(props)]);
    expect(cr18.status).toBe("met");
    expect(cr18.checklist.includes(REVOCATION_18)).toBe(!answered);
  });

  it("unset: open; none: a gap naming the element", () => {
    expect(rows([p({})]).cr18.checklist).toContain(REVOCATION_18);
    const { cr18 } = rows([p({ certificateRevocation: "none" })]);
    expect(cr18.status).toBe("gap");
    expect(cr18.failing).toEqual(["p"]);
  });

  it("hidden (no certificates, a VPN channel only): a value left behind says nothing", () => {
    // the flow uses a certificate; its endpoint holds keys through a VPN, not certificates
    const vpn = el("s", "Process", { authenticationRequired: "no", tlsTermination: ["vpn"], certificateRevocation: "none" });
    const c = el("c", "Process", { authenticationRequired: "no" });
    const { cr18 } = rows([c, vpn], [flow("df", "c", "s", { endpointAuthentication: "certificate" })]);
    expect(cr18.status).toBe("met");
    expect(cr18.checklist).toContain(REVOCATION_18);
  });

  it("review of 489fb5c5: a certificate flow's VPN-only endpoint keeps it open (the flow says it holds a certificate)", () => {
    const tls = el("c", "Process", { authenticationRequired: "no", tlsTermination: ["server"], certificateRevocation: "ocsp", certificateIssuer: "own_ca" });
    const vpn = el("s", "Process", { authenticationRequired: "no", tlsTermination: ["vpn"] });
    const df = flow("df", "c", "s", { endpointAuthentication: "certificate" });
    const { cr18 } = rows([tls, vpn], [df]);
    expect(cr18.status).toBe("met");
    expect(cr18.checklist).toContain(REVOCATION_18);
    // the analyst adds TLS to the VPN endpoint: the fields show, it answers
    const both = el("s", "Process", { authenticationRequired: "no", tlsTermination: ["vpn", "server"], certificateRevocation: "short_lifetime" });
    expect(rows([tls, both], [df]).cr18.checklist).not.toContain(REVOCATION_18);
  });

  it("the issuer alone answers nothing", () => {
    for (const issuer of ["self_signed", "own_ca", "external_pki"]) expect(rows([p({ certificateIssuer: issuer })]).cr18.checklist).toContain(REVOCATION_18);
  });
});

describe("F-7 — CR 1.9 revocation check, answered by the flow's certificate endpoints", () => {
  const tls = (id: string, props: Record<string, unknown>) => el(id, "Process", { authenticationRequired: "no", tlsTermination: ["server"], ...props });
  const server = (props: Record<string, unknown>) => tls("s", props);
  const ca = { certificateIssuer: "own_ca" };
  const client = tls("c", { certificateRevocation: "ocsp", ...ca });
  const df = flow("df", "c", "s", { endpointAuthentication: "certificate" });

  it("three items; the endpoint's check answers the third", () => {
    const open = rows([client, server({})], [df]).cr19;
    expect(open.status).toBe("met");
    expect(open.checklist).toEqual([
      "signatures and certificate data are validated",
      "proof of possession of the private key",
      REVOCATION_19,
    ]);
    expect(rows([client, server({ certificateRevocation: "ocsp", ...ca })], [df]).cr19.checklist).not.toContain(REVOCATION_19);
  });

  it("none at the endpoint: the flow fails the check", () => {
    const { cr19 } = rows([client, server({ certificateRevocation: "none" })], [df]);
    expect(cr19.status).toBe("gap");
    expect(cr19.failing).toEqual(["df"]);
  });

  it("an endpoint outside the scope does not answer", () => {
    const { cr19 } = rows([client, server({ certificateRevocation: "none" })], [df], ["c"]);
    expect(cr19.status).toBe("met");
    expect(cr19.checklist).not.toContain(REVOCATION_19);
  });

  it("review of 489fb5c5: a silent or VPN-only endpoint keeps it open", () => {
    for (const silent of [el("c", "Process", { authenticationRequired: "no" }), el("c", "Process", { authenticationRequired: "no", tlsTermination: ["vpn"] })]) {
      const { cr19 } = rows([silent, server({ certificateRevocation: "ocsp", ...ca })], [df]);
      expect(cr19.status).toBe("met");
      expect(cr19.checklist).toContain(REVOCATION_19);
    }
  });

  it("self-signed with OCSP: open, not answered", () => {
    expect(rows([client, server({ certificateRevocation: "ocsp", certificateIssuer: "self_signed" })], [df]).cr19.checklist).toContain(REVOCATION_19);
  });
});
