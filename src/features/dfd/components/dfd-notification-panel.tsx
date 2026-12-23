// ==================== DFD NOTIFICATIONS PANEL ====================
// Unified notification panel for the DFD Tab.
// Replaces DFDValidationPanel and DFDControlGapPanel.
//
// Message types (in display order):
//   error    — structural validation errors (red)
//   warning  — structural validation warnings (yellow)
//   info     — notes without action pressure (leveled DFDs, §7; blue),
//              hidden until their chip or the "Notes" filter is chosen
//              (like the asset notification panel)
//   security — control gap suggestions from Risk Tab mitigations (orange)
//
// Future extension points:
//   drift    — SecurityDrift conflicts (Phase 3)
//   staleness — expired verifications (Phase 3)

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { meetsExpected, readControlValue } from "shared/utils/control-value-semantics";
import {
  Paper,
  Stack,
  Box,
  Typography,
  Chip,
  Collapse,
  IconButton,
  Tooltip,
  Button,
  Select,
  MenuItem,
  FormControl,
} from "@mui/material";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import SecurityIcon from "@mui/icons-material/Security";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckIcon from "@mui/icons-material/Check";
import FilterListIcon from "@mui/icons-material/FilterList";

import type { ValidationResult } from "../services/dfd-validator";
import { ValidationMessages } from "../services/validators/validator-utils";
import type { ControlInstance } from "shared/models/control-instance";
import type { SecurityDrift } from "app/hooks/use-security-drift";
import type {
  DFDElement,
  DFDConnection,
  ValidationFinding,
} from "../models/dfd-types";
import { translateFinding } from "../utils/translate-finding";
import type { FindingOwner, FindingOwnerOf } from "../utils/finding-ownership";
import { getLocalizedMitigation } from "features/threats/services/threat-catalog-service";


// ==================== RESIZE CONSTANTS ====================

const MIN_PANEL_HEIGHT = 80;
const DEFAULT_PANEL_HEIGHT = 150;
const HEADER_HEIGHT = 44;

// ==================== NOTIFICATION TYPES ====================

type NotificationType =
  | "error"
  | "warning"
  | "info"
  | "planned"
  | "security"
  | "drift"
  | "conflict";

interface BaseNotification {
  key: string;
  type: NotificationType;
}

interface ValidationNotification extends BaseNotification {
  type: "error" | "warning" | "info";
  finding: ValidationFinding;
  displayId?: string;
  elementId?: string;
}

/**
 * One row per unmet SHOULD (closed-loop review CL-2, decision 1):
 *   planned   every mitigation behind it is only planned → information
 *   security  marked done, the DFD does not show it → warning
 *   conflict  marked done, the DFD holds another value → error
 * All three offer Apply.
 */
interface SecurityNotification extends BaseNotification {
  type: "planned" | "security" | "conflict";
  /** Stable DFD element or connection ID — used for onApply */
  elementId: string;
  /** True when elementId refers to a DFDConnection, false for DFDElement */
  isConnection: boolean;
  elementDisplayId: string;
  elementName: string;
  property: string;
  currentValue: unknown;
  expectedValue: unknown;
  inferenceConfidence: "deterministic" | "heuristic";
  coversMitigationIds: string[];
  coversRiskIds: string[];
  /** conflict only */
  conflictDetail?: SecurityDrift["conflictDetail"];
}

/** Applied, then reverted — a warning whatever the status. */
interface DriftNotification extends BaseNotification {
  type: "drift" | "conflict";
  elementId: string;
  /** For Apply (restore the value): the record is a flow, and what it covers. */
  isConnection?: boolean;
  coversMitigationIds?: string[];
  coversRiskIds?: string[];
  /** Every mitigation behind it only planned → no Apply (CL-6). */
  planned?: boolean;
  elementDisplayId: string;
  elementName: string;
  property: string;
  currentValue: unknown;
  expectedValue: unknown;
  recordedValue: unknown;
  /** Only present on conflict */
  conflictDetail?: SecurityDrift["conflictDetail"];
}

type Notification =
  | ValidationNotification
  | SecurityNotification
  | DriftNotification;

// ==================== VALUE HELPERS ====================

function formatValue(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (value === false) return "false";
  if (value === true) return "true";
  return String(value);
}

// ==================== VALIDATION MESSAGE TRANSLATION ====================
// Resolution logic lives in utils/translate-finding.ts — shared with any
// other consumer of ValidationFinding[] (e.g. the General/Overview tab
// summary in workspace-layout.tsx). This hook just wires it to the
// component-local `t` from react-i18next.

function useValidationTranslation() {
  const { t } = useTranslation();

  const translateMessage = (finding: ValidationFinding): string =>
    translateFinding(t, finding);

  return { translateMessage };
}

// ==================== NOTIFICATION BUILDER ====================

function buildNotifications(
  validation: ValidationResult | null | undefined,
  controlInstances: ControlInstance[],
  securityDrifts: SecurityDrift[],
  elements: DFDElement[],
  connections: DFDConnection[],
): Notification[] {
  const notifications: Notification[] = [];

  // errors/warnings are ValidationFinding[] — displayId and elementId come
  // straight from the validator, no displayId→id lookup needed anymore.
  (validation?.errors ?? []).forEach((f, idx) => {
    notifications.push({
      key: `error:${idx}:${f.key}:${f.displayId ?? ""}`,
      type: "error",
      finding: f,
      displayId: f.displayId,
      elementId: f.elementId,
    });
  });

  (validation?.warnings ?? []).forEach((f, idx) => {
    notifications.push({
      key: `warning:${idx}:${f.key}:${f.displayId ?? ""}`,
      type: "warning",
      finding: f,
      displayId: f.displayId,
      elementId: f.elementId,
    });
  });

  (validation?.infos ?? []).forEach((f, idx) => {
    notifications.push({
      key: `info:${idx}:${f.key}:${f.displayId ?? ""}`,
      type: "info",
      finding: f,
      displayId: f.displayId,
      elementId: f.elementId,
    });
  });

  // Elements and flows without a description keep the DFD from complete
  // (dfd-completeness.ts). The phase tooltip named them, the panel did not
  // (0.21 examples, 2026-12-23): one info each, a click selects it.
  const undescribed = (r: { description?: string }) => !r.description || r.description.trim().length === 0;
  for (const r of [...elements.map((e) => ({ r: e, type: e.type as string })), ...connections.map((c) => ({ r: c, type: "DataFlow" }))]) {
    if (!undescribed(r.r)) continue;
    const displayId = r.r.displayId ?? r.r.name ?? r.r.id;
    notifications.push({
      key: `info:no-description:${r.r.id}`,
      type: "info",
      finding: {
        key: ValidationMessages.ELEMENT_NO_DESCRIPTION,
        displayId,
        elementId: r.r.id,
        params: { elementType: r.type, name: r.r.name ?? displayId },
      },
      displayId,
      elementId: r.r.id,
    });
  }

  if (controlInstances.length > 0) {
    const elementById = new Map(elements.map((e) => [e.id, e]));
    const connectionById = new Map(connections.map((c) => [c.id, c]));
    const driftByKey = new Map(securityDrifts.map((d) => [d.instanceKey, d]));

    for (const instance of controlInstances) {
      const element = elementById.get(instance.elementId);
      const connection = connectionById.get(instance.elementId);
      if (!element && !connection) continue;

      const isConnection = !element;
      const target = element ?? connection!;
      const currentValue = readControlValue(
        target.properties as Record<string, unknown> | undefined,
        instance.property,
      );

      // Skip already satisfied (shared value semantics, closed-loop review CL-1)
      if (meetsExpected(instance.property, currentValue, instance.expectedValue)) {
        continue;
      }

      // One row per instance (CL-2): drift, else planned / conflict / missing.
      const drift = driftByKey.get(instance.instanceKey);
      if (drift?.status === "drift") {
        notifications.push({
          key: `drift:${instance.instanceKey}`,
          type: "drift",
          elementId: instance.elementId,
          elementDisplayId: target.displayId,
          elementName: target.name,
          property: instance.property,
          currentValue,
          expectedValue: instance.expectedValue,
          recordedValue: drift.recordedValue,
          isConnection: !element,
          coversMitigationIds: instance.coversMitigationIds,
          coversRiskIds: instance.coversRiskIds,
          planned: instance.planned,
        });
        continue;
      }

      const conflict = drift?.status === "conflict";
      notifications.push({
        key: instance.instanceKey,
        type: instance.planned ? "planned" : conflict ? "conflict" : "security",
        elementId: instance.elementId,
        isConnection,
        elementDisplayId: target.displayId,
        elementName: target.name,
        property: instance.property,
        currentValue,
        expectedValue: instance.expectedValue,
        inferenceConfidence: instance.inferenceConfidence,
        coversMitigationIds: instance.coversMitigationIds,
        coversRiskIds: instance.coversRiskIds,
        ...(conflict && !instance.planned ? { conflictDetail: drift?.conflictDetail } : {}),
      });
    }
  }

  return notifications;
}

// ==================== PROPS ====================

export interface DFDNotificationsPanelProps {
  validation?: ValidationResult | null;
  controlInstances?: ControlInstance[];
  securityDrifts?: SecurityDrift[];
  elements?: DFDElement[];
  connections?: DFDConnection[];
  /**
   * Called when analyst clicks Apply on a security gap row.
   * DFD Tab handler routes to editor.updateElementDescription or
   * editor.updateConnectionDescription based on isConnection.
   * Omit to render panel read-only (no Apply buttons shown).
   */
  onApply?: (
    elementId: string,
    property: string,
    value: unknown,
    isConnection: boolean,
    mitigationId?: string,
    riskId?: string,
  ) => void;
  onSelectCell?: (cellId: string) => void;
  /**
   * Owner of a finding on an imported component's cell (multi-project TARA
   * phase 4a): the row shows the owner's chip, and a property suggestion
   * there offers no Apply — the cell is read-only here.
   */
  ownerOf?: FindingOwnerOf;
}

/** "Component SD1" — fixed in that component's TARA, not here. */
const OwnerChip: React.FC<{ owner: FindingOwner }> = ({ owner }) => (
  <Tooltip title={owner.tooltip} placement="top">
    <Chip
      label={owner.label}
      size="small"
      variant="outlined"
      data-testid="finding-owner"
      sx={{ height: 20, fontSize: "0.72rem", flexShrink: 0, borderStyle: "dashed" }}
    />
  </Tooltip>
);

// ==================== COMPONENT ====================

type FilterType = "all" | "error" | "warning" | "info" | "security" | "planned";

export const DFDNotificationsPanel: React.FC<DFDNotificationsPanelProps> = ({
  validation,
  controlInstances = [],
  securityDrifts = [],
  elements = [],
  connections = [],
  onApply,
  onSelectCell,
  ownerOf,
}) => {
  const { t } = useTranslation();
  const { translateMessage } = useValidationTranslation();
  const [expanded, setExpanded] = useState(true);
  const [activeFilter, setActiveFilter] = useState<FilterType>("all");
  const [panelHeight, setPanelHeight] = useState(DEFAULT_PANEL_HEIGHT);
  const [isResizing, setIsResizing] = useState(false);
  const isResizingRef = useRef<boolean>(false);
  const startYRef = useRef<number>(0);
  const startHeightRef = useRef<number>(0);
  const resizeHandleRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = useCallback((e: PointerEvent) => {
    if (!isResizingRef.current) return;
    e.preventDefault();
    // Panel grows upward — dragging up increases height
    const deltaY = startYRef.current - e.clientY;
    const newHeight = Math.max(
      MIN_PANEL_HEIGHT,
      Math.min(500, startHeightRef.current + deltaY),
    );
    setPanelHeight(newHeight);
  }, []);

  const handlePointerUp = useCallback(
    (e: PointerEvent) => {
      if (!isResizingRef.current) return;
      isResizingRef.current = false;
      setIsResizing(false);
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      if (resizeHandleRef.current?.hasPointerCapture(e.pointerId)) {
        resizeHandleRef.current.releasePointerCapture(e.pointerId);
      }
    },
    [handlePointerMove],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      startYRef.current = e.clientY;
      startHeightRef.current = panelHeight;
      isResizingRef.current = true;
      setIsResizing(true);
      resizeHandleRef.current?.setPointerCapture(e.pointerId);
      document.addEventListener("pointermove", handlePointerMove, {
        passive: false,
      });
      document.addEventListener("pointerup", handlePointerUp);
      document.body.style.cursor = "row-resize";
      document.body.style.userSelect = "none";
    },
    [panelHeight, handlePointerMove, handlePointerUp],
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [handlePointerMove, handlePointerUp]);

  const notifications = useMemo(
    () =>
      buildNotifications(
        validation,
        controlInstances,
        securityDrifts,
        elements,
        connections,
      ),
    [validation, controlInstances, securityDrifts, elements, connections],
  );

  const filteredNotifications = useMemo(() => {
    // Validation notes (infos) stay out of "all" — behind their chip. Planned
    // controls are listed (not counted as warnings): "all" left out 40 planned
    // measures of SmokeDetector (0.21 examples, user 2026-12-23).
    if (activeFilter === "all")
      return notifications.filter((n) => n.type !== "info");
    if (activeFilter === "error")
      return notifications.filter(
        (n) => n.type === "error" || n.type === "conflict",
      );
    if (activeFilter === "warning")
      return notifications.filter(
        (n) => n.type === "warning" || n.type === "drift",
      );
    // Notes are the validation's infos only — 40 planned measures buried a
    // real note (user 2026-12-23); planned has its own chip and "Apply".
    if (activeFilter === "info")
      return notifications.filter((n) => n.type === "info");
    if (activeFilter === "planned")
      return notifications.filter((n) => n.type === "planned");
    if (activeFilter === "security")
      return notifications.filter(
        // "Apply" lists what can be applied — a planned measure has no Apply.
        (n) => n.type === "security" || n.type === "conflict",
      );
    return notifications;
  }, [notifications, activeFilter]);

  if (notifications.length === 0) return null;

  const errorCount = notifications.filter((n) => n.type === "error").length;
  const warningCount = notifications.filter((n) => n.type === "warning").length;
  const infoCount = notifications.filter((n) => n.type === "info").length;
  const plannedCount = notifications.filter((n) => n.type === "planned").length;
  const securityCount = notifications.filter(
    (n) => n.type === "security",
  ).length;
  const driftCount = notifications.filter((n) => n.type === "drift").length;
  const conflictCount = notifications.filter(
    (n) => n.type === "conflict",
  ).length;

  const borderColor =
    errorCount > 0 || conflictCount > 0
      ? "error.main"
      : securityCount > 0 || driftCount > 0
        ? "warning.main"
        : warningCount > 0
          ? "warning.light"
          : "info.light";

  return (
    <Paper
      elevation={2}
      sx={{
        borderRadius: 0,
        borderTop: "2px solid",
        borderColor,
        height: expanded ? panelHeight : "auto",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        userSelect: isResizing ? "none" : "auto",
      }}
    >
      {/* Resize Handle — drag upward to increase panel height */}
      <Box
        ref={resizeHandleRef}
        onPointerDown={handlePointerDown}
        sx={{
          height: 8,
          flexShrink: 0,
          cursor: "row-resize",
          touchAction: "none",
          backgroundColor: isResizing ? "primary.light" : "grey.200",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: isResizing ? "none" : "background-color 0.2s",
          "&:hover": { backgroundColor: "primary.light" },
          "&:active": { backgroundColor: "primary.main" },
        }}
      >
        <Box
          sx={{
            width: 40,
            height: 4,
            borderRadius: 2,
            backgroundColor: isResizing ? "primary.contrastText" : "grey.400",
          }}
        />
      </Box>
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 1.5,
          py: 0.6,
          bgcolor: "background.paper",
          cursor: "pointer",
          userSelect: "none",
          flexShrink: 0,
          borderBottom: expanded ? "1px solid" : "none",
          borderColor: "divider",
        }}
        onClick={() => setExpanded((v) => !v)}
      >
        <Typography variant="body2" fontWeight={600} sx={{ flexGrow: 1 }}>
          {t("tabs.dfd.notifications.title", {
            count: notifications.length - infoCount,
            defaultValue: "{{count}} notification(s)",
          })}
        </Typography>

        <Stack direction="row" spacing={0.5}>
          {errorCount > 0 && (
            <Chip
              icon={
                <ErrorOutlineIcon sx={{ fontSize: "0.95rem !important" }} />
              }
              label={errorCount}
              size="small"
              color="error"
              variant="filled"
              sx={{ height: 22, fontSize: "0.82rem" }}
            />
          )}
          {warningCount > 0 && (
            <Chip
              icon={
                <WarningAmberIcon sx={{ fontSize: "0.95rem !important" }} />
              }
              label={warningCount}
              size="small"
              color="warning"
              variant="filled"
              sx={{ height: 22, fontSize: "0.82rem" }}
            />
          )}
          {infoCount > 0 && (
            <Chip
              data-testid="dfd-notification-info-toggle"
              icon={
                <InfoOutlinedIcon sx={{ fontSize: "0.95rem !important" }} />
              }
              label={infoCount}
              size="small"
              color="info"
              variant={activeFilter === "info" ? "filled" : "outlined"}
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(true);
                setActiveFilter((f) => (f === "info" ? "all" : "info"));
              }}
              sx={{ height: 22, fontSize: "0.82rem" }}
            />
          )}
          {securityCount > 0 && (
            <Chip
              icon={<SecurityIcon sx={{ fontSize: "0.95rem !important" }} />}
              label={securityCount}
              size="small"
              color="warning"
              variant="outlined"
              sx={{ height: 22, fontSize: "0.82rem" }}
            />
          )}
          {plannedCount > 0 && (
            <Chip
              data-testid="dfd-notification-planned-toggle"
              icon={<SecurityIcon sx={{ fontSize: "0.95rem !important" }} />}
              label={t("tabs.dfd.notifications.plannedCount", {
                count: plannedCount,
                defaultValue: "{{count}} planned",
              })}
              size="small"
              color="info"
              variant={activeFilter === "planned" ? "filled" : "outlined"}
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(true);
                setActiveFilter((f) => (f === "planned" ? "all" : "planned"));
              }}
              sx={{ height: 22, fontSize: "0.82rem" }}
            />
          )}
          {driftCount > 0 && (
            <Chip
              label={t("tabs.dfd.notifications.driftCount", {
                defaultValue: "{{n}} drift",
                n: driftCount,
              })}
              size="small"
              color="warning"
              variant="filled"
              sx={{ height: 22, fontSize: "0.82rem" }}
            />
          )}
          {conflictCount > 0 && (
            <Chip
              label={t("tabs.dfd.notifications.conflictCount", {
                defaultValue: "{{n}} conflict",
                n: conflictCount,
              })}
              size="small"
              color="error"
              variant="filled"
              sx={{ height: 22, fontSize: "0.82rem" }}
            />
          )}
        </Stack>

        {/* Filter dropdown — stop click so header collapse doesn't trigger */}
        <FormControl
          size="small"
          variant="standard"
          onClick={(e) => e.stopPropagation()}
          sx={{ minWidth: 100 }}
        >
          <Select
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as FilterType)}
            disableUnderline
            startAdornment={
              <FilterListIcon
                sx={{ fontSize: 16, mr: 0.5, color: "text.secondary" }}
              />
            }
            sx={{ fontSize: "0.82rem", "& .MuiSelect-select": { py: 0 } }}
          >
            <MenuItem value="all" sx={{ fontSize: "0.85rem" }}>
              {t("tabs.dfd.notifications.filter.all", { defaultValue: "All" })}{" "}
              ({notifications.length - infoCount})
            </MenuItem>
            {errorCount + conflictCount > 0 && (
              <MenuItem value="error" sx={{ fontSize: "0.85rem" }}>
                {t("tabs.dfd.notifications.filter.errors", {
                  defaultValue: "Errors",
                })}{" "}
                ({errorCount + conflictCount})
              </MenuItem>
            )}
            {warningCount + driftCount > 0 && (
              <MenuItem value="warning" sx={{ fontSize: "0.85rem" }}>
                {t("tabs.dfd.notifications.filter.warnings", {
                  defaultValue: "Warnings",
                })}{" "}
                ({warningCount + driftCount})
              </MenuItem>
            )}
            {infoCount > 0 && (
              <MenuItem value="info" sx={{ fontSize: "0.85rem" }}>
                {t("tabs.dfd.notifications.filter.infos", {
                  defaultValue: "Notes",
                })}{" "}
                ({infoCount})
              </MenuItem>
            )}
            {/* Apply stays in the list while the model has controls, also at 0
                (user 2026-12-23: it vanished with only planned ones). */}
            {securityCount + conflictCount + plannedCount > 0 && (
              <MenuItem value="security" sx={{ fontSize: "0.85rem" }}>
                {t("tabs.dfd.notifications.filter.apply", {
                  defaultValue: "Apply",
                })}{" "}
                ({securityCount + conflictCount})
              </MenuItem>
            )}
            {/* The planned chip's filter: without its entry the select showed an empty text. */}
            {plannedCount > 0 && (
              <MenuItem value="planned" sx={{ fontSize: "0.85rem" }}>
                {t("tabs.dfd.notifications.filter.planned", {
                  defaultValue: "Planned",
                })}{" "}
                ({plannedCount})
              </MenuItem>
            )}
          </Select>
        </FormControl>

        <IconButton size="small" sx={{ p: 0, ml: 0.5 }}>
          {expanded ? (
            <ExpandMoreIcon fontSize="medium" />
          ) : (
            <ExpandLessIcon fontSize="medium" />
          )}
        </IconButton>
      </Box>

      {/* Notification list */}
      <Collapse in={expanded}>
        <Stack
          spacing={0}
          sx={{ overflow: "auto", maxHeight: panelHeight - HEADER_HEIGHT - 8 }}
        >
          {filteredNotifications.map((n) =>
            n.type === "error" || n.type === "warning" || n.type === "info" ? (
              <ValidationRow
                key={n.key}
                notification={n as ValidationNotification}
                translateMessage={translateMessage}
                onSelectCell={onSelectCell}
                owner={
                  (n as ValidationNotification).elementId
                    ? ownerOf?.((n as ValidationNotification).elementId!, (n as ValidationNotification).finding.key)
                    : undefined
                }
              />
            ) : n.type === "drift" ? (
              <DriftRow
                key={n.key}
                notification={n as DriftNotification}
                onApply={ownerOf?.((n as DriftNotification).elementId) ? undefined : onApply}
                onSelectCell={onSelectCell}
                owner={ownerOf?.((n as DriftNotification).elementId)}
              />
            ) : (
              <SecurityRow
                key={n.key}
                notification={n as SecurityNotification}
                onApply={ownerOf?.((n as SecurityNotification).elementId) ? undefined : onApply}
                onSelectCell={onSelectCell}
                owner={ownerOf?.((n as SecurityNotification).elementId)}
              />
            ),
          )}
        </Stack>
      </Collapse>
    </Paper>
  );
};

// ==================== VALIDATION ROW ====================

interface ValidationRowProps {
  notification: ValidationNotification;
  translateMessage: (finding: ValidationFinding) => string;
  onSelectCell?: (cellId: string) => void;
  owner?: FindingOwner;
}

const ValidationRow: React.FC<ValidationRowProps> = ({
  notification,
  translateMessage,
  onSelectCell,
  owner,
}) => (
  <Box
    onClick={() =>
      notification.elementId && onSelectCell?.(notification.elementId)
    }
    sx={{
      display: "flex",
      alignItems: "center",
      gap: 1,
      px: 1.5,
      py: 0.35,
      borderBottom: "1px solid",
      borderColor: "divider",
      "&:last-child": { borderBottom: "none" },
      bgcolor:
        notification.type === "error"
          ? "error.50"
          : notification.type === "info"
            ? "info.50"
            : "warning.50",
      flexWrap: "nowrap",
      minWidth: 0,
      cursor: notification.elementId ? "pointer" : "default",
      "&:hover": notification.elementId ? { filter: "brightness(0.96)" } : {},
    }}
  >
    {notification.type === "error" ? (
      <ErrorOutlineIcon
        sx={{ fontSize: 18, color: "error.main", flexShrink: 0 }}
      />
    ) : notification.type === "info" ? (
      <InfoOutlinedIcon
        sx={{ fontSize: 18, color: "info.main", flexShrink: 0 }}
      />
    ) : (
      <WarningAmberIcon
        sx={{ fontSize: 18, color: "warning.dark", flexShrink: 0 }}
      />
    )}

    {/* displayId-Chip — nur bei LP-Meldungen im |KEY|displayId|detail Format */}
    {notification.displayId && (
      <Chip
        label={notification.displayId}
        size="small"
        variant="outlined"
        color={
          notification.type === "error"
            ? "error"
            : notification.type === "info"
              ? "info"
              : "warning"
        }
        sx={{ height: 20, fontSize: "0.78rem", flexShrink: 0 }}
      />
    )}

    <Typography
      variant="caption"
      sx={{ color: "text.primary", minWidth: 0 }}
      noWrap
    >
      {translateMessage(notification.finding)}
    </Typography>
    {owner && <OwnerChip owner={owner} />}
  </Box>
);

// ==================== SECURITY ROW ====================

interface SecurityRowProps {
  notification: SecurityNotification;
  onApply?: DFDNotificationsPanelProps["onApply"];
  onSelectCell?: (cellId: string) => void;
  /** An imported component's cell: no Apply (read-only here), the owner's chip instead. */
  owner?: FindingOwner;
}

const SecurityRow: React.FC<SecurityRowProps> = ({
  notification,
  onApply,
  onSelectCell,
  owner,
}) => {
  const { t } = useTranslation();

  const mitigationLabel = useMemo(() => {
    const firstId = notification.coversMitigationIds[0];
    return firstId ? getLocalizedMitigation(firstId) : "";
  }, [notification.coversMitigationIds]);

  const additionalCount = notification.coversMitigationIds.length - 1;
  const planned = notification.type === "planned";
  const conflict = notification.type === "conflict";
  const kindTooltip = planned
    ? t("tabs.dfd.notifications.plannedTooltip", {
        defaultValue:
          "Planned mitigation (open / in progress) — not yet in the DFD. Apply is offered once the mitigation is implemented.",
      })
    : conflict
      ? notification.conflictDetail?.isManualOverride
        ? t("tabs.dfd.notifications.conflict.doneOther", {
            defaultValue: "Mitigation marked implemented, but the DFD holds another value",
          })
        : t("tabs.dfd.notifications.conflict.staleRecord", {
            defaultValue: "Applied value no longer matches current requirement",
          })
      : t("tabs.dfd.notifications.doneMissing", {
          defaultValue: "Mitigation marked implemented, but the DFD does not show it",
        });

  const handleApply = (e: React.MouseEvent) => {
    e.stopPropagation();
    onApply?.(
      notification.elementId,
      notification.property,
      notification.expectedValue,
      notification.isConnection,
      notification.coversMitigationIds[0],
      notification.coversRiskIds[0],
    );
  };

  return (
    <Box
      onClick={() =>
        notification.elementId && onSelectCell?.(notification.elementId)
      }
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: 1.5,
        py: 0.35,
        borderBottom: "1px solid",
        borderColor: "divider",
        "&:last-child": { borderBottom: "none" },
        bgcolor: planned ? "grey.50" : conflict ? "error.50" : "warning.50",
        flexWrap: "nowrap",
        minWidth: 0,
        cursor: notification.elementId ? "pointer" : "default",
        "&:hover": notification.elementId ? { filter: "brightness(0.96)" } : {},
      }}
    >
      <Tooltip title={kindTooltip} placement="top">
        {conflict ? (
          <ErrorOutlineIcon sx={{ fontSize: 18, color: "error.main", flexShrink: 0 }} />
        ) : (
          <SecurityIcon
            sx={{ fontSize: 18, color: planned ? "info.main" : "warning.dark", flexShrink: 0 }}
          />
        )}
      </Tooltip>
      {planned && (
        <Chip
          label={t("tabs.dfd.notifications.planned", { defaultValue: "planned" })}
          size="small"
          color="info"
          variant="outlined"
          sx={{ height: 20, fontSize: "0.72rem", flexShrink: 0 }}
        />
      )}

      <Chip
        label={notification.elementDisplayId}
        size="small"
        variant="outlined"
        sx={{ height: 20, fontSize: "0.78rem", flexShrink: 0 }}
      />
      <Typography
        variant="caption"
        noWrap
        title={notification.elementName}
        sx={{
          color: "text.secondary",
          flexShrink: 0,
          maxWidth: 240,
        }}
      >
        {notification.elementName}
      </Typography>

      {/* Property: current → expected */}
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}
      >
        <Typography
          variant="caption"
          sx={{
            color: "text.disabled",
            fontFamily: "monospace",
            fontSize: "0.78rem",
          }}
        >
          {notification.property}
        </Typography>
        <Typography variant="caption" sx={{ color: "error.main" }}>
          {formatValue(notification.currentValue)}
        </Typography>
        <ArrowForwardIcon sx={{ fontSize: 12, color: "text.disabled" }} />
        <Typography
          variant="caption"
          fontWeight={600}
          sx={{ color: "success.dark" }}
        >
          {formatValue(notification.expectedValue)}
        </Typography>
      </Box>

      {/* Heuristic badge */}
      {notification.inferenceConfidence === "heuristic" && (
        <Tooltip
          title={t("tabs.dfd.notifications.heuristic", {
            defaultValue: "Heuristic mapping — confirm before applying",
          })}
          placement="top"
        >
          <Chip
            label="~"
            size="small"
            variant="outlined"
            sx={{
              height: 22,
              fontSize: "0.72rem",
              flexShrink: 0,
              cursor: "help",
            }}
          />
        </Tooltip>
      )}

      {/* Source mitigation */}
      <Tooltip
        title={
          additionalCount > 0
            ? t("tabs.dfd.notifications.moreMitigations", {
                defaultValue: "{{label}} +{{extra}} more",
                label: mitigationLabel,
                extra: additionalCount,
              })
            : mitigationLabel
        }
        placement="top"
      >
        <Typography
          variant="caption"
          noWrap
          sx={{
            color: "text.disabled",
            fontStyle: "italic",
            flexGrow: 1,
            minWidth: 0,
          }}
        >
          {mitigationLabel}
          {additionalCount > 0 && ` +${additionalCount}`}
        </Typography>
      </Tooltip>

      {owner && <OwnerChip owner={owner} />}

      {/* Apply button — only when onApply is provided, and never for a planned
          mitigation: the DFD describes the system as it is, a value applied
          before the control exists would claim it (user 2026-10-30). */}
      {onApply && !planned && (
        <Tooltip
          title={t("tabs.dfd.notifications.applyTooltip", {
            defaultValue: "Apply suggestion to model",
          })}
          placement="top"
        >
          <Button
            size="small"
            variant="outlined"
            color="success"
            startIcon={<CheckIcon sx={{ fontSize: "0.95rem !important" }} />}
            onClick={handleApply}
            sx={{
              height: 22,
              minWidth: 0,
              px: 0.75,
              fontSize: "0.78rem",
              flexShrink: 0,
              lineHeight: 1,
            }}
          >
            {t("tabs.dfd.notifications.applyLabel", { defaultValue: "Apply" })}
          </Button>
        </Tooltip>
      )}
    </Box>
  );
};

export default DFDNotificationsPanel;

// ==================== DRIFT ROW ====================

interface DriftRowProps {
  notification: DriftNotification;
  onApply?: DFDNotificationsPanelProps["onApply"];
  /** Select the element in the diagram (opens its properties), as the other rows do. */
  onSelectCell?: (cellId: string) => void;
  /** An imported component's cell: no Apply (read-only here), the owner's chip instead. */
  owner?: FindingOwner;
}

const DriftRow: React.FC<DriftRowProps> = ({ notification, onApply, onSelectCell, owner }) => {
  const { t } = useTranslation();
  // Restore the value after it was reverted — only for a mitigation that
  // counts as done; a planned one offers no Apply (CL-6, user 2026-10-30).
  const canApply = !!onApply && !notification.planned;
  const handleApply = (e: React.MouseEvent) => {
    e.stopPropagation();
    onApply?.(
      notification.elementId,
      notification.property,
      notification.expectedValue,
      !!notification.isConnection,
      notification.coversMitigationIds?.[0],
      notification.coversRiskIds?.[0],
    );
  };
  const isConflict = notification.type === "conflict";

  const detail = notification.conflictDetail;
  const tooltipText = isConflict
    ? detail?.isManualOverride
      ? t("tabs.dfd.notifications.conflict.manualOverride", {
          defaultValue: "Property set manually but differs from Risk decision",
        })
      : t("tabs.dfd.notifications.conflict.staleRecord", {
          defaultValue: "Applied value no longer matches current requirement",
        })
    : t("tabs.dfd.notifications.drift.reverted", {
        property: notification.property,
        defaultValue: "Property was reverted after Apply",
      });

  return (
    <Box
      onClick={() => notification.elementId && onSelectCell?.(notification.elementId)}
      data-testid="dfd-drift-row"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: 1.5,
        py: 0.35,
        borderBottom: "1px solid",
        borderColor: "divider",
        "&:last-child": { borderBottom: "none" },
        bgcolor: isConflict ? "error.50" : "warning.50",
        flexWrap: "nowrap",
        minWidth: 0,
        cursor: notification.elementId ? "pointer" : "default",
        "&:hover": notification.elementId ? { filter: "brightness(0.96)" } : {},
      }}
    >
      {isConflict ? (
        <ErrorOutlineIcon
          sx={{ fontSize: 18, color: "error.main", flexShrink: 0 }}
        />
      ) : (
        <WarningAmberIcon
          sx={{ fontSize: 18, color: "warning.dark", flexShrink: 0 }}
        />
      )}

      <Chip
        label={notification.elementDisplayId}
        size="small"
        variant="outlined"
        color={isConflict ? "error" : "warning"}
        sx={{ height: 20, fontSize: "0.78rem", flexShrink: 0 }}
      />

      <Typography
        variant="caption"
        noWrap
        sx={{ color: "text.secondary", flexShrink: 0, maxWidth: 100 }}
      >
        {notification.elementName}
      </Typography>

      {/* property: IS → SHOULD */}
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}
      >
        <Typography
          variant="caption"
          sx={{
            color: "text.disabled",
            fontFamily: "monospace",
            fontSize: "0.78rem",
          }}
        >
          {notification.property}
        </Typography>
        <Typography
          variant="caption"
          sx={{ color: isConflict ? "error.main" : "warning.dark" }}
        >
          {String(notification.currentValue ?? "—")}
        </Typography>
        <ArrowForwardIcon sx={{ fontSize: 12, color: "text.disabled" }} />
        <Typography
          variant="caption"
          fontWeight={600}
          sx={{ color: "success.dark" }}
        >
          {String(notification.expectedValue)}
        </Typography>
      </Box>

      {/* Status label with tooltip */}
      <Tooltip title={tooltipText} placement="top">
        <Chip
          label={
            isConflict
              ? t("tabs.dfd.notifications.conflict.label", {
                  defaultValue: "Conflict",
                })
              : t("tabs.dfd.notifications.drift.label", {
                  defaultValue: "Drift",
                })
          }
          size="small"
          color={isConflict ? "error" : "warning"}
          variant="outlined"
          sx={{
            height: 22,
            fontSize: "0.72rem",
            flexShrink: 0,
            cursor: "help",
          }}
        />
      </Tooltip>

      {/* When applied info */}
      {detail?.setAt && (
        <Typography
          variant="caption"
          sx={{
            color: "text.disabled",
            fontStyle: "italic",
            flexGrow: 1,
            textAlign: "right",
          }}
        >
          {t("tabs.dfd.notifications.drift.applied", {
            date: new Date(detail.setAt).toLocaleDateString(),
            defaultValue: "Applied {{date}}",
          })}
        </Typography>
      )}

      {owner && <OwnerChip owner={owner} />}
      {canApply && (
        <Tooltip
          title={t("tabs.dfd.notifications.applyTooltip", { defaultValue: "Apply suggestion to model" })}
          placement="top"
        >
          <Button
            size="small"
            variant="outlined"
            color="success"
            startIcon={<CheckIcon sx={{ fontSize: "0.95rem !important" }} />}
            onClick={handleApply}
            data-testid="dfd-drift-apply"
            sx={{ height: 22, minWidth: 0, px: 0.75, fontSize: "0.78rem", flexShrink: 0, lineHeight: 1, ml: "auto" }}
          >
            {t("tabs.dfd.notifications.applyLabel", { defaultValue: "Apply" })}
          </Button>
        </Tooltip>
      )}
    </Box>
  );
};