// Manual test F3/F5 (2026-12-23): object values in the commit message read
// "[object Object]" (a DFD threat profile, a component's source). They read
// as key=value pairs now; lists are joined.
import { describe, expect, it } from "vitest";
import { formatDetailValue, generateCommitMessage } from "features/audit/models/audit-types";

describe("formatDetailValue", () => {
  it("nothing, plain values, lists", () => {
    expect(formatDetailValue(undefined)).toBe("—");
    expect(formatDetailValue(null)).toBe("—");
    expect(formatDetailValue("")).toBe("—");
    expect(formatDetailValue(0)).toBe("0");
    expect(formatDetailValue(false)).toBe("false");
    expect(formatDetailValue("abc")).toBe("abc");
    expect(formatDetailValue(["a", "b"])).toBe("a, b");
    expect(formatDetailValue([])).toBe("—");
  });

  it("an object as key=value pairs, never [object Object]", () => {
    expect(formatDetailValue({ commitSha: "abc", branch: "main", tag: undefined })).toBe("commitSha=abc, branch=main");
    expect(formatDetailValue({ profile: "sensor", ids: ["x", "y"] })).toBe('profile=sensor, ids=["x","y"]');
    expect(formatDetailValue({})).toBe("—");
  });

  it("the commit message uses it", () => {
    const msg = generateCommitMessage({
      round: "Detail Review",
      affectedPhases: ["DFD"],
      batchSize: 1,
      author: "Tester",
      date: "2026-12-23T00:00:00.000Z",
      changes: [
        {
          phase: "dfd",
          phaseLabel: "DFD",
          changeCount: 1,
          changes: [
            {
              type: "modified",
              id: "P-1",
              name: "Sensor",
              description: "modified",
              details: [{ field: "properties.threatProfile", fieldLabel: "properties.threatProfile", oldValue: { kind: "sensor" }, newValue: undefined, valueType: "object" }],
            },
          ],
        },
      ],
    } as never);
    expect(msg).toContain("properties.threatProfile: kind=sensor → —");
    expect(msg).not.toContain("[object Object]");
  });
});
