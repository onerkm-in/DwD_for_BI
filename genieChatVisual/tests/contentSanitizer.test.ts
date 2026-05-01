import { describe, it, expect } from 'vitest';
import {
    stripTrailingProse,
    stripTrailingProseKeywordsOnly,
    stripHeadlineChrome,
    cleanInsightsContent,
    STRUCTURED_LIST_SECTIONS,
    STRUCTURED_TABLE_SECTIONS,
    TRAILING_WRAP_UP_PATTERNS
} from '../src/rendering/contentSanitizer';

describe('contentSanitizer', () => {
    it('exports the section sets', () => {
        expect(STRUCTURED_LIST_SECTIONS.has('RISKS')).toBe(true);
        expect(STRUCTURED_TABLE_SECTIONS.has('CATEGORY MIX')).toBe(true);
        expect(TRAILING_WRAP_UP_PATTERNS.length).toBeGreaterThan(0);
    });

    describe('stripTrailingProseKeywordsOnly', () => {
        it('drops content from "Bottom Line Up Front" to end', () => {
            const input = '- bullet one\n- bullet two\nBottom Line Up Front: do thing.';
            const out = stripTrailingProseKeywordsOnly(input);
            expect(out).toBe('- bullet one\n- bullet two');
        });

        it('passes clean text through unchanged', () => {
            const input = 'Just some narrative content with numbers like 12.34%.';
            expect(stripTrailingProseKeywordsOnly(input)).toBe(input);
        });

        it('returns empty string for empty input', () => {
            expect(stripTrailingProseKeywordsOnly('')).toBe('');
        });

        it('drops content starting from "Overall," wrap-up', () => {
            const out = stripTrailingProseKeywordsOnly('First line.\nSecond line.\nOverall, sales are up.');
            expect(out).toBe('First line.\nSecond line.');
        });
    });

    describe('stripTrailingProse', () => {
        it('keeps trailing prose when no sectionTitle is provided', () => {
            const input = '- a\n- b\nTrailing prose text.';
            expect(stripTrailingProse(input)).toBe(input);
        });

        it('drops trailing prose for STRUCTURED_LIST_SECTIONS sections', () => {
            const input = '- risk one\n- risk two\nClosing prose paragraph.';
            const out = stripTrailingProse(input, 'RISKS');
            expect(out).toBe('- risk one\n- risk two');
        });

        it('drops trailing prose for STRUCTURED_TABLE_SECTIONS sections', () => {
            const input = '| a | b |\n|---|---|\n| 1 | 2 |\nClosing note.';
            const out = stripTrailingProse(input, 'CATEGORY MIX');
            expect(out).toContain('| 1 | 2 |');
            expect(out).not.toContain('Closing note');
        });

        it('L4 — drops dangling-noun bullet after a TABLE_SECTIONS table', () => {
            const input = [
                '| Category | Sales | Margin % |',
                '|---|---|---|',
                '| Furniture | $741,999.80 | 2.49 |',
                '',
                '- Bookcases, Supplies, Tables'
            ].join('\n');
            const out = stripTrailingProse(input, 'CATEGORY MIX');
            expect(out).toContain('| Furniture |');
            expect(out).not.toContain('Bookcases, Supplies, Tables');
        });

        it('L4 — keeps INFORMATIVE bullet (colon-labelled) after a TABLE_SECTIONS table', () => {
            const input = [
                '| Category | Sales | Margin % |',
                '|---|---|---|',
                '| Furniture | $741,999.80 | 2.49 |',
                '',
                '- Profit-negative sub-categories: bookcases, tables'
            ].join('\n');
            const out = stripTrailingProse(input, 'CATEGORY MIX');
            expect(out).toContain('Profit-negative sub-categories');
        });

        it('L4 — keeps a bullet that contains a number or percent after the table', () => {
            const input = [
                '| Region | Revenue | Margin % |',
                '|---|---|---|',
                '| West | $250,128.37 | 17.51% |',
                '',
                '- Top 3 regions account for 78% of revenue'
            ].join('\n');
            const out = stripTrailingProse(input, 'REGIONAL BREAKDOWN');
            expect(out).toContain('Top 3 regions account for 78%');
        });

        it('keeps content when section is not in any structured set', () => {
            const input = 'Some prose.\nMore prose.';
            const out = stripTrailingProse(input, 'HEADLINE');
            expect(out).toBe(input);
        });

        it('truncates from earliest known wrap-up keyword regardless of section type', () => {
            const out = stripTrailingProse('- alpha\nIn summary, things are fine.', 'TRENDS');
            expect(out).toBe('- alpha');
        });

        it('50.E — strips SITUATION / IMPLICATION chrome from HEADLINE bodies', () => {
            const input = 'SITUATION: **$2.30M** sales are up. IMPLICATION: performance is on-track.';
            const out = stripTrailingProse(input, 'HEADLINE');
            expect(out).toBe('**$2.30M** sales are up. performance is on-track.');
        });

        it('50.E — leaves non-HEADLINE label text untouched', () => {
            const input = 'SITUATION: use this exact troubleshooting label.';
            expect(stripHeadlineChrome(input, 'RISKS')).toBe(input);
        });
    });

    describe('cleanInsightsContent', () => {
        it('passes section-less content through the keyword stripper', () => {
            const input = 'Headline para.\nBottom Line Up Front: skip me.';
            const out = cleanInsightsContent(input);
            expect(out).toBe('Headline para.');
        });

        it('strips trailing prose section-by-section', () => {
            const input = [
                '## RISKS',
                '- supplier dependency',
                'Closing thought.',
                '',
                '## CATEGORY MIX',
                '| a | b |',
                '|---|---|',
                '| 1 | 2 |',
                'Overall, the mix is healthy.'
            ].join('\n');
            const out = cleanInsightsContent(input);
            expect(out).toContain('## RISKS');
            expect(out).toContain('- supplier dependency');
            expect(out).not.toContain('Closing thought');
            expect(out).toContain('| 1 | 2 |');
            expect(out).not.toContain('Overall, the mix');
        });

        it('is idempotent', () => {
            const input = '## RISKS\n- one\n- two\nIn conclusion, end.';
            const once  = cleanInsightsContent(input);
            const twice = cleanInsightsContent(once);
            expect(twice).toBe(once);
        });

        it('returns empty for empty input', () => {
            expect(cleanInsightsContent('')).toBe('');
        });

        it('50.E — applies HEADLINE chrome stripping during copy cleanup', () => {
            const input = '## HEADLINE\nSITUATION: **$2.30M** sales. IMPLICATION: on-track.';
            const out = cleanInsightsContent(input);
            expect(out).toBe('## HEADLINE\n**$2.30M** sales. on-track.');
        });
    });
});
