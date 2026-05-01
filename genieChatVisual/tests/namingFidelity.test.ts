import { describe, it, expect } from 'vitest';
import { buildHybridInsightsStagePrompts } from '../src/visualHelpers';
import type { ContextSummary } from '../src/contextBuilder';

const CTX: ContextSummary = {
    dimensions: { region: { values: ['West'], total: 1, sample: ['West'], truncated: false }, category: { values: ['Furniture'], total: 1, sample: ['Furniture'], truncated: false } },
    measures: { totalSales: { sum: 100, sample: [100], total: 1, truncated: false } },
    rowCount: 1,
    flags: {}
};

describe('Naming-fidelity contract (L5)', () => {
    it('injects the naming-fidelity rule into every stage prompt', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [
            { name: 'REGIONAL BREAKDOWN', instruction: 'Group by region.' },
            { name: 'CATEGORY MIX', instruction: 'Group by category.' }
        ], 'analyst');
        // All stages: HEADLINE+KPI (stages[0]), TRENDS (last), and any custom
        // sections in between — every one should carry the naming-fidelity
        // clause so the model never substitutes a category name for a
        // sub-category (or vice versa).
        for (const stage of out.stages) {
            expect(stage).toMatch(/Naming-fidelity contract/);
        }
    });

    it('rule mentions the specific Supplies / Office Supplies confusion', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        // The example phrasing keeps the rule recallable when an LLM scans
        // the prompt for "Supplies" — without this anchor, the rule reads
        // generic and the model can rationalise the same mistake again.
        expect(out.stages[0]).toMatch(/Supplies/);
    });

    it('positions naming-fidelity right after the format contract', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stage = out.stages[0];
        const fmtIdx = stage.indexOf('Number format contract');
        const namIdx = stage.indexOf('Naming-fidelity contract');
        const timeIdx = stage.indexOf('Time-scope contract');
        expect(fmtIdx).toBeGreaterThan(-1);
        expect(namIdx).toBeGreaterThan(fmtIdx);
        expect(timeIdx).toBeGreaterThan(namIdx);
    });
});
