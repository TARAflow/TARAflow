// scripts/content-security-policy.mjs
// ==================== CONTENT SECURITY POLICY ====================
// The renderer page's CSP, set as <meta http-equiv> by the Vite plugin in
// vite.config.ts (HTTP headers do not apply to Electron's loadFile). Before
// 0.21 there was none: Electron warned "Insecure Content-Security-Policy",
// and a script from anywhere could run in the renderer — which reaches
// files, git and signing through the preload bridge.
//
// build (packaged app): scripts only from the app itself, no eval, no inline
//   script. Styles inline too — MUI / Emotion insert <style> elements. Images
//   as data: / blob: (DFD images, exports). draw.io is the one remote part,
//   as an iframe from its embed origin. No fetch goes out from the renderer
//   (the issue trackers run in the main process).
// serve (dev server): additionally the Vite client — its HMR websocket and
//   the inline React-refresh preamble. Still no eval.
//
// No library needs eval: MUI DataGrid and pdfmake only probe `new Function`
// in a try/catch and fall back (review 2026-12-12).

/** The origin the DFD editor embeds draw.io from (features/dfd/services/drawio-origin.ts). */
export const DRAWIO_ORIGIN = "https://embed.diagrams.net";

/**
 * @param {"build" | "serve"} command Vite's command
 * @param {number} [devPort] the dev server's port (serve)
 * @returns {string}
 */
export function contentSecurityPolicy(command, devPort = 5173) {
  const dev = command === "serve";
  const directives = {
    "default-src": ["'self'"],
    "script-src": ["'self'", ...(dev ? ["'unsafe-inline'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(dev ? [`ws://localhost:${devPort}`] : [])],
    "frame-src": [DRAWIO_ORIGIN],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
}
