import { describe, expect, it } from 'vitest';
import {
    getSemanticTone,
    getStatusTone,
    getTrendDirectionFromDelta,
    normaliseDirectionalGlyphs,
    stripLeadingDirectionGlyphs,
    stripStatusGlyphs
} from '../src/rendering/insightsTone';

describe('insights tone helpers', () => {
    it('normalises ambiguous and repeated direction glyphs', () => {
        expect(normaliseDirectionalGlyphs('Profit ▲/▼ across regions')).toBe('Profit ↔ across regions');
        expect(normaliseDirectionalGlyphs('Return Rate ▼ ▼ -0.7pp')).toBe('Return Rate ▼ -0.7pp');
        expect(normaliseDirectionalGlyphs('Sales ↑ ↑ +2.1%')).toBe('Sales ▲ +2.1%');
    });

    it('strips leading direction glyphs without removing the value', () => {
        expect(stripLeadingDirectionGlyphs('▼ ▼ -0.7pp')).toBe('-0.7pp');
        expect(stripLeadingDirectionGlyphs('▲ +1.4%')).toBe('+1.4%');
        expect(stripLeadingDirectionGlyphs('↔ 0.0%')).toBe('0.0%');
    });

    it('derives raw movement from normalised deltas', () => {
        expect(getTrendDirectionFromDelta('▼ ▼ -0.7pp')).toBe('down');
        expect(getTrendDirectionFromDelta('↑ +2.1%')).toBe('up');
        expect(getTrendDirectionFromDelta('N/A')).toBe('neutral');
    });

    it('lets explicit status semantics override raw movement direction', () => {
        expect(getSemanticTone('down', getStatusTone('🟢 Good'))).toBe('good');
        expect(getSemanticTone('up', getStatusTone('🔴 Unfavorable'))).toBe('bad');
        expect(getSemanticTone('down', getStatusTone(''))).toBe('bad');
        expect(getSemanticTone('up', getStatusTone(''))).toBe('good');
    });

    it('removes model status glyphs before display', () => {
        expect(stripStatusGlyphs('🟢 Good')).toBe('Good');
        expect(stripStatusGlyphs('🔴 ▼ -3.1%')).toBe('▼ -3.1%');
    });
});
