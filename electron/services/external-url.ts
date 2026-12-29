// electron/services/external-url.ts
// What the renderer may hand to the system through shell:openExternal
// (0.22 item 35b): web and mail links only — not file:, smb:, a custom
// protocol handler or a program.

const EXTERNAL_SCHEMES = new Set(["https:", "http:", "mailto:"]);

export function externalUrlAllowed(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    return EXTERNAL_SCHEMES.has(new URL(url).protocol);
  } catch {
    return false;
  }
}
