import { describe, it, expect } from "vitest";
import {
  validateAuditMessage,
  REQUIRED_TARA_TRAILERS,
} from "audit/services/verify/message";
import { checkMessageSchema } from "audit/services/verify/checks/message-schema";

const good = [
  "[TARA] Detail Review", "", "- Changes:", "",
  "Affected-Phases: Risk", "Batch-Size: 3", "Author: X", "Date: 2026-01-01T00:00:00Z",
].join("\n");

describe("validateAuditMessage (shared predicate)", () => {
  it("accepts a well-formed [TARA] round", () => {
    expect(validateAuditMessage(good)).toEqual([]);
  });
  it("accepts an audit: infra commit (exempt)", () => {
    expect(validateAuditMessage("audit: configure repository")).toEqual([]);
  });
  it("flags a non-schema subject", () => {
    expect(validateAuditMessage("random commit")).toEqual([{ kind: "bad-subject", subject: "random commit" }]);
  });
  it("flags missing trailers", () => {
    const msg = ["[TARA] Initial", "", "body", "", "Author: X"].join("\n");
    const p = validateAuditMessage(msg);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ kind: "missing-trailers" });
    expect((p[0] as any).missing).toEqual(["Affected-Phases", "Batch-Size", "Date"]);
  });
  it("REQUIRED_TARA_TRAILERS is the 4-key set", () => {
    expect([...REQUIRED_TARA_TRAILERS]).toEqual(["Affected-Phases","Batch-Size","Author","Date"]);
  });
});

// R-17 (0.22): reasons per tab — checked only when given
describe("validateAuditMessage — reasons per tab", () => {
  const withReasons = (lines: string[]) =>
    ["[TARA] Detail Review", "", "- Threats: Review", "", ...lines, "Affected-Phases: Threats", "Batch-Size: 1", "Author: X", "Date: 2026-01-01T00:00:00Z"].join("\n");
  it("accepts consistent Changed-Tabs / Reason trailers", () => {
    expect(validateAuditMessage(withReasons(["Changed-Tabs: Threats (1)", "Reason: threats=review"]))).toEqual([]);
  });
  it("flags a changed tab without a reason", () => {
    expect(validateAuditMessage(withReasons(["Changed-Tabs: Threats (1), Risks (2)", "Reason: threats=review"]))).toEqual([
      { kind: "reason-mismatch", problems: ["no Reason for the changed tab risks", "no reason line for the changed tab risks"] },
    ]);
  });
  it("reads only the last trailer block — a Reason line in the text of an old-format message does not count", () => {
    const msg = ["[TARA] X", "", "Reason: threats=review was written by hand", "", "Affected-Phases: A", "Batch-Size: 1", "Author: X", "Date: d"].join("\n");
    expect(validateAuditMessage(msg)).toEqual([]);
  });
  it("reports missing trailers and reason problems side by side", () => {
    const msg = ["[TARA] X", "", "Reason: threats=review", "Author: X"].join("\n");
    expect(validateAuditMessage(msg).map((p) => p.kind)).toEqual(["missing-trailers", "reason-mismatch"]);
  });
});

describe("checkMessageSchema uses the shared predicate", () => {
  it("maps problems to per-commit findings", async () => {
    const findings = await checkMessageSchema({
      history: [
        { hash: "aaa", message: good },                 // ok → no finding
        { hash: "bbb", message: "nope" },               // bad-subject
        { hash: "ccc", message: "[TARA] X\n\nb\n\nAuthor: Y" }, // missing trailers
      ],
    } as any);
    expect(findings.map((f: any) => f.commit)).toEqual(["bbb", "ccc"]);
    expect(findings.every((f: any) => f.id === "MSG_SCHEMA")).toBe(true);
  });
  it("a reason mismatch is MSG_REASON with the problems in the context", async () => {
    const msg = ["[TARA] X", "", "- Risks: re-rated", "", "Changed-Tabs: Risks (1)", "Affected-Phases: Risks", "Batch-Size: 1", "Author: Y", "Date: d"].join("\n");
    const findings = await checkMessageSchema({ history: [{ hash: "ddd", message: msg }] } as any);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ id: "MSG_REASON", commit: "ddd", context: { problems: ["no Reason for the changed tab risks"] } });
  });
});
