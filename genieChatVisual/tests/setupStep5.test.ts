/**
 * setupStep5.test.ts
 *
 * Validates the contract that powers the extracted Step 5 module:
 *
 *  A) STEP5_FIELDS metadata table — the single source of truth for every
 *     editable field. Each entry must reference a real key on SetupDraft;
 *     no orphans, no missing fields, no duplicate names.
 *
 *  B) isFieldCustomised + countCustomised — predictable, deterministic
 *     given a draft. Drives the customised/defaults section badge.
 *
 *  C) Section coverage — every editable SetupDraft field is reachable
 *     through the metadata table OR is one of the format-pane-only
 *     fields the Setup tab carries silently (header / display).
 *
 * The behavioural parity of the rendered <SetupStep5> JSX is covered by
 * the existing setupDraft contract suite (round-trip, persist payload).
 */

import { describe, it, expect } from "vitest";
import { STEP5_FIELDS, isFieldCustomised, countCustomised, FieldMeta, Step5Section } from "../src/setupStep5";
import { setupDraftFromSettings, SetupDraft } from "../src/setupDraft";
import { VisualFormattingSettingsModel, toGenieVisualSettings } from "../src/settings";

// Format-pane-only fields that intentionally don't appear in STEP5_FIELDS:
// they live in the format pane (Header & Layout, Appearance) per the
// CLAUDE.md tripwire. The Setup tab carries them silently in SetupDraft
// so Apply doesn't null them out.
const FORMAT_PANE_ONLY: (keyof SetupDraft)[] = [
    "headerTitle", "headerSubtitle", "uiScale", "compactMode", "showSetupAccess",
];

// Connection fields owned by Steps 1–3 (transport / backend / details / validate)
// and not by Step 5 — they're not redundant in the metadata table.
const STEP1_3_FIELDS: (keyof SetupDraft)[] = [
    "connectionMode", "apiBaseUrl", "assistantProfile", "host", "spaceId",
    "warehouseId", "token", "proxyKey",
];

describe("Step 5 metadata table — STEP5_FIELDS (A)", () => {
    it("contains at least one entry per documented section (0, A, B, C, D, E, F, G)", () => {
        const sections = new Set<Step5Section>(STEP5_FIELDS.map(f => f.section));
        ["0", "A", "B", "C", "D", "E", "F", "G"].forEach(s => {
            expect(sections.has(s as Step5Section), `section ${s} has no fields`).toBe(true);
        });
    });

    it("has no duplicate field names — each key on SetupDraft maps to exactly one entry", () => {
        const names = STEP5_FIELDS.map(f => f.name);
        const set = new Set(names);
        expect(set.size, `duplicate field metadata: ${names.length - set.size} dupes`).toBe(names.length);
    });

    it("every entry's name is a real key on SetupDraft (no orphans)", () => {
        const model = new VisualFormattingSettingsModel();
        const persisted = toGenieVisualSettings(model);
        const persistedKeys = new Set(Object.keys(persisted));
        for (const f of STEP5_FIELDS) {
            expect(
                persistedKeys.has(String(f.name)),
                `STEP5_FIELDS entry '${String(f.name)}' is not a real persisted key`,
            ).toBe(true);
        }
    });

    it("every entry has a non-empty label and hint", () => {
        for (const f of STEP5_FIELDS) {
            expect(f.label, `field ${String(f.name)} has empty label`).not.toBe("");
            expect(f.hint, `field ${String(f.name)} has empty hint`).not.toBe("");
        }
    });

    it("Section D contains the master + count + 5 fields per slot for slots 2..10 (47 total)", () => {
        // Master toggle (multiSpaceEnabled), count picker (multiSpaceCount),
        // plus 9 slots × 5 fields = 45. Total 47.
        const sectionD = STEP5_FIELDS.filter(f => f.section === "D");
        expect(sectionD.length).toBe(47);
        for (let n = 2; n <= 10; n++) {
            const slot = sectionD.filter(f => String(f.name).startsWith(`space${n}`));
            expect(slot.length, `slot ${n} should have 5 fields`).toBe(5);
        }
    });

    it("Section 0 has exactly one field — enabledFeatures", () => {
        const section0 = STEP5_FIELDS.filter(f => f.section === "0");
        expect(section0.length).toBe(1);
        expect(section0[0].name).toBe("enabledFeatures");
        expect(section0[0].defaultValue).toBe("both");
    });
});

describe("isFieldCustomised + countCustomised (B)", () => {
    const draft = setupDraftFromSettings(toGenieVisualSettings(new VisualFormattingSettingsModel()));

    it("returns false for every field on a fresh defaults draft", () => {
        // A fresh model + draft pair should match every field's default — so
        // no section is "customised" before the user touches anything.
        for (const f of STEP5_FIELDS) {
            expect(
                isFieldCustomised(f, draft),
                `field ${String(f.name)} reports customised on a fresh draft (default mismatch)`,
            ).toBe(false);
        }
    });

    it("flips true once the draft value diverges from the default", () => {
        const customised: SetupDraft = { ...draft, kbEnabled: false };
        const meta = STEP5_FIELDS.find(f => f.name === "kbEnabled")!;
        expect(isFieldCustomised(meta, customised)).toBe(true);
    });

    it("countCustomised tallies only the section's own divergent fields", () => {
        const customised: SetupDraft = { ...draft, genieFields: "Region, Sales", kbEnabled: false };
        expect(countCustomised("A", customised)).toBe(1); // genieFields
        expect(countCustomised("B", customised)).toBe(1); // kbEnabled
        expect(countCustomised("C", customised)).toBe(0);
        expect(countCustomised("D", customised)).toBe(0);
    });
});

describe("Section coverage — every editable SetupDraft key is reachable (C)", () => {
    it("every SetupDraft key is either in STEP5_FIELDS, in Steps 1-3, or in the format-pane-carry-list", () => {
        const tableNames = new Set(STEP5_FIELDS.map(f => String(f.name)));
        const formatPane = new Set(FORMAT_PANE_ONLY.map(s => String(s)));
        const step13 = new Set(STEP1_3_FIELDS.map(s => String(s)));
        const draft = setupDraftFromSettings(toGenieVisualSettings(new VisualFormattingSettingsModel()));
        const draftKeys = Object.keys(draft);

        const orphans = draftKeys.filter(k => !tableNames.has(k) && !formatPane.has(k) && !step13.has(k));
        expect(orphans, `Setup keys with no metadata + not format-pane carry: ${orphans.join(", ")}`).toEqual([]);
    });

    it("no metadata entry references a format-pane-only field", () => {
        // Header / display fields belong to the format pane. If they leak into
        // STEP5_FIELDS the search/diff/preset machinery would surface them.
        const formatPane = new Set(FORMAT_PANE_ONLY.map(s => String(s)));
        const leaked = STEP5_FIELDS.filter(f => formatPane.has(String(f.name)));
        expect(leaked.map(f => f.name), "format-pane fields appearing in STEP5_FIELDS").toEqual([]);
    });
});

describe("FieldMeta scope/noOp typing (D)", () => {
    it("only Section E supervisor fields declare a scope of ['supervisor']", () => {
        // Helps catch cases where a future copy-paste lands a scope on the
        // wrong field — the supervisor scope is intentionally narrow.
        const supervisorScoped = STEP5_FIELDS.filter(f => f.scope?.includes("supervisor") && f.scope.length === 1);
        for (const f of supervisorScoped) {
            expect(f.section, `field ${String(f.name)} has supervisor-only scope but isn't in Section E`).toBe("E");
        }
    });

    it("Section F dev toggles declare relevant noOp modes (showSql + showTrace)", () => {
        const showSql = STEP5_FIELDS.find(f => f.name === "showSql");
        const showTrace = STEP5_FIELDS.find(f => f.name === "showTrace");
        expect(showSql?.noOp).toEqual(["azure-openai", "bedrock"]);
        expect(showTrace?.noOp).toEqual(["direct"]);
    });
});

describe("Preview functions (E)", () => {
    const baseDraft: SetupDraft = setupDraftFromSettings(toGenieVisualSettings(new VisualFormattingSettingsModel()));

    it("enabledFeatures preview reflects each of the three values", () => {
        const meta = STEP5_FIELDS.find(f => f.name === "enabledFeatures")!;
        expect(meta.preview!({ ...baseDraft, enabledFeatures: "both" })).toContain("AI Insights + Chat");
        expect(meta.preview!({ ...baseDraft, enabledFeatures: "insightsOnly" })).toBe("AI Insights only");
        expect(meta.preview!({ ...baseDraft, enabledFeatures: "chatOnly" })).toBe("Chat only");
    });

    it("genieFields preview counts comma- or newline-separated entries", () => {
        const meta = STEP5_FIELDS.find(f => f.name === "genieFields")!;
        expect(meta.preview!({ ...baseDraft, genieFields: "" })).toBeNull();
        expect(meta.preview!({ ...baseDraft, genieFields: "Region, Sales, Profit" })).toBe("3 fields listed");
        expect(meta.preview!({ ...baseDraft, genieFields: "Region\nSales" })).toBe("2 fields listed");
    });

    it("insightsCacheTtlMinutes preview formats the cache state", () => {
        const meta = STEP5_FIELDS.find(f => f.name === "insightsCacheTtlMinutes")!;
        expect(meta.preview!({ ...baseDraft, insightsCacheTtlMinutes: 0 })).toBe("Caching disabled");
        expect(meta.preview!({ ...baseDraft, insightsCacheTtlMinutes: 30 })).toBe("Cached for 30m");
    });

    it("multiSpaceCount preview shows total counting the primary", () => {
        const meta = STEP5_FIELDS.find(f => f.name === "multiSpaceCount")!;
        expect(meta.preview!({ ...baseDraft, multiSpaceEnabled: false, multiSpaceCount: 5 })).toBe("Disabled — single space");
        expect(meta.preview!({ ...baseDraft, multiSpaceEnabled: true, multiSpaceCount: 5 })).toBe("5 additional (6 total)");
    });
});
