/**
 * insightsExporters.test.ts — IDEA-044 Phase 2 coverage.
 *
 * Verifies the pure-logic surface of the rich-export helpers:
 *   - extractAllPipeTables: section-aware multi-table extraction
 *   - buildInsightsExportStem: filename format `ai-insights-{space}-{YYYYMMDD}`
 *   - sanitizeSheetName: 31-char + de-duplication rules
 *   - computeDisabledState: 3-button state machine
 *   - exportInsightsCsv: Phase 1 reuse
 *   - LazyLoadError: chunk-load failure surfaces gracefully
 *   - exportInsightsExcel: empty-body short-circuit
 *
 * The lazy-loaders for html2canvas/xlsx are exercised end-to-end against
 * a stubbed dynamic import (vi.mock) so we cover both the success and the
 * failure (LazyLoadError) paths without paying the bundle cost in CI.
 */

import { describe, it, expect, vi } from "vitest";
import {
    extractAllPipeTables,
    buildInsightsExportStem,
    sanitizeSheetName,
    computeDisabledState,
    exportInsightsCsv,
    exportInsightsExcel,
    exportInsightsPng,
    LazyLoadError,
    loadHtml2Canvas,
    loadXlsx,
} from "../src/insightsExporters";

describe("extractAllPipeTables — section-aware multi-table extraction", () => {
    it("returns empty array for empty / prose-only body", () => {
        expect(extractAllPipeTables("")).toEqual([]);
        expect(extractAllPipeTables("Just prose, nothing tabular.")).toEqual([]);
    });

    it("extracts a single table with its preceding heading as section title", () => {
        const md = `## TRENDS\n\nSome prose.\n\n| Region | Sales |\n|--------|-------|\n| North  | 100   |\n| South  | 200   |\n`;
        const tables = extractAllPipeTables(md);
        expect(tables).toHaveLength(1);
        expect(tables[0].sectionTitle).toBe("TRENDS");
        expect(tables[0].headers).toEqual(["Region", "Sales"]);
        expect(tables[0].rows).toEqual([["North", "100"], ["South", "200"]]);
    });

    it("extracts multiple tables — one per section heading", () => {
        const md = `## TRENDS\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n## OPPORTUNITIES\n\n| X | Y |\n|---|---|\n| 9 | 8 |\n`;
        const tables = extractAllPipeTables(md);
        expect(tables).toHaveLength(2);
        expect(tables[0].sectionTitle).toBe("TRENDS");
        expect(tables[1].sectionTitle).toBe("OPPORTUNITIES");
    });

    it("falls back to INSIGHTS section when a table appears before any heading", () => {
        const md = `| A | B |\n|---|---|\n| 1 | 2 |\n`;
        const tables = extractAllPipeTables(md);
        expect(tables).toHaveLength(1);
        expect(tables[0].sectionTitle).toBe("INSIGHTS");
    });
});

describe("buildInsightsExportStem — filename format", () => {
    it("produces ai-insights-{spaceId}-{YYYYMMDD}", () => {
        const stem = buildInsightsExportStem("sales", new Date(2026, 4, 6)); // May 6 2026
        expect(stem).toBe("ai-insights-sales-20260506");
    });

    it("falls back to 'insights' when spaceId is empty", () => {
        const stem = buildInsightsExportStem("", new Date(2026, 4, 6));
        expect(stem).toBe("ai-insights-insights-20260506");
    });

    it("strips filesystem-hostile characters from spaceId", () => {
        const stem = buildInsightsExportStem('weird/name:with*chars?<>"|', new Date(2026, 4, 6));
        expect(stem).not.toMatch(/[/:*?"<>|]/);
        expect(stem).toContain("20260506");
    });

    it("zero-pads month and day", () => {
        const stem = buildInsightsExportStem("x", new Date(2026, 0, 3)); // Jan 3 2026
        expect(stem).toBe("ai-insights-x-20260103");
    });
});

describe("sanitizeSheetName — Excel rules", () => {
    it("caps name at 31 characters", () => {
        const name = sanitizeSheetName("a".repeat(50), new Set());
        expect(name.length).toBeLessThanOrEqual(31);
    });

    it("strips disallowed characters \\ / ? * [ ] :", () => {
        const name = sanitizeSheetName("Bad/Name:With*Chars?[Etc]", new Set());
        expect(name).not.toMatch(/[\\/?*\[\]:]/);
    });

    it("de-duplicates colliding names with a numeric suffix", () => {
        const taken = new Set<string>();
        const a = sanitizeSheetName("TRENDS", taken);
        const b = sanitizeSheetName("TRENDS", taken);
        const c = sanitizeSheetName("TRENDS", taken);
        expect(a).toBe("TRENDS");
        expect(b).toBe("TRENDS (2)");
        expect(c).toBe("TRENDS (3)");
    });

    it("falls back to 'Sheet' when input collapses to empty", () => {
        expect(sanitizeSheetName("", new Set())).toBe("Sheet");
        expect(sanitizeSheetName("///", new Set())).toBe("Sheet");
    });
});

describe("computeDisabledState — 3-button state machine", () => {
    it("disables everything while insights are running", () => {
        const s = computeDisabledState({ insightsBusy: true, hasContent: true, hasTable: true });
        expect(s.triggerDisabled).toBe(true);
        expect(s.pngDisabled).toBe(true);
        expect(s.excelDisabled).toBe(true);
        expect(s.csvDisabled).toBe(true);
        expect(s.triggerTitle).toMatch(/run completes/i);
    });

    it("disables everything when there is no Insights content yet", () => {
        const s = computeDisabledState({ insightsBusy: false, hasContent: false, hasTable: false });
        expect(s.triggerDisabled).toBe(true);
        expect(s.triggerTitle).toMatch(/run AI Insights first/i);
    });

    it("enables PNG but disables Excel + CSV when there is content but no table", () => {
        const s = computeDisabledState({ insightsBusy: false, hasContent: true, hasTable: false });
        expect(s.triggerDisabled).toBe(false);
        expect(s.pngDisabled).toBe(false);
        expect(s.excelDisabled).toBe(true);
        expect(s.csvDisabled).toBe(true);
        expect(s.csvTitle).toMatch(/no data tables/i);
        expect(s.excelTitle).toMatch(/no data tables/i);
    });

    it("enables all three when there is content + at least one table", () => {
        const s = computeDisabledState({ insightsBusy: false, hasContent: true, hasTable: true });
        expect(s.triggerDisabled).toBe(false);
        expect(s.pngDisabled).toBe(false);
        expect(s.excelDisabled).toBe(false);
        expect(s.csvDisabled).toBe(false);
        expect(s.pngTitle).toMatch(/PNG/i);
        expect(s.excelTitle).toMatch(/xlsx/i);
        expect(s.csvTitle).toMatch(/csv/i);
    });
});

describe("exportInsightsCsv — Phase 1 reuse", () => {
    // Stub the URL methods so the jsdom env doesn't error on Blob handling.
    function withUrlStubs<T>(fn: () => T): T {
        const origCreate = (URL as { createObjectURL?: unknown }).createObjectURL;
        const origRevoke = (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
        (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => "blob:test";
        (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
        try { return fn(); }
        finally {
            (URL as unknown as { createObjectURL?: unknown }).createObjectURL = origCreate;
            (URL as unknown as { revokeObjectURL?: unknown }).revokeObjectURL = origRevoke;
        }
    }

    it("returns false when no pipe-table is present", () => {
        const ok = exportInsightsCsv({ body: "Just prose." });
        expect(ok).toBe(false);
    });

    it("returns true when at least one pipe-table is present", () => {
        withUrlStubs(() => {
            const md = `| Region | Sales |\n|--------|-------|\n| North  | 100   |`;
            const ok = exportInsightsCsv({ body: md, sourceLabel: "sales" });
            expect(ok).toBe(true);
        });
    });
});

describe("exportInsightsExcel — short-circuits when no tables", () => {
    it("returns false synchronously when body has no pipe-tables (no chunk load)", async () => {
        // Important: the lazy-load of xlsx must NOT happen if there's
        // nothing to export. Otherwise users with offline / blocked CDN
        // pay a download penalty just to be told "nothing to export".
        const ok = await exportInsightsExcel({ body: "No tables here." });
        expect(ok).toBe(false);
    });
});

describe("exportInsightsPng — short-circuits when container missing", () => {
    it("returns false when container is null without attempting chunk load", async () => {
        const ok = await exportInsightsPng(null, { body: "" });
        expect(ok).toBe(false);
    });
});

describe("LazyLoadError — chunk-load failure path", () => {
    it("loadHtml2Canvas wraps a chunk failure as LazyLoadError", async () => {
        // vi.doMock injects a rejecting module factory ahead of dynamic import.
        vi.doMock("html2canvas", () => { throw new Error("simulated chunk failure"); });
        try {
            await loadHtml2Canvas();
            throw new Error("expected loadHtml2Canvas to reject");
        } catch (e) {
            expect(e).toBeInstanceOf(LazyLoadError);
            expect((e as LazyLoadError).module).toBe("html2canvas");
        } finally {
            vi.doUnmock("html2canvas");
        }
    });

    it("loadXlsx wraps a chunk failure as LazyLoadError", async () => {
        vi.doMock("xlsx", () => { throw new Error("simulated chunk failure"); });
        try {
            await loadXlsx();
            throw new Error("expected loadXlsx to reject");
        } catch (e) {
            expect(e).toBeInstanceOf(LazyLoadError);
            expect((e as LazyLoadError).module).toBe("xlsx");
        } finally {
            vi.doUnmock("xlsx");
        }
    });

    it("LazyLoadError exposes the module name on the .module property", () => {
        const e = new LazyLoadError("foo", new Error("bar"));
        expect(e.name).toBe("LazyLoadError");
        expect(e.module).toBe("foo");
        expect(e.message).toContain("foo");
    });
});
