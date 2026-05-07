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

describe('Format contract — pp delta rule (L3)', () => {
    it('every stage carries the pp suffix rule', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [
            { name: 'CATEGORY MIX', instruction: 'Group by category.' }
        ], 'analyst');
        for (const stage of out.stages) {
            expect(stage).toMatch(/`pp` suffix/);
            expect(stage).toMatch(/`flat` or `0pp`/);
        }
    });
});

describe('Wave 43 — markdown emphasis contract (FORMAT RULES block)', () => {
    it('injects the FORMAT RULES block into the HEADLINE+KPI stage', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stage1 = out.stages[0];
        expect(stage1).toMatch(/FORMAT RULES \(STRICT/);
        expect(stage1).toMatch(/Bold \(\*\*value\*\*\) every NUMERIC VALUE/);
        expect(stage1).toMatch(/Do NOT bold dimensional labels/);
        expect(stage1).toMatch(/Do NOT use heading markdown/);
    });

    it('every stage (universal + custom) carries the FORMAT RULES block so AI cant drift mid-pipeline', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [
            { name: 'REGIONAL BREAKDOWN', instruction: 'Group by region.' },
            { name: 'CATEGORY MIX', instruction: 'Group by category.' },
        ], 'analyst');
        for (const stage of out.stages) {
            expect(stage).toMatch(/FORMAT RULES \(STRICT/);
        }
    });

    it('rule explicitly lists the bullet-label-then-bold-numbers pattern as the canonical shape', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stage1 = out.stages[0];
        // The forbidden pattern from the live screenshot ("### Label" + body)
        // is called out by name so the model sees an explicit anti-example.
        expect(stage1).toContain('- **Label:** body text with **bold numbers**');
        expect(stage1).toContain('NOT "### Label" followed by body');
    });
});

describe('HEADLINE shape contract (L1)', () => {
    it('forbids SITUATION/IMPLICATION framing in the HEADLINE+KPI stage', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stage1 = out.stages[0];
        // 50.D — wording changed from "FORBIDDEN HEADLINE patterns (do NOT use)" to
        // "DO NOT START WITH ..." and moved to the first line under ## HEADLINE.
        expect(stage1).toMatch(/DO NOT START WITH/);
        expect(stage1).toMatch(/SITUATION:/);
        expect(stage1).toMatch(/IMPLICATION:/);
        expect(stage1).toMatch(/BLUF:/);
    });

    it('shows a concrete good-vs-bad example in the HEADLINE rule', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stage1 = out.stages[0];
        expect(stage1).toMatch(/Few-shot HEADLINE shape to imitate/);
        expect(stage1).toMatch(/first content token after `## HEADLINE` must be the bold number/);
        expect(stage1).toMatch(/Example HEADLINE \(good\)/);
        expect(stage1).toMatch(/Example HEADLINE \(bad/);
    });
});

describe('RECOMMENDED ACTIONS heading + period scoping (L6 + L7)', () => {
    it('mandates the ## RECOMMENDED ACTIONS heading via load-bearing structure check', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        // RECOMMENDED ACTIONS is the last stage when no custom sections.
        const stageActions = out.stages[out.stages.length - 1];
        expect(stageActions).toMatch(/RESPONSE STRUCTURE CHECK \(load-bearing/);
        expect(stageActions).toMatch(/## RECOMMENDED ACTIONS/);
        expect(stageActions).toMatch(/heading is non-negotiable/);
    });

    it('forbids reaching outside the bound period for "growth" framings', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stageActions = out.stages[out.stages.length - 1];
        expect(stageActions).toMatch(/Period scoping/);
        expect(stageActions).toMatch(/2015/);
        expect(stageActions).toMatch(/Do NOT reach back/);
    });
});

describe('50.D — L1 reinforcement: forbidden-patterns ban placed BEFORE the headline instruction', () => {
    it('"DO NOT START WITH" line appears before the "One sentence" instruction', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stage1 = out.stages[0];
        const banIdx = stage1.indexOf('DO NOT START WITH');
        const instructIdx = stage1.indexOf('One sentence (max 25 words)');
        expect(banIdx).toBeGreaterThan(-1);
        expect(instructIdx).toBeGreaterThan(-1);
        expect(banIdx).toBeLessThan(instructIdx);
    });
});

describe('50.D — L8 double-suffix guard in format contract', () => {
    it('every stage carries the double-suffix prohibition', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [
            { name: 'CATEGORY MIX', instruction: 'Group by category.' }
        ], 'analyst');
        for (const stage of out.stages) {
            expect(stage).toMatch(/never combine a fully-formatted dollar number with a magnitude suffix/i);
            expect(stage).toMatch(/733,215\.26M/);
        }
    });

    it('format contract spells out the two valid forms ($XXX,XXX.XX and $X.XXM)', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stage1 = out.stages[0];
        expect(stage1).toMatch(/\$XXX,XXX\.XX/);
        expect(stage1).toMatch(/\$X\.XXM/);
    });
});

describe('50.D — L9 RISKS template-vs-data consistency', () => {
    it('RISKS stage carries the template-vs-data rule', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        // RISKS is the second-to-last stage when no custom sections.
        const stageRisks = out.stages[out.stages.length - 2];
        expect(stageRisks).toMatch(/Template-vs-data consistency/);
        expect(stageRisks).toMatch(/whose values are ▲ up/);
        expect(stageRisks).toMatch(/REPLACE it with a risk that does/);
    });

    it('mentions specific replacement risk types when a template does not fit', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stageRisks = out.stages[out.stages.length - 2];
        expect(stageRisks).toMatch(/Margin Compression/);
        expect(stageRisks).toMatch(/Prior-Period Underperformance/);
    });
});

describe('50.E — L10/L13 prompt contract hardening', () => {
    it('puts the TRENDS prose ban before the bullet instruction', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stageTrends = out.stages[1];
        const headingIdx = stageTrends.indexOf('## TRENDS');
        const banIdx = stageTrends.indexOf('DO NOT EMIT prose');
        const bulletIdx = stageTrends.indexOf('3 to 5 short bullets');
        expect(headingIdx).toBeGreaterThan(-1);
        expect(banIdx).toBeGreaterThan(headingIdx);
        expect(bulletIdx).toBeGreaterThan(banIdx);
        expect(stageTrends).toMatch(/every content line after this heading MUST start with `- `/);
    });

    it('copies the period-scoping clause into RISKS', () => {
        const out = buildHybridInsightsStagePrompts(CTX, 'Sales', [], 'analyst');
        const stageRisks = out.stages[out.stages.length - 2];
        expect(stageRisks).toMatch(/Period scoping/);
        expect(stageRisks).toMatch(/every risk MUST reference numbers from the BOUND period only/);
        expect(stageRisks).toMatch(/Do NOT reach back/);
        expect(stageRisks).toMatch(/2015 \/ 2016/);
    });
});
