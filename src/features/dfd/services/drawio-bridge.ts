// ==================== DRAWIO BRIDGE ====================
// Single Responsibility: Handles all Draw.io iframe communication
// Abstracts postMessage API and controller interactions

import {
  IDrawioBridge,
  IDrawioBridgeFactory,
  type SelectionCallback,
} from "../interfaces/dfd-editor-interfaces";
import type {
  DrawioViewport,
  DrawioExportResult,
} from "../models/drawio-types";
import CORSCommunicator from "../services/cors-communicator";
import LocalStorageModel from "../services/local-storage-model";
import type { PageTabInfoMap } from "./leveled/page-tab-info";
import type {
  ChildPageCreation,
  PageLinkFix,
  PageRename,
} from "./leveled/child-pages";
import type { ContextCopySpec } from "./leveled/context-copies";
import { isFromDrawio } from "./drawio-origin";

/** Result of a page thumbnail export (leveled DFD 5i). */
export interface PageSvgExport {
  success: boolean;
  error?: string;
  /** pageId → SVG data URL */
  svgs?: Record<string, string>;
  errors?: string[];
}

/** Context copies per page: pageId → cellId → true (leveled DFD 5g). */
export type ContextCellMap = Record<string, Record<string, true>>;

/** What draw.io has to do for a page sync (planPageSync, 5e). */
export interface DrawioPageSyncSpec {
  create: readonly ChildPageCreation[];
  rename: readonly PageRename[];
  /** Page links on further occurrences of decomposed multiprocesses. */
  link?: readonly PageLinkFix[];
  /** Pages to delete (child pages of deleted multiprocesses, on request). */
  remove?: readonly string[];
  /** Context copies onto child pages (5f), after the pages are created. */
  context?: readonly ContextCopySpec[];
  /** Context copies to remove from pure context pages (5f). */
  removeCells?: readonly { pageId: string; cellIds: readonly string[] }[];
}

export interface DrawioPageSyncResult {
  success: boolean;
  error?: string;
  /** pageIds actually created (an existing page is not created again). */
  created?: string[];
  /** Cells or pages that were not found for a link. */
  errors?: string[];
  /** Context copies made (5f): original cell → clone on the child page. */
  copies?: { pageId: string; from: string; to: string }[];
}
import DrawioController from "../services/drawio-controller";

/**
 * DrawioBridge - Manages Draw.io iframe communication
 *
 * Wraps CORSCommunicator, LocalStorageModel, and DrawioController
 * into a single, clean interface.
 */
export class DrawioBridge implements IDrawioBridge {
  private iframe: HTMLIFrameElement;
  private controller: DrawioController | null = null;
  private localStorageModel: LocalStorageModel;
  private corsComm: CORSCommunicator;
  private imageReadyCallback: ((imageSrc: string) => void) | null = null;
  private diagramChangeCallback: (() => void) | null = null;
  private selectionCallback: SelectionCallback | null = null;
  private disposed = false;
  private diagramChangeWithXmlCallback: ((xml: string) => void) | null = null;

  constructor(
    iframe: HTMLIFrameElement,
    projectId: string,
    projectName: string,
  ) {
    this.iframe = iframe;

    const storageKey = `project:${projectId}:DrawioMsg`;

    this.localStorageModel = new LocalStorageModel(storageKey);
    this.corsComm = new CORSCommunicator(iframe);
    this.controller = new DrawioController(
      this.corsComm,
      this.localStorageModel,
      projectName,
    );

    this.setupCallbacks();
  }

  private setupCallbacks(): void {
    this.localStorageModel.observe(() => {
      if (!this.disposed && this.diagramChangeCallback) {
        this.diagramChangeCallback();
      }
    });

    if (this.controller) {
      this.controller.setImageReadyCallback((image: HTMLImageElement) => {
        if (!this.disposed && this.imageReadyCallback) {
          this.imageReadyCallback(image.src);
        }
      });

      this.controller.onSelectionChanged((cells, pageId) => {
        if (!this.disposed && this.selectionCallback) {
          this.selectionCallback(cells, pageId);
        }
      });

      this.controller.onDiagramChangeWithXml((xml: string) => {
        if (!this.disposed && this.diagramChangeWithXmlCallback) {
          this.diagramChangeWithXmlCallback(xml);
        }
      });
    }
  }

  onSelectionChanged(callback: SelectionCallback): void {
    this.selectionCallback = callback;
  }

  isReady(): boolean {
    return !this.disposed && Boolean(this.iframe.contentWindow);
  }

  sendAction(action: string): void {
    if (!this.isReady()) {
      console.warn(`[DrawioBridge] Cannot send action "${action}" - not ready`);
      return;
    }
    const msg = JSON.stringify({ action });
    this.iframe.contentWindow!.postMessage(msg, "*");
  }

  /**
   * Select a cell. With a pageId draw.io first opens that page — cell ids
   * are page-local (leveled DFD §5.2). Without one the current page is used.
   */
  async selectCell(cellId: string, pageId?: string | null): Promise<void> {
    if (!this.isReady()) {
      console.warn(`[DrawioBridge] Cannot select cell "${cellId}" - not ready`);
      return;
    }

    if (window.electronAPI?.selectDrawioCell) {
      // Electron: direkt auf draw.io graph via IPC
      await window.electronAPI.selectDrawioCell(cellId, pageId);
    } else {
      // Fallback für non-Electron (z.B. Browser-Dev)
      this.iframe.contentWindow!.postMessage(
        JSON.stringify({ action: "select", cells: [cellId] }),
        "*",
      );
    }
  }

  /**
   * Create child pages, set page links, rename pages (leveled DFD 5d).
   * Electron only; elsewhere nothing is done and `success` is false.
   */
  async syncPages(spec: DrawioPageSyncSpec): Promise<DrawioPageSyncResult> {
    if (!this.isReady() || !window.electronAPI?.syncDrawioPages) {
      return { success: false, error: "not available" };
    }
    return window.electronAPI.syncDrawioPages(spec as unknown as Record<string, unknown>);
  }

  /**
   * One SVG thumbnail per page (leveled DFD 5i, D18) without switching the
   * page the user sees. Electron only.
   */
  async exportPageSvgs(pageIds: string[]): Promise<PageSvgExport> {
    if (!this.isReady() || !window.electronAPI?.exportDrawioPageSvgs) {
      return { success: false, error: "not available" };
    }
    return window.electronAPI.exportDrawioPageSvgs(pageIds);
  }

  /**
   * Context copies per page, shown faded and dashed (leveled DFD 5g).
   * Electron only.
   */
  async setContextCells(cells: ContextCellMap): Promise<void> {
    if (!this.isReady() || !window.electronAPI?.setDrawioContextCells) return;
    await window.electronAPI.setDrawioContextCells(cells);
  }

  /**
   * Pages of imported components, read-only in the editor (multi-project
   * TARA §6.2). Electron only.
   */
  async setLockedPages(pageIds: readonly string[]): Promise<void> {
    if (!this.isReady() || !window.electronAPI?.setDrawioLockedPages) return;
    await window.electronAPI.setDrawioLockedPages(
      Object.fromEntries(pageIds.map((id) => [id, true as const])),
    );
  }

  /**
   * Tooltip and finding badge per draw.io page tab (leveled DFD 5c).
   * Electron only — the plugin that decorates the tabs is injected there.
   */
  async setPageTabInfo(info: PageTabInfoMap): Promise<void> {
    if (!this.isReady() || !window.electronAPI?.setDrawioPageTabInfo) return;
    await window.electronAPI.setDrawioPageTabInfo(info);
  }

  /**
   * Load XML into Draw.io AND persist to localStorage.
   * Used for permanent diagram changes (auto-numbering, import, etc.)
   */
  loadXml(xml: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.isReady()) {
        reject(new Error("Draw.io bridge not ready"));
        return;
      }

      try {
        const msg = JSON.stringify({
          action: "load",
          xml: xml,
          autosave: 1,
        });

        this.iframe.contentWindow!.postMessage(msg, "*");

        // Persist to localStorage so changes survive tab switches
        const storageData = JSON.stringify({ xml: xml });
        this.localStorageModel.write(storageData);
        localStorage.setItem("DrawioMsg", storageData);

        setTimeout(resolve, 500);
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Request current diagram XML + viewport state from draw.io via postMessage.
   * Returns xml, translate and scale from the export event.
   */
  exportXml(): Promise<DrawioExportResult> {
    return new Promise((resolve, reject) => {
      if (!this.iframe.contentWindow) {
        reject(new Error("[DrawioBridge] exportXml: no contentWindow"));
        return;
      }

      // Start scroll fetch immediately — runs in parallel with the export postMessage
      const scrollPromise =
        window.electronAPI?.getDrawioScroll?.() ??
        Promise.resolve({ scrollLeft: 0, scrollTop: 0 });

      const handler = async (e: MessageEvent) => {
        if (!isFromDrawio(e, this.iframe)) return;
        try {
          const msg = JSON.parse(e.data);
          if (msg.event === "export" && typeof msg.xml === "string") {
            window.removeEventListener("message", handler);
            // scroll fetch is already in-flight — just await it
            const scroll = await scrollPromise;
            resolve({
              xml: msg.xml,
              translate: msg.translate ?? { x: 0, y: 0 },
              scale: msg.scale ?? 1,
              scrollLeft: scroll.scrollLeft,
              scrollTop: scroll.scrollTop,
            });
          }
        } catch {
          // ignore non-JSON messages
        }
      };

      window.addEventListener("message", handler);
      this.iframe.contentWindow.postMessage(
        JSON.stringify({ action: "export", format: "xml" }),
        "*",
      );

      setTimeout(() => {
        window.removeEventListener("message", handler);
        reject(new Error("[DrawioBridge] exportXml timed out after 5s"));
      }, 5000);
    });
  }

  /**
   * Send XML to draw.io WITHOUT persisting to localStorage.
   * Used exclusively for transient overlay display (asset inspection mode).
   *
   * If a viewport is provided, the plugin will restore it after draw.io
   * finishes loading (which resets the viewport internally). A load opens
   * the first page: `pageId` (leveled DFD) is opened again first.
   */
  loadXmlTransient(xml: string, viewport?: DrawioViewport, pageId?: string | null): void {
    if (!this.iframe.contentWindow) {
      console.warn("[DrawioBridge] loadXmlTransient: no contentWindow");
      return;
    }
    // No autosave: 1 — transient load must never dirty the diagram state
    this.iframe.contentWindow.postMessage(
      JSON.stringify({ action: "load", xml }),
      "*",
    );
    const reopenPage = pageId && window.electronAPI?.selectDrawioCell ? pageId : null;
    if (viewport || reopenPage) {
      // Delay allows draw.io to finish its internal load + viewport reset
      // before we restore via IPC (which sets graph.view directly)
      setTimeout(async () => {
        // An empty cell id only opens the page.
        if (reopenPage) await this.selectCell("", reopenPage);
        if (viewport) await this.setViewport(viewport);
      }, 300);
    }
  }

  /**
   * Restore viewport via Electron IPC → executeJavaScript in draw.io frame.
   * Uses Draw._taraflowUi.editor.graph.view directly — the only reliable
   * approach since postMessage cannot cross Electron's isolated JS contexts.
   */
  async setViewport(viewport: DrawioViewport): Promise<void> {
    if (window.electronAPI?.setDrawioViewport) {
      await window.electronAPI.setDrawioViewport({
        translate: viewport.translate,
        scale: viewport.scale,
        scrollLeft: viewport.scrollLeft,
        scrollTop: viewport.scrollTop,
      });
    }
  }

  exportImage(): void {
    if (this.controller) {
      this.controller.exportDiagram();
    } else {
      console.warn("[DrawioBridge] Controller not available for export");
    }
  }

  onImageReady(callback: (imageSrc: string) => void): void {
    this.imageReadyCallback = callback;
  }

  onDiagramChange(callback: () => void): void {
    this.diagramChangeCallback = callback;
  }

  onDiagramChangeWithXml(callback: (xml: string) => void): void {
    this.diagramChangeWithXmlCallback = callback;
  }

  getCurrentXml(): string | null {
    if (this.controller) {
      return this.controller.getCurrentXml();
    }
    return null;
  }

  getLocalStorageModel(): LocalStorageModel {
    return this.localStorageModel;
  }

  dispose(): void {
    this.disposed = true;
    this.localStorageModel.clearObservers();
    this.corsComm.dispose();
    this.controller = null;
    this.imageReadyCallback = null;
    this.diagramChangeCallback = null;
    this.selectionCallback = null;
  }
}

// ==================== FACTORY ====================

export class DrawioBridgeFactory implements IDrawioBridgeFactory {
  create(
    iframe: HTMLIFrameElement,
    projectId: string,
    projectName: string,
  ): IDrawioBridge {
    return new DrawioBridge(iframe, projectId, projectName);
  }
}

export const drawioBridgeFactory = new DrawioBridgeFactory();
export default DrawioBridge;