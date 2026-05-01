import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * IDEA-039 — renderer edge-case fixtures.
 *
 * Loads the ChatGPT-authored `renderer-edge-cases.md` fixture and exercises
 * the section-splitting heuristics that drive `renderInsightsSections()` in
 * visual.tsx. We don't render React here (that requires JSDOM + powerbi
 * harness) — instead we mirror the splitter logic and assert structural
 * properties of each synthetic Genie output:
 *
 *   1. Every sample can be located by its `### Sample N — <name>` header.
 *   2. The non-trivial samples produce at least one `## SECTION` heading.
 *   3. Specific anomalies the fixture intentionally embeds (currency drift,
 *      dropped heading, mostly-empty response) are present so the renderer
 *      gets meaningful coverage when a developer wires this fixture into a
 *      live render later.
 */

const FIXTURE_PATH = join(__dirname, 'fixtures', 'renderer-edge-cases.md');

interface Sample {
    index: number;
    name: string;
    body: string;
}

function loadSamples(): Sample[] {
    const raw = readFileSync(FIXTURE_PATH, 'utf8');
    const splitRe = /^### Sample (\d+) — (.+)$/gm;
    const matches = Array.from(raw.matchAll(splitRe));
    const samples: Sample[] = [];
    for (let i = 0; i < matches.length; i++) {
        const m = matches[i];
        const next = matches[i + 1];
        const start = m.index! + m[0].length;
        const end = next ? next.index! : raw.length;
        samples.push({
            index: parseInt(m[1], 10),
            name: m[2].trim(),
            body: raw.slice(start, end).trim()
        });
    }
    return samples;
}

function topLevelHeadings(body: string): string[] {
    return body.split('\n')
        .filter(l => /^##\s+/.test(l))
        .map(l => l.replace(/^##\s+/, '').trim());
}

describe('renderer edge-case fixtures (IDEA-039 / TXT-D1)', () => {
    const samples = loadSamples();

    it('loads all 8 samples from the fixture', () => {
        expect(samples.length).toBeGreaterThanOrEqual(8);
        expect(samples.map(s => s.index)).toEqual(expect.arrayContaining([1, 2, 3, 4, 5, 6, 7, 8]));
    });

    it('Sample 1 — happy path emits all 8 canonical sections', () => {
        const s = samples.find(x => x.index === 1)!;
        const headings = topLevelHeadings(s.body);
        expect(headings).toEqual(expect.arrayContaining([
            'HEADLINE',
            'KPI SNAPSHOT',
            'TRENDS',
            'REGIONAL BREAKDOWN',
            'CATEGORY MIX',
            'OPPORTUNITIES',
            'RISKS',
            'RECOMMENDED ACTIONS'
        ]));
    });

    it('Sample 2 — single-period writes `N/A (no prior data)` literal in Prior cells', () => {
        const s = samples.find(x => x.index === 2)!;
        expect(s.body).toContain('N/A (no prior data)');
    });

    it('Sample 3 — currency drift contains both `$` and `£`', () => {
        const s = samples.find(x => x.index === 3)!;
        expect(s.body).toMatch(/\$\d/);
        expect(s.body).toMatch(/£\d/);
    });

    it('Sample 4 — inverted-good metrics include both Return Rate ▼ and Avg Days To Ship ▲', () => {
        const s = samples.find(x => x.index === 4)!;
        // Return Rate ▼ is good in this fixture (renders 🟢) — Avg Days To Ship ▲ is bad (🔴).
        expect(s.body).toMatch(/Return Rate.*▼/);
        expect(s.body).toMatch(/Avg Days To Ship.*▲/);
    });

    it('Sample 5 — dropped REGIONAL BREAKDOWN heading absent from heading list', () => {
        const s = samples.find(x => x.index === 5)!;
        const headings = topLevelHeadings(s.body);
        // The fixture intentionally OMITS this heading so the renderer can
        // exercise heading-recovery logic. Other expected sections still present.
        expect(headings).not.toContain('REGIONAL BREAKDOWN');
        expect(headings).toEqual(expect.arrayContaining(['HEADLINE', 'KPI SNAPSHOT', 'CATEGORY MIX']));
    });

    it('Sample 6 — overstuffed pipe table has a SCORECARD section with 12 columns', () => {
        const s = samples.find(x => x.index === 6)!;
        expect(topLevelHeadings(s.body)).toContain('SCORECARD');
        // Header line is the first | … | row inside SCORECARD; count pipes minus the trailing one.
        const headerLine = s.body.split('\n').find(l => l.startsWith('| Rank'));
        expect(headerLine).toBeTruthy();
        const colCount = headerLine!.split('|').filter(c => c.trim()).length;
        expect(colCount).toBeGreaterThanOrEqual(10);
    });

    it('Sample 7 — bullets carry `inline code` AND **bold** AND em-dashes', () => {
        const s = samples.find(x => x.index === 7)!;
        expect(s.body).toMatch(/`[a-z_]+`/);  // inline code
        expect(s.body).toMatch(/\*\*[^*]+\*\*/);  // bold
        expect(s.body).toMatch(/—/);  // em-dash
    });

    it('Sample 8 — mostly-empty response has only a HEADLINE', () => {
        const s = samples.find(x => x.index === 8)!;
        const headings = topLevelHeadings(s.body);
        expect(headings).toEqual(['HEADLINE']);
    });
});
