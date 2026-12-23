// Review 2026-12-12: the renderer page had no Content Security Policy
// (Electron: "Insecure Content-Security-Policy"). The Vite plugin in
// vite.config.ts sets it as the first element of <head>; the packaged app's
// allows no eval and no inline script, draw.io only as an iframe from its
// embed origin.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contentSecurityPolicy, DRAWIO_ORIGIN } from "../../../../../scripts/content-security-policy.mjs";
import { DRAWIO_ORIGIN as EDITOR_ORIGIN } from "features/dfd/services/drawio-origin";

const directives = (policy: string) =>
  Object.fromEntries(
    policy.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]),
  ) as Record<string, string[]>;

describe("content security policy", () => {
  it("packaged app: scripts only from the app, no eval, no inline script, nothing remote but draw.io", () => {
    const policy = contentSecurityPolicy("build");
    const d = directives(policy);
    expect(policy).not.toContain("unsafe-eval");
    expect(d["script-src"]).toEqual(["'self'"]);
    expect(d["default-src"]).toEqual(["'self'"]);
    expect(d["connect-src"]).toEqual(["'self'"]);
    expect(d["frame-src"]).toEqual([EDITOR_ORIGIN]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["base-uri"]).toEqual(["'none'"]);
    // MUI / Emotion insert <style> elements
    expect(d["style-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(policy.match(/https?:\/\/[^\s;]+/g)).toEqual([EDITOR_ORIGIN]);
  });

  it("dev server: the Vite client's websocket and inline preamble, still no eval", () => {
    const d = directives(contentSecurityPolicy("serve", 5174));
    expect(d["script-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(d["connect-src"]).toEqual(["'self'", "ws://localhost:5174"]);
    expect(contentSecurityPolicy("serve")).not.toContain("unsafe-eval");
  });

  it("the draw.io origin is the editor's; vite.config.ts registers the plugin", () => {
    expect(DRAWIO_ORIGIN).toBe(EDITOR_ORIGIN);
    const config = readFileSync(join(__dirname, "../../../../../vite.config.ts"), "utf8");
    expect(config).toMatch(/plugins:\s*\[[^\]]*contentSecurityPolicyMeta\(\)/);
  });
});
