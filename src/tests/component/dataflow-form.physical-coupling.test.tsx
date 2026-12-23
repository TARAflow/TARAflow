// Manual test 0.21, B2: threat generation and the DFD checks read
// medium = "physical" (and couplingMode / injectability / controllability) on
// a sensor's or actuator's flow to the world, but no form could set them.
// The data-flow form offers the medium on a sensor / actuator ↔ external
// entity flow only; a physical coupling shows its coupling fields instead of
// the cyber fields.
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "i18n/services/i18n";
import { DataFlowDescriptionForm } from "features/dfd/components/forms/dataflow-description-form";
import { ModelFieldProvider } from "features/dfd/components/forms/model-field-inputs";
import { canBePhysicalCoupling } from "features/dfd/components/forms/physical-coupling-fields";
import type { DFDConnection } from "features/dfd/models/dfd-types";
import type { VisibilityElement } from "shared";

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

const ELEMENTS: VisibilityElement[] = [
  { id: "driver", type: "ExternalEntity", properties: {} },
  { id: "switch", type: "Sensor", properties: { stimulusDomain: "mechanical" } },
  { id: "lamp", type: "Actuator", properties: { actuatorClass: "signaling" } },
  { id: "ecu", type: "Process", properties: {} },
];

const flow = (from: string, to: string, properties: Record<string, unknown> = {}) =>
  ({ id: "f1", displayId: "DF-1", name: "press", from, to, properties }) as unknown as DFDConnection;

function renderFlow(connection: DFDConnection, onChange = vi.fn()) {
  render(
    <I18nextProvider i18n={i18n}>
      <ModelFieldProvider elements={ELEMENTS} connections={[{ id: "f1", from: connection.from as string, to: connection.to as string }]}>
        <DataFlowDescriptionForm connection={connection} onChange={onChange} />
      </ModelFieldProvider>
    </I18nextProvider>,
  );
  return onChange;
}

const choose = (testId: string, option: string) => {
  fireEvent.mouseDown(within(screen.getByTestId(testId).parentElement!).getByRole("combobox"));
  fireEvent.click(screen.getByRole("option", { name: option }));
};

describe("data-flow form: physical coupling (B2)", () => {
  it("which flows can be a physical coupling", () => {
    expect(canBePhysicalCoupling("ExternalEntity", "Sensor")).toBe(true);
    expect(canBePhysicalCoupling("Actuator", "ExternalEntity")).toBe(true);
    expect(canBePhysicalCoupling("Sensor", "Process")).toBe(false);
    expect(canBePhysicalCoupling("ExternalEntity", "Process")).toBe(false);
    expect(canBePhysicalCoupling(undefined, "Sensor")).toBe(false);
  });

  it("world → sensor: the medium is offered and stores physical", () => {
    const onChange = renderFlow(flow("driver", "switch"));
    choose("physical-coupling-medium", "Physical (stimulus, actuation)");
    expect(onChange.mock.lastCall![0].properties.medium).toBe("physical");
  });

  it("no medium field on a flow between a sensor and a process, or an external entity and a process", () => {
    renderFlow(flow("switch", "ecu"));
    expect(screen.queryByTestId("physical-coupling-medium")).toBeNull();
    cleanup();
    renderFlow(flow("driver", "ecu"));
    expect(screen.queryByTestId("physical-coupling-medium")).toBeNull();
  });

  it("a physical coupling shows its coupling fields instead of protocol and the cyber fields", () => {
    const onChange = renderFlow(flow("lamp", "driver", { medium: "physical", protocol: "can" }));
    expect(screen.getByText("Physical coupling")).toBeTruthy();
    expect(screen.queryByText("Protocol")).toBeNull();
    choose("physical-coupling-couplingMode", "Actuation (motor, valve, heater)");
    expect(onChange.mock.lastCall![0].properties).toMatchObject({ medium: "physical", couplingMode: "actuation", protocol: "can" });
    choose("physical-coupling-injectability", "Feasible");
    expect(onChange.mock.lastCall![0].properties.injectability).toBe("feasible");
  });

  it("back to logical stores the default (unset), the cyber fields return", () => {
    const onChange = renderFlow(flow("driver", "switch", { medium: "physical" }));
    choose("physical-coupling-medium", "Logical (data, signal)");
    expect(onChange.mock.lastCall![0].properties.medium).toBeUndefined();
  });

  it("German UI: German labels", async () => {
    await i18n.changeLanguage("de");
    renderFlow(flow("driver", "switch", { medium: "physical" }));
    expect(screen.getByText("Physische Kopplung")).toBeTruthy();
    expect(screen.getAllByText("Kopplungsart").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Kontrolle der Umgebung").length).toBeGreaterThan(0);
  });
});
