import { describe, it, expect, beforeEach } from 'vitest';
import {
    buildInsightsCacheKey,
    readInsightsCache,
    writeInsightsCache,
    clearInsightsCache,
    composeInsightsSettingsFingerprint,
    _internals,
    type CachedInsightsEntry,
    type InsightsCacheKeyArgs,
    type InsightsSettingsFingerprintInput
} from '../src/insightsCache';

const baseKeyArgs: InsightsCacheKeyArgs = {
    spaceKey: 'space1',
    assistantProfile: 'sales',
    spaceId: 'space-id-abc',
    connectionMode: 'proxy',
    roleMode: 'analyst',
    selectedFilters: { region: 'West', segment: 'Consumer' },
    customPromptId: null,
    customPromptText: '',
    kbFlags: { kpiSnapshot: true, trends: true }
};

function makeEntry(overrides: Partial<CachedInsightsEntry> = {}): CachedInsightsEntry {
    return {
        content: '## HEADLINE\nSales up 20%.',
        status: 'COMPLETED',
        sqlQuery: 'SELECT 1',
        viewMode: 'narrative',
        stageTitles: ['HEADLINE', 'TRENDS'],
        stageStatuses: ['done', 'done'],
        generatedAt: Date.now(),
        ...overrides
    };
}

beforeEach(() => {
    // Wipe both tiers so tests don't bleed into each other.
    try { globalThis.localStorage?.clear(); } catch { /* ignore */ }
    // Force the module-level memory map to forget keys we know about by
    // calling clear on every key we'll create in the suite.
    const variants: InsightsCacheKeyArgs[] = [
        baseKeyArgs,
        { ...baseKeyArgs, spaceKey: 'space2' },
        { ...baseKeyArgs, selectedFilters: { region: 'East', segment: 'Consumer' } },
        { ...baseKeyArgs, customPromptId: 'risks' },
        { ...baseKeyArgs, customPromptId: 'opportunities' },
        { ...baseKeyArgs, kbFlags: { kpiSnapshot: false, trends: true } }
    ];
    for (const v of variants) clearInsightsCache(buildInsightsCacheKey(v));
});

describe('buildInsightsCacheKey', () => {
    it('produces a stable key for identical inputs', () => {
        const a = buildInsightsCacheKey(baseKeyArgs);
        const b = buildInsightsCacheKey({ ...baseKeyArgs });
        expect(a).toBe(b);
        expect(a.startsWith(_internals.CACHE_PREFIX)).toBe(true);
    });

    it('changes when spaceKey changes', () => {
        const a = buildInsightsCacheKey(baseKeyArgs);
        const b = buildInsightsCacheKey({ ...baseKeyArgs, spaceKey: 'space2' });
        expect(a).not.toBe(b);
    });

    it('changes when filter selection changes', () => {
        const a = buildInsightsCacheKey(baseKeyArgs);
        const b = buildInsightsCacheKey({ ...baseKeyArgs, selectedFilters: { region: 'East', segment: 'Consumer' } });
        expect(a).not.toBe(b);
    });

    it('is order-independent for filter keys', () => {
        const a = buildInsightsCacheKey({ ...baseKeyArgs, selectedFilters: { region: 'West', segment: 'Consumer' } });
        const b = buildInsightsCacheKey({ ...baseKeyArgs, selectedFilters: { segment: 'Consumer', region: 'West' } });
        expect(a).toBe(b);
    });

    it('changes when KB flags change', () => {
        const a = buildInsightsCacheKey(baseKeyArgs);
        const b = buildInsightsCacheKey({ ...baseKeyArgs, kbFlags: { kpiSnapshot: false, trends: true } });
        expect(a).not.toBe(b);
    });

    it('changes when custom prompt id changes', () => {
        const a = buildInsightsCacheKey({ ...baseKeyArgs, customPromptId: 'risks' });
        const b = buildInsightsCacheKey({ ...baseKeyArgs, customPromptId: 'opportunities' });
        expect(a).not.toBe(b);
    });
});

describe('writeInsightsCache / readInsightsCache', () => {
    it('round-trips a fresh entry', () => {
        const key = buildInsightsCacheKey(baseKeyArgs);
        const entry = makeEntry();
        writeInsightsCache(key, entry);
        const out = readInsightsCache(key);
        expect(out).not.toBeNull();
        expect(out!.content).toBe(entry.content);
        expect(out!.stageTitles).toEqual(entry.stageTitles);
    });

    it('returns null for unknown keys', () => {
        expect(readInsightsCache('dwd-ai-insights:v1:nope')).toBeNull();
    });

    it('returns null when the entry has expired', () => {
        const key = buildInsightsCacheKey(baseKeyArgs);
        const oldEntry = makeEntry({ generatedAt: Date.now() - (_internals.DEFAULT_CACHE_TTL_MS + 1000) });
        writeInsightsCache(key, oldEntry);
        const out = readInsightsCache(key);
        expect(out).toBeNull();
    });

    it('treats two distinct keys as independent slots', () => {
        const k1 = buildInsightsCacheKey(baseKeyArgs);
        const k2 = buildInsightsCacheKey({ ...baseKeyArgs, spaceKey: 'space2' });
        writeInsightsCache(k1, makeEntry({ content: 'first' }));
        writeInsightsCache(k2, makeEntry({ content: 'second' }));
        expect(readInsightsCache(k1)!.content).toBe('first');
        expect(readInsightsCache(k2)!.content).toBe('second');
    });
});

describe('configurable cache TTL (IDEA-009)', () => {
    it('honours a per-call TTL override on read (short TTL → expired)', () => {
        const key = buildInsightsCacheKey({ ...baseKeyArgs, spaceKey: 'ttlShort' });
        writeInsightsCache(key, makeEntry({ generatedAt: Date.now() - 6 * 60 * 1000 }));
        expect(readInsightsCache(key, undefined, 5 * 60 * 1000)).toBeNull();
    });

    it('honours a per-call TTL override on read (long TTL → still alive)', () => {
        const key = buildInsightsCacheKey({ ...baseKeyArgs, spaceKey: 'ttlLong' });
        writeInsightsCache(key, makeEntry({ generatedAt: Date.now() - 6 * 60 * 1000 }));
        expect(readInsightsCache(key, undefined, 60 * 60 * 1000)).not.toBeNull();
    });

    it('skips writing when TTL is 0 (caching disabled)', () => {
        const key = buildInsightsCacheKey({ ...baseKeyArgs, spaceKey: 'spaceTtlZero' });
        writeInsightsCache(key, makeEntry({ content: 'should not persist' }), 0);
        expect(readInsightsCache(key)).toBeNull();
    });

    it('skips reading when TTL is 0 (caching disabled)', () => {
        const key = buildInsightsCacheKey({ ...baseKeyArgs, spaceKey: 'spaceReadZero' });
        // Write with normal TTL so the entry exists.
        writeInsightsCache(key, makeEntry({ content: 'in cache' }));
        // Read with TTL=0 should bypass the cache and return null even
        // though the entry is fresh.
        expect(readInsightsCache(key, undefined, 0)).toBeNull();
    });

    it('default TTL behaviour is preserved when no TTL is passed', () => {
        const key = buildInsightsCacheKey({ ...baseKeyArgs, spaceKey: 'spaceDefaultTtl' });
        writeInsightsCache(key, makeEntry({ content: 'default' }));
        expect(readInsightsCache(key)).not.toBeNull();
    });
});

describe('clearInsightsCache', () => {
    it('makes a previously-written entry unreadable', () => {
        const key = buildInsightsCacheKey(baseKeyArgs);
        writeInsightsCache(key, makeEntry());
        expect(readInsightsCache(key)).not.toBeNull();
        clearInsightsCache(key);
        expect(readInsightsCache(key)).toBeNull();
    });

    it('only clears the targeted key', () => {
        const k1 = buildInsightsCacheKey(baseKeyArgs);
        const k2 = buildInsightsCacheKey({ ...baseKeyArgs, spaceKey: 'space2' });
        writeInsightsCache(k1, makeEntry({ content: 'one' }));
        writeInsightsCache(k2, makeEntry({ content: 'two' }));
        clearInsightsCache(k1);
        expect(readInsightsCache(k1)).toBeNull();
        expect(readInsightsCache(k2)).not.toBeNull();
    });
});

// IDEA-039 Phase 1 — settings fingerprint parity. Each captured field must
// independently bust the resulting cache key. Reorder of the fields requires
// bumping CACHE_PREFIX, so a stable string equality is also asserted.
describe('composeInsightsSettingsFingerprint (IDEA-039 parity)', () => {
    const baseInput: InsightsSettingsFingerprintInput = {
        insightsAuthoringMode: 'preset',
        insightsDomain: 'Sales',
        insightsCustomSections: '[]',
        insightsDomainGuidance: '',
        metricDirectionRules: '',
        insightsMetricDirections: '',
        domainGuidance: 'You are the sales assistant.',
        genieFields: 'sales, profit',
        sendContextToGenie: true,
        host: 'https://example.cloud.databricks.com',
        apiBaseUrl: 'http://127.0.0.1:8787'
    };

    function keyFor(input: InsightsSettingsFingerprintInput): string {
        return buildInsightsCacheKey({
            ...baseKeyArgs,
            customPromptText: composeInsightsSettingsFingerprint(input)
        });
    }

    it('produces a stable fingerprint for identical inputs', () => {
        const a = composeInsightsSettingsFingerprint(baseInput);
        const b = composeInsightsSettingsFingerprint({ ...baseInput });
        expect(a).toBe(b);
    });

    it('emits fields in the documented order', () => {
        // Lock the field order; any reorder must come with a CACHE_PREFIX bump.
        const fp = composeInsightsSettingsFingerprint(baseInput);
        expect(fp).toBe([
            'mode:preset',
            'domain:Sales',
            'sections:[]',
            'idg:',
            'mdr:',
            'imd:',
            'dg:You are the sales assistant.',
            'gf:sales, profit',
            'sendCtx:1',
            'host:https://example.cloud.databricks.com',
            'api:http://127.0.0.1:8787',
            // Wave 27 — governance fields appended (Section C + Section H).
            'rfc:', 'rmrf:', 'rro:0', 'cte:', 'sft:', 'rls:0',
        ].join('|'));
    });

    const fields: { name: string; mutate: (i: InsightsSettingsFingerprintInput) => InsightsSettingsFingerprintInput }[] = [
        { name: 'insightsAuthoringMode', mutate: i => ({ ...i, insightsAuthoringMode: 'manual' }) },
        { name: 'insightsDomain',        mutate: i => ({ ...i, insightsDomain: 'Customer' }) },
        { name: 'insightsCustomSections', mutate: i => ({ ...i, insightsCustomSections: '[{"name":"X","instruction":"y"}]' }) },
        { name: 'insightsDomainGuidance', mutate: i => ({ ...i, insightsDomainGuidance: 'Insights-only override text.' }) },
        { name: 'metricDirectionRules',  mutate: i => ({ ...i, metricDirectionRules: 'returns: lower is better' }) },
        { name: 'insightsMetricDirections',  mutate: i => ({ ...i, insightsMetricDirections: '[{"name":"Returns","higherIsBetter":false}]' }) },
        { name: 'domainGuidance',        mutate: i => ({ ...i, domainGuidance: 'New guidance text.' }) },
        { name: 'genieFields',           mutate: i => ({ ...i, genieFields: 'order_id, customer_id' }) },
        { name: 'sendContextToGenie',    mutate: i => ({ ...i, sendContextToGenie: false }) },
        { name: 'host',                  mutate: i => ({ ...i, host: 'https://other.cloud.databricks.com' }) },
        { name: 'apiBaseUrl',            mutate: i => ({ ...i, apiBaseUrl: 'http://127.0.0.1:9999' }) },
        // Wave 27 — verify each governance field independently busts the key.
        { name: 'runtimeForbiddenColumns',  mutate: i => ({ ...i, runtimeForbiddenColumns: 'email, ssn' }) },
        { name: 'runtimeMandatoryRowFilter', mutate: i => ({ ...i, runtimeMandatoryRowFilter: "region = 'APAC'" }) },
        { name: 'runtimeReadOnlyEnforced',  mutate: i => ({ ...i, runtimeReadOnlyEnforced: true }) },
        { name: 'sqlCtePreamble',           mutate: i => ({ ...i, sqlCtePreamble: 'WITH x AS (SELECT 1)' }) },
        { name: 'sqlForbiddenTables',       mutate: i => ({ ...i, sqlForbiddenTables: 'pii_audit' }) },
        { name: 'sqlRlsHintEnabled',        mutate: i => ({ ...i, sqlRlsHintEnabled: true }) },
    ];

    for (const f of fields) {
        it(`changing \`${f.name}\` busts the cache key`, () => {
            const before = keyFor(baseInput);
            const after  = keyFor(f.mutate(baseInput));
            expect(after).not.toBe(before);
        });
    }

    it('treats sendContextToGenie boolean precisely (true ≠ false)', () => {
        const t = composeInsightsSettingsFingerprint({ ...baseInput, sendContextToGenie: true });
        const f = composeInsightsSettingsFingerprint({ ...baseInput, sendContextToGenie: false });
        expect(t).not.toBe(f);
        expect(t).toContain('sendCtx:1');
        expect(f).toContain('sendCtx:0');
    });

    it('coerces missing string fields to empty (no undefined leaks)', () => {
        const fp = composeInsightsSettingsFingerprint({});
        // Every segment present; missing values become empty after the colon.
        // Wave 27 appended 6 governance segments at the tail.
        expect(fp).toBe('mode:preset|domain:|sections:|idg:|mdr:|imd:|dg:|gf:|sendCtx:0|host:|api:|rfc:|rmrf:|rro:0|cte:|sft:|rls:0');
    });

    // Wave 27 — boolean precision for the new toggle fields.
    it('treats runtimeReadOnlyEnforced boolean precisely (true ≠ false)', () => {
        const t = composeInsightsSettingsFingerprint({ ...baseInput, runtimeReadOnlyEnforced: true });
        const f = composeInsightsSettingsFingerprint({ ...baseInput, runtimeReadOnlyEnforced: false });
        expect(t).not.toBe(f);
        expect(t).toContain('rro:1');
        expect(f).toContain('rro:0');
    });

    it('treats sqlRlsHintEnabled boolean precisely (true ≠ false)', () => {
        const t = composeInsightsSettingsFingerprint({ ...baseInput, sqlRlsHintEnabled: true });
        const f = composeInsightsSettingsFingerprint({ ...baseInput, sqlRlsHintEnabled: false });
        expect(t).not.toBe(f);
        expect(t).toContain('rls:1');
        expect(f).toContain('rls:0');
    });
});
