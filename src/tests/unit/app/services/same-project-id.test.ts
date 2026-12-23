// src/tests/unit/app/services/same-project-id.test.ts
//
// 0.21 item 42: which open project another file with the same id replaces.

import { describe, expect, it } from "vitest";
import { sameIdConflict } from "app/services/same-project-id";

const open = (patch: Record<string, unknown> = {}) =>
  ({ id: "p1", isOpen: true, filePath: "C:\\work\\orig.tara.json", info: { name: "Orig" }, ...patch }) as never;

describe("sameIdConflict", () => {
  it("names the open project with the id and both files", () => {
    expect(sameIdConflict([open()], "p1", "C:\\work\\copy.tara.json")).toEqual({
      openName: "Orig",
      openPath: "C:\\work\\orig.tara.json",
      newPath: "C:\\work\\copy.tara.json",
      unsaved: false,
    });
  });

  it("reports unsaved changes of the open project", () => {
    expect(sameIdConflict([open({ hasUnsavedChanges: true })], "p1", "/x.tara.json")?.unsaved).toBe(true);
  });

  it("is null for the same file, also written with other separators or case", () => {
    expect(sameIdConflict([open()], "p1", "C:\\work\\orig.tara.json")).toBeNull();
    expect(sameIdConflict([open()], "p1", "c:/work/ORIG.tara.json")).toBeNull();
  });

  it("is null for another id, a closed project, one without a file or a file without id", () => {
    expect(sameIdConflict([open()], "p2", "/x.tara.json")).toBeNull();
    expect(sameIdConflict([open({ isOpen: false })], "p1", "/x.tara.json")).toBeNull();
    expect(sameIdConflict([open({ filePath: undefined })], "p1", "/x.tara.json")).toBeNull();
    expect(sameIdConflict([open()], undefined, "/x.tara.json")).toBeNull();
  });

  it("falls back to the id without a name", () => {
    expect(sameIdConflict([open({ info: { name: "" } })], "p1", "/x.tara.json")?.openName).toBe("p1");
  });
});
