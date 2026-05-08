/**
 * metricRuleForm.test.tsx — Wave 40
 *
 * DOM tests for the Wave 40 form-first metric rule editor. Uses
 * react-dom/client + act so we exercise real change handlers rather than
 * just render snapshots.
 */

import * as React from "react";
import { describe, it, expect, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";

import { MetricRuleForm } from "../src/metricRuleForm";
import { MetricRule, createBlankRule } from "../src/metricRulesEngine";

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

function rerender(root: Root, ui: React.ReactElement) {
    act(() => { root.render(ui); });
}

describe("MetricRuleForm — render", () => {
    it("renders the empty-state copy when no rules are supplied", () => {
        const { container, unmount } = mount(<MetricRuleForm rules={[]} onChange={() => {}} />);
        expect(container.textContent).toMatch(/No metric rules yet/);
        expect(container.querySelector("button")).toBeTruthy();
        unmount();
    });

    it("renders one card per rule with name + direction toggle + thresholds", () => {
        const rules: MetricRule[] = [
            { name: "Margin %", higherIsBetter: true, aliases: [], greenPct: 15, amberPct: 8, redPct: 0 }
        ];
        const { container, unmount } = mount(<MetricRuleForm rules={rules} onChange={() => {}} />);
        const cards = container.querySelectorAll(".gn-metric-rule-card");
        expect(cards.length).toBe(1);
        const nameInput = container.querySelector('input[type="text"]') as HTMLInputElement;
        expect(nameInput.value).toBe("Margin %");
        const radios = container.querySelectorAll('input[type="radio"]');
        expect(radios.length).toBe(2);
        unmount();
    });
});

describe("MetricRuleForm — add row", () => {
    it("clicking + Add metric appends a blank rule via onChange", () => {
        const onChange = vi.fn();
        const { container, unmount } = mount(<MetricRuleForm rules={[]} onChange={onChange} />);
        const addBtn = Array.from(container.querySelectorAll("button"))
            .find(b => b.textContent?.includes("Add metric")) as HTMLButtonElement;
        act(() => { addBtn.click(); });
        expect(onChange).toHaveBeenCalledTimes(1);
        const next = onChange.mock.calls[0][0] as MetricRule[];
        expect(next).toHaveLength(1);
        expect(next[0].name).toBe("");
        expect(next[0].higherIsBetter).toBe(true);
        unmount();
    });
});

describe("MetricRuleForm — remove row", () => {
    it("clicking ⊗ removes the matching rule", () => {
        const onChange = vi.fn();
        const rules: MetricRule[] = [
            { name: "A", higherIsBetter: true, aliases: [] },
            { name: "B", higherIsBetter: true, aliases: [] }
        ];
        const { container, unmount } = mount(<MetricRuleForm rules={rules} onChange={onChange} />);
        const removeBtns = Array.from(container.querySelectorAll('button[aria-label="Remove rule"]')) as HTMLButtonElement[];
        expect(removeBtns.length).toBe(2);
        act(() => { removeBtns[0].click(); });
        const next = onChange.mock.calls[0][0] as MetricRule[];
        expect(next).toHaveLength(1);
        expect(next[0].name).toBe("B");
        unmount();
    });
});

describe("MetricRuleForm — validation feedback", () => {
    it("shows duplicate-name error inline on the offending card", () => {
        const rules: MetricRule[] = [
            { name: "Margin %", higherIsBetter: true, aliases: [] },
            { name: "Margin %", higherIsBetter: true, aliases: [] }
        ];
        const { container, unmount } = mount(<MetricRuleForm rules={rules} onChange={() => {}} />);
        const errors = container.querySelectorAll(".gn-metric-rule-form-error");
        expect(errors.length).toBeGreaterThanOrEqual(2);
        const errorTexts = Array.from(errors).map(e => e.textContent || "");
        expect(errorTexts.some(t => /Duplicate/i.test(t))).toBe(true);
        const cards = container.querySelectorAll(".gn-metric-rule-card--error");
        expect(cards.length).toBe(2);
        unmount();
    });

    it("flags missing name on a blank card", () => {
        const rules: MetricRule[] = [createBlankRule()];
        const { container, unmount } = mount(<MetricRuleForm rules={rules} onChange={() => {}} />);
        const errors = container.querySelectorAll(".gn-metric-rule-form-error");
        const texts = Array.from(errors).map(e => e.textContent || "");
        expect(texts.some(t => /required/i.test(t))).toBe(true);
        unmount();
    });
});

describe("MetricRuleForm — derived prose preview updates", () => {
    it("re-renders the read-only prose preview when rules change", () => {
        const rulesV1: MetricRule[] = [
            { name: "Margin %", higherIsBetter: true, aliases: [], greenPct: 15, amberPct: 8, redPct: 0 }
        ];
        const { container, root, unmount } = mount(<MetricRuleForm rules={rulesV1} onChange={() => {}} />);
        const initialPre = container.querySelector(".gn-metric-rule-form-derived-pre");
        expect(initialPre?.textContent).toMatch(/Margin %: higher is better/);

        const rulesV2: MetricRule[] = [
            { name: "Return Rate", higherIsBetter: false, aliases: [], greenPct: 4, amberPct: 8, redPct: 12 }
        ];
        rerender(root, <MetricRuleForm rules={rulesV2} onChange={() => {}} />);
        const updatedPre = container.querySelector(".gn-metric-rule-form-derived-pre");
        expect(updatedPre?.textContent).toMatch(/Return Rate: lower is better/);
        unmount();
    });

    it("fires onProseDerived + onJsonDerived on every change", () => {
        const onChange = vi.fn();
        const onProse = vi.fn();
        const onJson = vi.fn();
        const { container, unmount } = mount(
            <MetricRuleForm rules={[]} onChange={onChange} onProseDerived={onProse} onJsonDerived={onJson} />
        );
        const addBtn = Array.from(container.querySelectorAll("button"))
            .find(b => b.textContent?.includes("Add metric")) as HTMLButtonElement;
        act(() => { addBtn.click(); });
        expect(onProse).toHaveBeenCalled();
        expect(onJson).toHaveBeenCalled();
        unmount();
    });
});

describe("MetricRuleForm — paste-from-prose flow", () => {
    it("reveals a textarea on toggle, parses prose into rules, and clears state on apply", () => {
        const onChange = vi.fn();
        const { container, root, unmount } = mount(
            <MetricRuleForm rules={[]} onChange={onChange} />
        );

        const toggle = Array.from(container.querySelectorAll("button"))
            .find(b => b.textContent?.includes("quick paste from prose")) as HTMLButtonElement;
        act(() => { toggle.click(); });

        const textarea = container.querySelector(".gn-metric-rule-form-paste textarea") as HTMLTextAreaElement;
        expect(textarea).toBeTruthy();

        act(() => {
            const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
            setter?.call(textarea, "Margin % higher is better. Return Rate lower is better.");
            textarea.dispatchEvent(new Event("input", { bubbles: true }));
        });

        const parseBtn = Array.from(container.querySelectorAll("button"))
            .find(b => b.textContent?.includes("Parse into form")) as HTMLButtonElement;
        act(() => { parseBtn.click(); });

        expect(onChange).toHaveBeenCalled();
        const next = onChange.mock.calls[onChange.mock.calls.length - 1][0] as MetricRule[];
        expect(next.length).toBe(2);
        expect(next[0].name).toBe("Margin %");
        expect(next[1].higherIsBetter).toBe(false);

        // Drive a re-render with the parsed rules — the paste UI should be closed.
        rerender(root, <MetricRuleForm rules={next} onChange={onChange} />);
        const stillOpen = container.querySelector(".gn-metric-rule-form-paste textarea");
        expect(stillOpen).toBeNull();
        unmount();
    });
});
