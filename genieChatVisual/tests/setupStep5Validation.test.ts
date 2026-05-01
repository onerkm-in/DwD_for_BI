/**
 * setupStep5Validation.test.ts
 *
 * Validates the Step 5 validation engine and the presets registry:
 *
 *  A) Validation rules — each section's validator returns the expected
 *     severity for known good/bad drafts.
 *  B) validateAll covers every section and aggregates severity correctly.
 *  C) Presets — every preset references real SetupDraft fields, applying
 *     it leaves the draft in a valid state, and at least one preset per
 *     section is registered.
 */

import { describe, it, expect } from "vitest";
import { validateSection, validateAll, STEP5_PRESETS, presetsForSection } from "../src/setupStep5Validation";
import { setupDraftFromSettings, SetupDraft } from "../src/setupDraft";
import { VisualFormattingSettingsModel, toGenieVisualSettings } from "../src/settings";

const baseDraft = (): SetupDraft =>
    setupDraftFromSettings(toGenieVisualSettings(new VisualFormattingSettingsModel()));

describe("validateSection — per-section findings (A)", () => {
    it("Section 0 — chatOnly + non-default cache TTL warns about wasted setting", () => {
        const draft: SetupDraft = { ...baseDraft(), enabledFeatures: "chatOnly", insightsCacheTtlMinutes: 60 };
        const result = validateSection("0", draft);
        expect(result.fields.some(f => f.name === "insightsCacheTtlMinutes" && f.severity === "warn")).toBe(true);
    });

    it("Section 0 — insightsOnly + blank prompt offers an info hint", () => {
        const draft: SetupDraft = { ...baseDraft(), enabledFeatures: "insightsOnly", insightsPrompt: "" };
        const result = validateSection("0", draft);
        expect(result.fields.some(f => f.name === "insightsPrompt" && f.severity === "info")).toBe(true);
    });

    it("Section A — domainGuidance over 8000 chars warns", () => {
        const draft: SetupDraft = { ...baseDraft(), domainGuidance: "x".repeat(8500) };
        const result = validateSection("A", draft);
        expect(result.overall).toBe("warn");
    });

    it("Section A — invalid metric direction map errors", () => {
        const draft: SetupDraft = { ...baseDraft(), insightsMetricDirections: "{not json" };
        const result = validateSection("A", draft);
        expect(result.fields.some(f => f.name === "insightsMetricDirections" && f.severity === "err")).toBe(true);
    });

    it("Section A — defaults are silent (no findings)", () => {
        const result = validateSection("A", baseDraft());
        expect(result.fields).toEqual([]);
        expect(result.overall).toBe("ok");
    });

    it("Section B — sub-rules ON with master OFF informs", () => {
        const draft: SetupDraft = { ...baseDraft(), kbEnabled: false, kbChartRules: true, kbStatRules: true };
        const result = validateSection("B", draft);
        expect(result.fields.some(f => f.severity === "info")).toBe(true);
    });

    it("Section C — OBO without proxy URL warns", () => {
        const draft: SetupDraft = { ...baseDraft(), authMode: "oauthObo", apiBaseUrl: "" };
        const result = validateSection("C", draft);
        expect(result.fields.some(f => f.name === "authMode" && f.severity === "warn")).toBe(true);
    });

    it("Section D — multi-space slot with label but no profile or spaceId warns", () => {
        const draft: SetupDraft = { ...baseDraft(), multiSpaceEnabled: true, multiSpaceCount: 1, space2Label: "Customer", space2AssistantProfile: "", space2SpaceId: "" };
        const result = validateSection("D", draft);
        expect(result.fields.some(f => f.severity === "warn" && String(f.name).startsWith("space2"))).toBe(true);
    });

    it("Section E — non-https supervisor endpoint errors", () => {
        const draft: SetupDraft = { ...baseDraft(), supervisorEndpoint: "http://insecure.example.com/serving-endpoints/foo/invocations" };
        const result = validateSection("E", draft);
        expect(result.overall).toBe("err");
    });

    it("Section F — any dev surface ON surfaces a publish-time reminder", () => {
        const draft: SetupDraft = { ...baseDraft(), devMode: true };
        const result = validateSection("F", draft);
        expect(result.fields.some(f => f.severity === "info")).toBe(true);
    });
});

describe("validateAll — covers every section (B)", () => {
    it("returns one entry per section", () => {
        const all = validateAll(baseDraft());
        const sections = all.map(r => r.section).sort();
        expect(sections).toEqual(["0", "A", "B", "C", "D", "E", "F", "G"]);
    });

    it("a fresh-defaults draft validates clean across every section", () => {
        const all = validateAll(baseDraft());
        for (const r of all) {
            expect(r.overall, `Section ${r.section} should be clean on defaults`).toBe("ok");
        }
    });
});

describe("STEP5_PRESETS — registry contract (C)", () => {
    it("every preset references real SetupDraft fields", () => {
        const draft = baseDraft();
        const validKeys = new Set(Object.keys(draft));
        for (const p of STEP5_PRESETS) {
            for (const k of Object.keys(p.apply)) {
                expect(validKeys.has(k), `preset ${p.id} references unknown field ${k}`).toBe(true);
            }
        }
    });

    it("presetsForSection returns at least one preset per section that has any", () => {
        const sections: ("0" | "A" | "B" | "C" | "D" | "E" | "F")[] = ["A", "B", "C", "D", "F"];
        for (const s of sections) {
            expect(presetsForSection(s).length, `Section ${s} should have at least one preset`).toBeGreaterThan(0);
        }
    });

    it("applying any preset leaves no per-section validation errors (severity err)", () => {
        for (const p of STEP5_PRESETS) {
            const draft: SetupDraft = { ...baseDraft(), ...p.apply };
            const result = validateSection(p.section, draft);
            expect(result.overall, `preset ${p.id} produces ${result.overall}`).not.toBe("err");
        }
    });

    it("preset ids are unique", () => {
        const ids = STEP5_PRESETS.map(p => p.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
});
