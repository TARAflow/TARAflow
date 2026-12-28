// R-17 step 3a (0.22): the reason catalogue — templates, placeholders, drafts.
import { describe, it, expect } from "vitest";
import { REASON_CATEGORIES } from "features/audit/models/commit-reasons";
import {
  DEFAULT_REASON_TEMPLATES,
  REASON_PLACEHOLDERS,
  applyTemplate,
  fillPlaceholders,
  placeholdersOf,
  reasonDraftProblems,
  setPlaceholder,
  setText,
  toggleCategory,
} from "features/audit/models/reason-templates";
import en from "../../../../../i18n/locales/en/audit.json";
import de from "../../../../../i18n/locales/de/audit.json";

describe("default templates", () => {
  it("ids unique, categories known, placeholders known", () => {
    expect(new Set(DEFAULT_REASON_TEMPLATES.map((t) => t.id)).size).toBe(DEFAULT_REASON_TEMPLATES.length);
    for (const t of DEFAULT_REASON_TEMPLATES) {
      expect(REASON_CATEGORIES).toContain(t.category);
      for (const m of t.text.matchAll(/\{(\w+)\}/g)) expect(REASON_PLACEHOLDERS).toContain(m[1]);
    }
  });

  it.each([["en", en], ["de", de]] as const)("%s: every template, category, placeholder and tab has a text; the template keeps the placeholders of the English one", (_l, json) => {
    const r = (json as any).audit.commit.reasons;
    for (const t of DEFAULT_REASON_TEMPLATES) {
      expect(typeof r.template[t.key]).toBe("string");
      expect(placeholdersOf(r.template[t.key])).toEqual(placeholdersOf(t.text));
    }
    for (const c of REASON_CATEGORIES) expect(typeof r.category[c]).toBe("string");
    for (const p of REASON_PLACEHOLDERS) expect(typeof r.placeholder[p]).toBe("string");
  });
});

describe("placeholders", () => {
  it("placeholdersOf: known ones, once, in field order; unknown braces ignored", () => {
    expect(placeholdersOf("{date} {participants} {date} {foo}")).toEqual(["participants", "date"]);
  });
  it("fillPlaceholders: filled ones replaced, empty ones stay", () => {
    expect(fillPlaceholders("Workshop with {participants} on {date}", { participants: " A, B ", date: "" })).toBe("Workshop with A, B on {date}");
  });
});

describe("drafts", () => {
  const tpl = { text: "Workshop with {participants} on {date}", category: "workshop" };

  it("a template sets the text and adds its category once", () => {
    const d = applyTemplate({ text: "old", categories: ["review"] }, tpl);
    expect(d).toEqual({ text: tpl.text, categories: ["review", "workshop"], template: { text: tpl.text, values: {} } });
    expect(applyTemplate(d, tpl).categories).toEqual(["review", "workshop"]);
  });

  it("open placeholders block, filled ones do not", () => {
    let d = applyTemplate({ text: "", categories: [] }, tpl);
    expect(reasonDraftProblems(d)).toEqual([{ kind: "placeholders", names: ["participants", "date"] }]);
    d = setPlaceholder(d, "participants", "A, B");
    expect(d.text).toBe("Workshop with A, B on {date}");
    d = setPlaceholder(d, "date", "2026-12-28");
    expect(d.text).toBe("Workshop with A, B on 2026-12-28");
    expect(reasonDraftProblems(d)).toEqual([]);
  });

  it("editing the text by hand drops the fields; an open placeholder still blocks", () => {
    const d = setText(applyTemplate({ text: "", categories: [] }, tpl), "Workshop with {participants}");
    expect(d.template).toBeUndefined();
    expect(reasonDraftProblems(d)).toEqual([{ kind: "placeholders", names: ["participants"] }]);
  });

  it("empty text and no category block", () => {
    expect(reasonDraftProblems({ text: "  ", categories: [] }).map((p) => p.kind)).toEqual(["empty", "no-category"]);
    expect(toggleCategory(toggleCategory({ text: "x", categories: [] }, "review"), "review").categories).toEqual([]);
  });
});
