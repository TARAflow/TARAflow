// The running TARAflow version in the renderer: package.json's version, set
// by vite.config.ts (`define: __APP_VERSION__`). Tests run without that
// define — they get "development".

export function appVersion(): string {
  return typeof __APP_VERSION__ === "string" && __APP_VERSION__ !== "" ? __APP_VERSION__ : "development";
}
