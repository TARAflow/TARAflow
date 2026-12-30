// 0.22 item 6 step 2b (update-key-credential-coverage.md §4): the risk dialog's
// cause box ("before" and "after" tab) names the further gap causes of the
// risk's threat — from FurtherCausesContext, which the app provides.
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FurtherCausesContext, ThreatTextDisplayContext } from "shared/hooks/threat-text-display";
import { RiskCauseBox } from "features/risks/components/risk-dialog/risk-cause-box";

afterEach(cleanup);
const t = (key: string, options?: Record<string, unknown>) => (options?.defaultValue as string) ?? key;
const further = (id: string | undefined) => (id === "t1" ? ["Weitere Ursache A", "Weitere Ursache B"] : []);

describe("RiskCauseBox", () => {
  it("cause and further causes of the risk's threat", () => {
    render(
      <FurtherCausesContext.Provider value={further}>
        <RiskCauseBox threatId="t1" cause="Root" t={t} />
      </FurtherCausesContext.Provider>,
    );
    expect(screen.getByText("Root")).toBeTruthy();
    const box = screen.getByTestId("risk-further-causes");
    expect(box.textContent).toContain("Further causes");
    expect(box.textContent).toContain("• Weitere Ursache A");
    expect(box.textContent).toContain("• Weitere Ursache B");
  });

  it("the cause as shown (ThreatTextDisplayContext)", () => {
    render(
      <ThreatTextDisplayContext.Provider value={(_id, _field, stored) => `shown:${stored}`}>
        <RiskCauseBox threatId="t1" cause="Root" t={t} />
      </ThreatTextDisplayContext.Provider>,
    );
    expect(screen.getByText("shown:Root")).toBeTruthy();
  });

  it("further causes only: the box with them; another threat or no provider: none", () => {
    const { container } = render(
      <FurtherCausesContext.Provider value={further}>
        <RiskCauseBox threatId="t1" cause={undefined} t={t} />
      </FurtherCausesContext.Provider>,
    );
    expect(screen.getByTestId("risk-further-causes").textContent).toContain("Weitere Ursache A");
    expect(container.textContent).toContain("Root Cause");
    cleanup();
    const other = render(
      <FurtherCausesContext.Provider value={further}>
        <RiskCauseBox threatId="t2" cause="Root" t={t} />
      </FurtherCausesContext.Provider>,
    );
    expect(other.queryByTestId("risk-further-causes")).toBeNull();
    cleanup();
    expect(render(<RiskCauseBox threatId="t1" cause="Root" t={t} />).queryByTestId("risk-further-causes")).toBeNull();
    cleanup();
    expect(render(<RiskCauseBox threatId="t2" cause={undefined} t={t} />).container.innerHTML).toBe("");
  });
});
