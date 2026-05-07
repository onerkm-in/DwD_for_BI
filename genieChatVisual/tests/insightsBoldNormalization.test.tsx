/**
 * insightsBoldNormalization.test.tsx
 *
 * Wave 43 — bullet-content heading-demotion + inline-bold normalization
 * tests. Live testing surfaced cards where the AI emitted
 *
 *     ### Consumer, Technology, West:
 *     Total Sales $132,991.75, Profit Margin 0.2089
 *
 * inside the HEADLINE card. The label was heading-styled (large font,
 * heavy weight) while the actual numeric values stayed plain text — the
 * opposite of what executives need for scannability.
 *
 * The fix is layered:
 *   1. Prompt-side: FORMAT RULES block in HEADLINE / KPI / TRENDS / RISKS /
 *      RECOMMENDED ACTIONS / custom AI sections. Tests cover the prompt
 *      additions in `visualHelpers.test.ts`.
 *   2. Renderer-side: `demoteBulletStyleHeadings` (pre-pass) +
 *      `stripBulletInlineHeading` (per-bullet defensive strip). This
 *      file covers those.
 *   3. CSS-side: `.gn-msg--assistant .gn-bubble li h1..h6 { font-size:
 *      inherit; font-weight: bold; ... }` belt for anything the JS misses.
 *      Not unit-tested directly — visual regression covers it.
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { __insightsRenderForTest } from '../src/visual';

const { renderNarrative, demoteBulletStyleHeadings, renderSectionBody } = __insightsRenderForTest;

describe('Wave 43 — bullet-content heading demotion (live-data scenarios)', () => {
    it('rewrites a `### Label:` followed by data into a bulleted bold-label line', () => {
        const input = [
            '### Consumer, Technology, West:',
            'Total Sales **$132,991.75**, Profit Margin **0.2089**, Order Count **254**',
        ].join('\n');

        const out = demoteBulletStyleHeadings(input);

        // The heading line should have been rewritten as a bullet whose
        // label is bolded — NOT left as a heading. The numeric body line
        // is preserved verbatim so the bold values inside it survive.
        expect(out).toMatch(/^- \*\*Consumer, Technology, West:\*\*/m);
        expect(out).not.toMatch(/^### /m);
        expect(out).toContain('**$132,991.75**');
    });

    it('demotes multiple stacked `### ` bullet-style headings, each with a body line', () => {
        const input = [
            '### Consumer, Technology, West:',
            'Total Sales **$132,991.75**, Profit Margin **0.2089**',
            '### Corporate, Office Supplies, East:',
            'Total Sales **$45,200.00**, Profit Margin **0.1850**',
            '### Home Office, Furniture, Central:',
            'Total Sales **$22,100.50**, Profit Margin **-0.0470**',
        ].join('\n');

        const out = demoteBulletStyleHeadings(input);
        const bulletLines = out.split('\n').filter(l => /^- \*\*/.test(l));

        expect(bulletLines).toHaveLength(3);
        expect(out).not.toMatch(/^### /m);
        // All three numeric body lines are preserved.
        expect(out).toContain('**$132,991.75**');
        expect(out).toContain('**$45,200.00**');
        expect(out).toContain('**-0.0470**');
    });

    it('leaves plain inline bold inside a bullet untouched (no double-wrapping)', () => {
        const input = '- Sales rose to **$733K** in 2017 — on-track.';

        const out = demoteBulletStyleHeadings(input);

        // Pre-pass should be a no-op on a well-formed bullet; bold token
        // count stays at 1.
        expect(out).toBe(input);
        expect((out.match(/\*\*/g) ?? []).length).toBe(2); // 1 pair of **markers**
    });

    it('preserves intentional top-level section headings (## TRENDS, ## RISKS, ## RECOMMENDED ACTIONS)', () => {
        const input = [
            '## TRENDS',
            '- Sales rose **+12.4%** YoY',
            '- Profit margin compressed **-1.8pp** in Q4',
        ].join('\n');

        const out = demoteBulletStyleHeadings(input);

        // ## headings ARE intentional structural markers — the heuristic
        // only fires on level >= 3 (### / ####). The section heading
        // must survive verbatim or the renderer's section-split logic
        // breaks downstream.
        expect(out).toContain('## TRENDS');
        expect(out.split('\n')[0]).toBe('## TRENDS');
    });

    it('renders a bullet whose body contains a leading `### Label:` as inline-bold (defensive strip)', () => {
        // Direct-to-renderer test: even if `demoteBulletStyleHeadings`
        // missed an edge case, the per-bullet `stripBulletInlineHeading`
        // pass inside renderNarrative still demotes a heading prefix
        // INSIDE a bullet body to inline bold. The label scope is the
        // first colon (or em-dash, or first 8 words) so the rest of the
        // bullet body — including **bold numbers** and trend pills —
        // renders normally.
        const body = '- ### West region: leading sales segment **$733K**';

        const html = renderToStaticMarkup(<>{renderNarrative(body)}</>);

        // The bullet renders as <li> with bold around the label, no <h3>
        // tag (which would inflate the font in a Power BI card).
        expect(html).toContain('<li>');
        expect(html).toContain('<strong>West region:</strong>');
        expect(html).not.toContain('<h3');
        // The inline `**$733K**` token survives as a strong tag (the
        // bold scope is narrowed to the label, leaving the body alone).
        expect(html).toContain('<strong>$733K</strong>');
    });

    it('preserves numeric bold tokens inside a bullet untouched (currency stays bold; pct may render as trend pill)', () => {
        // The renderer pipes `**+12.4%**` through Wave 24's trend-pill
        // detector, which converts it to a coloured pill (intentional
        // visual upgrade) rather than a plain <strong>. We assert the
        // currency-style bold token survives as-is, AND the percent
        // value lands SOMEWHERE in the rendered output (whether as a
        // pill or a strong).
        const body = '- Order Count climbed to **5,009 orders** in 2017 — a **+12.4%** lift.';

        const html = renderToStaticMarkup(<>{renderNarrative(body)}</>);

        expect(html).toContain('<strong>5,009 orders</strong>');
        expect(html).toContain('+12.4%');
        // Renderer treats this as a plain bullet — no heading tag at all.
        expect(html).not.toMatch(/<h[1-6]/);
    });

    it('safely handles empty bullets and whitespace-only headings (no crash, no bogus output)', () => {
        const input = [
            '### ',
            '- ',
            '###',
            '',
            '- valid bullet **$1.00**',
        ].join('\n');

        // Pre-pass shouldn't throw on whitespace-only or empty lines.
        const out = demoteBulletStyleHeadings(input);
        expect(typeof out).toBe('string');

        const html = renderToStaticMarkup(<>{renderNarrative(out)}</>);
        // The valid bullet still renders, even when surrounded by junk.
        expect(html).toContain('<li>');
        expect(html).toContain('<strong>$1.00</strong>');
    });

    it('renders a HEADLINE-style live payload as a bullet list, not as mixed-font headings', () => {
        // Reproduces the exact live-screenshot bug: AI emits `###
        // dimensional combo:` followed by a bare-data line. Expected
        // post-fix: bullet list, no <h3> tags inflating the card.
        const body = [
            '### Consumer, Technology, West:',
            'Total Sales **$132,991.75**, Profit Margin **0.2089**, Order Count **254**',
            '',
            '### Corporate, Office Supplies, East:',
            'Total Sales **$45,200.00**, Profit Margin **0.1850**, Order Count **180**',
        ].join('\n');

        const html = renderToStaticMarkup(<>{renderSectionBody(body, 'HEADLINE')}</>);

        // No heading tags survive — every label became a bold bullet.
        expect(html).not.toMatch(/<h3[^>]*>Consumer, Technology, West:<\/h3>/);
        expect(html).toContain('<strong>Consumer, Technology, West:</strong>');
        // Numeric values keep their bolding.
        expect(html).toContain('<strong>$132,991.75</strong>');
        expect(html).toContain('<strong>$45,200.00</strong>');
    });
});
