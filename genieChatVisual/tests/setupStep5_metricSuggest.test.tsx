/**
 * setupStep5_metricSuggest.test.tsx — Wave 41 cycle 12
 *
 * DOM tests for the Wave 41 metric-rule suggestion UI added to Section A's
 * AI-assisted suggest panel. Covers:
 *
 *  • Empty/absent suggestedMetricRules ⇒ panel hidden (Wave 41 addition-only
 *    contract — pre-Wave 41 behaviour is unchanged).
 *  • Non-empty suggestedMetricRules ⇒ panel renders one row per rule with
 *    name, direction, thresholds, confidence, source tag, rationale.
 *  • Rules with confidence ≥ 0.75 are pre-ticked; lower-confidence rows start
 *    unchecked. Toggling a checkbox updates the "Selected: N of M" counter.
 *  • Apply selected ⇒ merges ticked rules through the metricRulesEngine
 *    pipeline (rulesToProse + rulesToJson) and fires the host's
 *    onApplyMetricRulesText / onApplyMetricRulesJson callbacks once each.
 *  • Apply selected with NONE ticked ⇒ button is disabled, no callbacks fire.
 *  • Per-card MetricRuleForm "⚙ Suggest" button ⇒ awaits the host's async
 *    callback and merges the resolved rule via the form's existing propagate
 *    channel (onChange + onProseDerived + onJsonDerived all fire).
 */

import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";

import { AiAssistedSuggestionPanel } from "../src/setupStep5";
import { MetricRuleForm } from "../src/metricRuleForm";
import { MetricRule } from "../src/metricRulesEngine";
import { InsightsConfigSuggestion } from "../src/genie";

function mount(ui: React.ReactElement): { container: HTMLDivElement; root: Root; unmount: () => void } {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => { root.render(ui); });
    return {
        container,
        root,
        unmount: () => {
            act(() => { root.unmount(); });
            container.remove();
        }
    };
}

function makeSuggestionFactory(suggestion: InsightsConfigSuggestion | null) {
    return vi.fn().mockResolvedValue(suggestion);
}

const baseSuggestion: InsightsConfigSuggestion = {
    domain: "Retail Performance",
    confidence: 0.9,
    rationale: "Bound measures match retail conventions.",
    suggestedSections: [{ name: "ASSORTMENT", instruction: "Discuss SKUs and depth." }]
};

describe("AiAssistedSuggestionPanel — Wave 41 metric rules panel visibility", () => {
    it("hides the metric-rules panel entirely when suggestedMetricRules is absent", async () => {
        const onSuggest = makeSuggestionFactory(baseSuggestion);
        const { container, unmount } = mount(
            <AiAssistedSuggestionPanel
                onSuggest={onSuggest}
                currentDomain=""
                currentSectionsJson="[]"
                onApplyDomain={() => {}}
                onApplySections={() => {}}
            />
        );
        // Wait for the auto-fired suggest to resolve.
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });
        expect(onSuggest).toHaveBeenCalled();
        const panel = container.querySelector('[data-testid="ai-assist-metric-rules"]');
        expect(panel).toBeNull();
        unmount();
    });

    it("hides the metric-rules panel when suggestedMetricRules is present but empty", async () => {
        const onSuggest = makeSuggestionFactory({ ...baseSuggestion, suggestedMetricRules: [] });
        const { container, unmount } = mount(
            <AiAssistedSuggestionPanel
                onSuggest={onSuggest}
                currentDomain=""
                currentSectionsJson="[]"
                onApplyDomain={() => {}}
                onApplySections={() => {}}
            />
        );
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });
        const panel = container.querySelector('[data-testid="ai-assist-metric-rules"]');
        expect(panel).toBeNull();
        unmount();
    });
});

describe("AiAssistedSuggestionPanel — Wave 41 metric rules rendering", () => {
    const richSuggestion: InsightsConfigSuggestion = {
        ...baseSuggestion,
        suggestedMetricRules: [
            { name: "Margin %", higherIsBetter: true, aliases: ["GM %"], amberPct: 8, redPct: 0, confidence: 0.95, rationale: "Genie space description.", source: "space-instructions" },
            { name: "Return Rate", higherIsBetter: false, aliases: [], amberPct: 5, redPct: 8, confidence: 0.9, rationale: "Measure-name convention.", source: "measure-name" },
            { name: "Order Count", higherIsBetter: true, aliases: [], confidence: 0.6, rationale: "Bound measure but no direction in Genie context.", source: "industry-pattern" }
        ]
    };

    it("renders one row per rule and pre-ticks rows with confidence ≥ 0.75", async () => {
        const onApplyMetricRulesText = vi.fn();
        const onApplyMetricRulesJson = vi.fn();
        const onSuggest = makeSuggestionFactory(richSuggestion);
        const { container, unmount } = mount(
            <AiAssistedSuggestionPanel
                onSuggest={onSuggest}
                currentDomain=""
                currentSectionsJson="[]"
                onApplyDomain={() => {}}
                onApplySections={() => {}}
                currentMetricRulesText=""
                currentMetricRulesJson=""
                onApplyMetricRulesText={onApplyMetricRulesText}
                onApplyMetricRulesJson={onApplyMetricRulesJson}
            />
        );
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        const panel = container.querySelector('[data-testid="ai-assist-metric-rules"]');
        expect(panel).toBeTruthy();
        const rows = container.querySelectorAll('[data-testid^="ai-assist-metric-rule-"]');
        expect(rows.length).toBe(3);

        // First two rules have conf ≥ 0.75 → pre-ticked. Third (0.6) → not.
        const ticks = container.querySelectorAll<HTMLInputElement>('.gn-setup-ai-assist-metric-rule-tick input[type="checkbox"]');
        expect(ticks[0].checked).toBe(true);
        expect(ticks[1].checked).toBe(true);
        expect(ticks[2].checked).toBe(false);

        // Counter shows 2 of 3 pre-ticked.
        expect(panel?.textContent || "").toMatch(/Selected: 2 of 3/);
        unmount();
    });

    it("toggles individual checkbox state and updates the count", async () => {
        const onSuggest = makeSuggestionFactory(richSuggestion);
        const { container, unmount } = mount(
            <AiAssistedSuggestionPanel
                onSuggest={onSuggest}
                currentDomain=""
                currentSectionsJson="[]"
                onApplyDomain={() => {}}
                onApplySections={() => {}}
                onApplyMetricRulesText={() => {}}
                onApplyMetricRulesJson={() => {}}
            />
        );
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        const ticks = container.querySelectorAll<HTMLInputElement>('.gn-setup-ai-assist-metric-rule-tick input[type="checkbox"]');
        // Tick the third (currently off) → becomes 3 of 3.
        act(() => { ticks[2].click(); });
        const panel = container.querySelector('[data-testid="ai-assist-metric-rules"]');
        expect(panel?.textContent || "").toMatch(/Selected: 3 of 3/);
        // Untick the first → 2 of 3.
        act(() => { ticks[0].click(); });
        expect(panel?.textContent || "").toMatch(/Selected: 2 of 3/);
        unmount();
    });
});

describe("AiAssistedSuggestionPanel — Wave 41 apply selected merge", () => {
    const richSuggestion: InsightsConfigSuggestion = {
        ...baseSuggestion,
        suggestedMetricRules: [
            { name: "Margin %", higherIsBetter: true, aliases: ["GM %"], amberPct: 8, redPct: 0, confidence: 0.95, rationale: "Genie space description.", source: "space-instructions" },
            { name: "Return Rate", higherIsBetter: false, aliases: [], amberPct: 5, redPct: 8, confidence: 0.9, rationale: "Measure-name convention.", source: "measure-name" }
        ]
    };

    it("merges ticked rules into both legacy fields via host callbacks", async () => {
        const onApplyMetricRulesText = vi.fn();
        const onApplyMetricRulesJson = vi.fn();
        const onSuggest = makeSuggestionFactory(richSuggestion);
        const { container, unmount } = mount(
            <AiAssistedSuggestionPanel
                onSuggest={onSuggest}
                currentDomain=""
                currentSectionsJson="[]"
                onApplyDomain={() => {}}
                onApplySections={() => {}}
                currentMetricRulesText=""
                currentMetricRulesJson=""
                onApplyMetricRulesText={onApplyMetricRulesText}
                onApplyMetricRulesJson={onApplyMetricRulesJson}
            />
        );
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        const applyBtn = container.querySelector<HTMLButtonElement>('[data-testid="ai-assist-metric-rules-apply"]');
        expect(applyBtn).toBeTruthy();
        expect(applyBtn!.disabled).toBe(false);
        act(() => { applyBtn!.click(); });

        expect(onApplyMetricRulesText).toHaveBeenCalledTimes(1);
        expect(onApplyMetricRulesJson).toHaveBeenCalledTimes(1);
        const proseArg = onApplyMetricRulesText.mock.calls[0][0] as string;
        const jsonArg = onApplyMetricRulesJson.mock.calls[0][0] as string;
        expect(proseArg).toMatch(/Margin %/);
        expect(proseArg).toMatch(/Return Rate/);
        // Higher-is-better and lower-is-better directions both round-tripped.
        expect(proseArg).toMatch(/higher is better/);
        expect(proseArg).toMatch(/lower is better/);
        // JSON payload is a real array with both names.
        const parsed = JSON.parse(jsonArg);
        expect(Array.isArray(parsed)).toBe(true);
        expect(parsed.length).toBe(2);
        expect(parsed.map((r: { name: string }) => r.name)).toContain("Margin %");
        expect(parsed.map((r: { name: string }) => r.name)).toContain("Return Rate");
        unmount();
    });

    it("does nothing when no checkboxes are ticked (Apply button disabled)", async () => {
        const onApplyMetricRulesText = vi.fn();
        const onApplyMetricRulesJson = vi.fn();
        // Use a low-confidence suggestion so nothing is pre-ticked.
        const lowConf: InsightsConfigSuggestion = {
            ...baseSuggestion,
            suggestedMetricRules: [
                { name: "Order Count", higherIsBetter: true, aliases: [], confidence: 0.5, rationale: "Ambiguous", source: "industry-pattern" }
            ]
        };
        const onSuggest = makeSuggestionFactory(lowConf);
        const { container, unmount } = mount(
            <AiAssistedSuggestionPanel
                onSuggest={onSuggest}
                currentDomain=""
                currentSectionsJson="[]"
                onApplyDomain={() => {}}
                onApplySections={() => {}}
                onApplyMetricRulesText={onApplyMetricRulesText}
                onApplyMetricRulesJson={onApplyMetricRulesJson}
            />
        );
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        const applyBtn = container.querySelector<HTMLButtonElement>('[data-testid="ai-assist-metric-rules-apply"]');
        expect(applyBtn).toBeTruthy();
        expect(applyBtn!.disabled).toBe(true);
        // Even if we force-click, the handler bails because selectedCount === 0.
        act(() => { applyBtn!.click(); });
        expect(onApplyMetricRulesText).not.toHaveBeenCalled();
        expect(onApplyMetricRulesJson).not.toHaveBeenCalled();
        unmount();
    });

    it("de-dupes against existing rules in the legacy fields (case-insensitive)", async () => {
        const onApplyMetricRulesText = vi.fn();
        const onApplyMetricRulesJson = vi.fn();
        const onSuggest = makeSuggestionFactory(richSuggestion);
        const { container, unmount } = mount(
            <AiAssistedSuggestionPanel
                onSuggest={onSuggest}
                currentDomain=""
                currentSectionsJson="[]"
                onApplyDomain={() => {}}
                onApplySections={() => {}}
                // Pre-existing rule already covers "margin %" — case-insensitive
                // dedup means the suggested "Margin %" is dropped on apply.
                currentMetricRulesText="margin %: higher is better."
                currentMetricRulesJson=""
                onApplyMetricRulesText={onApplyMetricRulesText}
                onApplyMetricRulesJson={onApplyMetricRulesJson}
            />
        );
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        const applyBtn = container.querySelector<HTMLButtonElement>('[data-testid="ai-assist-metric-rules-apply"]');
        act(() => { applyBtn!.click(); });

        const jsonArg = onApplyMetricRulesJson.mock.calls[0][0] as string;
        const parsed = JSON.parse(jsonArg) as { name: string }[];
        // Result has exactly one "margin %" (the pre-existing one) + Return Rate.
        const lower = parsed.map(r => r.name.toLowerCase());
        const marginCount = lower.filter(n => n === "margin %").length;
        expect(marginCount).toBe(1);
        expect(lower).toContain("return rate");
        unmount();
    });
});

describe("MetricRuleForm — Wave 41 per-card async suggest", () => {
    it("awaits the async onSuggestForCard and merges the resolved rule via propagate", async () => {
        const onChange = vi.fn();
        const onProse = vi.fn();
        const onJson = vi.fn();
        const onSuggestForCard = vi.fn().mockResolvedValue({
            name: "Discount %",
            higherIsBetter: false,
            aliases: ["disc"],
            greenPct: 5,
            amberPct: 10,
            redPct: 20
        } as MetricRule);

        const rules: MetricRule[] = [
            { name: "Discount %", higherIsBetter: true, aliases: [] }
        ];

        const { container, unmount } = mount(
            <MetricRuleForm
                rules={rules}
                onChange={onChange}
                onProseDerived={onProse}
                onJsonDerived={onJson}
                onSuggestForCard={onSuggestForCard}
            />
        );

        const suggestBtn = container.querySelector<HTMLButtonElement>('[data-testid="metric-rule-suggest-0"]');
        expect(suggestBtn).toBeTruthy();
        await act(async () => { suggestBtn!.click(); });
        // Allow the awaited promise + state cleanup to flush.
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        expect(onSuggestForCard).toHaveBeenCalledTimes(1);
        // Merged rule fires onChange + both derived callbacks.
        expect(onChange).toHaveBeenCalled();
        expect(onProse).toHaveBeenCalled();
        expect(onJson).toHaveBeenCalled();
        const lastChange = onChange.mock.calls[onChange.mock.calls.length - 1][0] as MetricRule[];
        expect(lastChange[0].higherIsBetter).toBe(false);
        expect(lastChange[0].amberPct).toBe(10);
        unmount();
    });

    it("does not fire onChange when the async callback resolves to undefined", async () => {
        const onChange = vi.fn();
        const onSuggestForCard = vi.fn().mockResolvedValue(undefined);
        const rules: MetricRule[] = [
            { name: "Foo", higherIsBetter: true, aliases: [] }
        ];

        const { container, unmount } = mount(
            <MetricRuleForm
                rules={rules}
                onChange={onChange}
                onSuggestForCard={onSuggestForCard}
            />
        );

        const suggestBtn = container.querySelector<HTMLButtonElement>('[data-testid="metric-rule-suggest-0"]');
        await act(async () => { suggestBtn!.click(); });
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await Promise.resolve(); });

        expect(onSuggestForCard).toHaveBeenCalled();
        expect(onChange).not.toHaveBeenCalled();
        unmount();
    });
});
