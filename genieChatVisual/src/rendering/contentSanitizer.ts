/**
 * contentSanitizer.ts — pure (no JSX, no React) text-cleaning helpers used
 * by the AI Insights renderer and the Copy button.
 *
 * Extracted from `visual.tsx` as part of the H1 split (Codex Review #1 / #2).
 * The renderer-side functions (renderInsightsSections, renderNarrative, …)
 * still live in `visual.tsx`; only the regex- and string-only helpers are
 * here so they can be unit-tested without a DOM.
 *
 * Two layers of stripping:
 *
 *   1. `stripTrailingProseKeywordsOnly` — section-agnostic. Drops content
 *      from the earliest known wrap-up phrase (`Bottom Line Up Front`,
 *      `Overall`, …) to end. Used for preamble or unstructured content.
 *
 *   2. `stripTrailingProse` — section-aware. For sections whose body is
 *      supposed to end with a list (RISKS, ACTIONS, …) or a table
 *      (CATEGORY MIX, REGIONAL BREAKDOWN, …), it finds the last structural
 *      line and truncates everything after it.
 *
 *   3. `cleanInsightsContent` — orchestrates 1 + 2 across an entire raw
 *      insights string, splitting on `## ` headings.
 *
 * Idempotent — running twice yields the same result.
 */

export const STRUCTURED_LIST_SECTIONS = new Set([
    "RISKS", "OPPORTUNITIES", "RECOMMENDED ACTIONS", "TRENDS", "TOP DRIVERS",
    "DRIVERS", "NEXT ACTIONS", "OPS ACTIONS", "MERCH ACTIONS", "CONTROL ACTIONS",
    "FIELD ACTIONS", "CARE OPS ACTIONS", "WORKFORCE ACTIONS", "FINANCE ACTIONS",
    "SAVE PLAYS", "ATTACH PLAYS", "DECISION FOCUS", "EXECUTIVE READOUT"
]);

export const STRUCTURED_TABLE_SECTIONS = new Set([
    "CATEGORY MIX", "REGIONAL BREAKDOWN", "SCORECARD", "KPI SNAPSHOT",
    "REGION HOTSPOTS", "PRODUCT MIX", "CHURN SIGNALS", "NPS DRIVERS",
    "SEGMENT GROWTH", "SERVICE GAPS", "SUPPLIER RISK", "STOCK PRESSURE",
    "BED PRESSURE", "READMISSION COHORTS", "FLOW BOTTLENECKS",
    "ATTRITION HOTSPOTS", "HIRING FUNNEL", "PERFORMANCE MIX",
    "VARIANCE DRIVERS", "EXPENSE HOTSPOTS", "CASH POSITION",
    "REGION MARGIN MAP", "SEGMENT PRESSURE", "SHIP MODE SIGNALS", "STATE OUTLIERS",
    "SUBCATEGORY RANKING", "LOSS MAKERS", "GEOGRAPHIC UPSIDE",
    "RETURN EXPOSURE", "DISCOUNT ABUSE", "MARGIN EROSION"
]);

export const TRAILING_WRAP_UP_PATTERNS: RegExp[] = [
    /^Bottom Line Up Front[:\s]/im,
    /^In summary[,\s]/im,
    /^In conclusion[,\s]/im,
    /^Overall[,\s]/im,
    /^To summari[sz]e[,\s]/im,
    /^To recap[,\s]/im,
    /^Current period[:\s].*all filtered/im,
    /^Period summary[:\s]/im,
    /^Closing note[:\s]/im
];

export function stripTrailingProseKeywordsOnly(text: string): string {
    if (!text) return text;
    const lines = text.split("\n");
    let earliest = -1;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) continue;
        for (const pat of TRAILING_WRAP_UP_PATTERNS) {
            if (pat.test(line)) {
                earliest = earliest === -1 ? i : Math.min(earliest, i);
                break;
            }
        }
    }
    return earliest >= 0 ? lines.slice(0, earliest).join("\n").trimEnd() : text;
}

export function stripHeadlineChrome(body: string, sectionTitle?: string): string {
    if (!body || !sectionTitle) return body;
    if (sectionTitle.trim().toUpperCase() !== "HEADLINE") return body;

    return body
        .split("\n")
        .map(line => line.replace(/\b(?:SITUATION|IMPLICATION|BLUF|Bottom Line|Overview|Recommendation)\s*[:—-]\s*/gi, ""))
        .join("\n")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
}

export function stripTrailingProse(body: string, sectionTitle?: string): string {
    if (!body || !sectionTitle) return body;
    const upperTitle = sectionTitle.trim().toUpperCase();
    const lines = stripHeadlineChrome(body, sectionTitle).split("\n");

    let earliestWrapUp = -1;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) continue;
        for (const pat of TRAILING_WRAP_UP_PATTERNS) {
            if (pat.test(line)) {
                earliestWrapUp = earliestWrapUp === -1 ? i : Math.min(earliestWrapUp, i);
                break;
            }
        }
    }
    let workingLines = earliestWrapUp >= 0 ? lines.slice(0, earliestWrapUp) : lines;

    if (STRUCTURED_LIST_SECTIONS.has(upperTitle)) {
        const isListLine = (s: string) => /^\s*(?:[-*+•]|\d+\.)\s+/.test(s);
        let lastListIdx = -1;
        for (let i = workingLines.length - 1; i >= 0; i--) {
            if (isListLine(workingLines[i])) { lastListIdx = i; break; }
        }
        if (lastListIdx >= 0 && lastListIdx < workingLines.length - 1) {
            const tail = workingLines.slice(lastListIdx + 1).join("\n").trim();
            if (tail) {
                workingLines = workingLines.slice(0, lastListIdx + 1);
            }
        }
    } else if (STRUCTURED_TABLE_SECTIONS.has(upperTitle)) {
        const isTableLine = (s: string) => /^\s*\|.*\|\s*$/.test(s);
        const isListLine = (s: string) => /^\s*(?:[-*+•]|\d+\.)\s+/.test(s);
        // L4 — bullet lines that show up AFTER the table can be either:
        //   (a) a legitimate footnote like `- Profit-negative sub-categories: bookcases, tables`
        //       (has a colon, or contains numbers / %), OR
        //   (b) dangling nouns like `- Bookcases, Supplies, Tables` that are
        //       trailing prose disguised as a bullet — drop these.
        // Heuristic: a bullet is informative if it contains a `:` separator,
        // a digit, a percent sign, or a currency symbol; otherwise it's nouns.
        const isInformativeBullet = (s: string) => {
            if (!isListLine(s)) return false;
            const body = s.replace(/^\s*(?:[-*+•]|\d+\.)\s+/, "");
            return /[:%]|\d|[$€£₹¥]/.test(body);
        };
        // Find the last table line first.
        let lastTableIdx = -1;
        for (let i = workingLines.length - 1; i >= 0; i--) {
            if (isTableLine(workingLines[i])) { lastTableIdx = i; break; }
        }
        if (lastTableIdx >= 0) {
            // Walk forward from the line after the table; keep informative
            // bullets, drop everything else.
            const kept: string[] = workingLines.slice(0, lastTableIdx + 1);
            for (let j = lastTableIdx + 1; j < workingLines.length; j++) {
                const ln = workingLines[j];
                if (!ln.trim()) {
                    kept.push(ln);
                    continue;
                }
                if (isInformativeBullet(ln)) {
                    kept.push(ln);
                    continue;
                }
                // Non-informative line — stop and drop the rest.
                break;
            }
            workingLines = kept;
        } else {
            // No table found — fall back to the prior list-line heuristic so
            // sections that emit a list instead of a table still strip prose.
            let lastListIdx = -1;
            for (let i = workingLines.length - 1; i >= 0; i--) {
                if (isListLine(workingLines[i])) { lastListIdx = i; break; }
            }
            if (lastListIdx >= 0 && lastListIdx < workingLines.length - 1) {
                const tail = workingLines.slice(lastListIdx + 1).join("\n").trim();
                if (tail) workingLines = workingLines.slice(0, lastListIdx + 1);
            }
        }
    }

    return workingLines.join("\n").trimEnd();
}

export function cleanInsightsContent(content: string): string {
    if (!content) return content;
    const parts = content.split(/^(##\s+.+)$/m);
    if (parts.length <= 1) {
        return stripTrailingProseKeywordsOnly(content);
    }
    const out: string[] = [];
    if (parts[0]) out.push(stripTrailingProseKeywordsOnly(parts[0]));
    let i = 1;
    while (i < parts.length) {
        const headingLine = parts[i] ?? "";
        const body = parts[i + 1] ?? "";
        const titleMatch = /^##\s+(.+)$/.exec(headingLine.trim());
        const title = titleMatch?.[1]?.trim();
        const cleaned = stripTrailingProse(body, title);
        out.push(headingLine);
        if (cleaned) out.push(cleaned);
        i += 2;
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
