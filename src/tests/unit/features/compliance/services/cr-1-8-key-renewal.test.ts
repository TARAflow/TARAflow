// 0.22 item 6, step 4 (update-key-credential-coverage.md §3.2, D4): CR 1.8 is
// type B — the public-key use is the evidence, three checklist items, the
// renewal answered by keyRenewal: on site, over a channel the element offers,
// or in an update that is encrypted (an AND of two fields). A certificate flow
// is answered by its endpoints in scope that hold the keys (usesKeys).
import { describe, it, expect } from "vitest";
import { evaluateMatrix, FOUNDATIONAL_REQUIREMENTS, type Edition, type ViewElement, type ViewFlow } from "features/compliance";
import { updateKeyFacts } from "features/threats/services/update-key-exposure";

const ed: Edition = {
  id: "en-iec-62443-4-2-praa-2026",
  family: "iec-62443-4-2",
  title: "test",
  draft: true,
  ccsc2Label: "supporting measures",
  groups: FOUNDATIONAL_REQUIREMENTS,
  rows: [{ label: "CR 1.8", group: "IAC", minSl: 2, requirementIds: ["cr-1.8"], supportingMeasuresAllowed: true }],
};
const el = (id: string, type: string, properties: Record<string, unknown> = {}): ViewElement => ({ id, type, properties });
const flow = (id: string, from: string, to: string, properties: Record<string, unknown> = {}): ViewFlow => ({ id, from, to, properties });
const cr18 = (elements: ViewElement[], flows: ViewFlow[] = [], scope?: string[]) =>
  evaluateMatrix({
    edition: ed,
    view: { elements, flows },
    scope: new Set(scope ?? elements.map((e) => e.id)),
    run: "achieved",
  }).rows[0];

const POLICY = "certificate policy and best practice for the public key infrastructure are followed";
const RENEWAL = "keys and certificates are renewed";
const REVOCATION = "revoked certificates are recognised (revocation check or a short lifetime)";
const cert = { authenticationRequired: "certificate" };
const process = (props: Record<string, unknown>) => el("p", "Process", { ...cert, ...props });

describe("CR 1.8 — type B", () => {
  it("public-key use is the evidence: met, three items to confirm; no use: n/a", () => {
    const r = cr18([process({})]);
    expect(r.status).toBe("met");
    expect(r.checklist).toEqual([POLICY, RENEWAL, REVOCATION]);
    expect(cr18([el("p", "Process", { authenticationRequired: "yes" })]).status).toBe("n/a");
  });

  it.each([
    [{ keyRenewal: "on_site" }, true],
    [{ keyRenewal: "secure_channel", tlsTermination: ["server"] }, true],
    [{ keyRenewal: "secure_channel" }, false],
    [{ keyRenewal: "secure_channel", tlsTermination: ["none"] }, false],
    [{ keyRenewal: "encrypted_update", updateMechanism: "signed_ota", updateEncryption: "per_device" }, true],
    [{ keyRenewal: "encrypted_update", updateMechanism: "signed_ota", updateEncryption: "per_type" }, true],
    // the AND form (third review): in an update, but the update is not encrypted
    [{ keyRenewal: "encrypted_update", updateMechanism: "signed_ota", updateEncryption: "none" }, false],
    [{ keyRenewal: "encrypted_update", updateMechanism: "signed_ota" }, false],
    // not updated: updateEncryption hidden (R-4) — a value left behind says nothing
    [{ keyRenewal: "encrypted_update", updateEncryption: "per_device" }, false],
    [{ keyRenewal: "plaintext" }, false],
    [{ keyRenewal: "not_possible" }, false],
  ])("%j → renewal answered: %s (never a gap)", (props, answered) => {
    const r = cr18([process(props)]);
    expect(r.status).toBe("met");
    expect(r.checklist.includes(RENEWAL)).toBe(!answered);
    expect(r.checklist).toContain(POLICY);
    expect(r.checklist).toContain(REVOCATION);
  });

  it("every applicable element must answer: one unset keeps the item open", () => {
    const answered = el("a", "Process", { ...cert, keyRenewal: "on_site" });
    expect(cr18([answered, el("b", "Multiprocess", { boundaryAuthentication: "mtls" })]).checklist).toContain(RENEWAL);
    expect(cr18([answered, el("b", "Multiprocess", { boundaryAuthentication: "mtls", keyRenewal: "on_site" })]).checklist).not.toContain(RENEWAL);
  });
});

describe("CR 1.8 — a certificate flow is answered by its endpoints (third review)", () => {
  // endpoints that do not log in themselves (applicability decided, D-19); their keys come from the channel
  const noLogin = { authenticationRequired: "no" };
  const server = (props: Record<string, unknown> = {}) => el("s", "Process", { ...noLogin, tlsTermination: ["server"], ...props });
  const df = flow("df", "c", "s", { endpointAuthentication: "certificate" });

  it("an endpoint holding keys without keyRenewal keeps it open, though another element answers yes", () => {
    const other = el("o", "Process", { ...cert, keyRenewal: "on_site" });
    const client = el("c", "Process", { ...noLogin, tlsTermination: ["server"], keyRenewal: "on_site" });
    const r = cr18([other, client, server()], [df]);
    expect(r.status).toBe("met");
    expect(r.checklist).toContain(RENEWAL);
    expect(cr18([other, client, server({ keyRenewal: "on_site" })], [df]).checklist).not.toContain(RENEWAL);
  });

  it("review of 489fb5c5: a silent endpoint keeps it open — the flow says it holds a certificate", () => {
    // the client shows no channel and no certificate login, so its keyRenewal is hidden (reads unset)
    for (const endpointAuthentication of ["certificate", "mutual_tls"]) {
      const silent = flow("df", "c", "s", { endpointAuthentication });
      const r = cr18([el("c", "Process", noLogin), server({ keyRenewal: "on_site" })], [silent]);
      expect(r.status).toBe("met");
      expect(r.checklist).toContain(RENEWAL);
    }
    // described, it answers
    const client = el("c", "Process", { ...noLogin, tlsTermination: ["server"], keyRenewal: "secure_channel" });
    expect(cr18([client, server({ keyRenewal: "on_site" })], [df]).checklist).not.toContain(RENEWAL);
    const stores = cr18([el("c", "ExternalEntity", { entityType: "service" }), el("s", "DataStore")], [df], ["c", "s"]);
    expect(stores.status).toBe("met");
    expect(stores.checklist).toContain(RENEWAL);
  });

  it("only Process / Multiprocess endpoints answer (an external entity with a stray channel value does not)", () => {
    const peer = el("c", "ExternalEntity", { entityType: "service", tlsTermination: ["server"] });
    const r = cr18([peer, server({ keyRenewal: "on_site" })], [df]);
    expect(r.status).toBe("met");
    expect(r.checklist).not.toContain(RENEWAL);
  });

  it("an endpoint outside the scope does not answer", () => {
    const client = el("c", "Process", { ...noLogin, tlsTermination: ["server"] }); // holds keys, no renewal — but not ours
    const ours = cr18([client, server({ keyRenewal: "on_site" })], [df], ["s"]);
    expect(ours.status).toBe("met");
    expect(ours.checklist).not.toContain(RENEWAL);
    const both = cr18([client, server({ keyRenewal: "on_site" })], [df]);
    expect(both.status).toBe("met");
    expect(both.checklist).toContain(RENEWAL);
  });
});

describe("CR 1.8 and M-I-KEY-001 read the same rule", () => {
  it("renewal answered exactly where the threat marks call the renewal protected", () => {
    for (const keyRenewal of ["on_site", "secure_channel", "encrypted_update", "plaintext", "not_possible"])
      for (const tls of [{}, { tlsTermination: ["server"] }, { tlsTermination: ["none"] }])
        for (const update of [{}, { updateMechanism: "signed_ota", updateEncryption: "none" }, { updateMechanism: "signed_ota", updateEncryption: "per_type" }, { updateEncryption: "per_type" }]) {
          const props = { ...cert, ...tls, ...update, keyRenewal };
          const answered = !cr18([el("p", "Process", props)]).checklist.includes(RENEWAL);
          expect([props, answered]).toEqual([props, updateKeyFacts("Process", props).renewalProtected]);
        }
  });
});
