// ==================== AUDIT HISTORY — EXPORT OF A COMMIT (R-17 step 4b) ====================
// "Changes of this commit" for an auditor without TARAflow
// (audit-commit-reasons-design.md §6): Markdown, CSV and HTML with the
// header (hash, subject, author, date, signature, reviewer), the reasons per
// tab (or the message of a commit before R-17), the changes per tab with old
// → new incl. the fields the DiffService does not cover, and the note that
// TARAflow <version> rebuilt the list — the git diff is the truth.
//
// English like the commit message and the DiffService labels: the export is
// a record, not UI. Pure functions; the download is the component's.

import type { ChangeDetail, ChangeItem } from "../models/audit-types";
import { ownCategoryName } from "../models/reason-templates";
import type { CommitChanges, HistoryEntry, PreviousVersion, SignatureCode } from "./audit-history";

export type HistoryExportFormat = "md" | "csv" | "html";
export const HISTORY_EXPORT_FORMATS: readonly HistoryExportFormat[] = ["md", "csv", "html"];

export interface CommitExport {
  entry: HistoryEntry;
  /** The rebuilt changes; null = the file could not be read at the commit. */
  changes: CommitChanges | null;
  /** The file's path at the commit, repo-relative (POSIX). */
  file: string;
  /** The TARAflow version that rebuilt the list. */
  toolVersion: string;
}

/** The git command that shows the commit's change of the file — the truth behind the rebuilt list. */
export function gitDiffCommand(hash: string, previous: PreviousVersion | undefined, file: string): string {
  const renamed = previous?.kind === "renamed";
  return `git diff ${renamed ? "-M " : ""}${hash}^ ${hash} -- ${renamed ? `${quotePath(previous.from)} ` : ""}${quotePath(file)}`;
}

/** A path for a shell: quoted when it holds a space or a shell character. */
function quotePath(path: string): string {
  return /^[\w./@%+=:,-]+$/u.test(path) ? path : `'${path.replace(/'/g, `'\\''`)}'`;
}

export function signatureText(code: SignatureCode): string {
  switch (code) {
    case "G":
      return "signed (good)";
    case "U":
      return "signed (good, key validity unknown)";
    case "N":
      return "not signed";
    case "B":
      return "bad signature";
    case "R":
      return "signed, key revoked";
    case "X":
      return "signed, signature expired";
    case "Y":
      return "signed, key expired";
    default:
      return "signature not checked";
  }
}

const PREVIOUS_TEXT: Record<PreviousVersion["kind"], string> = {
  same: "",
  renamed: "",
  new: "File added in this commit — every value is new.",
  root: "First commit of the repository — every value is new.",
  unreadable: "The version before this commit could not be read — the changes were not rebuilt; the git diff shows them.",
};

function previousText(previous: PreviousVersion): string {
  return previous.kind === "renamed"
    ? `Renamed in this commit from ${previous.from} — compared with the file under its old name.`
    : PREVIOUS_TEXT[previous.kind];
}

function categoryText(c: string): string {
  return c.startsWith("x-") ? ownCategoryName(c) : c;
}

/** The reason text of a tab as an auditor reads it. */
function reasonText(entry: HistoryEntry, text: string): string {
  return text || (entry.reasonsNotRequired ? "no reason (not required)" : "no reason line");
}

/** A value of a change detail, whole (the UI shortens arrays, the export does not). */
export function exportValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** The record as the diff view names it: the id the analyst knows, then the name (an internal id is left out). */
function recordOf(item: ChangeItem): string {
  return item.internalId || !item.id || item.id === item.name ? item.name : `${item.id} ${item.name}`;
}

/** One row per detail; a change without details is one row with its description. */
interface Row {
  tab: string;
  tabLabel: string;
  phase: string;
  type: ChangeItem["type"];
  record: string;
  description: string;
  field: string;
  oldValue: string;
  newValue: string;
}

function rowsOf(changes: CommitChanges | null): Row[] {
  const rows: Row[] = [];
  for (const tab of changes?.tabs ?? []) {
    for (const phase of tab.phases) {
      for (const item of phase.changes) {
        const base = {
          tab: tab.tab,
          tabLabel: tab.label,
          phase: phase.phaseLabel,
          type: item.type,
          record: recordOf(item),
          description: item.description,
        };
        const details: ChangeDetail[] = item.details ?? [];
        if (details.length === 0) rows.push({ ...base, field: "", oldValue: "", newValue: "" });
        for (const d of details)
          rows.push({ ...base, field: d.fieldLabel || d.field, oldValue: exportValue(d.oldValue), newValue: exportValue(d.newValue) });
      }
    }
  }
  return rows;
}

function note(x: CommitExport): string {
  return `Rebuilt by TARAflow ${x.toolVersion} from the two versions of the file; the git diff is the truth: ${gitDiffCommand(
    x.entry.hash,
    x.changes?.previous,
    x.file,
  )}`;
}

function countText(t: { count: number; added: number; modified: number; deleted: number }): string {
  return `${t.count} changed — ${t.added} new, ${t.modified} changed, ${t.deleted} deleted`;
}

// ---------------------------------------------------------------- Markdown

/** Text in Markdown: the characters that format escaped, line breaks kept as <br>. */
function md(text: string): string {
  return text
    .replace(/[\\`*_{}[\]<>#+!|~]/g, (c) => `\\${c}`)
    .replace(/\r?\n/g, "<br>");
}

/** A value as inline code, the fence longer than any backtick run in it. */
function mdCode(text: string): string {
  if (text === "") return "—";
  const flat = text.replace(/\r?\n/g, " ↵ ");
  const longest = Math.max(0, ...(flat.match(/`+/g) ?? []).map((r) => r.length));
  const fence = "`".repeat(longest + 1);
  const pad = flat.startsWith("`") || flat.endsWith("`") ? " " : "";
  return `${fence}${pad}${flat}${pad}${fence}`;
}

export function commitExportMarkdown(x: CommitExport): string {
  const { entry } = x;
  const out: string[] = [`# ${md(entry.subject)}`, ""];
  out.push(`- **Commit:** ${mdCode(entry.hash)}`);
  out.push(`- **File:** ${mdCode(x.file)}`);
  out.push(`- **Author:** ${md(entry.author)}`);
  out.push(`- **Date:** ${md(entry.date)}`);
  out.push(`- **Signature:** ${signatureText(entry.signature)}`);
  if (entry.reviewer) out.push(`- **Reviewed by:** ${md(entry.reviewer)}`);
  out.push("", "## Reasons", "");
  if (entry.oldFormat) {
    // the fence longer than any backtick run of the message
    const fence = "`".repeat(Math.max(3, ...(entry.message.match(/`+/g) ?? []).map((r) => r.length + 1)));
    out.push("Commit before reasons per tab — its message:", "", `${fence}text`, entry.message, fence);
  } else {
    for (const r of entry.reasons) {
      const count = entry.changedTabs.find((c) => c.id === r.tab)?.count;
      const cats = r.categories.length ? ` _(${r.categories.map((c) => md(categoryText(c))).join(", ")})_` : "";
      out.push(`- **${md(r.label)}${count !== undefined ? ` (${count})` : ""}:** ${md(reasonText(entry, r.text))}${cats}`);
    }
  }
  out.push("", "## Changes of this commit", "");
  if (!x.changes) out.push("The file could not be read at this commit.");
  else {
    const prev = previousText(x.changes.previous);
    if (prev) out.push(prev, "");
    if (x.changes.tabs.length === 0 && x.changes.previous.kind !== "unreadable") out.push("No change of the analysis found.");
    for (const tab of x.changes.tabs) {
      out.push(`### ${md(tab.label)} — ${countText(tab)}`, "");
      for (const phase of tab.phases)
        for (const item of phase.changes) {
          out.push(`- **${item.type}** ${md(recordOf(item))}${item.description ? ` — ${md(item.description)}` : ""}`);
          for (const d of item.details ?? [])
            out.push(`  - ${md(d.fieldLabel || d.field)}: ${mdCode(exportValue(d.oldValue))} → ${mdCode(exportValue(d.newValue))}`);
        }
      out.push("");
    }
  }
  out.push(
    "",
    `_Rebuilt by TARAflow ${md(x.toolVersion)} from the two versions of the file; the git diff is the truth:_ ${mdCode(
      gitDiffCommand(entry.hash, x.changes?.previous, x.file),
    )}`,
    "",
  );
  return out.join("\n");
}

// ---------------------------------------------------------------- CSV

const CSV_HEADER = [
  "Commit",
  "Date",
  "Author",
  "Signature",
  "Tab",
  "Reason",
  "Categories",
  "Phase",
  "Change",
  "Record",
  "Description",
  "Field",
  "Old value",
  "New value",
  "Rebuilt by",
  "Git diff",
];

/**
 * A CSV cell (RFC 4180): quoted when needed; a cell a spreadsheet would run
 * as a formula (= + - @, tab, CR) is prefixed with ' — the values come from a
 * project file, not from the auditor.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function commitExportCsv(x: CommitExport): string {
  const { entry } = x;
  const reasonOf = (tab: string) => entry.reasons.find((r) => r.tab === tab);
  const head = (tab: string, label: string): string[] => {
    const r = reasonOf(tab);
    return [
      entry.hash,
      entry.date,
      entry.author,
      signatureText(entry.signature),
      label,
      entry.oldFormat ? "" : reasonText(entry, r?.text ?? ""),
      (r?.categories ?? []).map(categoryText).join("; "),
    ];
  };
  const tail = [`TARAflow ${x.toolVersion}`, gitDiffCommand(entry.hash, x.changes?.previous, x.file)];
  const rows = rowsOf(x.changes);
  const lines = [CSV_HEADER];
  for (const row of rows)
    lines.push([...head(row.tab, row.tabLabel), row.phase, row.type, row.record, row.description, row.field, row.oldValue, row.newValue, ...tail]);
  // a reason of a tab without a rebuilt change (unreadable, or none found) still gets its row
  const withRows = new Set(rows.map((r) => r.tab));
  for (const r of entry.reasons)
    if (!withRows.has(r.tab)) lines.push([...head(r.tab, r.label), "", "", "", "", "", "", "", ...tail]);
  if (lines.length === 1) lines.push([...head("", ""), "", "", "", entry.oldFormat ? entry.message : "", "", "", "", ...tail]);
  // BOM: spreadsheets read the file as UTF-8 (umlauts in names and values)
  return "\uFEFF" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- HTML

export function html(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

const STYLE = `body{font-family:system-ui,sans-serif;margin:2rem;max-width:72rem;color:#222}
table{border-collapse:collapse;width:100%;margin:.5rem 0 1rem}th,td{border:1px solid #ccc;padding:.25rem .5rem;text-align:left;vertical-align:top}
th{background:#f3f3f3}td.v{font-family:ui-monospace,monospace;white-space:pre-wrap;word-break:break-word}
dl{display:grid;grid-template-columns:max-content 1fr;gap:.2rem 1rem}dt{font-weight:600}pre{white-space:pre-wrap;background:#f7f7f7;padding:.5rem}
.note{color:#555;font-size:.9em;margin-top:2rem}.cat{color:#555;font-style:italic}`;

export function commitExportHtml(x: CommitExport): string {
  const { entry } = x;
  const out: string[] = [
    "<!DOCTYPE html>",
    '<html lang="en"><head><meta charset="utf-8">',
    `<title>${html(entry.subject)}</title>`,
    `<style>${STYLE}</style></head><body>`,
    `<h1>${html(entry.subject)}</h1>`,
    "<dl>",
    `<dt>Commit</dt><dd><code>${html(entry.hash)}</code></dd>`,
    `<dt>File</dt><dd><code>${html(x.file)}</code></dd>`,
    `<dt>Author</dt><dd>${html(entry.author)}</dd>`,
    `<dt>Date</dt><dd>${html(entry.date)}</dd>`,
    `<dt>Signature</dt><dd>${html(signatureText(entry.signature))}</dd>`,
    ...(entry.reviewer ? [`<dt>Reviewed by</dt><dd>${html(entry.reviewer)}</dd>`] : []),
    "</dl>",
    "<h2>Reasons</h2>",
  ];
  if (entry.oldFormat) out.push("<p>Commit before reasons per tab — its message:</p>", `<pre>${html(entry.message)}</pre>`);
  else {
    out.push("<ul>");
    for (const r of entry.reasons) {
      const count = entry.changedTabs.find((c) => c.id === r.tab)?.count;
      const cats = r.categories.length ? ` <span class="cat">(${html(r.categories.map(categoryText).join(", "))})</span>` : "";
      out.push(`<li><strong>${html(r.label)}${count !== undefined ? ` (${count})` : ""}:</strong> ${html(reasonText(entry, r.text))}${cats}</li>`);
    }
    out.push("</ul>");
  }
  out.push("<h2>Changes of this commit</h2>");
  if (!x.changes) out.push("<p>The file could not be read at this commit.</p>");
  else {
    const prev = previousText(x.changes.previous);
    if (prev) out.push(`<p>${html(prev)}</p>`);
    if (x.changes.tabs.length === 0 && x.changes.previous.kind !== "unreadable") out.push("<p>No change of the analysis found.</p>");
    for (const tab of x.changes.tabs) {
      out.push(`<h3>${html(tab.label)} — ${html(countText(tab))}</h3>`);
      out.push("<table><thead><tr><th>Change</th><th>Record</th><th>Description</th><th>Field</th><th>Old value</th><th>New value</th></tr></thead><tbody>");
      for (const row of rowsOf({ tabs: [tab], previous: x.changes.previous }))
        out.push(
          `<tr><td>${html(row.type)}</td><td>${html(row.record)}</td><td>${html(row.description)}</td><td>${html(row.field)}</td><td class="v">${html(
            row.oldValue,
          )}</td><td class="v">${html(row.newValue)}</td></tr>`,
        );
      out.push("</tbody></table>");
    }
  }
  out.push(`<p class="note">${html(note(x))}</p>`, "</body></html>", "");
  return out.join("\n");
}

// ---------------------------------------------------------------- file

const MIME: Record<HistoryExportFormat, string> = {
  md: "text/markdown;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  html: "text/html;charset=utf-8",
};

/** The export of a commit as a file: name, content, MIME type. */
export function commitExportFile(x: CommitExport, format: HistoryExportFormat): { name: string; content: string; mime: string } {
  const base = x.file.split("/").pop()?.replace(/\.tara\.json$/, "") || "project";
  const safe = base.replace(/[^\p{L}\p{N}._-]+/gu, "_");
  const name = `${safe}-${x.entry.hash.slice(0, 8)}-changes.${format}`;
  const content = format === "md" ? commitExportMarkdown(x) : format === "csv" ? commitExportCsv(x) : commitExportHtml(x);
  return { name, content, mime: MIME[format] };
}
