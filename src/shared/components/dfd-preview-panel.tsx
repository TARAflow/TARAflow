// ==================== DFD PREVIEW PANEL ====================
// Displays the DFD image with zoom and pan capabilities
// Uses thumbnail from project.dfd.thumbnail (generated on DFD save)
// Leveled DFD (D18): with several pages a page selector picks the page
// thumbnail (Top first); the selection is per viewer, not persisted.

import React, { useState, useRef, useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Box,
  IconButton,
  Tooltip,
  Typography,
  Slider,
  CircularProgress,
  MenuItem,
  Select,
} from "@mui/material";
import type { DFDPreviewPage } from "../utils/dfd-preview-pages";
import {
  ZoomIn as ZoomInIcon,
  ZoomOut as ZoomOutIcon,
  FitScreen as FitScreenIcon,
  Refresh as RefreshIcon,
} from "@mui/icons-material";

//import { Asset } from "../models/asset-types";

// ==================== TYPES ====================

interface DFDPreviewPanelProps {
  /** DFD thumbnail image (base64 SVG or data URL) */
  imageSrc?: string;
  /** Assets for potential highlighting (future feature) */
  //assets?: Asset[];
  /** Callback to regenerate thumbnail if missing */
  onRegenerateThumbnail?: () => Promise<string | null>;
  /** Loading state while generating */
  isGenerating?: boolean;
  /**
   * Leveled DFD (D18): the pages with their thumbnails, Top first
   * (dfdPreviewPagesOf). Absent or one page: imageSrc only.
   */
  pages?: DFDPreviewPage[];
}

// ==================== CONSTANTS ====================

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 0.1;

// ==================== COMPONENT ====================

export const DFDPreviewPanel: React.FC<DFDPreviewPanelProps> = ({
  imageSrc: singleImageSrc,
 // assets = [],
  onRegenerateThumbnail,
  isGenerating = false,
  pages,
}) => {
  const { t } = useTranslation();

  // Leveled DFD: which page is shown (default Top). A page that is gone
  // falls back to the first one.
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const multiPage = !!pages && pages.length > 1;
  const selectedPage = multiPage
    ? (pages!.find((p) => p.pageId === selectedPageId) ?? pages![0])
    : undefined;
  const imageSrc = multiPage ? selectedPage?.thumbnail : singleImageSrc;
  const pageSelector = multiPage ? (
    <Select
      size="small"
      variant="standard"
      value={selectedPage!.pageId}
      onChange={(e) => setSelectedPageId(String(e.target.value))}
      sx={{ minWidth: 140, fontSize: "0.8125rem" }}
      inputProps={{
        "aria-label": t("tabs.assets.dfdPreview.page", { defaultValue: "Page" }),
        "data-testid": "dfd-preview-page",
      }}
    >
      {pages!.map((p) => (
        <MenuItem key={p.pageId} value={p.pageId}>
          {p.name}
        </MenuItem>
      ))}
    </Select>
  ) : null;

  // Zoom and pan state
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Refs
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // ==================== ZOOM HANDLERS ====================

  const handleZoomIn = useCallback(() => {
    setZoom((prev) => Math.min(prev + ZOOM_STEP, MAX_ZOOM));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => Math.max(prev - ZOOM_STEP, MIN_ZOOM));
  }, []);

  const handleFitToScreen = useCallback(() => {
    if (!containerRef.current || !imageRef.current) return;

    const container = containerRef.current;
    const image = imageRef.current;

    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    const imageWidth = image.naturalWidth || 800;
    const imageHeight = image.naturalHeight || 600;

    const scaleX = containerWidth / imageWidth;
    const scaleY = containerHeight / imageHeight;
    const newZoom = Math.min(scaleX, scaleY, 1) * 0.95; // 95% to add some padding

    setZoom(newZoom);
    setPosition({ x: 0, y: 0 });
  }, []);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPosition({ x: 0, y: 0 });
  }, []);

  const handleZoomSlider = useCallback((_: Event, value: number | number[]) => {
    setZoom(value as number);
  }, []);

  // ==================== PAN HANDLERS ====================

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return; // Only left mouse button
      setIsDragging(true);
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    },
    [position]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    },
    [isDragging, dragStart]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  // ==================== WHEEL ZOOM ====================

  // React registers wheel listeners as PASSIVE at the root, so preventDefault()
  // inside onWheel is ignored ("Unable to preventDefault inside passive event
  // listener invocation") and the surrounding page scrolled along with the
  // zoom. A native listener with { passive: false } can cancel the scroll.
  const hasImage = !!imageSrc;
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
      setZoom((prev) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + delta)));
    };
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
    // Re-bind when the image container mounts/unmounts (early-return states).
  }, [hasImage, isGenerating, isRegenerating]);

  // ==================== REGENERATE THUMBNAIL ====================

  const handleRegenerate = useCallback(async () => {
    if (!onRegenerateThumbnail || isRegenerating) return;

    setIsRegenerating(true);
    try {
      await onRegenerateThumbnail();
    } finally {
      setIsRegenerating(false);
    }
  }, [onRegenerateThumbnail, isRegenerating]);

  // ==================== FIT ON LOAD ====================

  useEffect(() => {
    if (imageSrc) {
      // Fit to screen when image loads
      const timer = setTimeout(handleFitToScreen, 100);
      return () => clearTimeout(timer);
    }
  }, [imageSrc, handleFitToScreen]);

  // ==================== RENDER: NO IMAGE ====================

  if (!imageSrc && !isGenerating && !isRegenerating) {
    return (
      <Box
        sx={{
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "grey.100",
          color: "text.secondary",
          gap: 2,
        }}
      >
        {pageSelector}
        <Typography variant="body1">
          {t("tabs.assets.noDFDImage", {
            defaultValue: "No DFD image available",
          })}
        </Typography>
        <Typography
          variant="caption"
          sx={{ textAlign: "center", maxWidth: 300 }}
        >
          {t("tabs.assets.noDFDImageHint", {
            defaultValue: "Save the DFD to generate a preview image",
          })}
        </Typography>
        {onRegenerateThumbnail && (
          <Tooltip
            title={t("tabs.assets.dfdPreview.regenerate", {
              defaultValue: "Generate preview from DFD",
            })}
          >
            <IconButton onClick={handleRegenerate} color="primary">
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        )}
      </Box>
    );
  }

  // ==================== RENDER: LOADING ====================

  if (isGenerating || isRegenerating) {
    return (
      <Box
        sx={{
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "grey.100",
          color: "text.secondary",
          gap: 2,
        }}
      >
        <CircularProgress size={32} />
        <Typography variant="body2">
          {t("tabs.assets.dfdPreview.generating", {
            defaultValue: "Generating preview...",
          })}
        </Typography>
      </Box>
    );
  }

  // ==================== RENDER: IMAGE ====================

  return (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Toolbar */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 2,
          py: 0.5,
          backgroundColor: "grey.50",
          borderBottom: "1px solid",
          borderColor: "divider",
          minHeight: 40,
        }}
      >
        {pageSelector}
        <Tooltip
          title={t("tabs.assets.dfdPreview.zoomOut", {
            defaultValue: "Zoom Out",
          })}
        >
          <IconButton size="small" onClick={handleZoomOut}>
            <ZoomOutIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Slider
          value={zoom}
          onChange={handleZoomSlider}
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={ZOOM_STEP}
          sx={{ width: 100 }}
          size="small"
        />

        <Tooltip
          title={t("tabs.assets.dfdPreview.zoomIn", {
            defaultValue: "Zoom In",
          })}
        >
          <IconButton size="small" onClick={handleZoomIn}>
            <ZoomInIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Typography variant="caption" sx={{ minWidth: 45 }}>
          {Math.round(zoom * 100)}%
        </Typography>

        <Tooltip
          title={t("tabs.assets.dfdPreview.fitToScreen", {
            defaultValue: "Fit to Screen",
          })}
        >
          <IconButton size="small" onClick={handleFitToScreen}>
            <FitScreenIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Tooltip
          title={t("tabs.assets.dfdPreview.resetView", {
            defaultValue: "Reset View",
          })}
        >
          <IconButton size="small" onClick={handleResetView}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Box sx={{ flexGrow: 1 }} />

        <Typography variant="caption" color="text.secondary">
          {t("tabs.assets.dfdPreview.hint", {
            defaultValue: "Drag to pan, scroll to zoom",
          })}
        </Typography>
      </Box>

      {/* Image Container */}
      <Box
        ref={containerRef}
        sx={{
          flexGrow: 1,
          overflow: "hidden",
          cursor: isDragging ? "grabbing" : "grab",
          backgroundColor: "grey.200",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      >
        <img
          ref={imageRef}
          src={imageSrc}
          alt={t("tabs.dfd.preview.title", { defaultValue: "DFD Preview" })}
          draggable={false}
          style={{
            transform: `translate(${position.x}px, ${position.y}px) scale(${zoom})`,
            transformOrigin: "center center",
            maxWidth: "none",
            maxHeight: "none",
            userSelect: "none",
            pointerEvents: "none",
          }}
          onLoad={handleFitToScreen}
        />
      </Box>
    </Box>
  );
};

export default DFDPreviewPanel;