/**
 * settings.test.ts
 *
 * Smoke tests for the format-pane settings model. Specifically pins the new
 * Header & Layout group introduced for the BUG-004/007/008 + IDEA-003/004/007
 * bundle so future refactors of GenieSettingsCard cannot silently drop the
 * fields the header refactor depends on.
 */

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
    VisualFormattingSettingsModel,
    toGenieVisualSettings,
    UiScale,
    CompactMode
} from "../src/settings";

describe("VisualFormattingSettingsModel — Header & Layout group", () => {
    const model = new VisualFormattingSettingsModel();

    it("exposes a header group on the genieSettings card", () => {
        expect(model.genieSettings.header).toBeDefined();
        expect(model.genieSettings.header.name).toBe("header");
    });

    it("includes the header group in the card's groups array (so it renders in the format pane)", () => {
        const groupNames = model.genieSettings.groups.map(g => g.name);
        expect(groupNames).toContain("header");
    });

    it("ships defaults: blank title/subtitle, normal scale, auto compact, setup hidden", () => {
        const h = model.genieSettings.header;
        expect(h.headerTitle.value).toBe("");
        expect(h.headerSubtitle.value).toBe("");
        expect(h.uiScale.value?.value).toBe("normal");
        expect(h.compactMode.value?.value).toBe("auto");
        expect(h.showSetupAccess.value).toBe(false);
    });
});

describe("toGenieVisualSettings — header projection", () => {
    it("projects defaults onto the flat settings shape", () => {
        const model = new VisualFormattingSettingsModel();
        const out = toGenieVisualSettings(model);
        expect(out.headerTitle).toBe("");
        expect(out.headerSubtitle).toBe("");
        expect(out.uiScale).toBe<UiScale>("normal");
        expect(out.compactMode).toBe<CompactMode>("auto");
        expect(out.showSetupAccess).toBe(false);
    });

    it("respects user-set header title and subtitle", () => {
        const model = new VisualFormattingSettingsModel();
        model.genieSettings.header.headerTitle.value = "Sales Copilot";
        model.genieSettings.header.headerSubtitle.value = "Q3 review";
        const out = toGenieVisualSettings(model);
        expect(out.headerTitle).toBe("Sales Copilot");
        expect(out.headerSubtitle).toBe("Q3 review");
    });

    it("propagates uiScale and compactMode enum changes", () => {
        const model = new VisualFormattingSettingsModel();
        model.genieSettings.header.uiScale.value = { value: "small", displayName: "Small  —  compact density" };
        model.genieSettings.header.compactMode.value = { value: "on", displayName: "On  —  always compact" };
        const out = toGenieVisualSettings(model);
        expect(out.uiScale).toBe<UiScale>("small");
        expect(out.compactMode).toBe<CompactMode>("on");
    });

    it("propagates setup access toggle", () => {
        const model = new VisualFormattingSettingsModel();
        model.genieSettings.header.showSetupAccess.value = true;
        const out = toGenieVisualSettings(model);
        expect(out.showSetupAccess).toBe(true);
    });

    it("falls back to safe defaults when an enum value is missing", () => {
        const model = new VisualFormattingSettingsModel();
        // Simulate a corrupt or in-flight binding by clearing the dropdown's value.
        (model.genieSettings.header.uiScale as any).value = undefined;
        (model.genieSettings.header.compactMode as any).value = undefined;
        const out = toGenieVisualSettings(model);
        expect(out.uiScale).toBe<UiScale>("normal");
        expect(out.compactMode).toBe<CompactMode>("auto");
    });
});

describe("toGenieVisualSettings — AI Insights visual quality settings", () => {
    it("projects structured metric direction and provenance defaults", () => {
        const model = new VisualFormattingSettingsModel();
        const out = toGenieVisualSettings(model);
        expect(out.insightsMetricDirections).toBe("");
        expect(out.insightsShowProvenanceFooter).toBe(true);
    });

    it("respects user-set structured metric direction map and provenance toggle", () => {
        const model = new VisualFormattingSettingsModel();
        model.genieSettings.aiInsights.insightsMetricDirections.value = '[{"name":"Return Rate","higherIsBetter":false}]';
        model.genieSettings.aiInsights.insightsShowProvenanceFooter.value = false;
        const out = toGenieVisualSettings(model);
        expect(out.insightsMetricDirections).toContain("Return Rate");
        expect(out.insightsShowProvenanceFooter).toBe(false);
    });
});

describe("capabilities.json — settings persistence parity", () => {
    it("declares every persisted GenieVisualSettings key under genieSettings.properties", () => {
        const capsPath = path.join(__dirname, "..", "capabilities.json");
        const caps = JSON.parse(fs.readFileSync(capsPath, "utf8"));
        const capabilityProps = new Set(Object.keys(caps.objects.genieSettings.properties));
        const persisted = toGenieVisualSettings(new VisualFormattingSettingsModel());

        const missing = Object.keys(persisted).filter(key => !capabilityProps.has(key));
        expect(missing, `Missing capabilities.json properties: ${missing.join(", ")}`).toEqual([]);
    });
});
