// Wave 35 Phase 1 — sqlSection foundation tests.
// Type guards + legacy migration + cache key extension + TTL contract.
// Phase 2 will add executor / EXPLAIN / renderer test files.

import { describe, it, expect } from 'vitest';
import {
    type AnySection,
    type AiSection,
    type SqlSection,
    isAiSection,
    isSqlSection,
    normalizeSection,
    validateSqlSection,
    SQL_SECTION_MAX_LENGTH,
} from '../src/sqlSection';
import {
    buildInsightsCacheKey,
    computeSqlHash,
    SQL_SECTION_CACHE_TTL_MS,
    _internals,
    type InsightsCacheKeyArgs,
} from '../src/insightsCache';

const baseKeyArgs: InsightsCacheKeyArgs = {
    spaceKey: 'space1',
    assistantProfile: 'sales',
    spaceId: 'space-id-abc',
    connectionMode: 'proxy',
    roleMode: 'analyst',
    selectedFilters: { region: 'West' },
    customPromptId: null,
    customPromptText: '',
    kbFlags: { kpiSnapshot: true },
};

describe('Wave 35 Phase 1 — sqlSection types & migration', () => {
    it('legacy section (no kind field) parses as kind:"ai" with backwards-compat title/instructions', () => {
        const legacy = { title: 'Headline', promptInstructions: 'Tell me the top trend.' };
        const out = normalizeSection(legacy);
        expect(out.kind).toBe('ai');
        const ai = out as AiSection;
        expect(ai.title).toBe('Headline');
        expect(ai.promptInstructions).toBe('Tell me the top trend.');
    });

    it('legacy section with `prompt` alias still parses as ai (pre-v34 compat)', () => {
        const legacy = { title: 'Risks', prompt: 'List the top three risks.' };
        const out = normalizeSection(legacy);
        expect(isAiSection(out)).toBe(true);
        expect((out as AiSection).promptInstructions).toBe('List the top three risks.');
    });

    it('new section parses as kind:"sql" preserving render + format', () => {
        const input = {
            kind: 'sql',
            title: 'Revenue YTD',
            sql: 'SELECT SUM(amount) FROM scoped_sales',
            resultRender: 'kpi',
            format: { numberStyle: 'currency', showPriorPeriodDelta: true },
        };
        const out = normalizeSection(input);
        expect(out.kind).toBe('sql');
        const s = out as SqlSection;
        expect(s.title).toBe('Revenue YTD');
        expect(s.sql).toContain('SELECT');
        expect(s.resultRender).toBe('kpi');
        expect(s.format?.numberStyle).toBe('currency');
        expect(s.format?.showPriorPeriodDelta).toBe(true);
    });

    it('normalizeSection defaults missing resultRender to "kpi" and drops bogus values', () => {
        const out = normalizeSection({ kind: 'sql', title: 't', sql: 'SELECT 1', resultRender: 'gibberish' });
        expect((out as SqlSection).resultRender).toBe('kpi');
    });

    it('normalizeSection never throws on garbage input — returns ai default', () => {
        expect(normalizeSection(null).kind).toBe('ai');
        expect(normalizeSection(undefined).kind).toBe('ai');
        expect(normalizeSection(42).kind).toBe('ai');
        expect(normalizeSection({ kind: 'unknown-kind' }).kind).toBe('ai');
    });
});

describe('Wave 35 Phase 1 — type guards', () => {
    it('isAiSection accepts ai sections, rejects sql sections', () => {
        const ai: AnySection = { kind: 'ai', title: 't', promptInstructions: 'p' };
        const sql: AnySection = { kind: 'sql', title: 't', sql: 'SELECT 1', resultRender: 'kpi' };
        expect(isAiSection(ai)).toBe(true);
        expect(isAiSection(sql)).toBe(false);
        expect(isAiSection(null)).toBe(false);
        expect(isAiSection(undefined)).toBe(false);
    });

    it('isSqlSection accepts sql sections, rejects ai sections', () => {
        const ai: AnySection = { kind: 'ai', title: 't', promptInstructions: 'p' };
        const sql: AnySection = { kind: 'sql', title: 't', sql: 'SELECT 1', resultRender: 'kpi' };
        expect(isSqlSection(sql)).toBe(true);
        expect(isSqlSection(ai)).toBe(false);
        expect(isSqlSection(null)).toBe(false);
    });
});

describe('Wave 35 Phase 1 — validateSqlSection', () => {
    it('returns no errors for a clean SELECT', () => {
        const s: SqlSection = { kind: 'sql', title: 'KPI', sql: 'SELECT SUM(x) FROM t', resultRender: 'kpi' };
        expect(validateSqlSection(s)).toEqual([]);
    });

    it('flags empty SQL and missing title', () => {
        const errors = validateSqlSection({ kind: 'sql', title: '', sql: '   ', resultRender: 'kpi' });
        expect(errors.some(e => /empty/i.test(e))).toBe(true);
        expect(errors.some(e => /title/i.test(e))).toBe(true);
    });

    it('flags forbidden DML keywords (DROP, DELETE, INSERT, UPDATE)', () => {
        const sqls = [
            'DROP TABLE foo',
            'DELETE FROM foo',
            'INSERT INTO foo VALUES (1)',
            'UPDATE foo SET x = 1',
            'TRUNCATE TABLE foo',
            'ALTER TABLE foo ADD COLUMN y INT',
            'GRANT SELECT ON foo TO bar',
            'CREATE TABLE bar AS SELECT * FROM foo',
        ];
        for (const sql of sqls) {
            const errors = validateSqlSection({ kind: 'sql', title: 'x', sql, resultRender: 'kpi' });
            expect(errors.some(e => /forbidden/i.test(e))).toBe(true);
        }
    });

    it('flags unbalanced parentheses', () => {
        const open = validateSqlSection({ kind: 'sql', title: 'x', sql: 'SELECT (a + b FROM t', resultRender: 'kpi' });
        expect(open.some(e => /paren/i.test(e))).toBe(true);
        const close = validateSqlSection({ kind: 'sql', title: 'x', sql: 'SELECT a) FROM t', resultRender: 'kpi' });
        expect(close.some(e => /paren/i.test(e))).toBe(true);
    });

    it('flags overly long SQL bodies', () => {
        const huge = 'SELECT 1 FROM t WHERE x IN (' + Array(SQL_SECTION_MAX_LENGTH).fill('1').join(',') + ')';
        const errors = validateSqlSection({ kind: 'sql', title: 'x', sql: huge, resultRender: 'kpi' });
        expect(errors.some(e => /length/i.test(e))).toBe(true);
    });
});

describe('Wave 35 Phase 1 — insightsCache integration', () => {
    it('CACHE_PREFIX has been bumped to v6', () => {
        expect(_internals.CACHE_PREFIX).toBe('dwd-ai-insights:v6:');
    });

    it('cache key changes when the SQL body of a section changes', () => {
        const sectionsA = [{ kind: 'sql', title: 'Revenue', sql: 'SELECT SUM(amount) FROM sales' }];
        const sectionsB = [{ kind: 'sql', title: 'Revenue', sql: 'SELECT SUM(net_amount) FROM sales' }];
        const keyA = buildInsightsCacheKey({ ...baseKeyArgs, sqlHash: computeSqlHash(sectionsA) });
        const keyB = buildInsightsCacheKey({ ...baseKeyArgs, sqlHash: computeSqlHash(sectionsB) });
        expect(keyA).not.toBe(keyB);
    });

    it('cache key is stable across SQL section reorder (sorted by title)', () => {
        const ordered = [
            { kind: 'sql', title: 'Alpha', sql: 'SELECT 1' },
            { kind: 'sql', title: 'Beta', sql: 'SELECT 2' },
        ];
        const reordered = [
            { kind: 'sql', title: 'Beta', sql: 'SELECT 2' },
            { kind: 'sql', title: 'Alpha', sql: 'SELECT 1' },
        ];
        expect(computeSqlHash(ordered)).toBe(computeSqlHash(reordered));
        const keyA = buildInsightsCacheKey({ ...baseKeyArgs, sqlHash: computeSqlHash(ordered) });
        const keyB = buildInsightsCacheKey({ ...baseKeyArgs, sqlHash: computeSqlHash(reordered) });
        expect(keyA).toBe(keyB);
    });

    it('AI-only section list yields empty sqlHash and a v6 key indistinguishable from no-hash', () => {
        const aiOnly = [{ kind: 'ai', title: 'Headline' }];
        expect(computeSqlHash(aiOnly)).toBe('');
        const keyWithHash = buildInsightsCacheKey({ ...baseKeyArgs, sqlHash: '' });
        const keyWithoutHash = buildInsightsCacheKey({ ...baseKeyArgs });
        expect(keyWithHash).toBe(keyWithoutHash);
        expect(keyWithHash.startsWith('dwd-ai-insights:v6:')).toBe(true);
    });

    it('SQL-section TTL is 4h and AI default TTL is 30 min', () => {
        expect(SQL_SECTION_CACHE_TTL_MS).toBe(4 * 60 * 60 * 1000);
        expect(_internals.DEFAULT_CACHE_TTL_MS).toBe(30 * 60 * 1000);
        expect(SQL_SECTION_CACHE_TTL_MS).toBeGreaterThan(_internals.DEFAULT_CACHE_TTL_MS);
        expect(SQL_SECTION_CACHE_TTL_MS / _internals.DEFAULT_CACHE_TTL_MS).toBe(8);
    });
});
