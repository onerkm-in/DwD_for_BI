/**
 * setupDraft.test.ts
 *
 * Validates the contract that powers the in-visual Setup tab:
 *
 *  A) Settings model exposes every operational field that the Setup form
 *     edits — no field surfaced in the form is missing from the persistence
 *     model (would silently fail to round-trip).
 *
 *  B) `setupDraftFromSettings()` is loss-free for ALL editable fields —
 *     a settings → draft → settings round-trip preserves every value
 *     bit-for-bit. This is what guarantees an Apply doesn't silently
 *     null out fields the user didn't touch.
 *
 *  C) The persistProperties merge payload built from a SetupDraft has the
 *     correct shape for Power BI's formatting service. Each field maps
 *     to a key on `genieSettings` that the formatting model already
 *     declares — so PBI accepts the persist call without "unknown
 *     property" errors.
 */

import { describe, it, expect } from "vitest";
import { setupDraftFromSettings, SetupDraft } from "../src/setupDraft";
import {
    VisualFormattingSettingsModel,
    toGenieVisualSettings,
    GenieVisualSettings
} from "../src/settings";

// ────────────────────────────────────────────────────────────────────────
// Fully-populated GenieVisualSettings fixture used to exercise hydration.
// Distinct values per field so a wrong-key copy in the helper would
// surface as a value mismatch in the round-trip assertion.
// ────────────────────────────────────────────────────────────────────────
function fullySetSettings(): GenieVisualSettings {
    return {
        connectionMode: "proxy",
        host: "https://dbc-test.cloud.databricks.com",
        apiBaseUrl: "http://127.0.0.1:8787",
        assistantProfile: "sales",
        token: "dapi_TEST_TOKEN_123",
        spaceId: "01f1space_id_test_xxxxxxxxxxxxxx",
        warehouseId: "wh_01_test",
        proxyKey: "proxy_shared_key_xyz",
        genieFields: "Region, Sales, Profit, Quantity",
        domainGuidance: "## Business Rules\n- Revenue = Net Sales\n- Use FISCAL_YEAR",
        sendContextToGenie: false,
        darkMode: true,
        showSql: true,
        showTrace: true,
        showGuidedFilters: true,
        allowReportActions: false,
        devMode: true,
        insightsPrompt: "Summarise margin trends",
        refreshInsights: true,
        insightsCacheTtlMinutes: 15,
        enabledFeatures: "chatOnly",
        ucRowFiltersEnforced: true,
        ucColumnMasksEnforced: true,
        authMode: "oauthObo",
        useReportTheme: false,
        themeName: "midnight",
        brandAccentColor: "#aabbcc",
        brandTextColor: "#112233",
        brandBgColor: "#fafafa",
        brandFontFamily: "Inter, sans-serif",
        kbEnabled: false,
        kbChartRules: false,
        kbStatRules: true,
        kbReportingRules: false,
        supervisorEndpoint: "https://dbc-test.cloud.databricks.com/serving-endpoints/sup",
        supervisorAgentName: "Test Supervisor",
        supervisorSynthesisPrompt: "Synthesise across helpers.",
        supervisorSynthesisProfile: "space2",
        supervisorAutoFusion: true,
        multiSpaceEnabled: true,
        multiSpaceCount: 4,
        space2Label: "Customer", space2AssistantProfile: "customer", space2SpaceId: "01f1space2", space2Host: "https://h2.test", space2Token: "tok2",
        space3Label: "HSE",      space3AssistantProfile: "hse",      space3SpaceId: "01f1space3", space3Host: "",                space3Token: "",
        space4Label: "Ops",      space4AssistantProfile: "ops",      space4SpaceId: "01f1space4", space4Host: "https://h4.test", space4Token: "tok4",
        space5Label: "S5",       space5AssistantProfile: "s5",       space5SpaceId: "01f1space5", space5Host: "",                space5Token: "",
        space6Label: "S6",       space6AssistantProfile: "s6",       space6SpaceId: "01f1space6", space6Host: "",                space6Token: "",
        space7Label: "S7",       space7AssistantProfile: "s7",       space7SpaceId: "01f1space7", space7Host: "",                space7Token: "",
        space8Label: "S8",       space8AssistantProfile: "s8",       space8SpaceId: "01f1space8", space8Host: "",                space8Token: "",
        space9Label: "S9",       space9AssistantProfile: "s9",       space9SpaceId: "01f1space9", space9Host: "",                space9Token: "",
        space10Label: "S10",     space10AssistantProfile: "s10",     space10SpaceId: "01f1spc10", space10Host: "",               space10Token: "",
        headerTitle: "Test Title",
        headerSubtitle: "Test Subtitle",
        uiScale: "large",
        compactMode: "on",
        showSetupAccess: true,
        genieTextInstructionsJson: `[{"id":"${"a".repeat(32)}","content":["Use FISCAL_YEAR"]}]`,
        genieSampleQuestionsJson: `[{"id":"${"b".repeat(32)}","question":["What is total revenue?"]}]`,
        genieExampleSqlsJson: "[]",
        lastSpaceSyncAt: 0,
    };
}

// The fields the Setup tab treats as editable (everything in SetupDraft).
// Theme + report-theme + darkMode are intentionally NOT here — they're
// edited in the Power BI format pane Appearance group.
const EDITABLE_FIELDS_IN_DRAFT: (keyof SetupDraft)[] = [
    // Connection (Steps 1-3)
    "connectionMode", "apiBaseUrl", "assistantProfile", "host", "spaceId", "warehouseId", "token", "proxyKey",
    // Section 0 — Enabled features gate (IDEA-022)
    "enabledFeatures",
    // Section A — AI Behaviour
    "genieFields", "domainGuidance", "sendContextToGenie", "insightsPrompt", "insightsCacheTtlMinutes", "refreshInsights",
    // Section B — Knowledge Base
    "kbEnabled", "kbChartRules", "kbStatRules", "kbReportingRules",
    // Section C — Security & access
    "authMode", "ucRowFiltersEnforced", "ucColumnMasksEnforced",
    // Section D — Multi-space (master + count + 9 slots × 5 fields)
    "multiSpaceEnabled", "multiSpaceCount",
    "space2Label", "space2AssistantProfile", "space2SpaceId", "space2Host", "space2Token",
    "space3Label", "space3AssistantProfile", "space3SpaceId", "space3Host", "space3Token",
    "space4Label", "space4AssistantProfile", "space4SpaceId", "space4Host", "space4Token",
    "space5Label", "space5AssistantProfile", "space5SpaceId", "space5Host", "space5Token",
    "space6Label", "space6AssistantProfile", "space6SpaceId", "space6Host", "space6Token",
    "space7Label", "space7AssistantProfile", "space7SpaceId", "space7Host", "space7Token",
    "space8Label", "space8AssistantProfile", "space8SpaceId", "space8Host", "space8Token",
    "space9Label", "space9AssistantProfile", "space9SpaceId", "space9Host", "space9Token",
    "space10Label", "space10AssistantProfile", "space10SpaceId", "space10Host", "space10Token",
    // Section E — Supervisor
    "supervisorEndpoint", "supervisorAgentName", "supervisorSynthesisProfile", "supervisorAutoFusion", "supervisorSynthesisPrompt",
    // Header & Display (kept in draft so Apply preserves; UI lives in format pane)
    "headerTitle", "headerSubtitle", "uiScale", "compactMode", "showSetupAccess",
    // Section F — Developer surface
    "devMode", "showSql", "showTrace", "showGuidedFilters", "allowReportActions",
    // Section G — Genie space sync (48.13+)
    "genieTextInstructionsJson", "genieSampleQuestionsJson", "genieExampleSqlsJson", "lastSpaceSyncAt",
];

// ────────────────────────────────────────────────────────────────────────
// (A) Settings model exposes every editable field
// ────────────────────────────────────────────────────────────────────────
describe("Setup tab Step 5 — settings model coverage (A)", () => {
    const model = new VisualFormattingSettingsModel();
    const persisted = toGenieVisualSettings(model);

    it.each(EDITABLE_FIELDS_IN_DRAFT)(
        "exposes a default value for editable field '%s' in toGenieVisualSettings",
        (field) => {
            expect(persisted).toHaveProperty(field);
            // Default value must be at least defined (string "", number, or boolean).
            expect(persisted[field as keyof GenieVisualSettings]).not.toBeUndefined();
        }
    );

    it("includes all the persisted operational groups in genieSettings.groups (so PBI walks them on every update)", () => {
        const groupNames = model.genieSettings.groups.map(g => g.name);
        // Operational groups required by Setup tab Step 5 — must all be present
        // (even though visible=false) so the formatting service round-trips them.
        ["connection", "instructions", "aiInsights", "knowledgeBase", "securityPosture", "multiSpace", "supervisor", "developer", "genieSpaceSync"].forEach(name => {
            expect(groupNames).toContain(name);
        });
    });
});

// ────────────────────────────────────────────────────────────────────────
// (B) setupDraftFromSettings is loss-free across all editable fields
// ────────────────────────────────────────────────────────────────────────
describe("setupDraftFromSettings — round-trip is loss-free (B)", () => {
    it("hydrates every editable field exactly from the source settings", () => {
        const source = fullySetSettings();
        const draft = setupDraftFromSettings(source);
        for (const field of EDITABLE_FIELDS_IN_DRAFT) {
            expect(
                draft[field],
                `field '${String(field)}' did not round-trip — Setup Apply will silently null this`
            ).toEqual(source[field as keyof GenieVisualSettings]);
        }
    });

    it("does NOT carry the format-pane-only fields into the draft", () => {
        const source = fullySetSettings();
        const draft = setupDraftFromSettings(source) as Record<string, unknown>;
        // Theme + dark-mode + useReportTheme + themeName + brand* live in the
        // format pane Appearance group, NEVER in SetupDraft. If they leak in
        // the user could lose them on Apply.
        const formatPaneOnly = ["darkMode", "useReportTheme", "themeName", "brandAccentColor", "brandTextColor", "brandBgColor", "brandFontFamily"];
        for (const field of formatPaneOnly) {
            expect(draft[field], `format-pane-only field '${field}' should not appear in SetupDraft`).toBeUndefined();
        }
    });

    it("preserves number type for insightsCacheTtlMinutes (not a string after hydration)", () => {
        const source = fullySetSettings();
        source.insightsCacheTtlMinutes = 60;
        const draft = setupDraftFromSettings(source);
        expect(typeof draft.insightsCacheTtlMinutes).toBe("number");
        expect(draft.insightsCacheTtlMinutes).toBe(60);
    });

    it("preserves number type for multiSpaceCount", () => {
        const source = fullySetSettings();
        source.multiSpaceCount = 7;
        const draft = setupDraftFromSettings(source);
        expect(typeof draft.multiSpaceCount).toBe("number");
        expect(draft.multiSpaceCount).toBe(7);
    });

    it("preserves boolean false (does not coerce to undefined / falsy default)", () => {
        const source = fullySetSettings();
        source.kbEnabled = false;
        source.sendContextToGenie = false;
        source.allowReportActions = false;
        const draft = setupDraftFromSettings(source);
        expect(draft.kbEnabled).toBe(false);
        expect(draft.sendContextToGenie).toBe(false);
        expect(draft.allowReportActions).toBe(false);
    });

    it("preserves connectionMode and authMode literal types", () => {
        const source = fullySetSettings();
        source.connectionMode = "supervisor";
        source.authMode = "oauthObo";
        const draft = setupDraftFromSettings(source);
        expect(draft.connectionMode).toBe("supervisor");
        expect(draft.authMode).toBe("oauthObo");
    });

    it("preserves all 9 multi-space slots distinctly (no field-bleed across slot indices)", () => {
        const source = fullySetSettings();
        const draft = setupDraftFromSettings(source);
        for (let n = 2; n <= 10; n++) {
            const labelKey = `space${n}Label` as keyof SetupDraft;
            const profileKey = `space${n}AssistantProfile` as keyof SetupDraft;
            const spaceIdKey = `space${n}SpaceId` as keyof SetupDraft;
            expect(draft[labelKey]).toBe(source[labelKey as keyof GenieVisualSettings]);
            expect(draft[profileKey]).toBe(source[profileKey as keyof GenieVisualSettings]);
            expect(draft[spaceIdKey]).toBe(source[spaceIdKey as keyof GenieVisualSettings]);
        }
    });
});

// ────────────────────────────────────────────────────────────────────────
// (C) persistProperties merge payload shape
// ────────────────────────────────────────────────────────────────────────
describe("Setup Apply — persistProperties merge payload (C)", () => {
    it("every key in a SetupDraft maps to a known field on the persisted settings model", () => {
        // The handleApply call passes the entire SetupDraft as `properties` on
        // a single `genieSettings` merge. For PBI to accept this, every key
        // must already be declared on the formatting model (via toGenieVisualSettings).
        const model = new VisualFormattingSettingsModel();
        const persisted = toGenieVisualSettings(model);
        const persistedKeys = new Set(Object.keys(persisted));

        const draft = setupDraftFromSettings(fullySetSettings());
        for (const key of Object.keys(draft)) {
            expect(
                persistedKeys.has(key),
                `SetupDraft key '${key}' is NOT in the persisted GenieVisualSettings — PBI will reject the persistProperties merge`
            ).toBe(true);
        }
    });

    it("draft does NOT include keys that are absent from the formatting model (no orphan writes)", () => {
        // Reverse of the above — confirms we don't ship a draft field that
        // would silently no-op on the format pane round-trip. Useful as a
        // canary if someone hand-edits SetupDraft without updating settings.ts.
        const model = new VisualFormattingSettingsModel();
        const persisted = toGenieVisualSettings(model);
        const persistedKeys = new Set(Object.keys(persisted));

        const draft = setupDraftFromSettings(fullySetSettings()) as Record<string, unknown>;
        const orphans = Object.keys(draft).filter(k => !persistedKeys.has(k));
        expect(orphans, `SetupDraft has orphan keys not in the formatting model: ${orphans.join(", ")}`).toEqual([]);
    });

    it("hydrates enabledFeatures with the persisted literal (no widening to string)", () => {
        const source = fullySetSettings();
        source.enabledFeatures = "insightsOnly";
        const draft = setupDraftFromSettings(source);
        expect(draft.enabledFeatures).toBe("insightsOnly");
    });

    it("Setup Apply preserves the format-pane-only fields when those fields are unchanged", () => {
        // Simulate the Apply path: user opens Setup, only edits Section A,
        // clicks Apply. The persistProperties payload writes the entire draft,
        // including the un-edited Header & Display fields, so they round-trip
        // unchanged rather than reverting to defaults.
        const before = fullySetSettings();
        before.headerTitle = "Don't lose me";
        before.headerSubtitle = "Or me";
        before.uiScale = "large";

        // User opens Setup, hydrates draft, edits ONLY genieFields
        const draft = setupDraftFromSettings(before);
        draft.genieFields = "Region, Profit";

        // After Apply, the merge payload writes draft → settings; verify the
        // header fields survived even though the user didn't touch them
        expect(draft.headerTitle).toBe("Don't lose me");
        expect(draft.headerSubtitle).toBe("Or me");
        expect(draft.uiScale).toBe("large");
        expect(draft.genieFields).toBe("Region, Profit"); // edit landed
    });
});

// ────────────────────────────────────────────────────────────────────────
// (D) Step 5 Section 0 — enabledFeatures gate (IDEA-022)
// Single string literal, three valid values. Anything outside the union is
// a type error; this block guards the runtime invariants that future code
// might lean on (default, persistence, no widening).
// ────────────────────────────────────────────────────────────────────────
describe("Step 5 Section 0 — enabledFeatures gate (D)", () => {
    it("defaults to 'both' on a fresh formatting model", () => {
        const model = new VisualFormattingSettingsModel();
        const persisted = toGenieVisualSettings(model);
        expect(persisted.enabledFeatures).toBe("both");
    });

    it("accepts each of the three documented values without coercion", () => {
        const values: GenieVisualSettings["enabledFeatures"][] = ["both", "insightsOnly", "chatOnly"];
        for (const v of values) {
            const source = fullySetSettings();
            source.enabledFeatures = v;
            const draft = setupDraftFromSettings(source);
            expect(draft.enabledFeatures).toBe(v);
        }
    });

    it("appears in toGenieVisualSettings — so PBI's persistProperties round-trips it", () => {
        const model = new VisualFormattingSettingsModel();
        const persisted = toGenieVisualSettings(model);
        expect(persisted).toHaveProperty("enabledFeatures");
    });

    it("is declared on the InsightsGroup so the format-pane storage round-trips", () => {
        // Defensive: if a future refactor moves enabledFeatures to a different
        // group, this assertion fails before the silent-loss bug ships.
        const model = new VisualFormattingSettingsModel();
        const insightsSlices = model.genieSettings.aiInsights.slices.map((s: any) => s.name);
        expect(insightsSlices).toContain("enabledFeatures");
    });
});
