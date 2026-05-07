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

    describe('Wave 24 — metric-direction context for trend pill colours', () => {
        // Lower-is-better ruleset: Return Rate ▼ should be GREEN (good),
        // ▲ should be RED (bad). Higher-is-better Sales keeps physical mapping.
        const rules = JSON.stringify([
            { name: 'Return Rate', higherIsBetter: false, aliases: ['Returns %'] },
            { name: 'Days to Ship', higherIsBetter: false },
            { name: 'Sales', higherIsBetter: true },
        ]);

        describe('metricNameBeforePill heuristic', () => {
            it('extracts the noun phrase right before the pill index', () => {
                const text = 'Return Rate ▼ -5.6%';
                const idx = text.indexOf('▼');
                const got = __insightsRenderForTest.metricNameBeforePill(text, idx);
                expect(got.toLowerCase()).toContain('return rate');
            });

            it('drops generic verbs and connectives like "increased by"', () => {
                const text = 'Sales increased by 12.3%';
                const idx = text.length - 5;
                const got = __insightsRenderForTest.metricNameBeforePill(text, idx);
                expect(got.toLowerCase()).toContain('sales');
            });

            it('returns empty string when there is nothing meaningful before', () => {
                const got = __insightsRenderForTest.metricNameBeforePill('▼ -5%', 0);
                expect(got).toBe('');
            });
        });

        describe('pillColorClass: lower-is-better metrics invert COLOR but not glyph', () => {
            it('Return Rate ▼ -5% → green (gn-trend-up) because lower is good', () => {
                const text = 'Return Rate ▼ -5.6%';
                const idx = text.indexOf('▼');
                const cls = __insightsRenderForTest.pillColorClass('down', text, idx, '-5.6%', { structured: rules });
                expect(cls).toBe('gn-trend-pill gn-trend-up');
            });

            it('Return Rate ▲ +5% → red (gn-trend-down) because higher is bad', () => {
                const text = 'Return Rate ▲ +5.6%';
                const idx = text.indexOf('▲');
                const cls = __insightsRenderForTest.pillColorClass('up', text, idx, '+5.6%', { structured: rules });
                expect(cls).toBe('gn-trend-pill gn-trend-down');
            });

            it('Days to Ship ▼ -1 day → green (gn-trend-up)', () => {
                const text = 'Days to Ship ▼ -1.2';
                const idx = text.indexOf('▼');
                const cls = __insightsRenderForTest.pillColorClass('down', text, idx, '-1.2', { structured: rules });
                expect(cls).toBe('gn-trend-pill gn-trend-up');
            });
        });

        describe('pillColorClass: higher-is-better metrics keep physical mapping', () => {
            it('Sales ▲ +12% → green (gn-trend-up) — no inversion needed', () => {
                const text = 'Sales ▲ +12%';
                const cls = __insightsRenderForTest.pillColorClass('up', text, text.indexOf('▲'), '+12%', { structured: rules });
                expect(cls).toBe('gn-trend-pill gn-trend-up');
            });

            it('Sales ▼ -8% → red (gn-trend-down)', () => {
                const text = 'Sales ▼ -8%';
                const cls = __insightsRenderForTest.pillColorClass('down', text, text.indexOf('▼'), '-8%', { structured: rules });
                expect(cls).toBe('gn-trend-pill gn-trend-down');
            });
        });

        describe('pillColorClass: no rules / no match → falls back to physical direction', () => {
            it('without rules, ▼ stays red regardless of metric name', () => {
                const cls = __insightsRenderForTest.pillColorClass('down', 'Return Rate ▼ -5%', 12, '-5%', undefined);
                expect(cls).toBe('gn-trend-pill gn-trend-down');
            });

            it('with rules but unmatched metric name, falls back to physical', () => {
                const text = 'Order Count ▼ -3';
                const cls = __insightsRenderForTest.pillColorClass('down', text, text.indexOf('▼'), '-3', { structured: rules });
                expect(cls).toBe('gn-trend-pill gn-trend-down');
            });

            it('flat direction never inverts (no semantic tone applies)', () => {
                const cls = __insightsRenderForTest.pillColorClass('flat', 'Return Rate flat 0%', 12, '0%', { structured: rules });
                expect(cls).toBe('gn-trend-pill gn-trend-flat');
            });
        });

        describe('pillColorClass: legacy free-text rules are honoured', () => {
            it('honours "Return Rate lower is better" prose rule', () => {
                const text = 'Return Rate ▼ -5%';
                const cls = __insightsRenderForTest.pillColorClass('down', text, text.indexOf('▼'), '-5%', {
                    legacy: 'Return Rate lower is better. Days to Ship lower is better.'
                });
                expect(cls).toBe('gn-trend-pill gn-trend-up');
            });
        });

        describe('inlineFormat end-to-end with metric rules', () => {
            it('renders Return Rate ▼ as green pill via metricRules', () => {
                const html = renderToStaticMarkup(
                    <>{__insightsRenderForTest.inlineFormat('Return Rate ▼ -5.6% YoY', 'TRENDS', { structured: rules })}</>
                );
                expect(html).toContain('gn-trend-up');
                expect(html).not.toContain('gn-trend-down');
            });

            it('renders Sales ▼ as red pill (higher-is-better, normal mapping)', () => {
                const html = renderToStaticMarkup(
                    <>{__insightsRenderForTest.inlineFormat('Sales ▼ -8% YoY', 'TRENDS', { structured: rules })}</>
                );
                expect(html).toContain('gn-trend-down');
            });

            it('without metricRules, pill colour follows physical direction', () => {
                const html = renderToStaticMarkup(
                    <>{__insightsRenderForTest.inlineFormat('Return Rate ▼ -5.6%', 'TRENDS')}</>
                );
                // Falls back to physical: ▼ → gn-trend-down
                expect(html).toContain('gn-trend-down');
            });
        });
    });

    describe('Wave 26 + 27 — RECOMMENDED ACTIONS data-dump detector', () => {
        // Hits the renderSectionBody early-return path that flags non-imperative
        // numbered items with a yellow incomplete-section badge.

        it('flags a data-dump (numbered items leading with noun + colon)', () => {
            const body = [
                '1. **East - Technology - Home Office:** 29.61% margin, $17,709.07 profit, 84 orders',
                '2. **West - Office Supplies - Consumer:** 23.01% margin, $25,334.37 profit, 601 orders',
            ].join('\n');
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody(body, 'RECOMMENDED ACTIONS')}</>
            );
            expect(html).toContain('gn-insights-incomplete');
            expect(html).toContain('data summary');
        });

        it('does NOT flag when items lead with imperative verbs', () => {
            const body = [
                '1. Reallocate marketing budget from Furniture to Technology to lift portfolio margin by ~1pp.',
                '2. Audit Furniture pricing in Central region; aim to recover 2pp by Q4.',
                '3. Pilot a Consumer-segment retention offer in West to defend the leading order base.',
            ].join('\n');
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody(body, 'RECOMMENDED ACTIONS')}</>
            );
            expect(html).not.toContain('gn-insights-incomplete');
        });

        it('Wave 27 — recognises Negotiate / Execute / Establish / Trial / Migrate / Refactor / Communicate', () => {
            const verbs = ['Negotiate', 'Execute', 'Establish', 'Validate', 'Trial', 'Sunset', 'Migrate', 'Refactor', 'Communicate', 'Accelerate', 'Simplify', 'Automate'];
            for (const v of verbs) {
                const body = `1. ${v} the Furniture pricing review by end of quarter.`;
                const html = renderToStaticMarkup(
                    <>{__insightsRenderForTest.renderSectionBody(body, 'RECOMMENDED ACTIONS')}</>
                );
                expect(html).not.toContain('gn-insights-incomplete');
            }
        });

        it('Wave 27 — recognises adverb prefix before verb ("Aggressively reallocate…")', () => {
            const body = '1. Aggressively reallocate Furniture margin headroom into Technology.';
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody(body, 'RECOMMENDED ACTIONS')}</>
            );
            expect(html).not.toContain('gn-insights-incomplete');
        });

        it('Wave 27 — recognises bold-wrapped verb "1. **Reallocate** budget…"', () => {
            const body = '1. **Reallocate** marketing budget from Furniture to Technology.';
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody(body, 'RECOMMENDED ACTIONS')}</>
            );
            expect(html).not.toContain('gn-insights-incomplete');
        });

        it('Wave 27 — handles `1:` `(1)` `[1]` numbered-list variants', () => {
            const variants = [
                '1: Audit pricing across Central Furniture.',
                '(1) Pilot a retention offer in West.',
                '[1] Reallocate spend from low-margin segments.',
            ];
            for (const body of variants) {
                const html = renderToStaticMarkup(
                    <>{__insightsRenderForTest.renderSectionBody(body, 'RECOMMENDED ACTIONS')}</>
                );
                expect(html).not.toContain('gn-insights-incomplete');
            }
        });

        it('does NOT flag when title is not an ACTIONS variant', () => {
            const body = '1. **Region Central:** Sales $24K, Profit -$1.4K';
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody(body, 'CATEGORY MIX')}</>
            );
            // Data dumps in CATEGORY MIX are LEGITIMATE — only ACTIONS sections trip the flag.
            expect(html).not.toContain('gn-insights-incomplete');
        });

        it('Wave 27 — ACTIONS detector takes precedence over assumption-only badge', () => {
            // Body has both: Assumption: line AND a data-dump bullet. Should
            // get the more specific ACTIONS data-dump message, not the
            // generic assumption-only one.
            const body = [
                'Assumption: combined view across regions.',
                '1. **Region Central:** Sales $24K, Profit -$1.4K',
                '2. **Region East:** Sales $213K, Profit $33K',
            ].join('\n');
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody(body, 'RECOMMENDED ACTIONS')}</>
            );
            expect(html).toContain('data summary');
            expect(html).not.toContain('assumption note but no analysis');
        });
    });

    describe('Wave 29 cycle 2 — assumption-only false-positive guard', () => {
        // Pre-fix: an OPPORTUNITIES section with "Assumption: ...\n\nBottom Line:
        // $124K sales growth..." was wrongly flagged. Now: only fires if there's
        // literally ONE meaningful line.

        it('does NOT badge when Assumption is followed by a substantive paragraph', () => {
            const body = [
                'Assumption: combined view across all regions, categories, and segments for 2017 vs 2016.',
                '',
                'Bottom Line: **Total Sales grew by $124,009.66 (+20.36%) to $733,215.26** and **Total Profit increased by $11,644.10 (+14.24%) to $93,439.27**. The strong sales and profit growth are offset by a slight drop in margin.',
            ].join('\n');
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody(body, 'OPPORTUNITIES')}</>
            );
            expect(html).not.toContain('assumption note but no analysis');
            // Body content actually rendered
            expect(html).toContain('Bottom Line');
        });

        it('STILL badges when Assumption is the only line in the body', () => {
            const body = 'Assumption: combined view across categories.';
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody(body, 'CATEGORY MIX')}</>
            );
            expect(html).toContain('assumption note but no analysis');
        });

        it('STILL badges when Note: or Caveat: is the only line', () => {
            const a = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody('Note: data not available.', 'TRENDS')}</>
            );
            const b = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderSectionBody('Caveat: figures rounded.', 'RISKS')}</>
            );
            expect(a).toContain('assumption note but no analysis');
            expect(b).toContain('assumption note but no analysis');
        });
    });

    describe('Wave 29 cycle 2 — yellow emoji 🟡 maps to FLAT pill (not green up)', () => {
        // Pre-fix: 🟢→up, 🔴→down, 🟡→up (fallback). A 🟡 13.43% → 🟡 12.74%
        // pair was rendering as TWO green ▲ pills, suggesting both went up
        // (false). Now: 🟡 → flat (neutral grey, flat glyph).

        it('🟡 yellow emoji renders as gn-trend-flat pill', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Profit margin at 🟡 12.74%', 'TRENDS')}</>
            );
            expect(html).toContain('gn-trend-flat');
            expect(html).not.toContain('gn-trend-up');
            expect(html).not.toContain('gn-trend-down');
        });

        it('🟢 green still renders as gn-trend-up', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Profit margin at 🟢 17.51%', 'TRENDS')}</>
            );
            expect(html).toContain('gn-trend-up');
            expect(html).not.toContain('gn-trend-flat');
        });

        it('🔴 red still renders as gn-trend-down', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Profit margin at 🔴 -5.35%', 'TRENDS')}</>
            );
            expect(html).toContain('gn-trend-down');
            expect(html).not.toContain('gn-trend-flat');
        });

        it('mixed 🟡/🟢/🔴 in the same line each get the correct tone', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Margins: 🔴 -5%, 🟡 8%, 🟢 17%', 'TRENDS')}</>
            );
            expect(html).toContain('gn-trend-down');
            expect(html).toContain('gn-trend-flat');
            expect(html).toContain('gn-trend-up');
        });
    });

    describe('Wave 33 — trend pill consistency (rule + delta / rule no-delta / no rule / fuzzy / opt-out / mixed)', () => {
        const RULES = JSON.stringify([
            { name: 'Sales', higherIsBetter: true, aliases: ['Net Sales'] },
            { name: 'Return Rate', higherIsBetter: false },
            { name: 'Margin', higherIsBetter: true },
        ]);

        // Case 1: rule-match + delta → directional pill + arrow + colour (existing happy path).
        it('Wave 33 case 1 — rule-match + delta renders directional pill with arrow + colour', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Sales ▲ +12.4% YoY', 'TRENDS', { structured: RULES })}</>
            );
            expect(html).toContain('gn-trend-pill');
            expect(html).toContain('gn-trend-up');
            // Arrow icon path (TrendPyramid up = M6 1 …) is present for directional pill.
            expect(html).toMatch(/<path[^>]*d="M6 1/);
            // Not the neutral fallback pill.
            expect(html).not.toContain('data-pill-source="neutral-fallback"');
        });

        // Case 2: rule-match + NO delta → neutral pill (grey, no arrow, dotted underline).
        it('Wave 33 case 2 — rule-match without prior-period delta renders NEUTRAL pill', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Sales: $12.4K this period', 'CUSTOMER PULSE', { structured: RULES })}</>
            );
            expect(html).toContain('gn-trend-pill');
            expect(html).toContain('gn-trend-flat');
            expect(html).toContain('data-pill-source="neutral-fallback"');
            expect(html).toContain('$12.4K');
            // No directional up/down classes on the neutral fallback.
            expect(html).not.toContain('gn-trend-up');
            expect(html).not.toContain('gn-trend-down');
        });

        // Case 3: NO matching rule + no delta → plain text (no pill at all).
        it('Wave 33 case 3 — no rule match and no delta renders plain text (no pill)', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Headcount: 47 today', 'TEAM SNAPSHOT', { structured: RULES })}</>
            );
            expect(html).not.toContain('gn-trend-pill');
            // The body text still flows through unchanged.
            expect(html).toContain('Headcount');
            expect(html).toContain('47');
        });

        // Case 4: fuzzy alias match (`YoY %`) → low-confidence neutral pill via pillColorClass path.
        it('Wave 33 case 4 — fuzzy alias (YoY %) on an unmatched metric returns neutral pill colour class', () => {
            // Use the colour-class helper directly so we exercise the fuzzy branch
            // independent of the regex match shape. Metric name "YoY %" is NOT in
            // RULES, but matches the FUZZY_METRIC_ALIASES list.
            const text = 'YoY % ▲ +5.2%';
            const idx = text.indexOf('▲');
            const cls = __insightsRenderForTest.pillColorClass('up', text, idx, '+5.2%', { structured: RULES });
            expect(cls).toBe('gn-trend-pill gn-trend-flat');
            // Standalone helper should also flag the alias.
            expect(__insightsRenderForTest.matchesFuzzyAlias('YoY %')).toBe(true);
            expect(__insightsRenderForTest.matchesFuzzyAlias('Change vs Plan')).toBe(true);
            expect(__insightsRenderForTest.matchesFuzzyAlias('Sales')).toBe(false);
        });

        // Case 5: per-section opt-out via disabledSections → no pills emitted at all.
        it('Wave 33 case 5 — disableTrendPills opt-out hides pills for the flagged section', () => {
            const disabled = new Set<string>(['CUSTOMER PULSE']);
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Sales ▲ +12.4% YoY', 'CUSTOMER PULSE', {
                    structured: RULES,
                    disabledSections: disabled
                })}</>
            );
            expect(html).not.toContain('gn-trend-pill');
            // Same input WITHOUT the opt-out still renders a pill — sanity check.
            const htmlOn = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat('Sales ▲ +12.4% YoY', 'CUSTOMER PULSE', { structured: RULES })}</>
            );
            expect(htmlOn).toContain('gn-trend-pill');
        });

        // Case 6: mixed section — both flagged (rule-match) and unflagged (no rule, no delta) values
        // in the same line render consistently: rule-known value gets a pill, unknown stays plain.
        it('Wave 33 case 6 — mixed values: rule-known value pills, unknown name stays plain', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.inlineFormat(
                    'Margin: 18.4% across cohorts and Headcount: 47 across teams.',
                    'PERFORMANCE PULSE',
                    { structured: RULES }
                )}</>
            );
            // "Margin" matches a rule → neutral pill on 18.4%.
            expect(html).toContain('gn-trend-pill');
            expect(html).toContain('gn-trend-flat');
            expect(html).toContain('data-pill-source="neutral-fallback"');
            expect(html).toContain('18.4%');
            // "Headcount" is not in the ruleset → 47 stays unpilled (and is also
            // not a measurement number, so doubly safe).
            expect(html).toContain('Headcount');
            // Only ONE pill in the output.
            expect((html.match(/gn-trend-pill/g) || []).length).toBe(1);
        });

        // Bonus: helper-level test — extractRuleMetricNames sorts longest-first
        // and includes aliases (regression cover for the substring-priority bug).
        it('Wave 33 helper — extractRuleMetricNames returns names + aliases sorted longest-first', () => {
            const names = __insightsRenderForTest.extractRuleMetricNames(RULES);
            expect(names).toContain('Sales');
            expect(names).toContain('Net Sales');
            expect(names).toContain('Return Rate');
            // Multi-word names ordered before their substrings.
            const idxNet = names.indexOf('Net Sales');
            const idxSales = names.indexOf('Sales');
            expect(idxNet).toBeLessThan(idxSales);
        });
    });

    // ── Wave 37 — viewer-side AI Insights section visibility filter ─────────

    describe('Wave 37 — viewer-side section visibility filter', () => {
        const SAMPLE = [
            '## HEADLINE',
            'Sales hit $1.2M, +12% vs prior period.',
            '',
            '## TRENDS',
            '- Sales up 12% YoY',
            '',
            '## CUSTOMER PULSE',
            'NPS 42 (▬ flat).',
            '',
            '## RISKS',
            '- Concentration in top 3 accounts.',
        ].join('\n');

        it('case 8 — render-time skip respects the visibility set', () => {
            const visible = new Set(['HEADLINE', 'TRENDS']);
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderInsightsSections(SAMPLE, { visibleSectionTitles: visible })}</>
            );
            expect(html).toContain('data-section="HEADLINE"');
            expect(html).toContain('data-section="TRENDS"');
            expect(html).not.toContain('data-section="CUSTOMER PULSE"');
            expect(html).not.toContain('data-section="RISKS"');
        });

        it('case 8b — null visibleSectionTitles renders every section (default behaviour)', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderInsightsSections(SAMPLE, { visibleSectionTitles: null })}</>
            );
            expect(html).toContain('data-section="HEADLINE"');
            expect(html).toContain('data-section="TRENDS"');
            expect(html).toContain('data-section="CUSTOMER PULSE"');
            expect(html).toContain('data-section="RISKS"');
        });

        it('case 8c — empty visibleSectionTitles set hides every section (no cards rendered)', () => {
            const html = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderInsightsSections(SAMPLE, { visibleSectionTitles: new Set() })}</>
            );
            // The wrapper still renders, but no section cards inside it.
            expect(html).not.toContain('data-section="HEADLINE"');
            expect(html).not.toContain('data-section="TRENDS"');
            expect(html).not.toContain('data-section="CUSTOMER PULSE"');
            expect(html).not.toContain('data-section="RISKS"');
        });

        it('case 11 — visibility filter is applied AFTER content arrives, so toggling is instant from the same payload', () => {
            // Simulate: the AI prompt already RAN and produced SAMPLE. Toggling
            // hides "TRENDS" without changing the source content. A second
            // render with TRENDS re-included should produce that section
            // again from the same payload — proving cache survives toggles.
            const hideTrends = new Set(['HEADLINE', 'CUSTOMER PULSE', 'RISKS']);
            const showTrends = new Set(['HEADLINE', 'TRENDS', 'CUSTOMER PULSE', 'RISKS']);
            const hidden = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderInsightsSections(SAMPLE, { visibleSectionTitles: hideTrends })}</>
            );
            const shown = renderToStaticMarkup(
                <>{__insightsRenderForTest.renderInsightsSections(SAMPLE, { visibleSectionTitles: showTrends })}</>
            );
            expect(hidden).not.toContain('data-section="TRENDS"');
            expect(shown).toContain('data-section="TRENDS"');
            // Same underlying body content survives in both passes.
            expect(hidden).toContain('NPS 42');
            expect(shown).toContain('NPS 42');
        });
    });
});
