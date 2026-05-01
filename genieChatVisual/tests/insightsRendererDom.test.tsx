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
});
