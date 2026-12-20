// buildRiskAttachments: the risk's label, and its selected catalogue
// measures with status and ticket — the threat dialog blocks "not
// applicable" for exactly these (manual test 0.21, B4).
import { describe, expect, it } from "vitest";
import { buildRiskAttachments } from "app/utils/risk-attachments";
import type { Risk } from "features/risks";

const risk = (over: Partial<Risk>): Risk => ({ id: "R-t1", threatId: "t1", threatDisplayId: "P-1-T-1", selectedMitigations: [], ...over }) as Risk;

describe("buildRiskAttachments", () => {
  it("keys by threat id, labels the risk and lists catalogue measures with status and ticket", () => {
    const out = buildRiskAttachments([
      risk({
        selectedMitigations: [
          { id: "M-T-001", status: "implemented", ticketId: "SCRUM-42" },
          { id: "M-T-002", status: "open" },
          { status: "in_progress", notes: "custom entry" },
        ],
      }),
    ]);
    expect(out).toEqual({
      t1: {
        mitigationCount: 3,
        riskLabel: "R-P-1-T-1",
        selectedMitigations: {
          "M-T-001": { status: "implemented", ticketId: "SCRUM-42" },
          "M-T-002": { status: "open" },
        },
      },
    });
  });

  it("is empty without risks", () => {
    expect(buildRiskAttachments(null)).toEqual({});
    expect(buildRiskAttachments(undefined)).toEqual({});
  });
});
