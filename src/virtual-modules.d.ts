// Virtual modules provided by vite.config.ts plugins.

/** Hash of the Electron sources now (dev server); null in production. */
declare module "virtual:electron-source-hash" {
  const hash: string | null;
  export default hash;
}

/** package.json's version, set by vite.config.ts `define`; absent in tests — read through shared/utils/app-version. */
declare const __APP_VERSION__: string | undefined;
