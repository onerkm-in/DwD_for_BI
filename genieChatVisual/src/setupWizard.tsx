/**
 * setupWizard.tsx
 *
 * Wave 32 Phase 1 — first-time setup wizard scaffold.
 *
 * Replaces the empty Setup tab seen by an author who drops the visual on a
 * blank canvas. Renders a 4-step linear flow (Backend → Connect → Validate →
 * Done). Phase 1 only ships the structural skeleton + the reducer-backed
 * state machine + the gating predicate — actual `genie.ts` validation +
 * persistProperties wiring lands in Phase 2.
 *
 * Exports:
 *   - WizardStep, WizardDraft, WizardAction (types)
 *   - INITIAL_WIZARD_STATE, wizardReducer (pure reducer for unit tests)
 *   - shouldShowWizard(settings, activeGenieConfig) (gating predicate)
 *   - <SetupWizard /> (React component)
 *
 * Phase 1 stubs (intentionally simple — flagged with TODO Phase-2):
 *   - The Validate step resolves green after a 1.5s timer; it does NOT call
 *     a real backend. Real connectivity + test-question come in Phase 2.
 *   - The Connect step exposes 3 generic fields (host / token / spaceId) as
 *     a uniform shape regardless of backend; Phase 2 will switch this to a
 *     registry-driven form (connectorRegistry.ts already has the metadata).
 *   - onCommit is invoked with the in-progress draft; the visual.tsx host is
 *     responsible for translating to persistProperties. Phase 2 will lift
 *     this into the wizard so it can do the write directly.
 *
 * Gating contract (visual.tsx must obey):
 *   The wizard is shown only when:
 *     - the visual is not already configured (host/token/spaceId not all set)
 *     - settings.wizardDismissed is false
 *     - activeGenieConfig.spaceId is empty
 *     - the user is on the Setup surface (Setup panel inside the Developer
 *       Tools modal). Chat / AI Insights tabs are never replaced by the
 *       wizard.
 *
 * Addition-only: existing configured visuals never see this component.
 */

import * as React from "react";
import { GenieVisualSettings, ConnectionMode } from "./settings";

// ─── Types ────────────────────────────────────────────────────────────────────

/** Linear progression. Validate can transition back to "connect" on failure
 *  (Phase 2 — Phase 1 always goes forward to "done"). */
export type WizardStep = "backend" | "connect" | "validate" | "done";

/** The 5 selectable backends shown as cards on Step 1. Each maps to a
 *  ConnectionMode value in genie.ts / settings.ts. The wizard intentionally
 *  uses a hand-curated subset — `auto` is hidden because it isn't a thing
 *  an author should pick first; pick a concrete backend, then graduate to
 *  Auto if needed. */
export interface BackendCard {
    id: ConnectionMode;
    label: string;
    hint: string;
}

export const WIZARD_BACKENDS: BackendCard[] = [
    { id: "proxy",        label: "Databricks Genie (proxy)", hint: "Recommended. Token stays server-side." },
    { id: "direct",       label: "Databricks Genie (direct)", hint: "Browser → Databricks. PAT in-visual. Dev/lab only." },
    { id: "supervisor",   label: "Supervisor agent",          hint: "Multi-source orchestrator (via proxy)." },
    { id: "azure-openai", label: "Azure OpenAI",              hint: "Azure OpenAI deployment via proxy." },
    { id: "bedrock",      label: "AWS Bedrock",               hint: "Bedrock knowledge base via proxy." }
];

/** In-progress wizard draft. Phase 1 captures only the 3 universal fields
 *  every backend needs in some form. Phase 2 will widen this to per-backend
 *  schemas driven by connectorRegistry.ts. */
export interface WizardDraft {
    connectionMode: ConnectionMode | null;
    host: string;
    token: string;
    spaceId: string;
}

/** Phase-2 placeholder: shape returned by the validate stub. */
export interface WizardValidationResult {
    connectivity: "pass" | "fail" | "pending";
    question: "pass" | "fail" | "pending";
    detail?: string;
}

export interface WizardState {
    step: WizardStep;
    draft: WizardDraft;
    validation: WizardValidationResult;
}

export const INITIAL_WIZARD_STATE: WizardState = {
    step: "backend",
    draft: { connectionMode: null, host: "", token: "", spaceId: "" },
    validation: { connectivity: "pending", question: "pending" }
};

export type WizardAction =
    | { type: "SELECT_BACKEND"; mode: ConnectionMode }
    | { type: "UPDATE_FIELD"; field: keyof Omit<WizardDraft, "connectionMode">; value: string }
    | { type: "NEXT" }
    | { type: "BACK" }
    | { type: "RUN_VALIDATION"; result: WizardValidationResult }
    | { type: "COMMIT" }
    | { type: "SKIP" };

// ─── Reducer ──────────────────────────────────────────────────────────────────

const STEP_ORDER: WizardStep[] = ["backend", "connect", "validate", "done"];

function nextStep(s: WizardStep): WizardStep {
    const idx = STEP_ORDER.indexOf(s);
    return idx >= 0 && idx < STEP_ORDER.length - 1 ? STEP_ORDER[idx + 1] : s;
}

function prevStep(s: WizardStep): WizardStep {
    const idx = STEP_ORDER.indexOf(s);
    return idx > 0 ? STEP_ORDER[idx - 1] : s;
}

/** Phase-1 reducer. Pure. Exported for unit tests. Phase 2 will widen
 *  RUN_VALIDATION to perform side effects via thunks; for now the caller
 *  resolves the stub result and dispatches it. */
export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
    switch (action.type) {
        case "SELECT_BACKEND":
            return {
                ...state,
                draft: { ...state.draft, connectionMode: action.mode },
                step: "connect"
            };
        case "UPDATE_FIELD":
            return {
                ...state,
                draft: { ...state.draft, [action.field]: action.value }
            };
        case "NEXT":
            return { ...state, step: nextStep(state.step) };
        case "BACK":
            return { ...state, step: prevStep(state.step) };
        case "RUN_VALIDATION":
            // Auto-advance to "done" iff both probes pass. Failure keeps the
            // user on "validate" so they see the failed probes inline. (Phase
            // 2 will surface a "Back to Connect" button driven by this state.)
            return {
                ...state,
                validation: action.result,
                step: action.result.connectivity === "pass" && action.result.question === "pass"
                    ? "done"
                    : state.step
            };
        case "COMMIT":
            return state;
        case "SKIP":
            return state;
        default:
            return state;
    }
}

// ─── Gating predicate ─────────────────────────────────────────────────────────

/** Settings-shaped subset (intentionally narrow so callers don't need to
 *  pass the full GenieVisualSettings — keeps the predicate testable). */
export interface WizardGatingSettings {
    wizardDismissed?: boolean;
    host?: string;
    token?: string;
    spaceId?: string;
    apiBaseUrl?: string;
}

export interface WizardGatingActiveConfig {
    host?: string;
    token?: string;
    spaceId?: string;
    apiBaseUrl?: string;
}

/** Returns true iff the wizard should appear in place of the Setup panel.
 *  Defends against three edge cases:
 *   - Existing configured visuals (host + spaceId both set) never see it.
 *   - An author who clicked Skip in a prior session never sees it again.
 *   - Multi-space configs are treated as configured: the primary slot's
 *     spaceId being set is sufficient to consider the visual "set up". */
export function shouldShowWizard(
    settings: WizardGatingSettings | null | undefined,
    activeGenieConfig: WizardGatingActiveConfig | null | undefined
): boolean {
    if (!settings) return false;
    if (settings.wizardDismissed === true) return false;
    // If the active config has a non-empty spaceId, the visual is configured
    // (or at least mid-setup with the format pane). Honour the spec's
    // `activeGenieConfig?.spaceId == null` literally: empty string also
    // counts as "no space yet".
    const spaceId = (activeGenieConfig?.spaceId ?? settings.spaceId ?? "").trim();
    if (spaceId.length > 0) return false;
    // Belt-and-braces: if host AND token are both filled but spaceId isn't,
    // the author already started in the format pane — drop them into the
    // legacy Setup panel rather than reset their progress. Phase 2 may
    // change this to "show wizard with prefilled fields".
    const host = (activeGenieConfig?.host ?? settings.host ?? "").trim();
    const token = (activeGenieConfig?.token ?? settings.token ?? "").trim();
    if (host.length > 0 && token.length > 0) return false;
    return true;
}

// ─── Step components ──────────────────────────────────────────────────────────

interface StepBackendProps {
    selected: ConnectionMode | null;
    onSelect: (mode: ConnectionMode) => void;
}

function StepBackend(props: StepBackendProps): React.ReactElement {
    return (
        <div className="gn-wizard-step gn-wizard-step--backend">
            <h3 className="gn-wizard-title">Pick a backend</h3>
            <p className="gn-wizard-subtitle">You can change this later from the format pane.</p>
            <div className="gn-wizard-cards" role="radiogroup" aria-label="Choose a backend">
                {WIZARD_BACKENDS.map(card => {
                    const isSelected = props.selected === card.id;
                    return (
                        <button
                            key={card.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            className={`gn-wizard-card${isSelected ? " gn-wizard-card--selected" : ""}`}
                            onClick={() => props.onSelect(card.id)}
                            data-backend-id={card.id}
                        >
                            <span className="gn-wizard-card-title">{card.label}</span>
                            <span className="gn-wizard-card-hint">{card.hint}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

interface StepConnectProps {
    draft: WizardDraft;
    onChange: (field: keyof Omit<WizardDraft, "connectionMode">, value: string) => void;
    onNext: () => void;
    onBack: () => void;
}

function StepConnect(props: StepConnectProps): React.ReactElement {
    const { draft } = props;
    const allFilled = draft.host.trim().length > 0
        && draft.token.trim().length > 0
        && draft.spaceId.trim().length > 0;
    return (
        <div className="gn-wizard-step gn-wizard-step--connect">
            <h3 className="gn-wizard-title">Connect</h3>
            <p className="gn-wizard-subtitle">
                Three fields. Phase 1 of the wizard treats every backend the same;
                Phase 2 will tailor this form per backend.
            </p>
            <div className="gn-wizard-form">
                <label className="gn-wizard-label">
                    <span>Host</span>
                    <input
                        type="text"
                        className="gn-wizard-input"
                        placeholder="adb-1234567890.12.azuredatabricks.net"
                        value={draft.host}
                        onChange={e => props.onChange("host", e.target.value)}
                        data-field="host"
                    />
                </label>
                <label className="gn-wizard-label">
                    <span>Token</span>
                    <input
                        type="password"
                        className="gn-wizard-input"
                        placeholder="dapi…"
                        value={draft.token}
                        onChange={e => props.onChange("token", e.target.value)}
                        data-field="token"
                    />
                </label>
                <label className="gn-wizard-label">
                    <span>Space ID</span>
                    <input
                        type="text"
                        className="gn-wizard-input"
                        placeholder="01ef…"
                        value={draft.spaceId}
                        onChange={e => props.onChange("spaceId", e.target.value)}
                        data-field="spaceId"
                    />
                </label>
            </div>
            <div className="gn-wizard-actions">
                <button type="button" className="gn-btn gn-wizard-back" onClick={props.onBack}>
                    Back
                </button>
                <button
                    type="button"
                    className="gn-btn gn-btn--primary gn-wizard-next"
                    onClick={props.onNext}
                    disabled={!allFilled}
                    data-action="next"
                >
                    Validate
                </button>
            </div>
        </div>
    );
}

interface StepValidateProps {
    validation: WizardValidationResult;
    onBack: () => void;
}

function StepValidate(props: StepValidateProps): React.ReactElement {
    const { validation } = props;
    return (
        <div className="gn-wizard-step gn-wizard-step--validate">
            <h3 className="gn-wizard-title">Validate</h3>
            <p className="gn-wizard-subtitle">
                Running connectivity + lightweight test question…
                <span className="gn-wizard-stub-note"> (Phase 1 stub — real probes ship next session.)</span>
            </p>
            <ul className="gn-wizard-checks" aria-live="polite">
                <li className={`gn-wizard-check gn-wizard-check--${validation.connectivity}`} data-check="connectivity">
                    <span className="gn-wizard-check-icon" aria-hidden="true">
                        {validation.connectivity === "pass" ? "✓" : validation.connectivity === "fail" ? "✗" : "…"}
                    </span>
                    <span className="gn-wizard-check-label">Connectivity</span>
                </li>
                <li className={`gn-wizard-check gn-wizard-check--${validation.question}`} data-check="question">
                    <span className="gn-wizard-check-icon" aria-hidden="true">
                        {validation.question === "pass" ? "✓" : validation.question === "fail" ? "✗" : "…"}
                    </span>
                    <span className="gn-wizard-check-label">Test question</span>
                </li>
            </ul>
            <div className="gn-wizard-actions">
                <button type="button" className="gn-btn gn-wizard-back" onClick={props.onBack}>
                    Back
                </button>
            </div>
        </div>
    );
}

interface StepDoneProps {
    onCommit: () => void;
}

function StepDone(props: StepDoneProps): React.ReactElement {
    return (
        <div className="gn-wizard-step gn-wizard-step--done">
            <div className="gn-wizard-done-banner">
                <h3 className="gn-wizard-title">You're set up.</h3>
                <p className="gn-wizard-subtitle">
                    Drop on the <strong>Chat</strong> tab and try:
                    <em> "What were total sales last quarter?"</em>
                </p>
            </div>
            <div className="gn-wizard-actions">
                <button
                    type="button"
                    className="gn-btn gn-btn--primary gn-wizard-finish"
                    onClick={props.onCommit}
                    data-action="finish"
                >
                    Open Chat
                </button>
            </div>
        </div>
    );
}

// ─── Wizard root ──────────────────────────────────────────────────────────────

export interface SetupWizardProps {
    /** Optional initial step override — used by the host to resume a partial
     *  wizard run. Defaults to "backend". */
    initialStep?: WizardStep;
    /** Optional initial draft override — used by tests + Phase 2 partial-prefill. */
    initialDraft?: Partial<WizardDraft>;
    /** Called once the user clicks the final commit button on Step 4. The
     *  caller is responsible for translating the draft into a
     *  host.persistProperties payload. */
    onCommit: (draft: WizardDraft) => void;
    /** Called when the user clicks "Skip wizard". The caller flips the
     *  wizardDismissed flag and unmounts this component. */
    onSkip: () => void;
    /** Phase-2 contract: the host runs real probes against the current draft.
     *  Phase 1 supplies a stub that resolves green after 1.5s. Promise must
     *  resolve to a final WizardValidationResult so the reducer can decide
     *  whether to advance to "done". */
    onValidate?: (draft: WizardDraft) => Promise<WizardValidationResult>;
}

/** Default Phase-1 validate stub — used when the host doesn't supply one.
 *  Resolves to two greens after 1.5s so the wizard always advances. */
async function defaultValidateStub(_draft: WizardDraft): Promise<WizardValidationResult> {
    await new Promise(resolve => setTimeout(resolve, 1500));
    return { connectivity: "pass", question: "pass", detail: "stub" };
}

export function SetupWizard(props: SetupWizardProps): React.ReactElement {
    const initial: WizardState = React.useMemo(() => ({
        ...INITIAL_WIZARD_STATE,
        step: props.initialStep ?? INITIAL_WIZARD_STATE.step,
        draft: { ...INITIAL_WIZARD_STATE.draft, ...(props.initialDraft ?? {}) }
    }), []); // freeze on first mount; subsequent prop changes are ignored by design

    const [state, dispatch] = React.useReducer(wizardReducer, initial);

    // Phase-1 validation orchestration. Fired once on entry into the
    // "validate" step. Phase 2 will swap this for a real call against the
    // active backend; the reducer contract is unchanged.
    const validateRef = React.useRef(false);
    React.useEffect(() => {
        if (state.step !== "validate" || validateRef.current) return;
        validateRef.current = true;
        const probe = props.onValidate ?? defaultValidateStub;
        probe(state.draft).then(result => {
            dispatch({ type: "RUN_VALIDATION", result });
        }).catch(() => {
            dispatch({
                type: "RUN_VALIDATION",
                result: { connectivity: "fail", question: "fail", detail: "probe error" }
            });
        });
    }, [state.step]);

    const handleCommit = React.useCallback(() => {
        dispatch({ type: "COMMIT" });
        props.onCommit(state.draft);
    }, [state.draft, props.onCommit]);

    const handleSkip = React.useCallback(() => {
        dispatch({ type: "SKIP" });
        props.onSkip();
    }, [props.onSkip]);

    return (
        <div className="gn-wizard" role="region" aria-label="First-time setup wizard">
            <header className="gn-wizard-header">
                <ol className="gn-wizard-rail" aria-label="Setup steps">
                    {STEP_ORDER.map((s, idx) => (
                        <li
                            key={s}
                            className={`gn-wizard-rail-item${state.step === s ? " gn-wizard-rail-item--active" : ""}${STEP_ORDER.indexOf(state.step) > idx ? " gn-wizard-rail-item--done" : ""}`}
                            aria-current={state.step === s ? "step" : undefined}
                        >
                            <span className="gn-wizard-rail-num">{idx + 1}</span>
                            <span className="gn-wizard-rail-label">{s}</span>
                        </li>
                    ))}
                </ol>
                <button
                    type="button"
                    className="gn-wizard-skip"
                    onClick={handleSkip}
                    title="Hide the wizard. You can configure the visual from the format pane or the Setup tab."
                    data-action="skip"
                >
                    Skip
                </button>
            </header>
            <div className="gn-wizard-body">
                {state.step === "backend" && (
                    <StepBackend
                        selected={state.draft.connectionMode}
                        onSelect={mode => dispatch({ type: "SELECT_BACKEND", mode })}
                    />
                )}
                {state.step === "connect" && (
                    <StepConnect
                        draft={state.draft}
                        onChange={(field, value) => dispatch({ type: "UPDATE_FIELD", field, value })}
                        onNext={() => dispatch({ type: "NEXT" })}
                        onBack={() => dispatch({ type: "BACK" })}
                    />
                )}
                {state.step === "validate" && (
                    <StepValidate
                        validation={state.validation}
                        onBack={() => dispatch({ type: "BACK" })}
                    />
                )}
                {state.step === "done" && <StepDone onCommit={handleCommit} />}
            </div>
        </div>
    );
}

/** Allow callers to satisfy GenieVisualSettings-typed references without
 *  importing the full settings module. Re-exported here for convenience. */
export type { GenieVisualSettings };
