import { describe, expect, it } from 'vitest';
import {
    composeMetricDirectionsJsonFromLegacy,
    getMetricTone,
    migrateLegacyMetricDirectionRules,
    parseMetricDirectionsJson,
    resolveMetricDirection
} from '../src/rendering/metricDirections';

describe('metric direction map helpers', () => {
    it('parses structured metric direction JSON', () => {
        const rules = parseMetricDirectionsJson('[{"name":"Return Rate","higherIsBetter":false,"aliases":["Returns %"],"amberPct":4,"redPct":8}]');
        expect(rules).toHaveLength(1);
        expect(rules[0].name).toBe('Return Rate');
        expect(rules[0].higherIsBetter).toBe(false);
    });

    it('best-effort migrates legacy free-text rules', () => {
        const rules = migrateLegacyMetricDirectionRules('Total Sales/Revenue higher is better. Return Rate lower is better. Avg Days To Ship lower is better.');
        expect(rules.map(r => r.name)).toEqual(expect.arrayContaining(['Total Sales', 'Return Rate', 'Avg Days To Ship']));
        expect(rules.find(r => r.name === 'Return Rate')?.higherIsBetter).toBe(false);
        expect(composeMetricDirectionsJsonFromLegacy('Return Rate lower is better')).toContain('Return Rate');
    });

    it('resolves aliases from structured JSON before legacy text', () => {
        const json = '[{"name":"Return Rate","higherIsBetter":false,"aliases":["Returns %"]}]';
        expect(resolveMetricDirection('Returns %', json)?.name).toBe('Return Rate');
    });

    it('colors lower-is-better decreases as favorable without status emoji', () => {
        const tone = getMetricTone({
            metricName: 'Return Rate',
            deltaText: '▼ -0.7pp',
            structuredJson: '[{"name":"Return Rate","higherIsBetter":false}]'
        });
        expect(tone.direction).toBe('down');
        expect(tone.semanticTone).toBe('good');
    });

    it('applies threshold tone when current value is available', () => {
        const tone = getMetricTone({
            metricName: 'Return Rate',
            valueText: '9.1%',
            structuredJson: '[{"name":"Return Rate","higherIsBetter":false,"amberPct":4,"redPct":8}]'
        });
        expect(tone.semanticTone).toBe('bad');
    });
});
