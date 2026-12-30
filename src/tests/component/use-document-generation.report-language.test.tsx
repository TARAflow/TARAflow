// The report in its own language (0.22 item 5b): the document is generated —
// and downloaded as PDF — from projectIn(config.language), the data the app
// builds in the report language; without projectIn from `project`.

import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DocLanguage, DocProjectData } from "features/documentation/models/doc-types";
import { EMPTY_PROJECT_TAGS } from "shared";

const h = vi.hoisted(() => ({
  generateDocument: vi.fn(() => ({ content: "doc", filename: "doc.pdf" })),
  createProjectWithPng: vi.fn(async (p: unknown) => p),
  createPdfBlob: vi.fn(async () => new Blob(["pdf"])),
  downloadBlob: vi.fn(),
}));
vi.mock("features/documentation/utils/doc-generator", async (o) => ({
  ...(await o<object>()),
  generateDocument: h.generateDocument,
}));
vi.mock("features/documentation/utils/pdf-helpers", () => ({
  createProjectWithPng: h.createProjectWithPng,
  createPdfBlob: h.createPdfBlob,
  downloadBlob: h.downloadBlob,
}));
vi.mock("react-i18next", async (o) => ({
  ...(await o<object>()),
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: "en" } }),
}));

import { useDocumentGeneration } from "features/documentation/hooks/use-document-generation";

const docData = (language: DocLanguage) =>
  ({
    id: `p-${language}`,
    name: "P",
    phaseStatus: {},
    lastModified: "",
    info: { name: "P", tags: EMPTY_PROJECT_TAGS },
    dfd: null,
    assets: null,
    threats: null,
    risks: null,
    attackTree: null,
    documentation: {
      configuration: { format: "pdf", language: "de", chapters: [] },
      generatedContent: "",
    },
    computed: {},
  }) as unknown as DocProjectData;

beforeEach(() => vi.clearAllMocks());

describe("useDocumentGeneration — report language", () => {
  it("generates and downloads from the data in the report language", async () => {
    const projectIn = vi.fn((language: DocLanguage) => docData(language));
    const props = { project: docData("en"), projectIn, onUpdate: vi.fn() };
    const { result } = renderHook(() => useDocumentGeneration(props));
    await waitFor(() => expect(h.generateDocument).toHaveBeenCalled());
    expect(projectIn).toHaveBeenCalledWith("de");
    expect((h.generateDocument.mock.calls.at(-1) as unknown[])[0]).toMatchObject({ id: "p-de" });
    await act(async () => {
      await result.current.handleDownload();
    });
    expect(h.createProjectWithPng).toHaveBeenCalledWith(expect.objectContaining({ id: "p-de" }));
  });

  it("without projectIn: the project as given", async () => {
    const props = { project: docData("en"), onUpdate: vi.fn() };
    renderHook(() => useDocumentGeneration(props));
    await waitFor(() => expect(h.generateDocument).toHaveBeenCalled());
    expect((h.generateDocument.mock.calls.at(-1) as unknown[])[0]).toMatchObject({ id: "p-en" });
  });
});
