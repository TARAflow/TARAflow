// ==================== DATA FLOW DESCRIPTION FORM ====================
// STRIDE: T, I, D (Transport & Communication attacks)
// Focus: Data in transit — encryption, integrity, endpoint authentication
//
// Structure: Context → Security → Documentation (no accordions)

import React from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Box,
  Checkbox,
  Chip,
  Divider,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { BufferedTextField } from "../shared/buffered-text-field";
import { Warning as WarningIcon } from "@mui/icons-material";
import type { AssetGroup } from "shared";
import type { DFDConnection } from "../../models/dfd-types";
import {
  type DataFlowProperties,
  ENDPOINT_AUTHENTICATION_OPTIONS,
  INTEGRITY_PROTECTION_OPTIONS,
  MESSAGE_TYPE_OPTIONS,
  PHYSICAL_PATH_PROTECTION_OPTIONS,
  type Protocol,
} from "../../models/element-properties";
import { MultiSelectField } from "./multi-select-field";
import { useElementVisibilityContext } from "./model-field-inputs";
import type { ExposureLevel } from "../../models/element-shared-types";
import {
  EXPOSURE_LEVEL_LABEL_KEYS,
  EXPOSURE_LEVEL_DESCRIPTION_KEYS,
} from "../../models/dfd-constants";
import { RichTextEditor } from "../shared/rich-text-editor";
import { SecurityControlOwnershipDisplay } from "./security-control-ownership-display";
import { type AvailableAsset } from "./asset-relation-selector";
import { ConnectionFormShell } from "./connection-form-shell";
import { useConnectionForm } from "../../hooks/use-connection-form";
import {
  DATAFLOW_PROTOCOL_DEFAULTS,
  DATAFLOW_PROTOCOL_DRIVEN_FIELDS,
  NO_TRANSPORT_MEDIUM_PROTOCOLS,
  applyCascadeDefaults,
  buildClearPatch,
} from "../../models/element-property-defaults";
import { PROTOCOL_META } from "../../models/protocol-registry";
import { computeDataFlowCoverage } from "../../models/dataflow-coverage";
import { PhysicalCouplingFields, canBePhysicalCoupling } from "./physical-coupling-fields";

// ==================== PROPS ====================

/** A flow this flow may refine (leveled DFDs, §6.4). */
/** FF-1: values of DataFlowProperties.accessMode / dataMinimization, in display order. */
const ACCESS_MODE_OPTIONS = ["read_only", "read_write", "write_only"] as const satisfies readonly NonNullable<DataFlowProperties["accessMode"]>[];
const DATA_MINIMIZATION_OPTIONS = ["none", "filtered", "aggregated_only"] as const satisfies readonly NonNullable<DataFlowProperties["dataMinimization"]>[];

export interface RefinementCandidate {
  tfId: string;
  label: string;
}

interface DataFlowFormProps {
  connection: DFDConnection;
  onChange: (updates: Partial<DFDConnection>) => void;
  crossesTrustBoundary?: boolean;
  availableAssets?: AvailableAsset[];
  onCreateAsset?: (name: string, assetGroup: AssetGroup) => AvailableAsset;
  defaultExposureLevel?: ExposureLevel;
  /**
   * Leveled DFD only: the flows of the project (refines target choice).
   * Absent = single page, the leveling section is not shown.
   */
  refinementCandidates?: RefinementCandidate[];
}

const EXPOSURE_LEVELS: ExposureLevel[] = ["EL0", "EL1", "EL2", "EL3", "EL4"];
const EL_ORDER: Record<ExposureLevel, number> = {
  EL0: 0,
  EL1: 1,
  EL2: 2,
  EL3: 3,
  EL4: 4,
};

interface DataFlowGeneralTabProps {
  connection: DFDConnection;
  onChange: (updates: Partial<DFDConnection>) => void;
  crossesTrustBoundary: boolean;
  defaultExposureLevel?: ExposureLevel;
  refinementCandidates?: RefinementCandidate[];
}

const SectionLabel: React.FC<{ label: string }> = ({ label }) => (
  <Box sx={{ pt: 1 }}>
    <Typography
      variant="overline"
      sx={{ color: "text.disabled", fontSize: "0.65rem", letterSpacing: 1.5 }}
    >
      {label}
    </Typography>
    <Divider sx={{ mt: 0.5, mb: 2 }} />
  </Box>
);

function groupBy<T, K extends string | number | symbol>(
  arr: T[],
  fn: (item: T) => K,
): Record<K, T[]> {
  return arr.reduce(
    (acc, item) => {
      const key = fn(item);
      (acc[key] ??= []).push(item);
      return acc;
    },
    {} as Record<K, T[]>,
  );
}

const DataFlowGeneralTab: React.FC<DataFlowGeneralTabProps> = ({
  connection,
  onChange,
  crossesTrustBoundary,
  defaultExposureLevel,
  refinementCandidates,
}) => {
  const { t } = useTranslation();
  const form = useConnectionForm<DataFlowProperties>(connection, onChange);
  const { props } = form;
  // FF-1: data minimisation is a question where data leaves the system — a
  // flow from or to an external entity (needs the DFD tab's model).
  const flowContext = useElementVisibilityContext({ id: connection.id, type: "DataFlow", properties: props as Record<string, unknown> });
  const reachesExternal = [flowContext?.endpoints?.from, flowContext?.endpoints?.to].some((e) => e?.type === "ExternalEntity");
  // Physical coupling (B2): only a sensor / actuator ↔ external entity flow,
  // or one that already is physical (so it can be changed back).
  const isPhysicalCoupling = props.medium === "physical";
  const showMediumField =
    isPhysicalCoupling ||
    canBePhysicalCoupling(flowContext?.endpoints?.from?.type, flowContext?.endpoints?.to?.type);

  const PROTOCOL_LIST: Protocol[] = Object.keys(PROTOCOL_META) as Protocol[];
  const PROTOCOL_GROUPS = groupBy(PROTOCOL_LIST, (p) => PROTOCOL_META[p].group);

  // ── Cascade: protocol driver ─────────────────────────────────────────────
  const handleProtocolChange = (value: string) => {
    if (!value) {
      // Clear driver + all driven fields
      onChange({
        properties: {
          ...props,
          protocol: undefined,
          ...buildClearPatch<DataFlowProperties>(
            DATAFLOW_PROTOCOL_DRIVEN_FIELDS,
          ),
        } as DataFlowProperties,
      });
      return;
    }
    const protocolKey = value as NonNullable<DataFlowProperties["protocol"]>;
    const defaults = DATAFLOW_PROTOCOL_DEFAULTS[protocolKey] ?? {};
    // Clear driven fields first so new protocol defaults always take effect
    // (applyCascadeDefaults only sets undefined fields)
    const cleared = {
      ...props,
      ...buildClearPatch<DataFlowProperties>(DATAFLOW_PROTOCOL_DRIVEN_FIELDS),
      // exposureLevel is normally derived from Trust-Boundary/location context,
      // not the protocol — but the concept stops applying entirely once there
      // is no transport medium left at all (in_process_call, human_input).
      ...(NO_TRANSPORT_MEDIUM_PROTOCOLS.has(protocolKey)
        ? buildClearPatch<DataFlowProperties>([
            "exposureLevel",
            "exposureLevelSource",
            "exposureLevelRationale",
          ])
        : {}),
    };
    const cascaded = applyCascadeDefaults<DataFlowProperties>(
      cleared,
      defaults,
    );
    onChange({
      properties: {
        ...props,
        protocol: protocolKey,
        ...cascaded,
      } as DataFlowProperties,
    });
  };

  // ── Derived warning states ───────────────────────────────────────────────

  const rationaleError =
    !!props.excludeFromThreatGen &&
    !props.excludeFromThreatGenRationale?.trim();

  const isCurrentlyOverride = !!(
    defaultExposureLevel &&
    props.exposureLevel &&
    EL_ORDER[props.exposureLevel] < EL_ORDER[defaultExposureLevel]
  );

  const encryptionInTransit = props.encryptionInTransit ?? "";

  // Derive electrical signal context from selected protocol
  const selectedMeta = props.protocol
    ? PROTOCOL_META[props.protocol]
    : undefined;
  const isElectrical = selectedMeta?.group === "electrical";
  // in_process_call + human_input share the "no transport medium" rationale
  // (see Protocol type doc: "no network transport ... same reasoning as
  // human_input") — routing, redundancy, exposure level, encryption and
  // endpoint authentication are all inapplicable for both.
  const hasNoTransportMedium = props.protocol
    ? NO_TRANSPORT_MEDIUM_PROTOCOLS.has(props.protocol)
    : false;

  // Physical locations that require physical access to the medium
  const PHYSICAL_ACCESS_LOCATIONS = new Set([
    "on_chip",
    "on_board",
    "in_enclosure",
    "field_cable",
  ]);
  const requiresPhysicalAccess = props.location
    ? PHYSICAL_ACCESS_LOCATIONS.has(props.location)
    : isElectrical && !hasNoTransportMedium; // no-medium protocols have no physical medium at all

  // Standard EL mapping per location — rationale only needed when deviating
  const LOCATION_EL_STANDARD: Partial<Record<string, ExposureLevel[]>> = {
    on_chip: ["EL0"],
    in_process: ["EL0"],
    on_board: ["EL0", "EL1"],
    in_enclosure: ["EL1"],
    field_cable: ["EL1", "EL2"],
    local_network: ["EL2"],
    enterprise_network: ["EL3"],
    wireless_local: ["EL3"],
    internet: ["EL4"],
  };
  const showLocationRationale =
    !!props.location &&
    (props.exposureLevelSource === "manual" ||
      (!!props.exposureLevel &&
        props.location !== "custom" &&
        !(LOCATION_EL_STANDARD[props.location] ?? []).includes(
          props.exposureLevel,
        )));

  // Unencrypted network/fieldbus flow crossing a trust boundary
  const showEncryptionWarning =
    !isElectrical &&
    !hasNoTransportMedium &&
    crossesTrustBoundary &&
    (encryptionInTransit === "" || encryptionInTransit === "none");

  // Physical access risk when crossing a trust boundary
  const showPhysicalAccessWarning =
    requiresPhysicalAccess && crossesTrustBoundary;

  // cryptoStandard: only meaningful when cryptography is actually configured
  const showCryptoStandard =
    (props.encryptionInTransit != null &&
      props.encryptionInTransit !== "none") ||
    props.integrityProtection === "hmac" ||
    props.integrityProtection === "signature";

  // Safety function helpers
  const safetyFunction = props.safetyFunction;
  const isSafetyRelevant =
    safetyFunction !== undefined && safetyFunction !== "none";
  const safetyRationaleRequired = safetyFunction === "custom";
  const safetyRationaleError =
    safetyRationaleRequired && !props.safetyRationale?.trim();

  const protocolLabel = isElectrical
    ? t("tabs.dfd.element_description.dataflow.fields.protocol.label_signal", {
        defaultValue: "Signal Type",
      })
    : t("tabs.dfd.element_description.dataflow.fields.protocol.label", {
        defaultValue: "Protocol",
      });

  // Documentation: also the whole form of a physical coupling (below).
  const documentationSection = (
    <>
      {/* ── Documentation ───────────────────────── */}
      <SectionLabel
        label={t("tabs.dfd.element_description.sections.documentation", {
          defaultValue: "Documentation",
        })}
      />

      <TextField
        fullWidth
        size="small"
        multiline
        rows={2}
        label={t("tabs.dfd.element_description.dataflow.fields.notes.label", {
          defaultValue: "Notes",
        })}
        value={form.localNotes}
        onChange={(e) => form.setLocalNotes(e.target.value)}
        onBlur={form.commitNotes}
      />

      <SecurityControlOwnershipDisplay
        records={(props as any).securityControlOwnership ?? []}
      />

      <Box>
        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
          {t("tabs.dfd.element_description.dataflow.fields.description.label", {
            defaultValue: "Description",
          })}
        </Typography>
        <RichTextEditor
          label={t(
            "tabs.dfd.element_description.dataflow.fields.description.label",
            { defaultValue: "Description" },
          )}
          value={form.localDescription}
          onChange={form.setLocalDescription}
          onBlur={form.commitDescription}
        />
      </Box>
    </>
  );

  // A physical coupling (sensor / actuator ↔ the world) carries no message:
  // protocol, cryptography, routing and the other cyber fields do not apply.
  if (isPhysicalCoupling) {
    return (
      <Stack spacing={2}>
        <SectionLabel
          label={t("tabs.dfd.element_description.dataflow.physicalCoupling.section")}
        />
        <PhysicalCouplingFields props={props} onPropertyChange={form.handlePropertyChange} />
        {documentationSection}
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      {/* Trust Boundary Warning */}
      {crossesTrustBoundary && (
        <Alert severity="warning" icon={<WarningIcon />}>
          <Typography variant="body2" fontWeight="bold">
            {t(
              "tabs.dfd.element_description.dataflow.trust_boundary_warning.title",
              { defaultValue: "This data flow crosses a Trust Boundary!" },
            )}
          </Typography>
          <Typography variant="caption">
            {t(
              "tabs.dfd.element_description.dataflow.trust_boundary_warning.hint",
              {
                defaultValue:
                  "Apply extra scrutiny to all STRIDE threats for this flow.",
              },
            )}
          </Typography>
        </Alert>
      )}

      {/* ── Context ─────────────────────────────── */}
      <SectionLabel
        label={t("tabs.dfd.element_description.sections.context", {
          defaultValue: "Context",
        })}
      />

      {showMediumField && (
        <PhysicalCouplingFields props={props} onPropertyChange={form.handlePropertyChange} />
      )}

      <Grid container rowSpacing={2} columnSpacing={2}>
        {/* Protocol */}
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth size="small">
            <InputLabel>{protocolLabel}</InputLabel>
            <Select
              value={props.protocol ?? ""}
              onChange={(e) => handleProtocolChange(e.target.value)}
              label={protocolLabel}
            >
              {/* empty */}
              <MenuItem value="">
                <em>
                  {t("common.not_specified", { defaultValue: "Not specified" })}
                </em>
              </MenuItem>

              {/* GROUPED PROTOCOLS */}
              {Object.entries(PROTOCOL_GROUPS).map(([group, protocols]) => [
                <MenuItem
                  key={`group-${group}`}
                  disabled
                  sx={{ opacity: 0.6, fontSize: "0.75rem" }}
                >
                  —{" "}
                  {t(
                    `tabs.dfd.element_description.dataflow.fields.protocol_groups.${group}`,
                    { defaultValue: group },
                  )}{" "}
                  —
                </MenuItem>,

                protocols.map((p) => (
                  <MenuItem key={p} value={p}>
                    {t(
                      `tabs.dfd.element_description.dataflow.fields.protocol.options.${p}`,
                      { defaultValue: p.toUpperCase() },
                    )}
                  </MenuItem>
                )),
              ])}
            </Select>
          </FormControl>
        </Grid>

        {/* Message Type */}
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth size="small">
            <InputLabel>
              {t(
                "tabs.dfd.element_description.dataflow.fields.messageType.label",
                { defaultValue: "Message Type" },
              )}
            </InputLabel>
            <Select
              value={props.messageType ?? ""}
              onChange={(e) =>
                form.handlePropertyChange(
                  "messageType",
                  e.target.value || undefined,
                )
              }
              label={t(
                "tabs.dfd.element_description.dataflow.fields.messageType.label",
                { defaultValue: "Message Type" },
              )}
            >
              <MenuItem value="">
                <em>
                  {t("common.not_specified", { defaultValue: "Not specified" })}
                </em>
              </MenuItem>
              {MESSAGE_TYPE_OPTIONS.map((opt) => (
                <MenuItem key={opt} value={opt}>
                  {t(
                    `tabs.dfd.element_description.dataflow.fields.messageType.options.${opt}`,
                    { defaultValue: opt },
                  )}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>

        {/* Data Classification */}
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth size="small">
            <InputLabel>
              {t(
                "tabs.dfd.element_description.dataflow.fields.dataClassification.label",
                { defaultValue: "Data Classification" },
              )}
            </InputLabel>
            <Select
              value={props.dataClassification ?? ""}
              onChange={(e) =>
                form.handlePropertyChange(
                  "dataClassification",
                  e.target.value || undefined,
                )
              }
              label={t(
                "tabs.dfd.element_description.dataflow.fields.dataClassification.label",
                { defaultValue: "Data Classification" },
              )}
            >
              <MenuItem value="">
                <em>
                  {t("common.not_specified", { defaultValue: "Not specified" })}
                </em>
              </MenuItem>
              {(["public", "internal", "confidential", "secret"] as const).map(
                (opt) => (
                  <MenuItem key={opt} value={opt}>
                    <Tooltip
                      title={t(
                        `tabs.dfd.element_description.dataflow.fields.dataClassification.tooltips.${opt}`,
                        { defaultValue: "" },
                      )}
                      placement="right"
                      arrow
                    >
                      <span style={{ width: "100%", display: "block" }}>
                        {t(
                          `tabs.dfd.element_description.dataflow.fields.dataClassification.options.${opt}`,
                          { defaultValue: opt },
                        )}
                      </span>
                    </Tooltip>
                  </MenuItem>
                ),
              )}
            </Select>
          </FormControl>
        </Grid>

        {/* Data Type Notes — only when messageType=custom */}
        {props.messageType === "custom" && (
          <Grid item xs={12}>
            <BufferedTextField
              fullWidth
              size="small"
              label={t(
                "tabs.dfd.element_description.dataflow.fields.dataTypeNotes.label",
                { defaultValue: "Data Type Notes" },
              )}
              value={props.dataTypeNotes ?? ""}
              onCommit={(v) => form.handlePropertyChange("dataTypeNotes", v)}
              placeholder={t(
                "tabs.dfd.element_description.dataflow.fields.dataTypeNotes.placeholder",
                {
                  defaultValue:
                    "e.g. Proprietary telemetry frame, mixed sensor + status",
                },
              )}
            />
          </Grid>
        )}

        {/* Frequency */}
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth size="small">
            <InputLabel>
              {t(
                "tabs.dfd.element_description.dataflow.fields.frequency.label",
                { defaultValue: "Frequency" },
              )}
            </InputLabel>
            <Select
              value={props.frequency ?? ""}
              onChange={(e) =>
                form.handlePropertyChange("frequency", e.target.value)
              }
              label={t(
                "tabs.dfd.element_description.dataflow.fields.frequency.label",
                { defaultValue: "Frequency" },
              )}
            >
              <MenuItem value="">
                <em>
                  {t("common.not_specified", { defaultValue: "Not specified" })}
                </em>
              </MenuItem>
              {(
                [
                  "continuous",
                  "periodic",
                  "ondemand",
                  "batch",
                  "event_based",
                ] as const
              ).map((opt) => (
                <MenuItem key={opt} value={opt}>
                  <Tooltip
                    title={t(
                      `tabs.dfd.element_description.dataflow.fields.frequency.tooltips.${opt}`,
                      { defaultValue: "" },
                    )}
                    placement="right"
                    arrow
                  >
                    <span style={{ width: "100%", display: "block" }}>
                      {t(
                        `tabs.dfd.element_description.dataflow.fields.frequency.options.${opt}`,
                        { defaultValue: opt },
                      )}
                    </span>
                  </Tooltip>
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>

        {/* Physical Medium / Routing — location is the cause, EL is the effect.
            Not applicable when there is no transport medium at all (in_process_call,
            human_input) — see hasNoTransportMedium. */}
        {!hasNoTransportMedium && (
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth size="small">
              <InputLabel>
                {t(
                  "tabs.dfd.element_description.dataflow.fields.location.label",
                  { defaultValue: "Physical Medium / Routing" },
                )}
              </InputLabel>
              <Select
                value={props.location ?? ""}
                onChange={(e) =>
                  form.handlePropertyChange("location", e.target.value)
                }
                label={t(
                  "tabs.dfd.element_description.dataflow.fields.location.label",
                  { defaultValue: "Physical Medium / Routing" },
                )}
              >
                <MenuItem value="">
                  <em>
                    {t("common.not_specified", {
                      defaultValue: "Not specified",
                    })}
                  </em>
                </MenuItem>
                {(
                  [
                    "on_chip",
                    "in_process",
                    "on_board",
                    "in_enclosure",
                    "field_cable",
                    "local_network",
                    "enterprise_network",
                    "wireless_local",
                    "internet",
                    "custom",
                  ] as const
                ).map((opt) => (
                  <MenuItem key={opt} value={opt}>
                    {t(
                      `tabs.dfd.element_description.dataflow.fields.location.options.${opt}`,
                      { defaultValue: opt },
                    )}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        )}

        {!hasNoTransportMedium && showLocationRationale && (
          <Grid item xs={12}>
            <BufferedTextField
              fullWidth
              size="small"
              label={t(
                "tabs.dfd.element_description.dataflow.fields.locationRationale.label",
                { defaultValue: "Location Rationale" },
              )}
              value={props.locationRationale ?? ""}
              onCommit={(v) =>
                form.handlePropertyChange("locationRationale", v)
              }
              placeholder={t(
                "tabs.dfd.element_description.dataflow.fields.locationRationale.placeholder",
                {
                  defaultValue:
                    "e.g. Cable runs through public corridor → EL2 not EL1",
                },
              )}
              helperText={t(
                "tabs.dfd.element_description.dataflow.fields.locationRationale.helper",
                {
                  defaultValue:
                    "Required when location and exposure level deviate from standard mapping",
                },
              )}
            />
          </Grid>
        )}

        {/* Redundancy — availability context, drives DoS impact assessment.
            Not applicable when there is no transport medium at all — there is no
            channel to fail over on (in_process_call, human_input). */}
        {!hasNoTransportMedium && (
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth size="small">
              <InputLabel>
                {t(
                  "tabs.dfd.element_description.dataflow.fields.redundancy.label",
                  { defaultValue: "Redundancy / Fallback" },
                )}
              </InputLabel>
              <Select
                value={props.redundancy ?? ""}
                onChange={(e) =>
                  form.handlePropertyChange("redundancy", e.target.value)
                }
                label={t(
                  "tabs.dfd.element_description.dataflow.fields.redundancy.label",
                  { defaultValue: "Redundancy / Fallback" },
                )}
              >
                <MenuItem value="">
                  <em>
                    {t("common.not_specified", {
                      defaultValue: "Not specified",
                    })}
                  </em>
                </MenuItem>
                {(["none", "failover", "degraded", "buffered"] as const).map(
                  (opt) => (
                    <MenuItem key={opt} value={opt}>
                      {t(
                        `tabs.dfd.element_description.dataflow.fields.redundancy.options.${opt}`,
                        { defaultValue: opt },
                      )}
                    </MenuItem>
                  ),
                )}
              </Select>
            </FormControl>
          </Grid>
        )}

        {hasNoTransportMedium && (
          <Grid item xs={12}>
            <Alert severity="info" sx={{ py: 0.5 }}>
              <Typography variant="caption">
                {t(
                  "tabs.dfd.element_description.dataflow.fields.noTransportMedium.context_hint",
                  {
                    defaultValue:
                      "No transport medium for this protocol — routing and redundancy do not apply.",
                  },
                )}
              </Typography>
            </Alert>
          </Grid>
        )}
      </Grid>

      {/* ── Security Controls ────────────────────── */}
      <SectionLabel
        label={t("tabs.dfd.element_description.sections.security_controls", {
          defaultValue: "Security Controls",
        })}
      />

      {/* Electrical / no-medium info: logical controls not applicable */}
      {(isElectrical || hasNoTransportMedium) && (
        <Alert severity="info" sx={{ py: 0.5 }}>
          <Typography variant="caption">
            {isElectrical
              ? t(
                  "tabs.dfd.element_description.dataflow.fields.electrical.not_applicable_hint",
                  {
                    defaultValue:
                      "Hardwired signal — encryption and endpoint authentication are not applicable. " +
                      "Physical access to the wiring is the primary attack vector.",
                  },
                )
              : t(
                  "tabs.dfd.element_description.dataflow.fields.noTransportMedium.not_applicable_hint",
                  {
                    defaultValue:
                      "No transport medium — exposure level, encryption and endpoint authentication " +
                      "do not apply. Protection against unauthorized use lives on the target process.",
                  },
                )}
          </Typography>
        </Alert>
      )}

      {/* ── Logical Controls ── */}
      {!isElectrical && !hasNoTransportMedium && (
        <>
          <Typography
            variant="caption"
            sx={{
              color: "text.secondary",
              fontWeight: 600,
              letterSpacing: 0.5,
            }}
          >
            {t(
              "tabs.dfd.element_description.dataflow.sections.logical_controls",
              { defaultValue: "Logical" },
            )}
          </Typography>
          <Grid container rowSpacing={2} columnSpacing={2}>
            {/* Exposure Level */} {/* Exposure Level */}
            <Grid item xs={12} sm={6}>
              <Stack spacing={1}>
                <FormControl fullWidth size="small">
                  <InputLabel>
                    {t("tabs.dfd.element_description.exposure_level.label", {
                      defaultValue: "Exposure Level",
                    })}
                  </InputLabel>
                  <Select
                    value={props.exposureLevel ?? ""}
                    sx={{
                      ...(isCurrentlyOverride && {
                        "& .MuiOutlinedInput-notchedOutline": {
                          borderColor: "#d32f2f !important",
                        },
                      }),
                    }}
                    onChange={(e) => {
                      const selected = e.target.value as ExposureLevel;
                      const isOverride =
                        defaultExposureLevel &&
                        selected &&
                        EL_ORDER[selected] < EL_ORDER[defaultExposureLevel];
                      onChange({
                        properties: {
                          ...connection.properties,
                          exposureLevel: selected || undefined,
                          exposureLevelSource: isOverride
                            ? "manual"
                            : undefined,
                        },
                      });
                    }}
                    label={t(
                      "tabs.dfd.element_description.exposure_level.label",
                      {
                        defaultValue: "Exposure Level",
                      },
                    )}
                    renderValue={(value) => {
                      if (!value) return "";
                      const isDefault =
                        defaultExposureLevel && value === defaultExposureLevel;
                      const isBelowTB =
                        defaultExposureLevel &&
                        EL_ORDER[value as ExposureLevel] <
                          EL_ORDER[defaultExposureLevel];
                      return (
                        <Stack
                          direction="row"
                          alignItems="center"
                          spacing={0.5}
                        >
                          <span
                            style={{ color: isBelowTB ? "#d32f2f" : "inherit" }}
                          >
                            {t(
                              EXPOSURE_LEVEL_LABEL_KEYS[value as ExposureLevel],
                            )}
                          </span>
                          {isDefault && (
                            <Chip
                              label="default"
                              size="small"
                              variant="outlined"
                              sx={{
                                fontSize: "0.65rem",
                                height: 16,
                                pointerEvents: "none",
                              }}
                            />
                          )}
                        </Stack>
                      );
                    }}
                  >
                    <MenuItem value="">
                      <em>
                        {t("common.not_specified", {
                          defaultValue: "Not specified",
                        })}
                      </em>
                    </MenuItem>
                    {EXPOSURE_LEVELS.map((el) => {
                      const isBelowTB =
                        defaultExposureLevel &&
                        EL_ORDER[el] < EL_ORDER[defaultExposureLevel];
                      const baseTooltip = t(
                        EXPOSURE_LEVEL_DESCRIPTION_KEYS[el],
                        {
                          defaultValue: "",
                        },
                      );
                      const overrideHint = t(
                        "tabs.dfd.element_description.exposure_level.below_tb_hint",
                        {
                          defaultValue:
                            "Below Trust Boundary EL — override requires rationale",
                        },
                      );
                      return (
                        <MenuItem
                          key={el}
                          value={el}
                          sx={{ color: isBelowTB ? "error.main" : "inherit" }}
                        >
                          <Tooltip
                            title={
                              isBelowTB
                                ? `${baseTooltip} — ${overrideHint}`
                                : baseTooltip
                            }
                            placement="right"
                            arrow
                          >
                            <span style={{ width: "100%", display: "block" }}>
                              <Stack
                                direction="row"
                                alignItems="center"
                                spacing={0.5}
                              >
                                <span>{t(EXPOSURE_LEVEL_LABEL_KEYS[el])}</span>
                                {defaultExposureLevel &&
                                  el === defaultExposureLevel && (
                                    <Chip
                                      label="default"
                                      size="small"
                                      variant="outlined"
                                      sx={{
                                        fontSize: "0.65rem",
                                        height: 16,
                                        pointerEvents: "none",
                                      }}
                                    />
                                  )}
                              </Stack>
                            </span>
                          </Tooltip>
                        </MenuItem>
                      );
                    })}
                  </Select>
                </FormControl>
                {isCurrentlyOverride && (
                  <BufferedTextField
                    fullWidth
                    size="small"
                    multiline
                    rows={2}
                    label={t(
                      "tabs.dfd.element_description.exposure_level.rationale_label",
                      { defaultValue: "Override Rationale" },
                    )}
                    value={props.exposureLevelRationale ?? ""}
                    onCommit={(v) =>
                      form.handlePropertyChange("exposureLevelRationale", v)
                    }
                    placeholder={t(
                      "tabs.dfd.element_description.exposure_level.rationale_placeholder",
                      {
                        defaultValue:
                          "Why does this differ from the Trust Boundary EL?",
                      },
                    )}
                  />
                )}
              </Stack>
            </Grid>
            {/* Encryption in Transit */}
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small" error={showEncryptionWarning}>
                <InputLabel>
                  {t(
                    "tabs.dfd.element_description.dataflow.fields.encryptionInTransit.label",
                    { defaultValue: "Encryption in Transit" },
                  )}
                </InputLabel>
                <Select
                  value={encryptionInTransit}
                  onChange={(e) =>
                    form.handlePropertyChange(
                      "encryptionInTransit",
                      e.target.value,
                    )
                  }
                  label={t(
                    "tabs.dfd.element_description.dataflow.fields.encryptionInTransit.label",
                    { defaultValue: "Encryption in Transit" },
                  )}
                >
                  <MenuItem value="">
                    <em>
                      {t("common.not_specified", {
                        defaultValue: "Not specified",
                      })}
                    </em>
                  </MenuItem>
                  {(["none", "tls", "mtls", "vpn", "ssh", "application", "custom"] as const).map(
                    (opt) => (
                      <MenuItem key={opt} value={opt}>
                        {t(
                          `tabs.dfd.element_description.dataflow.fields.encryptionInTransit.options.${opt}`,
                          { defaultValue: opt.toUpperCase() },
                        )}
                      </MenuItem>
                    ),
                  )}
                </Select>
              </FormControl>
              {showEncryptionWarning && (
                <Typography
                  variant="caption"
                  color="error"
                  sx={{ mt: 0.5, display: "block" }}
                >
                  {t(
                    "tabs.dfd.element_description.dataflow.fields.encryptionInTransit.warning",
                    {
                      defaultValue:
                        "Unencrypted flow crosses trust boundary → Information Disclosure risk",
                    },
                  )}
                </Typography>
              )}
            </Grid>
            {/* Endpoint Authentication */}
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small">
                <InputLabel>
                  {t(
                    "tabs.dfd.element_description.dataflow.fields.endpointAuthentication.label",
                    { defaultValue: "Authentication of Endpoints" },
                  )}
                </InputLabel>
                <Select
                  value={props.endpointAuthentication ?? ""}
                  onChange={(e) =>
                    form.handlePropertyChange(
                      "endpointAuthentication",
                      e.target.value,
                    )
                  }
                  label={t(
                    "tabs.dfd.element_description.dataflow.fields.endpointAuthentication.label",
                    { defaultValue: "Authentication of Endpoints" },
                  )}
                >
                  <MenuItem value="">
                    <em>
                      {t("common.not_specified", {
                        defaultValue: "Not specified",
                      })}
                    </em>
                  </MenuItem>

                  {ENDPOINT_AUTHENTICATION_OPTIONS.map((opt) => (
                    <MenuItem key={opt} value={opt}>
                      {t(
                        `tabs.dfd.element_description.dataflow.fields.endpointAuthentication.options.${opt}`,
                        { defaultValue: opt },
                      )}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            {/* Access mode (FF-1): read-only flows rule out tampering by write commands */}
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small" data-testid="dataflow-access-mode">
                <InputLabel>
                  {t("tabs.dfd.element_description.dataflow.fields.accessMode.label", { defaultValue: "Access Mode" })}
                </InputLabel>
                <Select
                  value={props.accessMode ?? ""}
                  onChange={(e) => form.handlePropertyChange("accessMode", e.target.value || undefined)}
                  label={t("tabs.dfd.element_description.dataflow.fields.accessMode.label", { defaultValue: "Access Mode" })}
                >
                  <MenuItem value="">
                    <em>{t("common.not_specified", { defaultValue: "Not specified" })}</em>
                  </MenuItem>
                  {ACCESS_MODE_OPTIONS.map((opt) => (
                    <MenuItem key={opt} value={opt}>
                      {t(`tabs.dfd.element_description.dataflow.fields.accessMode.options.${opt}`, { defaultValue: opt })}
                    </MenuItem>
                  ))}
                </Select>
                <FormHelperText>
                  {t("tabs.dfd.element_description.dataflow.fields.accessMode.help", {
                    defaultValue: "Read / write: the receiver accepts write commands — tampering threats for field protocols. Read only rules them out.",
                  })}
                </FormHelperText>
              </FormControl>
            </Grid>
            {/* Data minimisation (FF-1): only where data leaves the system */}
            {reachesExternal && (
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth size="small" data-testid="dataflow-data-minimization">
                  <InputLabel>
                    {t("tabs.dfd.element_description.dataflow.fields.dataMinimization.label", { defaultValue: "Data Minimisation" })}
                  </InputLabel>
                  <Select
                    value={props.dataMinimization ?? ""}
                    onChange={(e) => form.handlePropertyChange("dataMinimization", e.target.value || undefined)}
                    label={t("tabs.dfd.element_description.dataflow.fields.dataMinimization.label", { defaultValue: "Data Minimisation" })}
                  >
                    <MenuItem value="">
                      <em>{t("common.not_specified", { defaultValue: "Not specified" })}</em>
                    </MenuItem>
                    {DATA_MINIMIZATION_OPTIONS.map((opt) => (
                      <MenuItem key={opt} value={opt}>
                        {t(`tabs.dfd.element_description.dataflow.fields.dataMinimization.options.${opt}`, { defaultValue: opt })}
                      </MenuItem>
                    ))}
                  </Select>
                  <FormHelperText>
                    {t("tabs.dfd.element_description.dataflow.fields.dataMinimization.help", {
                      defaultValue: "Only the data the receiver needs leaves the system (CRA Annex I (2)(g), GDPR data minimisation).",
                    })}
                  </FormHelperText>
                </FormControl>
              </Grid>
            )}
            {/* Integrity Protection */}
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small">
                <InputLabel>
                  {t(
                    "tabs.dfd.element_description.dataflow.fields.integrityProtection.label",
                    { defaultValue: "Integrity Protection" },
                  )}
                </InputLabel>
                <Select
                  value={props.integrityProtection ?? ""}
                  onChange={(e) =>
                    form.handlePropertyChange(
                      "integrityProtection",
                      e.target.value,
                    )
                  }
                  label={t(
                    "tabs.dfd.element_description.dataflow.fields.integrityProtection.label",
                    { defaultValue: "Integrity Protection" },
                  )}
                >
                  <MenuItem value="">
                    <em>
                      {t("common.not_specified", {
                        defaultValue: "Not specified",
                      })}
                    </em>
                  </MenuItem>
                  {INTEGRITY_PROTECTION_OPTIONS.map((opt) => (
                    <MenuItem key={opt} value={opt}>
                      {t(
                        `tabs.dfd.element_description.dataflow.fields.integrityProtection.options.${opt}`,
                        { defaultValue: opt },
                      )}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </>
      )}

      {/* ── Physical Controls ── */}
      {requiresPhysicalAccess && (
        <>
          <Typography
            variant="caption"
            sx={{
              color: "text.secondary",
              fontWeight: 600,
              letterSpacing: 0.5,
              pt: 1,
            }}
          >
            {t(
              "tabs.dfd.element_description.dataflow.sections.physical_controls",
              { defaultValue: "Physical" },
            )}
          </Typography>

          {showPhysicalAccessWarning && (
            <Alert severity="warning" sx={{ py: 0.5 }}>
              <Typography variant="caption">
                {t(
                  "tabs.dfd.element_description.dataflow.fields.electrical.physical_boundary_warning",
                  {
                    defaultValue:
                      "This flow crosses a Trust Boundary via a physical path — cable tap or " +
                      "plug-pull is the primary attack vector. Consider path protection below.",
                  },
                )}
              </Typography>
            </Alert>
          )}

          <Grid container rowSpacing={2} columnSpacing={2}>
            {/* Physical Path Protection — multi-select since schema 13 (MS-1): e.g. a duct and a tamper seal */}
            <MultiSelectField
              label={t("tabs.dfd.element_description.dataflow.fields.physicalPathProtection.label", { defaultValue: "Physical Path Protection" })}
              options={PHYSICAL_PATH_PROTECTION_OPTIONS}
              value={props.physicalPathProtection}
              onChange={(next) => form.handlePropertyChange("physicalPathProtection", next)}
              optionLabel={(opt) => t(`tabs.dfd.element_description.dataflow.fields.physicalPathProtection.options.${opt}`, { defaultValue: opt })}
              testId="dataflow-physical-path-protection"
            />
          </Grid>
        </>
      )}

      {/* ── Safety ────────────────────────────────── */}
      <SectionLabel
        label={t("tabs.dfd.element_description.sections.safety", {
          defaultValue: "Safety",
        })}
      />

      <Grid container rowSpacing={2} columnSpacing={2}>
        {/* Safety Function */}
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth size="small">
            <InputLabel>
              {t(
                "tabs.dfd.element_description.dataflow.fields.safetyFunction.label",
                { defaultValue: "Safety Function (EN 50742)" },
              )}
            </InputLabel>
            <Select
              value={safetyFunction ?? ""}
              onChange={(e) =>
                form.handlePropertyChange(
                  "safetyFunction",
                  e.target.value || undefined,
                )
              }
              label={t(
                "tabs.dfd.element_description.dataflow.fields.safetyFunction.label",
                { defaultValue: "Safety Function (EN 50742)" },
              )}
            >
              <MenuItem value="">
                <em>
                  {t("common.not_specified", { defaultValue: "Not specified" })}
                </em>
              </MenuItem>
              {(
                [
                  "none",
                  "emergency_stop",
                  "safety_gate",
                  "pressure_relief",
                  "limit_switch",
                  "fire_gas",
                  "motor_protection",
                  "custom",
                ] as const
              ).map((opt) => (
                <MenuItem key={opt} value={opt}>
                  {t(
                    `tabs.dfd.element_description.dataflow.fields.safetyFunction.options.${opt}`,
                    { defaultValue: opt },
                  )}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>

        {props.crossesSafetyBoundary && (
          <Grid item xs={12}>
            <Alert severity="warning" sx={{ py: 0.5 }}>
              <Typography variant="caption">
                {t(
                  "tabs.dfd.element_description.dataflow.fields.crossesSafetyBoundary.hint",
                  {
                    defaultValue:
                      "This flow crosses a safety boundary (one side safety-relevant, other not). Extra scrutiny required for Tampering and Information Disclosure.",
                  },
                )}
              </Typography>
            </Alert>
          </Grid>
        )}

        {isSafetyRelevant && (
          <Grid item xs={12}>
            <BufferedTextField
              fullWidth
              size="small"
              multiline
              rows={2}
              required={safetyRationaleRequired}
              error={safetyRationaleError}
              label={t(
                "tabs.dfd.element_description.dataflow.fields.safetyRationale.label",
                { defaultValue: "Safety Rationale" },
              )}
              value={props.safetyRationale ?? ""}
              onCommit={(v) => form.handlePropertyChange("safetyRationale", v)}
              placeholder={t(
                "tabs.dfd.element_description.dataflow.fields.safetyRationale.placeholder",
                {
                  defaultValue:
                    "e.g. Carries sensor data used by emergency stop logic",
                },
              )}
              helperText={
                safetyRationaleError
                  ? t(
                      "tabs.dfd.element_description.dataflow.fields.safetyRationale.error",
                      {
                        defaultValue:
                          "Rationale required for custom safety function",
                      },
                    )
                  : t(
                      "tabs.dfd.element_description.dataflow.fields.safetyRationale.helper",
                      {
                        defaultValue:
                          "Used in EN 50742 / MVO 2027 documentation",
                      },
                    )
              }
            />
          </Grid>
        )}

        {/* Exclude from Threat Gen */}
        <Grid item xs={12}>
          <FormControlLabel
            control={
              <Checkbox
                checked={props.excludeFromThreatGen || false}
                onChange={(e) =>
                  form.handlePropertyChange(
                    "excludeFromThreatGen",
                    e.target.checked,
                  )
                }
              />
            }
            label={t(
              "tabs.dfd.element_description.dataflow.fields.excludeFromThreatGen.label",
              { defaultValue: "Exclude from automated threat generation" },
            )}
          />
        </Grid>

        {props.excludeFromThreatGen && (
          <Grid item xs={12}>
            <BufferedTextField
              fullWidth
              size="small"
              multiline
              rows={2}
              error={rationaleError}
              label={t(
                "tabs.dfd.element_description.dataflow.fields.excludeFromThreatGenRationale.label",
                {
                  defaultValue: "Exclusion Rationale",
                },
              )}
              value={props.excludeFromThreatGenRationale ?? ""}
              onCommit={(v) =>
                form.handlePropertyChange("excludeFromThreatGenRationale", v)
              }
              placeholder={t(
                "tabs.dfd.element_description.dataflow.fields.excludeFromThreatGenRationale.placeholder",
                {
                  defaultValue:
                    "e.g. Internal sensor polling within trusted safety domain, no external access path exists",
                },
              )}
              helperText={
                rationaleError
                  ? t(
                      "tabs.dfd.element_description.dataflow.fields.excludeFromThreatGenRationale.error",
                      {
                        defaultValue:
                          "Rationale required — needed for IEC 62443-4-1 audit trail",
                      },
                    )
                  : t(
                      "tabs.dfd.element_description.dataflow.fields.excludeFromThreatGenRationale.helper",
                      {
                        defaultValue: "Required for IEC 62443-4-1 traceability",
                      },
                    )
              }
            />
          </Grid>
        )}
      </Grid>

      {/* ── Leveling (leveled DFDs only, §6.4) ─── */}
      {refinementCandidates && (
        <>
          <SectionLabel
            label={t("tabs.dfd.element_description.sections.leveling", {
              defaultValue: "Leveling",
            })}
          />
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <FormControl fullWidth size="small">
                <InputLabel id={`refines-${connection.id}`}>
                  {t(
                    "tabs.dfd.element_description.dataflow.fields.refines.label",
                    { defaultValue: "Refines" },
                  )}
                </InputLabel>
                <Select
                  labelId={`refines-${connection.id}`}
                  data-testid="dataflow-refines"
                  value={props.refines ?? ""}
                  label={t(
                    "tabs.dfd.element_description.dataflow.fields.refines.label",
                    { defaultValue: "Refines" },
                  )}
                  onChange={(e) =>
                    form.handlePropertyChange(
                      "refines",
                      e.target.value === "" ? undefined : e.target.value,
                    )
                  }
                >
                  <MenuItem value="">
                    <em>
                      {t(
                        "tabs.dfd.element_description.dataflow.fields.refines.none",
                        { defaultValue: "— none —" },
                      )}
                    </em>
                  </MenuItem>
                  {refinementCandidates
                    .filter((c) => c.tfId !== connection.id)
                    .map((c) => (
                      <MenuItem key={c.tfId} value={c.tfId}>
                        {c.label}
                      </MenuItem>
                    ))}
                  {props.refines &&
                    !refinementCandidates.some(
                      (c) => c.tfId === props.refines,
                    ) && (
                      <MenuItem value={props.refines}>{props.refines}</MenuItem>
                    )}
                </Select>
              </FormControl>
              <Typography variant="caption" color="text.secondary">
                {t(
                  "tabs.dfd.element_description.dataflow.fields.refines.helper",
                  {
                    defaultValue:
                      "A further channel of a parent-level flow. Both keep their own threats; a valid refinement balances the parent flow.",
                  },
                )}
              </Typography>
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Checkbox
                    data-testid="dataflow-abstract"
                    checked={props.abstract === true}
                    onChange={(e) =>
                      form.handlePropertyChange(
                        "abstract",
                        e.target.checked ? true : undefined,
                      )
                    }
                  />
                }
                label={t(
                  "tabs.dfd.element_description.dataflow.fields.abstract.label",
                  {
                    defaultValue:
                      "Abstract (umbrella flow, no threats of its own)",
                  },
                )}
              />
              <Typography variant="caption" color="text.secondary" display="block">
                {t(
                  "tabs.dfd.element_description.dataflow.fields.abstract.helper",
                  {
                    defaultValue:
                      "Takes effect once at least one flow validly refines it; until then the flow keeps its threats.",
                  },
                )}
              </Typography>
            </Grid>
          </Grid>
        </>
      )}

      {documentationSection}
    </Stack>
  );
}

// ==================== MAIN COMPONENT ====================

export const DataFlowDescriptionForm = React.memo<DataFlowFormProps>(
  ({
    connection,
    onChange,
    crossesTrustBoundary = false,
    availableAssets = [],
    onCreateAsset,
    defaultExposureLevel,
    refinementCandidates,
  }) => {
    const { t } = useTranslation();

    const props =
      (connection.properties as DataFlowProperties | undefined) ?? {};

    // Semantic coverage instead of naive field counting
    const coverage = computeDataFlowCoverage(props, {
      crossesTrustBoundary,
    });

    const fieldTranslationKeys: Partial<
      Record<keyof DataFlowProperties, string>
    > = {
      exposureLevel: "tabs.dfd.element_description.exposure_level.label",
    };

    // Translate field keys for tooltip display
    const incompleteFields = coverage.incompleteFields.map((field) => {
      const translationKey =
        fieldTranslationKeys[field] ??
        `tabs.dfd.element_description.dataflow.fields.${String(field)}.label`;

      return t(translationKey, {
        defaultValue: String(field),
      });
    });

    return (
      <ConnectionFormShell
        connection={connection}
        onChange={onChange}
        availableAssets={availableAssets}
        onCreateAsset={onCreateAsset}
        incompleteFields={incompleteFields}
        generalTab={
          <DataFlowGeneralTab
            connection={connection}
            onChange={onChange}
            crossesTrustBoundary={crossesTrustBoundary}
            defaultExposureLevel={defaultExposureLevel}
            refinementCandidates={refinementCandidates}
          />
        }
      />
    );
  },
  (prev, next) =>
    prev.connection === next.connection &&
    prev.availableAssets === next.availableAssets &&
    prev.crossesTrustBoundary === next.crossesTrustBoundary &&
    prev.defaultExposureLevel === next.defaultExposureLevel &&
    prev.refinementCandidates === next.refinementCandidates,
);

export default DataFlowDescriptionForm;
