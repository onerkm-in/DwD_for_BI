/**
 * themeInheritance.test.ts
 *
 * Wave 44 — verifies the Power BI theme inheritance toggle and per-element
 * FontControl helpers in src/themeInheritance.ts. The helper layer is pure,
 * so these tests need no jsdom and no React: they assert on the plan
 * objects directly. A small stub element confirms applyThemeWrites pushes
 * the plan onto a DOM-like sink.
 *
 * Key invariants verified:
 *   - Toggle OFF preserves brand colours (no palette vars are written)
 *   - Toggle ON injects the host palette onto CSS-var keys we own
 *   - getColor() / palette tokens missing from the host degrade gracefully
 *   - FontControl values are authoritative regardless of toggle state
 *   - Empty fontFamily means "use theme/default" (var skipped)
 *   - Removed vars are listed when toggle flips OFF / palette is partial
 *   - Accent slot falls back to primary when accent-1 is missing
 *   - foregroundLight is synthesised via opacity blend if absent
 *   - applyThemeWrites mutates element.style as planned
 *   - applyThemeWrites is a no-op when given a null element
 */

import { describe, it, expect } from "vitest";
import {
    THEME_CSS_VAR_NAMES,
    TYPOGRAPHY_CSS_VAR_NAMES,
    buildPaletteCssVars,
    buildTypographyCssVars,
    planThemeWrites,
    applyThemeWrites,
    adjustOpacity,
    type PaletteLike,
    type TypographyOverrides
} from "../src/themeInheritance";

const NO_FONTS: TypographyOverrides = {
    headerFontFamily: "",
    headerFontSize:   0,
    bodyFontFamily:   "",
    bodyFontSize:     0,
    accentFontFamily: "",
    accentFontSize:   0
};

function fullPalette(): PaletteLike {
    return {
        background: { value: "#101820" },
        foreground: { value: "#f5f6fa" },
        foregroundLight:            { value: "#aab1c2" },
        foregroundNeutralSecondary: { value: "#3a4150" },
        positive: { value: "#22c55e" },
        negative: { value: "#dc2626" },
        getColor: (slot: string) => slot === "primary-1"
            ? { value: "#0066ff" }
            : slot === "accent-1"
                ? { value: "#ff8800" }
                : undefined
    };
}

describe("buildPaletteCssVars", () => {
    it("returns empty object when palette is null (Visual.update guard)", () => {
        expect(buildPaletteCssVars(null)).toEqual({});
    });

    it("maps every documented theme slot when the host populates them", () => {
        const out = buildPaletteCssVars(fullPalette());
        expect(out["--gn-bg"]).toBe("#101820");
        expect(out["--gn-text"]).toBe("#f5f6fa");
        expect(out["--gn-text-muted"]).toBe("#aab1c2");
        expect(out["--gn-primary"]).toBe("#0066ff");
        expect(out["--gn-accent"]).toBe("#ff8800");
        expect(out["--gn-positive"]).toBe("#22c55e");
        expect(out["--gn-negative"]).toBe("#dc2626");
        expect(out["--gn-border"]).toBe("#3a4150");
    });

    it("falls back accent ← primary when getColor('accent-1') is missing", () => {
        const palette: PaletteLike = {
            background: { value: "#ffffff" },
            foreground: { value: "#000000" },
            getColor: (slot: string) => slot === "primary-1"
                ? { value: "#1a6fd4" }
                : undefined
        };
        const out = buildPaletteCssVars(palette);
        expect(out["--gn-primary"]).toBe("#1a6fd4");
        expect(out["--gn-accent"]).toBe("#1a6fd4");
    });

    it("synthesises --gn-text-muted via 65% opacity when foregroundLight is absent", () => {
        const palette: PaletteLike = {
            background: { value: "#ffffff" },
            foreground: { value: "#112233" }
        };
        const out = buildPaletteCssVars(palette);
        // 0x11=17, 0x22=34, 0x33=51
        expect(out["--gn-text-muted"]).toBe("rgba(17, 34, 51, 0.65)");
    });

    it("synthesises --gn-border via 15% opacity when foregroundNeutralSecondary is absent", () => {
        const palette: PaletteLike = {
            background: { value: "#ffffff" },
            foreground: { value: "#000000" }
        };
        const out = buildPaletteCssVars(palette);
        expect(out["--gn-border"]).toBe("rgba(0, 0, 0, 0.15)");
    });

    it("falls back to brand-default positive/negative when host omits them", () => {
        const palette: PaletteLike = {
            background: { value: "#ffffff" },
            foreground: { value: "#000000" }
        };
        const out = buildPaletteCssVars(palette);
        expect(out["--gn-positive"]).toBe("#10b981");
        expect(out["--gn-negative"]).toBe("#ef4444");
    });

    it("survives a host whose getColor() throws on unknown slots", () => {
        const palette: PaletteLike = {
            background: { value: "#ffffff" },
            foreground: { value: "#000000" },
            getColor: () => { throw new Error("slot not registered"); }
        };
        const out = buildPaletteCssVars(palette);
        // primary/accent absent because getColor blew up — but bg/text still wrote.
        expect(out["--gn-primary"]).toBeUndefined();
        expect(out["--gn-accent"]).toBeUndefined();
        expect(out["--gn-bg"]).toBe("#ffffff");
    });

    it("skips getColor entirely when the host doesn't expose it (older SDK)", () => {
        const palette: PaletteLike = {
            background: { value: "#ffffff" },
            foreground: { value: "#000000" }
            // no getColor — simulates pre-v5 SDK builds.
        };
        const out = buildPaletteCssVars(palette);
        expect(out["--gn-primary"]).toBeUndefined();
        expect(out["--gn-accent"]).toBeUndefined();
    });
});

describe("buildTypographyCssVars", () => {
    it("emits no vars when every override is empty/zero (use theme defaults)", () => {
        expect(buildTypographyCssVars(NO_FONTS)).toEqual({});
    });

    it("emits a font-family var only when the override is non-empty", () => {
        const out = buildTypographyCssVars({
            ...NO_FONTS,
            bodyFontFamily: "Georgia, serif",
            bodyFontSize:   16
        });
        expect(out["--gn-font-body"]).toBe("Georgia, serif");
        expect(out["--gn-font-size-body"]).toBe("16pt");
        expect(out["--gn-font-header"]).toBeUndefined();
        expect(out["--gn-font-accent"]).toBeUndefined();
    });

    it("skips zero / negative / NaN sizes (treats them as 'no override')", () => {
        const out = buildTypographyCssVars({
            ...NO_FONTS,
            headerFontSize: 0,
            bodyFontSize:   -2,
            accentFontSize: NaN
        });
        expect(out["--gn-font-size-header"]).toBeUndefined();
        expect(out["--gn-font-size-body"]).toBeUndefined();
        expect(out["--gn-font-size-accent"]).toBeUndefined();
    });

    it("writes all three element groups when fully customised", () => {
        const out = buildTypographyCssVars({
            headerFontFamily: "Inter",
            headerFontSize:   18,
            bodyFontFamily:   "Roboto",
            bodyFontSize:     14,
            accentFontFamily: "Merriweather",
            accentFontSize:   28
        });
        expect(out).toEqual({
            "--gn-font-header":      "Inter",
            "--gn-font-size-header": "18pt",
            "--gn-font-body":        "Roboto",
            "--gn-font-size-body":   "14pt",
            "--gn-font-accent":      "Merriweather",
            "--gn-font-size-accent": "28pt"
        });
    });
});

describe("planThemeWrites — toggle composition", () => {
    it("toggle OFF + no overrides ⇒ writes nothing, removes every owned var", () => {
        const plan = planThemeWrites(false, fullPalette(), NO_FONTS);
        expect(plan.set).toEqual({});
        for (const k of [...THEME_CSS_VAR_NAMES, ...TYPOGRAPHY_CSS_VAR_NAMES]) {
            expect(plan.remove).toContain(k);
        }
    });

    it("toggle ON + full palette ⇒ writes every theme var, removes only typography placeholders", () => {
        const plan = planThemeWrites(true, fullPalette(), NO_FONTS);
        for (const k of THEME_CSS_VAR_NAMES) {
            expect(plan.set).toHaveProperty(k);
        }
        // Typography vars are absent (no override) so they should appear in the
        // remove list — guarantees a previous render's vars are scrubbed.
        for (const k of TYPOGRAPHY_CSS_VAR_NAMES) {
            expect(plan.remove).toContain(k);
        }
    });

    it("typography overrides flow through regardless of toggle state", () => {
        const overrides: TypographyOverrides = {
            ...NO_FONTS,
            headerFontFamily: "Inter",
            headerFontSize:   20
        };
        // OFF — palette colours skipped, fonts still applied.
        const planOff = planThemeWrites(false, fullPalette(), overrides);
        expect(planOff.set["--gn-font-header"]).toBe("Inter");
        expect(planOff.set["--gn-font-size-header"]).toBe("20pt");
        for (const k of THEME_CSS_VAR_NAMES) expect(planOff.set[k]).toBeUndefined();

        // ON — both palette + font apply.
        const planOn = planThemeWrites(true, fullPalette(), overrides);
        expect(planOn.set["--gn-font-header"]).toBe("Inter");
        expect(planOn.set["--gn-bg"]).toBe("#101820");
    });

    it("partial palette ⇒ removes the keys that didn't get filled", () => {
        const partialPalette: PaletteLike = {
            background: { value: "#ffffff" },
            foreground: { value: "#000000" }
            // no getColor, no positive/negative tokens, no border slot.
        };
        const plan = planThemeWrites(true, partialPalette, NO_FONTS);
        expect(plan.set["--gn-bg"]).toBe("#ffffff");
        expect(plan.set["--gn-text"]).toBe("#000000");
        // primary + accent slots have no source — must be removed, not stale.
        expect(plan.remove).toContain("--gn-primary");
        expect(plan.remove).toContain("--gn-accent");
    });

    it("toggle flips OFF after a previous ON render ⇒ remove list scrubs all vars we wrote", () => {
        // Simulate render 1 (ON) then render 2 (OFF).
        const onPlan  = planThemeWrites(true,  fullPalette(), NO_FONTS);
        const offPlan = planThemeWrites(false, fullPalette(), NO_FONTS);
        // Every key the ON plan wrote must appear in the OFF plan's remove list.
        for (const k of Object.keys(onPlan.set)) {
            expect(offPlan.remove).toContain(k);
        }
    });
});

describe("applyThemeWrites — DOM mutation", () => {
    it("calls setProperty for every entry in plan.set and removeProperty for plan.remove", () => {
        const setCalls: Array<[string, string]> = [];
        const removeCalls: string[] = [];
        const stub = {
            style: {
                setProperty(name: string, value: string) { setCalls.push([name, value]); },
                removeProperty(name: string) { removeCalls.push(name); }
            }
        } as unknown as HTMLElement;

        applyThemeWrites(stub, {
            set: { "--gn-bg": "#fff", "--gn-font-body": "Arial" },
            remove: ["--gn-text", "--gn-primary"]
        });

        expect(setCalls).toEqual([
            ["--gn-bg", "#fff"],
            ["--gn-font-body", "Arial"]
        ]);
        expect(removeCalls).toEqual(["--gn-text", "--gn-primary"]);
    });

    it("is a no-op when the element is null (visual not yet mounted)", () => {
        // Should NOT throw — Visual.update can be called before the React
        // root finishes mounting in some edge cases.
        expect(() => applyThemeWrites(null, { set: { "--x": "y" }, remove: [] }))
            .not.toThrow();
    });
});

describe("adjustOpacity — hex to rgba conversion", () => {
    it("converts #rrggbb hex to rgba with the requested alpha", () => {
        expect(adjustOpacity("#ff0000", 0.5)).toBe("rgba(255, 0, 0, 0.5)");
    });

    it("expands #rgb shorthand to rgba", () => {
        expect(adjustOpacity("#abc", 0.25)).toBe("rgba(170, 187, 204, 0.25)");
    });

    it("clamps alpha into [0, 1]", () => {
        expect(adjustOpacity("#000000", 2)).toBe("rgba(0, 0, 0, 1)");
        expect(adjustOpacity("#000000", -0.5)).toBe("rgba(0, 0, 0, 0)");
    });

    it("passes non-hex inputs through unchanged (rgb / named / rgba)", () => {
        expect(adjustOpacity("rgb(1,2,3)", 0.5)).toBe("rgb(1,2,3)");
        expect(adjustOpacity("steelblue", 0.5)).toBe("steelblue");
    });
});
