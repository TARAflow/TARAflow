// ==================== PHYSICAL COUPLING FIELDS ====================
// A data flow between a sensor or actuator and an external entity can be the
// physical coupling itself — the world acting on the sensor, the actuator
// acting on the world (medium = "physical"). Threat generation and the DFD
// checks have read these fields since the transducer elements came in; this
// is their form (manual test 0.21, B2).
//
// Shown only where it fits (model fields depend on context): a flow with a
// sensor or actuator at one end and an external entity at the other — or a
// flow that is already physical, so a stored value can be changed back.

import React from "react";
import { useTranslation } from "react-i18next";
import {
  FormControl,
  FormHelperText,
  Grid,
  InputLabel,
  MenuItem,
  Select,
} from "@mui/material";
import type { DataFlowProperties } from "../../models/element-properties";

const BASE = "tabs.dfd.element_description.dataflow.physicalCoupling";

const MEDIUM_OPTIONS = ["logical", "physical"] as const satisfies readonly NonNullable<DataFlowProperties["medium"]>[];
const COUPLING_MODE_OPTIONS = ["passive_stimulus", "active_reflection", "emission", "actuation"] as const satisfies readonly NonNullable<DataFlowProperties["couplingMode"]>[];
const INJECTABILITY_OPTIONS = ["none", "difficult", "feasible"] as const satisfies readonly NonNullable<DataFlowProperties["injectability"]>[];
const CONTROLLABILITY_OPTIONS = ["controlled", "partially_controlled", "uncontrolled"] as const satisfies readonly NonNullable<DataFlowProperties["controllability"]>[];

type EndpointType = string | undefined;

/** Whether a flow between these element types can be a physical coupling. */
export function canBePhysicalCoupling(from: EndpointType, to: EndpointType): boolean {
  const isTransducer = (type: EndpointType) => type === "Sensor" || type === "Actuator";
  return (isTransducer(from) && to === "ExternalEntity") || (isTransducer(to) && from === "ExternalEntity");
}

interface Props {
  props: DataFlowProperties;
  onPropertyChange: (field: keyof DataFlowProperties, value: unknown) => void;
}

const CouplingSelect: React.FC<{
  field: "medium" | "couplingMode" | "injectability" | "controllability";
  options: readonly string[];
  value: string | undefined;
  onChange: (value: string) => void;
  withEmpty?: boolean;
  helper?: string;
}> = ({ field, options, value, onChange, withEmpty = true, helper }) => {
  const { t } = useTranslation();
  const label = t(`${BASE}.${field}.label`);
  return (
    <Grid item xs={12} sm={6}>
      <FormControl fullWidth size="small">
        <InputLabel>{label}</InputLabel>
        <Select
          value={value ?? ""}
          label={label}
          onChange={(e) => onChange(e.target.value)}
          inputProps={{ "data-testid": `physical-coupling-${field}` }}
        >
          {withEmpty && (
            <MenuItem value="">
              <em>{t("common.not_specified", { defaultValue: "Not specified" })}</em>
            </MenuItem>
          )}
          {options.map((option) => (
            <MenuItem key={option} value={option}>
              {t(`${BASE}.${field}.options.${option}`)}
            </MenuItem>
          ))}
        </Select>
        {helper && <FormHelperText>{helper}</FormHelperText>}
      </FormControl>
    </Grid>
  );
};

export const PhysicalCouplingFields: React.FC<Props> = ({ props, onPropertyChange }) => {
  const { t } = useTranslation();
  const isPhysical = props.medium === "physical";
  return (
    <Grid container rowSpacing={2} columnSpacing={2}>
      <CouplingSelect
        field="medium"
        options={MEDIUM_OPTIONS}
        value={isPhysical ? "physical" : "logical"}
        withEmpty={false}
        // logical is the default: stored as unset, like every flow before
        onChange={(v) => onPropertyChange("medium", v === "physical" ? "physical" : undefined)}
        helper={t(`${BASE}.medium.helper`)}
      />
      {isPhysical && (
        <>
          <CouplingSelect
            field="couplingMode"
            options={COUPLING_MODE_OPTIONS}
            value={props.couplingMode}
            onChange={(v) => onPropertyChange("couplingMode", v)}
          />
          <CouplingSelect
            field="injectability"
            options={INJECTABILITY_OPTIONS}
            value={props.injectability}
            onChange={(v) => onPropertyChange("injectability", v)}
          />
          <CouplingSelect
            field="controllability"
            options={CONTROLLABILITY_OPTIONS}
            value={props.controllability}
            onChange={(v) => onPropertyChange("controllability", v)}
          />
        </>
      )}
    </Grid>
  );
};
