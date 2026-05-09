/**
 * insightsStageValidator.test.ts — Cycle 23
 *
 * Coverage for the per-stage format-compliance validators that drive
 * the auto-retry path in visual.tsx runStage. Each universal section
 * has a known-good sample (validates to ok:true) plus the actual
 * failure modes we observed in live testing (validates to ok:false
 * with a meaningful reason + retryDirective).
 */

import { describe, expect, it } from 'vitest';
import {
    validateStageOutput,
    buildRetryPrompt,
    UNIVERSAL_VALIDATED_TITLES,
} from '../src/insightsStageValidator';

describe('Cycle 23 — insightsStageValidator', () => {
    describe('RECOMMENDED ACTIONS', () => {
        it('passes a 3-item numbered list with imperative verbs', () => {
            const body = [
                '1. Reallocate marketing budget from Furniture (2.49% margin) to Technology (17.40% margin) to lift overall margin by 1pp.',
                '2. Audit Furniture pricing in Central region; aim to recover 2pp by Q4.',
                '3. Pilot a Consumer-segment retention offer in West (1,611 orders).',
            ].join('\n');
            expect(validateStageOutput('RECOMMENDED ACTIONS', body)).toEqual({ ok: true });
        });

        it('fails when body is descriptive prose ("Profit margins vary widely…")', () => {
            const body = 'Profit margins vary widely across segments and categories, with the highest observed in East - Technology - Home Office (29.6%) and the lowest in Central - Furniture - Home Office (-4.7%).';
            const result = validateStageOutput('RECOMMENDED ACTIONS', body);
            expect(result.ok).toBe(false);
            expect(result.reason).toBeDefined();
            expect(result.retryDirective).toContain('STRUCTURAL FAILURE');
        });

        it('fails when body has 1 numbered item instead of 3', () => {
            const body = '1. Reallocate marketing budget to Technology.';
            const result = validateStageOutput('RECOMMENDED ACTIONS', body);
            expect(result.ok).toBe(false);
            expect(result.reason).toMatch(/got 1/);
        });

        it('fails when first action does not start with an imperative verb', () => {
            const body = [
                '1. Total sales of Technology increased to $733K.',
                '2. The profit margin compressed in Q4.',
                '3. Year-over-year growth was strong.',
            ].join('\n');
            const result = validateStageOutput('RECOMMENDED ACTIONS', body);
            expect(result.ok).toBe(false);
            // Either "starts like prose" OR "first action no imperative verb" — both valid.
            expect(result.reason).toBeDefined();
        });

        it('fails on empty body', () => {
            expect(validateStageOutput('RECOMMENDED ACTIONS', '').ok).toBe(false);
            expect(validateStageOutput('RECOMMENDED ACTIONS', '   ').ok).toBe(false);
        });
    });

    describe('RISKS', () => {
        it('passes a 3-item bulleted list', () => {
            const body = [
                '- **Margin compression in Furniture:** Central region down to -4.7%.',
                '- **Concentration risk:** West-Office Supplies-Consumer at 22% of revenue.',
                '- **Inventory pile-up:** Tables sub-category orders down 12% YoY.',
            ].join('\n');
            expect(validateStageOutput('RISKS', body)).toEqual({ ok: true });
        });

        it('fails when only 1 item is present', () => {
            const body = '- Margin compression observed.';
            const result = validateStageOutput('RISKS', body);
            expect(result.ok).toBe(false);
        });
    });

    describe('TRENDS', () => {
        it('passes when numeric references are present', () => {
            const body = 'Year-over-year, total sales rose 14.24% to $733K. Order count climbed 24%.';
            expect(validateStageOutput('TRENDS', body)).toEqual({ ok: true });
        });

        it('fails when no numeric references', () => {
            const body = 'Sales performance has shown consistent growth across the period with strong momentum.';
            const result = validateStageOutput('TRENDS', body);
            expect(result.ok).toBe(false);
            expect(result.reason).toContain('numeric');
        });
    });

    describe('KPI SNAPSHOT', () => {
        it('passes with a markdown pipe-table', () => {
            const body = [
                '| Metric | Value |',
                '|---|---|',
                '| Total Sales | $733K |',
                '| Profit Margin | 12.74% |',
            ].join('\n');
            expect(validateStageOutput('KPI SNAPSHOT', body)).toEqual({ ok: true });
        });

        it('passes with a metric bullet list', () => {
            const body = [
                '- **Total Sales:** $733K (+14% YoY)',
                '- **Profit Margin:** 12.74% (-0.68pp)',
                '- **Order Count:** 1,611 (+24%)',
            ].join('\n');
            expect(validateStageOutput('KPI SNAPSHOT', body)).toEqual({ ok: true });
        });

        it('fails on prose with insufficient metrics', () => {
            const body = 'Sales improved this period.';
            const result = validateStageOutput('KPI SNAPSHOT', body);
            expect(result.ok).toBe(false);
        });
    });

    describe('HEADLINE', () => {
        it('passes a paragraph with a bolded lede', () => {
            const body = '**Total sales reached $733K, up 14.24% YoY.** Profit margin compressed slightly to 12.74% but absolute profit grew with the volume lift.';
            expect(validateStageOutput('HEADLINE', body)).toEqual({ ok: true });
        });

        it('fails when leaked into a numbered list (RECOMMENDED ACTIONS leakage)', () => {
            const body = '1. Reallocate budget to Technology.\n2. Audit Furniture pricing.\n3. Pilot retention.';
            const result = validateStageOutput('HEADLINE', body);
            expect(result.ok).toBe(false);
            expect(result.reason).toContain('numbered-list');
        });
    });

    describe('OPPORTUNITIES + DRIVERS', () => {
        it('OPPORTUNITIES passes a 3-item bullet list', () => {
            const body = '- **A:** opportunity\n- **B:** opportunity\n- **C:** opportunity';
            expect(validateStageOutput('OPPORTUNITIES', body)).toEqual({ ok: true });
        });

        it('DRIVERS passes a 2-item list with metric values', () => {
            // Cycle 47.5 — DRIVERS now requires numeric metrics in at least
            // half the items. Updated from non-numeric "Technology revenue"
            // / "West region order volume" to actual contributor numbers.
            const body = '- Top driver: Technology revenue $836K (52% of total)\n- Second driver: West region 1,611 orders';
            expect(validateStageOutput('DRIVERS', body)).toEqual({ ok: true });
        });

        it('DRIVERS fails when no items cite a numeric metric (cycle 47.5)', () => {
            const body = '- Top driver: Technology revenue\n- Second driver: West region order volume';
            const result = validateStageOutput('DRIVERS', body);
            expect(result.ok).toBe(false);
            expect(result.reason).toContain('drivers cite a metric');
        });
    });

    describe('Custom / unknown sections', () => {
        it('returns ok:true for unknown section titles (no contract)', () => {
            expect(validateStageOutput('CATEGORY MIX', 'whatever the author wants').ok).toBe(true);
            expect(validateStageOutput('REGIONAL BREAKDOWN', '').ok).toBe(true);
            expect(validateStageOutput('GAP ANALYSIS', 'free text').ok).toBe(true);
        });

        it('returns ok:true for empty title', () => {
            expect(validateStageOutput('', 'anything').ok).toBe(true);
        });
    });

    describe('UNIVERSAL_VALIDATED_TITLES set', () => {
        it('contains the 8 universal stages we validate', () => {
            expect(UNIVERSAL_VALIDATED_TITLES.has('RECOMMENDED ACTIONS')).toBe(true);
            expect(UNIVERSAL_VALIDATED_TITLES.has('RISKS')).toBe(true);
            expect(UNIVERSAL_VALIDATED_TITLES.has('TRENDS')).toBe(true);
            expect(UNIVERSAL_VALIDATED_TITLES.has('KPI SNAPSHOT')).toBe(true);
            expect(UNIVERSAL_VALIDATED_TITLES.has('HEADLINE')).toBe(true);
            expect(UNIVERSAL_VALIDATED_TITLES.has('OPPORTUNITIES')).toBe(true);
            expect(UNIVERSAL_VALIDATED_TITLES.has('DRIVERS')).toBe(true);
            expect(UNIVERSAL_VALIDATED_TITLES.has('HEADLINE + KPI SNAPSHOT')).toBe(true);
            expect(UNIVERSAL_VALIDATED_TITLES.has('CATEGORY MIX')).toBe(false);
        });
    });

    describe('buildRetryPrompt', () => {
        it('prepends the directive + failed body before the original prompt', () => {
            const original = 'You are an analytics assistant. Produce ## RECOMMENDED ACTIONS with 3 items.';
            const failed = 'Profit margins vary widely across segments.';
            const validation = validateStageOutput('RECOMMENDED ACTIONS', failed);
            const retry = buildRetryPrompt(original, 'RECOMMENDED ACTIONS', failed, validation);
            expect(retry).toContain('RETRY (LAST CHANCE)');
            expect(retry).toContain('Profit margins vary widely');
            expect(retry).toContain('STRUCTURAL FAILURE');
            expect(retry).toContain(original);
        });

        it('caps failed body at 1500 chars to protect the context window', () => {
            const original = 'orig';
            const huge = 'X'.repeat(5000);
            const validation = { ok: false, reason: 'big', retryDirective: 'D' };
            const retry = buildRetryPrompt(original, 'RECOMMENDED ACTIONS', huge, validation);
            // The cap leaves the trimmed body at most 1500 chars; total
            // prompt should be well under the original 5000-char body.
            expect(retry.length).toBeLessThan(2500);
        });
    });
});
