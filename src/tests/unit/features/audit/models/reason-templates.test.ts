// R-17 step 3a (0.22): the reason catalogue — templates, placeholders, drafts.
import { describe, it, expect } from "vitest";
import { REASON_CATEGORIES } from "features/audit/models/commit-reasons";
import {
  DEFAULT_REASON_TEMPLATES,
  REASON_PLACEHOLDERS,
  applyRecent,
  applyTemplate,
  blockingDraftProblems,
  categoryChoices,
  fillPlaceholders,
  ownCategory,
  ownCategoryName,
  projectTemplateProblems,
  usableProjectTemplates,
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

  it("a template sets the text and adds its category once; a hand-chosen category stays", () => {
    const d = applyTemplate({ text: "old", categories: ["review"] }, tpl);
    expect(d).toEqual({ text: tpl.text, categories: ["review", "workshop"], auto: ["workshop"], template: { text: tpl.text, values: {} } });
    expect(applyTemplate(d, tpl).categories).toEqual(["review", "workshop"]);
  });

  it("another template replaces the category of the previous one (review 2026-12-28)", () => {
    const review = { text: "Review finding {finding}", category: "review" };
    const d = applyTemplate(applyTemplate({ text: "", categories: [] }, tpl), review);
    expect(d.categories).toEqual(["review"]);
    // clicked by hand after the template: the analyst's — stays on the next pick
    const kept = applyTemplate(toggleCategory(toggleCategory(applyTemplate({ text: "", categories: [] }, tpl), "workshop"), "workshop"), review);
    expect(kept.categories).toEqual(["workshop", "review"]);
    // editing the text keeps the pick's categories replaceable
    expect(applyTemplate(setText(applyTemplate({ text: "", categories: [] }, tpl), "own words"), review).categories).toEqual(["review"]);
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

describe("step 3b — project templates, recent reasons, the obligation", () => {
  it("ownCategory: x- and a slug of the name; null when nothing is left", () => {
    expect(ownCategory("Safety Board")).toBe("x-safety-board");
    expect(ownCategory("x-Audit 2027!")).toBe("x-audit-2027");
    expect(ownCategory("  --  ")).toBeNull();
  });

  it("projectTemplateProblems: a text and a known or own category", () => {
    expect(projectTemplateProblems({ text: "Board {date}", category: "x-board" })).toEqual([]);
    expect(projectTemplateProblems({ text: " ", category: "review" })).toEqual(["empty"]);
    expect(projectTemplateProblems({ text: "x", category: "Board" })).toEqual(["category"]);
  });

  it("usableProjectTemplates drops broken entries of a hand-edited file", () => {
    const ok = { id: "a", category: "review", text: "Review {finding}" };
    const broken = [{ id: "b", category: "No Slug", text: "x" }, { id: "c" } as never, null as never];
    expect(usableProjectTemplates([ok, ...broken])).toEqual([ok]);
    expect(usableProjectTemplates(undefined)).toEqual([]);
  });

  it("categoryChoices: the defaults, then own categories of templates and draft, each once", () => {
    const choices = categoryChoices([{ id: "a", category: "x-board", text: "t" }, { id: "b", category: "review", text: "t" }], ["x-board", "x-legal"]);
    expect(choices.slice(-2)).toEqual(["x-board", "x-legal"]);
    expect(choices.filter((c) => c === "review")).toHaveLength(1);
    expect(ownCategoryName("x-safety-board")).toBe("safety board");
  });

  it("applyRecent: the committed text, its categories instead of the previous pick's", () => {
    const draft = applyRecent({ text: "old", categories: ["review"], template: { text: "{ticket}", values: {} } }, { text: "Workshop", categories: ["workshop", "review"] });
    expect(draft).toEqual({ text: "Workshop", categories: ["review", "workshop"], auto: ["workshop"] });
    // a recent reason after a template: the template's category goes
    expect(applyRecent(applyTemplate({ text: "", categories: [] }, { text: "x", category: "correction" }), { text: "y", categories: ["review"] }).categories).toEqual(["review"]);
  });

  it("blockingDraftProblems: off → only an open placeholder blocks", () => {
    expect(blockingDraftProblems({ text: "", categories: [] }, true).map((p) => p.kind)).toEqual(["empty", "no-category"]);
    expect(blockingDraftProblems({ text: "", categories: [] }, false)).toEqual([]);
    expect(blockingDraftProblems({ text: "CR {ticket}", categories: [] }, false).map((p) => p.kind)).toEqual(["placeholders"]);
  });
});
