// 0.22 item 6 (review of 46abd2bc): the ticket a measure creates names the
// further causes of the risk's threat — taken "stored" (project language)
// from FurtherCausesContext.
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FurtherCausesContext, type ShowFurtherCauses } from "shared/hooks/threat-text-display";
import { MitigationTicketRow } from "features/risks/components/mitigation-ticket-row";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({ t: (key: string, o?: { defaultValue?: string }) => o?.defaultValue ?? key, i18n: { language: "en" } }),
}));
afterEach(cleanup);

const risk = { id: "R-1", threatId: "t1", threatDisplayId: "MP1-D-1", threatDescription: "Resource exhaustion", causeDescription: "Main cause" } as never;

describe("MitigationTicketRow — further causes in the ticket", () => {
  it("the description lists them, in the stored language", () => {
    const asked: (string | undefined)[] = [];
    const further: ShowFurtherCauses = (id, as) => {
      asked.push(as);
      return id === "t1" ? (as === "stored" ? ["Kein Backup"] : ["No backup"]) : [];
    };
    render(
      <FurtherCausesContext.Provider value={further}>
        <MitigationTicketRow
          mitigation={{ id: "M-D-004", status: "planned" } as never}
          mitigationText="Back up"
          risk={risk}
          port={{} as never}
          projectKey="P"
          issueTypes={[{ id: "1", name: "Task" }]}
          onLink={() => {}}
        />
      </FurtherCausesContext.Provider>,
    );
    fireEvent.click(screen.getByTestId("ticket-create-open"));
    const description = screen.getByDisplayValue(/Main cause/) as HTMLTextAreaElement;
    expect(description.value).toContain("*Cause:* Main cause\n*Further cause:* Kein Backup");
    expect(asked).toContain("stored");
  });
});
