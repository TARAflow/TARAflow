// 0.22 item 35b: shell:openExternal hands web and mail links to the system only.
import { describe, expect, it } from "vitest";
import { externalUrlAllowed } from "../services/external-url";

describe("externalUrlAllowed", () => {
  it("https, http and mailto", () => {
    expect(externalUrlAllowed("https://example.com/x")).toBe(true);
    expect(externalUrlAllowed("http://example.com")).toBe(true);
    expect(externalUrlAllowed("mailto:someone@example.com")).toBe(true);
  });
  it("nothing else", () => {
    for (const url of ["file:///etc/passwd", "smb://host/share", "javascript:alert(1)", "vscode://x", "ms-msdt:/id", "C:\\Windows\\system32\\calc.exe", "/usr/bin/xterm", "", 42, null]) {
      expect(externalUrlAllowed(url), String(url)).toBe(false);
    }
  });
});
