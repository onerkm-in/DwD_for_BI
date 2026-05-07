/**
 * metricRulesEngine.test.ts — Wave 40
 *
 * Pure-logic tests covering the round-trip + validation + sanitisation
 * contracts of metricRulesEngine.ts. The form-rendering + interaction tests
 * live in metricRuleForm.test.tsx.
 */

import { describe, it, expect } from "vitest";
import {
    rulesToProse,
    proseToRules,
    rulesToJson,
    jsonToRules,
    validateRules,
    scrubField,
    createBlankRule,
    migrateLegacy,
    MetricRule,
    MAX_RULES,
    MAX_NAME_LEN
} from "../src/metricRulesEngine";

describe("metricRulesEngine — rulesToProse", () => {
    it("emits canonical prose with thresholds for higher-is-better", () => {
        const out = rulesToProse([{
            name: "Margin %",
            higherIsBetter: true,
            aliases: [],
            greenPct: 15,
            amberPct: 8,
            redPct: 0
        }]);
        expect(out).toContain("Margin %: higher is better");
        expect(out).toContain("🟢");
        expect(out).toContain("≥15%");
        expect(out).toContain("8-15%");
    });

    it("inverts the band copy for lower-is-better", () => {
        const out = rulesToProse([{
            name: "Return Rate",
            higherIsBetter: false,
            aliases: [],
            greenPct: 4,
            amberPct: 8,
            redPct: 12
        }]);
        expect(out).toContain("Return Rate: lower is better");
        expect(out).toMatch(/🟢\s*≤4%/);
        expect(out).toMatch(/🔴\s*>8%/);
    });

    it("returns an empty string when no rules are supplied", () => {
        expect(rulesToProse([])).toBe("");
        expect(rulesToProse([{ name: "", higherIsBetter: true, aliases: [] }])).toBe("");
    });
});

describe("metricRulesEngine — proseToRules (legacy migration)", () => {
    it("extracts metric name + direction from canonical prose", () => {
        const rules = proseToRules("Margin %: higher is better. Return Rate: lower is better.");
        expect(rules).toHaveLength(2);
        expect(rules[0].name).toBe("Margin %");
        expect(rules[0].higherIsBetter).toBe(true);
        expect(rules[1].name).toBe("Return Rate");
        expect(rules[1].higherIsBetter).toBe(false);
    });

    it("captures threshold numbers from the same clause", () => {
        const rules = proseToRules("Margin %: higher is better — 🟢 ≥15% · 🟡 8-15% · 🔴 <8%.");
        expect(rules).toHaveLength(1);
        expect(rules[0].greenPct).toBe(15);
        expect(rules[0].redPct).toBe(8);
    });

    it("dedupes when the same metric appears twice", () => {
        const rules = proseToRules("Margin % higher is better. Margin % lower is better.");
        expect(rules).toHaveLength(1);
    });

    it("returns an empty array for empty / unrecognised prose", () => {
        expect(proseToRules("")).toEqual([]);
        expect(proseToRules("Random text with no direction phrasing")).toEqual([]);
    });
});

describe("metricRulesEngine — rulesToJson + jsonToRules round-trip", () => {
    it("round-trips a rule list without losing fields", () => {
        const rules: MetricRule[] = [
            { name: "Margin %", higherIsBetter: true, aliases: ["GP %", "Gross Margin"], greenPct: 15, amberPct: 8, redPct: 0 },
            { name: "Return Rate", higherIsBetter: false, aliases: ["Returns %"], greenPct: 4, amberPct: 8, redPct: 12 }
        ];
        const json = rulesToJson(rules);
        expect(json).toContain('"Margin %"');
        expect(json).toContain('"GP %"');
        const back = jsonToRules(json);
        expect(back).toHaveLength(2);
        expect(back[0].name).toBe("Margin %");
        expect(back[0].aliases).toContain("GP %");
        expect(back[1].higherIsBetter).toBe(false);
        expect(back[1].redPct).toBe(12);
    });

    it("tolerates legacy direction:'lowerIsBetter' shape", () => {
        const back = jsonToRules('[{"name":"Days To Ship","direction":"lowerIsBetter","amberPct":3,"redPct":7}]');
        expect(back).toHaveLength(1);
        expect(back[0].higherIsBetter).toBe(false);
        expect(back[0].amberPct).toBe(3);
    });

    it("returns empty array on malformed JSON", () => {
        expect(jsonToRules("not json")).toEqual([]);
        expect(jsonToRules("{}")).toEqual([]);
        expect(jsonToRules("")).toEqual([]);
    });
});

describe("metricRulesEngine — validateRules", () => {
    it("flags duplicate names (case-insensitive) on both offenders", () => {
        const errs = validateRules([
            { name: "Margin %", higherIsBetter: true, aliases: [] },
            { name: "MARGIN %", higherIsBetter: true, aliases: [] }
        ]);
        expect(errs.filter(e => e.field === "name")).toHaveLength(2);
        expect(errs[0].message).toMatch(/Duplicate/);
    });

    it("flags missing names", () => {
        const errs = validateRules([
            { name: "", higherIsBetter: true, aliases: [] }
        ]);
        expect(errs.some(e => e.field === "name" && e.message.includes("required"))).toBe(true);
    });

    it("flags partial threshold sets", () => {
        const errs = validateRules([
            { name: "Margin %", higherIsBetter: true, aliases: [], greenPct: 15 }
        ]);
        expect(errs.some(e => e.field === "thresholds")).toBe(true);
    });

    it("enforces green > amber > red ordering for higher-is-better", () => {
        const errs = validateRules([
            { name: "Margin %", higherIsBetter: true, aliases: [], greenPct: 5, amberPct: 8, redPct: 12 }
        ]);
        expect(errs.some(e => e.field === "thresholds" && e.message.includes("ordering"))).toBe(true);
    });

    it("enforces green < amber < red ordering for lower-is-better (inverted-good)", () => {
        const errsBad = validateRules([
            { name: "Return Rate", higherIsBetter: false, aliases: [], greenPct: 12, amberPct: 8, redPct: 4 }
        ]);
        expect(errsBad.some(e => e.field === "thresholds")).toBe(true);
        const errsOk = validateRules([
            { name: "Return Rate", higherIsBetter: false, aliases: [], greenPct: 4, amberPct: 8, redPct: 12 }
        ]);
        expect(errsOk.filter(e => e.field === "thresholds")).toHaveLength(0);
    });

    it("warns (not errors) over the MAX_RULES cap", () => {
        const many: MetricRule[] = Array.from({ length: MAX_RULES + 5 }, (_, i) => ({
            name: `Metric ${i}`,
            higherIsBetter: true,
            aliases: []
        }));
        const errs = validateRules(many);
        const formWarn = errs.find(e => e.field === "form");
        expect(formWarn?.severity).toBe("warn");
    });

    it("returns no errors for an empty list (empty form is valid)", () => {
        expect(validateRules([])).toEqual([]);
    });

    it("handles mixed direction rules without false ordering errors", () => {
        const errs = validateRules([
            { name: "Margin %", higherIsBetter: true, aliases: [], greenPct: 15, amberPct: 8, redPct: 0 },
            { name: "Return Rate", higherIsBetter: false, aliases: [], greenPct: 4, amberPct: 8, redPct: 12 }
        ]);
        expect(errs.filter(e => e.field === "thresholds")).toHaveLength(0);
    });
});

describe("metricRulesEngine — scrubField (Wave 22 sanitisation)", () => {
    it("strips control characters, newlines, and DML keywords", () => {
        const cleaned = scrubField("Margin\n %; DROP TABLE users", MAX_NAME_LEN);
        expect(cleaned).not.toContain("\n");
        expect(cleaned).not.toContain("");
        expect(cleaned).not.toMatch(/DROP/i);
        expect(cleaned).toContain("Margin");
    });

    it("caps length at the supplied maxLen", () => {
        const long = "x".repeat(500);
        expect(scrubField(long, MAX_NAME_LEN).length).toBe(MAX_NAME_LEN);
    });

    it("strips template-injection chars ({}, backticks)", () => {
        const cleaned = scrubField("`{role}` Margin", 80);
        expect(cleaned).not.toContain("`");
        expect(cleaned).not.toContain("{");
        expect(cleaned).not.toContain("}");
        expect(cleaned).toContain("Margin");
    });
});

describe("metricRulesEngine — migrateLegacy", () => {
    it("prefers JSON when it parses cleanly", () => {
        const result = migrateLegacy(
            "Margin % higher is better.",
            '[{"name":"Margin %","higherIsBetter":true,"amberPct":8,"redPct":0}]'
        );
        expect(result.rules).toHaveLength(1);
        expect(result.drift).toBe(false);
    });

    it("falls back to prose when JSON is empty", () => {
        const result = migrateLegacy("Margin % higher is better.", "");
        expect(result.rules).toHaveLength(1);
        expect(result.rules[0].name).toBe("Margin %");
    });

    it("flags drift when both legacy fields disagree on the rule set", () => {
        const result = migrateLegacy(
            "Margin % higher is better. Return Rate lower is better.",
            '[{"name":"Different Metric","higherIsBetter":true}]'
        );
        expect(result.drift).toBe(true);
        expect(result.proseRules?.length).toBe(2);
        expect(result.jsonRules?.length).toBe(1);
    });

    it("returns empty result for two empty inputs", () => {
        const result = migrateLegacy("", "");
        expect(result.rules).toEqual([]);
        expect(result.drift).toBe(false);
    });
});

describe("metricRulesEngine — createBlankRule", () => {
    it("returns a usable default with sensible thresholds", () => {
        const blank = createBlankRule();
        expect(blank.name).toBe("");
        expect(blank.higherIsBetter).toBe(true);
        expect(blank.aliases).toEqual([]);
        expect(typeof blank.greenPct).toBe("number");
        expect(typeof blank.amberPct).toBe("number");
    });
});
