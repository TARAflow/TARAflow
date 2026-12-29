// R-17 step 4a, fourth review of the other instance (2026-12-28): the history
// loads more commits by asking for more (--max-count grows by a page), never
// with --skip — with --follow git skips commits of the repository and lost
// the rename; the list is replaced, not pieced together.

import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useAuditHistory } from "features/audit/hooks/useAuditHistory";
import { HISTORY_PAGE } from "features/audit/services/audit-history";

const record = (i: number) =>
  `\u001e${String(i).padStart(40, "0")}\u001fAnn\u001f2026-12-28T10:00:00Z\u001fN\u001f[TARA] Round ${i}\n\nAffected-Phases: Risks\nBatch-Size: 1\nAuthor: Ann\nDate: 2026-12-28T10:00:00Z\u001f\u0000\nm.tara.json\u0000`;

describe("useAuditHistory — paging", () => {
  it("first the newest page, then the newest two pages — no --skip, the list replaced", async () => {
    const total = HISTORY_PAGE + 10;
    const raw = vi.fn(async (args: string[]) => {
      const max = Number(args.find((a) => a.startsWith("--max-count="))!.split("=")[1]);
      const n = Math.min(max, total);
      return { success: true, data: Array.from({ length: n }, (_, k) => record(total - k)).join("") };
    });
    const { result } = renderHook(() =>
      useAuditHistory({ raw, repoRoot: "/repo", filePath: "/repo/m.tara.json", migrate: (b, a) => ({ before: b as never, after: a as never }) }),
    );
    await waitFor(() => expect(result.current.entries).toHaveLength(HISTORY_PAGE));
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.entries).toHaveLength(total));
    expect(result.current.hasMore).toBe(false);
    expect(result.current.entries[0].round).toBe(`Round ${total}`);
    expect(result.current.entries[total - 1].round).toBe("Round 1");
    expect(new Set(result.current.entries.map((e) => e.hash)).size).toBe(total);
    expect(raw.mock.calls.map((c) => c[0].find((a: string) => a.startsWith("--max-count=")))).toEqual([
      `--max-count=${HISTORY_PAGE}`,
      `--max-count=${2 * HISTORY_PAGE}`,
    ]);
    expect(raw.mock.calls.some((c) => c[0].some((a: string) => a.startsWith("--skip")))).toBe(false);
    expect(result.current.entries[0].path).toBe("m.tara.json");
  });

  it("a failed read keeps the list and says so (review 2026-12-28)", async () => {
    let fail = false;
    const raw = vi.fn(async (args: string[]) =>
      // the repository has commits: rev-parse HEAD answers, so a failed log is an error
      args[0] === "rev-parse"
        ? { success: true, data: "abc\n" }
        : fail
          ? { success: false, error: "fatal: unable to read" }
          : { success: true, data: Array.from({ length: HISTORY_PAGE }, (_, k) => record(HISTORY_PAGE - k)).join("") },
    );
    const { result } = renderHook(() =>
      useAuditHistory({ raw, repoRoot: "/repo", filePath: "/repo/m.tara.json", migrate: (b, a) => ({ before: b as never, after: a as never }) }),
    );
    await waitFor(() => expect(result.current.entries).toHaveLength(HISTORY_PAGE));
    fail = true;
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.error).toBe("fatal: unable to read"));
    expect(result.current.entries).toHaveLength(HISTORY_PAGE);
    expect(result.current.hasMore).toBe(true);
    // the next try asks for the same page again
    fail = false;
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.error).toBeNull());
    const logCalls = raw.mock.calls.map((c) => c[0]).filter((args) => args[0] === "log");
    expect(logCalls.map((args) => args.find((a) => a.startsWith("--max-count=")))).toEqual([
      `--max-count=${HISTORY_PAGE}`,
      `--max-count=${2 * HISTORY_PAGE}`,
      `--max-count=${2 * HISTORY_PAGE}`,
    ]);
  });
});
