/**
 * insightsPresetLibrary.test.ts
 *
 * Wave 32.5 — parameterised preset coverage.
 *
 * Pins down:
 *   - Schema: every preset that historically baked currency / percent
 *     thresholds into prose now exposes a typed `params` map and uses
 *     `{{params.X}}` tokens in the matching section's instruction.
 *   - Interpolation: tokens are replaced; missing values fall back to
 *     defaults; unknown keys do NOT leak `{{params.foo}}` into the
 *     materialised prose.
 *   - Sanitisation: hostile values (quotes, semicolons, SQL keywords,
 *     control chars, oversized strings) are neutered before substitution
 *     so author-supplied numbers can't smuggle a prompt-injection payload
 *     into the Genie request body.
 *   - Backwards compat: presets without a `params` field — and the parts
 *     of parameterised presets that don't reference a token — produce
 *     prose string-equal to the source. No silent migration.
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
    CUSTOM_SECTION_PRESETS,
    interpolatePreset,
    defaultParamValues,
    sanitizeParamValue,
    PresetParam,
    CustomSectionPreset,
} from '../src/insightsPresetLibrary';

// ── helpers ──────────────────────────────────────────────────────────────

function findPreset(id: string): CustomSectionPreset {
    const p = CUSTOM_SECTION_PRESETS.find(x => x.id === id);
    if (!p) throw new Error(`preset ${id} not found`);
    return p;
}

// ── 1. SCHEMA — the five at-risk presets are parameterised ─────────────

describe('Wave 32.5 schema — parameterised presets declare params', () => {
    it.each([
        ['swot-analysis', ['materialityThreshold', 'materialityCurrency', 'marginGreenPct', 'marginRedPct', 'growthThresholdPct']],
        ['pareto-8020', ['atRiskThresholdPct']],
        ['anomaly-detection', ['zScoreThreshold', 'zScoreSecondaryThreshold']],
        ['bcg-matrix', ['divestMarginFloorPct']],
        ['finance-budget', ['materialityThreshold', 'materialityCurrency']],
    ])('preset %s declares all expected param keys', (id, requiredKeys) => {
        const preset = findPreset(id);
        expect(preset.params).toBeDefined();
        for (const key of requiredKeys) {
            expect(preset.params).toHaveProperty(key);
        }
    });

    it('every parameterised preset has at least one section instruction that references {{params.X}}', () => {
        const parameterised = CUSTOM_SECTION_PRESETS.filter(p => !!p.params);
        expect(parameterised.length).toBeGreaterThanOrEqual(5);
        for (const preset of parameterised) {
            const referenced = preset.sections.some(s => /\{\{params\.[\w]+\}\}/.test(s.instruction));
            expect(referenced).toBe(true);
        }
    });

    it('every {{params.X}} token in a preset prose maps to a declared param', () => {
        for (const preset of CUSTOM_SECTION_PRESETS) {
            if (!preset.params) continue;
            for (const section of preset.sections) {
                const matches = Array.from(section.instruction.matchAll(/\{\{params\.([\w]+)\}\}/g));
                for (const m of matches) {
                    expect(preset.params).toHaveProperty(m[1]);
                }
            }
        }
    });
});

// ── 2. INTERPOLATION — tokens are substituted with provided values ──────

describe('interpolatePreset — token replacement', () => {
    it('replaces a single {{params.X}} token with the supplied value', () => {
        const preset = findPreset('bcg-matrix');
        const out = interpolatePreset(preset, { divestMarginFloorPct: 25 });
        const dogs = out.find(s => s.name === 'DOGS');
        expect(dogs).toBeDefined();
        expect(dogs!.instruction).toContain('>25%');
        expect(dogs!.instruction).not.toContain('{{params.divestMarginFloorPct}}');
    });

    it('replaces multiple distinct tokens within the same instruction (SWOT THREATS)', () => {
        const preset = findPreset('swot-analysis');
        const out = interpolatePreset(preset, {
            materialityThreshold: 7500,
            materialityCurrency: '€',
            marginGreenPct: 18,
            marginRedPct: 4,
            growthThresholdPct: 25,
            opportunityMarginCeilingPct: 12,
        });
        const threats = out.find(s => s.name === 'THREATS')!;
        expect(threats.instruction).toContain('€7500');
        expect(threats.instruction).not.toMatch(/\{\{params\./);
        const strengths = out.find(s => s.name === 'STRENGTHS')!;
        expect(strengths.instruction).toContain('> 18%');
    });

    it('replaces the same token used multiple times (Pareto atRiskThreshold)', () => {
        const preset = findPreset('pareto-8020');
        const out = interpolatePreset(preset, { atRiskThresholdPct: 30 });
        const risk = out.find(s => s.name === 'REVENUE AT RISK')!;
        const occurrences = (risk.instruction.match(/30%/g) || []).length;
        // Source references {{params.atRiskThresholdPct}} twice.
        expect(occurrences).toBeGreaterThanOrEqual(2);
        expect(risk.instruction).not.toMatch(/\{\{params\./);
    });
});

// ── 3. FALLBACK — missing values revert to declared defaults ────────────

describe('interpolatePreset — defaulting and missing-key behaviour', () => {
    it('uses each param default when no override is supplied', () => {
        const preset = findPreset('anomaly-detection');
        const out = interpolatePreset(preset);
        // defaults: zScoreThreshold = 2, zScoreSecondaryThreshold = 1.5
        const monthly = out.find(s => s.name === 'MONTHLY ANOMALIES')!;
        expect(monthly.instruction).toContain('z > 2');
        const discount = out.find(s => s.name === 'DISCOUNT ANOMALIES')!;
        expect(discount.instruction).toContain('1.5 standard deviations');
    });

    it('falls back to the default for explicitly empty-string overrides', () => {
        const preset = findPreset('finance-budget');
        const out = interpolatePreset(preset, { materialityThreshold: '', materialityCurrency: '' });
        const variance = out.find(s => s.name === 'VARIANCE DRIVERS')!;
        // Defaults: $5000
        expect(variance.instruction).toContain('$5000');
    });

    it('warns and substitutes empty string for an unknown {{params.foo}} token', () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            // Synthesize a preset with an orphan token (one not declared in params).
            const synthetic: CustomSectionPreset = {
                id: 'synthetic-orphan',
                label: 'Orphan',
                description: '',
                domain: 'Test',
                params: { knownKey: { type: 'percent', default: 10, label: 'known' } },
                sections: [
                    { name: 'BAD', instruction: 'Use {{params.unknownKey}} for the cap and {{params.knownKey}}% for the floor.' },
                ],
            };
            const out = interpolatePreset(synthetic, {});
            expect(out[0].instruction).not.toMatch(/\{\{params\./);
            expect(out[0].instruction).toContain('10%');
            expect(warnSpy).toHaveBeenCalled();
        } finally {
            warnSpy.mockRestore();
        }
    });
});

// ── 4. SANITISATION — hostile values are neutered ───────────────────────

describe('sanitizeParamValue — hostile input is wiped before interpolation', () => {
    it('strips quotes, semicolons, comment markers, and SQL keywords', () => {
        const out = sanitizeParamValue("5000'; DROP TABLE audit; --", 'currency');
        expect(out).not.toContain("'");
        expect(out).not.toContain(';');
        expect(out).not.toContain('DROP');
        expect(out).not.toContain('TABLE');
        expect(out).not.toContain('--');
    });

    it('strips ASCII control characters', () => {
        const out = sanitizeParamValue('100\x00\x07\x1B', 'number');
        expect(out).toBe('100');
        expect(out).not.toMatch(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/);
    });

    it('caps any value at 64 characters max', () => {
        const out = sanitizeParamValue('1'.repeat(500), 'number');
        expect(out.length).toBeLessThanOrEqual(64);
    });

    it('keeps a numeric currency value (digits + dot + sign) intact', () => {
        expect(sanitizeParamValue('5000', 'currency')).toBe('5000');
        expect(sanitizeParamValue('1234.56', 'number')).toBe('1234.56');
        expect(sanitizeParamValue('-15', 'percent')).toBe('-15');
    });

    it('keeps common currency symbols intact for string params (₹ € £ $)', () => {
        expect(sanitizeParamValue('₹', 'string')).toBe('₹');
        expect(sanitizeParamValue('€', 'string')).toBe('€');
        expect(sanitizeParamValue('$', 'string')).toBe('$');
    });

    it('an entirely-hostile value sanitises down to empty string', () => {
        const out = sanitizeParamValue('"\';--/*\x00*/', 'currency');
        expect(out).toBe('');
    });

    it('interpolatePreset uses the default when sanitisation wipes a hostile override', () => {
        const preset = findPreset('finance-budget');
        const out = interpolatePreset(preset, { materialityThreshold: "'; DROP TABLE x; --" });
        const variance = out.find(s => s.name === 'VARIANCE DRIVERS')!;
        // Hostile value sanitises to empty → default $5000 is substituted.
        expect(variance.instruction).toContain('$5000');
        expect(variance.instruction).not.toContain('DROP');
        expect(variance.instruction).not.toContain('TABLE');
    });
});

// ── 5. BACKWARDS COMPAT — legacy presets and untouched prose ────────────

describe('backwards compat — legacy presets and no-token prose', () => {
    it('legacy preset (no params field) returns sections string-equal to source', () => {
        const legacy = findPreset('sales-performance');
        expect(legacy.params).toBeUndefined();
        const out = interpolatePreset(legacy);
        expect(out).toEqual(legacy.sections.map(s => ({ name: s.name, instruction: s.instruction })));
    });

    it('a parameterised preset section that contains NO {{params.X}} tokens stays string-equal after interpolation', () => {
        const preset = findPreset('bcg-matrix');
        const out = interpolatePreset(preset);
        // STARS / CASH-COWS / QUESTION-MARKS in BCG don't reference any param.
        const stars = out.find(s => s.name === 'STARS')!;
        const sourceStars = preset.sections.find(s => s.name === 'STARS')!;
        expect(stars.instruction).toBe(sourceStars.instruction);
    });

    it('defaultParamValues returns {} for legacy presets and the right map for parameterised ones', () => {
        expect(defaultParamValues(findPreset('sales-performance'))).toEqual({});
        const swot = defaultParamValues(findPreset('swot-analysis'));
        expect(swot.materialityThreshold).toBe('5000');
        expect(swot.materialityCurrency).toBe('$');
        expect(swot.marginGreenPct).toBe('15');
    });
});

// ── 6. PARAM-TYPE MATRIX — every PresetParam.type is covered ────────────

describe('PresetParam.type — every declared type round-trips through sanitise', () => {
    const matrix: Array<[PresetParam['type'], string | number, string]> = [
        ['currency', 5000, '5000'],
        ['percent', 15, '15'],
        ['number', 1.5, '1.5'],
        ['string', '$', '$'],
        ['period', 'Q1', 'Q1'],
    ];
    it.each(matrix)('type %s with value %s sanitises to %s', (type, value, expected) => {
        expect(sanitizeParamValue(value, type)).toBe(expected);
    });

    it('null and undefined produce the empty string (caller falls back to default)', () => {
        expect(sanitizeParamValue(null, 'number')).toBe('');
        expect(sanitizeParamValue(undefined, 'currency')).toBe('');
    });
});
