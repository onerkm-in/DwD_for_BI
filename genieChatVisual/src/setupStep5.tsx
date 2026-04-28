/**
 * setupStep5.tsx
 *
 * Step 5 ("Advanced configuration") of the in-visual Setup tab — extracted
 * from visual.tsx to keep the main React tree manageable as Section G
 * (Genie space sync) and the Guided wizard land in later commits.
 *
 * This module exports:
 *   - <SetupStep5> — the Advanced form root; renders Section 0 (feature
 *     gate) followed by Sections A–F as collapsible <details>.
 *   - Shared primitives <FieldRow>, <FieldHelp>, <FieldPreview>,
 *     <SectionStatus>, <SectionIntro>, <SectionToolbar> — used minimally
 *     in 48.1 (scaffolding) and adopted per-section in 48.2–48.5.
 *   - STEP5_FIELDS — a single source-of-truth metadata table over every
 *     editable field. Powers the step-level search, diff modal, presets,
 *     validation engine, and (later) Section G's space-sync diff.
 *
 * Behaviour parity with the previous inline markup is the bar for 48.1 —
 * every render output should be byte-identical so the existing 100-case
 * setupDraft contract suite stays green without changes.
 */

import * as React from "react";
import { ReactNode } from "react";
import { ConnectionMode } from "./settings";
import { SetupDraft } from "./setupDraft";

// ────────────────────────────────────────────────────────────────────────
// Public types
// ────────────────────────────────────────────────────────────────────────

export type Step5Section = "0" | "A" | "B" | "C" | "D" | "E" | "F";

/**
 * Metadata entry for a single editable field. The metadata table powers
 * search, diff vs default, preset application, and validation. Sections
 * still render bespoke markup in 48.1; the table is data-only.
 */
export type FieldMeta = {
    name: keyof SetupDraft;
    section: Step5Section;
    label: string;
    /** One-line description shown under the label. */
    hint: string;
    /** Optional second-line example or default-blank cue (rendered monospace). */
    example?: string;
    /** Connection modes where this field is honoured (empty = all). */
    scope?: ConnectionMode[];
    /** Connection modes where the field has no effect (informational chip). */
    noOp?: ConnectionMode[];
    /** Default value used to detect "customised vs defaults" for status badges. */
    defaultValue: string | number | boolean;
    /** Optional richer body for the (i) popover; falls back to hint. */
    helpBody?: ReactNode;
    /** Live preview chip computed from the current draft. Returns null to hide. */
    preview?: (draft: SetupDraft) => string | null;
};

// ────────────────────────────────────────────────────────────────────────
// STEP5_FIELDS — single source of truth for every editable field across
// Sections 0 + A through F. Multi-space slot fields (5 fields × 9 slots)
// are emitted programmatically because they share the exact same shape.
// ────────────────────────────────────────────────────────────────────────

const SECTION_0: FieldMeta[] = [
    {
        name: "enabledFeatures", section: "0",
        label: "Enabled features",
        hint: "Which user-facing tabs the visual exposes. Both is the default and matches existing behaviour.",
        example: "both | insightsOnly | chatOnly",
        defaultValue: "both",
        preview: d => d.enabledFeatures === "both" ? "AI Insights + Chat (tab strip visible)"
                  : d.enabledFeatures === "insightsOnly" ? "AI Insights only"
                  : "Chat only",
    },
];

const SECTION_A: FieldMeta[] = [
    {
        name: "genieFields", section: "A",
        label: "Genie Space Fields",
        hint: "Comma- or line-separated field names from your Genie metric view. Visual checks PBI bindings against this list.",
        example: "Country, Region, Sales, Profit, Quantity",
        defaultValue: "",
        preview: d => {
            const lines = (d.genieFields || "").split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
            return lines.length === 0 ? null : `${lines.length} field${lines.length === 1 ? "" : "s"} listed`;
        },
    },
    {
        name: "domainGuidance", section: "A",
        label: "Domain-specific instructions",
        hint: "Business rules, KPI definitions, and query hints sent to Genie on the first turn of each session. Cap ~8 000 chars.",
        example: "## Business Rules · ## Formatting Standards",
        defaultValue: "",
        preview: d => {
            const txt = d.domainGuidance || "";
            if (!txt) return null;
            const chars = txt.length;
            const lines = txt.split("\n").length;
            return `${chars.toLocaleString()} chars · ${lines} line${lines === 1 ? "" : "s"}`;
        },
    },
    {
        name: "sendContextToGenie", section: "A",
        label: "Send report context to Genie",
        hint: "ON: Power BI dimensions, measures, and active filters are included in every prompt. OFF: only typed question + your instructions.",
        defaultValue: true,
    },
    {
        name: "insightsPrompt", section: "A",
        label: "Custom AI Insights prompt",
        hint: "Override the auto-generated prompt for the AI Insights tab. Leave blank for the default 5-stage descriptive summary.",
        example: "e.g. Summarise key KPIs, highlight trends, flag risks.",
        defaultValue: "",
        preview: d => (d.insightsPrompt || "").trim() ? "Custom prompt active" : "Using default 5-stage prompt",
    },
    {
        name: "insightsCacheTtlMinutes", section: "A",
        label: "AI Insights cache TTL",
        hint: "How long a generated Insights run is cached so PBI page-switches don't re-trigger the 5-stage pipeline.",
        example: "30 minutes (default) · 0 = always re-run",
        defaultValue: 30,
        preview: d => d.insightsCacheTtlMinutes === 0
            ? "Caching disabled"
            : `Cached for ${d.insightsCacheTtlMinutes}m`,
    },
    {
        name: "refreshInsights", section: "A",
        label: "Manual refresh trigger",
        hint: "Flip ON ↔ OFF after changing any setting to re-run AI Insights immediately.",
        defaultValue: false,
    },
];

const SECTION_B: FieldMeta[] = [
    {
        name: "kbEnabled", section: "B",
        label: "Enable analytics intelligence",
        hint: "Master toggle. Injects analytics best-practice rules into every Genie prompt.",
        defaultValue: true,
    },
    { name: "kbChartRules",     section: "B", label: "Chart selection rules",   hint: "Inject chart-type decision rules. Requires master toggle ON.",       defaultValue: true },
    { name: "kbStatRules",      section: "B", label: "Statistical standards",   hint: "Inject statistical best practices. Requires master toggle ON.",      defaultValue: true },
    { name: "kbReportingRules", section: "B", label: "Reporting & storytelling", hint: "Inject reporting principles (BLUF, KPI context). Requires master ON.", defaultValue: true },
];

const SECTION_C: FieldMeta[] = [
    {
        name: "authMode", section: "C",
        label: "Authentication model",
        hint: "Shared PAT (default): one identity for all viewers. OAuth OBO: per-viewer identity, requires proxy v2.",
        example: "sharedPat | oauthObo",
        defaultValue: "sharedPat",
    },
    {
        name: "ucRowFiltersEnforced", section: "C",
        label: "Unity Catalog row filters active",
        hint: "Declare ROW FILTER functions are applied. Updates the header badge — does not enforce on its own.",
        defaultValue: false,
    },
    {
        name: "ucColumnMasksEnforced", section: "C",
        label: "Unity Catalog column masks active",
        hint: "Declare column masks redact restricted columns. Same caveat — declaration, not enforcement.",
        defaultValue: false,
    },
];

// Multi-space slot generator. Emits 5 entries per slot 2..10 (9 slots × 5 = 45).
// The metadata is identical shape across slots, so emitting programmatically
// keeps the table compact and the validation invariant tight.
function buildMultiSpaceSlots(): FieldMeta[] {
    const out: FieldMeta[] = [];
    for (let n = 2; n <= 10; n++) {
        out.push({
            name: `space${n}Label` as keyof SetupDraft, section: "D",
            label: `Space ${n} · Label`,
            hint: "Short tab name. Leave blank to disable this slot at runtime.",
            example: n === 2 ? "e.g. Customer" : n === 3 ? "e.g. HSE" : n === 4 ? "e.g. Operations" : `e.g. Space ${n}`,
            defaultValue: "",
        });
        out.push({
            name: `space${n}AssistantProfile` as keyof SetupDraft, section: "D",
            label: `Space ${n} · Proxy profile`,
            hint: "Profile name from the proxy's config.json. Leave blank to use the default profile.",
            example: "default",
            defaultValue: "",
        });
        out.push({
            name: `space${n}SpaceId` as keyof SetupDraft, section: "D",
            label: `Space ${n} · Genie Space ID`,
            hint: "Required for Direct/Gateway transports. In Proxy mode the profile resolves this server-side.",
            example: "01f1••••••••••••••••••••••••••••",
            defaultValue: "",
        });
        out.push({
            name: `space${n}Host` as keyof SetupDraft, section: "D",
            label: `Space ${n} · Workspace URL`,
            hint: "Override only for cross-workspace setups. Leave blank to share the primary host.",
            example: "(inherits primary)",
            defaultValue: "",
        });
        out.push({
            name: `space${n}Token` as keyof SetupDraft, section: "D",
            label: `Space ${n} · Access token`,
            hint: "Direct mode only. Leave blank to share the primary PAT.",
            example: "(inherits primary)",
            defaultValue: "",
        });
    }
    return out;
}

const SECTION_D: FieldMeta[] = [
    {
        name: "multiSpaceEnabled", section: "D",
        label: "Enable multiple spaces",
        hint: "When ON, a space selector tab strip appears in the visual header. Each space has its own conversation history.",
        defaultValue: false,
    },
    {
        name: "multiSpaceCount", section: "D",
        label: "Additional space count",
        hint: "How many additional spaces to reveal below — primary is always present. Slots above this count are ignored at runtime.",
        example: "1–9 additional",
        defaultValue: 3,
        preview: d => d.multiSpaceEnabled
            ? `${d.multiSpaceCount} additional (${d.multiSpaceCount + 1} total)`
            : "Disabled — single space",
    },
    ...buildMultiSpaceSlots(),
];

const SECTION_E: FieldMeta[] = [
    {
        name: "supervisorEndpoint", section: "E",
        label: "Supervisor agent endpoint",
        hint: "Databricks Mosaic AI serving endpoint URL that orchestrates multi-space queries.",
        example: "https://dbc-xxx.cloud.databricks.com/serving-endpoints/dwd-supervisor/invocations",
        scope: ["supervisor"],
        defaultValue: "",
    },
    {
        name: "supervisorAgentName", section: "E",
        label: "Supervisor display name",
        hint: "Name shown in the visual header and progress text. Defaults to 'Supervisor' when blank.",
        example: "Supervisor",
        defaultValue: "",
    },
    {
        name: "supervisorSynthesisProfile", section: "E",
        label: "Synthesis profile / space ID",
        hint: "For the proxy-side local supervisor. Profile or Genie space ID that performs the synthesis call.",
        example: "space1 (default)",
        defaultValue: "",
    },
    {
        name: "supervisorAutoFusion", section: "E",
        label: "Auto-fuse synchronised answers",
        hint: "Trigger '⚡ Fuse answers' automatically when 2+ spaces have responded. Off = manual click.",
        defaultValue: false,
    },
    {
        name: "supervisorSynthesisPrompt", section: "E",
        label: "Synthesis / fusion system prompt",
        hint: "Instructions guiding the supervisor when synthesising multiple space answers.",
        example: "Leave blank to use the bundled default prompt.",
        defaultValue: "",
    },
];

const SECTION_F: FieldMeta[] = [
    { name: "devMode",            section: "F", label: "Developer mode",                       hint: "Shows the on-canvas diagnostics panel. Turn OFF before publishing.",               defaultValue: false },
    { name: "showSql",            section: "F", label: "Show generated SQL",                   hint: "Display the SQL Genie generated. No effect for Azure OpenAI / Bedrock modes.",     noOp: ["azure-openai", "bedrock"], defaultValue: false },
    { name: "showTrace",          section: "F", label: "Show routing trace",                   hint: "Surface proxy routing details. Only meaningful in Proxy mode — ignored in Direct.", noOp: ["direct"], defaultValue: false },
    { name: "showGuidedFilters",  section: "F", label: "Show guided filter bar",               hint: "Filter selector below the chat area. Intended for authoring + testing.",            defaultValue: false },
    { name: "allowReportActions", section: "F", label: "Allow visual to apply report filters", hint: "When ON, guided filters can push to the surrounding PBI page.",                     defaultValue: true  },
];

export const STEP5_FIELDS: FieldMeta[] = [
    ...SECTION_0,
    ...SECTION_A,
    ...SECTION_B,
    ...SECTION_C,
    ...SECTION_D,
    ...SECTION_E,
    ...SECTION_F,
];

/**
 * Returns true if the draft value differs from the documented default.
 * Used by <SectionStatus> to surface customised-vs-defaults at a glance.
 */
export function isFieldCustomised(field: FieldMeta, draft: SetupDraft): boolean {
    const v = draft[field.name];
    return v !== field.defaultValue;
}

/**
 * Returns the count of customised fields in a section. Drives the dot
 * colour on the section summary badge: 0 → defaults, ≥1 → customised.
 */
export function countCustomised(section: Step5Section, draft: SetupDraft): number {
    return STEP5_FIELDS.filter(f => f.section === section && isFieldCustomised(f, draft)).length;
}

// ────────────────────────────────────────────────────────────────────────
// Shared primitives
//
// Scaffolding only in 48.1 — exported so 48.2 onwards can adopt them
// per-section without churn. Behaviour parity is the bar: nothing here
// changes how Sections A–F render today.
// ────────────────────────────────────────────────────────────────────────

/**
 * Status dot inside a section's <summary>. Four states:
 *   defaults     · ○ grey  — no field touched
 *   customised   · ● blue  — at least one field non-default
 *   incomplete   · ⚠ amber — toggle on, dependent fields blank
 *   error        · ✗ red   — validate failed
 */
export function SectionStatus(props: { state: "defaults" | "customised" | "incomplete" | "error"; label?: string }) {
    const { state, label } = props;
    const defaultLabel =
        state === "defaults" ? "defaults" :
        state === "customised" ? "customised" :
        state === "incomplete" ? "needs attention" : "error";
    return (
        <span className={`gn-setup-section-status gn-setup-section-status--${state}`}>
            <span className="gn-setup-section-status-dot" aria-hidden="true" />
            {label ?? defaultLabel}
        </span>
    );
}

/**
 * One-paragraph callout under each section summary. Explains *why* the
 * section exists and *who* edits it, so the radio + toggles aren't
 * floating without grounding.
 */
export function SectionIntro(props: { children: ReactNode; audience?: string }) {
    return (
        <div className="gn-setup-section-intro">
            <p>{props.children}</p>
            {props.audience && <p className="gn-setup-section-intro-audience"><strong>Edited by:</strong> {props.audience}</p>}
        </div>
    );
}

/**
 * Right-aligned button row at the top of a section body. Hosts Validate,
 * Copy as JSON, Paste, Reset, Apply preset. 48.1 ships the shell only;
 * the wired buttons land in 48.6–48.7.
 */
export function SectionToolbar(props: { children: ReactNode }) {
    return <div className="gn-setup-section-toolbar">{props.children}</div>;
}

/**
 * (i) icon button + popover card. Click-to-pin, hover-to-peek, ESC closes.
 * The popover is anchored to the field row; a CSS-only fallback keeps it
 * usable for keyboard / focus-only navigation.
 */
export function FieldHelp(props: { fieldName: string; body: ReactNode }) {
    const [pinned, setPinned] = React.useState(false);
    const onKey = React.useCallback((e: React.KeyboardEvent) => {
        if (e.key === "Escape") setPinned(false);
    }, []);
    return (
        <span className="gn-setup-field-help-anchor" onKeyDown={onKey}>
            <button
                type="button"
                className="gn-setup-field-info"
                aria-label={`Help for ${props.fieldName}`}
                aria-expanded={pinned}
                onClick={() => setPinned(p => !p)}
            >
                <span aria-hidden="true">i</span>
            </button>
            {pinned && (
                <div className="gn-setup-field-help gn-setup-field-help-pinned" role="dialog" aria-label={`${props.fieldName} help`}>
                    <button type="button" className="gn-setup-field-help-close" onClick={() => setPinned(false)} aria-label="Close help">×</button>
                    <div className="gn-setup-field-help-body">{props.body}</div>
                </div>
            )}
        </span>
    );
}

/**
 * Right-aligned chip showing a derived value from the current draft.
 * Hidden when the preview function returns null.
 */
export function FieldPreview(props: { children: ReactNode | null }) {
    if (props.children == null || props.children === "") return null;
    return <span className="gn-setup-field-preview">{props.children}</span>;
}

/**
 * Generic field row layout. Wraps label + (i) help + hint + example +
 * preview chip + the input. Two kinds:
 *
 *   kind="field" (default) — label on its own row, input below.
 *     Use for text / textarea / select.
 *
 *   kind="toggle" — checkbox inline with the label text, full row
 *     looks like: [☐] Label  (i)  preview-chip
 *     Use for boolean toggles. Pass the <input type="checkbox" /> as
 *     `children` and the label text as `label`.
 *
 * The native browser tooltip (`title=`) is set from `hint` on every
 * row so keyboard / focus-only users get the same content the (i)
 * popover shows on click.
 */
export function FieldRow(props: {
    name: string;
    label: ReactNode;
    optional?: boolean;
    hint?: ReactNode;
    example?: string;
    helpBody?: ReactNode;
    preview?: ReactNode;
    kind?: "field" | "toggle";
    children: ReactNode;
}) {
    const kind = props.kind ?? "field";
    const titleHint = typeof props.hint === "string" ? props.hint : undefined;

    if (kind === "toggle") {
        return (
            <div className="gn-setup-field gn-setup-field--toggle gn-setup-field-row" title={titleHint}>
                <label className="gn-setup-field-toggle-label">
                    {props.children}
                    <span>{props.label}</span>
                </label>
                <div className="gn-setup-field-toggle-aux">
                    {props.helpBody && <FieldHelp fieldName={String(props.name)} body={props.helpBody} />}
                    {props.preview && <FieldPreview>{props.preview}</FieldPreview>}
                </div>
                {props.hint && <span className="gn-setup-field-hint">{props.hint}</span>}
                {props.example && <span className="gn-setup-field-hint-example"><code>{props.example}</code></span>}
            </div>
        );
    }

    return (
        <div className="gn-setup-field gn-setup-field-row" title={titleHint}>
            <div className="gn-setup-field-label-row">
                <label className="gn-setup-field-label">
                    {props.label}
                    {props.optional && <span className="gn-setup-field-optional"> (optional)</span>}
                </label>
                {props.helpBody && <FieldHelp fieldName={String(props.name)} body={props.helpBody} />}
                {props.preview && <FieldPreview>{props.preview}</FieldPreview>}
            </div>
            {props.children}
            {props.hint && <span className="gn-setup-field-hint">{props.hint}</span>}
            {props.example && <span className="gn-setup-field-hint-example"><code>{props.example}</code></span>}
        </div>
    );
}

// ────────────────────────────────────────────────────────────────────────
// SetupStep5 — the Advanced form root.
//
// 48.1 ships behaviour parity with the previous inline markup. The Section 0
// radio gate, Sections A–F as <details>, and the footnote callout all
// render exactly as before. Per-section migration to <FieldRow> + popovers
// + previews + status badges happens in 48.2 (Section A) → 48.5 (Sections
// E + F).
// ────────────────────────────────────────────────────────────────────────

export interface SetupStep5Props {
    draft: SetupDraft;
    setField: (name: keyof SetupDraft, value: string) => void;
    setBool: (name: keyof SetupDraft, value: boolean) => void;
    setNum: (name: keyof SetupDraft, value: number) => void;
}

export function SetupStep5(props: SetupStep5Props) {
    const { draft, setField, setBool, setNum } = props;

    return (
        <section className="gn-setup-step gn-setup-step--advanced">
            <header className="gn-setup-step-header">
                <span className="gn-setup-step-number">5</span>
                <div>
                    <h4>Advanced configuration</h4>
                    <p>Operational settings the visual uses at runtime — AI behaviour, knowledge base, security, multi-space, supervisor, and developer toggles. Optional in basic deployments; required when the bundled PBIP demo's defaults aren't right for your data.</p>
                </div>
            </header>

            {/* Section 0 — Enabled features (IDEA-022). Pinned at the top of Step 5
                because it gates which tabs the rest of the configuration applies to.
                Radio (not checkbox) — single-choice at the input level so the
                invalid "neither" state is impossible. */}
            <fieldset className="gn-setup-features-gate" role="radiogroup" aria-label="Enabled features">
                <legend>0 · Enabled features <span className="gn-setup-advanced-summary-hint">choose which tabs the visual exposes</span></legend>
                <p className="gn-setup-features-gate-intro">Decide whether viewers see AI Insights, Chat, or both. Picks below shape every other section: chat-only skips AI Insights pipelines entirely, insights-only hides the chat compose bar.</p>
                <div className="gn-setup-features-gate-options">
                    <label className={`gn-setup-features-gate-option${draft.enabledFeatures === "both" ? " gn-setup-features-gate-option--active" : ""}`}>
                        <input
                            type="radio"
                            name="enabledFeatures"
                            value="both"
                            checked={draft.enabledFeatures === "both"}
                            onChange={() => setField("enabledFeatures", "both")}
                        />
                        <span className="gn-setup-features-gate-title">Both — AI Insights + Chat</span>
                        <span className="gn-setup-features-gate-desc">Default. Tab strip visible; viewers can switch between auto analytics and conversational Q&amp;A.</span>
                    </label>
                    <label className={`gn-setup-features-gate-option${draft.enabledFeatures === "insightsOnly" ? " gn-setup-features-gate-option--active" : ""}`}>
                        <input
                            type="radio"
                            name="enabledFeatures"
                            value="insightsOnly"
                            checked={draft.enabledFeatures === "insightsOnly"}
                            onChange={() => setField("enabledFeatures", "insightsOnly")}
                        />
                        <span className="gn-setup-features-gate-title">AI Insights only</span>
                        <span className="gn-setup-features-gate-desc">Auto-generated descriptive analytics on load. No chat tab; no compose bar. Best for executive dashboards.</span>
                    </label>
                    <label className={`gn-setup-features-gate-option${draft.enabledFeatures === "chatOnly" ? " gn-setup-features-gate-option--active" : ""}`}>
                        <input
                            type="radio"
                            name="enabledFeatures"
                            value="chatOnly"
                            checked={draft.enabledFeatures === "chatOnly"}
                            onChange={() => setField("enabledFeatures", "chatOnly")}
                        />
                        <span className="gn-setup-features-gate-title">Chat only</span>
                        <span className="gn-setup-features-gate-desc">Conversational Q&amp;A only. Auto-insights effect is skipped — no Genie calls fire on visual load.</span>
                    </label>
                </div>
                <span className="gn-setup-features-gate-preview" aria-live="polite">
                    Visual will show: <strong>{
                        draft.enabledFeatures === "both" ? "AI Insights + Chat (tab strip visible)" :
                        draft.enabledFeatures === "insightsOnly" ? "AI Insights only" : "Chat only"
                    }</strong>
                </span>
            </fieldset>

            {/* Section A — AI behaviour. Migrated to <FieldRow> in 48.2: rich
                popovers, live preview chips, status badge, intro callout, and
                a section toolbar reserved for Validate / Reset / Copy / Paste.
                Reference implementation; Sections B–F follow this pattern in
                48.3 → 48.5. */}
            {(() => {
                const sectionA_state =
                    countCustomised("A", draft) > 0 ? "customised" : "defaults";
                const findMeta = (n: keyof SetupDraft) =>
                    STEP5_FIELDS.find(f => f.name === n)!;
                const fGenieFields = findMeta("genieFields");
                const fDomainGuidance = findMeta("domainGuidance");
                const fSendContext = findMeta("sendContextToGenie");
                const fInsightsPrompt = findMeta("insightsPrompt");
                const fCacheTtl = findMeta("insightsCacheTtlMinutes");
                const fRefresh = findMeta("refreshInsights");
                return (
                    <details className="gn-setup-advanced-section" open>
                        <summary>
                            A · AI behaviour
                            <SectionStatus state={sectionA_state} />
                            <span className="gn-setup-advanced-summary-hint">domain guidance · AI Insights prompt · column hints · cache TTL</span>
                        </summary>
                        <div className="gn-setup-advanced-body">

                            <SectionIntro audience="Data steward / lead analyst — anyone who knows the report's KPIs, definitions, and join paths.">
                                Teach the AI about your data. Field-name hints catch binding drift; domain instructions
                                shape every Genie answer; the AI Insights prompt steers the auto-analytics view.
                                These are the highest-leverage settings in Step 5 — small edits here often outweigh
                                everything in Sections B–F.
                            </SectionIntro>

                            <SectionToolbar>
                                {/* Buttons wired in 48.7 (Validate, Reset, Copy/Paste). Stubs
                                    rendered as disabled to reserve the visual real estate so
                                    later JSX-only commits don't reflow the layout. */}
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — runs section validation">Validate</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — copies section as JSON">Copy as JSON</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — pastes JSON into section">Paste</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — resets to defaults">Reset</button>
                            </SectionToolbar>

                            <FieldRow
                                name={fGenieFields.name as string}
                                label={fGenieFields.label}
                                optional
                                hint={<>Comma- or line-separated field names from your Genie metric view. The visual checks Power BI bindings against this list and shows an amber badge if they diverge. Leave blank to skip validation.</>}
                                example={fGenieFields.example}
                                preview={fGenieFields.preview?.(draft)}
                                helpBody={
                                    <>
                                        <p><strong>What it does:</strong> declares the canonical field names of your Genie space so the visual can warn when an author binds a Power BI measure that doesn't exist upstream.</p>
                                        <p><strong>Match logic:</strong> case-insensitive; aggregation prefixes like <code>Sum of</code> are stripped. So <code>Sum of Sales</code> matches <code>sales</code>.</p>
                                        <p><strong>Honoured by:</strong> all connection modes that send context to Genie. No effect when <em>Send report context</em> is OFF.</p>
                                        <p><strong>Skip when:</strong> you trust report authors to bind correctly, or your space accepts free-form column names.</p>
                                    </>
                                }
                            >
                                <textarea
                                    rows={3}
                                    value={draft.genieFields}
                                    onChange={e => setField("genieFields", e.target.value)}
                                    placeholder="Country, Region, Sales, Profit, Quantity"
                                />
                            </FieldRow>

                            <FieldRow
                                name={fDomainGuidance.name as string}
                                label={fDomainGuidance.label}
                                optional
                                hint={<>Business rules, KPI definitions, and query hints sent to Genie on the first turn of each session. Supports a <code>## Formatting Standards</code> markdown table.</>}
                                example={fDomainGuidance.example}
                                preview={fDomainGuidance.preview?.(draft)}
                                helpBody={
                                    <>
                                        <p><strong>What it does:</strong> the most important AI-grounding control. The text here is sent verbatim as a system-level instruction on the first turn of every Genie session — anchoring vocabulary, KPI formulas, and "do/don't" rules.</p>
                                        <p><strong>Cap ~8 000 chars</strong> (≈3 pages). Past that, latency rises and earlier rules get ignored. For larger guidance, use the Genie Space's own General Instructions in Databricks — they persist, are filtered per question, and don't cost tokens per turn.</p>
                                        <p><strong>Formatting tip:</strong> Markdown sections like <code>## Business Rules</code> and <code>## Formatting Standards</code> survive the round-trip and influence chart number rendering.</p>
                                        <p><strong>Honoured by:</strong> Genie modes (Direct, Proxy, Supervisor, Gateway). Cloud-AI backends (Azure OpenAI, Bedrock) receive the same text.</p>
                                    </>
                                }
                            >
                                <textarea
                                    rows={8}
                                    value={draft.domainGuidance}
                                    onChange={e => setField("domainGuidance", e.target.value)}
                                    placeholder={"## Business Rules\n- Revenue = Net Sales after returns\n- Use FISCAL_YEAR not CALENDAR_YEAR\n\n## Formatting Standards\n| Range | Format | Example |\n|---|---|---|\n| < 1 000 | #,###.## | 567.89 |\n| ≥ 1 000 | #,### | 12 345 |"}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fSendContext.name as string}
                                label="Send Power BI report context to Genie"
                                kind="toggle"
                                hint={<>ON: dimensions, measures, and active filter values are included in every Genie prompt — enables scope-aware answers. OFF: only the typed question + your Domain Instructions are sent.</>}
                                helpBody={
                                    <>
                                        <p><strong>Privacy lever:</strong> turning this OFF is the fastest way to keep the data inside the report. The visual will still send the typed question and your Domain Instructions, but no field values.</p>
                                        <p><strong>Tradeoff:</strong> OFF disables scope-aware answers — Genie won't know the user filtered to "West region 2025" unless you say so in the question.</p>
                                        <p><strong>PII redaction:</strong> when ON, the visual auto-redacts emails / phone numbers in field values before sending. See <code>contextBuilder.ts</code>.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.sendContextToGenie}
                                    onChange={e => setBool("sendContextToGenie", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fInsightsPrompt.name as string}
                                label={fInsightsPrompt.label}
                                optional
                                hint={<>Override the auto-generated prompt for the AI Insights tab. Leave blank to let the visual build a default descriptive summary from bound fields.</>}
                                example={fInsightsPrompt.example}
                                preview={fInsightsPrompt.preview?.(draft)}
                                helpBody={
                                    <>
                                        <p><strong>What it does:</strong> replaces the default 5-stage descriptive analytics prompt that fires on visual load. Leave blank for the bundled default which auto-builds from bound fields.</p>
                                        <p><strong>Good prompts:</strong> name the analysis you want — "Focus on margin trends by region and recommend actions" — rather than vague asks like "summarise this".</p>
                                        <p><strong>Cache interaction:</strong> custom prompts produce a different cache key from the default. Switching back blanks the cache for this scope.</p>
                                        <p><strong>No effect</strong> in Chat-only mode (Section 0).</p>
                                    </>
                                }
                            >
                                <textarea
                                    rows={4}
                                    value={draft.insightsPrompt}
                                    onChange={e => setField("insightsPrompt", e.target.value)}
                                    placeholder="e.g. Summarise key KPIs, highlight trends, and flag any risks or anomalies."
                                />
                            </FieldRow>

                            <FieldRow
                                name={fCacheTtl.name as string}
                                label={fCacheTtl.label}
                                hint={<>How long a generated Insights run is cached in memory + localStorage so PBI page-switches don't re-trigger the 5-stage pipeline.</>}
                                example={fCacheTtl.example}
                                preview={fCacheTtl.preview?.(draft)}
                                helpBody={
                                    <>
                                        <p><strong>Default 30 min</strong> survives most authoring sessions. Drop to 5 min for fast-moving demos; extend to 2 h for stable executive dashboards.</p>
                                        <p><strong>Disabled (0)</strong> always re-runs the 5-stage pipeline on visual mount — costly. Use only when data changes faster than the cache window.</p>
                                        <p><strong>Cache key</strong> includes connection mode, space, role, KB flags, custom prompt, filter scope. Theme is intentionally excluded.</p>
                                        <p><strong>No effect</strong> in Chat-only mode.</p>
                                    </>
                                }
                            >
                                <select
                                    value={String(draft.insightsCacheTtlMinutes)}
                                    onChange={e => setNum("insightsCacheTtlMinutes", parseInt(e.target.value, 10))}
                                >
                                    <option value="0">Disabled — always re-run</option>
                                    <option value="5">5 minutes</option>
                                    <option value="15">15 minutes</option>
                                    <option value="30">30 minutes  (default)</option>
                                    <option value="60">1 hour</option>
                                    <option value="120">2 hours</option>
                                </select>
                            </FieldRow>

                            <FieldRow
                                name={fRefresh.name as string}
                                label="↺ Manual refresh trigger"
                                kind="toggle"
                                hint={<>Flip ON ↔ OFF after changing any setting to re-run AI Insights immediately.</>}
                                helpBody={
                                    <>
                                        <p><strong>Manual force-refresh:</strong> any flip of this toggle clears the AI Insights cache for the current scope and re-fires the 5-stage pipeline.</p>
                                        <p><strong>Why a toggle:</strong> Power BI's format pane has no "button" type, so a toggle whose state-change is the trigger is the cleanest way to expose this from the format pane.</p>
                                        <p><strong>No effect</strong> in Chat-only mode (no Insights to refresh).</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.refreshInsights}
                                    onChange={e => setBool("refreshInsights", e.target.checked)}
                                />
                            </FieldRow>

                        </div>
                    </details>
                );
            })()}

            {/* Section B — Knowledge base. Master toggle gates 3 sub-rules.
                When master is OFF the sub-rules render disabled (visually
                clear they have no effect). Live preview chip shows the count
                of active rules — quick way to see "did I leave KB on or off?". */}
            {(() => {
                const sectionB_state =
                    countCustomised("B", draft) > 0 ? "customised" : "defaults";
                const findMeta = (n: keyof SetupDraft) =>
                    STEP5_FIELDS.find(f => f.name === n)!;
                const fKbEnabled = findMeta("kbEnabled");
                const fChart = findMeta("kbChartRules");
                const fStat = findMeta("kbStatRules");
                const fReporting = findMeta("kbReportingRules");
                const activeRules = [draft.kbChartRules, draft.kbStatRules, draft.kbReportingRules].filter(Boolean).length;
                const masterPreview = draft.kbEnabled
                    ? `${activeRules} of 3 rule sets active`
                    : "Disabled — domain guidance only";
                return (
                    <details className="gn-setup-advanced-section">
                        <summary>
                            B · Knowledge base
                            <SectionStatus state={sectionB_state} />
                            <span className="gn-setup-advanced-summary-hint">analytics intelligence · chart · stat · reporting standards</span>
                        </summary>
                        <div className="gn-setup-advanced-body">

                            <SectionIntro audience="Analytics lead — anyone responsible for chart-type and statistical-correctness standards across the org's reports.">
                                The visual ships with an embedded analytics knowledge base — chart selection rules,
                                statistical best practices, reporting principles — that gets injected into every Genie
                                prompt. These toggles let you trim that injection if your domain instructions already
                                cover the same ground or if you want to minimise token cost.
                            </SectionIntro>

                            <SectionToolbar>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — runs section validation">Validate</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — copies section as JSON">Copy as JSON</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — pastes JSON into section">Paste</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — resets to defaults">Reset</button>
                            </SectionToolbar>

                            <FieldRow
                                name={fKbEnabled.name as string}
                                label="Enable analytics intelligence"
                                kind="toggle"
                                hint={<>Master toggle for the embedded analytics KB. When OFF the sub-toggles below have no effect.</>}
                                preview={masterPreview}
                                helpBody={
                                    <>
                                        <p><strong>What it injects:</strong> a curated set of analytics best-practice rules — chart selection, statistical standards, reporting principles — added to every Genie prompt as system-level guidance.</p>
                                        <p><strong>Token cost:</strong> ~2-4 KB per prompt depending on which sub-toggles are ON. For high-volume deployments where token cost matters, turn off the sub-rules you've already covered in your Domain Instructions (Section A).</p>
                                        <p><strong>Default ON:</strong> the bundled rules are conservative — they never overrule your Domain Instructions, only fill in gaps.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.kbEnabled}
                                    onChange={e => setBool("kbEnabled", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fChart.name as string}
                                label="Chart selection rules"
                                kind="toggle"
                                hint={<>Chart-type decision rules — comparison, composition, distribution, correlation, flow. Requires master toggle ON.</>}
                                helpBody={
                                    <>
                                        <p><strong>Why useful:</strong> Genie defaults to bar charts unless told otherwise. These rules teach it when a line chart, donut, or scatter plot would be a better fit.</p>
                                        <p><strong>Source:</strong> see <code>genieChatVisual/src/knowledgeBase.ts</code> — bundled with the visual, no live download.</p>
                                        <p><strong>Effect:</strong> shows up in answers as <em>"Recommend a clustered bar chart for region × category sales"</em> rather than just rendering one.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.kbChartRules}
                                    disabled={!draft.kbEnabled}
                                    onChange={e => setBool("kbChartRules", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fStat.name as string}
                                label="Statistical standards"
                                kind="toggle"
                                hint={<>Statistical best practices — mean vs median, outlier detection, YoY calculation, percentage-point vs %. Requires master ON.</>}
                                helpBody={
                                    <>
                                        <p><strong>What it catches:</strong> the most common LLM mistakes in BI — confusing percentage points with percentages, ignoring outliers when reporting "typical" values, computing YoY against the wrong base.</p>
                                        <p><strong>Most useful when</strong> your audience includes non-statisticians who'll act on the answers without checking the math.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.kbStatRules}
                                    disabled={!draft.kbEnabled}
                                    onChange={e => setBool("kbStatRules", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fReporting.name as string}
                                label="Reporting & storytelling standards"
                                kind="toggle"
                                hint={<>Reporting principles — BLUF (bottom line up front), KPI context, precision rules, annotation standards. Requires master ON.</>}
                                helpBody={
                                    <>
                                        <p><strong>What it shapes:</strong> the structure of AI Insights output. With this ON, the 5-stage pipeline leads with the bottom line, gives KPIs alongside their comparisons, and uses consistent precision.</p>
                                        <p><strong>Tradeoff:</strong> the most opinionated of the three rule sets. Turn off if your house style is already strong and you don't want competing voices.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.kbReportingRules}
                                    disabled={!draft.kbEnabled}
                                    onChange={e => setBool("kbReportingRules", e.target.checked)}
                                />
                            </FieldRow>

                        </div>
                    </details>
                );
            })()}

            {/* Section C — Security & access. Strong "declaration vs enforcement"
                callout up top — easy to confuse the badge for an access control.
                Live preview shows the resulting posture badge so the author sees
                exactly what their report will display. */}
            {(() => {
                const sectionC_state =
                    countCustomised("C", draft) > 0 ? "customised" : "defaults";
                const findMeta = (n: keyof SetupDraft) =>
                    STEP5_FIELDS.find(f => f.name === n)!;
                const fAuth = findMeta("authMode");
                const fRow = findMeta("ucRowFiltersEnforced");
                const fMask = findMeta("ucColumnMasksEnforced");
                // Compose the posture summary to mirror the header badge logic
                // in visual.tsx — keeps the preview honest about what users see.
                const posture = (() => {
                    const obo = draft.authMode === "oauthObo";
                    const ucAny = draft.ucRowFiltersEnforced || draft.ucColumnMasksEnforced;
                    if (obo && ucAny) return "🔐 UC-enforced (per-user)";
                    if (!obo && ucAny) return "🔒 UC-enforced (service)";
                    return "🛡 Scope-only";
                })();
                return (
                    <details className="gn-setup-advanced-section">
                        <summary>
                            C · Security &amp; access
                            <SectionStatus state={sectionC_state} />
                            <span className="gn-setup-advanced-summary-hint">auth mode · UC row filters · UC column masks</span>
                        </summary>
                        <div className="gn-setup-advanced-body">

                            <SectionIntro audience="Data security / governance owner — anyone who knows the upstream Unity Catalog access controls.">
                                Declare the access posture this report assumes. <strong>These are declarations, not enforcement —
                                Unity Catalog still does the actual gating.</strong> The toggles control the header security
                                badge and add governance hints to every Genie prompt. They do not lock anything down on their own.
                            </SectionIntro>

                            <SectionToolbar>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — checks proxy supports OBO when authMode=oauthObo">Validate</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — copies section as JSON">Copy as JSON</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — pastes JSON into section">Paste</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — resets to defaults">Reset</button>
                            </SectionToolbar>

                            <FieldRow
                                name={fAuth.name as string}
                                label="Authentication model"
                                hint={<><strong>Shared PAT:</strong> one identity serves all viewers. <strong>OAuth OBO:</strong> per-viewer identity, requires proxy v2 with token exchange.</>}
                                preview={posture}
                                helpBody={
                                    <>
                                        <p><strong>Shared PAT</strong> is the default and the simplest path. Every report viewer hits Databricks as the same service identity. Suitable when all viewers should see the same data, or when access scoping is handled higher up the stack.</p>
                                        <p><strong>OAuth on-behalf-of</strong> exchanges the PBI viewer's identity for a downstream Databricks token, so Unity Catalog row filters and column masks apply per user. Requires a proxy configured for OBO (see Report Author Guide §3).</p>
                                        <p><strong>Header badge</strong> follows this choice and the two UC declarations below. Preview chip shows what viewers will see.</p>
                                    </>
                                }
                            >
                                <select
                                    value={draft.authMode}
                                    onChange={e => setField("authMode", e.target.value)}
                                >
                                    <option value="sharedPat">Shared PAT  —  single service identity (default)</option>
                                    <option value="oauthObo">OAuth on-behalf-of  —  per-viewer identity (proxy v2)</option>
                                </select>
                            </FieldRow>

                            <FieldRow
                                name={fRow.name as string}
                                label="Unity Catalog row filters active"
                                kind="toggle"
                                hint={<>Turn ON when the UC tables Genie reads have ROW FILTER functions applied (e.g. keyed on <code>current_user()</code>).</>}
                                helpBody={
                                    <>
                                        <p><strong>Declaration only:</strong> turning this ON does not create row filters. It tells the visual that filters exist upstream so the header badge upgrades to <em>Row-filtered</em> and Genie gets a per-user data-access hint.</p>
                                        <p><strong>When to use:</strong> your data steward has applied <code>ROW FILTER fn ON COLUMN</code> in Unity Catalog, typically keyed on <code>current_user()</code> or group membership.</p>
                                        <p><strong>Combine with OAuth OBO</strong> for true per-user gating. Shared PAT + this ON gives a service-account-wide row filter — cosmetic in many setups.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.ucRowFiltersEnforced}
                                    onChange={e => setBool("ucRowFiltersEnforced", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fMask.name as string}
                                label="Unity Catalog column masks active"
                                kind="toggle"
                                hint={<>Turn ON when UC column masks hide or redact restricted columns for non-privileged users.</>}
                                helpBody={
                                    <>
                                        <p><strong>Same caveat:</strong> declaration, not enforcement. UC column masks must already be configured in Databricks (<code>MASK fn ON COLUMN</code>) for this toggle to mean anything.</p>
                                        <p><strong>Effect on Genie:</strong> adds a column-governance hint so the AI doesn't suggest queries that would obviously be masked at runtime ("show me email addresses from the masked customer table").</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.ucColumnMasksEnforced}
                                    onChange={e => setBool("ucColumnMasksEnforced", e.target.checked)}
                                />
                            </FieldRow>

                        </div>
                    </details>
                );
            })()}

            {/* Section D — Multi-space. Master toggle + count picker + dynamic
                slot cards. Each slot now has a per-slot status dot ("configured"
                / "incomplete" / "blank") so authors see at a glance which slots
                still need attention. Slots beyond multiSpaceCount are hidden
                but their values preserved — bumping the count back up restores
                them. */}
            {(() => {
                const sectionD_state =
                    countCustomised("D", draft) > 0 ? "customised" : "defaults";
                const findMeta = (n: keyof SetupDraft) =>
                    STEP5_FIELDS.find(f => f.name === n)!;
                const fEnabled = findMeta("multiSpaceEnabled");
                const fCount = findMeta("multiSpaceCount");
                const masterPreview = fCount.preview?.(draft);

                // Per-slot status: "configured" if at least label + (spaceId OR profile) set;
                // "incomplete" if label set but neither spaceId nor profile; "blank" otherwise.
                const slotState = (n: number): "configured" | "incomplete" | "blank" => {
                    const label = String(draft[`space${n}Label` as keyof SetupDraft] ?? "").trim();
                    const profile = String(draft[`space${n}AssistantProfile` as keyof SetupDraft] ?? "").trim();
                    const spaceId = String(draft[`space${n}SpaceId` as keyof SetupDraft] ?? "").trim();
                    if (!label) return "blank";
                    if (!profile && !spaceId) return "incomplete";
                    return "configured";
                };

                // Count slots that have non-default values across all 9 slots
                // (not just the visible ones) — drives the "preserved values"
                // hint when the count is reduced.
                const populatedHiddenSlots = (() => {
                    let n = 0;
                    for (let s = 2; s <= 10; s++) {
                        if (s <= draft.multiSpaceCount + 1) continue;
                        const label = String(draft[`space${s}Label` as keyof SetupDraft] ?? "").trim();
                        const spaceId = String(draft[`space${s}SpaceId` as keyof SetupDraft] ?? "").trim();
                        if (label || spaceId) n++;
                    }
                    return n;
                })();

                return (
                    <details className="gn-setup-advanced-section">
                        <summary>
                            D · Multi-space
                            <SectionStatus state={sectionD_state} />
                            <span className="gn-setup-advanced-summary-hint">enable · slot count · per-slot label/profile/space-id (up to 9 additional)</span>
                        </summary>
                        <div className="gn-setup-advanced-body">

                            <SectionIntro audience="Multi-domain analytics owner — anyone curating spaces for several business domains (sales, customer, ops, HSE).">
                                Connect this report to multiple Genie spaces, each with its own conversation history.
                                A space-selector tab strip appears in the visual header when enabled. Use this for
                                cross-domain reports where one space can't answer everything; pair with the supervisor
                                connection mode (Section E) for orchestrated answers across spaces.
                            </SectionIntro>

                            <SectionToolbar>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — pings each slot's URL">Validate all slots</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — copies section as JSON">Copy as JSON</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — pastes JSON into section">Paste</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — resets to defaults">Reset</button>
                            </SectionToolbar>

                            <FieldRow
                                name={fEnabled.name as string}
                                label="Enable multiple spaces"
                                kind="toggle"
                                hint={<>When ON, a space selector tab strip appears in the visual header. Each space has its own conversation history.</>}
                                helpBody={
                                    <>
                                        <p><strong>Header impact:</strong> turning this ON adds a tab strip above the chat area showing every slot whose Label is set. Click a tab to switch active space; conversation history is per-space.</p>
                                        <p><strong>Synchronised broadcast:</strong> when ON, the chat compose bar gains a "Sync" mode that fans the same question to all enabled spaces simultaneously, then offers ⚡ Fuse answers via the supervisor.</p>
                                        <p><strong>Configuration is preserved</strong> when you turn this OFF — flipping back ON restores everything below.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.multiSpaceEnabled}
                                    onChange={e => setBool("multiSpaceEnabled", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fCount.name as string}
                                label="Additional space count"
                                hint={<>How many additional spaces to reveal — primary is always present (Steps 1–3). Slots above this count are hidden but values preserved.</>}
                                example={fCount.example}
                                preview={masterPreview}
                                helpBody={
                                    <>
                                        <p><strong>1 to 9 additional</strong> (10 total counting the primary). Reducing the count <em>hides</em> the higher slots without losing their persisted values — bump it back up to restore them.</p>
                                        <p><strong>Defaults to 3</strong> for backward compatibility with existing PBIPs that pre-date the count picker.</p>
                                        <p><strong>Performance note:</strong> in supervisor sync mode, every enabled slot fires its own Genie call. Above ~5 simultaneous calls you may hit Databricks's per-workspace rate limits.</p>
                                    </>
                                }
                            >
                                <select
                                    value={String(draft.multiSpaceCount)}
                                    onChange={e => setNum("multiSpaceCount", parseInt(e.target.value, 10))}
                                    disabled={!draft.multiSpaceEnabled}
                                >
                                    {[1,2,3,4,5,6,7,8,9].map(n => (
                                        <option key={n} value={n}>{n} additional ({n + 1} total)</option>
                                    ))}
                                </select>
                            </FieldRow>

                            {populatedHiddenSlots > 0 && draft.multiSpaceEnabled && (
                                <div className="gn-setup-multispace-hidden-note">
                                    <strong>{populatedHiddenSlots} slot{populatedHiddenSlots === 1 ? "" : "s"} hidden</strong> — values preserved. Increase <em>Additional space count</em> to reveal them.
                                </div>
                            )}

                            {draft.multiSpaceEnabled && (() => {
                                // Render only the slots up to multiSpaceCount. Each slot is a
                                // 5-field block (label, profile, spaceId, host, token) — host
                                // and token inherit from the primary when blank, so they're
                                // marked optional in the field hints.
                                const slotIdx = Array.from({ length: Math.min(Math.max(draft.multiSpaceCount, 1), 9) }, (_, i) => i + 2);
                                const slotFieldNames = (n: number) => ({
                                    label: `space${n}Label` as keyof SetupDraft,
                                    profile: `space${n}AssistantProfile` as keyof SetupDraft,
                                    spaceId: `space${n}SpaceId` as keyof SetupDraft,
                                    host: `space${n}Host` as keyof SetupDraft,
                                    token: `space${n}Token` as keyof SetupDraft,
                                });
                                return (
                                    <div className="gn-setup-multispace-slots">
                                        {slotIdx.map(n => {
                                            const fns = slotFieldNames(n);
                                            const state = slotState(n);
                                            const stateLabel = state === "configured" ? "configured"
                                                : state === "incomplete" ? "incomplete — needs profile or space ID"
                                                : "blank";
                                            const stateClass = state === "configured" ? "customised"
                                                : state === "incomplete" ? "incomplete"
                                                : "defaults";
                                            return (
                                                <fieldset key={n} className="gn-setup-multispace-slot">
                                                    <legend>
                                                        Space {n}
                                                        <SectionStatus state={stateClass as any} label={stateLabel} />
                                                        <button
                                                            type="button"
                                                            className="gn-btn gn-btn--compact gn-setup-slot-validate"
                                                            disabled
                                                            title="Wired in 48.7 — pings the slot URL via the proxy or Direct mode"
                                                        >
                                                            Validate
                                                        </button>
                                                    </legend>
                                                    <div className="gn-setup-field">
                                                        <label>Label</label>
                                                        <input
                                                            type="text"
                                                            value={String(draft[fns.label] ?? "")}
                                                            onChange={e => setField(fns.label, e.target.value)}
                                                            placeholder={n === 2 ? "e.g. Customer" : n === 3 ? "e.g. HSE" : n === 4 ? "e.g. Operations" : `e.g. Space ${n}`}
                                                        />
                                                        <span className="gn-setup-field-hint">Short tab name. Leave blank to disable this slot at runtime.</span>
                                                    </div>
                                                    <div className="gn-setup-field">
                                                        <label>Proxy profile  <span className="gn-setup-field-optional">(optional)</span></label>
                                                        <input
                                                            type="text"
                                                            value={String(draft[fns.profile] ?? "")}
                                                            onChange={e => setField(fns.profile, e.target.value)}
                                                            placeholder="default"
                                                        />
                                                        <span className="gn-setup-field-hint">Profile name from the proxy's <code>config.json</code>. Leave blank to use the proxy's default profile.</span>
                                                    </div>
                                                    <div className="gn-setup-field">
                                                        <label>Genie Space ID  <span className="gn-setup-field-optional">(Direct/Gateway only)</span></label>
                                                        <input
                                                            type="text"
                                                            value={String(draft[fns.spaceId] ?? "")}
                                                            onChange={e => setField(fns.spaceId, e.target.value)}
                                                            placeholder="01f1••••••••••••••••••••••••••••"
                                                        />
                                                        <span className="gn-setup-field-hint">Required for Direct and Gateway transports. In Proxy mode the profile resolves this server-side.</span>
                                                    </div>
                                                    <div className="gn-setup-field">
                                                        <label>Workspace URL  <span className="gn-setup-field-optional">(inherits primary if blank)</span></label>
                                                        <input
                                                            type="text"
                                                            value={String(draft[fns.host] ?? "")}
                                                            onChange={e => setField(fns.host, e.target.value)}
                                                            placeholder="(inherits primary)"
                                                        />
                                                        <span className="gn-setup-field-hint">Override only for cross-workspace setups. Leave blank to share the primary connection's host.</span>
                                                    </div>
                                                    <div className="gn-setup-field">
                                                        <label>Access token  <span className="gn-setup-field-optional">(Direct mode only · inherits if blank)</span></label>
                                                        <input
                                                            type="password"
                                                            value={String(draft[fns.token] ?? "")}
                                                            onChange={e => setField(fns.token, e.target.value)}
                                                            placeholder="(inherits primary)"
                                                        />
                                                        <span className="gn-setup-field-hint">Direct mode only. Leave blank to share the primary connection's PAT. ⚠ Stored in the .pbix file — prefer Proxy mode for production.</span>
                                                    </div>
                                                </fieldset>
                                            );
                                        })}
                                    </div>
                                );
                            })()}

                        </div>
                    </details>
                );
            })()}

            {/* Section E — Supervisor. Endpoint Validate stub (wired in 48.7
                via HEAD probe through proxy). Display preview shows whether the
                supervisor will run remote-agent or local-fusion. */}
            {(() => {
                const sectionE_state =
                    countCustomised("E", draft) > 0 ? "customised" : "defaults";
                const findMeta = (n: keyof SetupDraft) =>
                    STEP5_FIELDS.find(f => f.name === n)!;
                const fEndpoint = findMeta("supervisorEndpoint");
                const fName = findMeta("supervisorAgentName");
                const fProfile = findMeta("supervisorSynthesisProfile");
                const fAuto = findMeta("supervisorAutoFusion");
                const fPrompt = findMeta("supervisorSynthesisPrompt");
                const supervisorMode = draft.supervisorEndpoint.trim().length > 0
                    ? "Remote agent endpoint"
                    : "Local fusion (proxy-side)";
                return (
                    <details className="gn-setup-advanced-section">
                        <summary>
                            E · Supervisor
                            <SectionStatus state={sectionE_state} />
                            <span className="gn-setup-advanced-summary-hint">endpoint · display name · synthesis profile · auto-fusion · synthesis prompt</span>
                        </summary>
                        <div className="gn-setup-advanced-body">

                            <SectionIntro audience="Multi-domain orchestration owner — anyone running a Mosaic AI supervisor agent or proxy-side multi-space fusion.">
                                Two distinct concerns live here. The <strong>endpoint</strong> field points at a remote
                                Databricks Mosaic AI agent that orchestrates queries server-side. The <strong>local
                                synthesis</strong> fields tune the proxy-side ⚡ Fuse step that runs when several Genie
                                spaces have answered the same question in sync mode. You can use either, both, or neither.
                            </SectionIntro>

                            <SectionToolbar>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — HEAD probe to supervisorEndpoint via proxy">Validate endpoint</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — copies section as JSON">Copy as JSON</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — pastes JSON into section">Paste</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — resets to defaults">Reset</button>
                            </SectionToolbar>

                            <FieldRow
                                name={fEndpoint.name as string}
                                label="Supervisor agent endpoint"
                                optional
                                hint={<>Databricks Mosaic AI serving endpoint URL that orchestrates queries server-side. Used only when Connection Mode is <em>Supervisor</em>.</>}
                                example={fEndpoint.example}
                                preview={supervisorMode}
                                helpBody={
                                    <>
                                        <p><strong>Remote-agent path:</strong> when set, the proxy forwards the user's question here. The supervisor decides which Genie spaces to call, queries them, and returns one unified answer. The visual shows progress as the supervisor's own breadcrumb stream.</p>
                                        <p><strong>Local-fusion fallback:</strong> when blank (and Connection Mode is not Supervisor), the proxy runs its own multi-space fan-out + fusion using the spaces declared in Section D and the local <em>Synthesis profile</em> below. Cheaper to set up; less powerful than a true Mosaic AI agent.</p>
                                        <p><strong>Format:</strong> full Databricks serving endpoint URL ending in <code>/invocations</code>. Auth is via the same proxy profile used for Genie calls.</p>
                                    </>
                                }
                            >
                                <input
                                    type="text"
                                    value={draft.supervisorEndpoint}
                                    onChange={e => setField("supervisorEndpoint", e.target.value)}
                                    placeholder="https://dbc-xxx.cloud.databricks.com/serving-endpoints/dwd-supervisor/invocations"
                                />
                            </FieldRow>

                            <FieldRow
                                name={fName.name as string}
                                label="Supervisor display name"
                                hint={<>Name shown in the visual header and progress text. Defaults to "Supervisor" when blank.</>}
                                example={fName.example}
                                helpBody={
                                    <>
                                        <p>Cosmetic — controls the label on the supervisor's chat bubble and progress chip. Useful to brand the experience ("Sales Brain", "Ops Copilot") rather than the generic "Supervisor".</p>
                                    </>
                                }
                            >
                                <input
                                    type="text"
                                    value={draft.supervisorAgentName}
                                    onChange={e => setField("supervisorAgentName", e.target.value)}
                                    placeholder="Supervisor"
                                />
                            </FieldRow>

                            <FieldRow
                                name={fProfile.name as string}
                                label="Synthesis profile / space ID"
                                optional
                                hint={<>For the proxy-side local fusion. Profile or Genie space ID that performs the synthesis call. Defaults to <code>space1</code>.</>}
                                example={fProfile.example}
                                helpBody={
                                    <>
                                        <p><strong>Local fusion only:</strong> this picks which space (from Section D) the proxy uses for the actual synthesis call after fanning out to other spaces. Has no effect when a remote-agent endpoint is set.</p>
                                        <p><strong>Pick the most capable model:</strong> using a high-quality space here (one tied to a stronger Databricks Foundation Model) often improves fusion quality more than tuning the synthesis prompt.</p>
                                    </>
                                }
                            >
                                <input
                                    type="text"
                                    value={draft.supervisorSynthesisProfile}
                                    onChange={e => setField("supervisorSynthesisProfile", e.target.value)}
                                    placeholder="space1"
                                />
                            </FieldRow>

                            <FieldRow
                                name={fAuto.name as string}
                                label="Auto-fuse synchronised answers"
                                kind="toggle"
                                hint={<>Trigger ⚡ Fuse answers automatically when 2+ spaces have responded. OFF = manual click.</>}
                                helpBody={
                                    <>
                                        <p><strong>ON:</strong> as soon as the last space's answer arrives, the proxy fires the synthesis call automatically. The user sees one extra spinner ("Fusing…") then the unified answer.</p>
                                        <p><strong>OFF:</strong> a "⚡ Fuse answers" button appears on the chat after the last per-space answer. Useful when fusion is expensive and you want the user to opt in.</p>
                                        <p><strong>No effect</strong> in single-space mode or when fewer than 2 spaces respond.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.supervisorAutoFusion}
                                    onChange={e => setBool("supervisorAutoFusion", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fPrompt.name as string}
                                label="Synthesis / fusion system prompt"
                                optional
                                hint={<>Instructions guiding the supervisor when synthesising multiple space answers. Controls tone and structure of the fused response.</>}
                                example={fPrompt.example}
                                helpBody={
                                    <>
                                        <p><strong>What it controls:</strong> the system prompt for the local-fusion synthesis call. Shapes how cross-source disagreements are handled, how numbers are reconciled, and the structure of the final answer.</p>
                                        <p><strong>Default behaviour</strong> (when blank): "lead with unified conclusion, highlight agreements, flag discrepancies, preserve all numbers." Good enough for most reports.</p>
                                        <p><strong>Tradeoff:</strong> longer prompts improve consistency but increase token cost on every fusion call.</p>
                                    </>
                                }
                            >
                                <textarea
                                    rows={5}
                                    value={draft.supervisorSynthesisPrompt}
                                    onChange={e => setField("supervisorSynthesisPrompt", e.target.value)}
                                    placeholder={"Synthesise these answers into a single complete response. Lead with the unified conclusion, highlight agreements, flag discrepancies, and preserve all numbers."}
                                />
                            </FieldRow>

                        </div>
                    </details>
                );
            })()}

            {/* Section F (Header & display) intentionally not exposed here. The
                Power BI format pane "Header & Layout" group already provides edit
                UIs for headerTitle, headerSubtitle, uiScale, compactMode, and
                showSetupAccess. Per the agreed direction (CLAUDE.md tripwire),
                presentation belongs in the format pane; the Setup tab focuses on
                operational config. The fields stay in SetupDraft so a draft Apply
                doesn't inadvertently null them out. */}

            {/* Section F — Developer surface. Each toggle's popover spells out
                exactly which connection modes honour it (the noOp metadata on
                STEP5_FIELDS). Bulk on/off buttons in the toolbar so authors
                can flip the entire dev surface in one click before publishing. */}
            {(() => {
                const sectionF_state =
                    countCustomised("F", draft) > 0 ? "customised" : "defaults";
                const findMeta = (n: keyof SetupDraft) =>
                    STEP5_FIELDS.find(f => f.name === n)!;
                const fDev = findMeta("devMode");
                const fSql = findMeta("showSql");
                const fTrace = findMeta("showTrace");
                const fFilters = findMeta("showGuidedFilters");
                const fActions = findMeta("allowReportActions");
                const onCount = [draft.devMode, draft.showSql, draft.showTrace, draft.showGuidedFilters].filter(Boolean).length;
                const surfacePreview = `${onCount} of 4 dev tools enabled`;
                const flipAll = (value: boolean) => {
                    setBool("devMode", value);
                    setBool("showSql", value);
                    setBool("showTrace", value);
                    setBool("showGuidedFilters", value);
                };
                return (
                    <details className="gn-setup-advanced-section">
                        <summary>
                            F · Developer surface
                            <SectionStatus state={sectionF_state} />
                            <span className="gn-setup-advanced-summary-hint">developer mode · SQL · trace · guided filters · report actions</span>
                        </summary>
                        <div className="gn-setup-advanced-body">

                            <SectionIntro audience="Report author / developer — turn ON during build, OFF before publishing.">
                                Power-user toggles for building, testing, and troubleshooting. <strong>Keep all OFF for
                                published end-user reports.</strong> The visual exposes diagnostics, raw SQL, and routing
                                trace only when these flags are set — none of them affect AI behaviour, just what the
                                user sees alongside answers.
                            </SectionIntro>

                            <SectionToolbar>
                                <button type="button" className="gn-btn gn-btn--compact" onClick={() => flipAll(true)} title="Turn dev mode + SQL + trace + filters all ON (review)">All ON</button>
                                <button type="button" className="gn-btn gn-btn--compact" onClick={() => flipAll(false)} title="Turn dev mode + SQL + trace + filters all OFF (publish-ready)">All OFF</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — copies section as JSON">Copy as JSON</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.6 — pastes JSON into section">Paste</button>
                                <button type="button" className="gn-btn gn-btn--compact" disabled title="Wired in 48.7 — resets to defaults">Reset</button>
                            </SectionToolbar>

                            <div className="gn-setup-features-gate-preview" aria-live="polite" style={{ marginBottom: 6 }}>
                                Surface state: <strong>{surfacePreview}</strong>
                            </div>

                            <FieldRow
                                name={fDev.name as string}
                                label="Developer mode"
                                kind="toggle"
                                hint={<>Shows the on-canvas diagnostics panel (setup guidance, context payload, routing info, orchestration trace). <strong>Turn OFF before publishing.</strong></>}
                                helpBody={
                                    <>
                                        <p><strong>What it shows:</strong> a side panel listing the connection mode, host, profile, last health-check result, the exact context payload sent on the most recent question, and a per-step orchestration trace.</p>
                                        <p><strong>Most useful during:</strong> initial setup, debugging "why didn't Genie know about X", verifying a profile change took effect.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.devMode}
                                    onChange={e => setBool("devMode", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fSql.name as string}
                                label="Show generated SQL"
                                kind="toggle"
                                hint={<>Displays the SQL query Genie generated for each answer. <strong>No effect</strong> for Azure OpenAI or AWS Bedrock modes (no SQL).</>}
                                helpBody={
                                    <>
                                        <p><strong>Where it appears:</strong> as a "SQL" tab on each answer card. Same content as the chart/table tabs, just rendered as the underlying query.</p>
                                        <p><strong>Useful for:</strong> auditing — confirming Genie picked the right joins, columns, and aggregations. Catches "the answer is plausible but the SQL is wrong" cases.</p>
                                        <p><strong>No-op modes:</strong> <code>azure-openai</code>, <code>bedrock</code> — these backends don't generate SQL, they answer from indexed knowledge bases.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.showSql}
                                    onChange={e => setBool("showSql", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fTrace.name as string}
                                label="Show routing trace"
                                kind="toggle"
                                hint={<>Surfaces proxy routing and orchestration trace details alongside each response. <strong>No effect</strong> in Direct mode.</>}
                                helpBody={
                                    <>
                                        <p><strong>What's in the trace:</strong> proxy hop timing, profile selection, supervisor fan-out, helper-call ordering, fusion synthesis. Useful to debug latency and orchestration logic.</p>
                                        <p><strong>No-op:</strong> Direct mode bypasses the proxy entirely — there's no routing trace to show.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.showTrace}
                                    onChange={e => setBool("showTrace", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fFilters.name as string}
                                label="Show guided filter bar"
                                kind="toggle"
                                hint={<>Displays a filter selector below the chat area letting authors scope questions by dimension (region, time, segment).</>}
                                helpBody={
                                    <>
                                        <p><strong>What it adds:</strong> dropdown filters for the dimensions bound to the visual. Selections become part of the question's context — Genie answers as if the user typed "for Region=West, …".</p>
                                        <p><strong>Pairs with:</strong> the next toggle below (<em>Allow visual to apply report filters</em>) to push selections to the report page itself.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.showGuidedFilters}
                                    onChange={e => setBool("showGuidedFilters", e.target.checked)}
                                />
                            </FieldRow>

                            <FieldRow
                                name={fActions.name as string}
                                label="Allow visual to apply report filters"
                                kind="toggle"
                                hint={<>When ON, guided filters can push to the surrounding PBI page. When OFF, filters affect only the Genie question context.</>}
                                helpBody={
                                    <>
                                        <p><strong>ON:</strong> the visual gains write access to the surrounding report's filter state. Selecting "Region=West" in the guided bar filters every other visual on the page too.</p>
                                        <p><strong>OFF (default):</strong> selections shape Genie's context only. The rest of the report is untouched. Safer for embedded scenarios where the report state must not be modified.</p>
                                    </>
                                }
                            >
                                <input
                                    type="checkbox"
                                    checked={draft.allowReportActions}
                                    onChange={e => setBool("allowReportActions", e.target.checked)}
                                />
                            </FieldRow>

                        </div>
                    </details>
                );
            })()}

            <div className="gn-setup-advanced-footnote">
                <strong>Header &amp; display settings</strong> (visual title / subtitle / UI scale / compact mode / Show Setup access toggle) live in the Power BI <strong>Format pane → Header &amp; Layout</strong> group. They're presentation, not operational, so the Setup tab keeps focused on AI behaviour and infrastructure.
            </div>
        </section>
    );
}
