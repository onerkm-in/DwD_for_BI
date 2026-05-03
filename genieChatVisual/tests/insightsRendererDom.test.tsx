import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { __insightsRenderForTest } from '../src/visual';

describe('insights renderer DOM output', () => {
    it('renders a lower-is-better KPI decrease with favorable semantic tone', () => {
        const body = [
            '| KPI | Current | Prior | Delta | Status |',
            '| --- | --- | --- | --- | --- |',
            '| Return Rate | 4.2% | 4.9% | ▼ ▼ -0.7pp | 🟢 Good |'
        ].join('\n');

        const html = renderToStaticMarkup(<>{__insightsRenderForTest.renderSectionBody(body, 'KPI SNAPSHOT')}</>);

        expect(html).toContain('gn-kpi-tile--good');
        expect(html).toContain('gn-kpi-tile-delta--good');
        expect(html).toContain('gn-kpi-tile-delta--plain');
        expect(html).toContain('data-trend-direction="down"');
        expect(html).toContain('data-status-tone="good"');
        expect(html).not.toContain('▼ ▼');
    });

    it('uses the structured metric map when the KPI status cell is missing semantics', () => {
        const body = [
            '| KPI | Current | Prior | Delta | Status |',
            '| --- | --- | --- | --- | --- |',
            '| Return Rate | 4.2% | 4.9% | ▼ -0.7pp |  |'
        ].join('\n');

        const html = renderToStaticMarkup(<>{__insightsRenderForTest.renderSectionBody(body, 'KPI SNAPSHOT', {
            metricDirectionsJson: '[{"name":"Return Rate","higherIsBetter":false}]'
        })}</>);

        expect(html).toContain('gn-kpi-tile--good');
        expect(html).toContain('data-source="visual"');
        expect(html).toContain('lower is favorable');
    });

    it('wraps wide insight tables and suppresses duplicate row-level status pills', () => {
        const body = [
            '| Metric | Current | Prior | Delta | Status | Owner |',
            '| --- | --- | --- | --- | --- | --- |',
            '| Return Rate | 4.2% | 4.9% | 🟢 ▼ -0.7pp | 🟢 Good | Ops |'
        ].join('\n');

        const html = renderToStaticMarkup(<>{__insightsRenderForTest.renderSectionBody(body, 'SCORECARD')}</>);

        expect(html).toContain('gn-insights-table-wrap gn-insights-table-wrap--wide');
        expect(html).toContain('gn-status-chip gn-status-chip--good');
        expect(html).not.toContain('gn-cell-pill gn-cell-pill--good');
        expect(html).not.toContain('🟢');
    });

    it('50.E — de-dupes identical generic table rows and keeps the bolded copy', () => {
        const body = [
            '| Region | Sales |',
            '| --- | --- |',
            '| West | $10.00 |',
            '| **West** | **$10.00** |',
            '| East | $5.00 |'
        ].join('\n');

        const html = renderToStaticMarkup(<>{__insightsRenderForTest.renderSectionBody(body, 'REGIONAL BREAKDOWN')}</>);

        expect((html.match(/<tbody><tr/g) ?? []).length).toBe(1);
        expect((html.match(/<tr/g) ?? []).length).toBe(3);
        expect(html).toContain('<strong>West</strong>');
    });

    it('50.E — de-dupes KPI tile rows before rendering', () => {
        const body = [
            '| KPI | Current | Prior | Delta | Status |',
            '| --- | --- | --- | --- | --- |',
            '| Sales | $10.00 | $8.00 | ▲ +25.00% | 🟢 Good |',
            '| **Sales** | **$10.00** | **$8.00** | **▲ +25.00%** | **🟢 Good** |'
        ].join('\n');

        const html = renderToStaticMarkup(<>{__insightsRenderForTest.renderSectionBody(body, 'KPI SNAPSHOT')}</>);

        expect((html.match(/gn-kpi-tile /g) ?? []).length).toBe(1);
        expect(html).toContain('<strong>Sales</strong>');
    });

    // L2 — neutral pill for "no change" markers (▪/■/●/flat/unchanged).
    describe('flat-direction pill (L2)', () => {
        it('pills a flat-glyph + number ("▪ 0.13")', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Profit Margin ▪ 0.13 (no change YoY)', 'TRENDS')}</>
            );
            expect(html).toContain('gn-trend-pill gn-trend-flat');
            // Pill carries the number, not the bare ▪ glyph in the rendered surface.
            expect(html).toContain('0.13');
        });

        it('pills a flat-word + number ("flat 0%")', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Order count flat 0% YoY', 'TRENDS')}</>
            );
            expect(html).toContain('gn-trend-pill gn-trend-flat');
            expect(html).toContain('0%');
            // The "flat" word stays as plain text BEFORE the pill.
            expect(html.indexOf('flat')).toBeLessThan(html.indexOf('gn-trend-flat'));
        });

        it('pills "unchanged 0pp" with the same neutral tone', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Margin unchanged 0pp YoY', 'TRENDS')}</>
            );
            expect(html).toContain('gn-trend-pill gn-trend-flat');
            expect(html).toContain('0pp');
        });

        it('does not pill in suppressed sections (RECOMMENDED ACTIONS)', () => {
            // RECOMMENDED ACTIONS is in SECTIONS_WITHOUT_TREND_PILLS; the same input should pass through.
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Order count flat 0% YoY', 'RECOMMENDED ACTIONS')}</>
            );
            expect(html).not.toContain('gn-trend-flat');
        });
    });
});
