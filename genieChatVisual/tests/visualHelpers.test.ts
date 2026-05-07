/**
 * visualHelpers.test.ts
 *
 * Unit tests for genieChatVisual/src/visualHelpers.ts — pure helper functions
 * extracted from visual.tsx for testability.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
    getConfigIssues,
    getConfigWarnings,
    buildGenieRequest,
    analyzeDataShape,
    parseFormatRules,
    formatNumber,
    formatTableNumber,
    extractClarifyingActions,
    isClarifyingQuestion,
    extractChartSeries,
    getChartRange,
    buildBarStyle,
    computePointY,
    buildLinePoints,
    getYAxisTicks,
    formatCell,
    isNumericString,
    detectNumericColumns,
    normalizeText,
    titleCase,
    formatGenieStatus,
    highlightSql,
    copyText,
    fallbackCopy,
    formatTableAsCsv,
    validateAssignedFields,
    canonicalizeFieldName,
    normalizeUserMode,
    getRoleSubtitle,
    buildLocalHomeModel,
    mergeHomePayload,
    describeScope,
    formatChartDate,
    formatCellForTooltip,
    mapAreaToIntent,
    getDefaultViewMode,
    getAvailableMessageViews,
    pickGuidedFilters,
    pruneUnavailableFilters,
    areFilterSelectionsEqual,
    buildFullContext,
    dedupeActions,
    createLocalId,
    parseHumanNumber,
    parseFormatRange,
    parseFormatPattern,
    parseDivisorFromExample,
    deriveDivisor,
    setActiveFormatRules,
    getActiveFormatRules,
    collectHighlights,
    buildInsightsPrompt,
    buildInsightsStagePrompts,
    buildHomeContextPayload,
    createRiskInsights,
    createOpportunityInsights,
    createChangeInsights,
    formatRelativeTime,
    INSIGHTS_PROMPT_SUGGESTIONS,
    CHART_OPTIONS,
    ALL_FILTER_VALUE,
    BASIC_FILTER_SCHEMA,
    AREA_PROMPTS,
    STATIC_ACTIONS,
    ISO_DATE_RE,
    validateUrl,
    truncateForPrompt,
    isRankOrIndexColumn,
    MAX_CONTEXT_CHARS,
    MAX_GUIDANCE_CHARS,
    MAX_QUESTION_CHARS,
    isCalendarYear,
    stripClarifyingQuestions,
    extractAndStripClarifiers,
    detectViewIntent,
    type FormatRule,
    type ChartSeriesPoint,
    type ChartRange,
    parseCustomSections,
    getDisabledTrendPillSectionTitles,
} from '../src/visualHelpers';
import type { ContextSummary, FilterDimension } from '../src/contextBuilder';
import type { GenieMessage } from '../src/genie';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeSettings(overrides: Partial<Record<string, string>> = {}) {
    return {
        connectionMode: overrides.connectionMode ?? 'auto',
        host: overrides.host ?? '',
        apiBaseUrl: overrides.apiBaseUrl ?? '',
        token: overrides.token ?? '',
        spaceId: overrides.spaceId ?? '',
        assistantProfile: overrides.assistantProfile ?? '',
        warehouseId: overrides.warehouseId ?? '',
        proxyKey: overrides.proxyKey ?? '',
    } as any;
}

function makeContext(overrides: Partial<ContextSummary> = {}): ContextSummary {
    return {
        hasSelection: false,
        contextText: '',
        safeContextText: 'Safe context',
        dimensions: {},
        measures: {},
        availableFilters: [],
        filterCount: 0,
        boundFieldNames: [],
        ...overrides,
    } as ContextSummary;
}

function makeGenieMessage(overrides: Partial<GenieMessage> = {}): GenieMessage {
    return {
        id: 'msg-1',
        role: 'assistant',
        status: 'COMPLETED',
        content: overrides.content ?? null,
        sqlQuery: overrides.sqlQuery ?? null,
        queryResult: overrides.queryResult ?? null,
        trace: overrides.trace ?? null,
    } as GenieMessage;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('getConfigIssues', () => {
    it('returns issue when host and apiBaseUrl are both empty', () => {
        const issues = getConfigIssues(makeSettings());
        expect(issues.some(i => i.includes('workspace URL'))).toBe(true);
    });

    it('returns no issues when direct mode is fully configured', () => {
        const issues = getConfigIssues(makeSettings({
            host: 'https://adb.azure.com',
            token: 'dapi123',
            spaceId: 'space-1',
        }));
        expect(issues).toEqual([]);
    });

    it('warns when proxy mode lacks profile and spaceId', () => {
        const issues = getConfigIssues(makeSettings({
            host: 'https://adb.azure.com',
            apiBaseUrl: 'http://localhost:8787',
        }));
        expect(issues.some(i => i.includes('assistant profile'))).toBe(true);
    });

    it('explicit proxy mode demands API Base URL even if token is present', () => {
        const issues = getConfigIssues(makeSettings({
            host: 'https://adb.azure.com',
            token: 'dapi123',
            spaceId: 'space-1',
            connectionMode: 'proxy' as any,
        }));
        expect(issues.some(i => /API Base URL/i.test(i))).toBe(true);
    });

    it('explicit direct mode rejects a populated API Base URL', () => {
        const issues = getConfigIssues(makeSettings({
            host: 'https://adb.azure.com',
            apiBaseUrl: 'http://localhost:8787',
            token: 'dapi123',
            spaceId: 'space-1',
            connectionMode: 'direct' as any,
        }));
        expect(issues.some(i => /ignores the API Base URL/i.test(i))).toBe(true);
    });

    it('explicit direct mode still requires token and space id', () => {
        const issues = getConfigIssues(makeSettings({
            host: 'https://adb.azure.com',
            connectionMode: 'direct' as any,
        }));
        expect(issues.some(i => /access token/i.test(i))).toBe(true);
        expect(issues.some(i => /space ID/i.test(i))).toBe(true);
    });

    it('supervisor mode only requires the proxy API Base URL', () => {
        const issues = getConfigIssues(makeSettings({
            apiBaseUrl: 'http://localhost:8787',
            connectionMode: 'supervisor' as any,
        }));
        expect(issues).toEqual([]);
    });

    it('supervisor mode reports a clear issue when the proxy URL is missing', () => {
        const issues = getConfigIssues(makeSettings({
            host: 'https://adb.azure.com',
            connectionMode: 'supervisor' as any,
        }));
        expect(issues.some(i => /Supervisor mode requires an API Base URL/i.test(i))).toBe(true);
    });
});

describe('getConfigWarnings', () => {
    it('returns no warnings for a clean proxy setup', () => {
        const warnings = getConfigWarnings(makeSettings({
            host: 'https://adb.azure.com',
            apiBaseUrl: 'http://localhost:8787',
            assistantProfile: 'default',
            connectionMode: 'proxy' as any,
        }));
        expect(warnings).toEqual([]);
    });

    it('warns that direct mode stores the PAT in the .pbix', () => {
        const warnings = getConfigWarnings(makeSettings({
            host: 'https://adb.azure.com',
            token: 'dapi123',
            spaceId: 'space-1',
            connectionMode: 'direct' as any,
        }));
        expect(warnings.some(w => /stores the Databricks access token/i.test(w))).toBe(true);
    });

    it('warns in auto mode when PAT is present without an API Base URL', () => {
        const warnings = getConfigWarnings(makeSettings({
            host: 'https://adb.azure.com',
            token: 'dapi123',
            connectionMode: 'auto' as any,
        }));
        expect(warnings.some(w => /stores the Databricks access token/i.test(w))).toBe(true);
    });

    it('does NOT warn about the PAT when proxy mode is active', () => {
        const warnings = getConfigWarnings(makeSettings({
            host: 'https://adb.azure.com',
            apiBaseUrl: 'http://localhost:8787',
            token: 'dapi123',
            connectionMode: 'proxy' as any,
        }));
        expect(warnings.some(w => /stores the Databricks access token/i.test(w))).toBe(false);
    });

    it('flags warehouseId set in proxy mode', () => {
        const warnings = getConfigWarnings(makeSettings({
            host: 'https://adb.azure.com',
            apiBaseUrl: 'http://localhost:8787',
            warehouseId: 'wh-123',
            connectionMode: 'proxy' as any,
        }));
        expect(warnings.some(w => /SQL Warehouse ID is ignored/i.test(w))).toBe(true);
    });

    it('flags proxyKey set in direct mode', () => {
        const warnings = getConfigWarnings(makeSettings({
            host: 'https://adb.azure.com',
            token: 'dapi123',
            spaceId: 'space-1',
            proxyKey: 'abc',
            connectionMode: 'direct' as any,
        }));
        expect(warnings.some(w => /Proxy Shared Key is ignored/i.test(w))).toBe(true);
    });

    it('does not warn that supervisor mode stores the Databricks PAT for direct use', () => {
        const warnings = getConfigWarnings(makeSettings({
            apiBaseUrl: 'http://localhost:8787',
            token: 'dapi123',
            connectionMode: 'supervisor' as any,
        }));
        expect(warnings.some(w => /stores the Databricks access token/i.test(w))).toBe(false);
        expect(warnings.some(w => /Supervisor mode ignores/i.test(w))).toBe(true);
    });
});

describe('buildGenieRequest', () => {
    it('includes question and intent', () => {
        const result = buildGenieRequest(
            'What is total revenue?', 'summary',
            makeContext(), {}, '', true
        );
        expect(result).toContain('What is total revenue?');
        expect(result).toContain('Intent: summary');
    });

    it('omits context when sendContextToGenie is false', () => {
        const ctx = makeContext({ safeContextText: 'SECRET DATA' });
        const result = buildGenieRequest('Q?', 'summary', ctx, {}, '', false);
        expect(result).not.toContain('SECRET DATA');
        expect(result).toContain('context sharing is disabled');
    });

    it('includes business guidance when provided', () => {
        const result = buildGenieRequest('Q?', 'drilldown', makeContext(), {}, 'Focus on APAC', true);
        expect(result).toContain('Focus on APAC');
    });

    it('omits business guidance when omitDomainGuidance option is true', () => {
        // Simulates the continue-turn path: guidance was sent on turn 1 and
        // should not be re-sent on turns 2+ (token-efficiency optimisation).
        const result = buildGenieRequest(
            'Q?', 'drilldown', makeContext(), {}, 'Focus on APAC', true,
            { omitDomainGuidance: true }
        );
        expect(result).not.toContain('Focus on APAC');
        expect(result).not.toContain('Business guidance');
    });
});

describe('analyzeDataShape', () => {
    it('returns empty shape for no data', () => {
        const shape = analyzeDataShape([], []);
        expect(shape.series).toEqual([]);
        expect(shape.rowCount).toBe(0);
        expect(shape.recommended).toBe('bar');
    });

    it('recommends bar for small single-numeric datasets', () => {
        const cols = ['Region', 'Revenue'];
        const rows = [['East', 100], ['West', 200]];
        const shape = analyzeDataShape(cols, rows);
        expect(shape.series.length).toBe(2);
        expect(shape.recommended).toBe('bar');
    });

    it('recommends line for 6+ rows with single numeric', () => {
        const cols = ['Month', 'Sales'];
        const rows = Array.from({ length: 7 }, (_, i) => [`M${i}`, (i + 1) * 100]);
        const shape = analyzeDataShape(cols, rows);
        expect(shape.recommended).toBe('line');
    });

    it('recommends clustered-bar for multiple numeric columns', () => {
        const cols = ['Region', 'Revenue', 'Profit'];
        const rows = [['East', 100, 20], ['West', 200, 50]];
        const shape = analyzeDataShape(cols, rows);
        expect(shape.recommended).toBe('clustered-bar');
        expect(shape.clustered.length).toBe(2);
    });

    it('filters out rank/index columns', () => {
        const cols = ['rank', 'Name', 'Value'];
        const rows = [[1, 'A', 500], [2, 'B', 600]];
        const shape = analyzeDataShape(cols, rows);
        expect(shape.numericColCount).toBe(1);
    });
});

describe('parseFormatRules', () => {
    const guidance = `## Formatting Standards
| Range | Format | Example |
|-------|--------|---------|
| >= 1M | .1M | 1,500,000 → 1.5M |
| >= 1K & < 1M | .1K | 50,000 → 50.0K |
| < 1K | .0 | 500 → 500 |
`;

    it('parses markdown table into FormatRule[]', () => {
        const rules = parseFormatRules(guidance);
        expect(rules.length).toBe(3);
    });

    it('derives correct divisors from examples', () => {
        const rules = parseFormatRules(guidance);
        expect(rules.length).toBeGreaterThanOrEqual(2);
        // At least one rule should have a non-trivial divisor
        expect(rules.some(r => r.divisor > 1)).toBe(true);
    });

    it('returns empty for no formatting section', () => {
        expect(parseFormatRules('Just some text')).toEqual([]);
    });
});

describe('formatNumber / formatTableNumber', () => {
    beforeEach(() => setActiveFormatRules([]));

    it('formats integers with locale grouping', () => {
        expect(formatNumber(1234567)).toBe('1,234,567');
    });

    it('formats decimals to 2 places', () => {
        expect(formatNumber(1234.5)).toBe('1,234.50');
    });

    it('applies active format rules when set', () => {
        setActiveFormatRules([
            { min: 1_000_000, max: Infinity, decimals: 1, suffix: 'M', divisor: 1_000_000 },
        ]);
        expect(formatNumber(2_500_000)).toBe('2.5M');
    });

    it('formatTableNumber falls back to locale for no rules', () => {
        expect(formatTableNumber(999)).toBe('999');
    });
});

describe('extractClarifyingActions', () => {
    it('extracts A-or-B options', () => {
        const actions = extractClarifyingActions(
            'Would you prefer revenue or profit?',
            'Show metrics'
        );
        expect(actions.length).toBeGreaterThanOrEqual(2);
        expect(actions.some(a => a.label.toLowerCase().includes('revenue'))).toBe(true);
    });

    it('provides fallback when no alternatives found', () => {
        const actions = extractClarifyingActions('Can you clarify?', 'Question');
        expect(actions.length).toBeGreaterThanOrEqual(1);
    });
});

describe('isClarifyingQuestion', () => {
    it('returns true for question without SQL', () => {
        expect(isClarifyingQuestion(makeGenieMessage({ content: 'Do you mean region?' }))).toBe(true);
    });

    it('returns false when SQL is present', () => {
        expect(isClarifyingQuestion(makeGenieMessage({
            content: 'Here are results?',
            sqlQuery: 'SELECT 1',
        }))).toBe(false);
    });

    it('returns false for non-question content', () => {
        expect(isClarifyingQuestion(makeGenieMessage({ content: 'Here are the results.' }))).toBe(false);
    });
});

describe('stripClarifyingQuestions', () => {
    it('removes a "Would you like…?" line at the top of the content', () => {
        const input = [
            'Would you like to see return rate calculated based on returned line items instead of returned orders?',
            '',
            'SITUATION: Total Sales increased to $733,215.'
        ].join('\n');
        const out = stripClarifyingQuestions(input);
        expect(out).toBe('SITUATION: Total Sales increased to $733,215.');
    });

    it('removes a clarifying line between two sections', () => {
        const input = [
            '## TRENDS',
            '- Sales up.',
            '',
            'Would you like to see the top contributors by profit instead?',
            '',
            '## DRIVERS',
            '| Region | West |'
        ].join('\n');
        const out = stripClarifyingQuestions(input);
        expect(out).not.toMatch(/Would you like/);
        expect(out).toContain('## TRENDS');
        expect(out).toContain('## DRIVERS');
    });

    it('keeps imperative recommendations that contain "?" inside narrative', () => {
        const input = [
            '## RECOMMENDED ACTIONS',
            '1. Increase sales in the Technology category.',
            '2. Reduce returns in the Central region.'
        ].join('\n');
        expect(stripClarifyingQuestions(input)).toBe(input);
    });

    it('removes multiple clarifier variants (Do you want / Should I / Would you prefer)', () => {
        const input = [
            'Do you want me to break this down by month?',
            'Should I include returns in the calculation?',
            'Would you prefer profit instead of revenue?',
            'SITUATION: Sales are on-track.'
        ].join('\n');
        expect(stripClarifyingQuestions(input)).toBe('SITUATION: Sales are on-track.');
    });

    it('does not remove regular sentences ending with "?"', () => {
        const input = 'Why did sales drop in Q3? Investigation suggests seasonality.';
        expect(stripClarifyingQuestions(input)).toBe(input);
    });

    it('collapses triple-newlines created by removal', () => {
        const input = 'A\n\nWould you like to see more?\n\nB';
        expect(stripClarifyingQuestions(input)).toBe('A\n\nB');
    });

    it('returns empty/null inputs unchanged', () => {
        expect(stripClarifyingQuestions('')).toBe('');
        expect(stripClarifyingQuestions(null as unknown as string)).toBe(null);
    });

    it('preserves table rows even when they have a trailing "?"', () => {
        const input = '| KPI | Value? |\n|-----|--------|\n| Sales | 100 |';
        expect(stripClarifyingQuestions(input)).toBe(input);
    });
});

describe('extractAndStripClarifiers (IDEA-008)', () => {
    it('returns the same cleaned text as stripClarifyingQuestions plus the extracted clarifiers', () => {
        const input = [
            'SITUATION: Sales declined 12%.',
            '',
            'Would you like to compare across regions?',
            '',
            'IMPLICATION: Margin compressed.'
        ].join('\n');
        const r = extractAndStripClarifiers(input);
        expect(r.cleaned).toContain('SITUATION');
        expect(r.cleaned).toContain('IMPLICATION');
        expect(r.cleaned).not.toMatch(/Would you like/i);
        expect(r.clarifiers).toEqual(['Would you like to compare across regions?']);
    });

    it('deduplicates the same clarifier appearing twice across stages', () => {
        const input = [
            'Would you like to see this by category or by region?',
            'Some narrative.',
            'Would you like to see this by category or by region?'
        ].join('\n');
        const r = extractAndStripClarifiers(input);
        expect(r.clarifiers.length).toBe(1);
    });

    it('returns empty arrays + original cleaned content when no clarifiers present', () => {
        const r = extractAndStripClarifiers('SITUATION: Sales are on-track.');
        expect(r.clarifiers).toEqual([]);
        expect(r.cleaned).toBe('SITUATION: Sales are on-track.');
    });

    it('handles null / empty input gracefully', () => {
        expect(extractAndStripClarifiers('')).toEqual({ cleaned: '', clarifiers: [] });
        expect(extractAndStripClarifiers(null as unknown as string)).toEqual({ cleaned: '', clarifiers: [] });
    });

    it('extracts multiple distinct clarifier variants', () => {
        const input = [
            'Should I include the prior year comparison?',
            'Some content.',
            'Are you interested in segment-level detail?',
            'Do you want me to surface only the riskiest line items?'
        ].join('\n');
        const r = extractAndStripClarifiers(input);
        expect(r.clarifiers.length).toBe(3);
    });
});

describe('detectViewIntent — chart-type intent in user questions', () => {
    it.each([
        ['show me a bar chart of sales by region',          { viewMode: 'chart', chartType: 'bar' }],
        ['give me a pie of profit by category',             { viewMode: 'chart', chartType: 'donut' }],
        ['donut chart of segments',                          { viewMode: 'chart', chartType: 'donut' }],
        ['line chart of monthly revenue',                    { viewMode: 'chart', chartType: 'line' }],
        ['plot the trend over time',                         { viewMode: 'chart', chartType: 'line' }],
        ['area chart of cumulative sales',                   { viewMode: 'chart', chartType: 'area' }],
        ['clustered bar of sales by category and region',    { viewMode: 'chart', chartType: 'clustered-bar' }],
        ['grouped bar showing two measures',                 { viewMode: 'chart', chartType: 'clustered-bar' }],
        ['side-by-side bar of sales vs profit',              { viewMode: 'chart', chartType: 'clustered-bar' }],
        ['just show me a chart',                             { viewMode: 'chart' }],
        ['visualise this',                                   { viewMode: 'chart' }],
        ['visualize the breakdown',                          { viewMode: 'chart' }],
        ['show this as a table',                             { viewMode: 'table' }],
        ['can I see the underlying sql?',                    { viewMode: 'sql' }]
    ] as const)('"%s" → %p', (q, expected) => {
        const r = detectViewIntent(q);
        expect(r).toEqual(expected);
    });

    it('returns an empty object for plain analytical questions', () => {
        expect(detectViewIntent('what were total sales last year?')).toEqual({});
        expect(detectViewIntent('which customer has the highest lifetime revenue')).toEqual({});
        expect(detectViewIntent('summarise the headline KPIs')).toEqual({});
    });

    it('handles null / empty input', () => {
        expect(detectViewIntent('')).toEqual({});
        expect(detectViewIntent(null)).toEqual({});
        expect(detectViewIntent(undefined)).toEqual({});
    });

    it('matches more-specific phrases before more-generic ones (clustered bar wins over bar)', () => {
        expect(detectViewIntent('clustered bar chart of sales by region and category').chartType).toBe('clustered-bar');
        expect(detectViewIntent('show me a grouped bar graph').chartType).toBe('clustered-bar');
    });

    it('table cue beats chart cue when both are present (explicit table wins)', () => {
        // "show me a table of bar sales" — user asked for a table
        expect(detectViewIntent('show me a table of bar sales')).toEqual({ viewMode: 'table' });
    });
});

describe('chart helpers', () => {
    const series: ChartSeriesPoint[] = [
        { label: 'A', value: 10 },
        { label: 'B', value: 50 },
        { label: 'C', value: -20 },
    ];

    it('getChartRange computes correct range', () => {
        const range = getChartRange(series);
        expect(range.minValue).toBe(-20);
        expect(range.maxValue).toBe(50);
        expect(range.range).toBe(70);
    });

    it('buildBarStyle returns left and width percentages', () => {
        const range = getChartRange(series);
        const style = buildBarStyle(50, range);
        expect(style.left).toBeDefined();
        expect(style.width).toBeDefined();
    });

    it('getYAxisTicks returns count+1 ticks', () => {
        const range = getChartRange(series);
        const ticks = getYAxisTicks(range, 4);
        expect(ticks.length).toBe(5);
        expect(ticks[0]).toBe(range.minValue);
    });

    it('buildLinePoints returns space-separated coordinate pairs', () => {
        const range = getChartRange(series);
        const points = buildLinePoints(series, range);
        expect(points.split(' ').length).toBe(3);
        expect(points).toMatch(/^\d+,[\d.]+/);
    });

    it('extractChartSeries returns points from tabular data', () => {
        const pts = extractChartSeries(['Name', 'Val'], [['A', 10], ['B', 20]]);
        expect(pts.length).toBe(2);
        expect(pts[0].value).toBe(10);
    });
});

describe('formatCell / isNumericString / detectNumericColumns', () => {
    it('formatCell handles null', () => {
        expect(formatCell(null)).toBe('-');
    });

    it('formatCell formats numbers', () => {
        beforeEach(() => setActiveFormatRules([]));
        expect(formatCell(1000)).toContain('1,000');
    });

    it('isNumericString identifies numeric strings', () => {
        expect(isNumericString('42.5')).toBe(true);
        expect(isNumericString('hello')).toBe(false);
        expect(isNumericString('')).toBe(false);
    });

    it('detectNumericColumns finds numeric columns', () => {
        const cols = ['Name', 'Amount', 'Count'];
        const rows = [['A', 100, 5], ['B', 200, 10]];
        const numCols = detectNumericColumns(cols, rows);
        expect(numCols.has(1)).toBe(true);
        expect(numCols.has(2)).toBe(true);
        expect(numCols.has(0)).toBe(false);
    });

    it('detectNumericColumns excludes calendar-year columns', () => {
        const cols = ['Year', 'Sales'];
        const rows = [[2022, 1000], [2023, 2000], [2024, 3000]];
        const numCols = detectNumericColumns(cols, rows);
        expect(numCols.has(0)).toBe(false);  // Year column excluded
        expect(numCols.has(1)).toBe(true);   // Sales column included
    });
});

describe('isCalendarYear', () => {
    it('returns true for 4-digit calendar years', () => {
        expect(isCalendarYear(2015)).toBe(true);
        expect(isCalendarYear(1900)).toBe(true);
        expect(isCalendarYear(2100)).toBe(true);
        expect(isCalendarYear(2024)).toBe(true);
    });

    it('returns false for non-year integers', () => {
        expect(isCalendarYear(999)).toBe(false);
        expect(isCalendarYear(2101)).toBe(false);
        expect(isCalendarYear(0)).toBe(false);
        expect(isCalendarYear(50000)).toBe(false);
    });

    it('returns false for non-integers', () => {
        expect(isCalendarYear(2024.5)).toBe(false);
        expect(isCalendarYear(NaN)).toBe(false);
    });
});

describe('formatTableNumber — calendar year guard', () => {
    beforeEach(() => setActiveFormatRules([]));

    it('formats calendar years as plain integers (no commas, no decimals)', () => {
        expect(formatTableNumber(2015)).toBe('2015');
        expect(formatTableNumber(2024)).toBe('2024');
        expect(formatTableNumber(1999)).toBe('1999');
    });

    it('still formats large non-year integers with locale grouping', () => {
        expect(formatTableNumber(2015000)).toBe('2,015,000');
    });

    it('still formats regular integers with locale grouping', () => {
        expect(formatTableNumber(1000)).toBe('1,000');
    });
});

describe('text utilities', () => {
    it('normalizeText lowercases and strips special chars', () => {
        expect(normalizeText('  Hello-World_123  ')).toBe('hello world 123');
    });

    it('titleCase capitalizes first letter', () => {
        expect(titleCase('hello')).toBe('Hello');
    });

    it('formatGenieStatus maps known statuses through the unified vocab', () => {
        // IDEA-020 Phase 3 unified the chat / insights vocabulary in
        // progressVocab.ts; formatGenieStatus is now a thin wrapper.
        expect(formatGenieStatus('EXECUTING_QUERY')).toBe('Pulling the data…');
        expect(formatGenieStatus('PENDING_WAREHOUSE')).toBe('Warming up the warehouse…');
        expect(formatGenieStatus('FETCHING_METADATA')).toBe('Reading your data…');
    });

    it('formatGenieStatus falls back to a generic phrase for unknown statuses', () => {
        // Unknown enums collapse to the generic "Working on it…" rather than
        // exposing the raw token to the user (BUG-013 invariant).
        expect(formatGenieStatus('CUSTOM_STATUS')).toBe('Working on it…');
        expect(formatGenieStatus('SOME_FUTURE_STATE')).toBe('Working on it…');
    });
});

describe('highlightSql', () => {
    it('wraps SQL keywords in span tags', () => {
        const result = highlightSql('SELECT 1 FROM t');
        expect(result).toContain('gn-sql-kw');
    });
});

describe('formatTableAsCsv', () => {
    it('produces tab-separated output', () => {
        const csv = formatTableAsCsv(['A', 'B'], [[1, 2], [3, 4]]);
        expect(csv).toBe('A\tB\n1\t2\n3\t4');
    });
});

describe('filter helpers', () => {
    const filters: FilterDimension[] = [
        { key: 'region', displayName: 'Region', kind: 'region', values: ['East', 'West'] },
        { key: 'time', displayName: 'Time', kind: 'time', values: ['2024', '2025'] },
        { key: 'product', displayName: 'Product', kind: 'segment', values: ['A', 'B'] },
        { key: 'extra', displayName: 'Extra', kind: 'region', values: ['X'] },
    ] as FilterDimension[];

    it('pickGuidedFilters returns at most 3', () => {
        expect(pickGuidedFilters(filters).length).toBe(3);
    });

    it('pruneUnavailableFilters removes unknown keys', () => {
        const selected = { region: 'East', unknown: 'X' };
        const pruned = pruneUnavailableFilters(selected, filters);
        expect(pruned).toEqual({ region: 'East' });
    });

    it('areFilterSelectionsEqual compares objects', () => {
        expect(areFilterSelectionsEqual({ a: '1' }, { a: '1' })).toBe(true);
        expect(areFilterSelectionsEqual({ a: '1' }, { a: '2' })).toBe(false);
        expect(areFilterSelectionsEqual({ a: '1' }, {})).toBe(false);
    });
});

describe('describeScope', () => {
    it('returns "All visible report data" when no filters applied', () => {
        expect(describeScope({}, [])).toBe('All visible report data');
    });

    it('describes applied filters', () => {
        const filters = [{ key: 'region', displayName: 'Region' }] as FilterDimension[];
        expect(describeScope({ region: 'East' }, filters)).toBe('Region: East');
    });
});

describe('formatChartDate / formatCellForTooltip', () => {
    it('formats ISO dates to short month-year', () => {
        expect(formatChartDate('2024-03-15')).toBe('Mar 2024');
    });

    it('returns raw string for non-dates', () => {
        expect(formatChartDate('hello')).toBe('hello');
    });

    it('formatCellForTooltip handles null', () => {
        expect(formatCellForTooltip('col', null)).toBe('-');
    });

    it('formatCellForTooltip formats ISO dates', () => {
        expect(formatCellForTooltip('date', '2024-01-01')).toBe('Jan 2024');
    });
});

describe('getAvailableMessageViews / getDefaultViewMode', () => {
    it('returns narrative for content-only message', () => {
        const msg = makeGenieMessage({ content: 'Hello' });
        const views = getAvailableMessageViews(msg, true, true);
        expect(views).toEqual(['narrative']);
    });

    it('includes chart and table when query results exist', () => {
        const msg = makeGenieMessage({
            content: 'Results',
            queryResult: { columns: ['a'], rows: [[1]] } as any,
        });
        const views = getAvailableMessageViews(msg, true, true);
        expect(views).toContain('chart');
        expect(views).toContain('table');
    });

    it('getDefaultViewMode returns first available view', () => {
        const msg = makeGenieMessage({ content: 'Hi' });
        expect(getDefaultViewMode(msg, true, true)).toBe('narrative');
    });
});

describe('parseHumanNumber', () => {
    it('parses plain numbers', () => {
        expect(parseHumanNumber('1000')).toBe(1000);
    });

    it('parses suffixed numbers', () => {
        expect(parseHumanNumber('1.5M')).toBe(1_500_000);
        expect(parseHumanNumber('2K')).toBe(2_000);
        expect(parseHumanNumber('1B')).toBe(1_000_000_000);
    });

    it('returns NaN for non-numbers', () => {
        expect(parseHumanNumber('abc')).toBeNaN();
    });
});

describe('parseFormatRange', () => {
    it('parses >= and < ranges', () => {
        const r = parseFormatRange('>= 1K & < 1M');
        expect(r).toEqual({ min: 1000, max: 1_000_000 });
    });

    it('returns null for unparseable', () => {
        expect(parseFormatRange('random text')).toBeNull();
    });
});

describe('deriveDivisor', () => {
    it('derives from suffix', () => {
        expect(deriveDivisor('K')).toBe(1_000);
        expect(deriveDivisor('M')).toBe(1_000_000);
    });

    it('derives from example when available', () => {
        expect(deriveDivisor('X', '1,500,000 → 1.5')).toBe(1_000_000);
    });
});

describe('normalizeUserMode / getRoleSubtitle', () => {
    it('normalizes mode', () => {
        expect(normalizeUserMode('  ANALYST  ')).toBe('analyst');
        expect(normalizeUserMode('')).toBe('manager');
    });

    it('returns subtitle for known roles', () => {
        expect(getRoleSubtitle('analyst')).toContain('SQL');
    });

    it('returns fallback for unknown roles', () => {
        expect(getRoleSubtitle('custom' as any)).toContain('custom');
    });
});

describe('home model helpers', () => {
    it('buildLocalHomeModel creates snapshot from measures', () => {
        const ctx = makeContext({ measures: { Revenue: 5000, Profit: 1000 } });
        const home = buildLocalHomeModel(ctx, 'manager');
        expect(home.snapshot.length).toBeGreaterThan(0);
        expect(home.generatedBy).toBe('local');
    });

    it('buildLocalHomeModel uses fallback when no measures', () => {
        const home = buildLocalHomeModel(makeContext(), 'manager');
        expect(home.snapshot.some(s => s.label === 'Scope')).toBe(true);
    });

    it('mergeHomePayload prefers remote when available', () => {
        const local = buildLocalHomeModel(makeContext(), 'manager');
        const remote = { ...local, snapshot: [{ label: 'Remote', value: '1', tone: 'neutral' as const }], generatedBy: 'genie' as const };
        const merged = mergeHomePayload(local, remote);
        expect(merged.snapshot[0].label).toBe('Remote');
        expect(merged.generatedBy).toBe('genie');
    });
});

describe('dedupeActions', () => {
    it('removes duplicate action IDs', () => {
        const actions = [
            { id: 'a', label: 'A', kind: 'ask', prompt: '', intent: 'summary' },
            { id: 'a', label: 'A2', kind: 'ask', prompt: '', intent: 'summary' },
            { id: 'b', label: 'B', kind: 'ask', prompt: '', intent: 'summary' },
        ] as any;
        expect(dedupeActions(actions).length).toBe(2);
    });
});

describe('createLocalId', () => {
    it('returns unique IDs with prefix', () => {
        const a = createLocalId('test');
        const b = createLocalId('test');
        expect(a).not.toBe(b);
        expect(a.startsWith('test-')).toBe(true);
    });
});

describe('buildFullContext', () => {
    it('includes safe context when sending is enabled', () => {
        const ctx = makeContext({ safeContextText: 'Context here' });
        const result = buildFullContext(ctx, {}, '', true);
        expect(result).toContain('Context here');
    });

    it('omits context when disabled', () => {
        const ctx = makeContext({ safeContextText: 'Secret' });
        const result = buildFullContext(ctx, {}, '', false);
        expect(result).not.toContain('Secret');
        expect(result).toContain('disabled');
    });

    it('appends domain guidance', () => {
        const result = buildFullContext(makeContext(), {}, 'Focus on EMEA', true);
        expect(result).toContain('Focus on EMEA');
    });
});

describe('mapAreaToIntent', () => {
    it('maps area directly to intent', () => {
        expect(mapAreaToIntent('drilldown')).toBe('drilldown');
    });
});

describe('constants', () => {
    it('CHART_OPTIONS is non-empty', () => {
        expect(CHART_OPTIONS.length).toBeGreaterThan(0);
    });

    it('STATIC_ACTIONS is non-empty', () => {
        expect(STATIC_ACTIONS.length).toBeGreaterThan(0);
    });

    it('ISO_DATE_RE matches ISO dates', () => {
        expect(ISO_DATE_RE.test('2024-01-15')).toBe(true);
        expect(ISO_DATE_RE.test('not a date')).toBe(false);
    });
});

describe('validateUrl', () => {
    it('accepts empty input (other checks handle required-ness)', () => {
        expect(validateUrl('', 'URL')).toBeNull();
        expect(validateUrl('   ', 'URL')).toBeNull();
    });

    it('accepts well-formed http and https URLs', () => {
        expect(validateUrl('https://adb-123.azuredatabricks.net', 'URL')).toBeNull();
        expect(validateUrl('http://localhost:8787', 'URL')).toBeNull();
    });

    it('rejects malformed URLs', () => {
        expect(validateUrl('not a url', 'URL')).toMatch(/valid URL/i);
        expect(validateUrl('://missing-scheme', 'URL')).toMatch(/valid URL/i);
    });

    it('rejects dangerous schemes', () => {
        expect(validateUrl('javascript:alert(1)', 'URL')).toMatch(/http or https/i);
        expect(validateUrl('file:///etc/passwd', 'URL')).toMatch(/http or https/i);
        expect(validateUrl('data:text/html,<script>', 'URL')).toMatch(/http or https/i);
    });
});

describe('truncateForPrompt', () => {
    it('returns short strings unchanged', () => {
        expect(truncateForPrompt('hello', 100)).toBe('hello');
    });

    it('returns empty string for null/undefined-ish inputs', () => {
        expect(truncateForPrompt('', 100)).toBe('');
    });

    it('truncates long strings and appends a marker', () => {
        const long = 'a'.repeat(200);
        const result = truncateForPrompt(long, 50);
        expect(result.startsWith('a'.repeat(50))).toBe(true);
        expect(result).toMatch(/\[truncated 150 chars\]/);
        expect(result.length).toBeLessThan(long.length);
    });

    it('exposes sensible defaults via MAX_* constants', () => {
        expect(MAX_CONTEXT_CHARS).toBeGreaterThan(0);
        expect(MAX_GUIDANCE_CHARS).toBeGreaterThan(0);
        expect(MAX_QUESTION_CHARS).toBeGreaterThan(0);
    });
});

describe('isRankOrIndexColumn', () => {
    it('flags columns named rank, index, row_num, rn, seq, id', () => {
        expect(isRankOrIndexColumn('rank', [1, 2, 3])).toBe(true);
        expect(isRankOrIndexColumn('Row Number', [1, 2, 3])).toBe(true);
        expect(isRankOrIndexColumn('RowNum', [1, 2, 3])).toBe(true);
        expect(isRankOrIndexColumn('rn', [1, 2, 3])).toBe(true);
        expect(isRankOrIndexColumn('seq', [0, 1, 2])).toBe(true);
        expect(isRankOrIndexColumn('Customer Index', [1, 2, 3])).toBe(true);
        expect(isRankOrIndexColumn('Row ID', [1, 2, 3])).toBe(true);
        expect(isRankOrIndexColumn('Row_ID', [1, 2, 3])).toBe(true);
        expect(isRankOrIndexColumn('id', [10, 20, 30])).toBe(true);
    });

    it('does NOT flag legit business columns that happen to contain the substring', () => {
        // "ranking" → contains "rank" but should NOT match \brank\b
        expect(isRankOrIndexColumn('Product_Ranking_Score', [95, 82, 77])).toBe(false);
        // "cranky" would have matched the loose version
        expect(isRankOrIndexColumn('Crankshaft_ID', [100, 200, 300])).toBe(false);
        expect(isRankOrIndexColumn('Indexed_Sales', [1000, 2500, 3000])).toBe(false);
    });

    it('flags a values column that is perfectly sequential regardless of name', () => {
        expect(isRankOrIndexColumn('SomeId', [1, 2, 3, 4, 5])).toBe(true);
        expect(isRankOrIndexColumn('SomeId', [0, 1, 2, 3, 4])).toBe(true);
    });

    it('does NOT flag real metric columns (non-sequential values, non-rank name)', () => {
        expect(isRankOrIndexColumn('Sales', [1250, 3400, 890, 2100])).toBe(false);
        expect(isRankOrIndexColumn('Quantity', [10, 20, 15])).toBe(false);
    });

    it('requires at least 3 rows for sequential detection', () => {
        // Two rows [1,2] alone should not trigger pure-sequential heuristic
        expect(isRankOrIndexColumn('Score', [1, 2])).toBe(false);
    });
});

describe('buildInsightsStagePrompts', () => {
    const sampleCtx = {
        dimensions: { Region: [], Category: [] },
        measures: { Sales: {}, Profit: {} },
    } as any;

    it('returns five non-empty stage prompts', () => {
        const p = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(p.stages).toHaveLength(5);
        for (const s of p.stages) expect(s.length).toBeGreaterThan(0);
    });

    it('returns matching titles array with five entries', () => {
        const p = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(p.titles).toEqual([
            'HEADLINE + KPI SNAPSHOT',
            'TRENDS',
            'DRIVERS',
            'RISKS',
            'RECOMMENDED ACTIONS',
        ]);
    });

    it('stage 1 asks for HEADLINE and KPI SNAPSHOT together', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(stages[0]).toContain('## HEADLINE');
        expect(stages[0]).toContain('## KPI SNAPSHOT');
        expect(stages[0]).not.toContain('## TRENDS');
        expect(stages[0]).not.toContain('## RISKS');
    });

    it('stage 1 references measure names for the KPI table', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(stages[0]).toContain('Sales');
        expect(stages[0]).toContain('Profit');
    });

    it('stage 2 asks for TRENDS only', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(stages[1]).toContain('## TRENDS');
        expect(stages[1]).not.toContain('## DRIVERS');
        expect(stages[1]).not.toContain('## HEADLINE');
    });

    it('TRENDS stage references measure names', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(stages[1]).toContain('Sales');
        expect(stages[1]).toContain('Profit');
    });

    it('stage 3 asks for DRIVERS only', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(stages[2]).toContain('## DRIVERS');
        expect(stages[2]).not.toContain('## TRENDS');
        expect(stages[2]).not.toContain('## RISKS');
    });

    it('DRIVERS stage references dimension names for attribution', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(stages[2]).toContain('Region');
        expect(stages[2]).toContain('Category');
    });

    it('stage 4 asks for RISKS only', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(stages[3]).toContain('## RISKS');
        expect(stages[3]).not.toContain('## RECOMMENDED ACTIONS');
        expect(stages[3]).not.toContain('## DRIVERS');
    });

    it('stage 5 asks for RECOMMENDED ACTIONS only', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        expect(stages[4]).toContain('## RECOMMENDED ACTIONS');
        expect(stages[4]).not.toContain('## RISKS');
        expect(stages[4]).not.toContain('## KPI SNAPSHOT');
    });

    it('falls back to generic wording when context has no dims/measures', () => {
        const empty = { dimensions: {}, measures: {} } as any;
        const { stages } = buildInsightsStagePrompts(empty, 'business');
        // Stage 1 (HEADLINE+KPI) uses measures
        expect(stages[0]).toContain('available measures');
        // TRENDS stage uses measures
        expect(stages[1]).toContain('available measures');
        // DRIVERS stage uses dimensions
        expect(stages[2]).toContain('available dimensions');
    });

    // Wave 43 — FORMAT RULES emphasis contract injection. The HEADLINE
    // and KPI SNAPSHOT cards are the highest-visibility surface in the
    // pipeline, and live screenshots showed AI drift (heading markup
    // inside bullet labels). The prompt now carries an explicit FORMAT
    // RULES block that tells the model to bold numeric values and never
    // use heading markdown inside narrative/bullets.
    it('Wave 43 — HEADLINE+KPI prompt includes FORMAT RULES emphasis contract', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        const stage1 = stages[0];
        expect(stage1).toContain('FORMAT RULES');
        expect(stage1).toContain('Bold (**value**) every NUMERIC VALUE');
        expect(stage1).toContain('Do NOT bold dimensional labels');
        expect(stage1).toContain('Do NOT use heading markdown');
    });

    it('Wave 43 — TRENDS / RISKS / RECOMMENDED ACTIONS prompts also carry the FORMAT RULES block', () => {
        const { stages } = buildInsightsStagePrompts(sampleCtx, 'business');
        // TRENDS = 1, RISKS = 3, RECOMMENDED ACTIONS = 4 in the legacy
        // 5-stage builder.
        expect(stages[1]).toContain('FORMAT RULES');
        expect(stages[3]).toContain('FORMAT RULES');
        expect(stages[4]).toContain('FORMAT RULES');
    });
});

describe('canonicalizeFieldName', () => {
    it('strips "Sum of" prefix', () => {
        expect(canonicalizeFieldName('Sum of Sales')).toBe('sales');
    });
    it('strips "Average of" prefix', () => {
        expect(canonicalizeFieldName('Average of Order Value')).toBe('order value');
    });
    it('strips "Count" / "Count Distinct" prefixes', () => {
        expect(canonicalizeFieldName('Count of Orders')).toBe('orders');
        expect(canonicalizeFieldName('Count Distinct of Customers')).toBe('customers');
    });
    it('strips "Min" / "Max" / "Median" prefixes', () => {
        expect(canonicalizeFieldName('Min of Discount')).toBe('discount');
        expect(canonicalizeFieldName('Max of Profit')).toBe('profit');
        expect(canonicalizeFieldName('Median of Age')).toBe('age');
    });
    it('strips "Total" / "Net" / "Gross" prefixes', () => {
        expect(canonicalizeFieldName('Total Revenue')).toBe('revenue');
        expect(canonicalizeFieldName('Net Sales')).toBe('sales');
        expect(canonicalizeFieldName('Gross Margin')).toBe('margin');
    });
    it('strips trailing aggregation suffixes', () => {
        expect(canonicalizeFieldName('Orders Count')).toBe('orders');
        expect(canonicalizeFieldName('Sales Amount')).toBe('sales');
    });
    it('is case-insensitive and normalises punctuation', () => {
        expect(canonicalizeFieldName('SUM OF "Unit_Price"')).toBe('unit price');
    });
    it('handles plain field names unchanged', () => {
        expect(canonicalizeFieldName('Country')).toBe('country');
        expect(canonicalizeFieldName('Region')).toBe('region');
    });
});

describe('validateAssignedFields', () => {
    const ctx = (fields: string[]): any => ({ boundFieldNames: fields });

    it('returns no warnings when override is blank (auto-sync)', () => {
        expect(validateAssignedFields(ctx(['Sum of Sales', 'Region']), '')).toEqual([]);
    });

    it('returns no warnings when no fields are bound', () => {
        expect(validateAssignedFields(ctx([]), 'sales, region')).toEqual([]);
    });

    it('accepts exact (case-insensitive) match', () => {
        expect(validateAssignedFields(ctx(['Sales', 'Region']), 'sales, region')).toEqual([]);
    });

    it('accepts "Sum of Sales" against Genie field "sales"', () => {
        expect(validateAssignedFields(ctx(['Sum of Sales']), 'sales')).toEqual([]);
    });

    it('accepts "Average of Order Value" against Genie field "order_value"', () => {
        expect(validateAssignedFields(ctx(['Average of Order Value']), 'order_value')).toEqual([]);
    });

    it('accepts "Total Revenue" against Genie field "revenue"', () => {
        expect(validateAssignedFields(ctx(['Total Revenue']), 'revenue')).toEqual([]);
    });

    it('flags genuinely missing fields with an amber-tier message', () => {
        const result = validateAssignedFields(ctx(['Customer ID', 'Foo']), 'sales, region');
        expect(result).toHaveLength(1);
        expect(result[0]).toMatch(/don't appear to match/i);
        expect(result[0]).toContain('Customer ID');
        expect(result[0]).toContain('Foo');
    });

    it('message includes a hint about clearing the override', () => {
        const result = validateAssignedFields(ctx(['Unrelated']), 'sales');
        expect(result[0]).toMatch(/auto-sync/i);
    });

    it('caps listed unknowns at 6 to keep the tooltip short', () => {
        const many = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
        const result = validateAssignedFields(ctx(many), 'sales');
        expect(result[0]).toContain('a, b, c, d, e, f');
        expect(result[0]).not.toContain(', g');
    });
});

describe('formatRelativeTime', () => {
    const base = 1_700_000_000_000;
    it('returns "just now" for <5s deltas', () => {
        expect(formatRelativeTime(base, base + 2000)).toBe('just now');
    });
    it('returns seconds for <60s deltas', () => {
        expect(formatRelativeTime(base, base + 30_000)).toBe('30s ago');
    });
    it('returns minutes for <60m deltas', () => {
        expect(formatRelativeTime(base, base + 5 * 60_000)).toBe('5 min ago');
    });
    it('falls back to a clock time for older than 1h', () => {
        const result = formatRelativeTime(base, base + 2 * 60 * 60_000);
        expect(result).not.toMatch(/ago/);
        expect(result).toMatch(/\d/);
    });
    it('clamps negative deltas to "just now" (clock skew)', () => {
        expect(formatRelativeTime(base, base - 5000)).toBe('just now');
    });
});

describe('INSIGHTS_PROMPT_SUGGESTIONS', () => {
    it('exposes a non-empty, id-unique suggestion list', () => {
        expect(INSIGHTS_PROMPT_SUGGESTIONS.length).toBeGreaterThan(2);
        const ids = INSIGHTS_PROMPT_SUGGESTIONS.map(s => s.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
    it('every suggestion has a non-empty label and a non-empty prompt', () => {
        for (const s of INSIGHTS_PROMPT_SUGGESTIONS) {
            expect(s.label.trim().length).toBeGreaterThan(0);
            expect(s.prompt.trim().length).toBeGreaterThan(10);
        }
    });
});

// ─── Wave 29 — locale-aware formatters (i18n quick-win) ──────────────────────
import {
    formatNumberLocale,
    formatDateLocale,
    formatTimeLocale,
    __resetDetectedLocaleForTest,
} from '../src/visualHelpers';

describe('formatNumberLocale', () => {
    beforeEach(() => __resetDetectedLocaleForTest());

    it('en-US — 1234.56 with 2 decimals → "1,234.56"', () => {
        expect(formatNumberLocale(1234.56, 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
            .toBe('1,234.56');
    });

    it('de-DE — 1234.56 with 2 decimals → "1.234,56"', () => {
        expect(formatNumberLocale(1234.56, 'de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
            .toBe('1.234,56');
    });

    it('fr-FR — 1234567 → contains a thousands separator (NBSP or regular space)', () => {
        const out = formatNumberLocale(1234567, 'fr-FR');
        // French uses U+202F NARROW NO-BREAK SPACE between thousands. Just check
        // the output isn't the same as the en-US comma form.
        expect(out).not.toBe('1,234,567');
        expect(out).toMatch(/1\D234\D567/);
    });

    it('falls back to detected locale when locale is undefined', () => {
        const out = formatNumberLocale(1000);
        expect(out).toBeTruthy();
        expect(typeof out).toBe('string');
    });

    it('coerces to plain string when Intl.NumberFormat throws (invalid locale)', () => {
        // 'xx-INVALID' is rejected by Intl in some engines; helper should not crash.
        const out = formatNumberLocale(42, 'xx-INVALID-AAAA-BBBB');
        expect(out).toBeTruthy();
    });
});

describe('formatDateLocale + formatTimeLocale', () => {
    beforeEach(() => __resetDetectedLocaleForTest());

    it('en-US date — produces a string containing the year', () => {
        const out = formatDateLocale(new Date(2026, 4, 4, 15, 42), 'en-US');
        expect(out).toMatch(/2026/);
    });

    it('de-DE date — uses dot as date separator', () => {
        const out = formatDateLocale(new Date(2026, 4, 4), 'de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
        expect(out).toContain('04.05.2026');
    });

    it('formatTimeLocale defaults to short hour:minute', () => {
        const out = formatTimeLocale(new Date(2026, 4, 4, 15, 42), 'en-US');
        expect(out).toMatch(/3:42|15:42/);
    });

    it('accepts epoch ms input as well as Date object', () => {
        const ts = Date.UTC(2026, 4, 4, 12, 0);
        const a = formatDateLocale(ts, 'en-US');
        const b = formatDateLocale(new Date(ts), 'en-US');
        expect(a).toBe(b);
    });
});

// ── Wave 33 — disableTrendPills opt-out plumbing ─────────────────────────────

describe('Wave 33 — parseCustomSections + getDisabledTrendPillSectionTitles', () => {
    it('parseCustomSections preserves disableTrendPills=true', () => {
        const json = JSON.stringify([
            { name: 'Customer Pulse', instruction: 'Summarise sentiment', disableTrendPills: true },
            { name: 'Inventory Watch', instruction: 'Stock-out risks' }
        ]);
        const parsed = parseCustomSections(json);
        expect(parsed).toHaveLength(2);
        expect(parsed[0].disableTrendPills).toBe(true);
        // Default: undefined when not explicitly true (NOT false — keeps payload lean).
        expect(parsed[1].disableTrendPills).toBeUndefined();
    });

    it('parseCustomSections ignores non-true disableTrendPills values', () => {
        const json = JSON.stringify([
            { name: 'A', instruction: 'a', disableTrendPills: 'yes' },
            { name: 'B', instruction: 'b', disableTrendPills: 1 },
            { name: 'C', instruction: 'c', disableTrendPills: false },
        ]);
        const parsed = parseCustomSections(json);
        expect(parsed).toHaveLength(3);
        for (const s of parsed) expect(s.disableTrendPills).toBeUndefined();
    });

    it('getDisabledTrendPillSectionTitles returns UPPER-CASED names of opted-out sections', () => {
        const json = JSON.stringify([
            { name: 'Customer Pulse', instruction: 'x', disableTrendPills: true },
            { name: 'inventory watch', instruction: 'y' },
            { name: 'Quality Spotlight', instruction: 'z', disableTrendPills: true }
        ]);
        const set = getDisabledTrendPillSectionTitles(json);
        expect(set.has('CUSTOMER PULSE')).toBe(true);
        expect(set.has('QUALITY SPOTLIGHT')).toBe(true);
        expect(set.has('INVENTORY WATCH')).toBe(false);
        expect(set.size).toBe(2);
    });

    it('getDisabledTrendPillSectionTitles handles empty / malformed input safely', () => {
        expect(getDisabledTrendPillSectionTitles('').size).toBe(0);
        expect(getDisabledTrendPillSectionTitles(undefined).size).toBe(0);
        expect(getDisabledTrendPillSectionTitles('not json').size).toBe(0);
        expect(getDisabledTrendPillSectionTitles('{"not":"array"}').size).toBe(0);
    });
});

// ── Wave 37 — lockedOn / userToggleable round-trip ──────────────────────────

describe('Wave 37 — parseCustomSections preserves viewer-toggle markers', () => {
    it('parseCustomSections preserves lockedOn=true', () => {
        const json = JSON.stringify([
            { name: 'Executive Lede', instruction: 'Top-line summary', lockedOn: true },
            { name: 'Customer Pulse', instruction: 'Sentiment recap' }
        ]);
        const parsed = parseCustomSections(json);
        expect(parsed).toHaveLength(2);
        expect(parsed[0].lockedOn).toBe(true);
        // Default — undefined when not explicitly true (keeps payload lean).
        expect(parsed[1].lockedOn).toBeUndefined();
    });

    it('parseCustomSections preserves userToggleable=false', () => {
        const json = JSON.stringify([
            { name: 'Internal Notes', instruction: 'Audit trail', userToggleable: false },
            { name: 'Customer Pulse', instruction: 'Sentiment recap' }
        ]);
        const parsed = parseCustomSections(json);
        expect(parsed).toHaveLength(2);
        expect(parsed[0].userToggleable).toBe(false);
        // Default — undefined when not explicitly false.
        expect(parsed[1].userToggleable).toBeUndefined();
    });

    it('parseCustomSections ignores non-true lockedOn / non-false userToggleable values', () => {
        const json = JSON.stringify([
            { name: 'A', instruction: 'a', lockedOn: 'yes', userToggleable: 0 },
            { name: 'B', instruction: 'b', lockedOn: 1, userToggleable: 'hide' },
            { name: 'C', instruction: 'c', lockedOn: false, userToggleable: true },
        ]);
        const parsed = parseCustomSections(json);
        expect(parsed).toHaveLength(3);
        for (const s of parsed) {
            expect(s.lockedOn).toBeUndefined();
            // userToggleable is preserved ONLY when explicitly false.
            expect(s.userToggleable).toBeUndefined();
        }
    });

    it('parseCustomSections round-trips lockedOn AND userToggleable=false on the same section', () => {
        const json = JSON.stringify([
            { name: 'Always-on Snapshot', instruction: 'x', lockedOn: true, userToggleable: false },
        ]);
        const parsed = parseCustomSections(json);
        expect(parsed).toHaveLength(1);
        expect(parsed[0].lockedOn).toBe(true);
        expect(parsed[0].userToggleable).toBe(false);
    });
});
