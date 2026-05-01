import { describe, it, expect } from 'vitest';
import {
    stripTrailingProse,
    stripTrailingProseKeywordsOnly,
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

        it('keeps content when section is not in any structured set', () => {
            const input = 'Some prose.\nMore prose.';
            const out = stripTrailingProse(input, 'HEADLINE');
            expect(out).toBe(input);
        });

        it('truncates from earliest known wrap-up keyword regardless of section type', () => {
            const out = stripTrailingProse('- alpha\nIn summary, things are fine.', 'TRENDS');
            expect(out).toBe('- alpha');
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
    });
});
