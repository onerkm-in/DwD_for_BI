// Wave 35 Phase 3 — sqlSectionRenderer vitest coverage.
// Pure-rendering tests for the KPI / Table / Chart variants of the
// Custom SQL Authoring Mode renderer. Uses react-dom/server to assert
// on the rendered HTML; no jsdom event handling needed.

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import {
    SqlSectionRenderer,
    formatNumber,
    computeKpiDelta,
    type SqlSectionResult,
} from "../src/sqlSectionRenderer";
import type { SqlSection } from "../src/sqlSection";

const baseKpi: SqlSection = {
    kind: "sql",
    title: "Revenue YTD",
    sql: "SELECT SUM(amount) FROM scoped_sales",
    resultRender: "kpi",
    format: { numberStyle: "currency" },
};
const baseTable: SqlSection = {
    kind: "sql",
    title: "Revenue by Region",
    sql: "SELECT region, SUM(amount) FROM scoped_sales GROUP BY region",
    resultRender: "table",
    format: { numberStyle: "compact" },
};
const baseChart: SqlSection = { ...baseTable, title: "Sales by Region", resultRender: "chart" };

describe("Wave 35 Phase 3 — formatNumber helper", () => {
    it("formats currency, percent, and compact styles", () => {
        expect(formatNumber(1234.5, { numberStyle: "currency" })).toMatch(/\$/);
        expect(formatNumber(4.2, { numberStyle: "percent" })).toMatch(/%/);
        const compact = formatNumber(1500000, { numberStyle: "compact" });
        // Locale-dependent — accept both 1.5M and 1,5 M shapes.
        expect(compact.length).toBeLessThanOrEqual(8);
    });

    it("handles null / undefined / empty / non-numeric gracefully", () => {
        expect(formatNumber(null, { numberStyle: "currency" })).toBe("—");
        expect(formatNumber(undefined, { numberStyle: "currency" })).toBe("—");
        expect(formatNumber("", { numberStyle: "currency" })).toBe("—");
        expect(formatNumber("abc", { numberStyle: "currency" })).toBe("abc");
    });
});

describe("Wave 35 Phase 3 — computeKpiDelta", () => {
    it("derives a delta from 2 numeric columns in row 0 (current, prior)", () => {
        const result = computeKpiDelta([[100, 80]], ["current", "prior"]);
        expect(result.delta).toBe(20);
        expect(result.direction).toBe("up");
        expect(result.prior).toBe(80);
    });

    it("derives a delta from row 0 vs row 1 with one numeric column", () => {
        const result = computeKpiDelta([[100], [120]], ["amount"]);
        expect(result.delta).toBe(-20);
        expect(result.direction).toBe("down");
    });

    it("returns null when no numeric column exists", () => {
        const result = computeKpiDelta([["A", "B"]], ["x", "y"]);
        expect(result.delta).toBe(null);
    });

    it("returns flat when current === prior", () => {
        const result = computeKpiDelta([[50, 50]], ["c", "p"]);
        expect(result.direction).toBe("flat");
    });
});

describe("Wave 35 Phase 3 — SqlSectionRenderer KPI variant", () => {
    it("renders the first numeric scalar as the big-number value", () => {
        const result: SqlSectionResult = { columns: ["total"], rows: [[123456]] };
        // en-US locale forces predictable grouping (`$123,456.00`) so the
        // assertion isn't sensitive to the host's regional settings.
        const html = renderToStaticMarkup(<SqlSectionRenderer section={baseKpi} result={result} locale="en-US" />);
        expect(html).toContain('data-result-render="kpi"');
        expect(html).toContain("Revenue YTD");
        expect(html).toMatch(/\$/);
        expect(html).toContain("123,456");
    });

    it("renders a delta arrow when showPriorPeriodDelta is on and 2 numeric cols exist", () => {
        const section: SqlSection = { ...baseKpi, format: { numberStyle: "currency", showPriorPeriodDelta: true } };
        const result: SqlSectionResult = { columns: ["current", "prior"], rows: [[100, 80]] };
        const html = renderToStaticMarkup(<SqlSectionRenderer section={section} result={result} />);
        expect(html).toContain("▲");
        expect(html).toContain('data-trend-direction="up"');
        expect(html).toContain("(25.0%)");
    });

    it("renders an empty placeholder when no rows are returned", () => {
        const html = renderToStaticMarkup(<SqlSectionRenderer section={baseKpi} result={{ columns: [], rows: [] }} />);
        expect(html).toContain("(no rows)");
        expect(html).toContain("—");
    });

    it("renders a loading skeleton when loading=true", () => {
        const html = renderToStaticMarkup(<SqlSectionRenderer section={baseKpi} result={null} loading />);
        expect(html).toMatch(/aria-busy="true"/);
        expect(html).toContain("Running Revenue YTD");
    });

    it("renders an error card when the result.error is non-empty", () => {
        const html = renderToStaticMarkup(
            <SqlSectionRenderer section={baseKpi} result={{ columns: [], rows: [], error: "Table not found" }} />
        );
        expect(html).toContain("Table not found");
        expect(html).toMatch(/role="alert"/);
    });
});

describe("Wave 35 Phase 3 — SqlSectionRenderer Table variant", () => {
    it("renders columns + rows + section title and caps to 25 rows", () => {
        const rows = Array.from({ length: 40 }, (_, i) => [`Region ${i}`, i * 1000]);
        const result: SqlSectionResult = { columns: ["region", "total"], rows };
        const html = renderToStaticMarkup(<SqlSectionRenderer section={baseTable} result={result} />);
        expect(html).toContain('data-result-render="table"');
        expect(html).toContain("Revenue by Region");
        expect(html).toContain("Region 0");
        // Should NOT contain the 40th row since we cap at 25.
        expect(html).not.toContain("Region 35");
        expect(html).toContain("Showing 25 of 40 rows");
    });

    it("flags truncation footer when result.truncated=true", () => {
        const result: SqlSectionResult = { columns: ["x"], rows: [[1]], truncated: true };
        const html = renderToStaticMarkup(<SqlSectionRenderer section={baseTable} result={result} />);
        expect(html).toContain("truncated at preview cap");
    });
});

describe("Wave 35 Phase 3 — SqlSectionRenderer Chart variant", () => {
    it("renders horizontal bars for one categorical + one numeric column", () => {
        const result: SqlSectionResult = {
            columns: ["region", "total"],
            rows: [["West", 100], ["East", 60], ["North", 30]],
        };
        const html = renderToStaticMarkup(<SqlSectionRenderer section={baseChart} result={result} />);
        expect(html).toContain('data-result-render="chart"');
        expect(html).toContain("West");
        expect(html).toContain("North");
        expect(html).toContain("gn-sql-chart-bar-fill");
    });

    it("falls back to a table when shape is not bar-friendly (>1 numeric col)", () => {
        const result: SqlSectionResult = {
            columns: ["region", "current", "prior", "delta"],
            rows: [["West", 100, 80, 20]],
        };
        const html = renderToStaticMarkup(<SqlSectionRenderer section={baseChart} result={result} />);
        expect(html).toContain("Switch");
        expect(html).toContain("Setup");
    });
});
