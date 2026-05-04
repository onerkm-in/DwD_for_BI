/**
 * exportHelpers.test.ts — IDEA-044 Phase 1 MVP coverage.
 * CSV escaping, pipe-table extraction, filename safety, footer assembly.
 */
import { describe, it, expect } from "vitest";
import {
    rowsToCsv,
    extractFirstPipeTable,
    buildExportFilename,
    buildExportFooterRow,
    exportSectionAsCsv,
} from "../src/exportHelpers";

describe("rowsToCsv — RFC 4180 escaping", () => {
    it("emits header + rows with CRLF line endings", () => {
        const csv = rowsToCsv(["A", "B"], [["1", "2"], ["3", "4"]]);
        expect(csv).toBe("A,B\r\n1,2\r\n3,4\r\n");
    });

    it("quotes fields containing commas", () => {
        const csv = rowsToCsv(["X"], [["a,b,c"]]);
        expect(csv).toContain('"a,b,c"');
    });

    it("quotes fields containing newlines", () => {
        const csv = rowsToCsv(["X"], [["line1\nline2"]]);
        expect(csv).toContain('"line1\nline2"');
    });

    it("doubles internal double-quotes", () => {
        const csv = rowsToCsv(["X"], [['He said "hi"']]);
        expect(csv).toContain('"He said ""hi"""');
    });

    it("handles null / undefined as empty string", () => {
        const csv = rowsToCsv(["A", "B"], [[null, undefined]]);
        expect(csv).toContain(",\r\n");
    });

    it("coerces numbers to strings", () => {
        const csv = rowsToCsv(["A"], [[42], [3.14]]);
        expect(csv).toContain("42");
        expect(csv).toContain("3.14");
    });
});

describe("extractFirstPipeTable", () => {
    it("extracts a basic markdown table", () => {
        const md = `Some preamble.\n\n| Region | Sales |\n|--------|-------|\n| North  | 100   |\n| South  | 200   |\n\nTrailing prose.`;
        const t = extractFirstPipeTable(md);
        expect(t).not.toBeNull();
        expect(t!.headers).toEqual(["Region", "Sales"]);
        expect(t!.rows).toEqual([["North", "100"], ["South", "200"]]);
    });

    it("returns null when no table exists", () => {
        expect(extractFirstPipeTable("Just prose, no table here.")).toBeNull();
    });

    it("returns null when header has no separator row underneath", () => {
        expect(extractFirstPipeTable("| Header |\nJust prose.")).toBeNull();
    });

    it("stops at the first blank line after the table body", () => {
        const md = `| A |\n|---|\n| 1 |\n| 2 |\n\n| Other |\n|-------|\n| x |`;
        const t = extractFirstPipeTable(md);
        expect(t!.rows).toEqual([["1"], ["2"]]);
    });

    it("trims cell whitespace", () => {
        const md = `|  Region  |  Sales  |\n|----------|---------|\n|  North   |   100   |`;
        const t = extractFirstPipeTable(md);
        expect(t!.headers).toEqual(["Region", "Sales"]);
        expect(t!.rows).toEqual([["North", "100"]]);
    });
});

describe("buildExportFilename", () => {
    it("appends a YYYYMMDD-HHMM timestamp", () => {
        const f = buildExportFilename("category-mix", "csv");
        expect(f).toMatch(/^category-mix-\d{8}-\d{4}\.csv$/);
    });

    it("strips filesystem-hostile characters", () => {
        const f = buildExportFilename('weird/name:with*chars?<>"|', "csv");
        expect(f).not.toMatch(/[/:*?"<>|]/);
    });

    it("falls back to a safe default when base is empty", () => {
        const f = buildExportFilename("", "csv");
        expect(f.startsWith("ai-export-")).toBe(true);
    });

    it("caps base length at 60 chars", () => {
        const long = "x".repeat(200);
        const f = buildExportFilename(long, "csv");
        // base 60 + dash + 13-char timestamp + .csv
        expect(f.length).toBeLessThanOrEqual(60 + 1 + 13 + 4);
    });

    it("replaces spaces with dashes", () => {
        const f = buildExportFilename("Category Profitability", "csv");
        expect(f).toContain("Category-Profitability");
        expect(f).not.toContain(" ");
    });
});

describe("buildExportFooterRow — provenance/watermark", () => {
    it("starts with # comment marker so analytical tools can skip it", () => {
        const f = buildExportFooterRow({ sourceLabel: "sales", sectionTitle: "TRENDS" });
        expect(f.startsWith("#")).toBe(true);
    });

    it("includes source + section + ISO timestamp", () => {
        const f = buildExportFooterRow({ sourceLabel: "sales", sectionTitle: "TRENDS" });
        expect(f).toContain("sales");
        expect(f).toContain("TRENDS");
        expect(f).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
    });

    it("omits section field when not provided", () => {
        const f = buildExportFooterRow({ sourceLabel: "sales" });
        expect(f).not.toContain("Section:");
    });

    it("falls back to 'default' source label when not provided", () => {
        const f = buildExportFooterRow({});
        expect(f).toContain("default");
    });
});

describe("exportSectionAsCsv — orchestration", () => {
    // Stub document/URL so jsdom-less environments still pass; vitest-environment
    // is set per project config.
    it("returns false when body has no pipe table (caller should show toast)", () => {
        const ok = exportSectionAsCsv("Just prose here, no table to export.", {});
        expect(ok).toBe(false);
    });

    it("returns true when a table is present", () => {
        // Minimal jsdom shim: stub URL.createObjectURL + revokeObjectURL.
        const origCreate = (URL as any).createObjectURL;
        const origRevoke = (URL as any).revokeObjectURL;
        (URL as any).createObjectURL = () => "blob:test";
        (URL as any).revokeObjectURL = () => {};
        try {
            const md = `| Region | Sales |\n|--------|-------|\n| North  | 100   |`;
            const ok = exportSectionAsCsv(md, { sectionTitle: "REGIONS", sourceLabel: "sales" });
            expect(ok).toBe(true);
        } finally {
            (URL as any).createObjectURL = origCreate;
            (URL as any).revokeObjectURL = origRevoke;
        }
    });
});
